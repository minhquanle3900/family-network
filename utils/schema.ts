import { FamilyTreeData, People, Person } from '../types';
import { pickRootId } from './relationshipPath';

/**
 * Version of the stored data layout, written into localStorage and into backup files.
 * Whenever the shape changes, bump it and add the step from the previous version to MIGRATIONS.
 *
 * 1: `{ people, rootId }`
 * 2: adds `places` (cemeteries, places of worship) and per-person `burial` / `worship`
 * 3: wedding dates live only in the per-marriage `weddingDates` map
 */
export const SCHEMA_VERSION = 3;

type RawData = Record<string, unknown> & { people: People };

/** Single legacy `weddingDate` → `weddingDates[spouse]`, when there is only one marriage it can belong to. */
const moveLegacyWeddingDate = (person: Person): Person => {
  if (!person.weddingDate || person.spouseIds?.length !== 1) return person;
  const { weddingDate, ...rest } = person;
  const spouseId = person.spouseIds[0];
  return { ...rest, weddingDates: { [spouseId]: weddingDate, ...person.weddingDates } };
};

const MIGRATIONS: Record<number, (data: RawData) => RawData> = {
  1: (data) => ({ ...data, places: data.places ?? {} }),
  2: (data) => ({
    ...data,
    people: Object.fromEntries(Object.entries(data.people).map(([id, p]) => [id, moveLegacyWeddingDate(p)])),
  }),
};

export class SchemaError extends Error {}

/** Version of a stored object; data written before versioning is told apart by its keys. */
export const detectSchemaVersion = (raw: Record<string, unknown>): number =>
  typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 'places' in raw ? 2 : 1;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/**
 * Brings data of any earlier version up to SCHEMA_VERSION. Throws SchemaError when it is not
 * family tree data at all, or was written by a newer version of the app (which this one
 * would damage by saving over it).
 */
export const migrateData = (raw: unknown, version = isRecord(raw) ? detectSchemaVersion(raw) : 1): FamilyTreeData => {
  if (!isRecord(raw) || !isRecord(raw.people)) throw new SchemaError('Không có danh sách thành viên.');
  if (!Number.isInteger(version) || version < 1) throw new SchemaError(`Phiên bản dữ liệu không hợp lệ (${version}).`);
  if (version > SCHEMA_VERSION) {
    throw new SchemaError(`Dữ liệu được tạo bởi phiên bản mới hơn của ứng dụng (định dạng ${version}, bản này đọc được tới ${SCHEMA_VERSION}). Hãy tải lại trang để cập nhật ứng dụng.`);
  }
  let data = raw as RawData;
  for (let v = version; v < SCHEMA_VERSION; v++) data = MIGRATIONS[v](data);

  const people = data.people;
  const places = isRecord(data.places) ? (data.places as FamilyTreeData['places']) : {};
  const rootId = typeof data.rootId === 'string' && people[data.rootId] ? data.rootId : pickRootId(people);
  return { people, places, rootId, ...(data.isSample === true ? { isSample: true } : {}) };
};

/** The object written to storage: the data plus the version it was written in. */
export const withSchemaVersion = (data: FamilyTreeData) => ({ schemaVersion: SCHEMA_VERSION, ...data });
