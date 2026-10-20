import { describe, expect, it } from 'vitest';
import { Gender } from '../types';
import { callTerm, computeKinship, familyDistances } from '../utils/kinship';
import { createSampleData } from '../utils/sampleData';
import { familyPeople, person } from './fixtures';

const people = familyPeople();

describe('callTerm', () => {
  it.each([
    ['Con trai (ruột)', 'Con trai'],
    ['Cha (nuôi)', 'Cha nuôi'],
    ['Em gái ruột', 'Em gái'],
    ['Anh (cùng cha khác mẹ)', 'Anh'],
    ['Cụ (bên nội)', 'Cụ nội'],
    ['Kỵ (bên ngoại)', 'Kỵ ngoại'],
    ['Tổ tiên 5 đời (bên nội)', 'Tổ tiên 5 đời'],
    ['Anh họ (chung cụ)', 'Anh họ'],
    ['Cháu (gọi bằng mợ)', 'Cháu'],
    ['Bác', 'Bác'],
    ['Anh họ (chung cụ) bên vợ', 'Anh họ bên vợ'],
  ])('%s → %s', (relation, short) => {
    expect(callTerm(relation)).toBe(short);
  });

  it('is null when there is no named relation', () => {
    expect(callTerm('Không có quan hệ huyết thống hoặc hôn nhân gần')).toBeNull();
    expect(callTerm('Không rõ')).toBeNull();
  });
});

describe('computeKinship from the point of view of "con"', () => {
  const kin = computeKinship(people, 'con');

  it.each([
    ['cha', 'family', 'Cha', 'Con trai (ruột)', 1],
    ['conGai', 'family', 'Em gái', 'Anh ruột', 2],
    ['ong', 'paternal', 'Ông nội', 'Cháu nội', 2],
    ['bac', 'paternal', 'Bác', 'Cháu', 3],
    ['bacGai', 'paternal', 'Bác gái', 'Cháu (gọi bằng bác gái)', 4],
    ['co', 'paternal', 'Cô', 'Cháu', 3],
    ['duong', 'paternal', 'Dượng', 'Cháu (gọi bằng dượng)', 4],
    ['anhHo', 'paternal', 'Anh họ', 'Em họ', 4],
    ['ongNgoai', 'maternal', 'Ông ngoại', 'Cháu ngoại', 2],
    ['cau', 'maternal', 'Cậu', 'Cháu', 3],
    ['mo', 'maternal', 'Mợ', 'Cháu (gọi bằng mợ)', 4],
  ])('%s: %s, I call them %s, they call me %s, %i links away', (id, group, call, reverse, distance) => {
    expect(kin.get(id)).toMatchObject({ group, call, reverse, distance });
  });

  it('leaves me out', () => {
    expect(kin.has('con')).toBe(false);
    expect(kin.size).toBe(Object.keys(people).length - 1);
  });
});

describe('computeKinship: descendants and the spouse’s side', () => {
  it('puts grandchildren under "Con cháu"', () => {
    expect(computeKinship(people, 'ong').get('con')).toMatchObject({ group: 'descendants', call: 'Cháu nội' });
    expect(computeKinship(people, 'ong').get('cha')).toMatchObject({ group: 'family', call: 'Con trai' });
  });

  it('puts the wife’s family on the spouse’s side, married-in in-laws included', () => {
    const kin = computeKinship(people, 'cha');
    expect(kin.get('ongNgoai')).toMatchObject({ group: 'spouseSide', call: 'Bố vợ' });
    expect(kin.get('cau')).toMatchObject({ group: 'spouseSide', call: 'Em vợ' });
    expect(kin.get('mo')?.group).toBe('spouseSide');
    expect(kin.get('me')).toMatchObject({ group: 'family', call: 'Vợ' });
  });

  it('works for someone who married in, with no parents in the tree', () => {
    const kin = computeKinship(people, 'me');
    expect(kin.get('con')).toMatchObject({ group: 'family', call: 'Con trai' });
    expect(kin.get('ong')).toMatchObject({ group: 'spouseSide', call: 'Bố chồng' });
    expect(kin.get('cau')).toMatchObject({ group: 'family', call: 'Em trai' });
  });

  it('counts links and skips people not connected at all', () => {
    const p = { ...people, stranger: person('stranger', Gender.Male) };
    const distances = familyDistances(p, 'con');
    expect(distances.get('anhHo')).toBe(4);
    expect(distances.has('stranger')).toBe(false);
    expect(computeKinship(p, 'con').has('stranger')).toBe(false);
  });

  it('places every relative of the sample family in a group', () => {
    const sample = createSampleData();
    const kin = computeKinship(sample.people, '10000');
    expect(kin.size).toBe(Object.keys(sample.people).length - 1);
    expect(kin.get('1')).toMatchObject({ group: 'paternal', call: 'Kỵ nội', reverse: 'Chút (bên nội)' });
    // Great-grandfather's brother is called like that generation, his wife likewise.
    expect(kin.get('20')).toMatchObject({ call: 'Cụ ông', reverse: 'Chắt' });
    expect(kin.get('21')).toMatchObject({ call: 'Cụ bà', reverse: 'Chắt' });
    expect(kin.get('2001')).toMatchObject({ call: 'Bà họ', reverse: 'Cháu họ' });
    expect(kin.get('1000')).toMatchObject({ group: 'family', call: 'Cha' });
  });
});
