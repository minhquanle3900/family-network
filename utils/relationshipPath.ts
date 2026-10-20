import { Gender, People, Person } from '../types';

export interface PathStep {
  id: string;
  /** How this person relates to the previous one in the path, e.g. "cha", "con gái", "vợ". */
  label?: string;
}

type EdgeKind = 'parent' | 'child' | 'spouse';

const byGender = (p: Person | undefined, male: string, female: string, other: string) =>
  p?.gender === Gender.Male ? male : p?.gender === Gender.Female ? female : other;

/** Neighbours of a person with the label of the neighbour relative to them. */
const neighbours = (people: People, childrenOf: Map<string, string[]>, id: string, withSpouses: boolean) => {
  const p = people[id];
  const result: { id: string; kind: EdgeKind; label: string }[] = [];
  if (!p) return result;
  const parents: [string | undefined, boolean][] = [[p.fatherId, false], [p.motherId, false], [p.adoptiveFatherId, true], [p.adoptiveMotherId, true]];
  parents.forEach(([parentId, adopted]) => {
    if (!parentId || !people[parentId]) return;
    const parent = people[parentId];
    result.push({ id: parentId, kind: 'parent', label: `${byGender(parent, 'cha', 'mẹ', 'cha/mẹ')}${adopted ? ' nuôi' : ''}` });
  });
  (childrenOf.get(id) ?? []).forEach((childId) => {
    const child = people[childId];
    const adopted = child.adoptiveFatherId === id || child.adoptiveMotherId === id;
    result.push({ id: childId, kind: 'child', label: `${byGender(child, 'con trai', 'con gái', 'con')}${adopted ? ' nuôi' : ''}` });
  });
  if (withSpouses) {
    p.spouseIds?.forEach((sid) => {
      if (people[sid]) result.push({ id: sid, kind: 'spouse', label: byGender(people[sid], 'chồng', 'vợ', 'vợ/chồng') });
    });
  }
  return result;
};

/**
 * Shortest chain of family links (parent, child, spouse) from `fromId` to `toId`; between
 * chains of equal length, the one with fewer marriages wins.
 */
export const findRelationshipPath = (people: People, fromId: string, toId: string): PathStep[] | null => {
  if (!people[fromId] || !people[toId]) return null;
  if (fromId === toId) return [{ id: fromId }];

  const childrenOf = new Map<string, string[]>();
  (Object.values(people) as Person[]).forEach((c) => {
    [c.fatherId, c.motherId, c.adoptiveFatherId, c.adoptiveMotherId].forEach((parentId) => {
      if (parentId && people[parentId]) childrenOf.set(parentId, [...new Set([...(childrenOf.get(parentId) ?? []), c.id])]);
    });
  });

  // Dijkstra over family links. A marriage costs slightly more than a parent/child link, so
  // among equally short chains the one through blood relatives (common ancestors) wins.
  const cost = (kind: EdgeKind) => (kind === 'spouse' ? 1.01 : 1);
  const dist = new Map<string, number>([[fromId, 0]]);
  const previous = new Map<string, { from: string; label: string }>();
  const done = new Set<string>();
  while (true) {
    let current: string | null = null;
    dist.forEach((d, id) => { if (!done.has(id) && (current === null || d < dist.get(current)!)) current = id; });
    if (current === null || current === toId) break;
    done.add(current);
    for (const next of neighbours(people, childrenOf, current, true)) {
      const d = dist.get(current)! + cost(next.kind);
      if (d < (dist.get(next.id) ?? Infinity)) {
        dist.set(next.id, d);
        previous.set(next.id, { from: current, label: next.label });
      }
    }
  }
  if (!dist.has(toId)) return null;
  const steps: PathStep[] = [];
  for (let id: string | undefined = toId; id; id = previous.get(id)?.from) {
    steps.unshift({ id, label: previous.get(id)?.label });
    if (id === fromId) break;
  }
  return steps;
};

/** Generation number of everyone reachable from the root (root = 1); spouses share their partner's. */
export const getGenerations = (people: People, rootId: string | null): Map<string, number> => {
  const gen = new Map<string, number>();
  if (!rootId || !people[rootId]) return gen;
  const list = Object.values(people) as Person[];
  const queue = [rootId];
  gen.set(rootId, 1);
  while (queue.length > 0) {
    const id = queue.shift()!;
    const g = gen.get(id)!;
    people[id]?.spouseIds?.forEach((s) => { if (people[s] && !gen.has(s)) { gen.set(s, g); queue.push(s); } });
    list.forEach((c) => {
      if ([c.fatherId, c.motherId, c.adoptiveFatherId, c.adoptiveMotherId].includes(id) && !gen.has(c.id)) {
        gen.set(c.id, g + 1);
        queue.push(c.id);
      }
    });
  }
  return gen;
};

/** The parentless person with the most descendants: the most likely clan founder. */
export const pickRootId = (people: People): string | null => {
  const list = Object.values(people) as Person[];
  const kids = new Map<string, string[]>();
  list.forEach((p) => {
    [p.fatherId, p.motherId, p.adoptiveFatherId, p.adoptiveMotherId].forEach((parentId) => {
      if (parentId) kids.set(parentId, [...(kids.get(parentId) ?? []), p.id]);
    });
  });
  const countDescendants = (id: string): number => {
    const seen = new Set<string>();
    const queue = [id];
    while (queue.length > 0) (kids.get(queue.shift()!) ?? []).forEach((k) => { if (!seen.has(k)) { seen.add(k); queue.push(k); } });
    return seen.size;
  };
  let best: string | null = null;
  let bestCount = -1;
  list
    .filter((p) => !p.fatherId && !p.motherId && !p.adoptiveFatherId && !p.adoptiveMotherId)
    .forEach((p) => {
      const count = countDescendants(p.id);
      if (count > bestCount) { best = p.id; bestCount = count; }
    });
  return best ?? list[0]?.id ?? null;
};
