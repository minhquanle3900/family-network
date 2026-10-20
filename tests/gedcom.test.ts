import { describe, expect, it } from 'vitest';
import { Gender, GraveType, HomeKind, People, PlaceKind, Places } from '../types';
import { exportToGedcom, importFromGedcom } from '../utils/gedcom';
import { createSampleData } from '../utils/sampleData';
import { familyPeople, person } from './fixtures';

const roundTrip = (people: People, places: Places = {}) => importFromGedcom(exportToGedcom(people, places));

describe('GEDCOM export and import', () => {
  it('keeps names, genders, dates, parents and marriages', () => {
    const people = familyPeople();
    const back = roundTrip(people).people;
    for (const p of Object.values(people)) {
      const b = back[p.id];
      expect(b, p.id).toBeDefined();
      expect([b.name, b.gender, b.birthDate, b.deathDate, b.fatherId, b.motherId]).toEqual([p.name, p.gender, p.birthDate, p.deathDate, p.fatherId, p.motherId]);
      expect([...(b.spouseIds ?? [])].sort()).toEqual([...(p.spouseIds ?? [])].sort());
    }
    expect(back.cha.weddingDates).toEqual({ me: '1955-05-05' });
    expect(back.me.weddingDates).toEqual({ cha: '1955-05-05' });
  });

  it('keeps partial and approximate dates, unknown deaths and the lunar giỗ', () => {
    const people: People = {
      a: person('a', Gender.Male, { birthDate: '1850', birthDateApprox: true, deathDate: '1920-03', deathLunar: { day: 12, month: 3 } }),
      b: person('b', Gender.Female, { birthDate: '1855-02-01', deceased: true }),
    };
    const ged = exportToGedcom(people);
    expect(ged).toContain('2 DATE ABT 1850');
    expect(ged).toContain('2 DATE MAR 1920');
    expect(ged).toContain('1 DEAT Y');
    expect(ged).toContain('2 _LUNAR 12/3');
    const back = importFromGedcom(ged).people;
    expect(back.a).toMatchObject({ birthDate: '1850', birthDateApprox: true, deathDate: '1920-03', deathLunar: { day: 12, month: 3 } });
    expect(back.b).toMatchObject({ birthDate: '1855-02-01', deceased: true });
    expect(back.b.deathDate).toBeUndefined();
  });

  it('keeps adoption, branch, photo and notes', () => {
    const people: People = {
      f: person('f', Gender.Male, { spouseIds: ['m'], branch: 'Chi 1' }),
      m: person('m', Gender.Female, { spouseIds: ['f'] }),
      k: person('k', Gender.Male, { adoptiveFatherId: 'f', adoptiveMotherId: 'm', photoUrl: 'https://example.com/a.jpg', bio: 'Dòng 1\nDòng 2' }),
    };
    const back = roundTrip(people).people;
    expect(back.k).toMatchObject({ adoptiveFatherId: 'f', adoptiveMotherId: 'm', photoUrl: 'https://example.com/a.jpg', bio: 'Dòng 1\nDòng 2' });
    expect(back.k.fatherId).toBeUndefined();
    expect(back.f.branch).toBe('Chi 1');
  });

  it('keeps graves with their cemetery, plot and coordinates', () => {
    const places: Places = { nt: { id: 'nt', name: 'Nghĩa trang X', kind: PlaceKind.Cemetery, location: { lat: 21, lng: 105.8 } } };
    const people: People = {
      a: person('a', Gender.Male, { deathDate: '1950', burial: { placeId: 'nt', location: { lat: 21.01, lng: 105.81 }, plot: 'Khu B', graveType: GraveType.Built, reburialDate: '1953', notes: 'Ghi chú' } }),
      b: person('b', Gender.Female, { deathDate: '1960', burial: { placeId: 'nt' } }),
    };
    const result = roundTrip(people, places);
    const a = result.people.a.burial!;
    expect(a).toMatchObject({ location: { lat: 21.01, lng: 105.81 }, plot: 'Khu B', graveType: GraveType.Built, reburialDate: '1953', notes: 'Ghi chú' });
    expect(result.places[a.placeId!]).toMatchObject({ name: 'Nghĩa trang X', kind: PlaceKind.Cemetery });
    // A grave known only by its cemetery must not come back with the cemetery's position as its own.
    expect(result.people.b.burial?.location).toBeUndefined();
    expect(result.people.b.burial?.placeId).toBe(a.placeId);
  });

  it('round-trips the whole sample family, places, homes and worship included', () => {
    const sample = createSampleData();
    const back = roundTrip(sample.people, sample.places);
    const sortSpouses = (people: People) => Object.fromEntries(Object.entries(people).map(([id, p]) => [id, { ...p, spouseIds: p.spouseIds && [...p.spouseIds].sort() }]));
    expect(sortSpouses(back.people)).toEqual(sortSpouses(sample.people));
    expect(back.places).toEqual(sample.places);
    expect(back.rootId).toBe('1');
    expect(back.warnings).toEqual([]);
  });

  it('keeps titles, contacts, homes and uploaded photos', () => {
    const photo = `data:image/jpeg;base64,${'A'.repeat(1000)}`;
    const people: People = {
      a: person('a', Gender.Male, {
        title: 'Trưởng tộc',
        photoUrl: photo,
        contact: { phones: [{ number: '0912 345 678', label: 'Di động' }], email: 'a@example.com', socials: [{ network: 'zalo', value: '0912345678' }] },
        homes: [{ id: 'h1', kind: HomeKind.Hometown, address: 'Thôn Đông\nXã Mẫu', location: { lat: 20.5, lng: 105.9 }, phone: '0241', note: 'Gần đình', primary: true }],
      }),
    };
    const ged = exportToGedcom(people);
    expect(ged.split('\n').every((line) => line.length <= 255)).toBe(true);
    expect(ged).toContain('1 TITL Trưởng tộc');
    expect(ged).toContain('1 RESI');
    expect(importFromGedcom(ged).people.a).toEqual(people.a);
  });
});

describe('importing files from other programs', () => {
  const external = [
    '0 HEAD',
    '1 GEDC',
    '2 VERS 5.5.1',
    '0 @P1@ INDI',
    '1 NAME Nguyễn Văn /An/',
    '1 SEX M',
    '1 BIRT',
    '2 DATE EST 1890',
    '1 DEAT',
    '2 DATE BET 1940 AND 1945',
    '1 FAMS @F1@',
    '0 @P2@ INDI',
    '1 NAME Trần Thị /Bình/',
    '1 SEX F',
    '1 DEAT Y',
    '0 @P3@ INDI',
    '1 NAME Nguyễn Văn /Cường/',
    '1 SEX M',
    '1 BIRT',
    '2 DATE 5 MAY 1920',
    '0 @F1@ FAM',
    '1 HUSB @P1@',
    '1 WIFE @P2@',
    '1 CHIL @P3@',
    '1 MARR',
    '2 DATE FROM 1915 TO 1916',
    '0 TRLR',
  ].join('\r\n');

  it('reads names, estimates, unknown deaths and families', () => {
    const { people, rootId, warnings } = importFromGedcom(external);
    expect(people.P1).toMatchObject({ name: 'Nguyễn Văn An', birthDate: '1890', birthDateApprox: true, deceased: true });
    // Ranges are kept as a note rather than guessed.
    expect(people.P1.bio).toContain('BET 1940 AND 1945');
    expect(people.P2).toMatchObject({ gender: Gender.Female, deceased: true });
    expect(people.P3).toMatchObject({ birthDate: '1920-05-05', fatherId: 'P1', motherId: 'P2' });
    expect(people.P1.spouseIds).toEqual(['P2']);
    expect(rootId).toBe('P1');
    expect(warnings).toHaveLength(1);
  });

  it('rejects files that are not GEDCOM', () => {
    expect(() => importFromGedcom('hello')).toThrow(/GEDCOM/);
  });
});
