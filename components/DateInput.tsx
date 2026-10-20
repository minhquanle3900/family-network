import React, { useEffect, useId, useState } from 'react';
import { formatDate, parseDateInput } from '../utils/dates';

interface DateInputProps {
  label: string;
  /** Stored date: 'YYYY-MM-DD', 'YYYY-MM' or 'YYYY'. */
  value?: string;
  onChange: (value: string | undefined) => void;
  /** Reports whether the typed text is a valid date, so the form can block saving. */
  onValidityChange?: (valid: boolean) => void;
  /** Shows the "khoảng" (estimate) checkbox when given. */
  approx?: boolean;
  onApproxChange?: (approx: boolean) => void;
  hint?: React.ReactNode;
  className?: string;
  inputClassName?: string;
  compact?: boolean;
}

/**
 * Text field for full or partial dates, typed the Vietnamese way: "15/3/1950", "3/1950" or
 * "1950". Easier than a date picker for dates a century ago, and allows partly known dates.
 */
const DateInput: React.FC<DateInputProps> = ({ label, value, onChange, onValidityChange, approx, onApproxChange, hint, className = '', inputClassName = '', compact }) => {
  const id = useId();
  const [text, setText] = useState(() => formatDate(value));
  const parsed = parseDateInput(text);
  const invalid = parsed === null;

  // Follow outside changes (another person opened in the form) without fighting the user's
  // typing: `text` is left out of the dependencies on purpose.
  useEffect(() => {
    if (parseDateInput(text) !== value) setText(formatDate(value));
  }, [value]);

  useEffect(() => { onValidityChange?.(!invalid); }, [invalid, onValidityChange]);

  const handleChange = (next: string) => {
    setText(next);
    const result = parseDateInput(next);
    if (result !== null) onChange(result);
  };

  return (
    <div className={className}>
      {!compact && <label htmlFor={id} className="block text-sm font-medium text-gray-700">{label}</label>}
      <div className={`flex items-center gap-2 ${compact ? '' : 'mt-1'}`}>
        <input
          id={id}
          type="text"
          autoComplete="off"
          value={text}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={() => { if (parsed !== null) setText(formatDate(parsed)); }}
          placeholder="vd 15/3/1950, 3/1950, 1950"
          aria-label={compact ? label : undefined}
          aria-invalid={invalid}
          className={`block w-full min-w-0 border rounded-lg p-2 bg-white text-sm focus:outline-hidden focus:ring-3 transition ${invalid ? 'border-red-400 focus:border-red-500 focus:ring-red-300/40' : 'border-gray-300 focus:border-blue-500 focus:ring-blue-300/40'} ${inputClassName}`}
        />
        {onApproxChange && (
          <label className="flex items-center gap-1 text-xs text-gray-600 whitespace-nowrap select-none" title="Đánh dấu ngày ước tính, không chắc chắn">
            <input type="checkbox" checked={!!approx} onChange={(e) => onApproxChange(e.target.checked)} disabled={!value} />
            khoảng
          </label>
        )}
      </div>
      {invalid ? (
        <p className="mt-1 text-xs text-red-600">Chưa đúng ngày — ví dụ 15/3/1950, 3/1950 hoặc 1950.</p>
      ) : hint ? (
        <p className="mt-1 text-xs text-gray-500">{hint}</p>
      ) : null}
    </div>
  );
};

export default DateInput;
