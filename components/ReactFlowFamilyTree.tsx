import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactFlow, {
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  Controls,
  ControlButton,
  MiniMap,
  Background,
  BackgroundVariant,
  Panel,
  Node,
} from 'reactflow';
import 'reactflow/dist/style.css';

import { Person, People, Gender } from '../types';
import { formatLunarDate } from '../utils/lunarCalendar';
import { deathLunarOf, isDeceased, lifeYears } from '../utils/dates';
import { buildFamilyGraph, NODE_HEIGHT, NODE_WIDTH } from '../utils/layout';
import { buildConnectors } from '../utils/connectors';
import { Kin } from '../utils/kinship';
import TreeConnectors from './TreeConnectors';
import FamilyNode, { FamilyNodeData, TreeExportContext } from './FamilyNode';
import PersonAvatar from './PersonAvatar';
import { useDialogs } from './ui/DialogProvider';
import { downloadDataUrl } from '../utils/backup';
import { splitNameNote } from '../utils/familyRoles';

interface ReactFlowFamilyTreeProps {
  rootId: string;
  people: People;
  onNodeClick: (person: Person) => void;
  onEdit: (person: Person) => void;
  onDelete: (id: string) => void;
  onAddChild: (fatherId?: string, motherId?: string) => void;
  onSetRoot: (id: string) => void;
  displayOptions: {
    showSpouses: boolean;
    showAvatars: boolean;
    showGenerations: boolean;
    showKinship?: boolean;
  };
  isLinkingActive: boolean;
  selectedLinkingId?: string;
  /** Chain of people to highlight (from the relationship finder), in order. */
  highlightPath?: string[];
  /** Generation number of the tree's root in the whole family (1 for the founder). */
  rootGeneration: number;
  /** Position in the family (vai vế) of each person, see computeFamilyRoles. */
  roles: Record<string, string>;
  /** The viewer ("Đây là tôi"), marked on the tree. */
  meId?: string | null;
  /** Everyone relative to the viewer; each card then says what the viewer calls that person. */
  kinship?: Map<string, Kin> | null;
}

/** Lunar death date (ngày giỗ) shown on a deceased person's node. */
const lunarDeathLabel = (person: Person) => {
  const lunar = deathLunarOf(person);
  return lunar ? formatLunarDate(lunar, false) : null;
};

/** "Đời N" marker drawn at the left of each generation row. */
const GenerationLabel: React.FC<{ data: { label: string; count: number } }> = ({ data }) => (
  <div className="flex flex-col items-end pointer-events-none select-none">
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 text-slate-800 text-xs font-bold shadow-xs border border-slate-200/90">
      <span className="w-1.5 h-1.5 rounded-full bg-teal-500" aria-hidden="true" />
      {data.label}
    </span>
    <span className="mt-1 text-[11px] text-slate-400 font-medium">{data.count} người</span>
  </div>
);

const nodeTypes = {
  familyNode: FamilyNode,
  generationLabel: GenerationLabel,
  connectors: TreeConnectors,
};
// Dev-only note: React Flow still logs error002 ("new nodeTypes object") once on mount. It is
// a false positive of React StrictMode running React Flow's internal useMemo twice; `nodeTypes`
// is a module constant, and the warning fires before an `onError` prop could intercept it.

const LegendLine: React.FC<{ color: string; dashed?: boolean; label: string }> = ({ color, dashed, label }) => (
  <span className="flex items-center gap-1.5">
    <svg width="22" height="6" aria-hidden="true">
      <line x1="0" y1="3" x2="22" y2="3" stroke={color} strokeWidth="2" strokeDasharray={dashed ? '5,4' : undefined} />
    </svg>
    {label}
  </span>
);

/** Below this zoom the cards' text is too small to read. */
const MIN_READABLE_ZOOM = 0.6;
const START_ZOOM = 0.8;
const MINIMAP_MAX_PEOPLE = 600;

const normalize = (s?: string) => (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

const ReactFlowFamilyTree: React.FC<ReactFlowFamilyTreeProps> = ({
  rootId,
  people,
  onNodeClick,
  onEdit,
  onDelete,
  onAddChild,
  onSetRoot,
  displayOptions,
  isLinkingActive,
  selectedLinkingId,
  highlightPath,
  rootGeneration,
  roles,
  meId,
  kinship,
}) => {
  const { fitView, setCenter, getNodes } = useReactFlow();
  const { notify } = useDialogs();
  const [exporting, setExporting] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Collapsed branches belong to one view of the tree.
  useEffect(() => { setCollapsed(new Set()); }, [rootId]);

  const toggleCollapse = useCallback((id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  // Layout depends only on the data, the root, spouses shown and collapsed branches.
  const graph = useMemo(
    () => buildFamilyGraph(people, rootId, displayOptions.showSpouses, collapsed),
    [people, rootId, displayOptions.showSpouses, collapsed]
  );

  const personNodes = useMemo<Node<FamilyNodeData>[]>(
    () =>
      Object.entries(graph.positions).map(([id, position]) => ({
        id,
        type: 'familyNode',
        position,
        style: { width: NODE_WIDTH },
        // Known size up front: React Flow renders unmeasured nodes regardless of the viewport,
        // so without it every card of a big tree would be built once on opening.
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        data: {
          person: people[id],
          onView: onNodeClick,
          onEdit,
          onDelete,
          onAddChild,
          onSetRoot,
          onToggleCollapse: toggleCollapse,
          showAvatar: displayOptions.showAvatars,
          isLinkingActive,
          isSelectedForLinking: id === selectedLinkingId,
          isHighlighted: !!highlightPath?.includes(id),
          isFocused: id === focusedId,
          lunarDeathLabel: lunarDeathLabel(people[id]),
          childCount: graph.childCounts[id],
          isCollapsed: collapsed.has(id),
          role: roles[id],
          isMe: id === meId,
          kinCall: kinship ? (kinship.get(id)?.call ?? null) : null,
        },
      })),
    [graph, people, roles, highlightPath, focusedId, collapsed, onNodeClick, onEdit, onDelete, onAddChild, onSetRoot, toggleCollapse, displayOptions.showAvatars, isLinkingActive, selectedLinkingId, meId, kinship]
  );

  // One "Đời N" label per generation row, left of the leftmost card in the tree.
  const generationNodes = useMemo<Node[]>(() => {
    if (!displayOptions.showGenerations || personNodes.length === 0) return [];
    const minX = Math.min(...personNodes.map((n) => n.position.x));
    const rows = new Map<number, { y: number; count: number }>();
    Object.entries(graph.depth).forEach(([id, d]) => {
      const pos = graph.positions[id];
      if (!pos) return;
      const row = rows.get(d) ?? { y: pos.y, count: 0 };
      rows.set(d, { y: Math.min(row.y, pos.y), count: row.count + 1 });
    });
    return [...rows.entries()].map(([d, { y, count }]) => ({
      id: `generation-${d}`,
      type: 'generationLabel',
      position: { x: minX - 150, y: y + NODE_HEIGHT / 2 - 30 },
      data: { label: `Đời ${rootGeneration + d}`, count },
      width: 120,
      height: 60,
      draggable: false,
      selectable: false,
      focusable: false,
    }));
  }, [displayOptions.showGenerations, personNodes, graph, rootGeneration]);

  // Edges joining consecutive people of the highlighted chain, in either direction.
  const highlightedPairs = useMemo(() => {
    const pairs = new Set<string>();
    highlightPath?.forEach((id, i) => {
      const next = highlightPath[i + 1];
      if (next) { pairs.add(`${id}|${next}`); pairs.add(`${next}|${id}`); }
    });
    return pairs;
  }, [highlightPath]);

  // All lines in one layer under the cards (see utils/connectors.ts), always rendered.
  const connectorNode = useMemo<Node | null>(() => {
    const layer = buildConnectors(graph, highlightedPairs);
    return layer && {
      id: 'connectors',
      type: 'connectors',
      position: { x: layer.x, y: layer.y },
      data: layer,
      width: layer.width,
      height: layer.height,
      zIndex: -1,
      draggable: false,
      selectable: false,
      focusable: false,
      style: { pointerEvents: 'none' },
    };
  }, [graph, highlightedPairs]);

  const computedNodes = useMemo(
    () => [...(connectorNode ? [connectorNode] : []), ...generationNodes, ...personNodes],
    [connectorNode, generationNodes, personNodes],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(computedNodes);

  // useNodesState only reads its argument on mount; push every recomputed layout into it so
  // the tree follows data, root and option changes.
  useEffect(() => {
    setNodes(computedNodes);
  }, [computedNodes, setNodes]);

  // Re-frame when switching branch or toggling spouses. A large tree would shrink to unreadable
  // cards (and put every card on screen at once), so it opens at a readable zoom on the root
  // instead ("Xem toàn cây" shows everything). Decided from the layout, before any fitting.
  useEffect(() => {
    const timer = setTimeout(() => {
      const box = wrapperRef.current?.getBoundingClientRect();
      const xs = Object.values(graph.positions).map((p) => p.x);
      const ys = Object.values(graph.positions).map((p) => p.y);
      const root = graph.positions[rootId];
      if (!box || !root || xs.length === 0) return;
      const width = Math.max(...xs) - Math.min(...xs) + NODE_WIDTH;
      const height = Math.max(...ys) - Math.min(...ys) + NODE_HEIGHT;
      const fitZoom = Math.min(box.width / (width * 1.24), box.height / (height * 1.24));
      if (fitZoom >= MIN_READABLE_ZOOM) fitView({ padding: 0.12 });
      else setCenter(root.x + NODE_WIDTH / 2, root.y + NODE_HEIGHT * 1.6, { zoom: START_ZOOM });
    }, 50);
    return () => clearTimeout(timer);
    // Only on a new view, not on every data edit.
  }, [rootId, displayOptions.showSpouses, fitView]);

  // Tree search: people currently on the canvas whose name matches.
  const results = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return [];
    return Object.keys(graph.positions).map((id) => people[id]).filter((p) => normalize(p.name).includes(q)).slice(0, 8);
  }, [query, graph.positions, people]);

  const focusPerson = (person: Person) => {
    const pos = graph.positions[person.id];
    if (!pos) return;
    setCenter(pos.x + NODE_WIDTH / 2, pos.y + NODE_HEIGHT / 2, { zoom: 1.1, duration: 600 });
    setFocusedId(person.id);
    setQuery('');
  };
  useEffect(() => {
    if (!focusedId) return;
    const timer = setTimeout(() => setFocusedId(null), 3500);
    return () => clearTimeout(timer);
  }, [focusedId]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(document.fullscreenElement === wrapperRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else wrapperRef.current?.requestFullscreen?.();
  };

  const visibleCount = Object.keys(graph.positions).length;

  /** Picture of the whole tree being shown, to download or print (and save as PDF). */
  const exportTree = async (action: 'download' | 'print') => {
    const viewport = wrapperRef.current?.querySelector<HTMLElement>('.react-flow__viewport');
    if (!viewport || exporting) return;
    // Off-screen cards are normally not rendered; draw them all for the picture.
    setExporting(true);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    try {
      // Loaded on first use: the image library is only needed here.
      const { printImage, renderTreeImage } = await import('../utils/treeImage');
      const image = await renderTreeImage(viewport, getNodes());
      const title = `Cây gia phả — nhánh ${splitNameNote(people[rootId]?.name ?? '').main}`;
      if (action === 'print') printImage(image, title);
      else downloadDataUrl(image, `cay_gia_pha_${new Date().toISOString().slice(0, 10)}.png`);
    } catch (error) {
      console.error('Tree export failed', error);
      notify({ message: 'Không tạo được ảnh cây', detail: 'Thử thu gọn bớt nhánh hoặc dùng máy tính.', tone: 'error' });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div ref={wrapperRef} className="w-full h-full bg-slate-50">
      <TreeExportContext.Provider value={exporting}>
      <ReactFlow
        nodes={nodes}
        onNodesChange={onNodesChange}
        nodeTypes={nodeTypes}
        nodesConnectable={false}
        // Cards are focusable themselves (Enter opens the profile); no second tab stop per node.
        nodesFocusable={false}
        nodesDraggable={false}
        minZoom={0.1}
        maxZoom={2}
        // Only the cards on screen are in the page, so trees of thousands stay smooth.
        onlyRenderVisibleElements={!exporting}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} color="#cbd5e1" />
        <Controls showInteractive={false} showFitView={false} position="bottom-right" className="shadow-md! rounded-lg! overflow-hidden">
          <ControlButton onClick={toggleFullscreen} title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              {isFullscreen
                ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
                : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
            </svg>
          </ControlButton>
          <ControlButton onClick={() => exportTree('download')} title="Tải ảnh cây (PNG)" aria-label="Tải ảnh cây" disabled={exporting}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
            </svg>
          </ControlButton>
          <ControlButton onClick={() => exportTree('print')} title="In cây gia phả / lưu PDF" aria-label="In cây gia phả" disabled={exporting}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z" />
            </svg>
          </ControlButton>
        </Controls>
        {/* A minimap of thousands of dots is unreadable and slows panning: small trees only. */}
        {visibleCount <= MINIMAP_MAX_PEOPLE && <MiniMap
          pannable
          zoomable
          position="bottom-left"
          style={{ width: 150, height: 96 }}
          className="rounded-lg! shadow-md! border border-gray-200 opacity-80 hover:opacity-100 max-md:hidden!"
          maskColor="rgba(241,245,249,0.7)"
          nodeColor={(node) => node.type !== 'familyNode' ? 'transparent' : node.data.person && isDeceased(node.data.person) ? '#94a3b8' : node.data.person?.gender === Gender.Male ? '#3b82f6' : node.data.person?.gender === Gender.Female ? '#ec4899' : '#9ca3af'}
        />}

        {/* Search on the canvas: centres and pulses the person found. */}
        <Panel position="top-left" className="w-[calc(100%-9rem)] max-w-72">
          <div className="relative">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) focusPerson(results[0]); }}
              placeholder={`Tìm trên cây (${visibleCount} người)…`}
              className="w-full rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-md shadow-sm px-3.5 py-2 text-sm text-slate-800 focus:outline-hidden focus:border-teal-500 focus:ring-3 focus:ring-teal-500/20 transition"
              aria-label="Tìm người trên cây"
            />
            {query && (
              <ul className="absolute mt-1.5 w-full bg-white rounded-xl shadow-xl shadow-slate-900/10 border border-slate-200/90 max-h-72 overflow-auto py-1">
                {results.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">Không có trên cây đang xem (thử "Toàn bộ" hoặc mở nhánh đang thu gọn).</li>}
                {results.map((p) => (
                  <li key={p.id}>
                    <button onClick={() => focusPerson(p)} className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-teal-50/70 transition-colors">
                      <PersonAvatar person={p} size="sm" />
                      <span className="min-w-0">
                        <span className="block font-semibold text-slate-800 truncate">{p.name}</span>
                        <span className="block text-xs text-slate-500">{lifeYears(p)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>

        <Panel position="top-right" className="flex gap-2">
          {collapsed.size > 0 && (
            <button onClick={() => setCollapsed(new Set())} className="px-3 py-2 rounded-xl bg-white/95 backdrop-blur-md shadow-sm border border-slate-200/90 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition">
              Mở tất cả nhánh ({collapsed.size})
            </button>
          )}
          {meId && graph.positions[meId] && (
            <button onClick={() => focusPerson(people[meId])} className="px-3 py-2 rounded-xl bg-white/95 backdrop-blur-md shadow-sm border border-teal-200 text-sm font-semibold text-teal-700 hover:bg-teal-50 transition" title="Đưa cây về chỗ bạn">
              Tôi ở đâu?
            </button>
          )}
          <button onClick={() => fitView({ padding: 0.12, duration: 400 })} className="px-3 py-2 rounded-xl bg-white/95 backdrop-blur-md shadow-sm border border-slate-200/90 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition">
            Xem toàn cây
          </button>
        </Panel>

        <Panel position="bottom-center" className="flex flex-wrap gap-x-4 gap-y-1 items-center bg-white/90 backdrop-blur-md rounded-full shadow-sm border border-slate-200/80 px-4 py-1.5 text-xs text-slate-600">
          <LegendLine color="#94a3b8" label="Con ruột" />
          <LegendLine color="#10b981" dashed label="Con nuôi" />
          {displayOptions.showSpouses && <LegendLine color="#f43f5e" dashed label="Vợ chồng" />}
          <span className="hidden md:inline text-slate-400">· Bấm vào thẻ để xem hồ sơ · di chuột để thao tác nhanh</span>
        </Panel>
      </ReactFlow>
      </TreeExportContext.Provider>
    </div>
  );
};

const ReactFlowWrapper: React.FC<ReactFlowFamilyTreeProps> = (props) => (
  <ReactFlowProvider>
    <ReactFlowFamilyTree {...props} />
  </ReactFlowProvider>
);

// Memoised: dialogs opening and closing re-render App, not the whole canvas.
export default memo(ReactFlowWrapper);
