import React, { useMemo } from 'react';
import { People, Person } from '../../types';
import { findRelationshipPath } from '../../utils/relationshipPath';
import PersonAvatar from '../PersonAvatar';

interface RelationshipResultProps {
  people: People;
  personA: Person;
  personB: Person;
  findRelationship: (id1: string, id2: string) => string;
  /** Open another person's profile from the path. */
  onSelectPerson?: (person: Person) => void;
  /** Highlight the chain of people on the tree. */
  onHighlightPath?: (ids: string[]) => void;
  onSwap?: () => void;
  /** personA is the viewer: phrase it as "Bạn gọi … là" / "… gọi bạn là". */
  personAIsMe?: boolean;
}

/** Both directions of the kinship term plus the chain of family links that connects the two. */
const RelationshipResult: React.FC<RelationshipResultProps> = ({
  people, personA, personB, findRelationship, onSelectPerson, onHighlightPath, onSwap, personAIsMe,
}) => {
  const bToA = findRelationship(personB.id, personA.id);
  const aToB = findRelationship(personA.id, personB.id);
  const path = useMemo(() => findRelationshipPath(people, personA.id, personB.id), [people, personA.id, personB.id]);
  const related = !!path;

  const personCard = (p: Person) => (
    <button type="button" onClick={() => onSelectPerson?.(p)} className="flex flex-col items-center text-center gap-1 min-w-0 group" disabled={!onSelectPerson}>
      <PersonAvatar person={p} size="lg" ring />
      <span className="font-semibold text-gray-800 text-sm group-hover:text-blue-700 line-clamp-2">{p.name}</span>
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        {personCard(personA)}
        <div className="flex flex-col items-center gap-1">
          <svg viewBox="0 0 24 24" className="w-7 h-7 text-purple-500" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M7 7h11l-3-3M17 17H6l3 3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {onSwap && <button type="button" onClick={onSwap} className="text-xs text-purple-700 hover:underline">Đảo chiều</button>}
        </div>
        {personCard(personB)}
      </div>

      <div className="grid sm:grid-cols-2 gap-2">
        <div className="rounded-xl bg-purple-50 border border-purple-100 p-3">
          <p className="text-xs text-purple-600">{personAIsMe ? `Bạn gọi ${personB.name} là` : `${personB.name} là`}</p>
          <p className="text-lg font-bold text-purple-900 leading-snug">{bToA}</p>
          {!personAIsMe && <p className="text-xs text-purple-600">của {personA.name}</p>}
        </div>
        <div className="rounded-xl bg-indigo-50 border border-indigo-100 p-3">
          <p className="text-xs text-indigo-600">{personAIsMe ? `${personB.name} gọi bạn là` : `${personA.name} là`}</p>
          <p className="text-lg font-bold text-indigo-900 leading-snug">{aToB}</p>
          {!personAIsMe && <p className="text-xs text-indigo-600">của {personB.name}</p>}
        </div>
      </div>

      {related && path!.length > 2 && (
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Đường liên hệ ({path!.length - 1} bước)</p>
          <ol className="flex flex-wrap items-center gap-y-2">
            {path!.map((step, i) => {
              const p = people[step.id];
              return (
                <li key={step.id} className="flex items-center">
                  {i > 0 && (
                    <span className="flex flex-col items-center mx-1 text-[10px] text-gray-500 leading-none">
                      <span className="mb-0.5">{step.label}</span>
                      <span aria-hidden="true" className="text-gray-400">→</span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectPerson?.(p)}
                    className={`flex items-center gap-1.5 rounded-full pl-0.5 pr-2.5 py-0.5 border text-xs ${i === 0 || i === path!.length - 1 ? 'bg-purple-100 border-purple-300 font-semibold' : 'bg-white border-gray-200 hover:border-gray-400'}`}
                  >
                    <PersonAvatar person={p} size="sm" className="w-6! h-6! text-[9px]!" />
                    <span className="max-w-[9rem] truncate">{p.name}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-1 text-[11px] text-gray-400">Mỗi mũi tên đọc là: người bên phải là <i>[nhãn]</i> của người bên trái.</p>
        </div>
      )}

      {onHighlightPath && related && (
        <button type="button" onClick={() => onHighlightPath(path!.map((s) => s.id))} className="w-full px-3 py-2 rounded-lg bg-purple-600 text-white text-sm font-semibold hover:bg-purple-700">
          Tô sáng đường liên hệ trên cây
        </button>
      )}
      {!related && <p className="text-sm text-gray-500">Hai người không có liên hệ huyết thống hay hôn nhân nào được ghi trong gia phả.</p>}
    </div>
  );
};

export default RelationshipResult;
