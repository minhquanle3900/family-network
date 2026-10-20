import { describe, expect, it } from 'vitest';
import { Gender } from '../types';
import { detectSchemaVersion, migrateData, SCHEMA_VERSION, SchemaError } from '../utils/schema';
import {
  loadStoredData, PRESERVED_PREFIX, readLastBackup, recordBackup, saveStoredData, shouldRemindBackup, snoozeBackupReminder, STORAGE_KEY,
} from '../utils/storage';
import { createBackup, parseBackup, validatePeople } from '../utils/backup';
import { createSampleData } from '../utils/sampleData';
import { familyData, memoryStorage, person } from './fixtures';

const v1 = { people: { a: { id: 'a', name: 'A', gender: Gender.Male } }, rootId: 'a' };
const v2 = {
  people: {
    a: { id: 'a', name: 'A', gender: Gender.Male, spouseIds: ['b'], weddingDate: '1950-02-03' },
    b: { id: 'b', name: 'B', gender: Gender.Female, spouseIds: ['a'] },
    c: { id: 'c', name: 'C', gender: Gender.Male, spouseIds: ['d', 'e'], weddingDate: '1960-01-01' },
    d: { id: 'd', name: 'D', gender: Gender.Female, spouseIds: ['c'] },
    e: { id: 'e', name: 'E', gender: Gender.Female, spouseIds: ['c'] },
  },
  places: {},
  rootId: 'a',
};

describe('schema migrations', () => {
  it('detects the version of unversioned data', () => {
    expect(detectSchemaVersion(v1)).toBe(1);
    expect(detectSchemaVersion(v2)).toBe(2);
    expect(detectSchemaVersion({ schemaVersion: 3 })).toBe(3);
  });

  it('adds places to v1 data', () => {
    expect(migrateData(v1)).toEqual({ people: v1.people, places: {}, rootId: 'a' });
  });

  it('moves an unambiguous legacy wedding date into weddingDates', () => {
    const data = migrateData(v2);
    expect(data.people.a.weddingDate).toBeUndefined();
    expect(data.people.a.weddingDates).toEqual({ b: '1950-02-03' });
    // Two marriages: the date cannot be assigned, so it is kept as it was.
    expect(data.people.c.weddingDate).toBe('1960-01-01');
  });

  it('repairs a root that points nowhere', () => {
    expect(migrateData({ ...v2, rootId: 'gone' }).rootId).not.toBe('gone');
  });

  it('refuses data from a newer version and non-tree data', () => {
    expect(() => migrateData({ ...v2, schemaVersion: SCHEMA_VERSION + 1 })).toThrow(/phiên bản mới hơn/);
    expect(() => migrateData({ foo: 1 })).toThrow(SchemaError);
    expect(() => migrateData([])).toThrow(SchemaError);
  });
});

describe('loadStoredData', () => {
  it('reports an empty browser', () => {
    expect(loadStoredData(memoryStorage())).toEqual({ kind: 'empty' });
  });

  it('loads and migrates saved data', () => {
    const result = loadStoredData(memoryStorage({ [STORAGE_KEY]: JSON.stringify(v2) }));
    expect(result.kind).toBe('loaded');
    if (result.kind === 'loaded') expect(result.data.people.a.weddingDates).toEqual({ b: '1950-02-03' });
  });

  it('sets an unreadable copy aside instead of deleting it', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: '{"people": broken' });
    const result = loadStoredData(storage, new Date('2026-10-20T07:00:00Z'));
    expect(result).toMatchObject({ kind: 'unreadable', newerVersion: false });
    const key = result.kind === 'unreadable' ? result.preservedKey! : '';
    expect(key.startsWith(PRESERVED_PREFIX)).toBe(true);
    expect(storage.getItem(key)).toBe('{"people": broken');
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('keeps the copy in place when it cannot be set aside', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: 'not json' }, 1);
    const result = loadStoredData(storage);
    expect(result).toMatchObject({ kind: 'unreadable', preservedKey: null });
    expect(storage.getItem(STORAGE_KEY)).toBe('not json');
  });

  it('leaves data from a newer app version untouched', () => {
    const newer = JSON.stringify({ schemaVersion: 99, people: {}, rootId: null });
    const storage = memoryStorage({ [STORAGE_KEY]: newer });
    expect(loadStoredData(storage)).toMatchObject({ kind: 'unreadable', preservedKey: null, newerVersion: true });
    expect([...storage.items.keys()]).toEqual([STORAGE_KEY]);
  });

  it('saves with the schema version and reads it back', () => {
    const storage = memoryStorage();
    saveStoredData(storage, familyData());
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).schemaVersion).toBe(SCHEMA_VERSION);
    expect(loadStoredData(storage)).toEqual({ kind: 'loaded', data: familyData() });
  });
});

describe('backup reminder', () => {
  const now = new Date('2026-10-20T00:00:00Z');

  it('nudges for real data that was never or long ago backed up', () => {
    const storage = memoryStorage();
    expect(shouldRemindBackup(storage, familyData(), now)).toBe(true);
    recordBackup(storage, new Date('2026-10-01T00:00:00Z'));
    expect(readLastBackup(storage)?.toISOString()).toBe('2026-10-01T00:00:00.000Z');
    expect(shouldRemindBackup(storage, familyData(), now)).toBe(false);
    recordBackup(storage, new Date('2026-09-01T00:00:00Z'));
    expect(shouldRemindBackup(storage, familyData(), now)).toBe(true);
    snoozeBackupReminder(storage, 7, now);
    expect(shouldRemindBackup(storage, familyData(), now)).toBe(false);
  });

  it('stays quiet for the sample and for tiny trees', () => {
    const storage = memoryStorage();
    expect(shouldRemindBackup(storage, createSampleData(), now)).toBe(false);
    expect(shouldRemindBackup(storage, { people: { a: person('a', Gender.Male) }, places: {}, rootId: 'a' }, now)).toBe(false);
  });
});

describe('backup files', () => {
  it('round-trips the tree', () => {
    const data = familyData();
    const restored = parseBackup(createBackup(data));
    expect(restored).toEqual(data);
    expect(JSON.parse(createBackup(data)).version).toBe(SCHEMA_VERSION);
  });

  it('migrates version 2 files and raw localStorage objects', () => {
    const file = JSON.stringify({ format: 'gia-pha-backup', version: 2, data: v2 });
    expect(parseBackup(file).people.a.weddingDates).toEqual({ b: '1950-02-03' });
    expect(parseBackup(JSON.stringify(v1)).places).toEqual({});
  });

  it('explains what is wrong with a bad file', () => {
    expect(() => parseBackup('nope')).toThrow('Tệp không phải JSON hợp lệ.');
    expect(() => parseBackup(JSON.stringify({ format: 'other' }))).toThrow('Tệp không phải bản sao lưu gia phả.');
    expect(() => parseBackup(JSON.stringify({ format: 'gia-pha-backup', version: 9, data: v2 }))).toThrow(/phiên bản mới hơn/);
    expect(() => parseBackup(JSON.stringify({ people: { a: { id: 'b', name: '', gender: 'x' } }, rootId: 'a' }))).toThrow(/id không khớp/);
  });

  it('validates the fields the app relies on', () => {
    expect(validatePeople({ a: { id: 'a', name: 'A', gender: Gender.Male, deathLunar: { day: 31, month: 1 } } })).toEqual([
      'Thành viên "a": ngày giỗ âm lịch không hợp lệ.',
    ]);
    expect(validatePeople([])).toEqual(['Thiếu danh sách thành viên ("people").']);
  });
});

describe('sample data', () => {
  it('is a valid, marked demo family', () => {
    const sample = createSampleData();
    expect(sample.isSample).toBe(true);
    expect(validatePeople(sample.people)).toEqual([]);
    expect(Object.values(sample.people).some((p) => p.weddingDate)).toBe(false);
    expect(sample.people[sample.rootId!].name).toBe('Cụ Tổ Chung');
  });
});
