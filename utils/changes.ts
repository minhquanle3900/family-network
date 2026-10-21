import { FamilyTreeData, Person, Place } from '../types';

/**
 * A change to the tree as the entities it touches: the new value of every person and place
 * that was added or edited, null for those removed. The same format carries edits to the
 * server, proposals waiting for review and the history of changes, and lets the server check
 * permissions person by person.
 */
export interface TreeChanges {
  people: Record<string, Person | null>;
  places: Record<string, Place | null>;
  /** The new founder, only when it changed. */
  rootId?: string | null;
}

/** Deep equality for JSON-like values, independent of key order. */
export const sameValue = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const other = b as unknown[];
    return a.length === other.length && a.every((v, i) => sameValue(v, other[i]));
  }
  // Undefined fields count as absent, as they are after a JSON round trip.
  const keys = (o: object) => Object.keys(o).filter((k) => (o as Record<string, unknown>)[k] !== undefined);
  const ka = keys(a);
  const kb = keys(b);
  return ka.length === kb.length && ka.every((k) => sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
};

const diffRecords = <T>(before: Record<string, T>, after: Record<string, T>): Record<string, T | null> => {
  const out: Record<string, T | null> = {};
  for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const old = before[id];
    const next = after[id];
    if (old === next) continue;
    if (next === undefined) out[id] = null;
    else if (old === undefined || !sameValue(old, next)) out[id] = next;
  }
  return out;
};

export const diffTrees = (before: FamilyTreeData, after: FamilyTreeData): TreeChanges => ({
  people: diffRecords(before.people, after.people),
  places: diffRecords(before.places, after.places),
  ...(before.rootId !== after.rootId ? { rootId: after.rootId } : {}),
});

export const isEmptyChanges = (changes: TreeChanges): boolean =>
  Object.keys(changes.people).length === 0 && Object.keys(changes.places).length === 0 && !('rootId' in changes);

/** Ids of every person and place the changes touch, prefixed so the two never collide. */
export const touchedKeys = (changes: TreeChanges): string[] => [
  ...Object.keys(changes.people).map((id) => `person:${id}`),
  ...Object.keys(changes.places).map((id) => `place:${id}`),
  ...('rootId' in changes ? ['root'] : []),
];

/** The values `changes` replace in `data` (null for what did not exist yet), to show or undo them. */
export const valuesBefore = (data: FamilyTreeData, changes: TreeChanges): TreeChanges => ({
  people: Object.fromEntries(Object.keys(changes.people).map((id) => [id, data.people[id] ?? null])),
  places: Object.fromEntries(Object.keys(changes.places).map((id) => [id, data.places[id] ?? null])),
  ...('rootId' in changes ? { rootId: data.rootId } : {}),
});

export const applyChanges = (data: FamilyTreeData, changes: TreeChanges): FamilyTreeData => {
  const people = { ...data.people };
  Object.entries(changes.people).forEach(([id, person]) => { if (person) people[id] = person; else delete people[id]; });
  const places = { ...data.places };
  Object.entries(changes.places).forEach(([id, place]) => { if (place) places[id] = place; else delete places[id]; });
  const rootId = 'rootId' in changes ? changes.rootId ?? null : data.rootId;
  return { ...data, people, places, rootId: rootId && people[rootId] ? rootId : rootId === null ? null : data.rootId };
};

/** Short description for history and review lists: "Thêm A; sửa B, C; xoá D". */
export const summarizeChanges = (before: FamilyTreeData, changes: TreeChanges): string => {
  const added: string[] = [];
  const edited: string[] = [];
  const removed: string[] = [];
  Object.entries(changes.people).forEach(([id, p]) => {
    if (!p) removed.push(before.people[id]?.name ?? id);
    else if (!before.people[id]) added.push(p.name);
    else edited.push(p.name);
  });
  const list = (verb: string, names: string[]) => (names.length === 0 ? null
    : `${verb} ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` và ${names.length - 3} người khác` : ''}`);
  const placeCount = Object.keys(changes.places).length;
  const parts = [list('thêm', added), list('sửa', edited), list('xoá', removed), placeCount ? `${placeCount} địa điểm` : null].filter(Boolean) as string[];
  const text = parts.join('; ') || ('rootId' in changes ? 'đổi thủy tổ' : 'không thay đổi');
  return text.charAt(0).toUpperCase() + text.slice(1);
};
