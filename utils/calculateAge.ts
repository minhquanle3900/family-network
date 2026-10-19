import { Person } from '../types';

/**
 * Calculates the age of a person.
 * If the person is deceased, it calculates their age at death.
 * If the person is alive, it calculates their current age.
 * @param birthDate - The birth date string in 'YYYY-MM-DD' format.
 * @param deathDate - The death date string in 'YYYY-MM-DD' format (optional).
 * @returns The calculated age as a number, or null if the birth date is invalid.
 */
export const calculateAge = (birthDate?: string, deathDate?: string): number | null => {
  if (!birthDate) {
    return null;
  }

  const start = new Date(birthDate);
  const end = deathDate ? new Date(deathDate) : new Date();

  if (isNaN(start.getTime())) {
    return null;
  }
  
  // Calculate the difference in years
  let age = end.getFullYear() - start.getFullYear();
  const monthDiff = end.getMonth() - start.getMonth();
  
  // If the end date's month is earlier than the start date's month,
  // or if it's the same month but an earlier day, then subtract one year.
  if (monthDiff < 0 || (monthDiff === 0 && end.getDate() < start.getDate())) {
    age--;
  }

  return age < 0 ? 0 : age;
};

/**
 * Calculates the age of an infant (under 1 year) in months.
 * Should only be called for deceased infants where age in years is 0.
 * @param birthDate - The birth date string in 'YYYY-MM-DD' format.
 * @param deathDate - The death date string in 'YYYY-MM-DD' format.
 * @returns The calculated age in months.
 */
export const calculateAgeInMonths = (birthDate: string, deathDate: string): number => {
    const start = new Date(birthDate);
    const end = new Date(deathDate);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        return 0;
    }

    let months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
    
    if (end.getDate() < start.getDate()) {
        months--;
    }

    return Math.max(0, months);
};

/** Older than this with no death date recorded almost certainly means the death date is missing. */
export const MAX_PLAUSIBLE_AGE = 110;

/** True when the person has no death date and is young enough to plausibly be alive. */
export const isPresumedLiving = (person: Pick<Person, 'birthDate' | 'deathDate'>): boolean =>
  !person.deathDate && (calculateAge(person.birthDate) ?? 0) <= MAX_PLAUSIBLE_AGE;

/** No death date recorded, but too old to still be alive. */
export const isDeathDateMissing = (person: Pick<Person, 'birthDate' | 'deathDate'>): boolean =>
  !person.deathDate && !isPresumedLiving(person);
