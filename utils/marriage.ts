import { People, Person } from '../types';

/**
 * Wedding date of the marriage between two people. Prefers the per-marriage
 * `weddingDates` map; the legacy single `weddingDate` is only trusted for someone
 * with exactly one spouse, where it cannot belong to a different marriage.
 */
export const getWeddingDate = (person: Person, spouse: Person): string | undefined =>
  person.weddingDates?.[spouse.id] ||
  spouse.weddingDates?.[person.id] ||
  (person.spouseIds?.length === 1 ? person.weddingDate : undefined) ||
  (spouse.spouseIds?.length === 1 ? spouse.weddingDate : undefined) ||
  undefined;

export interface Marriage {
  /** The partner with the smaller id, so each couple is listed once. */
  a: Person;
  b: Person;
  weddingDate?: string;
}

/** Every couple exactly once. */
export const listMarriages = (people: People): Marriage[] => {
  const marriages: Marriage[] = [];
  (Object.values(people) as Person[]).forEach((person) => {
    person.spouseIds?.forEach((spouseId) => {
      const spouse = people[spouseId];
      if (spouse && person.id < spouse.id) {
        marriages.push({ a: person, b: spouse, weddingDate: getWeddingDate(person, spouse) });
      }
    });
  });
  return marriages;
};
