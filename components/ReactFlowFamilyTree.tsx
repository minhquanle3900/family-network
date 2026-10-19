import React, { useEffect, useMemo } from 'react';
import ReactFlow, {
  ReactFlowProvider,
  useNodesState,
  useEdgesState,
  useReactFlow,
  Controls,
  MiniMap,
  Background,
  Panel,
  Node,
  Edge,
  MarkerType,
} from 'reactflow';
import 'reactflow/dist/style.css';

import { Person, People, Gender } from '../types';
import { buildFamilyGraph, FamilyEdgeKind, NODE_WIDTH } from '../utils/layout';
import FamilyNode from './FamilyNode';

interface ReactFlowFamilyTreeProps {
  rootId: string;
  people: People;
  getPerson: (id: string | undefined) => Person | undefined;
  onNodeClick: (person: Person) => void;
  onEdit: (person: Person) => void;
  onDelete: (id: string) => void;
  onAddChild: (fatherId?: string, motherId?: string) => void;
  onSetRoot: (id: string) => void;
  displayOptions: {
    showSpouses: boolean;
    showAvatars: boolean;
  };
  isLinkingActive: boolean;
  selectedLinkingId?: string;
  findRelationship: (p1: string, p2: string) => string;
}

const nodeTypes = {
  familyNode: FamilyNode,
};
// Dev-only note: React Flow still logs error002 ("new nodeTypes object") once on mount. It is
// a false positive of React StrictMode running React Flow's internal useMemo twice; `nodeTypes`
// is a module constant, and the warning fires before an `onError` prop could intercept it.

const EDGE_STYLES: Record<FamilyEdgeKind, Partial<Edge>> = {
  birth: { type: 'smoothstep', style: { stroke: '#888', strokeWidth: 2 } },
  adopted: {
    type: 'smoothstep',
    style: { stroke: '#10b981', strokeWidth: 2, strokeDasharray: '6,4' },
    label: 'con nuôi',
    labelStyle: { fontSize: 10, fill: '#047857' },
    labelBgStyle: { fill: '#ecfdf5' },
  },
  spouse: {
    type: 'straight',
    style: { stroke: '#f43f5e', strokeWidth: 2, strokeDasharray: '5,5' },
  },
};

const LegendLine: React.FC<{ color: string; dashed?: boolean; label: string }> = ({ color, dashed, label }) => (
  <div className="flex items-center gap-2">
    <svg width="28" height="6" aria-hidden="true">
      <line x1="0" y1="3" x2="28" y2="3" stroke={color} strokeWidth="2" strokeDasharray={dashed ? '5,4' : undefined} />
    </svg>
    <span>{label}</span>
  </div>
);

const ReactFlowFamilyTree: React.FC<ReactFlowFamilyTreeProps> = ({
  rootId,
  people,
  getPerson,
  onNodeClick,
  onEdit,
  onDelete,
  onAddChild,
  onSetRoot,
  displayOptions,
  isLinkingActive,
  selectedLinkingId,
  findRelationship,
}) => {
  const { fitView } = useReactFlow();

  // Layout depends only on the data, the root and whether spouses are shown.
  const graph = useMemo(
    () => buildFamilyGraph(people, rootId, displayOptions.showSpouses),
    [people, rootId, displayOptions.showSpouses]
  );

  const computedNodes = useMemo<Node[]>(
    () =>
      Object.entries(graph.positions).map(([id, position]) => ({
        id,
        type: 'familyNode',
        position,
        style: { width: NODE_WIDTH },
        data: {
          person: people[id],
          getPerson,
          onView: onNodeClick,
          onEdit,
          onDelete,
          onAddChild,
          onSetRoot,
          findRelationship,
          showAvatar: displayOptions.showAvatars,
          isLinkingActive,
          isSelectedForLinking: id === selectedLinkingId,
        },
      })),
    [graph, people, getPerson, onNodeClick, onEdit, onDelete, onAddChild, onSetRoot, findRelationship, displayOptions.showAvatars, isLinkingActive, selectedLinkingId]
  );

  const computedEdges = useMemo<Edge[]>(
    () =>
      graph.edges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle,
        targetHandle: edge.targetHandle,
        ...EDGE_STYLES[edge.kind],
        ...(edge.kind === 'adopted' ? { markerEnd: { type: MarkerType.ArrowClosed, color: '#10b981' } } : {}),
      })),
    [graph]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(computedNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(computedEdges);

  // useNodesState/useEdgesState only read their argument on mount; push every
  // recomputed layout into them so the tree follows data, root and option changes.
  useEffect(() => {
    setNodes(computedNodes);
  }, [computedNodes, setNodes]);
  useEffect(() => {
    setEdges(computedEdges);
  }, [computedEdges, setEdges]);

  // Re-frame the tree when switching to another branch/subtree or toggling spouses.
  useEffect(() => {
    const timer = setTimeout(() => fitView({ padding: 0.15, duration: 300 }), 50);
    return () => clearTimeout(timer);
  }, [rootId, displayOptions.showSpouses, fitView]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      nodeTypes={nodeTypes}
      nodesConnectable={false}      fitView
      fitViewOptions={{ padding: 0.15 }}
      minZoom={0.1}
      className="bg-white"
    >
      <Controls showInteractive={false} />
      <MiniMap pannable zoomable nodeColor={(node) => (node.data.person?.gender === Gender.Male ? '#3b82f6' : node.data.person?.gender === Gender.Female ? '#ec4899' : '#9ca3af')} />
      <Background gap={16} />
      <Panel position="top-left" className="bg-white/90 rounded-md shadow-sm px-3 py-2 text-xs text-gray-600 space-y-1">
        <LegendLine color="#888" label="Con ruột" />
        <LegendLine color="#10b981" dashed label="Con nuôi" />
        {displayOptions.showSpouses && <LegendLine color="#f43f5e" dashed label="Vợ chồng" />}
      </Panel>
    </ReactFlow>
  );
};

const ReactFlowWrapper: React.FC<ReactFlowFamilyTreeProps> = (props) => (
  <ReactFlowProvider>
    <ReactFlowFamilyTree {...props} />
  </ReactFlowProvider>
);

export default ReactFlowWrapper;
