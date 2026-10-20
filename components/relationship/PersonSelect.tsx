import React, { useState } from 'react';
import { Person } from '../../types';
import PersonAvatar from '../PersonAvatar';
import PersonPicker from './PersonPicker';
import { lifeYears } from '../../utils/dates';

interface PersonSelectProps {
  label: string;
  /** Id of the person chosen, if any. */
  value?: string;
  /** Who may be chosen (e.g. men who are not the person's own descendants). */
  candidates: Person[];
  onChange: (id: string | undefined) => void;
  /** Shown when nobody is chosen, e.g. "Không rõ". */
  emptyText: string;
  getPerson: (id: string) => Person | undefined;
}

/**
 * One-person field: the chosen person as a chip, or a name search. Replaces a <select>, which
 * becomes unusable (and slow) with hundreds of people in the list.
 */
const PersonSelect: React.FC<PersonSelectProps> = ({ label, value, candidates, onChange, emptyText, getPerson }) => {
  const [searching, setSearching] = useState(false);
  const chosen = value ? getPerson(value) : undefined;

  return (
    <div>
      <span className="block text-sm font-medium text-gray-700">{label}</span>
      <div className="mt-1">
        {chosen && !searching ? (
          <div className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-2 py-1.5">
            <PersonAvatar person={chosen} size="sm" className="w-7! h-7!" />
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium text-gray-800 truncate">{chosen.name}</span>
              {lifeYears(chosen) && <span className="block text-[11px] text-gray-500">{lifeYears(chosen)}</span>}
            </span>
            <button type="button" onClick={() => setSearching(true)} className="px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 rounded">Đổi</button>
            <button type="button" onClick={() => onChange(undefined)} className="px-2 py-1 text-xs font-semibold text-gray-500 hover:text-red-600 hover:bg-red-50 rounded" aria-label={`Bỏ ${label.toLowerCase()}`}>Bỏ</button>
          </div>
        ) : (
          <PersonPicker
            people={candidates}
            ariaLabel={label}
            placeholder={chosen ? `Tìm ${label.toLowerCase()} khác…` : `${emptyText} — gõ tên để chọn`}
            autoFocus={searching}
            onCancel={() => setSearching(false)}
            onPick={(p) => { onChange(p.id); setSearching(false); }}
          />
        )}
      </div>
    </div>
  );
};

export default PersonSelect;
