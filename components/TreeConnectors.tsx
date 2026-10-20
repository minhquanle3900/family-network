import { memo } from 'react';
import { Connectors } from '../utils/connectors';
import { FamilyEdgeKind } from '../utils/layout';

const STROKES: Record<FamilyEdgeKind, { stroke: string; dash?: string }> = {
  birth: { stroke: '#94a3b8' },
  adopted: { stroke: '#10b981', dash: '6 4' },
  spouse: { stroke: '#f43f5e', dash: '5 5' },
};

/** Every line of the tree in one SVG, placed as a React Flow node under the cards. */
const TreeConnectors = memo(({ data }: { data: Connectors }) => (
  <svg width={data.width} height={data.height} className="block pointer-events-none" aria-hidden="true">
    <defs>
      <marker id="tree-arrow-adopted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0 0L10 5L0 10z" fill="#10b981" />
      </marker>
    </defs>
    {data.paths.map((path) => (
      <path
        key={path.id}
        d={path.d}
        fill="none"
        stroke={path.highlighted ? '#9333ea' : STROKES[path.kind].stroke}
        strokeWidth={path.highlighted ? 4 : 2}
        strokeDasharray={path.highlighted ? undefined : STROKES[path.kind].dash}
        className={path.highlighted ? 'tree-line-highlight' : undefined}
        markerEnd={path.kind === 'adopted' ? 'url(#tree-arrow-adopted)' : undefined}
      />
    ))}
    {data.paths.filter((path) => path.label).map((path) => (
      <g key={`label-${path.id}`} transform={`translate(${path.label!.x} ${path.label!.y})`}>
        <rect x={-24} y={-8} width={48} height={16} rx={4} fill="#ecfdf5" />
        <text textAnchor="middle" dominantBaseline="central" fontSize={10} fill="#047857">con nuôi</text>
      </g>
    ))}
  </svg>
));

export default TreeConnectors;
