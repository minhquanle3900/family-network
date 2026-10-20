import { People, Person, Gender, Places, Place, PlaceKind } from '../types';
import { isValidLatLng } from './geo';

export interface FamilyTreeData {
  people: People;
  /** Cemeteries and places of worship (added in backup version 2). */
  places: Places;
  rootId: string | null;
}

const BACKUP_FORMAT = 'gia-pha-backup';
/** v2 added `places` plus per-person `burial` / `worship`; v1 files still load. */
const BACKUP_VERSION = 2;

export const createBackup = (data: FamilyTreeData): string =>
  JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data }, null, 2);

const isOptionalString = (value: unknown) => value === undefined || value === null || typeof value === 'string';

/** Checks that each person has the fields the app relies on. Returns problems found, if any. */
export const validatePeople = (people: unknown): string[] => {
  if (!people || typeof people !== 'object' || Array.isArray(people)) return ['Thiếu danh sách thành viên ("people").'];
  const problems: string[] = [];
  const genders = Object.values(Gender) as string[];
  Object.entries(people as Record<string, unknown>).forEach(([key, value]) => {
    const p = value as Partial<Person>;
    if (!p || typeof p !== 'object') { problems.push(`Mục "${key}" không phải một thành viên.`); return; }
    if (p.id !== key) problems.push(`Thành viên "${key}" có id không khớp.`);
    if (typeof p.name !== 'string' || !p.name.trim()) problems.push(`Thành viên "${key}" thiếu tên.`);
    if (!genders.includes(p.gender as string)) problems.push(`Thành viên "${key}" có giới tính không hợp lệ.`);
    const stringFields = ['birthDate', 'deathDate', 'fatherId', 'motherId', 'adoptiveFatherId', 'adoptiveMotherId', 'branch', 'photoUrl', 'bio'] as const;
    stringFields.forEach((field) => { if (!isOptionalString(p[field])) problems.push(`Thành viên "${key}": trường ${field} không hợp lệ.`); });
    if (p.spouseIds !== undefined && !(Array.isArray(p.spouseIds) && p.spouseIds.every((s) => typeof s === 'string'))) {
      problems.push(`Thành viên "${key}": danh sách vợ/chồng không hợp lệ.`);
    }
    if (p.burial !== undefined && (typeof p.burial !== 'object' || (p.burial.location !== undefined && !isValidLatLng(p.burial.location)))) {
      problems.push(`Thành viên "${key}": thông tin mộ phần không hợp lệ.`);
    }
    if (p.worship !== undefined && typeof p.worship !== 'object') problems.push(`Thành viên "${key}": thông tin thờ tự không hợp lệ.`);
    if (p.homes !== undefined && !(Array.isArray(p.homes) && p.homes.every((h) => h && typeof h.address === 'string' && (h.location === undefined || isValidLatLng(h.location))))) {
      problems.push(`Thành viên "${key}": địa chỉ nhà không hợp lệ.`);
    }
    if (p.contact !== undefined && (typeof p.contact !== 'object' || (p.contact.phones !== undefined && !Array.isArray(p.contact.phones)) || (p.contact.socials !== undefined && !Array.isArray(p.contact.socials)))) {
      problems.push(`Thành viên "${key}": thông tin liên hệ không hợp lệ.`);
    }
  });
  return problems;
};

export const validatePlaces = (places: unknown): string[] => {
  if (places === undefined) return [];
  if (!places || typeof places !== 'object' || Array.isArray(places)) return ['Danh sách địa điểm ("places") không hợp lệ.'];
  const kinds = Object.values(PlaceKind) as string[];
  const problems: string[] = [];
  Object.entries(places as Record<string, unknown>).forEach(([key, value]) => {
    const place = value as Partial<Place>;
    if (!place || typeof place !== 'object' || place.id !== key) { problems.push(`Địa điểm "${key}" không hợp lệ.`); return; }
    if (typeof place.name !== 'string' || !place.name.trim()) problems.push(`Địa điểm "${key}" thiếu tên.`);
    if (!kinds.includes(place.kind as string)) problems.push(`Địa điểm "${key}" có loại không hợp lệ.`);
    if (place.location !== undefined && !isValidLatLng(place.location)) problems.push(`Địa điểm "${key}" có tọa độ không hợp lệ.`);
  });
  return problems;
};

/** Parses a backup file (or a raw `{ people, rootId }` object from localStorage). Throws with a readable message. */
export const parseBackup = (content: string): FamilyTreeData => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error('Tệp không phải JSON hợp lệ.');
  }
  const wrapper = parsed as { format?: string; version?: number; data?: unknown };
  if (wrapper.format && wrapper.format !== BACKUP_FORMAT) throw new Error('Tệp không phải bản sao lưu gia phả.');
  if (wrapper.version && wrapper.version > BACKUP_VERSION) throw new Error('Bản sao lưu được tạo bởi phiên bản mới hơn của ứng dụng.');
  const data = (wrapper.format ? wrapper.data : parsed) as Partial<FamilyTreeData> | undefined;

  const problems = [...validatePeople(data?.people), ...validatePlaces(data?.places)];
  if (problems.length > 0) {
    const shown = problems.slice(0, 5).join('\n');
    throw new Error(`Bản sao lưu không hợp lệ:\n${shown}${problems.length > 5 ? `\n… và ${problems.length - 5} lỗi khác` : ''}`);
  }
  const people = data!.people as People;
  const rootId = typeof data!.rootId === 'string' && people[data!.rootId] ? data!.rootId : Object.keys(people)[0] ?? null;
  return { people, places: (data!.places as Places | undefined) ?? {}, rootId };
};

/** Triggers a browser download of `content`. */
export const downloadFile = (content: string, fileName: string, mimeType: string) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
