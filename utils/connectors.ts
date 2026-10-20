import { FamilyEdgeKind, FamilyGraph, NODE_HEIGHT, NODE_WIDTH } from './layout';

/**
 * The lines of the tree as SVG paths, drawn in one layer under the cards. They depend only on
 * the layout, so every line shows even while the cards at its ends are off screen and not
 * rendered (React Flow's own edges need both cards measured first).
 */

/** Lines leave a parent from inside its card (they run under the cards), below the shortest card's content. */
const LINE_START = 150;
/** Height of the marriage line, level with the avatars. */
const SPOUSE_LINE_Y = 84;
/** The horizontal "bus" joining siblings runs this far above the children's row. */
const BUS_ABOVE_CHILD = 30;
const CORNER = 10;
const PADDING = 40;
/** Cards are at most this tall (the tallest content), for the layer's bounds. */
const TALLEST_CARD = NODE_HEIGHT + 40;

export interface ConnectorPath {
  id: string;
  d: string;
  kind: FamilyEdgeKind;
  /** On the relationship path being shown. */
  highlighted: boolean;
  /** Where to write "con nuôi" on an adoption line. */
  label?: { x: number; y: number };
}

export interface Connectors {
  /** Top-left corner of the layer in tree coordinates; paths are relative to it. */
  x: number;
  y: number;
  width: number;
  height: number;
  paths: ConnectorPath[];
}

/** Down from the parent, along the bus, down to the child, with rounded corners. */
const familyPath = (sx: number, sy: number, tx: number, ty: number): string => {
  const bus = ty - BUS_ABOVE_CHILD;
  if (Math.abs(sx - tx) < 1 || bus <= sy + CORNER) return `M${sx} ${sy}L${tx} ${ty}`;
  const dir = tx > sx ? 1 : -1;
  const r = Math.min(CORNER, Math.abs(tx - sx) / 2);
  return `M${sx} ${sy}V${bus - r}Q${sx} ${bus} ${sx + dir * r} ${bus}H${tx - dir * r}Q${tx} ${bus} ${tx} ${bus + r}V${ty}`;
};

/** `highlighted` holds "source|target" pairs of the relationship path. */
export const buildConnectors = (graph: FamilyGraph, highlighted: ReadonlySet<string> = new Set()): Connectors | null => {
  const points = Object.values(graph.positions);
  if (points.length === 0) return null;
  const x = Math.min(...points.map((p) => p.x)) - PADDING;
  const y = Math.min(...points.map((p) => p.y)) - PADDING;
  const width = Math.max(...points.map((p) => p.x)) + NODE_WIDTH + PADDING - x;
  const height = Math.max(...points.map((p) => p.y)) + TALLEST_CARD + PADDING - y;

  const paths: ConnectorPath[] = [];
  graph.edges.forEach((edge) => {
    const from = graph.positions[edge.source];
    const to = graph.positions[edge.target];
    if (!from || !to) return;
    const isHighlighted = highlighted.has(`${edge.source}|${edge.target}`);
    if (edge.kind === 'spouse') {
      // Left partner's right side to the right partner's left side.
      paths.push({
        id: edge.id, kind: edge.kind, highlighted: isHighlighted,
        d: `M${from.x + NODE_WIDTH - x} ${from.y + SPOUSE_LINE_Y - y}L${to.x - x} ${to.y + SPOUSE_LINE_Y - y}`,
      });
      return;
    }
    const sx = from.x + NODE_WIDTH / 2 - x;
    const tx = to.x + NODE_WIDTH / 2 - x;
    const ty = to.y - y;
    paths.push({
      id: edge.id, kind: edge.kind, highlighted: isHighlighted,
      d: familyPath(sx, from.y + LINE_START - y, tx, ty),
      ...(edge.kind === 'adopted' ? { label: { x: tx, y: ty - BUS_ABOVE_CHILD / 2 } } : {}),
    });
  });
  // Highlighted lines last, so they are drawn on top.
  paths.sort((a, b) => Number(a.highlighted) - Number(b.highlighted));
  return { x, y, width, height, paths };
};
