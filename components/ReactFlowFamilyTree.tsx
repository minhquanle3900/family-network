import React, { useCallback, useMemo } from 'react';
import ReactFlow, {
  ReactFlowProvider,
  useNodesState,
  useEdgesState,
  Controls,
  MiniMap,
  Background,
  Panel,
} from 'reactflow';
import 'reactflow/dist/style.css';

import { Person, People } from '../types';
import { getLayoutedElements } from '../utils/layout';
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

const nodeWidth = 160;
const nodeHeight = 150;

const ReactFlowFamilyTree: React.FC<ReactFlowFamilyTreeProps> = ({ rootId, people, ...rest }) => {
  const { initialNodes, initialEdges } = useMemo(() => {
    const nodes = [];
    const edges = [];
    const processed = new Set<string>();

    const queue: string[] = [rootId];
    processed.add(rootId);

    while (queue.length > 0) {
      const personId = queue.shift()!;
      const person = people[personId];
      if (!person) continue;

      const nodeData = {
        person,
        ...rest,
        showAvatar: rest.displayOptions.showAvatars,
        isSelectedForLinking: person.id === rest.selectedLinkingId,
        onView: rest.onNodeClick,
      };

      nodes.push({
        id: person.id,
        type: 'familyNode',
        data: nodeData,
        position: { x: 0, y: 0 }, // Position will be set by layouting
        style: { width: nodeWidth, height: 'auto' },
      });

      // Find children from this person
      const children = Object.values(people).filter(
        (p) => p.fatherId === personId || p.motherId === personId
      );

      // Add children to the queue and create edges
      for (const child of children) {
        if (!processed.has(child.id)) {
          queue.push(child.id);
          processed.add(child.id);
        }
        
        // Add parent-child edges.
        // This logic ensures exactly one edge is created per child.
        // It prioritizes connecting from the father if he exists.
        // The edge is only added when processing the designated parent.
        const hasFather = !!child.fatherId;
        if (hasFather && personId === child.fatherId) {
          edges.push({
            id: `e-${child.fatherId}-${child.id}`,
            source: personId,
            target: child.id,
            animated: false,
            style: { stroke: '#888', strokeWidth: 2 },
          });
        } else if (!hasFather && personId === child.motherId) {
          // Fallback to mother if no father is recorded.
          edges.push({
            id: `e-${child.motherId}-${child.id}`,
            source: personId,
            target: child.id,
            animated: false,
            style: { stroke: '#888', strokeWidth: 2 },
          });
        }
      }
      
      // Handle spouse connections if enabled
      if (rest.displayOptions.showSpouses && person.spouseIds) {
        for (const spouseId of person.spouseIds) {
            const spouse = people[spouseId];
            if (spouse && !processed.has(spouseId)) {
                // Add spouse to be processed, but not as a child.
                // It should appear at the same level.
                // The layout algorithm should handle placing them close.
                 if(!nodes.some(n => n.id === spouseId)){
                    nodes.push({
                        id: spouse.id,
                        type: 'familyNode',
                        data: {
                            person: spouse,
                            ...rest,
                            showAvatar: rest.displayOptions.showAvatars,
                            isSelectedForLinking: spouse.id === rest.selectedLinkingId,
                            onView: rest.onNodeClick,
                        },
                        position: { x: 0, y: 0 },
                        style: { width: nodeWidth, height: 'auto' },
                    });
                 }
                
                // Add an edge between spouses, but only once.
                if (person.id < spouseId) {
                    edges.push({
                        id: `e-${personId}-${spouseId}`,
                        source: personId,
                        target: spouseId,
                        type: 'smoothstep', // or 'straight'
                        style: { stroke: '#f43f5e', strokeWidth: 2, strokeDasharray: '5,5'},
                        // label: 'Vợ/Chồng'
                    });
                }
            }
        }
      }
    }
    
    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(nodes, edges, 'TB');

    return { initialNodes: layoutedNodes, initialEdges: layoutedEdges };
  }, [rootId, people, rest]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      nodeTypes={nodeTypes}
      fitView
      className="bg-white"
    >
      <Controls />
      <MiniMap nodeColor={(node) => (node.data.person.gender === 'Nam' ? '#3b82f6' : '#ec4899')} />
      <Background gap={16} />
    </ReactFlow>
  );
};


const ReactFlowWrapper: React.FC<ReactFlowFamilyTreeProps> = (props) => (
    <ReactFlowProvider>
        <ReactFlowFamilyTree {...props} />
    </ReactFlowProvider>
);

export default ReactFlowWrapper;