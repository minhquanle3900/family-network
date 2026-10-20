import dagre from 'dagre';
import { People, Person, Gender } from '../types';

export const NODE_WIDTH = 176;
// Tallest node: avatar, two-line name, years, chips (branch, lifespan, giỗ) and collapse toggle.
export const NODE_HEIGHT = 190;
const SPOUSE_GAP = 40;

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

/**
 * Lays out the tree under `rootId`: the root's descendants (by birth or adoption) plus,
 * optionally, the spouses who married into the family. Each descendant and their
 * married-in spouses form one "couple unit" laid out side by side, so spouses share a
 * generation row; dagre then arranges the units by generation.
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
  const depth: Record<string, number> = { [rootId]: 0 };
  for (const queue = [rootId]; queue.length > 0;) {
    const id = queue.shift()!;
    lineage.push(id);
    const children = [...new Set(childrenOf.get(id) ?? [])];
    childCounts[id] = children.length;
    if (collapsed.has(id)) continue;
    children.sort(byBirth(people)).forEach((childId) => {
      if (depth[childId] === undefined) depth[childId] = depth[id] + 1;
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
    spouses.forEach((sid) => { unitOf.set(sid, id); depth[sid] = depth[id]; });
    unitMembers.set(id, person.gender === Gender.Female ? [...spouses, id] : [id, ...spouses]);
  });

  const unitWidth = (unitId: string) => {
    const count = unitMembers.get(unitId)!.length;
    return count * NODE_WIDTH + (count - 1) * SPOUSE_GAP;
  };

  // 3. Parent → child edges. The first parent found in the tree drives the layout;
  // any other shown parent (e.g. an adoptive one) still gets an edge.
  const edges: FamilyGraphEdge[] = [];
  const layoutEdges: [string, string][] = [];
  lineage.forEach((childId) => {
    if (childId === rootId) return;
    const child = people[childId];
    const candidates: [string | undefined, FamilyEdgeKind][] = [
      [child.fatherId, 'birth'], [child.motherId, 'birth'],
      [child.adoptiveFatherId, 'adopted'], [child.adoptiveMotherId, 'adopted'],
    ];
    // Link each kind (birth/adopted) once: from the father if shown, else the mother.
    const linkedKinds = new Set<FamilyEdgeKind>();
    candidates.forEach(([parentId, kind]) => {
      if (!parentId || !unitOf.has(parentId) || linkedKinds.has(kind)) return;
      linkedKinds.add(kind);
      edges.push({ id: `e-${parentId}-${childId}`, source: parentId, target: childId, kind, sourceHandle: 'bottom', targetHandle: 'top' });
      if (layoutEdges.every(([, target]) => target !== childId)) layoutEdges.push([unitOf.get(parentId)!, childId]);
    });
  });

  // 4. Layout the units.
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: 'TB', nodesep: 60, ranksep: 90 });
  lineage.forEach((unitId) => graph.setNode(unitId, { width: unitWidth(unitId), height: NODE_HEIGHT }));
  layoutEdges.forEach(([source, target]) => graph.setEdge(source, target));
  dagre.layout(graph);

  const positions: FamilyGraph['positions'] = {};
  lineage.forEach((unitId) => {
    const { x, y } = graph.node(unitId);
    const left = x - unitWidth(unitId) / 2;
    unitMembers.get(unitId)!.forEach((memberId, index) => {
      positions[memberId] = { x: left + index * (NODE_WIDTH + SPOUSE_GAP), y: y - NODE_HEIGHT / 2 };
    });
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
