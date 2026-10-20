import { People, Person } from '../types';
import { AncestorInfo, findRelationship, getAncestors } from './relationship';
import { childrenIndex } from './relationshipPath';

/**
 * Everyone in the tree placed relative to one person — "me", the viewer who said who they are:
 * what I call them, what they call me, which side of the family they are on and how many
 * links away. Built for thousands of people at once (cached ancestors and children).
 */

export type KinGroup = 'family' | 'paternal' | 'maternal' | 'descendants' | 'spouseSide' | 'other';

export const KIN_GROUPS: { key: KinGroup; label: string; hint: string }[] = [
  { key: 'family', label: 'Gia đình', hint: 'Cha mẹ, vợ/chồng, anh chị em, các con và các cháu con anh chị em' },
  { key: 'paternal', label: 'Bên nội', hint: 'Họ hàng bên cha, kể cả dâu, rể bên đó' },
  { key: 'maternal', label: 'Bên ngoại', hint: 'Họ hàng bên mẹ, kể cả dâu, rể bên đó' },
  { key: 'descendants', label: 'Con cháu', hint: 'Cháu, chắt của bạn và dâu, rể' },
  { key: 'spouseSide', label: 'Bên vợ/chồng', hint: 'Gia đình nhà vợ hoặc nhà chồng' },
  { key: 'other', label: 'Họ hàng xa', hint: 'Liên hệ qua nhiều cuộc hôn nhân' },
];

export interface Kin {
  id: string;
  group: KinGroup;
  /** Links (parent, child, marriage) between me and this person. */
  distance: number;
  /** What this person is to me, e.g. "Bác", "Anh họ (chung cụ)", "Mẹ vợ". */
  relation: string;
  /** Short form of `relation` for badges ("Bác", "Anh họ"), or null when there is no named relation. */
  call: string | null;
  /** What I am to this person, e.g. "Cháu". */
  reverse: string;
}

/**
 * Badge-sized form of a relation: "Con trai (ruột)" → "Con trai", "Cụ (bên nội)" → "Cụ nội",
 * "Anh họ (chung cụ)" → "Anh họ", "Cha (nuôi)" → "Cha nuôi". Null when unrelated.
 */
export const callTerm = (relation: string): string | null => {
  if (/^(Không|Chính họ)/.test(relation)) return null;
  return relation
    .replace(/^(Cụ|Kỵ|Chắt|Chút) \(bên (nội|ngoại)\)$/, '$1 $2')
    .replace(/ \(bên (nội|ngoại)\)/, '')
    .replace(/ \((ruột|chung [^)]*|cùng [^)]*)\)/g, '')
    .replace(/ \(nuôi\)/, ' nuôi')
    .replace(/ ruột$/, '')
    .replace(/^Cháu \(gọi bằng [^)]*\)$/, 'Cháu');
};

const parentIdsOf = (p: Person) => [p.fatherId, p.motherId, p.adoptiveFatherId, p.adoptiveMotherId].filter((id): id is string => !!id);

const sharesAncestor = (a: Map<string, AncestorInfo>, b: Map<string, AncestorInfo>) => {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  for (const id of small.keys()) if (large.has(id)) return true;
  return false;
};

/** Links between `fromId` and everyone reachable through parents, children and marriages. */
export const familyDistances = (people: People, fromId: string): Map<string, number> => {
  const distance = new Map<string, number>([[fromId, 0]]);
  const children = childrenIndex(people);
  for (let head = 0, queue = [fromId]; head < queue.length; head++) {
    const id = queue[head];
    const p = people[id];
    if (!p) continue;
    for (const next of [...parentIdsOf(p), ...(children.get(id) ?? []), ...(p.spouseIds ?? [])]) {
      if (people[next] && !distance.has(next)) {
        distance.set(next, distance.get(id)! + 1);
        queue.push(next);
      }
    }
  }
  return distance;
};

/** Every relative of `meId` (everyone connected to them), keyed by id; `meId` itself is not included. */
export const computeKinship = (people: People, meId: string): Map<string, Kin> => {
  const result = new Map<string, Kin>();
  const me = people[meId];
  if (!me) return result;

  const myParents = new Set(parentIdsOf(me).filter((id) => people[id]));
  const mySpouses = (me.spouseIds ?? []).filter((id) => people[id]);
  const sideOf = (parentIds: (string | undefined)[]) => {
    const side = new Set<string>();
    parentIds.forEach((id) => { if (id && people[id]) getAncestors(people, id).forEach((_, ancestor) => side.add(ancestor)); });
    return side;
  };
  const paternal = sideOf([me.fatherId, me.adoptiveFatherId]);
  const maternal = sideOf([me.motherId, me.adoptiveMotherId]);

  /** Side of a blood relative of mine, or null when not related by blood. */
  const bloodGroup = (id: string): KinGroup | null => {
    const p = people[id];
    if (myParents.has(id)) return 'family';
    const ancestors = getAncestors(people, id);
    if (ancestors.has(meId)) return parentIdsOf(p).includes(meId) ? 'family' : 'descendants';
    // Siblings and their descendants come from my own parents.
    for (const parent of myParents) if (ancestors.has(parent)) return 'family';
    for (const ancestor of ancestors.keys()) if (paternal.has(ancestor)) return 'paternal';
    for (const ancestor of ancestors.keys()) if (maternal.has(ancestor)) return 'maternal';
    return null;
  };

  const spouseAncestors = mySpouses.map((id) => getAncestors(people, id));
  const onSpouseSide = (id: string) => spouseAncestors.some((a) => sharesAncestor(getAncestors(people, id), a));

  const groupOf = (id: string): KinGroup => {
    if (mySpouses.includes(id)) return 'family';
    const blood = bloodGroup(id);
    if (blood) return blood;
    const spouses = (people[id].spouseIds ?? []).filter((s) => people[s] && s !== meId);
    // Married into one side of my family: counted with that side (thím, mợ, dượng, chị dâu…).
    for (const spouse of spouses) {
      const side = bloodGroup(spouse);
      if (side) return side;
    }
    if (onSpouseSide(id) || spouses.some(onSpouseSide)) return 'spouseSide';
    return 'other';
  };

  familyDistances(people, meId).forEach((distance, id) => {
    if (id === meId) return;
    const relation = findRelationship(people, id, meId);
    result.set(id, {
      id,
      group: groupOf(id),
      distance,
      relation,
      call: callTerm(relation),
      reverse: findRelationship(people, meId, id),
    });
  });
  return result;
};
