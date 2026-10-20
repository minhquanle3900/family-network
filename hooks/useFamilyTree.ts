import { useState, useEffect, useCallback, useMemo } from 'react';
import { People, Person, Gender, LatLng, Place } from '../types';
import { applySampleBurials, SampleBurialResult } from '../utils/sampleBurials';
import { findRelationship as findKinship } from '../utils/relationship';
import { FamilyTreeData } from '../utils/backup';

const LOCAL_STORAGE_KEY = 'familyTreeData';

const getInitialData = (): FamilyTreeData => {
  const savedData = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (savedData) {
    try {
      const parsedData = JSON.parse(savedData);
      // Basic validation to ensure it's not just any random JSON
      if (parsedData && typeof parsedData.people === 'object' && 'rootId' in parsedData) {
          // Data saved before places existed has no `places` key.
          return { places: {}, ...parsedData };
      }
    } catch (error) {
      console.error("Failed to parse family tree data from localStorage, using default data.", error);
      // Clear corrupted data
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    }
  }

  // New, more complex sample data for a multi-branch clan
  const people: People = {
    // --- TỔ TIÊN ---
    '1': { id: '1', name: 'Cụ Tổ Chung', gender: Gender.Male, spouseIds: ['2'], birthDate: '1850-01-01', deathDate: '1920-01-01', photoUrl: 'https://picsum.photos/seed/1/100', bio: 'Người sáng lập ra dòng họ. Cụ là một nhà nho yêu nước, có công khai phá đất đai trong vùng.' },
    '2': { id: '2', name: 'Cụ Bà Tổ', gender: Gender.Female, spouseIds: ['1'], birthDate: '1855-01-01', deathDate: '1925-01-01', photoUrl: 'https://picsum.photos/seed/2/100', bio: 'Vợ cả của Cụ Tổ, một người phụ nữ hiền thục, đảm đang, sinh được 3 người con trai.' },

    // --- CHI 1 (TRƯỞNG) ---
    '10': { id: '10', name: 'Ông Trưởng Chi 1', gender: Gender.Male, fatherId: '1', motherId: '2', spouseIds: ['11'], birthDate: '1880-01-01', deathDate: '1950-01-01', weddingDate: '1905-05-10', photoUrl: 'https://picsum.photos/seed/10/100', branch: 'Chi 1', bio: 'Con trai trưởng, kế nghiệp tổ tiên, quản lý gia sản và hương hỏa.' },
    '11': { id: '11', name: 'Bà Trưởng Chi 1', gender: Gender.Female, spouseIds: ['10'], birthDate: '1885-01-01', deathDate: '1960-01-01', photoUrl: 'https://picsum.photos/seed/11/100', branch: 'Chi 1' },
    
    '100': { id: '100', name: 'Bác Cả (Chi 1)', gender: Gender.Male, fatherId: '10', motherId: '11', spouseIds: ['101'], birthDate: '1910-01-01', photoUrl: 'https://picsum.photos/seed/100/100', branch: 'Chi 1' },
    '101': { id: '101', name: 'Vợ Bác Cả', gender: Gender.Female, spouseIds: ['100'], birthDate: '1912-01-01', photoUrl: 'https://picsum.photos/seed/101/100', branch: 'Chi 1' },
    
    '102': { id: '102', name: 'Cô Hai (Chi 1)', gender: Gender.Female, fatherId: '10', motherId: '11', spouseIds: ['201'], birthDate: '1915-01-01', photoUrl: 'https://picsum.photos/seed/102/100', branch: 'Chi 1', bio: 'Kết hôn với con trai của Chi 2, thắt chặt tình cảm hai chi.' },

    '1000': { id: '1000', name: 'Anh A (Cháu Đích Tôn)', gender: Gender.Male, fatherId: '100', motherId: '101', spouseIds: ['1001'], birthDate: '1940-08-20', weddingDate: '1965-11-15', photoUrl: 'https://picsum.photos/seed/1000/100', branch: 'Chi 1' },
    '1001': { id: '1001', name: 'Vợ Anh A', gender: Gender.Female, spouseIds: ['1000'], birthDate: '1942-01-01', photoUrl: 'https://picsum.photos/seed/1001/100', branch: 'Chi 1' },
    
    '10000': { id: '10000', name: 'Bé X (Chắt)', gender: Gender.Male, fatherId: '1000', motherId: '1001', birthDate: '1970-01-01', photoUrl: 'https://picsum.photos/seed/10000/100', branch: 'Chi 1' },
    
    // Example of an adopted child
    '1020': { id: '1020', name: 'Anh B (Con nuôi)', gender: Gender.Male, adoptiveFatherId: '201', adoptiveMotherId: '102', birthDate: '1945-01-01', photoUrl: 'https://picsum.photos/seed/1020/100', bio: 'Là con nuôi của Cô Hai (Chi 1) và Chú Ba (Chi 2).'},

    // --- CHI 2 (THỨ) ---
    '20': { id: '20', name: 'Ông Trưởng Chi 2', gender: Gender.Male, fatherId: '1', motherId: '2', spouseIds: ['21', '22'], birthDate: '1882-01-01', deathDate: '1955-01-01', photoUrl: 'https://picsum.photos/seed/20/100', branch: 'Chi 2', bio: 'Có hai đời vợ. Bà cả mất sớm, sau đó ông lấy bà hai.' },
    '21': { id: '21', name: 'Bà Cả (Chi 2)', gender: Gender.Female, spouseIds: ['20'], birthDate: '1888-01-01', deathDate: '1930-01-01', photoUrl: 'https://picsum.photos/seed/21/100', branch: 'Chi 2' },
    '22': { id: '22', name: 'Bà Hai (Chi 2)', gender: Gender.Female, spouseIds: ['20'], birthDate: '1900-01-01', deathDate: '1970-01-01', photoUrl: 'https://picsum.photos/seed/22/100', branch: 'Chi 2' },

    '200': { id: '200', name: 'Chú Ba (Con bà Cả)', gender: Gender.Male, fatherId: '20', motherId: '21', spouseIds: ['2001'], birthDate: '1918-01-01', photoUrl: 'https://picsum.photos/seed/200/100', branch: 'Chi 2' },
    '2001': { id: '2001', name: 'Vợ Chú Ba', gender: Gender.Female, spouseIds: ['200'], birthDate: '1920-01-01', photoUrl: 'https://picsum.photos/seed/2001/100', branch: 'Chi 2' },
    
    '201': { id: '201', name: 'Rể Chi 1 (từ Chi 2)', gender: Gender.Male, spouseIds: ['102'], fatherId: '20', motherId: '21', birthDate: '1914-01-01', weddingDate: '1938-03-20', photoUrl: 'https://picsum.photos/seed/201/100', branch: 'Chi 2', bio: 'Là con của Ông Trưởng Chi 2, cưới Cô Hai của Chi 1.' },
    
    '202': { id: '202', name: 'Dì Tư (Con bà Hai)', gender: Gender.Female, fatherId: '20', motherId: '22', birthDate: '1932-01-01', photoUrl: 'https://picsum.photos/seed/202/100', branch: 'Chi 2' },

    '2000': { id: '2000', name: 'Anh C (Cháu Chi 2)', gender: Gender.Male, fatherId: '200', motherId: '2001', spouseIds: ['302'], birthDate: '1950-01-01', photoUrl: 'https://picsum.photos/seed/2000/100', branch: 'Chi 2', bio: 'Lấy em họ bên Chi 3.' },

    // --- CHI 3 (ÚT) ---
    '30': { id: '30', name: 'Ông Út Chi 3', gender: Gender.Male, fatherId: '1', motherId: '2', spouseIds: ['31'], birthDate: '1890-01-01', deathDate: '1965-01-01', photoUrl: 'https://picsum.photos/seed/30/100', branch: 'Chi 3' },
    '31': { id: '31', name: 'Bà Út Chi 3', gender: Gender.Female, spouseIds: ['30'], birthDate: '1895-01-01', deathDate: '1975-01-01', photoUrl: 'https://picsum.photos/seed/31/100', branch: 'Chi 3' },
    
    '300': { id: '300', name: 'Chú Năm (Chi 3)', gender: Gender.Male, fatherId: '30', motherId: '31', birthDate: '1925-01-01', photoUrl: 'https://picsum.photos/seed/300/100', branch: 'Chi 3' },
    '302': { id: '302', name: 'Chị D (Cháu Chi 3)', gender: Gender.Female, fatherId: '30', motherId: '31', spouseIds: ['2000'], birthDate: '1952-01-01', photoUrl: 'https://picsum.photos/seed/302/100', branch: 'Chi 3', bio: 'Lấy anh họ bên Chi 2.' },
  };

  // Graves, cemetery and ancestral halls for the sample family (see utils/sampleBurials.ts).
  return applySampleBurials({ people, places: {}, rootId: '1' }).data;
};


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

export const useFamilyTree = () => {
  const [data, setData] = useState(getInitialData);
  const { people, places, rootId } = data;

  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
      setStorageError(null);
    } catch (error) {
      // Usually QuotaExceededError (~5 MB per site); keep working in memory and warn the user.
      console.error('Could not save family tree to localStorage', error);
      setStorageError('Không lưu được vào trình duyệt (có thể đã đầy bộ nhớ, thường do nhiều ảnh tải lên). Thay đổi mới sẽ mất khi tải lại trang — hãy tải bản sao lưu ngay và giảm bớt ảnh.');
    }
  }, [data]);

  const addPerson = useCallback((personData: Omit<Person, 'id'>) => {
    // Generate the id outside the updater so StrictMode's double invocation yields the same person.
    const newId = new Date().getTime().toString();
    setData(prevData => {
        const newPerson: Person = { ...personData, id: newId };
        const newPeople = { ...prevData.people, [newId]: newPerson };

        syncSpouses(newPeople, newId, []);

        const newRootId = prevData.rootId === null ? newId : prevData.rootId;
        return { ...prevData, people: newPeople, rootId: newRootId };
    });
  }, []);

  const updatePerson = useCallback((id: string, personData: Partial<Person>) => {
    setData(prevData => {
        const newPeople = { ...prevData.people };
        const oldPerson = newPeople[id];
        const updatedPerson = { ...oldPerson, ...personData };
        newPeople[id] = updatedPerson;
        syncSpouses(newPeople, id, oldPerson.spouseIds || []);

        return { ...prevData, people: newPeople };
    });
  }, []);

  /** Removes a person and every reference to them. Ask the user first: this cannot be undone. */
  const deletePerson = useCallback((id: string) => {
    setData(prevData => {
        const newPeople = { ...prevData.people };
        const personToDelete = newPeople[id];
        if (!personToDelete) return prevData;

        delete newPeople[id];

        // Clean up spouse and parent references, copying every person that changes
        (Object.values(newPeople) as Person[]).forEach((p) => {
            const refsDeleted = p.spouseIds?.includes(id) || p.fatherId === id || p.motherId === id
                || p.adoptiveFatherId === id || p.adoptiveMotherId === id || p.worship?.caretakerId === id;
            if (!refsDeleted) return;
            newPeople[p.id] = {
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

        const newPlaces = { ...prevData.places };
        (Object.values(newPlaces) as Place[]).forEach((place) => {
            if (place.caretakerId === id) newPlaces[place.id] = { ...place, caretakerId: undefined };
        });

        const newRootId = prevData.rootId === id ? (Object.keys(newPeople)[0] || null) : prevData.rootId;

        return { people: newPeople, places: newPlaces, rootId: newRootId };
    });
  }, []);

  const addPlace = useCallback((placeData: Omit<Place, 'id'>): string => {
    const id = `p-${Date.now().toString(36)}`;
    setData(prevData => ({ ...prevData, places: { ...prevData.places, [id]: { ...placeData, id } } }));
    return id;
  }, []);

  const updatePlace = useCallback((id: string, placeData: Partial<Place>) => {
    setData(prevData => prevData.places[id]
      ? { ...prevData, places: { ...prevData.places, [id]: { ...prevData.places[id], ...placeData, id } } }
      : prevData);
  }, []);

  /** Deletes a place and unlinks every grave / altar that pointed to it. */
  const deletePlace = useCallback((id: string) => {
    setData(prevData => {
      const places = { ...prevData.places };
      delete places[id];
      const people = { ...prevData.people };
      (Object.values(people) as Person[]).forEach((p) => {
        if (p.burial?.placeId !== id && p.worship?.placeId !== id) return;
        people[p.id] = {
          ...p,
          burial: p.burial && { ...p.burial, placeId: p.burial.placeId === id ? undefined : p.burial.placeId },
          worship: p.worship && { ...p.worship, placeId: p.worship.placeId === id ? undefined : p.worship.placeId },
        };
      });
      return { ...prevData, people, places };
    });
  }, []);

  const getPerson = useCallback((id: string | undefined): Person | undefined => {
    return id ? people[id] : undefined;
  }, [people]);
  
  const getChildren = useCallback((personId: string): Person[] => {
    if (!people[personId]) return [];

    // Match on the parent links themselves, not on the parent's gender, so a gender
    // change (or Gender.Other) never hides children.
    return (Object.values(people) as Person[]).filter((child) =>
      child.fatherId === personId ||
      child.motherId === personId ||
      child.adoptiveFatherId === personId ||
      child.adoptiveMotherId === personId
    );
  }, [people]);


  const getBranchFounders = useCallback(() => {
    if (!rootId) return [];
    const rootPerson = getPerson(rootId);
    if (!rootPerson) return [];
    // Founders are the children of the main root who have a 'branch' property.
    return getChildren(rootId).filter(child => child.branch);
  }, [rootId, getPerson, getChildren]);

  const findRelationship = useCallback(
    (person1Id: string, person2Id: string): string => findKinship(people, person1Id, person2Id),
    [people]
  );

  /** Sets (or clears) the exact coordinates of a person's grave, keeping the rest of the burial info. */
  const setGraveLocation = useCallback((personId: string, location: LatLng | undefined) => {
    setData(prevData => {
      const person = prevData.people[personId];
      if (!person) return prevData;
      return { ...prevData, people: { ...prevData.people, [personId]: { ...person, burial: { ...person.burial, location } } } };
    });
  }, []);

  /** Fills in sample graves/places for deceased people without a position (see applySampleBurials). */
  const loadSampleBurials = useCallback((): SampleBurialResult => {
    // Computed from the current snapshot so the caller can report counts synchronously.
    const result = applySampleBurials(data);
    setData(result.data);
    return result;
  }, [data]);

  /** Replaces the whole tree, e.g. when restoring a backup or importing GEDCOM. */
  const replaceData = useCallback((next: FamilyTreeData) => setData(next), []);

  // Memoized so consumers' effects and memos don't re-run on every render.
  const peopleList = useMemo(() => Object.values(people) as Person[], [people]);

  const placeList = useMemo(() => Object.values(places) as Place[], [places]);

  return { people, places, placeList, addPlace, updatePlace, deletePlace, setGraveLocation, loadSampleBurials, rootId, addPerson, updatePerson, deletePerson, getPerson, getChildren, getBranchFounders, findRelationship, peopleList, replaceData, storageError };
};