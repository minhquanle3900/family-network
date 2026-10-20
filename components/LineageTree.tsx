import React from 'react';
import { Gender, People, Person } from '../types';
import PersonAvatar from './PersonAvatar';
import { splitNameNote } from '../utils/familyRoles';

interface LineageTreeProps {
  person: Person;
  people: People;
  onSelect: (person: Person) => void;
  /** Highlight the paternal (or maternal) line from the oldest known ancestor down to this person. */
  onHighlightLine: (ids: string[]) => void;
}

/** Generations shown above and below the person; enough for a "cửu tộc"-style view without overflowing. */
const MAX_UP = 4;
const MAX_DOWN = 4;

const years = (p: Person) => [p.birthDate?.slice(0, 4), p.deathDate?.slice(0, 4)].filter(Boolean).join(' – ');
const byBirth = (a: Person, b: Person) => (a.birthDate ?? '9999').localeCompare(b.birthDate ?? '9999');
/**
 * Caption of the ancestor in pedigree slot `slot` of `level` generations up: the slot's bits
 * read left to right are the path (0 = father, 1 = mother); the first step decides nội/ngoại.
 */
const ancestorCaption = (level: number, slot: number) => {
  const female = slot % 2 === 1;
  if (level === 1) return female ? 'Mẹ' : 'Cha';
  const side = (slot >> (level - 1)) % 2 === 0 ? 'nội' : 'ngoại';
  const word = level === 2 ? (female ? 'Bà' : 'Ông') : level === 3 ? (female ? 'Cụ bà' : 'Cụ ông') : (female ? 'Kỵ bà' : 'Kỵ ông');
  return `${word} ${level === 2 ? side : `(bên ${side})`}`;
};

const ANCESTOR_TITLES = ['Cha mẹ', 'Ông bà', 'Cụ', 'Kỵ'];

const MiniCard: React.FC<{ p: Person; onSelect: (p: Person) => void; caption?: string; emphasis?: boolean }> = ({ p, onSelect, caption, emphasis }) => (
  <button
    type="button"
    onClick={() => onSelect(p)}
    className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left min-w-0 transition ${emphasis ? 'border-blue-400 bg-blue-50 ring-2 ring-blue-200' : 'border-gray-200 bg-white hover:border-blue-300'}`}
  >
    <PersonAvatar person={p} size="sm" />
    <span className="min-w-0">
      {caption && <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400">{caption}</span>}
      <span className={`block text-sm font-semibold truncate ${p.deathDate ? 'text-gray-600' : 'text-gray-900'}`}>{splitNameNote(p.name).main}</span>
      {years(p) && <span className="block text-[11px] text-gray-500 tabular-nums">{years(p)}</span>}
    </span>
  </button>
);

/**
 * Direct line (trực hệ) of one person: ancestors as a pedigree (father's side on the left),
 * the person with their spouses, and descendants as an indented tree.
 */
const LineageTree: React.FC<LineageTreeProps> = ({ person, people, onSelect, onHighlightLine }) => {
  // Pedigree rows: row k holds 2^k slots; slot i's father is 2i, mother 2i+1 in the next row.
  const rows: (Person | undefined)[][] = [[person]];
  for (let k = 1; k <= MAX_UP; k++) {
    const prev = rows[k - 1];
    const row = prev.flatMap((p) => [p?.fatherId ? people[p.fatherId] : undefined, p?.motherId ? people[p.motherId] : undefined]);
    if (row.every((x) => !x)) break;
    rows.push(row);
  }
  const ancestorRows = rows.slice(1).reverse();

  // Paternal line first (traditional), falling back to the mother where no father is recorded.
  const line: string[] = [person.id];
  for (let p: Person | undefined = person; p;) {
    const parentId: string | undefined = p.fatherId ?? p.motherId;
    p = parentId ? people[parentId] : undefined;
    if (p) line.unshift(p.id);
  }

  const childrenOf = (id: string) =>
    (Object.values(people) as Person[]).filter((c) => [c.fatherId, c.motherId, c.adoptiveFatherId, c.adoptiveMotherId].includes(id)).sort(byBirth);
  const spouses = (person.spouseIds ?? []).map((id) => people[id]).filter((s): s is Person => !!s);

  const Descendants: React.FC<{ id: string; depth: number }> = ({ id, depth }) => {
    const kids = childrenOf(id);
    if (kids.length === 0 || depth > MAX_DOWN) return null;
    return (
      <ul className={`space-y-1.5 ${depth > 1 ? 'ml-5 pl-4 border-l-2 border-gray-200' : ''}`}>
        {kids.map((c) => {
          const adopted = c.adoptiveFatherId === id || c.adoptiveMotherId === id;
          const partner = (c.spouseIds ?? []).map((sid) => people[sid]).filter(Boolean)[0];
          return (
            <li key={c.id} className="relative">
              {depth > 1 && <span className="absolute -left-4 top-5 w-4 border-t-2 border-gray-200" aria-hidden="true" />}
              <div className="flex flex-wrap items-center gap-2">
                <MiniCard p={c} onSelect={onSelect} caption={`${depth === 1 ? (c.gender === Gender.Female ? 'Con gái' : 'Con trai') : depth === 2 ? 'Cháu' : depth === 3 ? 'Chắt' : 'Chút'}${adopted ? ' (nuôi)' : ''}`} />
                {partner && <span className="text-xs text-gray-400">& {splitNameNote(partner.name).main}</span>}
              </div>
              <div className="mt-1.5"><Descendants id={c.id} depth={depth + 1} /></div>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <div className="space-y-4">
      {ancestorRows.length > 0 ? (
        <section>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Tổ tiên trực hệ</h3>
            {line.length > 1 && (
              <button onClick={() => onHighlightLine(line)} className="text-xs font-semibold text-purple-700 hover:underline">
                Tô sáng dòng trực hệ trên cây ({line.length} đời)
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-max space-y-2">
              {ancestorRows.map((row, r) => {
                const level = ancestorRows.length - r;
                return (
                  <div key={level} className="flex items-stretch gap-2">
                    <span className="w-14 shrink-0 self-center text-[11px] font-semibold text-amber-800 text-right">{ANCESTOR_TITLES[level - 1] ?? `${level} đời trên`}</span>
                    <div className="flex flex-wrap gap-2 flex-1">
                      {/* Known ancestors only; the caption says which line each one is on. */}
                      {row.map((p, i) => p && <MiniCard key={i} p={p} onSelect={onSelect} caption={ancestorCaption(level, i)} />)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : (
        <p className="text-sm text-gray-500">Chưa có thông tin cha mẹ của {splitNameNote(person.name).main}.</p>
      )}

      <section className="flex flex-wrap items-center gap-2 py-2 border-y border-dashed">
        <span className="w-14 text-[11px] font-semibold text-blue-700 text-right">Bản thân</span>
        <MiniCard p={person} onSelect={onSelect} emphasis />
        {spouses.map((s) => <MiniCard key={s.id} p={s} onSelect={onSelect} caption={s.gender === Gender.Female ? 'Vợ' : s.gender === Gender.Male ? 'Chồng' : 'Vợ/Chồng'} />)}
      </section>

      <section>
        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Con cháu trực hệ</h3>
        {childrenOf(person.id).length > 0
          ? <Descendants id={person.id} depth={1} />
          : <p className="text-sm text-gray-500">Chưa có con.</p>}
      </section>
    </div>
  );
};

export default LineageTree;
