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
  weddingDate?: string;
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