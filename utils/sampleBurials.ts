import { BurialInfo, FamilyTreeData, GraveType, HomeAddress, HomeKind, LatLng, People, Person, PlaceKind, Places, WorshipInfo } from '../types';
import { isValidLatLng } from './geo';
import { getGenerations } from './relationshipPath';
import { isDeceased, isRecordedDeceased } from './dates';

/** Sample burial ground and places of worship. Coordinates are illustrative, not a real cemetery. */
export const SAMPLE_PLACES: Places = {
  'p-nghia-trang': {
    id: 'p-nghia-trang',
    name: 'Nghĩa trang dòng họ (mẫu)',
    kind: PlaceKind.Cemetery,
    address: 'Cánh đồng Mả Tổ, thôn Đông, xã mẫu',
    location: { lat: 20.58352, lng: 105.92204 },
    caretakerId: '1000',
    notes: 'Khu A: đời 1–2. Khu B: Chi 1. Khu C: Chi 2 và Chi 3.',
  },
  'p-nha-tho-ho': {
    id: 'p-nha-tho-ho',
    name: 'Nhà thờ họ (từ đường)',
    kind: PlaceKind.Worship,
    address: 'Xóm Giữa, thôn Đông, xã mẫu',
    location: { lat: 20.58801, lng: 105.91853 },
    caretakerId: '1000',
    notes: 'Thờ Cụ Tổ và các đời trưởng. Họp họ ngày 15 tháng Giêng.',
  },
  'p-nha-tho-chi-2': {
    id: 'p-nha-tho-chi-2',
    name: 'Nhà thờ Chi 2',
    kind: PlaceKind.Worship,
    address: 'Xóm Đình, thôn Đông, xã mẫu',
    location: { lat: 20.58642, lng: 105.92431 },
    caretakerId: '2000',
  },
};

const CEMETERY_ID = 'p-nghia-trang';
const MAIN_HALL_ID = 'p-nha-tho-ho';

const grave = (lat: number, lng: number, plot: string, graveType = GraveType.Built): BurialInfo =>
  ({ placeId: CEMETERY_ID, location: { lat, lng }, plot, graveType });

/** Hand-written details for the built-in sample family (matched by id and name). */
const SAMPLE_RECORDS: Record<string, { name: string; burial: BurialInfo; worship?: WorshipInfo }> = {
  '1': { name: 'Cụ Tổ Chung', burial: { ...grave(20.58361, 105.92196, 'Khu A, mộ tổ'), reburialDate: '1923-11-20' }, worship: { placeId: MAIN_HALL_ID, caretakerId: '1000', notes: 'Bài vị đặt gian giữa.' } },
  '2': { name: 'Cụ Bà Tổ', burial: grave(20.58359, 105.92201, 'Khu A, cạnh mộ tổ'), worship: { placeId: MAIN_HALL_ID, caretakerId: '1000' } },
  '10': { name: 'Ông Trưởng Chi 1', burial: grave(20.58347, 105.92188, 'Khu B, hàng 1, mộ số 1'), worship: { placeId: MAIN_HALL_ID, caretakerId: '1000' } },
  '11': { name: 'Bà Trưởng Chi 1', burial: grave(20.58346, 105.92192, 'Khu B, hàng 1, mộ số 2'), worship: { placeId: MAIN_HALL_ID, caretakerId: '1000' } },
  '20': { name: 'Ông Trưởng Chi 2', burial: grave(20.58340, 105.92215, 'Khu C, hàng 1, mộ số 1'), worship: { placeId: 'p-nha-tho-chi-2', caretakerId: '2000' } },
  // No grave coordinates on purpose: shown at the cemetery's position (dashed pin).
  '21': { name: 'Bà Cả (Chi 2)', burial: { placeId: CEMETERY_ID, plot: 'Khu C (chưa xác định vị trí)', graveType: GraveType.Earth }, worship: { placeId: 'p-nha-tho-chi-2', caretakerId: '2000' } },
  '22': { name: 'Bà Hai (Chi 2)', burial: { ...grave(20.58339, 105.92220, 'Khu C, hàng 1, mộ số 2', GraveType.Reburied), reburialDate: '1973-03-15' }, worship: { placeId: 'p-nha-tho-chi-2', caretakerId: '2000' } },
  '30': { name: 'Ông Út Chi 3', burial: { location: { lat: 20.59115, lng: 105.93020 }, graveType: GraveType.Built, notes: 'Mộ riêng ở vườn nhà Chi 3.' }, worship: { placeId: MAIN_HALL_ID, caretakerId: '302' } },
  '31': { name: 'Bà Út Chi 3', burial: { location: { lat: 20.59117, lng: 105.93025 }, graveType: GraveType.Built, notes: 'Cạnh mộ Ông Út, vườn nhà Chi 3.' }, worship: { placeId: MAIN_HALL_ID, caretakerId: '302' } },
};

/** Illustrative homes for living members of the sample family (fictional addresses, no phone numbers). */
const SAMPLE_HOMES: Record<string, { name: string; homes: HomeAddress[] }> = {
  '1000': { name: 'Anh A (Cháu Đích Tôn)', homes: [
    { id: 'h-1000-1', kind: HomeKind.Residence, primary: true, address: 'Nhà cạnh nhà thờ họ, xóm Giữa, thôn Đông, xã mẫu (mẫu)', location: { lat: 20.58789, lng: 105.91872 }, note: 'Giữ chìa khóa nhà thờ họ' },
  ] },
  '1001': { name: 'Vợ Anh A', homes: [
    { id: 'h-1001-1', kind: HomeKind.Residence, primary: true, address: 'Nhà cạnh nhà thờ họ, xóm Giữa, thôn Đông, xã mẫu (mẫu)', location: { lat: 20.58789, lng: 105.91872 } },
  ] },
  '10000': { name: 'Bé X (Chắt)', homes: [
    { id: 'h-10000-1', kind: HomeKind.Residence, primary: true, address: 'Căn hộ 1205, tòa nhà mẫu, phường Cầu Giấy, Hà Nội (mẫu)', location: { lat: 21.03068, lng: 105.79878 }, note: 'Báo trước khi đến, giờ hành chính đi làm' },
    { id: 'h-10000-2', kind: HomeKind.Hometown, address: 'Thôn Đông, xã mẫu (quê nội)', location: { lat: 20.58789, lng: 105.91872 } },
  ] },
  '2000': { name: 'Anh C (Cháu Chi 2)', homes: [
    { id: 'h-2000-1', kind: HomeKind.Residence, primary: true, address: 'Xóm Đình, thôn Đông, xã mẫu (mẫu)', location: { lat: 20.58610, lng: 105.92470 } },
  ] },
  '302': { name: 'Chị D (Cháu Chi 3)', homes: [
    { id: 'h-302-1', kind: HomeKind.Residence, primary: true, address: 'Xóm Đình, thôn Đông, xã mẫu (mẫu)', location: { lat: 20.58610, lng: 105.92470 } },
  ] },
  '300': { name: 'Chú Năm (Chi 3)', homes: [
    { id: 'h-300-1', kind: HomeKind.Residence, primary: true, address: 'Vườn nhà Chi 3, xóm Bãi, thôn Đông, xã mẫu (mẫu)', location: { lat: 20.59128, lng: 105.93004 }, note: 'Mộ Ông Út, Bà Út ở trong vườn' },
  ] },
};

export interface SampleBurialResult {
  data: FamilyTreeData;
  /** People who received a sample grave position. */
  gravesAdded: number;
  placesAdded: number;
  homesAdded: number;
}

/**
 * Adds sample places and gives every deceased person without grave coordinates a sample
 * grave: the hand-written one for the built-in sample family, otherwise a spot in the
 * sample cemetery laid out in rows by generation. Existing coordinates are never touched.
 */
export const applySampleBurials = (data: FamilyTreeData): SampleBurialResult => {
  const people: People = { ...data.people };
  const places: Places = { ...data.places };
  let placesAdded = 0;
  Object.values(SAMPLE_PLACES).forEach((place) => {
    if (places[place.id]) return;
    places[place.id] = { ...place, caretakerId: place.caretakerId && people[place.caretakerId] ? place.caretakerId : undefined };
    placesAdded++;
  });

  // Skip anyone already placed, exactly or through a cemetery that has coordinates.
  const needsGrave = (p: Person) => {
    if (!isRecordedDeceased(p) || isValidLatLng(p.burial?.location)) return false;
    const cemetery = p.burial?.placeId ? data.places[p.burial.placeId] : undefined;
    return !isValidLatLng(cemetery?.location) || p.burial?.placeId === CEMETERY_ID;
  };
  const generations = getGenerations(people, data.rootId);
  const rows = new Map<number, Person[]>();
  let gravesAdded = 0;

  (Object.values(people) as Person[]).filter(needsGrave).forEach((person) => {
    const record = SAMPLE_RECORDS[person.id];
    if (record && record.name === person.name) {
      people[person.id] = {
        ...person,
        burial: { ...record.burial, ...person.burial, location: record.burial.location ?? person.burial?.location },
        worship: person.worship ?? (record.worship && {
          ...record.worship,
          caretakerId: record.worship.caretakerId && people[record.worship.caretakerId] ? record.worship.caretakerId : undefined,
        }),
      };
      if (record.burial.location) gravesAdded++;
      return;
    }
    const generation = generations.get(person.id) ?? 10;
    rows.set(generation, [...(rows.get(generation) ?? []), person]);
  });

  // Everyone else: rows by generation (≈7 m apart), graves ≈5 m apart, eldest on the left.
  const center = SAMPLE_PLACES[CEMETERY_ID].location as LatLng;
  [...rows.entries()].sort(([a], [b]) => a - b).forEach(([generation, members], rowIndex) => {
    members.sort((a, b) => (a.birthDate ?? '9999').localeCompare(b.birthDate ?? '9999'));
    members.forEach((person, i) => {
      const location = {
        lat: +(center.lat - 0.0002 - rowIndex * 0.00006).toFixed(6),
        lng: +(center.lng + (i - (members.length - 1) / 2) * 0.00005).toFixed(6),
      };
      people[person.id] = {
        ...person,
        burial: {
          placeId: person.burial?.placeId ?? CEMETERY_ID,
          graveType: GraveType.Built,
          plot: `Khu mẫu, hàng ${generation}, mộ số ${i + 1}`,
          ...person.burial,
          location,
        },
        worship: person.worship ?? { placeId: MAIN_HALL_ID },
      };
      gravesAdded++;
    });
  });

  // Homes for the sample family's living members who have none yet.
  let homesAdded = 0;
  Object.entries(SAMPLE_HOMES).forEach(([id, sample]) => {
    const person = people[id];
    if (!person || person.name !== sample.name || isDeceased(person) || (person.homes?.length ?? 0) > 0) return;
    people[id] = { ...person, homes: sample.homes };
    homesAdded += sample.homes.length;
  });

  return { data: { ...data, people, places }, gravesAdded, placesAdded, homesAdded };
};
