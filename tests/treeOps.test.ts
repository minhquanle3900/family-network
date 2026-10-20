import { describe, expect, it } from 'vitest';
import { Gender, PlaceKind } from '../types';
import { addPerson, addPlace, EMPTY_DATA, linkParent, removePerson, removePlace, setGraveLocation, topAncestor, updatePerson, updatePlace } from '../utils/treeOps';
import { newId } from '../utils/id';
import { familyData } from './fixtures';

describe('addPerson', () => {
  it('makes the first person the root', () => {
    const data = addPerson(EMPTY_DATA, 'a', { name: 'A', gender: Gender.Male });
    expect(data.rootId).toBe('a');
    expect(EMPTY_DATA.people).toEqual({});
  });

  it('links the new spouse on both sides with the wedding date', () => {
    const data = addPerson(familyData(), 'vo2', { name: 'Vợ hai', gender: Gender.Female, spouseIds: ['cha'], weddingDates: { cha: '1970' } });
    expect(data.people.cha.spouseIds).toEqual(['me', 'vo2']);
    expect(data.people.cha.weddingDates).toEqual({ me: '1955-05-05', vo2: '1970' });
  });

  it('moves the root up when the root gets a father', () => {
    let data = addPerson(familyData(), 'cuTo', { name: 'Cụ Tổ', gender: Gender.Male });
    expect(data.rootId).toBe('ong');
    data = updatePerson(data, 'ong', { fatherId: 'cuTo' });
    expect(data.rootId).toBe('cuTo');
  });
});

describe('linkParent', () => {
  it('fills the father or mother slot by the parent’s gender, never replacing one', () => {
    let data = addPerson(familyData(), 'ongCo', { name: 'Ông Cố', gender: Gender.Male });
    data = addPerson(data, 'baCo', { name: 'Bà Cố', gender: Gender.Female });
    data = linkParent(data, 'ong', 'ongCo');
    expect(data.people.ong.fatherId).toBe('ongCo');
    expect(data.rootId).toBe('ongCo');
    data = linkParent(data, 'ong', 'baCo');
    expect(data.people.ong.motherId).toBe('baCo');
    // Cha already has a father (ong): nothing changes.
    const before = data;
    expect(linkParent(before, 'cha', 'ongCo')).toBe(before);
  });
});

describe('topAncestor', () => {
  it('follows fathers first and survives cycles in bad data', () => {
    const { people } = familyData();
    expect(topAncestor(people, 'con')).toBe('ong');
    const cyclic = { ...people, ong: { ...people.ong, fatherId: 'con' } };
    expect(['ong', 'cha', 'con']).toContain(topAncestor(cyclic, 'con'));
  });
});

describe('updatePerson', () => {
  it('unlinks a removed spouse and their wedding date on both sides', () => {
    const data = updatePerson(familyData(), 'cha', { spouseIds: [], weddingDates: {} });
    expect(data.people.me.spouseIds).toEqual([]);
    expect(data.people.me.weddingDates).toEqual({});
  });

  it('copies only what changed', () => {
    const before = familyData();
    const after = updatePerson(before, 'con', { bio: 'x' });
    expect(after.people.con.bio).toBe('x');
    expect(after.people.cha).toBe(before.people.cha);
    expect(before.people.con.bio).toBeUndefined();
  });

  it('ignores unknown people', () => {
    const data = familyData();
    expect(updatePerson(data, 'nobody', { bio: 'x' })).toBe(data);
  });
});

describe('removePerson', () => {
  it('removes every reference to the person', () => {
    const start = familyData();
    start.places = { p1: { id: 'p1', name: 'Nhà thờ', kind: PlaceKind.Worship, caretakerId: 'cha' } };
    start.people.ong = { ...start.people.ong, worship: { placeId: 'p1', caretakerId: 'cha' } };
    const data = removePerson(start, 'cha');
    expect(data.people.cha).toBeUndefined();
    expect(data.people.con.fatherId).toBeUndefined();
    expect(data.people.me.spouseIds).toEqual([]);
    expect(data.people.me.weddingDates).toEqual({});
    expect(data.people.ong.worship?.caretakerId).toBeUndefined();
    expect(data.places.p1.caretakerId).toBeUndefined();
    // The previous data is untouched, so it can be restored by "Hoàn tác".
    expect(start.people.con.fatherId).toBe('cha');
  });

  it('picks the most likely founder when the root is deleted', () => {
    const data = removePerson(familyData(), 'ong');
    expect(['ba', 'ongNgoai', 'baNgoai']).toContain(data.rootId);
    expect(data.rootId).toBe('ba'); // still has all the paternal descendants
  });

  it('returns the same data for an unknown id', () => {
    const data = familyData();
    expect(removePerson(data, 'nobody')).toBe(data);
  });
});

describe('places', () => {
  it('adds, updates and removes places, unlinking graves and altars', () => {
    let data = addPlace(familyData(), 'nt', { name: 'Nghĩa trang', kind: PlaceKind.Cemetery });
    data = updatePlace(data, 'nt', { address: 'Thôn Đông' });
    expect(data.places.nt).toMatchObject({ id: 'nt', name: 'Nghĩa trang', address: 'Thôn Đông' });
    data = updatePerson(data, 'ong', { burial: { placeId: 'nt', plot: 'Khu A' } });
    data = setGraveLocation(data, 'ong', { lat: 21, lng: 105 });
    expect(data.people.ong.burial).toEqual({ placeId: 'nt', plot: 'Khu A', location: { lat: 21, lng: 105 } });
    data = removePlace(data, 'nt');
    expect(data.places.nt).toBeUndefined();
    expect(data.people.ong.burial).toEqual({ placeId: undefined, plot: 'Khu A', location: { lat: 21, lng: 105 } });
  });
});

describe('newId', () => {
  it('is unique even within the same millisecond and short enough for GEDCOM', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newId()));
    expect(ids.size).toBe(1000);
    expect(`@I${newId()}@`.length).toBeLessThanOrEqual(22);
    expect(newId('p-')).toMatch(/^p-[0-9a-z]+$/);
  });
});
