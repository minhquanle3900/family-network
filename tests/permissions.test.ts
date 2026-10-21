import { describe, expect, it } from 'vitest';
import { FamilyTreeData, Gender, PlaceKind } from '../types';
import { applyChanges, diffTrees, isEmptyChanges, sameValue, summarizeChanges } from '../utils/changes';
import { canEditPerson, checkChanges, describeMembership, Membership, redactForPublic } from '../utils/permissions';
import { addPerson, removePerson, updatePerson } from '../utils/treeOps';
import { familyData, person } from './fixtures';

/** The fixture family with branches: ong's line is "Chi 1", the maternal side "Chi 2". */
const tree = (): FamilyTreeData => {
  const data = familyData();
  ['ong', 'ba', 'bac', 'bacGai', 'cha', 'co', 'duong', 'con', 'conGai', 'anhHo'].forEach((id) => { data.people[id] = { ...data.people[id], branch: 'Chi 1' }; });
  ['me', 'ongNgoai', 'baNgoai', 'cau', 'mo'].forEach((id) => { data.people[id] = { ...data.people[id], branch: 'Chi 2' }; });
  data.places = { nt: { id: 'nt', name: 'Nghĩa trang', kind: PlaceKind.Cemetery, caretakerId: 'cha' } };
  return data;
};

const admin: Membership = { role: 'admin', branches: null };
const editor: Membership = { role: 'editor', branches: null };
const chi2: Membership = { role: 'editor', branches: ['Chi 2'] };
const viewer: Membership = { role: 'viewer', branches: null };

describe('changes', () => {
  it('lists only what changed and applies back to the same tree', () => {
    const before = tree();
    const after = updatePerson(addPerson(before, 'moi', { name: 'Người Mới', gender: Gender.Male, fatherId: 'con' }), 'co', { bio: 'x' });
    const changes = diffTrees(before, after);
    expect(Object.keys(changes.people).sort()).toEqual(['co', 'moi']);
    expect(applyChanges(before, changes)).toEqual(after);
    expect(isEmptyChanges(diffTrees(before, before))).toBe(true);
  });

  it('records removals as null and survives a JSON round trip', () => {
    const before = tree();
    const after = removePerson(before, 'conGai');
    const changes = JSON.parse(JSON.stringify(diffTrees(before, after)));
    expect(changes.people.conGai).toBeNull();
    expect(applyChanges(before, changes).people.conGai).toBeUndefined();
    expect(sameValue({ a: 1, b: undefined }, { a: 1 })).toBe(true);
  });

  it('summarises for history lists', () => {
    const before = tree();
    const after = updatePerson(addPerson(before, 'moi', { name: 'Người Mới', gender: Gender.Male }), 'co', { bio: 'x' });
    expect(summarizeChanges(before, diffTrees(before, after))).toBe('Thêm Người Mới; sửa Cô');
  });
});

describe('checkChanges', () => {
  const before = tree();
  const edit = (change: (d: FamilyTreeData) => FamilyTreeData) => diffTrees(before, change(before));

  it('lets admins and full editors change anything, viewers nothing', () => {
    const changes = edit((d) => updatePerson(d, 'ong', { bio: 'x' }));
    expect(checkChanges(admin, before, changes).allowed).toBe(true);
    expect(checkChanges(editor, before, changes).allowed).toBe(true);
    expect(checkChanges(viewer, before, changes)).toMatchObject({ allowed: false });
    expect(checkChanges(null, before, changes)).toMatchObject({ allowed: false });
  });

  it('keeps a branch editor inside their branch', () => {
    expect(checkChanges(chi2, before, edit((d) => updatePerson(d, 'cau', { bio: 'x' }))).allowed).toBe(true);
    expect(checkChanges(chi2, before, edit((d) => updatePerson(d, 'bac', { bio: 'x' })))).toMatchObject({ allowed: false, ids: ['bac'] });
    // Moving someone out of the branch, or adding a person to another branch, is not theirs to do.
    expect(checkChanges(chi2, before, edit((d) => updatePerson(d, 'cau', { branch: 'Chi 1' }))).allowed).toBe(false);
    expect(checkChanges(chi2, before, edit((d) => addPerson(d, 'x', { name: 'X', gender: Gender.Male, branch: 'Chi 1' }))).allowed).toBe(false);
    expect(checkChanges(chi2, before, edit((d) => addPerson(d, 'x', { name: 'X', gender: Gender.Male, branch: 'Chi 2', fatherId: 'cau' }))).allowed).toBe(true);
  });

  it('allows the link changes that follow from an edit in the branch', () => {
    // Me (Chi 2) leaves; her husband (Chi 1) loses her from his spouses: only a link to Chi 2.
    const changes = edit((d) => removePerson(d, 'me'));
    expect(Object.keys(changes.people).sort()).toEqual(['cha', 'con', 'conGai', 'me']);
    expect(checkChanges(chi2, before, changes).allowed).toBe(true);
    // A real edit of the husband in the same change is still refused.
    const sneaky = { ...changes, people: { ...changes.people, cha: { ...changes.people.cha!, bio: 'đổi' } } };
    expect(checkChanges(chi2, before, sneaky)).toMatchObject({ allowed: false, ids: ['cha'] });
  });

  it('lets branch editors add places but not change shared ones or the founder', () => {
    expect(checkChanges(chi2, before, { people: {}, places: { moi: { id: 'moi', name: 'Mới', kind: PlaceKind.Worship } } }).allowed).toBe(true);
    expect(checkChanges(chi2, before, { people: {}, places: { nt: { ...before.places.nt, name: 'Đổi' } } }).allowed).toBe(false);
    expect(checkChanges(chi2, before, { people: {}, places: {}, rootId: 'cau' }).allowed).toBe(false);
  });

  it('answers per person for the interface', () => {
    expect(canEditPerson(chi2, before.people.cau)).toBe(true);
    expect(canEditPerson(chi2, before.people.con)).toBe(false);
    expect(canEditPerson(viewer, before.people.cau)).toBe(false);
    expect(describeMembership(chi2)).toBe('Biên tập Chi 2');
  });
});

describe('redactForPublic', () => {
  it('hides contacts, homes and exact birth dates of the living only', () => {
    const data = tree();
    data.people.con = { ...data.people.con, contact: { phones: [{ number: '0900' }] }, homes: [{ id: 'h', kind: 'Nhà riêng' as never, address: 'Hà Nội' }] };
    data.people.ong = { ...data.people.ong, contact: { email: 'cu@example.com' } };
    const out = redactForPublic(data, new Date(2026, 9, 20));
    expect(out.people.con.contact).toBeUndefined();
    expect(out.people.con.homes).toBeUndefined();
    expect(out.people.con.birthDate).toBe('1960');
    expect(out.people.ong.contact).toEqual({ email: 'cu@example.com' });
    expect(out.people.ong.birthDate).toBe('1900-01-01');
    expect(data.people.con.contact).toBeDefined();
    expect(redactForPublic({ ...data, people: { ...data.people, x: person('x', Gender.Male) } }).people.x.birthDate).toBeUndefined();
  });
});
