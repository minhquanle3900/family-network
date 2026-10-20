import { Person } from '../types';
import { dateParts, isDeceased, isRecordedDeceased } from './dates';

const todayParts = (today: Date) => ({ year: today.getFullYear(), month: today.getMonth() + 1, day: today.getDate() });

/**
 * Age in whole years: at death for the deceased, today for the living. Works on partial dates
 * ('1950', '1950-03'): the year difference, corrected by month and day where both are known.
 * Null when the birth date (or a given death date) is not a valid date.
 */
export const calculateAge = (birthDate?: string, deathDate?: string, today: Date = new Date()): number | null => {
  const start = dateParts(birthDate);
  const end = deathDate ? dateParts(deathDate) : todayParts(today);
  if (!start || !end) return null;

  let age = end.year - start.year;
  if (start.month && end.month) {
    if (end.month < start.month || (end.month === start.month && start.day && end.day && end.day < start.day)) age--;
  }
  return age < 0 ? 0 : age;
};

/** Age of an infant (under 1 year) in whole months; 0 when either date lacks a month. */
export const calculateAgeInMonths = (birthDate: string, deathDate: string): number => {
  const start = dateParts(birthDate);
  const end = dateParts(deathDate);
  if (!start?.month || !end?.month) return 0;
  let months = (end.year - start.year) * 12 + (end.month - start.month);
  if (start.day && end.day && end.day < start.day) months--;
  return Math.max(0, months);
};

/** Age threshold for "Thọ" (long life) rather than "Hưởng dương" when speaking of the deceased. */
export const AGE_LONGEVITY_THRESHOLD = 60;

type LifespanFields = Pick<Person, 'birthDate' | 'deathDate' | 'birthDateApprox' | 'deathDateApprox' | 'deceased' | 'deathLunar'>;

/** Short status line: "46 tuổi", "Thọ 70 tuổi", "Hưởng dương 3 tháng", "Thọ khoảng 80 tuổi". */
export const describeLifespan = (person: LifespanFields, today: Date = new Date()): string | null => {
  const deceased = isDeceased(person, today);
  // Dead but the date is unknown: no age can be given.
  if (deceased && !person.deathDate) return isRecordedDeceased(person) ? 'Đã mất' : 'Chưa rõ ngày mất';

  const age = calculateAge(person.birthDate, person.deathDate, today);
  if (age === null) return deceased ? 'Đã mất' : null;
  // Partial or estimated dates only give an approximate age.
  const approx = !!person.birthDateApprox || !!person.deathDateApprox
    || !dateParts(person.birthDate)?.day || (!!person.deathDate && !dateParts(person.deathDate)?.day);
  const about = approx ? 'khoảng ' : '';
  if (!deceased) return `${about}${age} tuổi`;
  if (age < 1 && person.birthDate) {
    const months = calculateAgeInMonths(person.birthDate, person.deathDate!);
    return months > 0 ? `Hưởng dương ${about}${months} tháng` : 'Hưởng dương';
  }
  return age >= AGE_LONGEVITY_THRESHOLD ? `Thọ ${about}${age} tuổi` : `Hưởng dương ${about}${age} tuổi`;
};
