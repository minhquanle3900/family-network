import { Person } from '../types';
import { isoToLunar, LunarDate, nextDeathAnniversary, nextLunarAnniversary } from './lunarCalendar';

/**
 * Dates are stored as text: 'YYYY-MM-DD', or 'YYYY-MM' / 'YYYY' when only part of the date is
 * known, which is common for older generations. ISO prefixes sort chronologically as strings.
 */

export type DatePrecision = 'day' | 'month' | 'year';

const DATE_RE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

export interface DateParts {
  year: number;
  month?: number;
  day?: number;
}

/** Parts of a stored date, or null when it is not a valid full or partial date. */
export const dateParts = (value?: string): DateParts | null => {
  const match = value?.match(DATE_RE);
  if (!match) return null;
  const year = Number(match[1]);
  const month = match[2] ? Number(match[2]) : undefined;
  const day = match[3] ? Number(match[3]) : undefined;
  if (month !== undefined && (month < 1 || month > 12)) return null;
  if (day !== undefined && (day < 1 || day > daysInMonth(year, month!))) return null;
  return { year, month, day };
};

export const isDateValue = (value?: string): boolean => dateParts(value) !== null;

export const datePrecision = (value?: string): DatePrecision | null => {
  const parts = dateParts(value);
  return !parts ? null : parts.day ? 'day' : parts.month ? 'month' : 'year';
};

export const isFullDate = (value?: string): value is string => datePrecision(value) === 'day';

export const dateYear = (value?: string): number | null => dateParts(value)?.year ?? null;

const pad = (n: number) => String(n).padStart(2, '0');

/** '1950-03-15' → '15/03/1950', '1950-03' → '03/1950', '1950' → '1950'; `approx` adds "khoảng". */
export const formatDate = (value?: string, approx = false): string => {
  const parts = dateParts(value);
  if (!parts) return value ?? '';
  const text = parts.day ? `${pad(parts.day)}/${pad(parts.month!)}/${parts.year}` : parts.month ? `${pad(parts.month)}/${parts.year}` : String(parts.year);
  return approx ? `khoảng ${text}` : text;
};

/** Year only, with "~" for approximate dates: for compact "1920 – ~1985" spans. */
export const formatYear = (value?: string, approx = false): string => {
  const year = dateYear(value);
  return year === null ? '' : `${approx ? '~' : ''}${year}`;
};

/**
 * Reads what people type: "15/3/1950", "15.03.1950", "3/1950", "1950" or ISO "1950-03-15".
 * Returns the stored form, undefined for an empty field, or null when it is not a valid date.
 */
export const parseDateInput = (text: string): string | undefined | null => {
  const t = text.trim();
  if (!t) return undefined;
  if (isDateValue(t)) return t;
  const match = t.match(/^(?:(\d{1,2})[/.\-\s]+)?(?:(\d{1,2})[/.\-\s]+)?(\d{4})$/);
  if (!match) return null;
  const [, a, b, year] = match;
  // One number before the year is the month; two are day then month.
  const [day, month] = b !== undefined ? [a, b] : [undefined, a];
  const value = month === undefined ? year : day === undefined ? `${year}-${pad(Number(month))}` : `${year}-${pad(Number(month))}-${pad(Number(day))}`;
  return isDateValue(value) ? value : null;
};

/**
 * True only when `a` is certainly earlier than `b`, comparing at the precision both share:
 * '1950' is not before '1950-05-01', but '1949' is.
 */
export const isDefinitelyBefore = (a?: string, b?: string): boolean => {
  if (!a || !b || !isDateValue(a) || !isDateValue(b)) return false;
  const n = Math.min(a.length, b.length);
  return a.slice(0, n) < b.slice(0, n);
};

/** Oldest plausible age: someone born longer ago and recorded without a death is presumed dead. */
export const MAX_PLAUSIBLE_AGE = 110;

/** Year the person would have turned MAX_PLAUSIBLE_AGE has passed. */
const isPresumedDead = (p: Pick<Person, 'birthDate'>, today: Date): boolean => {
  const year = dateYear(p.birthDate);
  return year !== null && today.getFullYear() - year > MAX_PLAUSIBLE_AGE;
};

/** Dead as recorded (death date, "đã mất" flag, giỗ date) or presumed from a very old birth date. */
export const isDeceased = (p: Pick<Person, 'deathDate' | 'deceased' | 'deathLunar' | 'birthDate'>, today: Date = new Date()): boolean =>
  !!p.deathDate || !!p.deceased || !!p.deathLunar || isPresumedDead(p, today);

/** Recorded as dead, as opposed to only presumed dead because of their age. */
export const isRecordedDeceased = (p: Pick<Person, 'deathDate' | 'deceased' | 'deathLunar'>): boolean =>
  !!p.deathDate || !!p.deceased || !!p.deathLunar;

/**
 * Birth and death years for compact labels: "1880 – 1950", "~1850 – ?", "1940" for the living,
 * "" when nothing is known.
 */
export const lifeYears = (p: Pick<Person, 'birthDate' | 'deathDate' | 'birthDateApprox' | 'deathDateApprox' | 'deceased' | 'deathLunar'>, today: Date = new Date()): string => {
  const born = formatYear(p.birthDate, p.birthDateApprox);
  if (!isDeceased(p, today)) return born;
  const died = formatYear(p.deathDate, p.deathDateApprox);
  return born || died ? `${born || '?'} – ${died || '?'}` : '';
};

/**
 * Lunar date of death used for the giỗ: converted from a full solar death date, else the giỗ
 * day entered directly (with the death year when that is known).
 */
export const deathLunarOf = (p: Pick<Person, 'deathDate' | 'deathLunar'>): (Omit<LunarDate, 'year'> & { year?: number }) | null => {
  if (isFullDate(p.deathDate)) return isoToLunar(p.deathDate);
  if (!p.deathLunar) return null;
  return { day: p.deathLunar.day, month: p.deathLunar.month, isLeapMonth: false, year: dateYear(p.deathDate) ?? undefined };
};

/** Next giỗ of a person on or after `from`; `years` is null when the death year is unknown. */
export const nextGioOf = (p: Pick<Person, 'deathDate' | 'deathLunar'>, from: Date = new Date()) => {
  if (isFullDate(p.deathDate)) return nextDeathAnniversary(p.deathDate, from);
  if (!p.deathLunar) return null;
  return nextLunarAnniversary(p.deathLunar, dateYear(p.deathDate), from);
};
