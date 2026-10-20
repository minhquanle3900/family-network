import { FamilyTreeData } from '../types';
import { migrateData, SchemaError, withSchemaVersion } from './schema';

/**
 * Saving and loading the tree in the browser. The tree lives only here, so a copy that cannot
 * be read is never deleted or overwritten: it is moved aside under its own key first, and if
 * even that fails the app stops saving until the user has downloaded it.
 */

export const STORAGE_KEY = 'familyTreeData';
export const PRESERVED_PREFIX = 'familyTreeData.unreadable-';
const LAST_BACKUP_KEY = 'familyTreeData.lastBackupAt';
const BACKUP_REMINDER_SNOOZE_KEY = 'familyTreeData.backupReminderSnoozedUntil';

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type LoadResult =
  /** Nothing saved yet in this browser. */
  | { kind: 'empty' }
  | { kind: 'loaded'; data: FamilyTreeData }
  /**
   * The saved copy could not be used. `preservedKey` holds it untouched; when null it could not
   * be moved aside (storage full), stays under STORAGE_KEY and nothing may be saved over it.
   */
  | { kind: 'unreadable'; reason: string; preservedKey: string | null; newerVersion: boolean };

/** localStorage, or null where the browser blocks it (some private modes, disabled cookies). */
export const getBrowserStorage = (): KeyValueStore | null => {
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

export const loadStoredData = (storage: KeyValueStore, now: Date = new Date()): LoadResult => {
  const raw = storage.getItem(STORAGE_KEY);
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
      storage.setItem(preservedKey, raw);
      storage.removeItem(STORAGE_KEY);
      return { kind: 'unreadable', reason, preservedKey, newerVersion };
    } catch {
      return { kind: 'unreadable', reason, preservedKey: null, newerVersion };
    }
  }
};

/** Throws when the browser refuses (usually QuotaExceededError). */
export const saveStoredData = (storage: KeyValueStore, data: FamilyTreeData): void => {
  storage.setItem(STORAGE_KEY, JSON.stringify(withSchemaVersion(data)));
};

export const readLastBackup = (storage: KeyValueStore | null): Date | null => {
  const value = storage?.getItem(LAST_BACKUP_KEY);
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

export const recordBackup = (storage: KeyValueStore | null, when: Date = new Date()) => {
  try { storage?.setItem(LAST_BACKUP_KEY, when.toISOString()); } catch { /* reminder only */ }
};

const REMINDER_AFTER_DAYS = 30;
const REMINDER_MIN_PEOPLE = 5;

/** Whether to nudge the user to download a backup: real data, several people, none taken lately. */
export const shouldRemindBackup = (storage: KeyValueStore | null, data: FamilyTreeData, now: Date = new Date()): boolean => {
  if (!storage || data.isSample || Object.keys(data.people).length < REMINDER_MIN_PEOPLE) return false;
  const snoozedUntil = Number(storage.getItem(BACKUP_REMINDER_SNOOZE_KEY));
  if (snoozedUntil && snoozedUntil > now.getTime()) return false;
  const last = readLastBackup(storage);
  return !last || now.getTime() - last.getTime() > REMINDER_AFTER_DAYS * 86400000;
};

export const snoozeBackupReminder = (storage: KeyValueStore | null, days = 7, now: Date = new Date()) => {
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
