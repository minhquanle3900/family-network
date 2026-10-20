import { describe, expect, it } from 'vitest';
import { Gender, PlaceKind } from '../types';
import { MAX_ROUTE_STOPS, multiStopDirectionsUrl, orderByNearest, parseCoordinates, resolveGraveLocation } from '../utils/geo';
import { buildFamilyGraph, NODE_WIDTH } from '../utils/layout';
import { getWeddingDate, listMarriages } from '../utils/marriage';
import { familyPeople, person } from './fixtures';

describe('parseCoordinates', () => {
  it.each([
    ['21.0285, 105.8542', { lat: 21.0285, lng: 105.8542 }],
    ['21.0285 105.8542', { lat: 21.0285, lng: 105.8542 }],
    ['https://www.google.com/maps/@21.0285,105.8542,17z', { lat: 21.0285, lng: 105.8542 }],
    ['https://maps.google.com/?q=21.0285,105.8542', { lat: 21.0285, lng: 105.8542 }],
    ['https://www.google.com/maps/place/X/data=!3d21.0285!4d105.8542', { lat: 21.0285, lng: 105.8542 }],
  ])('reads %s', (text, point) => {
    expect(parseCoordinates(text)).toEqual(point);
  });

  it('reads degrees, minutes and seconds', () => {
    const p = parseCoordinates('21°01\'42.6"N 105°51\'15.1"E')!;
    expect(p.lat).toBeCloseTo(21.0285, 4);
    expect(p.lng).toBeCloseTo(105.8542, 4);
  });

  it('rejects text without coordinates and impossible ones', () => {
    expect(parseCoordinates('https://maps.app.goo.gl/abc')).toBeNull();
    expect(parseCoordinates('95, 200')).toBeNull();
    expect(parseCoordinates('')).toBeNull();
  });
});

describe('graves and routes', () => {
  it('falls back to the cemetery position, marked approximate', () => {
    const places = { nt: { id: 'nt', name: 'NT', kind: PlaceKind.Cemetery, location: { lat: 1, lng: 2 } } };
    expect(resolveGraveLocation(person('a', Gender.Male, { burial: { placeId: 'nt' } }), places)).toMatchObject({ location: { lat: 1, lng: 2 }, approximate: true });
    expect(resolveGraveLocation(person('a', Gender.Male, { burial: { placeId: 'nt', location: { lat: 3, lng: 4 } } }), places)).toMatchObject({ location: { lat: 3, lng: 4 }, approximate: false });
    expect(resolveGraveLocation(person('a', Gender.Male), places)).toBeNull();
  });

  it('orders stops greedily by distance and caps the route', () => {
    const stops = [{ lat: 0, lng: 3 }, { lat: 0, lng: 1 }, { lat: 0, lng: 2 }];
    expect(orderByNearest(stops, (s) => s, { lat: 0, lng: 0 }).map((s) => s.lng)).toEqual([1, 2, 3]);
    const many = Array.from({ length: 15 }, (_, i) => ({ lat: 20 + i / 100, lng: 105 }));
    const url = new URL(multiStopDirectionsUrl(many));
    expect(url.searchParams.get('destination')).toBe(`${many[MAX_ROUTE_STOPS - 1].lat},105`);
    expect(url.searchParams.get('waypoints')!.split('|')).toHaveLength(MAX_ROUTE_STOPS - 1);
  });
});

describe('marriages', () => {
  it('lists each couple once with its wedding date', () => {
    const marriages = listMarriages(familyPeople());
    expect(marriages).toHaveLength(6);
    expect(marriages.find((m) => m.a.id === 'cha' && m.b.id === 'me')?.weddingDate).toBe('1955-05-05');
  });

  it('only trusts the legacy single date when there is one marriage', () => {
    const a = person('a', Gender.Male, { spouseIds: ['b'], weddingDate: '1950' });
    const b = person('b', Gender.Female, { spouseIds: ['a'] });
    expect(getWeddingDate(b, a)).toBe('1950');
    expect(getWeddingDate({ ...a, spouseIds: ['b', 'c'] }, b)).toBeUndefined();
  });
});

describe('buildFamilyGraph', () => {
  const people = familyPeople();

  it('puts spouses on their partner’s row, husband on the left', () => {
    const { positions, depth } = buildFamilyGraph(people, 'ong', true);
    expect(positions.cha.y).toBe(positions.me.y);
    expect(positions.cha.x).toBeLessThan(positions.me.x);
    expect(positions.me.x - positions.cha.x).toBeGreaterThanOrEqual(NODE_WIDTH);
    expect(depth.con).toBe(2);
    expect(positions.con.y).toBeGreaterThan(positions.cha.y);
  });

  it('draws parent, adoption and marriage edges', () => {
    const p = { ...people, nuoi: person('nuoi', Gender.Male, { adoptiveFatherId: 'cha' }) };
    const { edges } = buildFamilyGraph(p, 'ong', true);
    expect(edges.find((e) => e.target === 'con')?.kind).toBe('birth');
    expect(edges.find((e) => e.target === 'nuoi')?.kind).toBe('adopted');
    expect(edges.some((e) => e.kind === 'spouse' && [e.source, e.target].sort().join() === 'cha,me')).toBe(true);
  });

  it('hides spouses on request and descendants of collapsed branches', () => {
    expect(buildFamilyGraph(people, 'ong', false).positions.me).toBeUndefined();
    const graph = buildFamilyGraph(people, 'ong', true, new Set(['cha']));
    expect(graph.positions.con).toBeUndefined();
    expect(graph.childCounts.cha).toBe(2);
  });

  it('returns an empty graph for an unknown root', () => {
    expect(buildFamilyGraph(people, 'nobody', true).edges).toEqual([]);
  });
});
