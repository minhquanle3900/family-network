import { Gender, People, Person } from '../types';
import { getWeddingDate } from './marriage';
import { childrenIndex } from './relationshipPath';

const ORDINAL_WIVES = ['cả', 'hai', 'ba', 'tư', 'năm', 'sáu'];

const byBirth = (a: Person, b: Person) => (a.birthDate ?? '9999').localeCompare(b.birthDate ?? '9999');

/** Strips a trailing "(…)" note from a name: "Anh A (Cháu Đích Tôn)" → ["Anh A", "Cháu Đích Tôn"]. */
export const splitNameNote = (name: string): { main: string; note?: string } => {
  const match = name.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  return match && match[1] ? { main: match[1], note: match[2] } : { main: name };
};

/** Name without its "(…)" note, used inside role phrases such as "Vợ của Anh A". */
const shortName = (p: Person) => splitNameNote(p.name).main;

/**
 * Traditional position of each person in the family (vai vế), worked out from the data:
 * the founder (Thủy tổ), birth order among siblings (Trưởng nam, Thứ nam, Út nữ…), adoption,
 * and for those who married in, whose wife/husband they are (Vợ cả, Vợ hai… when several).
 * A person's own `title` always takes precedence.
 */
export const computeFamilyRoles = (people: People, rootId: string | null): Record<string, string> => {
  const roles: Record<string, string> = {};
  const list = Object.values(people) as Person[];
  const parentsOf = (p: Person) => [p.fatherId, p.motherId, p.adoptiveFatherId, p.adoptiveMotherId].filter((id): id is string => !!id && !!people[id]);

  // Descendants of the founder (by birth or adoption).
  const blood = new Set<string>();
  if (rootId && people[rootId]) {
    const children = childrenIndex(people);
    blood.add(rootId);
    for (let head = 0, queue = [rootId]; head < queue.length; head++) {
      children.get(queue[head])?.forEach((c) => { if (!blood.has(c)) { blood.add(c); queue.push(c); } });
    }
  }
  // Birth order is counted among the children of the same (first) parent and sex.
  const siblingsByParent = new Map<string, Person[]>();
  list.forEach((s) => {
    const parentId = s.fatherId ?? s.motherId;
    if (!parentId) return;
    const group = siblingsByParent.get(parentId);
    if (group) group.push(s); else siblingsByParent.set(parentId, [s]);
  });
  siblingsByParent.forEach((group) => group.sort(byBirth));

  list.forEach((p) => {
    if (p.title?.trim()) { roles[p.id] = p.title.trim(); return; }
    if (p.id === rootId && parentsOf(p).length === 0) { roles[p.id] = p.gender === Gender.Female ? 'Thủy tổ (bà)' : 'Thủy tổ'; return; }

    // Married into the family: "Vợ cả ông X", "Chồng bà Y".
    if (!blood.has(p.id)) {
      const partner = (p.spouseIds ?? []).map((id) => people[id]).find((s) => s && blood.has(s.id));
      if (partner) {
        const role = p.gender === Gender.Male ? 'Chồng' : 'Vợ';
        const wives = (partner.spouseIds ?? []).map((id) => people[id]).filter((s): s is Person => !!s && s.gender === p.gender);
        let rank = '';
        if (wives.length > 1) {
          wives.sort((a, b) => (getWeddingDate(partner, a) ?? a.birthDate ?? '9999').localeCompare(getWeddingDate(partner, b) ?? b.birthDate ?? '9999'));
          rank = ` ${ORDINAL_WIVES[wives.findIndex((w) => w.id === p.id)] ?? ''}`.trimEnd();
        }
        roles[p.id] = `${role}${rank} của ${shortName(partner)}`;
      }
      return;
    }

    // Child of the family: birth order among the same parent's children of the same sex.
    const adopted = !!(p.adoptiveFatherId || p.adoptiveMotherId) && !p.fatherId && !p.motherId;
    if (adopted) { roles[p.id] = p.gender === Gender.Female ? 'Con gái nuôi' : 'Con trai nuôi'; return; }
    const parentId = p.fatherId ?? p.motherId;
    if (!parentId) return;
    const sameSex = siblingsByParent.get(parentId)!.filter((s) => s.gender === p.gender);
    const rank = sameSex.findIndex((s) => s.id === p.id) + 1;
    const suffix = p.gender === Gender.Female ? 'nữ' : p.gender === Gender.Male ? 'nam' : '';
    if (!suffix) return;
    if (sameSex.length === 1) roles[p.id] = p.gender === Gender.Female ? 'Con gái duy nhất' : 'Con trai duy nhất';
    else if (rank === 1) roles[p.id] = `Trưởng ${suffix}`;
    else if (rank === sameSex.length) roles[p.id] = `Út ${suffix}`;
    else roles[p.id] = `Thứ ${suffix} (thứ ${rank})`;
  });
  return roles;
};

/**
 * Text under a person's name: their "(…)" name note and family position, skipping a note that
 * only repeats the branch ("Chi 1") or is already part of the position ("Con nuôi").
 */
export const nameAnnotation = (person: Person, role?: string): string => {
  const { note } = splitNameNote(person.name);
  const fold = (s?: string) => (s ?? '').toLowerCase().normalize('NFC').trim();
  const keepNote = note && fold(note) !== fold(person.branch) && !fold(role).includes(fold(note).replace(/^con /, ''));
  return [keepNote ? note : undefined, role].filter(Boolean).join(' · ');
};
