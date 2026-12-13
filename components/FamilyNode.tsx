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
    ? 'bg-slate-400'
    : person.gender === Gender.Male ? 'bg-sky-500' : person.gender === Gender.Female ? 'bg-rose-400' : 'bg-slate-400';
  const ring = isSelectedForLinking || isHighlighted
    ? 'ring-4 ring-indigo-400/50 border-indigo-500'
    : isFocused
      ? 'ring-8 ring-teal-300/60 border-teal-500 scale-105'
      : isLinkingActive
        ? 'border-dashed border-indigo-300 hover:border-indigo-500'
        : 'border-slate-200/90 hover:border-teal-400/80';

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
          className={`relative w-[176px] h-[170px] rounded-2xl border-2 ${ring} ${deceased ? 'bg-slate-100/90' : 'bg-white'} outline-none focus-visible:ring-4 focus-visible:ring-teal-500/40 flex flex-col items-center justify-center px-2 text-center cursor-pointer overflow-hidden`}
          title={person.name}
        >
          <div className={`absolute inset-x-0 top-0 h-2.5 ${accent}`} />
          <p className={`text-[26px] font-bold leading-tight line-clamp-3 ${deceased ? 'text-slate-600' : 'text-slate-900'}`}>{displayName}</p>
          {years && <p className="mt-1 text-lg text-slate-500 tabular-nums">{years}</p>}
          {(isMe || kinCall) && <p className={`mt-1 text-lg font-bold ${isMe ? 'text-teal-700' : 'text-indigo-700'}`}>{isMe ? 'Bạn' : kinCall}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="relative group">

      {/* Quick actions: float above the card on hover (the profile has the same actions for touch screens). */}
      {!isLinkingActive && (
        <div data-export-hidden className="absolute -top-11 left-1/2 -translate-x-1/2 flex gap-0.5 bg-white/95 backdrop-blur-md rounded-full shadow-lg shadow-slate-900/10 border border-slate-200/90 px-1.5 py-1 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-all z-10">
          {!readOnly && <ActionButton title="Thêm con" onClick={addChild} className="text-teal-600 hover:bg-teal-50"><PlusIcon className="w-4 h-4" /></ActionButton>}
          <ActionButton title="Xem nhánh của người này" onClick={() => onSetRoot(person.id)} className="text-sky-600 hover:bg-sky-50"><SubtreeIcon className="w-4 h-4" /></ActionButton>
          {!readOnly && <ActionButton title="Chỉnh sửa" onClick={() => onEdit(person)} className="text-indigo-600 hover:bg-indigo-50"><PencilIcon className="w-4 h-4" /></ActionButton>}
          {!readOnly && <ActionButton title="Xóa" onClick={() => onDelete(person.id)} className="text-rose-600 hover:bg-rose-50"><TrashIcon className="w-4 h-4" /></ActionButton>}
        </div>
      )}

      <div
        {...openable}
        className={`relative w-[176px] rounded-2xl border ${isMe && !isSelectedForLinking && !isHighlighted && !isFocused ? 'border-teal-500 ring-4 ring-teal-500/20' : ring} ${deceased ? 'bg-slate-50/95' : 'bg-white'} outline-none focus-visible:ring-4 focus-visible:ring-teal-500/40 shadow-[0_1px_3px_rgba(15,23,42,0.06)] hover:shadow-[0_10px_28px_rgba(15,23,42,0.09)] transition-all duration-200 cursor-pointer overflow-hidden`}
        title={`${person.name} — bấm để xem hồ sơ`}
      >
        <div className={`h-1.5 ${accent}`} />
        {/* What the viewer calls this person, top left: "Bác", "Ông nội"… */}
        {(isMe || kinCall) && (
          <span className={`absolute top-2.5 left-2 max-w-[60px] px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-tight ${isMe ? 'bg-teal-100 text-teal-800' : 'bg-indigo-50 text-indigo-700 border border-indigo-100'}`} title={isMe ? 'Bạn' : `Bạn gọi: ${kinCall}`}>
            {isMe ? 'Bạn' : kinCall}
          </span>
        )}
        <div className="px-3 pt-2.5 pb-3 flex flex-col items-center text-center">
          {showAvatar && (
            <div className="relative">
              <PersonAvatar person={person} size="lg" className="w-14! h-14! text-lg! ring-2 ring-slate-100" />
              {deceased && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 rounded-full bg-slate-600 text-white text-[9px] font-semibold leading-4 whitespace-nowrap">
                  Đã mất
                </span>
              )}
            </div>
          )}
          <p className={`w-full mt-2 text-[14.5px] font-bold leading-snug line-clamp-2 tracking-tight ${deceased ? 'text-slate-600' : 'text-slate-900'}`}>
            {displayName}
            {person.gender === Gender.Male && <MaleIcon className="inline w-3 h-3 ml-1 text-sky-500 align-baseline" />}
            {person.gender === Gender.Female && <FemaleIcon className="inline w-3 h-3 ml-1 text-rose-400 align-baseline" />}
          </p>
          {annotation && <p className="w-full mt-0.5 font-serif italic text-[11px] leading-snug text-slate-500 line-clamp-2">{annotation}</p>}
          {years && <p className="w-full text-[11px] text-slate-500 mt-0.5 tabular-nums">{years}</p>}
          {/* Full-width rows (not shrink-to-fit) so the exported image wraps text exactly like the screen. */}
          <div className="w-full flex flex-wrap justify-center gap-1 mt-1.5">
            {person.branch && <span className="px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-semibold">{person.branch}</span>}
            {lifespan && <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px]">{lifespan}</span>}
            {lunarDeathLabel && <span className="px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/60 text-[10px]">Giỗ {lunarDeathLabel} ÂL</span>}
          </div>
        </div>
      </div>

      {/* Collapse / expand this person's descendants. */}
      {!!childCount && (
        <button
          type="button"
          data-export-hidden={isCollapsed ? undefined : ''}
          onClick={(e) => { e.stopPropagation(); onToggleCollapse(person.id); }}
          className={`absolute -bottom-3 left-1/2 -translate-x-1/2 px-2 h-6 rounded-full border text-[11px] font-semibold shadow-xs transition z-10 ${isCollapsed ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-slate-300 text-slate-600 hover:border-teal-500 hover:text-teal-700'}`}
          title={isCollapsed ? `Hiện ${childCount} người con và con cháu` : 'Thu gọn nhánh con cháu'}
        >
          {isCollapsed ? `＋ ${childCount} con` : '−'}
        </button>
      )}
    </div>
  );
});

export default FamilyNode;
