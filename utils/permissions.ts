import { FamilyTreeData, Person, Place } from '../types';
import { sameValue, TreeChanges } from './changes';
import { dateYear, isDeceased } from './dates';

/**
 * Who may change what in a shared tree. Used by the server, which enforces it, and by the app,
 * which only offers what the server will accept (and turns the rest into proposals).
 *
 * - admin (quản trị, e.g. the trưởng tộc): everything, plus members, invitations and share links;
 * - editor with no branches: every person and place;
 * - editor with branches: only people of those branches (chi), plus adding new places;
 * - viewer: nothing directly; may propose changes for review.
 */

export type Role = 'admin' | 'editor' | 'viewer';

export interface Membership {
  role: Role;
  /** Branches an editor may change; null means the whole tree. Ignored for other roles. */
  branches: string[] | null;
}

export const ROLE_LABELS: Record<Role, string> = { admin: 'Quản trị', editor: 'Biên tập', viewer: 'Chỉ xem' };

export const describeMembership = (m: Membership): string =>
  m.role === 'editor' && m.branches?.length ? `Biên tập ${m.branches.join(', ')}` : ROLE_LABELS[m.role];

export const canEditEverything = (m: Membership | null | undefined): boolean =>
  !!m && (m.role === 'admin' || (m.role === 'editor' && !m.branches?.length));

/** May this member change this person directly? */
export const canEditPerson = (m: Membership | null | undefined, person: Person | undefined): boolean => {
  if (!m) return false;
  if (canEditEverything(m)) return true;
  return m.role === 'editor' && !!person?.branch && !!m.branches?.includes(person.branch);
};

export type Decision = { allowed: true } | { allowed: false; reason: string; ids: string[] };

/** Fields that only point at other people; editing them is how links to an in-scope person change. */
const LINK_FIELDS = ['spouseIds', 'weddingDates', 'fatherId', 'motherId', 'adoptiveFatherId', 'adoptiveMotherId'] as const;

const withoutLinks = (p: Person) => {
  const copy: Record<string, unknown> = { ...p };
  LINK_FIELDS.forEach((f) => { delete copy[f]; });
  if (p.worship) copy.worship = { ...p.worship, caretakerId: undefined };
  return copy;
};

/** Ids a person's links point at, per field, so changed links can be compared. */
const linkTargets = (p: Person): Set<string> => new Set([
  ...(p.spouseIds ?? []).map((id) => `s:${id}`),
  ...Object.entries(p.weddingDates ?? {}).map(([id, date]) => `w:${id}:${date}`),
  ...LINK_FIELDS.slice(2).map((f) => `${f}:${p[f] ?? ''}`),
  `c:${p.worship?.caretakerId ?? ''}`,
]);

const targetId = (key: string) => key.split(':')[1] ?? '';

/**
 * A change to someone outside the editor's branches is still fine when it only adds or removes
 * links to people inside them — e.g. the wife (other branch) of a man being deleted loses him
 * from her spouses.
 */
const onlyLinksTo = (before: Person, after: Person, inScope: (id: string) => boolean): boolean => {
  if (!sameValue(withoutLinks(before), withoutLinks(after))) return false;
  const a = linkTargets(before);
  const b = linkTargets(after);
  const changed = [...a].filter((k) => !b.has(k)).concat([...b].filter((k) => !a.has(k)));
  return changed.every((k) => targetId(k) === '' || inScope(targetId(k)));
};

/** Whether the member may apply these changes directly (otherwise they can only propose them). */
export const checkChanges = (m: Membership | null | undefined, before: FamilyTreeData, changes: TreeChanges): Decision => {
  if (!m) return { allowed: false, reason: 'Chưa đăng nhập vào gia phả này.', ids: [] };
  if (m.role === 'viewer') return { allowed: false, reason: 'Bạn chỉ có quyền xem; thay đổi sẽ được gửi thành đề xuất.', ids: [] };
  if (canEditEverything(m)) return { allowed: true };

  const branches = m.branches ?? [];
  const inBranch = (p: Person | null | undefined) => !!p?.branch && branches.includes(p.branch);
  const inScope = (id: string) => inBranch(before.people[id]) || inBranch(changes.people[id]);
  const denied: string[] = [];

  if ('rootId' in changes) denied.push('root');
  Object.entries(changes.people).forEach(([id, next]) => {
    const old = before.people[id];
    const own = (!old || inBranch(old)) && (!next || inBranch(next));
    if (!own && !(old && next && onlyLinksTo(old, next, inScope))) denied.push(id);
  });
  Object.entries(changes.places).forEach(([id, next]) => {
    const old = before.places[id];
    if (!old) return; // a new cemetery or ancestral hall
    const onlyCaretakerLeft = next && sameValue({ ...old, caretakerId: undefined }, { ...next, caretakerId: undefined })
      && (!old.caretakerId || inScope(old.caretakerId)) && !next.caretakerId;
    if (!onlyCaretakerLeft) denied.push(`place:${id}`);
  });

  if (denied.length === 0) return { allowed: true };
  return {
    allowed: false,
    reason: `Bạn chỉ được sửa ${branches.join(', ')}; thay đổi ngoài phạm vi đó sẽ được gửi thành đề xuất.`,
    ids: denied,
  };
};

/**
 * The tree as shown through a public share link: living people keep their name, years and
 * family links, but not phone numbers, addresses or exact birth dates.
 */
export const redactForPublic = (data: FamilyTreeData, today: Date = new Date()): FamilyTreeData => {
  const people: FamilyTreeData['people'] = {};
  Object.values(data.people).forEach((p) => {
    if (isDeceased(p, today)) { people[p.id] = p; return; }
    const { contact: _contact, homes: _homes, ...rest } = p;
    const year = dateYear(p.birthDate);
    people[p.id] = { ...rest, birthDate: year === null ? undefined : String(year) };
  });
  const places: Record<string, Place> = {};
  Object.values(data.places).forEach((place) => { places[place.id] = place; });
  return { people, places, rootId: data.rootId };
};
