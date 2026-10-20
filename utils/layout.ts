import { People, Person, Gender } from '../types';

export const NODE_WIDTH = 176;
// Tallest node: avatar, two-line name, years, chips (branch, lifespan, giỗ) and collapse toggle.
export const NODE_HEIGHT = 190;
const SPOUSE_GAP = 40;
/** Horizontal gap between neighbouring families, and vertical gap between generations. */
const SIBLING_GAP = 60;
const RANK_GAP = 90;

export type FamilyEdgeKind = 'birth' | 'adopted' | 'spouse';

export interface FamilyGraphEdge {
  id: string;
  source: string;
  target: string;
  kind: FamilyEdgeKind;
  sourceHandle: 'bottom' | 'right';
  targetHandle: 'top' | 'left';
}

export interface FamilyGraph {
  /** Top-left position of every person shown. */
  positions: Record<string, { x: number; y: number }>;
  edges: FamilyGraphEdge[];
  /** Number of children of each descendant (including hidden ones), for the collapse toggle. */
  childCounts: Record<string, number>;
  /** Generation row of each person shown, 0 for the root's row. */
  depth: Record<string, number>;
}

const byBirth = (people: People) => (a: string, b: string) =>
  (people[a]?.birthDate ?? '9999').localeCompare(people[b]?.birthDate ?? '9999');

/** Left and right edge of a subtree on each row below its root, relative to the root's centre. */
interface Contour {
  left: number[];
  right: number[];
}

/**
 * Lays out the tree under `rootId`: the root's descendants (by birth or adoption) plus,
 * optionally, the spouses who married into the family. Each descendant and their
 * married-in spouses form one "couple unit" laid out side by side, so spouses share a
 * generation row; the units are then placed as a tidy tree (each family centred over its
 * children, neighbouring subtrees pushed together as far as their shapes allow).
 * Runs in linear time in the number of people times generations, so thousands of people
 * lay out instantly.
 */
export const buildFamilyGraph = (
  people: People,
  rootId: string,
  showSpouses: boolean,
  /** Descendants whose own descendants are hidden (collapsed branches). */
  collapsed: ReadonlySet<string> = new Set(),
): FamilyGraph => {
  if (!people[rootId]) return { positions: {}, edges: [], childCounts: {}, depth: {} };

  const childrenOf = new Map<string, string[]>();
  (Object.values(people) as Person[]).forEach((p) => {
    [p.fatherId, p.motherId, p.adoptiveFatherId, p.adoptiveMotherId].forEach((parentId) => {
      if (parentId && people[parentId]) childrenOf.set(parentId, [...(childrenOf.get(parentId) ?? []), p.id]);
    });
  });

  // 1. The blood line: root and all descendants, eldest first within each family.
  const lineage: string[] = [];
  const inLineage = new Set<string>([rootId]);
  const childCounts: Record<string, number> = {};
  for (let head = 0, queue = [rootId]; head < queue.length; head++) {
    const id = queue[head];
    lineage.push(id);
    const children = [...new Set(childrenOf.get(id) ?? [])];
    childCounts[id] = children.length;
    if (collapsed.has(id)) continue;
    children.sort(byBirth(people)).forEach((childId) => {
      if (!inLineage.has(childId)) {
        inLineage.add(childId);
        queue.push(childId);
      }
    });
  }

  // 2. Couple units: a descendant plus spouses who are not descendants themselves.
  // Husbands sit left of their wives, as in a traditional gia phả.
  const unitOf = new Map<string, string>();
  const unitMembers = new Map<string, string[]>();
  lineage.forEach((id) => unitOf.set(id, id));
  lineage.forEach((id) => {
    const person = people[id];
    const spouses = showSpouses
      ? (person.spouseIds ?? []).filter((sid) => people[sid] && !unitOf.has(sid))
      : [];
    spouses.forEach((sid) => unitOf.set(sid, id));
    unitMembers.set(id, person.gender === Gender.Female ? [...spouses, id] : [id, ...spouses]);
  });

  const unitWidth = (unitId: string) => {
    const count = unitMembers.get(unitId)!.length;
    return count * NODE_WIDTH + (count - 1) * SPOUSE_GAP;
  };

  // 3. Parent → child edges. The first parent found in the tree places the child;
  // any other shown parent (e.g. an adoptive one) still gets an edge.
  const edges: FamilyGraphEdge[] = [];
  const layoutChildren = new Map<string, string[]>();
  /** Sort key of a child within its family: under its mother (when several wives), then by birth. */
  const familyOrder = new Map<string, number>();
  lineage.forEach((childId) => {
    if (childId === rootId) return;
    const child = people[childId];
    const candidates: [string | undefined, FamilyEdgeKind][] = [
      [child.fatherId, 'birth'], [child.motherId, 'birth'],
      [child.adoptiveFatherId, 'adopted'], [child.adoptiveMotherId, 'adopted'],
    ];
    // Link each kind (birth/adopted) once: from the father if shown, else the mother.
    const linkedKinds = new Set<FamilyEdgeKind>();
    let placedUnder: string | undefined;
    candidates.forEach(([parentId, kind]) => {
      if (!parentId || !unitOf.has(parentId) || linkedKinds.has(kind)) return;
      linkedKinds.add(kind);
      edges.push({ id: `e-${parentId}-${childId}`, source: parentId, target: childId, kind, sourceHandle: 'bottom', targetHandle: 'top' });
      if (!placedUnder) {
        placedUnder = unitOf.get(parentId)!;
        layoutChildren.set(placedUnder, [...(layoutChildren.get(placedUnder) ?? []), childId]);
      }
    });
    const members = placedUnder ? unitMembers.get(placedUnder)! : [];
    const motherIndex = Math.max(0, ...[child.motherId, child.adoptiveMotherId, child.fatherId].map((id) => (id && id !== placedUnder ? members.indexOf(id) : -1)));
    familyOrder.set(childId, motherIndex);
  });
  const birth = byBirth(people);
  layoutChildren.forEach((kids) => kids.sort((a, b) => familyOrder.get(a)! - familyOrder.get(b)! || birth(a, b)));

  // 4. Tidy tree: each subtree's contour per row; siblings are pushed right until no row
  // overlaps, then the parent is centred over its first and last child.
  const offset = new Map<string, number>();
  const visited = new Set<string>();
  const shape = (unitId: string): Contour => {
    visited.add(unitId);
    const half = unitWidth(unitId) / 2;
    const kids = (layoutChildren.get(unitId) ?? []).filter((k) => !visited.has(k));
    if (kids.length === 0) return { left: [-half], right: [half] };
    const centers: number[] = [];
    const left: number[] = [];
    const right: number[] = [];
    kids.forEach((kid, i) => {
      const sub = shape(kid);
      let center = 0;
      if (i > 0) {
        center = -Infinity;
        for (let row = 0; row < Math.min(right.length, sub.left.length); row++) center = Math.max(center, right[row] - sub.left[row] + SIBLING_GAP);
      }
      centers.push(center);
      sub.left.forEach((x, row) => { left[row] = Math.min(left[row] ?? Infinity, x + center); });
      sub.right.forEach((x, row) => { right[row] = Math.max(right[row] ?? -Infinity, x + center); });
    });
    const mid = (centers[0] + centers[centers.length - 1]) / 2;
    kids.forEach((kid, i) => offset.set(kid, centers[i] - mid));
    return { left: [-half, ...left.map((x) => x - mid)], right: [half, ...right.map((x) => x - mid)] };
  };

  const positions: FamilyGraph['positions'] = {};
  const depth: Record<string, number> = {};
  let maxRight = -Infinity;
  const place = (unitId: string, center: number, row: number) => {
    const left = center - unitWidth(unitId) / 2;
    maxRight = Math.max(maxRight, left + unitWidth(unitId));
    unitMembers.get(unitId)!.forEach((memberId, index) => {
      positions[memberId] = { x: left + index * (NODE_WIDTH + SPOUSE_GAP), y: row * (NODE_HEIGHT + RANK_GAP) };
      depth[memberId] = row;
    });
    (layoutChildren.get(unitId) ?? []).forEach((kid) => {
      if (offset.has(kid) && positions[kid] === undefined) place(kid, center + offset.get(kid)!, row + 1);
    });
  };
  shape(rootId);
  place(rootId, 0, 0);
  // Only possible with cyclic parent links in bad data: show the rest to the right, not lost.
  lineage.forEach((unitId) => {
    if (positions[unitId] !== undefined) return;
    const contour = shape(unitId);
    const leftmost = Math.min(...contour.left);
    place(unitId, maxRight + SIBLING_GAP - leftmost, 0);
  });

  // 5. Marriage edges between every shown couple, including two descendants who married
  // each other (e.g. across branches), drawn from the left partner to the right one.
  if (showSpouses) {
    Object.keys(positions).forEach((id) => {
      people[id].spouseIds?.forEach((sid) => {
        if (!positions[sid] || id > sid) return;
        const [left, right] = positions[id].x <= positions[sid].x ? [id, sid] : [sid, id];
        edges.push({ id: `s-${id}-${sid}`, source: left, target: right, kind: 'spouse', sourceHandle: 'right', targetHandle: 'left' });
      });
    });
  }

  return { positions, edges, childCounts, depth };
};
