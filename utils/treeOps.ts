import { FamilyTreeData, Gender, LatLng, People, Person, Place } from '../types';
import { pickRootId } from './relationshipPath';
import { sameValue } from './changes';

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
    // Leave an unchanged spouse untouched, so the change lists only who really changed.
    const sameSpouses = spouseIds === spouse.spouseIds || sameValue(spouseIds, spouse.spouseIds ?? []);
    if (sameSpouses && sameValue(weddingDates, spouse.weddingDates ?? {})) continue;
    people[spouseId] = { ...spouse, spouseIds, weddingDates };
  }
};

/**
 * Oldest known ancestor above `id`, following the father first (the line a gia phả is kept
 * along), then an adoptive father, then the mothers.
 */
export const topAncestor = (people: People, id: string): string => {
  const seen = new Set([id]);
  for (let current = id; ;) {
    const p = people[current];
    const up = [p?.fatherId, p?.adoptiveFatherId, p?.motherId, p?.adoptiveMotherId].find((x): x is string => !!x && !!people[x] && !seen.has(x));
    if (!up) return current;
    seen.add(up);
    current = up;
  }
};

/** The founder stays at the top: when parents are added above the root, the root moves up to them. */
const withFounderOnTop = (data: FamilyTreeData): FamilyTreeData => {
  if (!data.rootId || !data.people[data.rootId]) return data;
  const top = topAncestor(data.people, data.rootId);
  return top === data.rootId ? data : { ...data, rootId: top };
};

export const addPerson = (data: FamilyTreeData, id: string, personData: Omit<Person, 'id'>): FamilyTreeData => {
  const people = { ...data.people, [id]: { ...personData, id } };
  syncSpouses(people, id, []);
  return withFounderOnTop({ ...data, people, rootId: data.rootId ?? id });
};

export const updatePerson = (data: FamilyTreeData, id: string, changes: Partial<Person>): FamilyTreeData => {
  const previous = data.people[id];
  if (!previous) return data;
  const people = { ...data.people, [id]: { ...previous, ...changes, id } };
  syncSpouses(people, id, previous.spouseIds || []);
  return withFounderOnTop({ ...data, people });
};

/**
 * Makes `parentId` the father or (for a woman) the mother of `childId`, unless that parent is
 * already set: an existing parent is never replaced. Returns `data` unchanged then.
 */
export const linkParent = (data: FamilyTreeData, childId: string, parentId: string): FamilyTreeData => {
  const child = data.people[childId];
  const parent = data.people[parentId];
  if (!child || !parent) return data;
  const field = parent.gender === Gender.Female ? 'motherId' : 'fatherId';
  return child[field] ? data : updatePerson(data, childId, { [field]: parentId });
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
