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

export interface StorageNotice {
  tone: 'error' | 'warning';
  message: string;
  /** Storage key of the saved copy that could not be opened, so the user can download it. */
  rawKey?: string;
}

interface InitialLoad {
  tree: TreeStore | null;
  result: LoadResult | null;
}

// Loaded once per page: loading may move an unreadable copy aside, which must not run twice
// (StrictMode runs effects twice in development).
let initialLoad: Promise<InitialLoad> | null = null;
const loadOnce = (): Promise<InitialLoad> => {
  initialLoad ??= (async () => {
    const tree = await openTreeStore();
    if (!tree) return { tree, result: null };
    try {
      return { tree, result: await loadStoredData(tree.store) };
    } catch {
      // The store could not even be read: treat it like a copy that cannot be set aside.
      return { tree, result: { kind: 'unreadable', reason: 'Trình duyệt không đọc được bộ nhớ của trang.', preservedKey: null, newerVersion: false } };
    }
  })();
  return initialLoad;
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
  /** The tree before the change. */
  data: FamilyTreeData;
}

const SAVE_ERROR = 'Không lưu được vào trình duyệt (có thể đã đầy bộ nhớ). Thay đổi mới sẽ mất khi tải lại trang — hãy tải bản sao lưu ngay.';

export const useFamilyTree = () => {
  const [load, setLoad] = useState<InitialLoad | null>(null);
  const [data, setData] = useState<FamilyTreeData>(ops.EMPTY_DATA);
  const { people, places, rootId } = data;
  const dataRef = useRef(data);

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

  useEffect(() => {
    let active = true;
    void loadOnce().then((loaded) => {
      if (!active) return;
      if (loaded.result?.kind === 'loaded') setData(loaded.result.data);
      setStorageNotice(noticeFor(loaded));
      setLoad(loaded);
    });
    return () => { active = false; };
  }, []);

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
    if (!saver) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (saver.busy()) event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [saver]);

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
   * Applies a change to the latest tree and keeps the tree before it for undo. Works from a ref,
   * not a state updater, so several changes in one event see each other and StrictMode's double
   * call of updaters cannot record a change twice. Returns the change's id (null: nothing changed).
   */
  const commit = useCallback((label: string, change: (data: FamilyTreeData) => FamilyTreeData): number | null => {
    const before = dataRef.current;
    const after = change(before);
    if (after === before) return null;
    dataRef.current = after;
    setData(after);
    const entry = { id: nextChangeId.current++, label, data: before };
    historyRef.current = [...historyRef.current.slice(-(HISTORY_LIMIT - 1)), entry];
    setHistory(historyRef.current);
    return entry.id;
  }, []);

  /**
   * Restores the tree as it was before the latest change and returns that change's label. With
   * `onlyChangeId`, only when that change is still the latest (e.g. the "Hoàn tác" of a delete).
   */
  const undo = useCallback((onlyChangeId?: number): string | null => {
    const last = historyRef.current[historyRef.current.length - 1];
    if (!last || (onlyChangeId !== undefined && last.id !== onlyChangeId)) return null;
    historyRef.current = historyRef.current.slice(0, -1);
    setHistory(historyRef.current);
    dataRef.current = last.data;
    setData(last.data);
    return last.label;
  }, []);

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

  /** Replaces the whole tree, e.g. when restoring a backup or importing GEDCOM. */
  const replaceData = useCallback((next: FamilyTreeData) => { commit('Nhập dữ liệu', () => next); }, [commit]);
  const loadSampleData = useCallback(() => { commit('Mở gia phả mẫu', () => createSampleData()); }, [commit]);
  /** Clears everything (after the user confirmed), e.g. to leave the sample family. */
  const startEmpty = useCallback(() => { commit('Xoá gia phả mẫu', () => ops.EMPTY_DATA); }, [commit]);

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
  // Re-evaluated when the people change, so the nudge appears once the tree has grown.
  const backupReminder = useMemo(
    () => !reminderSnoozed && shouldRemindBackup(webStorage, data),
    // lastBackupAt: a backup just taken hides the reminder.
    [webStorage, data, reminderSnoozed, lastBackupAt],
  );

  // Memoized so consumers' effects and memos don't re-run on every render.
  const peopleList = useMemo(() => Object.values(people) as Person[], [people]);

  const placeList = useMemo(() => Object.values(places) as Place[], [places]);

  return {
    people, places, placeList, rootId, peopleList, isSample: !!data.isSample, isLoading: !load,
    addPerson, updatePerson, deletePerson, getPerson, getChildren, getBranchFounders, findRelationship,
    addPlace, updatePlace, deletePlace, setGraveLocation, loadSampleBurials,
    replaceData, loadSampleData, startEmpty,
    undo, canUndo: history.length > 0, undoLabel: history[history.length - 1]?.label ?? null,
    storageError, storageNotice, dismissStorageNotice, readStoredCopy,
    lastBackupAt, markBackedUp, backupReminder, snoozeBackup,
  };
};
