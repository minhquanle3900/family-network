import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { FamilyTreeData, LatLng, Person, Place } from '../types';
import { applySampleBurials, SampleBurialResult } from '../utils/sampleBurials';
import { findRelationship as findKinship } from '../utils/relationship';
import { createSampleData } from '../utils/sampleData';
import * as ops from '../utils/treeOps';
import { newId } from '../utils/id';
import {
  createSaver, getBrowserStorage, LoadResult, loadStoredData, openTreeStore, readLastBackup, recordBackup,
  requestPersistentStorage, shouldRemindBackup, snoozeBackupReminder, STORAGE_KEY, TreeStore,
} from '../utils/storage';
import { applyChanges, diffTrees, isEmptyChanges, sameValue, touchedKeys, TreeChanges } from '../utils/changes';
import { checkChanges, Membership } from '../utils/permissions';
import { api, ApiRequestError, conflictNames, errorMessage, FamilyInfo } from '../utils/api';
import { RemoteTree } from '../utils/remoteTree';
import { NotifyOptions, useDialogs } from '../components/ui/DialogProvider';

/**
 * Where the tree comes from: this browser, a family on the server (shared with other members),
 * or a read-only share link.
 */
export type TreeSource = { kind: 'local' } | { kind: 'remote'; familyId: string } | { kind: 'share'; token: string };

export interface StorageNotice {
  tone: 'error' | 'warning';
  message: string;
  /** Storage key of the saved copy that could not be opened, so the user can download it. */
  rawKey?: string;
}

/** A family on the server as this member sees it. */
export interface RemoteInfo {
  familyId: string;
  name: string;
  version: number;
  membership: Membership;
  pendingProposals: number;
}

export interface LoadError {
  code: string;
  message: string;
}

interface InitialLoad {
  tree: TreeStore | null;
  result: LoadResult | null;
}

// Loaded once per mount key: loading may move an unreadable copy aside, which must not run twice
// (StrictMode runs effects twice in development). A new key (switching back from a family on the
// server) reads the browser's copy again.
const localLoads = new Map<string, Promise<InitialLoad>>();
const loadLocal = (key: string): Promise<InitialLoad> => {
  let load = localLoads.get(key);
  if (!load) {
    load = (async () => {
      const tree = await openTreeStore();
      if (!tree) return { tree, result: null };
      try {
        return { tree, result: await loadStoredData(tree.store) };
      } catch {
        // The store could not even be read: treat it like a copy that cannot be set aside.
        return { tree, result: { kind: 'unreadable', reason: 'Trình duyệt không đọc được bộ nhớ của trang.', preservedKey: null, newerVersion: false } };
      }
    })();
    localLoads.set(key, load);
  }
  return load;
};

const noticeFor = ({ tree, result }: InitialLoad): StorageNotice | null => {
  if (!tree) {
    return { tone: 'error', message: 'Trình duyệt đang chặn bộ nhớ của trang (chế độ ẩn danh hoặc đã tắt cookie), nên gia phả chỉ còn tới khi đóng trang. Hãy tải bản sao lưu trước khi đóng.' };
  }
  if (result?.kind !== 'unreadable') return null;
  if (result.newerVersion) {
    return { tone: 'error', message: `${result.reason} Trong lúc này mọi thay đổi sẽ không được lưu, để không ghi đè dữ liệu đó.` };
  }
  if (result.preservedKey) {
    return { tone: 'warning', message: `Không mở được gia phả đã lưu trong trình duyệt này: ${result.reason} Bản gốc vẫn được giữ nguyên — tải về để thử khôi phục bằng "Khôi phục từ bản sao lưu", hoặc nhờ người hỗ trợ.`, rawKey: result.preservedKey };
  }
  return { tone: 'error', message: `Không mở được gia phả đã lưu trong trình duyệt này: ${result.reason} Không cất riêng được bản gốc nên ứng dụng tạm ngừng lưu để không ghi đè lên nó. Hãy tải bản gốc về trước.`, rawKey: STORAGE_KEY };
};

/** Changes that can be undone, newest last. */
const HISTORY_LIMIT = 30;

interface HistoryEntry {
  id: number;
  /** What the change did, e.g. "Sửa Nguyễn Văn An". */
  label: string;
  /** The tree before the change (undo in this browser). */
  data: FamilyTreeData;
  /** For a shared tree: the change and its reverse, so undo touches only what it changed. */
  forward?: TreeChanges;
  inverse?: TreeChanges;
}

const SAVE_ERROR = 'Không lưu được vào trình duyệt (có thể đã đầy bộ nhớ). Thay đổi mới sẽ mất khi tải lại trang — hãy tải bản sao lưu ngay.';
const SYNC_INTERVAL = 20_000;

/** What to tell the member when the server refused or did not receive a change. */
const sendFailure = (error: unknown): NotifyOptions => {
  if (error instanceof ApiRequestError) {
    if (error.code === 'conflict') {
      const names = conflictNames(error);
      return { message: `Người khác vừa sửa ${names.length ? names.join(', ') : 'cùng người này'}`, detail: 'Đã tải bản mới nhất. Thay đổi vừa rồi của bạn chưa được lưu — hãy xem lại rồi sửa lại.', tone: 'error' };
    }
    if (error.code === 'offline') return { message: 'Mất kết nối máy chủ', detail: 'Thay đổi vừa rồi chưa được lưu. Kiểm tra mạng rồi sửa lại.', tone: 'error' };
    return { message: 'Máy chủ không nhận thay đổi', detail: `${error.message} Đã tải bản mới nhất.`, tone: 'error' };
  }
  return { message: 'Không lưu được thay đổi', detail: errorMessage(error), tone: 'error' };
};

const infoFrom = (family: FamilyInfo): RemoteInfo => ({
  familyId: family.id, name: family.name, version: family.version, membership: family.membership, pendingProposals: family.pendingProposals,
});

export const useFamilyTree = (source: TreeSource = { kind: 'local' }, loadKey = 'default') => {
  const { notify } = useDialogs();
  const [load, setLoad] = useState<InitialLoad | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [data, setData] = useState<FamilyTreeData>(ops.EMPTY_DATA);
  const { people, places, rootId } = data;
  const dataRef = useRef(data);

  // Shared tree (server) and share link.
  const remoteRef = useRef<RemoteTree | null>(null);
  const [remoteInfo, setRemoteInfo] = useState<RemoteInfo | null>(null);
  const membershipRef = useRef<Membership | null>(null);
  membershipRef.current = remoteInfo?.membership ?? null;
  const [draft, setDraft] = useState<TreeChanges | null>(null);
  const [shareInfo, setShareInfo] = useState<{ name: string; updatedAt: string } | null>(null);

  // Small settings (last backup, reminder snooze) stay in localStorage.
  const [webStorage] = useState(getBrowserStorage);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<StorageNotice | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState(() => readLastBackup(webStorage));
  const [reminderSnoozed, setReminderSnoozed] = useState(false);
  const persistRequested = useRef(false);
  const historyRef = useRef<HistoryEntry[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const nextChangeId = useRef(1);

  const show = useCallback((next: FamilyTreeData) => {
    dataRef.current = next;
    setData(next);
  }, []);

  const clearHistory = useCallback(() => {
    historyRef.current = [];
    setHistory([]);
  }, []);

  // The source is fixed for the life of the component (App is keyed by it).
  useEffect(() => {
    let active = true;
    if (source.kind === 'local') {
      void loadLocal(loadKey).then((loaded) => {
        if (!active) return;
        if (loaded.result?.kind === 'loaded') show(loaded.result.data);
        setStorageNotice(noticeFor(loaded));
        setLoad(loaded);
        setReady(true);
      });
    } else if (source.kind === 'share') {
      api.shared(source.token).then(({ family, data: shared }) => {
        if (!active) return;
        show(shared);
        setShareInfo({ name: family.name, updatedAt: family.updatedAt });
        setReady(true);
      }).catch((error) => {
        if (active) setLoadError({ code: error instanceof ApiRequestError ? error.code : 'error', message: errorMessage(error) });
      });
    } else {
      const { familyId } = source;
      api.family(familyId).then(({ family, data: initial }) => {
        if (!active) return;
        const remote = new RemoteTree(
          {
            load: async () => {
              const fresh = await api.family(familyId);
              setRemoteInfo(infoFrom(fresh.family));
              return { version: fresh.family.version, data: fresh.data };
            },
            postChanges: (baseVersion, changes) => api.postChanges(familyId, baseVersion, changes),
            changesSince: async (since) => {
              const result = await api.changesSince(familyId, since);
              setRemoteInfo((info) => info && { ...info, name: result.name, version: result.version, membership: result.membership, pendingProposals: result.pendingProposals });
              return result;
            },
          },
          { version: family.version, data: initial },
          (local) => {
            show(local);
            const pending = remoteRef.current?.draft();
            setDraft(pending && !isEmptyChanges(pending) ? pending : null);
          },
          (error) => {
            // The tree was reloaded: earlier undo steps may no longer match it.
            clearHistory();
            notify(sendFailure(error));
          },
        );
        remoteRef.current = remote;
        setRemoteInfo(infoFrom(family));
        show(initial);
        setReady(true);
      }).catch((error) => {
        if (active) setLoadError({ code: error instanceof ApiRequestError ? error.code : 'error', message: errorMessage(error) });
      });
    }
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Others' changes to a shared tree: every 20 seconds while the page is visible, and on return.
  useEffect(() => {
    if (source.kind !== 'remote' || !ready) return;
    const sync = () => {
      if (document.visibilityState !== 'visible') return;
      void remoteRef.current?.poll().catch(() => { /* offline for now; the next tick tries again */ });
    };
    const timer = window.setInterval(sync, SYNC_INTERVAL);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [source.kind, ready]);

  // Never save over a copy that could not be read and was not set aside.
  const canSave = !!load?.tree && !(load.result?.kind === 'unreadable' && !load.result.preservedKey);
  const saver = useMemo(() => (load?.tree && canSave
    ? createSaver(load.tree.store, (error) => {
      if (error) console.error('Could not save the family tree', error);
      setStorageError(error ? SAVE_ERROR : null);
    })
    : null), [load, canSave]);

  // A write still running when the page closes could lose the last change: ask before leaving.
  useEffect(() => {
    if (!saver && source.kind !== 'remote') return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (saver?.busy() || remoteRef.current?.busy() || remoteRef.current?.hasDraft()) event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [saver, source.kind]);

  useEffect(() => {
    dataRef.current = data;
    // Nothing is saved until the stored copy has been loaded, so the empty start never overwrites it.
    if (!saver) return;
    void saver.save(data);
    // Once there is real data, ask the browser not to evict it under storage pressure.
    if (!persistRequested.current && !data.isSample && Object.keys(data.people).length > 0) {
      persistRequested.current = true;
      void requestPersistentStorage();
    }
  }, [data, saver]);

  /**
   * Shared tree: sends what the member may change, and keeps the rest as a proposal to send
   * for review (also when it touches someone already in the proposal).
   */
  const applyRemote = useCallback((before: FamilyTreeData, after: FamilyTreeData, changes: TreeChanges) => {
    const remote = remoteRef.current!;
    const drafted = new Set(touchedKeys(remote.draft()));
    const allowed = checkChanges(membershipRef.current, before, changes).allowed && !touchedKeys(changes).some((k) => drafted.has(k));
    if (allowed) {
      remote.send(after, changes);
      return;
    }
    const first = drafted.size === 0;
    remote.keep(after);
    if (first) {
      notify({
        message: 'Thay đổi này cần được duyệt',
        detail: 'Đã ghi vào đề xuất của bạn. Sửa tiếp nếu cần, rồi bấm "Gửi đề xuất" để quản trị viên xem và duyệt.',
        tone: 'info',
      });
    }
  }, [notify]);

  /**
   * Applies a change to the latest tree and keeps what is needed to undo it. Works from a ref,
   * not a state updater, so several changes in one event see each other and StrictMode's double
   * call of updaters cannot record a change twice. Returns the change's id (null: nothing changed).
   */
  const commit = useCallback((label: string, change: (data: FamilyTreeData) => FamilyTreeData): number | null => {
    const before = dataRef.current;
    const after = change(before);
    if (after === before) return null;
    if (source.kind === 'share') {
      notify({ message: 'Đang xem qua link chia sẻ nên không sửa được.', detail: 'Hãy nhờ người quản trị gia phả mời bạn tham gia để cùng sửa.', tone: 'info' });
      return null;
    }
    const entry: HistoryEntry = { id: nextChangeId.current++, label, data: before };
    if (source.kind === 'remote') {
      if (!remoteRef.current) return null;
      const changes = diffTrees(before, after);
      if (isEmptyChanges(changes)) return null;
      entry.forward = changes;
      entry.inverse = diffTrees(after, before);
      applyRemote(before, after, changes);
    } else {
      show(after);
    }
    historyRef.current = [...historyRef.current.slice(-(HISTORY_LIMIT - 1)), entry];
    setHistory(historyRef.current);
    return entry.id;
  }, [source.kind, notify, show, applyRemote]);

  /**
   * Undoes the latest change and returns its label. With `onlyChangeId`, only when that change
   * is still the latest (e.g. the "Hoàn tác" of a delete). In a shared tree only what the change
   * touched is put back, and not when someone has changed it since.
   */
  const undo = useCallback((onlyChangeId?: number): string | null => {
    const last = historyRef.current[historyRef.current.length - 1];
    if (!last || (onlyChangeId !== undefined && last.id !== onlyChangeId)) return null;
    if (source.kind === 'remote' && last.forward && last.inverse) {
      const current = dataRef.current;
      const unchanged = Object.entries(last.forward.people).every(([id, p]) => sameValue(current.people[id] ?? null, p))
        && Object.entries(last.forward.places).every(([id, p]) => sameValue(current.places[id] ?? null, p));
      if (!unchanged) {
        notify({ message: `Không hoàn tác được: ${last.label}`, detail: 'Người khác đã sửa lại những người này sau đó.', tone: 'error' });
        clearHistory();
        return null;
      }
      const after = applyChanges(current, last.inverse);
      const changes = diffTrees(current, after);
      if (!isEmptyChanges(changes)) applyRemote(current, after, changes);
    } else {
      show(last.data);
    }
    historyRef.current = historyRef.current.slice(0, -1);
    setHistory(historyRef.current);
    return last.label;
  }, [source.kind, notify, show, applyRemote, clearHistory]);

  const nameOf = (id: string) => dataRef.current.people[id]?.name ?? 'thành viên';

  /** Adds a person; with `parentOfId`, also as that person's father or mother when the slot is free. */
  const addPerson = useCallback((personData: Omit<Person, 'id'>, options?: { parentOfId?: string }) => {
    const id = newId();
    let linked = false;
    commit(`Thêm ${personData.name}`, (prev) => {
      const added = ops.addPerson(prev, id, personData);
      if (!options?.parentOfId) return added;
      const withParent = ops.linkParent(added, options.parentOfId, id);
      linked = withParent !== added;
      return withParent;
    });
    return { id, linked };
  }, [commit]);

  const updatePerson = useCallback((id: string, personData: Partial<Person>) => {
    commit(`Sửa ${nameOf(id)}`, (prev) => ops.updatePerson(prev, id, personData));
  }, [commit]);

  /** Removes a person and every reference to them; returns the change id for a targeted undo. */
  const deletePerson = useCallback((id: string): number | null => (
    commit(`Xoá ${nameOf(id)}`, (prev) => ops.removePerson(prev, id))
  ), [commit]);

  const addPlace = useCallback((placeData: Omit<Place, 'id'>): string => {
    const id = newId('p-');
    commit(`Thêm địa điểm ${placeData.name}`, (prev) => ops.addPlace(prev, id, placeData));
    return id;
  }, [commit]);

  const updatePlace = useCallback((id: string, placeData: Partial<Place>) => {
    commit(`Sửa địa điểm ${dataRef.current.places[id]?.name ?? ''}`.trim(), (prev) => ops.updatePlace(prev, id, placeData));
  }, [commit]);

  const deletePlace = useCallback((id: string) => {
    commit(`Xoá địa điểm ${dataRef.current.places[id]?.name ?? ''}`.trim(), (prev) => ops.removePlace(prev, id));
  }, [commit]);

  const getPerson = useCallback((id: string | undefined): Person | undefined => {
    return id ? people[id] : undefined;
  }, [people]);

  const getChildren = useCallback((personId: string): Person[] => {
    if (!people[personId]) return [];

    // Match on the parent links themselves, not on the parent's gender, so a gender
    // change (or Gender.Other) never hides children.
    return (Object.values(people) as Person[]).filter((child) =>
      child.fatherId === personId ||
      child.motherId === personId ||
      child.adoptiveFatherId === personId ||
      child.adoptiveMotherId === personId
    );
  }, [people]);


  const getBranchFounders = useCallback(() => {
    if (!rootId) return [];
    const rootPerson = getPerson(rootId);
    if (!rootPerson) return [];
    // Founders are the children of the main root who have a 'branch' property.
    return getChildren(rootId).filter(child => child.branch);
  }, [rootId, getPerson, getChildren]);

  const findRelationship = useCallback(
    (person1Id: string, person2Id: string): string => findKinship(people, person1Id, person2Id),
    [people]
  );

  const setGraveLocation = useCallback((personId: string, location: LatLng | undefined) => {
    commit(`Vị trí mộ của ${nameOf(personId)}`, (prev) => ops.setGraveLocation(prev, personId, location));
  }, [commit]);

  /** Fills in sample graves/places for deceased people without a position (see applySampleBurials). */
  const loadSampleBurials = useCallback((): SampleBurialResult => {
    // Computed from the current tree so the caller can report counts synchronously.
    const result = applySampleBurials(dataRef.current);
    commit('Thêm vị trí mộ mẫu', () => result.data);
    return result;
  }, [commit]);

  /** Whether the whole tree may be replaced (restore, GEDCOM import, sample): here, or as an admin. */
  const canReplace = source.kind === 'local' || (source.kind === 'remote' && remoteInfo?.membership.role === 'admin');

  /** Replaces the whole tree, e.g. when restoring a backup or importing GEDCOM. */
  const replaceData = useCallback((next: FamilyTreeData) => {
    if (source.kind === 'local') { commit('Nhập dữ liệu', () => next); return; }
    if (source.kind !== 'remote' || !canReplace) {
      notify({ message: 'Chỉ quản trị viên mới thay được toàn bộ gia phả.', tone: 'error' });
      return;
    }
    const familyId = source.familyId;
    void api.replaceData(familyId, { people: next.people, places: next.places, rootId: next.rootId })
      .then(() => remoteRef.current?.reload())
      .then(() => clearHistory())
      .catch((error) => notify({ message: 'Không thay được dữ liệu trên máy chủ', detail: errorMessage(error), tone: 'error' }));
  }, [source, canReplace, commit, notify, clearHistory]);
  const loadSampleData = useCallback(() => {
    if (source.kind === 'local') commit('Mở gia phả mẫu', () => createSampleData());
    else replaceData(createSampleData());
  }, [source.kind, commit, replaceData]);
  /** Clears everything (after the user confirmed), e.g. to leave the sample family. */
  const startEmpty = useCallback(() => { commit('Xoá gia phả mẫu', () => ops.EMPTY_DATA); }, [commit]);

  /** Sends the proposal being written; throws (and keeps it) when the server refuses. */
  const submitDraft = useCallback(async (message: string) => {
    const remote = remoteRef.current;
    if (source.kind !== 'remote' || !remote || !remote.hasDraft()) return;
    await api.propose(source.familyId, remote.version, remote.draft(), message || undefined);
    remote.takeDraft();
    clearHistory();
    setRemoteInfo((info) => info && (info.membership.role === 'viewer' ? info : { ...info, pendingProposals: info.pendingProposals + 1 }));
  }, [source, clearHistory]);

  const discardDraft = useCallback(() => {
    remoteRef.current?.takeDraft();
    clearHistory();
  }, [clearHistory]);

  /** Fetches the latest version now, e.g. after approving a proposal or changing roles. */
  const syncNow = useCallback(async () => {
    try {
      await remoteRef.current?.poll();
    } catch (error) {
      notify({ message: 'Không tải được bản mới nhất', detail: errorMessage(error), tone: 'error' });
    }
  }, [notify]);

  const renameRemote = useCallback((name: string) => setRemoteInfo((info) => info && { ...info, name }), []);

  /** The raw text of a saved copy, e.g. the unreadable one that was set aside. */
  const readStoredCopy = useCallback(async (key: string) => (await load?.tree?.store.get(key)) ?? null, [load]);
  const dismissStorageNotice = useCallback(() => setStorageNotice(null), []);

  const markBackedUp = useCallback(() => {
    const now = new Date();
    recordBackup(webStorage, now);
    setLastBackupAt(now);
  }, [webStorage]);
  const snoozeBackup = useCallback(() => {
    snoozeBackupReminder(webStorage);
    setReminderSnoozed(true);
  }, [webStorage]);
  // Re-evaluated when the people change, so the nudge appears once the tree has grown. A shared
  // tree is kept by the server.
  const backupReminder = useMemo(
    () => source.kind === 'local' && !reminderSnoozed && shouldRemindBackup(webStorage, data),
    // lastBackupAt: a backup just taken hides the reminder.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source.kind, webStorage, data, reminderSnoozed, lastBackupAt],
  );

  // Memoized so consumers' effects and memos don't re-run on every render.
  const peopleList = useMemo(() => Object.values(people) as Person[], [people]);

  const placeList = useMemo(() => Object.values(places) as Place[], [places]);

  return {
    people, places, placeList, rootId, peopleList, isSample: !!data.isSample, isLoading: !ready && !loadError, loadError,
    addPerson, updatePerson, deletePerson, getPerson, getChildren, getBranchFounders, findRelationship,
    addPlace, updatePlace, deletePlace, setGraveLocation, loadSampleBurials,
    replaceData, loadSampleData, startEmpty, canReplace,
    undo, canUndo: history.length > 0, undoLabel: history[history.length - 1]?.label ?? null,
    storageError, storageNotice, dismissStorageNotice, readStoredCopy,
    lastBackupAt, markBackedUp, backupReminder, snoozeBackup,
    remoteInfo, draft, draftBase: remoteRef.current?.base ?? null, submitDraft, discardDraft, syncNow, renameRemote, shareInfo,
  };
};
