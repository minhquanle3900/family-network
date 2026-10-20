import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { FamilyTreeData, LatLng, Person, Place } from '../types';
import { applySampleBurials, SampleBurialResult } from '../utils/sampleBurials';
import { findRelationship as findKinship } from '../utils/relationship';
import { createSampleData } from '../utils/sampleData';
import * as ops from '../utils/treeOps';
import {
  getBrowserStorage, LoadResult, loadStoredData, readLastBackup, recordBackup, requestPersistentStorage,
  saveStoredData, shouldRemindBackup, snoozeBackupReminder, STORAGE_KEY,
} from '../utils/storage';

export interface StorageNotice {
  tone: 'error' | 'warning';
  message: string;
  /** Storage key of the saved copy that could not be opened, so the user can download it. */
  rawKey?: string;
}

interface InitialLoad {
  storage: ReturnType<typeof getBrowserStorage>;
  result: LoadResult | null;
}

// Loaded once per page: loading may move an unreadable copy aside, which must not run twice
// (StrictMode calls state initialisers twice in development).
let initialLoad: InitialLoad | null = null;
const loadOnce = (): InitialLoad => {
  if (!initialLoad) {
    const storage = getBrowserStorage();
    initialLoad = { storage, result: storage ? loadStoredData(storage) : null };
  }
  return initialLoad;
};

const noticeFor = ({ storage, result }: InitialLoad): StorageNotice | null => {
  if (!storage) {
    return { tone: 'error', message: 'Trình duyệt đang chặn bộ nhớ của trang (chế độ ẩn danh hoặc đã tắt cookie), nên gia phả chỉ còn tới khi đóng trang. Hãy tải bản sao lưu trước khi đóng.' };
  }
  if (result?.kind !== 'unreadable') return null;
  if (result.newerVersion) {
    return { tone: 'error', message: `${result.reason} Trong lúc này mọi thay đổi sẽ không được lưu, để không ghi đè dữ liệu đó.` };
  }
  if (result.preservedKey) {
    return { tone: 'warning', message: `Không mở được gia phả đã lưu trong trình duyệt này: ${result.reason} Bản gốc vẫn được giữ nguyên — tải về để thử khôi phục bằng "Khôi phục từ bản sao lưu", hoặc nhờ người hỗ trợ.`, rawKey: result.preservedKey };
  }
  return { tone: 'error', message: `Không mở được gia phả đã lưu trong trình duyệt này: ${result.reason} Bộ nhớ đầy nên không cất riêng được bản gốc; ứng dụng tạm ngừng lưu để không ghi đè lên nó. Hãy tải bản gốc về trước.`, rawKey: STORAGE_KEY };
};

export const useFamilyTree = () => {
  const [{ storage, result }] = useState(loadOnce);
  // Never save over a copy that could not be read and was not set aside.
  const canSave = !!storage && !(result?.kind === 'unreadable' && !result.preservedKey);

  const [data, setData] = useState<FamilyTreeData>(() => (result?.kind === 'loaded' ? result.data : ops.EMPTY_DATA));
  const { people, places, rootId } = data;
  const dataRef = useRef(data);

  const [storageError, setStorageError] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<StorageNotice | null>(() => noticeFor({ storage, result }));
  const [lastBackupAt, setLastBackupAt] = useState(() => readLastBackup(storage));
  const [reminderSnoozed, setReminderSnoozed] = useState(false);
  const persistRequested = useRef(false);

  useEffect(() => {
    dataRef.current = data;
    if (!canSave) return;
    try {
      saveStoredData(storage!, data);
      setStorageError(null);
    } catch (error) {
      // Usually QuotaExceededError (~5 MB per site); keep working in memory and warn the user.
      console.error('Could not save family tree to localStorage', error);
      setStorageError('Không lưu được vào trình duyệt (có thể đã đầy bộ nhớ, thường do nhiều ảnh tải lên). Thay đổi mới sẽ mất khi tải lại trang — hãy tải bản sao lưu ngay và giảm bớt ảnh.');
    }
    // Once there is real data, ask the browser not to evict it under storage pressure.
    if (!persistRequested.current && !data.isSample && Object.keys(data.people).length > 0) {
      persistRequested.current = true;
      void requestPersistentStorage();
    }
  }, [data, canSave, storage]);

  const addPerson = useCallback((personData: Omit<Person, 'id'>) => {
    // Generate the id outside the updater so StrictMode's double invocation yields the same person.
    const newId = new Date().getTime().toString();
    setData(prev => ops.addPerson(prev, newId, personData));
  }, []);

  const updatePerson = useCallback((id: string, personData: Partial<Person>) => {
    setData(prev => ops.updatePerson(prev, id, personData));
  }, []);

  /**
   * Removes a person and every reference to them. Returns an undo function, which restores the
   * tree as it was if nothing else changed since (returns false otherwise).
   */
  const deletePerson = useCallback((id: string): (() => boolean) | null => {
    const before = dataRef.current;
    const after = ops.removePerson(before, id);
    if (after === before) return null;
    dataRef.current = after;
    setData(after);
    return () => {
      if (dataRef.current !== after) return false;
      dataRef.current = before;
      setData(before);
      return true;
    };
  }, []);

  const addPlace = useCallback((placeData: Omit<Place, 'id'>): string => {
    const id = `p-${Date.now().toString(36)}`;
    setData(prev => ops.addPlace(prev, id, placeData));
    return id;
  }, []);

  const updatePlace = useCallback((id: string, placeData: Partial<Place>) => {
    setData(prev => ops.updatePlace(prev, id, placeData));
  }, []);

  const deletePlace = useCallback((id: string) => {
    setData(prev => ops.removePlace(prev, id));
  }, []);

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
    setData(prev => ops.setGraveLocation(prev, personId, location));
  }, []);

  /** Fills in sample graves/places for deceased people without a position (see applySampleBurials). */
  const loadSampleBurials = useCallback((): SampleBurialResult => {
    // Computed from the current snapshot so the caller can report counts synchronously.
    const result = applySampleBurials(data);
    setData(result.data);
    return result;
  }, [data]);

  /** Replaces the whole tree, e.g. when restoring a backup or importing GEDCOM. */
  const replaceData = useCallback((next: FamilyTreeData) => setData(next), []);
  const loadSampleData = useCallback(() => setData(createSampleData()), []);
  /** Clears everything (after the user confirmed), e.g. to leave the sample family. */
  const startEmpty = useCallback(() => setData(ops.EMPTY_DATA), []);

  /** The raw text of a saved copy, e.g. the unreadable one that was set aside. */
  const readStoredCopy = useCallback((key: string) => storage?.getItem(key) ?? null, [storage]);
  const dismissStorageNotice = useCallback(() => setStorageNotice(null), []);

  const markBackedUp = useCallback(() => {
    const now = new Date();
    recordBackup(storage, now);
    setLastBackupAt(now);
  }, [storage]);
  const snoozeBackup = useCallback(() => {
    snoozeBackupReminder(storage);
    setReminderSnoozed(true);
  }, [storage]);
  // Re-evaluated when the people change, so the nudge appears once the tree has grown.
  const backupReminder = useMemo(
    () => !reminderSnoozed && shouldRemindBackup(storage, data),
    // lastBackupAt: a backup just taken hides the reminder.
    [storage, data, reminderSnoozed, lastBackupAt],
  );

  // Memoized so consumers' effects and memos don't re-run on every render.
  const peopleList = useMemo(() => Object.values(people) as Person[], [people]);

  const placeList = useMemo(() => Object.values(places) as Place[], [places]);

  return {
    people, places, placeList, rootId, peopleList, isSample: !!data.isSample,
    addPerson, updatePerson, deletePerson, getPerson, getChildren, getBranchFounders, findRelationship,
    addPlace, updatePlace, deletePlace, setGraveLocation, loadSampleBurials,
    replaceData, loadSampleData, startEmpty,
    storageError, storageNotice, dismissStorageNotice, readStoredCopy,
    lastBackupAt, markBackedUp, backupReminder, snoozeBackup,
  };
};
