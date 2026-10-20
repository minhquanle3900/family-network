import { FamilyTreeData } from '../types';
import { migrateData, SchemaError, withSchemaVersion } from './schema';

/**
 * Saving and loading the tree in the browser. The tree lives in IndexedDB (no 5 MB cap, so
 * uploaded photos fit), or in localStorage where IndexedDB is unavailable; data from older
 * versions of the app is moved from localStorage to IndexedDB on first load.
 *
 * The tree lives only here, so a copy that cannot be read is never deleted or overwritten: it
 * is moved aside under its own key first, and if even that fails the app stops saving until the
 * user has downloaded it.
 */

export const STORAGE_KEY = 'familyTreeData';
export const PRESERVED_PREFIX = 'familyTreeData.unreadable-';
const LAST_BACKUP_KEY = 'familyTreeData.lastBackupAt';
const BACKUP_REMINDER_SNOOZE_KEY = 'familyTreeData.backupReminderSnoozedUntil';

/** Where the tree is kept: IndexedDB or localStorage behind the same small async interface. */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

type WebStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const fromWebStorage = (storage: WebStorage): KeyValueStore => ({
  get: async (key) => storage.getItem(key),
  set: async (key, value) => storage.setItem(key, value),
  remove: async (key) => storage.removeItem(key),
});

/** localStorage, or null where the browser blocks it (some private modes, disabled cookies). */
export const getBrowserStorage = (): WebStorage | null => {
  try {
    const storage = window.localStorage;
    const probe = `${STORAGE_KEY}.probe`;
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
};

const DB_NAME = 'gia-pha';
const DB_STORE = 'kv';

const settle = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

const commit = (transaction: IDBTransaction) => new Promise<void>((resolve, reject) => {
  transaction.oncomplete = () => resolve();
  transaction.onerror = () => reject(transaction.error);
  transaction.onabort = () => reject(transaction.error);
});

/** A key-value store in IndexedDB, or null when the browser does not allow it. */
export const openIndexedDb = async (): Promise<KeyValueStore | null> => {
  try {
    if (typeof indexedDB === 'undefined') return null;
    const opening = indexedDB.open(DB_NAME, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(DB_STORE);
    const db = await settle(opening);
    const write = async (action: (store: IDBObjectStore) => void) => {
      const transaction = db.transaction(DB_STORE, 'readwrite');
      action(transaction.objectStore(DB_STORE));
      await commit(transaction);
    };
    return {
      get: async (key) => {
        const value = await settle(db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).get(key));
        return typeof value === 'string' ? value : null;
      },
      set: (key, value) => write((store) => store.put(value, key)),
      remove: (key) => write((store) => store.delete(key)),
    };
  } catch {
    return null;
  }
};

/**
 * Moves the tree saved by earlier versions from localStorage into IndexedDB. The old copy is
 * removed only after the new one reads back identical.
 */
export const moveLegacyCopy = async (target: KeyValueStore, legacy: WebStorage): Promise<boolean> => {
  const raw = legacy.getItem(STORAGE_KEY);
  if (raw === null || (await target.get(STORAGE_KEY)) !== null) return false;
  await target.set(STORAGE_KEY, raw);
  if ((await target.get(STORAGE_KEY)) !== raw) return false;
  legacy.removeItem(STORAGE_KEY);
  return true;
};

export interface TreeStore {
  store: KeyValueStore;
  kind: 'indexeddb' | 'localstorage';
}

/** IndexedDB when available (taking over any localStorage copy), else localStorage, else null. */
export const openTreeStore = async (): Promise<TreeStore | null> => {
  const legacy = getBrowserStorage();
  const idb = await openIndexedDb();
  if (idb) {
    if (legacy) {
      try { await moveLegacyCopy(idb, legacy); } catch { /* keep using whatever IndexedDB holds */ }
    }
    return { store: idb, kind: 'indexeddb' };
  }
  return legacy ? { store: fromWebStorage(legacy), kind: 'localstorage' } : null;
};

export type LoadResult =
  /** Nothing saved yet in this browser. */
  | { kind: 'empty' }
  | { kind: 'loaded'; data: FamilyTreeData }
  /**
   * The saved copy could not be used. `preservedKey` holds it untouched; when null it could not
   * be moved aside (storage full), stays under STORAGE_KEY and nothing may be saved over it.
   */
  | { kind: 'unreadable'; reason: string; preservedKey: string | null; newerVersion: boolean };

export const loadStoredData = async (store: KeyValueStore, now: Date = new Date()): Promise<LoadResult> => {
  const raw = await store.get(STORAGE_KEY);
  if (raw === null) return { kind: 'empty' };
  try {
    return { kind: 'loaded', data: migrateData(JSON.parse(raw)) };
  } catch (error) {
    const reason = error instanceof SchemaError ? error.message : 'Dữ liệu lưu trong trình duyệt bị hỏng (không phải JSON hợp lệ).';
    const newerVersion = error instanceof SchemaError && /phiên bản mới hơn/.test(error.message);
    // Data from a newer app version is fine for that version: leave it where it is.
    if (newerVersion) return { kind: 'unreadable', reason, preservedKey: null, newerVersion };
    const preservedKey = `${PRESERVED_PREFIX}${now.toISOString().replace(/[:.]/g, '-')}`;
    try {
      await store.set(preservedKey, raw);
      await store.remove(STORAGE_KEY);
      return { kind: 'unreadable', reason, preservedKey, newerVersion };
    } catch {
      return { kind: 'unreadable', reason, preservedKey: null, newerVersion };
    }
  }
};

/** Rejects when the browser refuses (usually QuotaExceededError). */
export const saveStoredData = (store: KeyValueStore, data: FamilyTreeData): Promise<void> =>
  store.set(STORAGE_KEY, JSON.stringify(withSchemaVersion(data)));

/**
 * Saves the latest tree without piling up writes: while one write runs, only the newest data
 * waits for the next. `busy` says whether a write is still running, e.g. to warn before closing.
 */
export const createSaver = (store: KeyValueStore, onResult: (error: unknown | null) => void) => {
  let pending: FamilyTreeData | null = null;
  let running = false;
  const save = async (data: FamilyTreeData) => {
    pending = data;
    if (running) return;
    running = true;
    try {
      while (pending) {
        const next = pending;
        pending = null;
        await saveStoredData(store, next);
      }
      onResult(null);
    } catch (error) {
      pending = null;
      onResult(error);
    } finally {
      running = false;
    }
  };
  return { save, busy: () => running };
};

export const readLastBackup = (storage: WebStorage | null): Date | null => {
  const value = storage?.getItem(LAST_BACKUP_KEY);
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

export const recordBackup = (storage: WebStorage | null, when: Date = new Date()) => {
  try { storage?.setItem(LAST_BACKUP_KEY, when.toISOString()); } catch { /* reminder only */ }
};

const REMINDER_AFTER_DAYS = 30;
const REMINDER_MIN_PEOPLE = 5;

/** Whether to nudge the user to download a backup: real data, several people, none taken lately. */
export const shouldRemindBackup = (storage: WebStorage | null, data: FamilyTreeData, now: Date = new Date()): boolean => {
  if (!storage || data.isSample || Object.keys(data.people).length < REMINDER_MIN_PEOPLE) return false;
  const snoozedUntil = Number(storage.getItem(BACKUP_REMINDER_SNOOZE_KEY));
  if (snoozedUntil && snoozedUntil > now.getTime()) return false;
  const last = readLastBackup(storage);
  return !last || now.getTime() - last.getTime() > REMINDER_AFTER_DAYS * 86400000;
};

export const snoozeBackupReminder = (storage: WebStorage | null, days = 7, now: Date = new Date()) => {
  try { storage?.setItem(BACKUP_REMINDER_SNOOZE_KEY, String(now.getTime() + days * 86400000)); } catch { /* reminder only */ }
};

/** Asks the browser not to evict the site's storage under pressure (Chrome decides silently, Firefox asks once). */
export const requestPersistentStorage = async (): Promise<boolean> => {
  try {
    if (!navigator.storage?.persist) return false;
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
};
