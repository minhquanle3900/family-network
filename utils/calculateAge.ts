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


/** Age threshold for "Thọ" (long life) rather than "Hưởng dương" when speaking of the deceased. */
export const AGE_LONGEVITY_THRESHOLD = 60;

/** Short status line: "46 tuổi", "Thọ 70 tuổi", "Hưởng dương 3 tháng". */
export const describeLifespan = (person: Pick<Person, 'birthDate' | 'deathDate'>): string | null => {
  const age = calculateAge(person.birthDate, person.deathDate);
  if (age === null) return person.deathDate ? 'Đã mất' : null;
  if (!person.deathDate) return `${age} tuổi`;
  if (age < 1 && person.birthDate) {
    const months = calculateAgeInMonths(person.birthDate, person.deathDate);
    return months > 0 ? `Hưởng dương ${months} tháng` : 'Hưởng dương';
  }
  return age >= AGE_LONGEVITY_THRESHOLD ? `Thọ ${age} tuổi` : `Hưởng dương ${age} tuổi`;
};
