import { Person, Place, PlaceKind } from '../types';
import { sameValue, TreeChanges } from './changes';
import { formatDate } from './dates';

/**
 * Changes in words, for reviewing proposals and reading the history: who was added, removed or
 * edited, and for an edit each field with its old and new value.
 */

export interface FieldChange {
  label: string;
  from: string;
  to: string;
}

export interface EntityChange {
  key: string;
  kind: 'person' | 'place';
  action: 'add' | 'edit' | 'remove';
  name: string;
  fields: FieldChange[];
}

type NameOf = (id: string) => string;

const EMPTY = '—';
const clip = (s: string, max = 80) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? clip(v.trim()) : EMPTY);
const yesNo = (v: unknown) => (v ? 'Có' : EMPTY);
const date = (v: unknown, approx?: unknown) => (typeof v === 'string' && v ? `${approx ? 'khoảng ' : ''}${formatDate(v)}` : EMPTY);
/** Objects too rich to spell out (photos, addresses) just say whether they are set. */
const presence = (v: unknown) => (v === undefined || v === null || (Array.isArray(v) && v.length === 0) ? EMPTY : 'có thông tin');

const PERSON_FIELDS: { label: string; keys: (keyof Person)[]; show: (p: Person, nameOf: NameOf) => string }[] = [
  { label: 'Họ tên', keys: ['name'], show: (p) => text(p.name) },
  { label: 'Giới tính', keys: ['gender'], show: (p) => text(p.gender) },
  { label: 'Ngày sinh', keys: ['birthDate', 'birthDateApprox'], show: (p) => date(p.birthDate, p.birthDateApprox) },
  { label: 'Ngày mất', keys: ['deathDate', 'deathDateApprox'], show: (p) => date(p.deathDate, p.deathDateApprox) },
  { label: 'Đã mất', keys: ['deceased'], show: (p) => yesNo(p.deceased) },
  { label: 'Ngày giỗ (âm lịch)', keys: ['deathLunar'], show: (p) => (p.deathLunar ? `${p.deathLunar.day}/${p.deathLunar.month}` : EMPTY) },
  { label: 'Cha', keys: ['fatherId'], show: (p, nameOf) => (p.fatherId ? nameOf(p.fatherId) : EMPTY) },
  { label: 'Mẹ', keys: ['motherId'], show: (p, nameOf) => (p.motherId ? nameOf(p.motherId) : EMPTY) },
  { label: 'Cha nuôi', keys: ['adoptiveFatherId'], show: (p, nameOf) => (p.adoptiveFatherId ? nameOf(p.adoptiveFatherId) : EMPTY) },
  { label: 'Mẹ nuôi', keys: ['adoptiveMotherId'], show: (p, nameOf) => (p.adoptiveMotherId ? nameOf(p.adoptiveMotherId) : EMPTY) },
  { label: 'Vợ/chồng', keys: ['spouseIds'], show: (p, nameOf) => (p.spouseIds?.length ? p.spouseIds.map(nameOf).join(', ') : EMPTY) },
  {
    label: 'Ngày cưới', keys: ['weddingDates', 'weddingDate'],
    show: (p, nameOf) => Object.entries(p.weddingDates ?? {}).map(([id, d]) => `${nameOf(id)}: ${formatDate(d)}`).join('; ') || date(p.weddingDate),
  },
  { label: 'Chi', keys: ['branch'], show: (p) => text(p.branch) },
  { label: 'Vai vế', keys: ['title'], show: (p) => text(p.title) },
  { label: 'Tiểu sử', keys: ['bio'], show: (p) => text(p.bio) },
  { label: 'Ảnh', keys: ['photoUrl'], show: (p) => (p.photoUrl ? 'có ảnh' : EMPTY) },
  { label: 'Mộ phần', keys: ['burial'], show: (p) => presence(p.burial) },
  {
    label: 'Thờ tự', keys: ['worship'],
    show: (p, nameOf) => (p.worship ? [p.worship.caretakerId ? `người giữ hương hỏa: ${nameOf(p.worship.caretakerId)}` : null, p.worship.placeId || p.worship.notes ? 'nơi thờ' : null].filter(Boolean).join(', ') || EMPTY : EMPTY),
  },
  { label: 'Nơi ở', keys: ['homes'], show: (p) => (p.homes?.length ? p.homes.map((h) => clip(h.address, 40)).join('; ') : EMPTY) },
  { label: 'Liên hệ', keys: ['contact'], show: (p) => presence(p.contact) },
];

const PLACE_KINDS: Record<PlaceKind, string> = { [PlaceKind.Cemetery]: 'Khu mộ', [PlaceKind.Worship]: 'Nơi thờ tự' };

const PLACE_FIELDS: { label: string; keys: (keyof Place)[]; show: (p: Place, nameOf: NameOf) => string }[] = [
  { label: 'Tên', keys: ['name'], show: (p) => text(p.name) },
  { label: 'Loại', keys: ['kind'], show: (p) => PLACE_KINDS[p.kind] ?? text(p.kind) },
  { label: 'Địa chỉ', keys: ['address'], show: (p) => text(p.address) },
  { label: 'Tọa độ', keys: ['location'], show: (p) => (p.location ? `${p.location.lat.toFixed(5)}, ${p.location.lng.toFixed(5)}` : EMPTY) },
  { label: 'Người trông nom', keys: ['caretakerId'], show: (p, nameOf) => (p.caretakerId ? nameOf(p.caretakerId) : EMPTY) },
  { label: 'Ghi chú', keys: ['notes'], show: (p) => text(p.notes) },
];

/** Empty text, lists and maps count as not set: the form may save `{}` where there was nothing. */
const blank = (v: unknown) => v === undefined || v === null || v === '' || v === false
  || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v as object).length === 0);
const same = (a: unknown, b: unknown) => (blank(a) && blank(b)) || sameValue(a, b);

const fieldChanges = <T>(fields: { label: string; keys: (keyof T)[]; show: (v: T, nameOf: NameOf) => string }[], before: T, after: T, nameOf: NameOf): FieldChange[] => {
  const out: FieldChange[] = [];
  fields.forEach((f) => {
    if (f.keys.every((k) => same(before[k], after[k]))) return;
    const from = f.show(before, nameOf);
    const to = f.show(after, nameOf);
    // Rich fields whose summary did not change (e.g. a new grave photo) still count as edited.
    out.push({ label: f.label, from, to: from === to ? 'đã cập nhật' : to });
  });
  return out;
};

/**
 * Describes `changes` against `before` (the values they replace: the tree as it was, or a
 * proposal's `current`). `nameOf` names people referred to by id.
 */
export const describeChanges = (changes: TreeChanges, before: TreeChanges, nameOf: NameOf): EntityChange[] => {
  const out: EntityChange[] = [];
  Object.entries(changes.people).forEach(([id, next]) => {
    const old = before.people[id] ?? null;
    if (!old && !next) return;
    if (!old) out.push({ key: `person:${id}`, kind: 'person', action: 'add', name: next!.name, fields: fieldChanges(PERSON_FIELDS, { id, name: '', gender: next!.gender } as Person, next!, nameOf).filter((f) => f.to !== EMPTY && f.label !== 'Giới tính') });
    else if (!next) out.push({ key: `person:${id}`, kind: 'person', action: 'remove', name: old.name, fields: [] });
    else out.push({ key: `person:${id}`, kind: 'person', action: 'edit', name: next.name, fields: fieldChanges(PERSON_FIELDS, old, next, nameOf) });
  });
  Object.entries(changes.places).forEach(([id, next]) => {
    const old = before.places[id] ?? null;
    if (!old && !next) return;
    if (!old) out.push({ key: `place:${id}`, kind: 'place', action: 'add', name: next!.name, fields: [] });
    else if (!next) out.push({ key: `place:${id}`, kind: 'place', action: 'remove', name: old.name, fields: [] });
    else out.push({ key: `place:${id}`, kind: 'place', action: 'edit', name: next.name, fields: fieldChanges(PLACE_FIELDS, old, next, nameOf) });
  });
  return out;
};

/** Names for ids found in the changes themselves, then in the tree, else a placeholder. */
export const nameLookup = (...sources: (Record<string, { name: string } | null | undefined> | undefined)[]): NameOf =>
  (id) => {
    for (const source of sources) {
      const found = source?.[id];
      if (found?.name) return found.name;
    }
    return '(người không còn trong gia phả)';
  };
