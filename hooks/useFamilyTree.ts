import { useState, useEffect, useCallback } from 'react';
import { People, Person, Gender } from '../types';

const LOCAL_STORAGE_KEY = 'familyTreeData';

const getInitialData = (): { people: People; rootId: string | null } => {
  const savedData = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (savedData) {
    try {
      const parsedData = JSON.parse(savedData);
      // Basic validation to ensure it's not just any random JSON
      if (parsedData && typeof parsedData.people === 'object' && 'rootId' in parsedData) {
          return parsedData;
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
  return { people, rootId: '1' };
};


export const useFamilyTree = () => {
  const [data, setData] = useState(getInitialData);
  const { people, rootId } = data;

  useEffect(() => {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  const addPerson = useCallback((personData: Omit<Person, 'id'>) => {
    setData(prevData => {
        const newId = new Date().getTime().toString();
        const newPerson: Person = { ...personData, id: newId };
        const newPeople = { ...prevData.people, [newId]: newPerson };

        // Link spouses
        if (newPerson.spouseIds) {
            newPerson.spouseIds.forEach(spouseId => {
                if (newPeople[spouseId]) {
                    const spouse = newPeople[spouseId];
                    if (!spouse.spouseIds?.includes(newId)) {
                        spouse.spouseIds = [...(spouse.spouseIds || []), newId];
                    }
                }
            });
        }

        const newRootId = prevData.rootId === null ? newId : prevData.rootId;
        return { people: newPeople, rootId: newRootId };
    });
  }, []);

  const updatePerson = useCallback((id: string, personData: Partial<Person>) => {
    setData(prevData => {
        const newPeople = { ...prevData.people };
        const oldPerson = newPeople[id];
        const updatedPerson = { ...oldPerson, ...personData };
        newPeople[id] = updatedPerson;

        // Handle spouse relationship changes
        const oldSpouseIds = oldPerson.spouseIds || [];
        const newSpouseIds = updatedPerson.spouseIds || [];

        const addedSpouses = newSpouseIds.filter(sid => !oldSpouseIds.includes(sid));
        const removedSpouses = oldSpouseIds.filter(sid => !newSpouseIds.includes(sid));
        
        addedSpouses.forEach(spouseId => {
            if (newPeople[spouseId]) {
                const spouse = newPeople[spouseId];
                if (!spouse.spouseIds?.includes(id)) {
                    spouse.spouseIds = [...(spouse.spouseIds || []), id];
                }
            }
        });

        removedSpouses.forEach(spouseId => {
            if (newPeople[spouseId]) {
                const spouse = newPeople[spouseId];
                if (spouse.spouseIds?.includes(id)) {
                    spouse.spouseIds = spouse.spouseIds.filter(sid => sid !== id);
                }
            }
        });

        return { ...prevData, people: newPeople };
    });
  }, []);

  const deletePerson = useCallback((id: string) => {
    if (!window.confirm("Bạn có chắc chắn muốn xóa thành viên này? Hành động này không thể hoàn tác.")) {
        return;
    }
    setData(prevData => {
        const newPeople = { ...prevData.people };
        const personToDelete = newPeople[id];
        if (!personToDelete) return prevData;

        delete newPeople[id];

        // Clean up spouse references
        personToDelete.spouseIds?.forEach(spouseId => {
            if (newPeople[spouseId]) {
                newPeople[spouseId].spouseIds = newPeople[spouseId].spouseIds?.filter(sid => sid !== id);
            }
        });

        // Clean up parent references
        (Object.values(newPeople) as Person[]).forEach((p) => {
            if (p.fatherId === id) p.fatherId = undefined;
            if (p.motherId === id) p.motherId = undefined;
            if (p.adoptiveFatherId === id) p.adoptiveFatherId = undefined;
            if (p.adoptiveMotherId === id) p.adoptiveMotherId = undefined;
        });

        const newRootId = prevData.rootId === id ? (Object.keys(newPeople)[0] || null) : prevData.rootId;

        return { people: newPeople, rootId: newRootId };
    });
  }, []);

  const getPerson = useCallback((id: string | undefined): Person | undefined => {
    return id ? people[id] : undefined;
  }, [people]);
  
  const getChildren = useCallback((personId: string): Person[] => {
    const person = getPerson(personId);
    if (!person) return [];
  
    return (Object.values(people) as Person[]).filter((child) => {
      // Check for biological relationship
      if (person.gender === Gender.Male && child.fatherId === personId) {
        return true;
      }
      if (person.gender === Gender.Female && child.motherId === personId) {
        return true;
      }
  
      // Check for adoptive relationship
      if (person.gender === Gender.Male && child.adoptiveFatherId === personId) {
        return true;
      }
      if (person.gender === Gender.Female && child.adoptiveMotherId === personId) {
        return true;
      }
  
      // If the person has spouses, check if any spouse is the other parent.
      // This logic is complex and might be better handled by checking both parents.
      // A simpler approach is to find all children where this person is a parent, regardless of the other parent.
      return false;
    });
  }, [people, getPerson]);


  const getBranchFounders = useCallback(() => {
    if (!rootId) return [];
    const rootPerson = getPerson(rootId);
    if (!rootPerson) return [];
    // Founders are the children of the main root who have a 'branch' property.
    return getChildren(rootId).filter(child => child.branch);
  }, [rootId, getPerson, getChildren]);

  const findRelationship = useCallback((person1Id: string, person2Id: string): string => {
    if (person1Id === person2Id) return "Chính họ";

    const person1 = getPerson(person1Id);
    const person2 = getPerson(person2Id);
    if (!person1 || !person2) return "Không rõ";

    // The function returns the relationship of person1 TO person2.
    // E.g., if person1 is the son of person2, it returns "Con trai".

    // 1. Check direct relationships first
    if (person1.spouseIds?.includes(person2Id)) return person1.gender === Gender.Male ? "Chồng" : "Vợ";
    if (person1.fatherId === person2Id || person1.motherId === person2Id) return person1.gender === Gender.Male ? "Con trai (ruột)" : "Con gái (ruột)";
    if (person1.adoptiveFatherId === person2Id || person1.adoptiveMotherId === person2Id) return person1.gender === Gender.Male ? "Con trai (nuôi)" : "Con gái (nuôi)";
    
    if (person2.fatherId === person1Id || person2.motherId === person1Id) return person1.gender === Gender.Male ? "Cha (ruột)" : "Mẹ (ruột)";
    if (person2.adoptiveFatherId === person1Id || person2.adoptiveMotherId === person1Id) return person1.gender === Gender.Male ? "Cha (nuôi)" : "Mẹ (nuôi)";

    
    // 2. For complex relationships, find the Most Recent Common Ancestor (MRCA)
    const getAncestorsMap = (startId: string): Map<string, number> => {
        const ancestors = new Map<string, number>();
        const queue: { id: string; level: number }[] = [{ id: startId, level: 0 }];
        let head = 0;
        while(head < queue.length) {
            const { id, level } = queue[head++];
            if (ancestors.has(id)) continue; // Avoid cycles
            ancestors.set(id, level);
            const p = getPerson(id);
            if (p) {
                if (p.fatherId) queue.push({ id: p.fatherId, level: level + 1 });
                if (p.motherId) queue.push({ id: p.motherId, level: level + 1 });
                if (p.adoptiveFatherId) queue.push({ id: p.adoptiveFatherId, level: level + 1 });
                if (p.adoptiveMotherId) queue.push({ id: p.adoptiveMotherId, level: level + 1 });
            }
        }
        return ancestors;
    };

    const ancestors1 = getAncestorsMap(person1Id);
    const ancestors2 = getAncestorsMap(person2Id);

    let mrcaId: string | null = null;
    let minLevel = Infinity;

    // The MRCA is the common ancestor closest to person1 (i.e., with the smallest level from person1's perspective)
    for (const [id, level] of ancestors1.entries()) {
        if (ancestors2.has(id)) {
            if (level < minLevel) {
                minLevel = level;
                mrcaId = id;
            }
        }
    }

    if (!mrcaId) return "Không có quan hệ huyết thống hoặc quan hệ nuôi";

    const p1Level = ancestors1.get(mrcaId)!;
    const p2Level = ancestors2.get(mrcaId)!;

    // Case A: Direct ancestor/descendant
    if (mrcaId === person1Id) { // person1 is an ancestor of person2
        const generations = ["Cha/Mẹ", "Ông/Bà", "Cụ", "Kỵ"];
        if (p2Level > 0) {
            const rel = generations[p2Level - 1] || `${p2Level} đời trên`;
             if (rel === "Cha/Mẹ") return person1.gender === Gender.Male ? "Cha" : "Mẹ";
             if (rel === "Ông/Bà") return person1.gender === Gender.Male ? "Ông" : "Bà";
             return rel;
        }
    }
    if (mrcaId === person2Id) { // person2 is an ancestor of person1
        const generations = ["Con", "Cháu", "Chắt", "Chút"];
        if (p1Level > 0) {
            return generations[p1Level - 1] || `Đời dưới ${p1Level} bậc`;
        }
    }

    // Case B: Siblings
    if (p1Level === 1 && p2Level === 1) {
        if ((person1.fatherId && person1.fatherId === person2.fatherId && person1.motherId && person1.motherId === person2.motherId)) {
            return "Anh/Chị/Em ruột";
        }
         if ((person1.adoptiveFatherId && person1.adoptiveFatherId === person2.adoptiveFatherId && person1.adoptiveMotherId && person1.adoptiveMotherId === person2.adoptiveMotherId)) {
            return "Anh/Chị/Em nuôi";
        }
        if ((person1.fatherId && person1.fatherId === person2.fatherId) || (person1.motherId && person1.motherId === person2.motherId)) {
            return "Anh/Chị/Em cùng cha khác mẹ / cùng mẹ khác cha";
        }
        return "Anh/Chị/Em"; // Fallback for complex family structures
    }

    // Case C: Uncle/Aunt <-> Nephew/Niece
    if (p1Level === 2 && p2Level === 1) { // person2 is person1's uncle/aunt => person1 is person2's nephew/niece
        return "Cháu";
    }
    if (p1Level === 1 && p2Level === 2) { // person1 is person2's uncle/aunt
        return person1.gender === Gender.Male ? "Chú/Bác/Cậu" : "Cô/Dì";
    }

    // Case D: Cousins
    if (p1Level === p2Level) {
        if (p1Level === 2) return "Anh/Chị/Em họ";
        return `Anh/Chị/Em họ đời thứ ${p1Level - 1}`;
    }
    
    // Case E: More distant relationships (cousins once/twice removed)
    if (p1Level > p2Level) { // person1 is in a younger generation
        return "Cháu họ";
    } else { // p1 is in an older generation
        return person1.gender === Gender.Male ? "Chú/Bác họ" : "Cô/Dì họ";
    }

  }, [getPerson]);


  return { people, rootId, addPerson, updatePerson, deletePerson, getPerson, getChildren, getBranchFounders, findRelationship, peopleList: Object.values(people) as Person[] };
};