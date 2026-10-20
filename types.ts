export enum Gender {
  Male = 'Nam',
  Female = 'Nữ',
  Other = 'Khác',
}

export interface LatLng {
  lat: number;
  lng: number;
}

/** Where a person rests. Coordinates of the grave itself win over those of its cemetery. */
export interface BurialInfo {
  /** Cemetery / family burial ground this grave belongs to (a Place of kind 'cemetery'). */
  placeId?: string;
  /** Exact position of the grave. */
  location?: LatLng;
  /** Row / plot / lot inside the cemetery, e.g. "Khu B, hàng 3, mộ số 12". */
  plot?: string;
  graveType?: GraveType;
  /** Date of exhumation and reburial (cải táng / bốc mộ), 'YYYY-MM-DD'. */
  reburialDate?: string;
  /** Photo of the grave or headstone, so relatives can recognise it (small JPEG data URL or link). */
  photoUrl?: string;
  notes?: string;
}

export enum GraveType {
  Earth = 'Mộ đất',
  Built = 'Mộ xây',
  Urn = 'Hũ tro cốt',
  Reburied = 'Đã cải táng',
  Memorial = 'Mộ gió (không có hài cốt)',
}

/** Where a person's altar / tablet is kept and who keeps the incense burning. */
export interface WorshipInfo {
  /** A Place of kind 'worship'. */
  placeId?: string;
  /** Person who keeps the incense (giữ hương hỏa). */
  caretakerId?: string;
  notes?: string;
}

export enum PlaceKind {
  Cemetery = 'cemetery',
  Worship = 'worship',
}

/** A location shared by many people: a cemetery, an ancestral hall, a pagoda, a home altar. */
export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  address?: string;
  location?: LatLng;
  /** Person responsible for the place (trưởng tộc, người trông nom). */
  caretakerId?: string;
  notes?: string;
}

export type Places = Record<string, Place>;

export enum HomeKind {
  Residence = 'Nhà riêng',
  Hometown = 'Quê quán',
  Work = 'Nơi làm việc',
  Other = 'Khác',
}

/** A place where a person lives or can be visited; a person may have several. */
export interface HomeAddress {
  id: string;
  kind: HomeKind;
  address: string;
  location?: LatLng;
  phone?: string;
  note?: string;
  /** The address to use first, e.g. for directions. */
  primary?: boolean;
}

export type SocialNetwork = 'zalo' | 'facebook' | 'messenger' | 'tiktok' | 'instagram' | 'youtube' | 'telegram' | 'viber' | 'website';

export interface PhoneNumber {
  number: string;
  /** e.g. "Di động", "Nhà", "Cơ quan". */
  label?: string;
}

export interface SocialAccount {
  network: SocialNetwork;
  /** Username, phone number or full profile link, depending on the network. */
  value: string;
}

/** Ways to reach a (living) relative. */
export interface ContactInfo {
  phones?: PhoneNumber[];
  email?: string;
  socials?: SocialAccount[];
}

export interface Person {
  id: string;
  name: string;
  gender: Gender;
  /** 'YYYY-MM-DD', or 'YYYY-MM' / 'YYYY' when only part is known (see utils/dates.ts). */
  birthDate?: string;
  /** The birth date is an estimate ("khoảng 1850"). */
  birthDateApprox?: boolean;
  /** Same formats as birthDate. */
  deathDate?: string;
  deathDateApprox?: boolean;
  /** Known to have died although no death date is recorded. */
  deceased?: boolean;
  /** Lunar day and month of death (ngày giỗ), for when the solar death date is not known in full. */
  deathLunar?: { day: number; month: number };
  /** @deprecated Single date shared by all marriages; read through getWeddingDate(). */
  weddingDate?: string;
  /** Wedding date per marriage, keyed by spouse id (kept in sync on both spouses). */
  weddingDates?: Record<string, string>;
  photoUrl?: string;
  bio?: string;
  motherId?: string;
  fatherId?: string;
  adoptiveMotherId?: string;
  adoptiveFatherId?: string;
  spouseIds?: string[];
  branch?: string;
  /** Position in the family written by the user (vai vế, e.g. "Trưởng tộc", "Cháu đích tôn"); computed when empty. */
  title?: string;
  burial?: BurialInfo;
  worship?: WorshipInfo;
  /** Home addresses, so relatives can visit each other. */
  homes?: HomeAddress[];
  contact?: ContactInfo;
}

export type People = Record<string, Person>;

/** Everything the app keeps: the people, shared places and the founder shown at the top. */
export interface FamilyTreeData {
  people: People;
  /** Cemeteries and places of worship. */
  places: Places;
  rootId: string | null;
  /** The built-in demo family, so the app can offer to start a real one. */
  isSample?: boolean;
}
