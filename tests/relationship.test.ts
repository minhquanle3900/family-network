import { describe, expect, it } from 'vitest';
import { Gender, People } from '../types';
import { findRelationship } from '../utils/relationship';
import { findRelationshipPath, getGenerations, pickRootId } from '../utils/relationshipPath';
import { computeFamilyRoles, nameAnnotation, splitNameNote } from '../utils/familyRoles';
import { familyPeople, person } from './fixtures';

const people = familyPeople();
const rel = (a: string, b: string) => findRelationship(people, a, b);

describe('findRelationship (what is A to B)', () => {
  it.each([
    ['con', 'cha', 'Con trai (ruột)'],
    ['cha', 'con', 'Cha (ruột)'],
    ['me', 'con', 'Mẹ (ruột)'],
    ['conGai', 'con', 'Em gái ruột'],
    ['con', 'conGai', 'Anh ruột'],
    ['con', 'ong', 'Cháu nội'],
    ['ong', 'con', 'Ông nội'],
    ['ongNgoai', 'con', 'Ông ngoại'],
    ['con', 'baNgoai', 'Cháu ngoại'],
    ['bac', 'con', 'Bác'],
    ['co', 'con', 'Cô'],
    ['cau', 'con', 'Cậu'],
    ['con', 'cau', 'Cháu'],
    ['anhHo', 'con', 'Anh họ'],
    ['con', 'anhHo', 'Em họ'],
  ])('%s → %s: %s', (a, b, text) => {
    expect(rel(a, b)).toBe(text);
  });

  it.each([
    ['me', 'cha', 'Vợ'],
    ['me', 'ong', 'Con dâu'],
    ['cha', 'ongNgoai', 'Con rể'],
    ['mo', 'con', 'Mợ'],
    ['bacGai', 'con', 'Bác gái'],
    ['duong', 'con', 'Dượng'],
    ['cha', 'cau', 'Anh rể'],
    ['cau', 'cha', 'Em vợ'],
    ['co', 'me', 'Em chồng'],
    ['ong', 'me', 'Bố chồng'],
  ])('in-laws: %s → %s: %s', (a, b, text) => {
    expect(rel(a, b)).toBe(text);
  });

  it('says how a nephew addresses an uncle or aunt by marriage', () => {
    expect(rel('con', 'mo')).toBe('Cháu (gọi bằng mợ)');
    expect(rel('con', 'bacGai')).toBe('Cháu (gọi bằng bác gái)');
    expect(rel('con', 'duong')).toBe('Cháu (gọi bằng dượng)');
  });

  it('finds co-parents-in-law and unrelated people', () => {
    expect(rel('ong', 'ongNgoai')).toBe('Thông gia');
    expect(rel('mo', 'duong')).toBe('Không có quan hệ huyết thống hoặc hôn nhân gần');
    expect(rel('con', 'con')).toBe('Chính họ');
    expect(rel('con', 'missing')).toBe('Không rõ');
  });

  it('marks adoption and half-siblings', () => {
    const p = {
      ...familyPeople(),
      nuoi: person('nuoi', Gender.Male, { adoptiveFatherId: 'cha', adoptiveMotherId: 'me', birthDate: '1970-01-01' }),
      rieng: person('rieng', Gender.Female, { fatherId: 'cha', birthDate: '1975-01-01' }),
    };
    expect(findRelationship(p, 'nuoi', 'cha')).toBe('Con trai (nuôi)');
    expect(findRelationship(p, 'rieng', 'con')).toBe('Em gái (cùng cha khác mẹ)');
  });
});

describe('spouses of cousins and far relatives', () => {
  const p: People = {
    ...familyPeople(),
    chiDau: person('chiDau', Gender.Female, { name: 'Chị Dâu', spouseIds: ['anhHo'] }),
    chauHo: person('chauHo', Gender.Male, { fatherId: 'anhHo', motherId: 'chiDau', birthDate: '1980-01-01' }),
    voCon: person('voCon', Gender.Female, { spouseIds: ['con'] }),
  };
  p.anhHo = { ...p.anhHo, spouseIds: ['chiDau'] };
  p.con = { ...p.con, spouseIds: ['voCon'] };

  it('names the in-law by the relative’s word', () => {
    expect(findRelationship(p, 'chiDau', 'con')).toBe('Chị dâu họ');
    expect(findRelationship(p, 'con', 'chauHo')).toBe('Chú họ');
    expect(findRelationship(p, 'voCon', 'chauHo')).toBe('Thím họ');
  });

  it('lets a wife call her husband’s young relatives cháu, without "bên chồng"', () => {
    expect(findRelationship(p, 'chauHo', 'voCon')).toBe('Cháu họ');
  });
});

describe('findRelationshipPath', () => {
  it('walks the shortest chain through blood links first', () => {
    const path = findRelationshipPath(people, 'con', 'anhHo')!;
    expect(path.map((s) => s.id)).toEqual(['con', 'cha', 'ong', 'bac', 'anhHo']);
    expect(path.map((s) => s.label)).toEqual([undefined, 'cha', 'cha', 'con trai', 'con trai']);
  });

  it('goes through marriages when needed', () => {
    const ids = findRelationshipPath(people, 'mo', 'con')!.map((s) => s.id);
    expect(ids).toHaveLength(5);
    expect([ids[0], ids[1], ids[3], ids[4]]).toEqual(['mo', 'cau', 'me', 'con']);
    expect(['ongNgoai', 'baNgoai']).toContain(ids[2]);
    expect(findRelationshipPath(people, 'con', 'nobody')).toBeNull();
  });
});

describe('generations and the founder', () => {
  it('numbers generations from the root, spouses sharing their partner’s', () => {
    const g = getGenerations(people, 'ong');
    expect([g.get('ong'), g.get('ba'), g.get('cha'), g.get('me'), g.get('con')]).toEqual([1, 1, 2, 2, 3]);
    expect(g.has('ongNgoai')).toBe(false);
  });

  it('picks the parentless person with most descendants', () => {
    expect(['ong', 'ba']).toContain(pickRootId(people));
    expect(pickRootId({})).toBeNull();
  });
});

describe('family roles (vai vế)', () => {
  it('works out birth order, founders and spouses', () => {
    const roles = computeFamilyRoles(people, 'ong');
    expect(roles.ong).toBe('Thủy tổ');
    expect(roles.bac).toBe('Trưởng nam');
    expect(roles.cha).toBe('Út nam');
    expect(roles.co).toBe('Con gái duy nhất');
    expect(roles.me).toBe('Vợ của Cha');
  });

  it('keeps a title written by the user', () => {
    const p = { ...people, cha: { ...people.cha, title: 'Trưởng tộc' } };
    expect(computeFamilyRoles(p, 'ong').cha).toBe('Trưởng tộc');
  });

  it('splits the note out of a name', () => {
    expect(splitNameNote('Anh A (Cháu Đích Tôn)')).toEqual({ main: 'Anh A', note: 'Cháu Đích Tôn' });
    expect(nameAnnotation(person('x', Gender.Male, { name: 'Bác Cả (Chi 1)', branch: 'Chi 1' }), 'Trưởng nam')).toBe('Trưởng nam');
  });
});
