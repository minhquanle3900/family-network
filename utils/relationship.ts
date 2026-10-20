import { People, Person, Gender } from '../types';

/**
 * Vietnamese kinship terms. Every function answers "what is person1 TO person2?",
 * e.g. findRelationship(people, sonId, fatherId) === 'Con trai (ruột)'.
 */

type BloodKind = 'parent' | 'child' | 'sibling' | 'ancestor' | 'descendant' | 'uncle' | 'nephew' | 'cousin' | 'elderCousin' | 'youngerCousin';

/** Uncle/aunt term, used to pick the matching in-law term (Chú → Thím, Cậu → Mợ...). */
type UncleTerm = 'chu' | 'bac' | 'co' | 'cau' | 'di';

export interface BloodRelationship {
  kind: BloodKind;
  text: string;
  uncleTerm?: UncleTerm;
}

interface AncestorInfo {
  level: number;
  /** The person one step closer to the start of the search (undefined for the start itself). */
  next?: string;
}

const isMale = (p: Person) => p.gender === Gender.Male;
const isFemale = (p: Person) => p.gender === Gender.Female;
const byGender = (p: Person, male: string, female: string, other: string) =>
  isMale(p) ? male : isFemale(p) ? female : other;

const parentIdsOf = (p: Person): string[] =>
  [p.fatherId, p.motherId, p.adoptiveFatherId, p.adoptiveMotherId].filter((id): id is string => !!id);

const isFatherSide = (child: Person, parentId: string) =>
  child.fatherId === parentId || child.adoptiveFatherId === parentId;

/** Compares birth dates (ISO strings sort chronologically). Null when either is unknown. */
const isOlder = (a?: Person, b?: Person): boolean | null => {
  if (!a?.birthDate || !b?.birthDate || a.birthDate === b.birthDate) return null;
  return a.birthDate < b.birthDate;
};

const getAncestors = (people: People, startId: string): Map<string, AncestorInfo> => {
  const ancestors = new Map<string, AncestorInfo>();
  const queue: { id: string; level: number; next?: string }[] = [{ id: startId, level: 0 }];
  for (let head = 0; head < queue.length; head++) {
    const { id, level, next } = queue[head];
    if (ancestors.has(id)) continue; // also guards against cycles in bad data
    ancestors.set(id, { level, next });
    const person = people[id];
    if (person) parentIdsOf(person).forEach((parentId) => queue.push({ id: parentId, level: level + 1, next: id }));
  }
  return ancestors;
};

/** Walks from an ancestor back towards the start until `stepsFromStart` remain. */
const stepToward = (ancestors: Map<string, AncestorInfo>, fromId: string, stepsFromStart: number): string => {
  let id = fromId;
  while ((ancestors.get(id)?.level ?? 0) > stepsFromStart) id = ancestors.get(id)!.next!;
  return id;
};

const siblingTerm = (p1: Person, p2: Person): string => {
  const older = isOlder(p1, p2);
  if (older === null) return 'Anh/Chị/Em';
  return older ? byGender(p1, 'Anh', 'Chị', 'Anh/Chị') : byGender(p1, 'Em trai', 'Em gái', 'Em');
};

/** Relationship through shared ancestors only (including adoption), or null if none. */
export const findBloodRelationship = (people: People, id1: string, id2: string): BloodRelationship | null => {
  const p1 = people[id1];
  const p2 = people[id2];
  if (!p1 || !p2 || id1 === id2) return null;

  // Direct parent/child links, keeping the biological/adoptive distinction.
  if (p1.fatherId === id2 || p1.motherId === id2) return { kind: 'child', text: byGender(p1, 'Con trai (ruột)', 'Con gái (ruột)', 'Con (ruột)') };
  if (p1.adoptiveFatherId === id2 || p1.adoptiveMotherId === id2) return { kind: 'child', text: byGender(p1, 'Con trai (nuôi)', 'Con gái (nuôi)', 'Con (nuôi)') };
  if (p2.fatherId === id1 || p2.motherId === id1) return { kind: 'parent', text: byGender(p1, 'Cha (ruột)', 'Mẹ (ruột)', 'Cha/Mẹ (ruột)') };
  if (p2.adoptiveFatherId === id1 || p2.adoptiveMotherId === id1) return { kind: 'parent', text: byGender(p1, 'Cha (nuôi)', 'Mẹ (nuôi)', 'Cha/Mẹ (nuôi)') };

  const ancestors1 = getAncestors(people, id1);
  const ancestors2 = getAncestors(people, id2);

  // Most recent common ancestor: closest to person1, ties broken by closeness to person2.
  let mrca: string | null = null;
  for (const [id, info] of ancestors1) {
    const other = ancestors2.get(id);
    if (!other) continue;
    const best = mrca ? [ancestors1.get(mrca)!.level, ancestors2.get(mrca)!.level] : null;
    if (!best || info.level < best[0] || (info.level === best[0] && other.level < best[1])) mrca = id;
  }
  if (!mrca) return null;

  const l1 = ancestors1.get(mrca)!.level;
  const l2 = ancestors2.get(mrca)!.level;
  // The child of the MRCA on each line, and each person's own parent on that line.
  const head1 = l1 > 0 ? stepToward(ancestors1, mrca, l1 - 1) : id1;
  const head2 = l2 > 0 ? stepToward(ancestors2, mrca, l2 - 1) : id2;
  const parent2OnLine = l2 > 0 ? stepToward(ancestors2, mrca, 1) : undefined;
  const parent1OnLine = l1 > 0 ? stepToward(ancestors1, mrca, 1) : undefined;
  const p2PaternalSide = parent2OnLine ? isFatherSide(p2, parent2OnLine) : true;
  const p1PaternalSide = parent1OnLine ? isFatherSide(p1, parent1OnLine) : true;

  // person1 is a direct ancestor of person2
  if (mrca === id1) {
    const side = p2PaternalSide ? 'nội' : 'ngoại';
    if (l2 === 2) return { kind: 'ancestor', text: `${byGender(p1, 'Ông', 'Bà', 'Ông/Bà')} ${side}` };
    const generation = l2 === 3 ? 'Cụ' : l2 === 4 ? 'Kỵ' : `Tổ tiên ${l2} đời`;
    return { kind: 'ancestor', text: `${generation} (bên ${side})` };
  }

  // person1 is a direct descendant of person2
  if (mrca === id2) {
    const side = p1PaternalSide ? 'nội' : 'ngoại';
    if (l1 === 2) return { kind: 'descendant', text: `Cháu ${side}` };
    const generation = l1 === 3 ? 'Chắt' : l1 === 4 ? 'Chút' : `Hậu duệ đời thứ ${l1}`;
    return { kind: 'descendant', text: `${generation} (bên ${side})` };
  }

  // Siblings
  if (l1 === 1 && l2 === 1) {
    const sameFather = !!p1.fatherId && p1.fatherId === p2.fatherId;
    const sameMother = !!p1.motherId && p1.motherId === p2.motherId;
    const term = siblingTerm(p1, p2);
    if (sameFather && sameMother) return { kind: 'sibling', text: `${term} ruột` };
    if (sameFather) return { kind: 'sibling', text: `${term} (cùng cha khác mẹ)` };
    if (sameMother) return { kind: 'sibling', text: `${term} (cùng mẹ khác cha)` };
    return { kind: 'sibling', text: `${term} (nuôi)` };
  }

  // person1 is a sibling of person2's parent: Bác is older than that parent; on the father's
  // side a younger one is Chú/Cô, on the mother's side Cậu/Dì.
  if (l1 === 1 && l2 === 2) {
    const parent = people[head2];
    const older = isOlder(p1, parent);
    let uncleTerm: UncleTerm;
    if (!p2PaternalSide) uncleTerm = isFemale(p1) ? 'di' : 'cau';
    else if (older) uncleTerm = 'bac';
    else uncleTerm = isFemale(p1) ? 'co' : 'chu';
    const labels: Record<UncleTerm, string> = { chu: 'Chú', bac: 'Bác', co: 'Cô', cau: 'Cậu', di: 'Dì' };
    const text = p2PaternalSide && older === null ? (isFemale(p1) ? 'Cô/Bác' : 'Chú/Bác') : labels[uncleTerm];
    return { kind: 'uncle', text, uncleTerm };
  }
  if (l1 === 2 && l2 === 1) return { kind: 'nephew', text: 'Cháu' };

  // Grand-uncle / grand-aunt and their grand-nephews
  if (l1 === 1 && l2 === 3) {
    const older = isOlder(p1, people[head2]);
    const paternalMale = older === null ? 'Ông chú/bác' : older ? 'Ông bác' : 'Ông chú';
    const text = p2PaternalSide ? byGender(p1, paternalMale, 'Bà cô', 'Ông/Bà') : byGender(p1, 'Ông cậu', 'Bà dì', 'Ông/Bà');
    return { kind: 'uncle', text };
  }
  if (l1 === 3 && l2 === 1) return { kind: 'nephew', text: 'Cháu' };

  // Cousins of the same generation: seniority (vai vế) follows the two branch heads, not personal age.
  if (l1 === l2) {
    const senior = isOlder(people[head1], people[head2]);
    const term = senior === null ? 'Anh/Chị/Em' : senior ? byGender(p1, 'Anh', 'Chị', 'Anh/Chị') : 'Em';
    const shared = ['', 'cha mẹ', 'ông bà', 'cụ', 'kỵ'][l1] ?? `tổ ${l1} đời`;
    return { kind: 'cousin', text: l1 === 2 ? `${term} họ` : `${term} họ (chung ${shared})` };
  }

  // Cousins one or more generations apart
  if (l1 > l2) return { kind: 'youngerCousin', text: 'Cháu họ' };
  if (l2 - l1 === 1) {
    const senior = isOlder(people[head1], people[head2]);
    if (senior) return { kind: 'elderCousin', text: 'Bác họ' };
    const text = p2PaternalSide ? byGender(p1, 'Chú họ', 'Cô họ', 'Chú/Cô họ') : byGender(p1, 'Cậu họ', 'Dì họ', 'Cậu/Dì họ');
    return { kind: 'elderCousin', text: senior === null && p2PaternalSide && isMale(p1) ? 'Chú/Bác họ' : text };
  }
  return { kind: 'elderCousin', text: byGender(p1, 'Ông họ', 'Bà họ', 'Ông/Bà họ') };
};

/** person1 is married to someone who is a blood relative of person2. */
const throughOwnSpouse = (p1: Person, spouse: Person, rel: BloodRelationship, p2: Person): string => {
  const male = isMale(p1);
  switch (rel.kind) {
    case 'parent':
      return male ? 'Cha dượng' : 'Mẹ kế';
    case 'child':
      return male ? 'Con rể' : 'Con dâu';
    case 'descendant':
      return male ? 'Cháu rể' : 'Cháu dâu';
    case 'nephew':
      return male ? 'Cháu rể' : 'Cháu dâu';
    case 'sibling': {
      const older = isOlder(spouse, p2);
      if (older === null) return male ? 'Anh/Em rể' : 'Chị/Em dâu';
      return older ? (male ? 'Anh rể' : 'Chị dâu') : (male ? 'Em rể' : 'Em dâu');
    }
    case 'uncle':
      switch (rel.uncleTerm) {
        case 'chu': return 'Thím';
        case 'bac': return male ? 'Bác trai' : 'Bác gái';
        case 'cau': return 'Mợ';
        case 'co':
        case 'di': return 'Dượng';
        default: return `${male ? 'Chồng' : 'Vợ'} của ${rel.text.toLowerCase()}`;
      }
    default:
      return `${male ? 'Chồng' : 'Vợ'} của ${rel.text.toLowerCase()}`;
  }
};

/** person1 is a blood relative of person2's spouse. */
const throughOtherSpouse = (people: People, p1: Person, p2: Person, spouse: Person, rel: BloodRelationship): string => {
  const side = isFemale(spouse) ? 'vợ' : 'chồng';
  switch (rel.kind) {
    case 'parent':
      return `${byGender(p1, 'Bố', 'Mẹ', 'Bố/Mẹ')} ${side}`;
    case 'child':
      return `Con riêng của ${side}`;
    case 'nephew': {
      // A nephew calls his uncle's wife Thím/Mợ/Bác gái, his aunt's husband Dượng, and the
      // spouse of a grand-uncle or grand-aunt Ông/Bà.
      const reverse = findBloodRelationship(people, spouse.id, p1.id);
      if (reverse?.kind !== 'uncle') return `Cháu bên ${side}`;
      const address = reverse.uncleTerm ? throughOwnSpouse(p2, spouse, reverse, p1) : byGender(p2, 'Ông', 'Bà', 'Ông/Bà');
      return `Cháu (gọi bằng ${address.toLowerCase()})`;
    }
    case 'sibling': {
      const older = isOlder(p1, spouse);
      const term = older === null ? 'Anh/Chị/Em' : older ? byGender(p1, 'Anh', 'Chị', 'Anh/Chị') : 'Em';
      return `${term} ${side}`;
    }
    default:
      return `${rel.text.replace(/ \(bên (nội|ngoại)\)$/, '')} bên ${side}`;
  }
};

const spousesOf = (people: People, p: Person): Person[] =>
  (p.spouseIds ?? []).map((id) => people[id]).filter((s): s is Person => !!s);

const childrenOf = (people: People, id: string): Person[] =>
  (Object.values(people) as Person[]).filter((c) => parentIdsOf(c).includes(id));

/** Full relationship of person1 to person2, including the common in-law terms. */
export const findRelationship = (people: People, id1: string, id2: string): string => {
  if (id1 === id2) return 'Chính họ';
  const p1 = people[id1];
  const p2 = people[id2];
  if (!p1 || !p2) return 'Không rõ';

  if (p1.spouseIds?.includes(id2)) return byGender(p1, 'Chồng', 'Vợ', 'Vợ/Chồng');

  const blood = findBloodRelationship(people, id1, id2);
  if (blood) return blood.text;

  for (const spouse of spousesOf(people, p1)) {
    const rel = findBloodRelationship(people, spouse.id, id2);
    if (rel) return throughOwnSpouse(p1, spouse, rel, p2);
  }

  for (const spouse of spousesOf(people, p2)) {
    const rel = findBloodRelationship(people, id1, spouse.id);
    if (rel) return throughOtherSpouse(people, p1, p2, spouse, rel);
  }

  // Both married into the family: spouses of siblings, or parents of a married couple.
  for (const s1 of spousesOf(people, p1)) {
    for (const s2 of spousesOf(people, p2)) {
      if (findBloodRelationship(people, s1.id, s2.id)?.kind === 'sibling') {
        if (isMale(p1) && isMale(p2)) return 'Anh/Em cột chèo';
        if (isFemale(p1) && isFemale(p2)) return 'Chị/Em dâu (chị em bạn dâu)';
        return 'Vợ/Chồng của anh chị em vợ/chồng';
      }
    }
  }
  const childSpouses2 = new Set(childrenOf(people, id2).flatMap((c) => c.spouseIds ?? []));
  if (childrenOf(people, id1).some((c) => childSpouses2.has(c.id))) return 'Thông gia';

  return 'Không có quan hệ huyết thống hoặc hôn nhân gần';
};
