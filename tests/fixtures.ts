import { FamilyTreeData, Gender, People, Person } from '../types';

/** Shorthand for test people: id, name and gender, plus any other fields. */
export const person = (id: string, gender: Gender, fields: Partial<Person> = {}): Person =>
  ({ id, name: fields.name ?? id, gender, ...fields });

const M = Gender.Male;
const F = Gender.Female;

/**
 * A small three-generation family used across tests:
 *
 *   ong ═ ba                         ongNgoai ═ baNgoai
 *     ├── bac (1925) ═ bacGai          ├── me (1932) ═ cha
 *     │      └── anhHo (1955)          └── cau (1934) ═ mo
 *     ├── cha (1930) ═ me
 *     │      └── con (1960), conGai (1963)
 *     └── co (1935) ═ duong
 */
export const familyPeople = (): People => {
  const list: Person[] = [
    person('ong', M, { name: 'Ông Nội', spouseIds: ['ba'], birthDate: '1900-01-01', deathDate: '1970-05-05' }),
    person('ba', F, { name: 'Bà Nội', spouseIds: ['ong'], birthDate: '1905', deathDate: '1980' }),
    person('bac', M, { name: 'Bác', fatherId: 'ong', motherId: 'ba', birthDate: '1925-01-01', spouseIds: ['bacGai'] }),
    person('bacGai', F, { name: 'Bác Gái', spouseIds: ['bac'] }),
    person('cha', M, { name: 'Cha', fatherId: 'ong', motherId: 'ba', birthDate: '1930-01-01', spouseIds: ['me'], weddingDates: { me: '1955-05-05' } }),
    person('me', F, { name: 'Mẹ', fatherId: 'ongNgoai', motherId: 'baNgoai', birthDate: '1932-01-01', spouseIds: ['cha'], weddingDates: { cha: '1955-05-05' } }),
    person('co', F, { name: 'Cô', fatherId: 'ong', motherId: 'ba', birthDate: '1935-01-01', spouseIds: ['duong'] }),
    person('duong', M, { name: 'Dượng', spouseIds: ['co'] }),
    person('con', M, { name: 'Con', fatherId: 'cha', motherId: 'me', birthDate: '1960-01-01' }),
    person('conGai', F, { name: 'Con Gái', fatherId: 'cha', motherId: 'me', birthDate: '1963-01-01' }),
    person('anhHo', M, { name: 'Anh Họ', fatherId: 'bac', motherId: 'bacGai', birthDate: '1955-01-01' }),
    person('ongNgoai', M, { name: 'Ông Ngoại', spouseIds: ['baNgoai'] }),
    person('baNgoai', F, { name: 'Bà Ngoại', spouseIds: ['ongNgoai'] }),
    person('cau', M, { name: 'Cậu', fatherId: 'ongNgoai', motherId: 'baNgoai', birthDate: '1934-01-01', spouseIds: ['mo'] }),
    person('mo', F, { name: 'Mợ', spouseIds: ['cau'] }),
  ];
  return Object.fromEntries(list.map((p) => [p.id, p]));
};

export const familyData = (): FamilyTreeData => ({ people: familyPeople(), places: {}, rootId: 'ong' });

/** In-memory stand-in for localStorage; `quota` makes writes beyond that many keys fail. */
export const memoryStorage = (initial: Record<string, string> = {}, quota = Infinity) => {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (!items.has(key) && items.size >= quota) throw new DOMException('Quota exceeded', 'QuotaExceededError');
      items.set(key, value);
    },
    removeItem: (key: string) => { items.delete(key); },
  };
};
