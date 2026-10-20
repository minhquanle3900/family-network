import React, { useMemo, useState } from 'react';
import { Person } from '../../types';
import PersonAvatar from '../PersonAvatar';

const normalize = (s?: string) => (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

interface PersonPickerProps {
  people: Person[];
  excludeId?: string;
  placeholder?: string;
  onPick: (person: Person) => void;
}

/** Accent-insensitive search box that picks one person (↑/↓ and Enter work). */
const PersonPicker: React.FC<PersonPickerProps> = ({ people, excludeId, placeholder = 'Gõ tên để tìm…', onPick }) => {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const q = normalize(query.trim());
    return people
      .filter((p) => p.id !== excludeId && (!q || normalize(p.name).includes(q)))
      .sort((a, b) => (normalize(a.name).startsWith(q) ? 0 : 1) - (normalize(b.name).startsWith(q) ? 0 : 1))
      .slice(0, 8);
  }, [people, excludeId, query]);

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
        onChange={(e) => { setQuery(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
          if (e.key === 'Enter' && results[active]) { e.preventDefault(); pick(results[active]); }
        }}
        placeholder={placeholder}
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:border-blue-400 focus:ring-3 focus:ring-blue-300/50"
        aria-label={placeholder}
      />
      {query && (
        <ul className="absolute z-10 mt-1 w-full bg-white rounded-lg shadow-lg border max-h-72 overflow-auto" role="listbox">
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
                  <span className="block text-xs text-gray-500">{[p.birthDate?.slice(0, 4), p.deathDate?.slice(0, 4)].filter(Boolean).join(' – ')}{p.branch && ` · ${p.branch}`}</span>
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
