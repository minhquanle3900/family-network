import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Person } from '../../types';
import PersonAvatar from '../PersonAvatar';
import { lifeYears } from '../../utils/dates';

export const normalizeName = (s?: string) => (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

interface PersonPickerProps {
  people: Person[];
  excludeId?: string;
  placeholder?: string;
  onPick: (person: Person) => void;
  autoFocus?: boolean;
  /** Called on Escape, e.g. to close the picker again. */
  onCancel?: () => void;
  /** Accessible name when it differs from the placeholder. */
  ariaLabel?: string;
}

const MAX_RESULTS = 8;

/** Accent-insensitive search box that picks one person (↑/↓ and Enter work). */
const PersonPicker: React.FC<PersonPickerProps> = ({ people, excludeId, placeholder = 'Gõ tên để tìm…', onPick, autoFocus, onCancel, ariaLabel }) => {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  // Folded names computed once per list, not on every keystroke and comparison.
  const index = useMemo(() => people.map((person) => ({ person, name: normalizeName(person.name) })), [people]);

  const results = useMemo(() => {
    const q = normalizeName(query.trim());
    if (!q) return [];
    const starts: Person[] = [];
    const contains: Person[] = [];
    for (const { person, name } of index) {
      if (person.id === excludeId) continue;
      // Matching the start of the given name or of any word ranks first.
      if (name.startsWith(q) || name.includes(` ${q}`)) starts.push(person);
      else if (name.includes(q)) contains.push(person);
      if (starts.length >= MAX_RESULTS) break;
    }
    return [...starts, ...contains].slice(0, MAX_RESULTS);
  }, [index, excludeId, query]);

  // In a long form (bottom of a phone screen) the suggestions would open below the fold.
  const listRef = useRef<HTMLUListElement>(null);
  const hasQuery = query.length > 0;
  useEffect(() => {
    if (hasQuery) listRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [hasQuery, results.length]);

  const pick = (person: Person) => {
    onPick(person);
    setQuery('');
    setActive(0);
  };

  return (
    <div className="relative">
      <input
        type="search"
        value={query}
        autoFocus={autoFocus}
        onChange={(e) => { setQuery(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
          if (e.key === 'Enter') { e.preventDefault(); if (results[active]) pick(results[active]); }
          if (e.key === 'Escape' && onCancel) { e.preventDefault(); e.stopPropagation(); onCancel(); }
        }}
        placeholder={placeholder}
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-hidden focus:border-blue-400 focus:ring-3 focus:ring-blue-300/50"
        aria-label={ariaLabel ?? placeholder}
      />
      {query && (
        <ul ref={listRef} className="absolute z-20 mt-1 w-full bg-white rounded-lg shadow-lg border max-h-72 overflow-auto" role="listbox">
          {results.length === 0 && <li className="px-3 py-2 text-sm text-gray-500">Không tìm thấy.</li>}
          {results.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(p)}
                className={`w-full flex items-center gap-2 px-3 py-2 text-left text-sm ${i === active ? 'bg-blue-50' : ''}`}
              >
                <PersonAvatar person={p} size="sm" />
                <span className="flex-1 min-w-0">
                  <span className="block font-medium text-gray-800 truncate">{p.name}</span>
                  <span className="block text-xs text-gray-500">{lifeYears(p)}{p.branch && ` · ${p.branch}`}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default PersonPicker;
