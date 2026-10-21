import { describe, expect, it } from 'vitest';
import { Gender, PlaceKind } from '../types';
import { diffTrees } from '../utils/changes';
import { describeChanges, nameLookup } from '../utils/changeDetails';
import { addPerson, removePerson, updatePerson } from '../utils/treeOps';
import { familyData } from './fixtures';

describe('describeChanges', () => {
  it('lists added, edited and removed people with the fields that changed', () => {
    const before = familyData();
    let after = updatePerson(before, 'co', { birthDate: '1936', birthDateApprox: true, bio: 'Giáo viên' });
    after = addPerson(after, 'chau', { name: 'Cháu', gender: Gender.Female, fatherId: 'con', birthDate: '1990-02-03' });
    after = removePerson(after, 'anhHo');
    const changes = diffTrees(before, after);
    const previous = { people: Object.fromEntries(Object.keys(changes.people).map((id) => [id, before.people[id] ?? null])), places: {} };
    const described = describeChanges(changes, previous, nameLookup(after.people, before.people));

    expect(described.find((c) => c.key === 'person:co')).toEqual({
      key: 'person:co', kind: 'person', action: 'edit', name: 'Cô',
      fields: [{ label: 'Ngày sinh', from: '01/01/1935', to: 'khoảng 1936' }, { label: 'Tiểu sử', from: '—', to: 'Giáo viên' }],
    });
    expect(described.find((c) => c.key === 'person:chau')).toMatchObject({
      action: 'add', fields: [{ label: 'Họ tên', to: 'Cháu' }, { label: 'Ngày sinh', to: '03/02/1990' }, { label: 'Cha', to: 'Con' }],
    });
    expect(described.find((c) => c.key === 'person:anhHo')).toMatchObject({ action: 'remove', name: 'Anh Họ' });
  });

  it('names spouses and places', () => {
    const before = { ...familyData(), places: { nt: { id: 'nt', name: 'Nghĩa trang', kind: PlaceKind.Cemetery } } };
    const after = { ...updatePerson(before, 'duong', { spouseIds: [] }), places: { nt: { ...before.places.nt, caretakerId: 'cha' } } };
    const changes = diffTrees(before, after);
    const described = describeChanges(changes, { people: { duong: before.people.duong, co: before.people.co }, places: { nt: before.places.nt } }, nameLookup(before.people));
    expect(described.find((c) => c.key === 'person:duong')!.fields).toEqual([{ label: 'Vợ/chồng', from: 'Cô', to: '—' }]);
    expect(described.find((c) => c.key === 'place:nt')!.fields).toEqual([{ label: 'Người trông nom', from: '—', to: 'Cha' }]);
  });
});
