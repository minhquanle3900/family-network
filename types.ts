export enum Gender {
  Male = 'Nam',
  Female = 'Nữ',
  Other = 'Khác',
}

export interface Person {
  id: string;
  name: string;
  gender: Gender;
  birthDate?: string;
  deathDate?: string;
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
}

export type People = Record<string, Person>;