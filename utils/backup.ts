import { People, Person, Gender } from '../types';

export interface FamilyTreeData {
  people: People;
  rootId: string | null;
}

const BACKUP_FORMAT = 'gia-pha-backup';
const BACKUP_VERSION = 1;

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

  const problems = validatePeople(data?.people);
  if (problems.length > 0) {
    const shown = problems.slice(0, 5).join('\n');
    throw new Error(`Bản sao lưu không hợp lệ:\n${shown}${problems.length > 5 ? `\n… và ${problems.length - 5} lỗi khác` : ''}`);
  }
  const people = data!.people as People;
  const rootId = typeof data!.rootId === 'string' && people[data!.rootId] ? data!.rootId : Object.keys(people)[0] ?? null;
  return { people, rootId };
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
