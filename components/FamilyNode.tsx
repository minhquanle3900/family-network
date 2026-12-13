import React, { createContext, memo, useContext } from 'react';
import { useReadOnly } from './family/access';
import { useStore } from 'reactflow';
import { Person, Gender } from '../types';
import PlusIcon from './icons/PlusIcon';
import PencilIcon from './icons/PencilIcon';
import TrashIcon from './icons/TrashIcon';
import SubtreeIcon from './icons/SubtreeIcon';
import MaleIcon from './icons/MaleIcon';
import FemaleIcon from './icons/FemaleIcon';
import PersonAvatar from './PersonAvatar';
import { describeLifespan } from '../utils/calculateAge';
import { isDeceased, lifeYears } from '../utils/dates';
import { nameAnnotation, splitNameNote } from '../utils/familyRoles';

export interface FamilyNodeData {
  person: Person;
  onView: (person: Person) => void;
  onEdit: (person: Person) => void;
  onDelete: (id: string) => void;
  onAddChild: (fatherId?: string, motherId?: string) => void;
  onSetRoot: (id: string) => void;
  onToggleCollapse: (id: string) => void;
  showAvatar: boolean;
  isLinkingActive: boolean;
  isSelectedForLinking: boolean;
  /** On the relationship path being highlighted. */
  isHighlighted: boolean;
  /** Just found with the tree search. */
  isFocused: boolean;
  lunarDeathLabel: string | null;
  /** Position in the family (vai vế), from the person's title or computed. */
  role?: string;
  /** Children in the family tree; undefined for spouses who married in. */
  childCount?: number;
  isCollapsed: boolean;
  /** This card is the viewer ("Đây là tôi"). */
  isMe?: boolean;
  /** What the viewer calls this person ("Bác", "Ông nội"), when the viewer is chosen. */
  kinCall?: string | null;
}

/** True while the whole tree is being drawn into a picture: cards then always show full detail. */
export const TreeExportContext = createContext(false);

/** Below this zoom the details are unreadable; a name-only card is lighter for huge trees. */
const COMPACT_ZOOM = 0.45;

const ActionButton: React.FC<{ title: string; onClick: () => void; className: string; children: React.ReactNode }> = ({ title, onClick, className, children }) => (
  <button
    type="button"
    title={title}
    aria-label={title}
    onClick={(e) => { e.stopPropagation(); onClick(); }}
    className={`p-1.5 rounded-full hover:scale-110 transition ${className}`}
  >
    {children}
  </button>
);

const FamilyNode = memo(({ data }: { data: FamilyNodeData }) => {
  const {
    person, onView, onEdit, onDelete, onAddChild, onSetRoot, onToggleCollapse,
    showAvatar, isLinkingActive, isSelectedForLinking, isHighlighted, isFocused,
    lunarDeathLabel, childCount, isCollapsed, role, isMe, kinCall,
  } = data;
  const exportingTree = useContext(TreeExportContext);
  const readOnly = useReadOnly();
  // Re-renders only when the zoom crosses the threshold, not on every zoom step.
  const zoomedOut = useStore((state) => state.transform[2] < COMPACT_ZOOM);
  // The name in large type; its "(…)" note and the family position below it in a smaller serif italic.
  const displayName = splitNameNote(person.name).main;
  const annotation = nameAnnotation(person, role);

  const addChild = () => {
    const single = person.spouseIds?.length === 1 ? person.spouseIds[0] : undefined;
    if (person.gender === Gender.Female) onAddChild(single, person.id);
    else onAddChild(person.id, single);
  };

  const deceased = isDeceased(person);
  const lifespan = describeLifespan(person);
  // Years only ("1880 – 1950"), which stays readable when the tree is zoomed out.
  const years = lifeYears(person) || null;
  const accent = deceased
    ? 'bg-zinc-300'
    : person.gender === Gender.Male ? 'bg-sky-600/80' : person.gender === Gender.Female ? 'bg-rose-400/85' : 'bg-zinc-300';
  const ring = isSelectedForLinking || isHighlighted
    ? 'ring-2 ring-zinc-900 border-zinc-900'
    : isFocused
      ? 'ring-4 ring-teal-500/30 border-teal-700 scale-105'
      : isLinkingActive
        ? 'border-dashed border-zinc-400 hover:border-zinc-900'
        : 'border-zinc-200 hover:border-zinc-400';

  // The card opens the profile on click, Enter or Space (Tab moves between cards).
  const openable = {
    role: 'button',
    tabIndex: 0,
    'aria-label': `${person.name}${years ? `, ${years}` : ''}`,
    onClick: () => onView(person),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onView(person); }
    },
  } as const;

  // Zoomed far out: big name and years only, a fraction of the elements of a full card.
  if (zoomedOut && !exportingTree) {
    return (
      <div className="relative">
        <div
          {...openable}
          className={`relative w-[176px] h-[170px] rounded-xl border ${ring} ${deceased ? 'bg-zinc-100' : 'bg-white'} outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 flex flex-col items-center justify-center px-2 text-center cursor-pointer overflow-hidden`}
          title={person.name}
        >
          <div className={`absolute inset-x-0 top-0 h-2 ${accent}`} />
          <p className={`text-[26px] font-bold leading-tight line-clamp-3 ${deceased ? 'text-zinc-600' : 'text-zinc-900'}`}>{displayName}</p>
          {years && <p className="mt-1 text-lg text-zinc-500 tabular-nums">{years}</p>}
          {(isMe || kinCall) && <p className={`mt-1 text-lg font-semibold ${isMe ? 'text-teal-700' : 'text-zinc-700'}`}>{isMe ? 'Bạn' : kinCall}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="relative group">

      {/* Quick actions: float above the card on hover (the profile has the same actions for touch screens). */}
      {!isLinkingActive && (
        <div data-export-hidden className="absolute -top-10 left-1/2 -translate-x-1/2 flex gap-0.5 bg-white rounded-lg shadow-md border border-zinc-200 px-1 py-0.5 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity z-10">
          {!readOnly && <ActionButton title="Thêm con" onClick={addChild} className="text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"><PlusIcon className="w-3.5 h-3.5" /></ActionButton>}
          <ActionButton title="Xem nhánh của người này" onClick={() => onSetRoot(person.id)} className="text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"><SubtreeIcon className="w-3.5 h-3.5" /></ActionButton>
          {!readOnly && <ActionButton title="Chỉnh sửa" onClick={() => onEdit(person)} className="text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"><PencilIcon className="w-3.5 h-3.5" /></ActionButton>}
          {!readOnly && <ActionButton title="Xóa" onClick={() => onDelete(person.id)} className="text-zinc-500 hover:bg-red-50 hover:text-red-600"><TrashIcon className="w-3.5 h-3.5" /></ActionButton>}
        </div>
      )}

      <div
        {...openable}
        className={`relative w-[176px] rounded-xl border ${isMe && !isSelectedForLinking && !isHighlighted && !isFocused ? 'border-teal-700 ring-2 ring-teal-700/20' : ring} ${deceased ? 'bg-zinc-50' : 'bg-white'} outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:shadow-md transition cursor-pointer overflow-hidden`}
        title={`${person.name} — bấm để xem hồ sơ`}
      >
        <div className={`h-1 ${accent}`} />
        {/* What the viewer calls this person, top left: "Bác", "Ông nội"… */}
        {(isMe || kinCall) && (
          <span className={`absolute top-2 left-2 max-w-[60px] px-1.5 py-0.5 rounded text-[10px] font-semibold leading-tight ${isMe ? 'bg-teal-700 text-white' : 'bg-zinc-100 text-zinc-700 border border-zinc-200'}`} title={isMe ? 'Bạn' : `Bạn gọi: ${kinCall}`}>
            {isMe ? 'Bạn' : kinCall}
          </span>
        )}
        <div className="px-3 pt-2.5 pb-3 flex flex-col items-center text-center">
          {showAvatar && (
            <div className="relative">
              <PersonAvatar person={person} size="lg" className="w-13! h-13! text-base!" />
              {deceased && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 rounded bg-zinc-700 text-white text-[9px] font-medium leading-4 whitespace-nowrap">
                  Đã mất
                </span>
              )}
            </div>
          )}
          <p className={`w-full mt-2 text-[14px] font-semibold leading-snug line-clamp-2 tracking-tight ${deceased ? 'text-zinc-600' : 'text-zinc-900'}`}>
            {displayName}
            {person.gender === Gender.Male && <MaleIcon className="inline w-3 h-3 ml-1 text-sky-600/80 align-baseline" />}
            {person.gender === Gender.Female && <FemaleIcon className="inline w-3 h-3 ml-1 text-rose-500/80 align-baseline" />}
          </p>
          {annotation && <p className="w-full mt-0.5 font-serif italic text-[11px] leading-snug text-zinc-500 line-clamp-2">{annotation}</p>}
          {years && <p className="w-full text-[11px] text-zinc-500 mt-0.5 tabular-nums">{years}</p>}
          {/* Full-width rows (not shrink-to-fit) so the exported image wraps text exactly like the screen. */}
          <div className="w-full flex flex-wrap justify-center gap-1 mt-1.5">
            {person.branch && <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 text-[10px] font-medium">{person.branch}</span>}
            {lifespan && <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 text-[10px]">{lifespan}</span>}
            {lunarDeathLabel && <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px]">Giỗ {lunarDeathLabel} ÂL</span>}
          </div>
        </div>
      </div>

      {/* Collapse / expand this person's descendants. */}
      {!!childCount && (
        <button
          type="button"
          data-export-hidden={isCollapsed ? undefined : ''}
          onClick={(e) => { e.stopPropagation(); onToggleCollapse(person.id); }}
          className={`absolute -bottom-3 left-1/2 -translate-x-1/2 px-2 h-6 rounded-full border text-[11px] font-medium shadow-2xs transition z-10 ${isCollapsed ? 'bg-zinc-900 border-zinc-900 text-white' : 'bg-white border-zinc-300 text-zinc-600 hover:border-zinc-500 hover:text-zinc-900'}`}
          title={isCollapsed ? `Hiện ${childCount} người con và con cháu` : 'Thu gọn nhánh con cháu'}
        >
          {isCollapsed ? `＋ ${childCount} con` : '−'}
        </button>
      )}
    </div>
  );
});

export default FamilyNode;
