import { FamilyTreeData, LatLng, People, Person, Place } from '../types';
import { pickRootId } from './relationshipPath';

/**
 * Edits of the family tree as pure functions: each returns a new FamilyTreeData and copies
 * only the people and places it changes, so React sees every change and undo can keep the
 * previous object.
 */

export const EMPTY_DATA: FamilyTreeData = { people: {}, places: {}, rootId: null };

/**
 * Mirrors person `id`'s spouse links (and per-marriage wedding dates) onto everyone who is
 * or was their spouse. Mutates only the `people` copy it is given, replacing changed spouses.
 */
const syncSpouses = (people: People, id: string, previousSpouseIds: string[]): void => {
  const person = people[id];
  const current = person.spouseIds || [];
  for (const spouseId of new Set([...previousSpouseIds, ...current])) {
    const spouse = people[spouseId];
    if (!spouse) continue;
    const linked = current.includes(spouseId);
    const spouseIds = linked
      ? (spouse.spouseIds?.includes(id) ? spouse.spouseIds : [...(spouse.spouseIds || []), id])
      : (spouse.spouseIds || []).filter(sid => sid !== id);
    const weddingDates = { ...spouse.weddingDates };
    // Only overwrite the spouse's date when this person carries per-marriage dates (the form always does).
    if (!linked) delete weddingDates[id];
    else if (person.weddingDates) {
      const date = person.weddingDates[spouseId];
      if (date) weddingDates[id] = date; else delete weddingDates[id];
    }
    people[spouseId] = { ...spouse, spouseIds, weddingDates };
  }
};

export const addPerson = (data: FamilyTreeData, id: string, personData: Omit<Person, 'id'>): FamilyTreeData => {
  const people = { ...data.people, [id]: { ...personData, id } };
  syncSpouses(people, id, []);
  return { ...data, people, rootId: data.rootId ?? id };
};

export const updatePerson = (data: FamilyTreeData, id: string, changes: Partial<Person>): FamilyTreeData => {
  const previous = data.people[id];
  if (!previous) return data;
  const people = { ...data.people, [id]: { ...previous, ...changes, id } };
  syncSpouses(people, id, previous.spouseIds || []);
  return { ...data, people };
};

/** Removes a person and every reference to them. */
export const removePerson = (data: FamilyTreeData, id: string): FamilyTreeData => {
  if (!data.people[id]) return data;
  const people = { ...data.people };
  delete people[id];

  (Object.values(people) as Person[]).forEach((p) => {
    const refsDeleted = p.spouseIds?.includes(id) || p.fatherId === id || p.motherId === id
      || p.adoptiveFatherId === id || p.adoptiveMotherId === id || p.worship?.caretakerId === id;
    if (!refsDeleted) return;
    people[p.id] = {
      ...p,
      spouseIds: p.spouseIds?.filter(sid => sid !== id),
      weddingDates: p.weddingDates && Object.fromEntries(Object.entries(p.weddingDates).filter(([sid]) => sid !== id)),
      fatherId: p.fatherId === id ? undefined : p.fatherId,
      motherId: p.motherId === id ? undefined : p.motherId,
      adoptiveFatherId: p.adoptiveFatherId === id ? undefined : p.adoptiveFatherId,
      adoptiveMotherId: p.adoptiveMotherId === id ? undefined : p.adoptiveMotherId,
      worship: p.worship && { ...p.worship, caretakerId: p.worship.caretakerId === id ? undefined : p.worship.caretakerId },
    };
  });

  const places = { ...data.places };
  (Object.values(places) as Place[]).forEach((place) => {
    if (place.caretakerId === id) places[place.id] = { ...place, caretakerId: undefined };
  });

  // Deleting the founder: the next most likely founder rather than whoever happens to come first.
  const rootId = data.rootId === id ? pickRootId(people) : data.rootId;
  return { ...data, people, places, rootId };
};

export const addPlace = (data: FamilyTreeData, id: string, placeData: Omit<Place, 'id'>): FamilyTreeData =>
  ({ ...data, places: { ...data.places, [id]: { ...placeData, id } } });

export const updatePlace = (data: FamilyTreeData, id: string, changes: Partial<Place>): FamilyTreeData =>
  data.places[id] ? { ...data, places: { ...data.places, [id]: { ...data.places[id], ...changes, id } } } : data;

/** Deletes a place and unlinks every grave / altar that pointed to it. */
export const removePlace = (data: FamilyTreeData, id: string): FamilyTreeData => {
  const places = { ...data.places };
  delete places[id];
  const people = { ...data.people };
  (Object.values(people) as Person[]).forEach((p) => {
    if (p.burial?.placeId !== id && p.worship?.placeId !== id) return;
    people[p.id] = {
      ...p,
      burial: p.burial && { ...p.burial, placeId: p.burial.placeId === id ? undefined : p.burial.placeId },
      worship: p.worship && { ...p.worship, placeId: p.worship.placeId === id ? undefined : p.worship.placeId },
    };
  });
  return { ...data, people, places };
};

/** Sets (or clears) the exact coordinates of a person's grave, keeping the rest of the burial info. */
export const setGraveLocation = (data: FamilyTreeData, personId: string, location: LatLng | undefined): FamilyTreeData => {
  const person = data.people[personId];
  if (!person) return data;
  return { ...data, people: { ...data.people, [personId]: { ...person, burial: { ...person.burial, location } } } };
};
