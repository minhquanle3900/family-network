import { People, Person, Gender, GraveType, Places, PlaceKind, LatLng } from '../types';
import { getWeddingDate } from './marriage';
import { isValidLatLng, resolveGraveLocation } from './geo';
import { pickRootId } from './relationshipPath';
import { dateParts, isDateValue } from './dates';

/**
 * GEDCOM 5.5.1 export and import. Exported files round-trip: person ids, adoption (PEDI),
 * per-marriage wedding dates, partial and approximate dates ("MAR 1950", "ABT 1850"), deaths
 * without a date (DEAT Y) and the lunar giỗ day (_LUNAR), branch (_BRANCH), photo URL
 * (OBJE/FILE) and burial place with coordinates (BURI/PLAC/MAP). Places of worship have no
 * GEDCOM equivalent.
 */

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MAX_LINE_VALUE = 200;

/** '2024-01-05' → '5 JAN 2024', '2024-01' → 'JAN 2024', '2024' → '2024'; `approx` adds ABT. */
const formatDateForGedcom = (dateStr?: string, approx = false): string => {
  const parts = dateParts(dateStr);
  if (!parts) return '';
  const text = [parts.day, parts.month && MONTHS[parts.month - 1], parts.year].filter(Boolean).join(' ');
  return approx ? `ABT ${text}` : text;
};

/**
 * '5 JAN 2024' → '2024-01-05', 'JAN 2024' → '2024-01', '2024' → '2024'. Estimates (ABT, EST,
 * CAL) and bounds (BEF, AFT) keep their date marked approximate; ranges and other calendars
 * return null.
 */
const parseGedcomDate = (raw?: string): { value: string; approx: boolean } | null => {
  let text = raw?.trim().toUpperCase();
  if (!text) return null;
  const qualified = text.match(/^(ABT|EST|CAL|BEF|AFT)\.?\s+(.*)$/);
  if (qualified) text = qualified[2];
  const match = text.match(/^(?:(\d{1,2})\s+)?(?:([A-Z]{3})\s+)?(\d{4})$/);
  if (!match || (match[1] && !match[2])) return null;
  const pad = (n: string | number) => String(n).padStart(2, '0');
  const month = match[2] ? MONTHS.indexOf(match[2]) + 1 : undefined;
  if (month === 0) return null;
  const value = month === undefined ? match[3] : match[1] ? `${match[3]}-${pad(month)}-${pad(match[1])}` : `${match[3]}-${pad(month)}`;
  return isDateValue(value) ? { value, approx: !!qualified } : null;
};

const individualXref = (id: string) => `@I${id}@`;

/** Emits a text value, using CONT for line breaks and CONC for over-long lines. */
const textLines = (level: number, tag: string, text: string): string[] => {
  const lines: string[] = [];
  text.replace(/\r\n/g, '\n').split('\n').forEach((line, lineIndex) => {
    const chunks = line.match(new RegExp(`.{1,${MAX_LINE_VALUE}}`, 'gu')) ?? [''];
    chunks.forEach((chunk, chunkIndex) => {
      if (lineIndex === 0 && chunkIndex === 0) lines.push(`${level} ${tag} ${chunk}`.trimEnd());
      else lines.push(`${level + 1} ${chunkIndex === 0 ? 'CONT' : 'CONC'} ${chunk}`.trimEnd());
    });
  });
  return lines;
};

interface FamilyRecord {
  xref: string;
  husb?: string;
  wife?: string;
  children: { id: string; adopted: boolean }[];
  weddingDate?: string;
}

const UNNAMED_PLACE = '(chưa đặt tên)';
const PLOT_PREFIX = 'Vị trí: ';

/** GEDCOM MAP coordinates look like N21.028500 / E105.854200. */
const formatLatitude = (lat: number) => `${lat >= 0 ? 'N' : 'S'}${Math.abs(lat).toFixed(6)}`;
const formatLongitude = (lng: number) => `${lng >= 0 ? 'E' : 'W'}${Math.abs(lng).toFixed(6)}`;
const parseMapCoordinate = (value?: string): number => {
  const match = value?.trim().match(/^([NSEW])?\s*(-?\d+(?:\.\d+)?)$/i);
  if (!match) return NaN;
  const n = Number(match[2]);
  return /[SW]/i.test(match[1] ?? '') ? -n : n;
};

export const exportToGedcom = (people: People, places: Places = {}): string => {
  const out: string[] = [
    '0 HEAD',
    '1 SOUR GIA_PHA_APP',
    '2 NAME Gia Phả Dòng Họ',
    `1 DATE ${formatDateForGedcom(new Date().toISOString().slice(0, 10))}`,
    '1 GEDC',
    '2 VERS 5.5.1',
    '2 FORM LINEAGE-LINKED',
    '1 CHAR UTF-8',
  ];

  const peopleList = Object.values(people) as Person[];
  const families = new Map<string, FamilyRecord>();
  const familyFor = (partnerIds: (string | undefined)[]): FamilyRecord => {
    const ids = partnerIds.filter((id): id is string => !!id && !!people[id]);
    const key = [...ids].sort().join('+');
    let family = families.get(key);
    if (!family) {
      family = { xref: `@F${families.size + 1}@`, children: [] };
      ids.forEach((id) => {
        // A partner of unknown/other gender fills whichever slot is free.
        if (people[id].gender === Gender.Female ? !family!.wife : family!.husb) family!.wife = id;
        else family!.husb = id;
      });
      families.set(key, family);
    }
    return family;
  };

  // Families as couples (with or without children), then families as parents of each child.
  for (const person of peopleList) {
    person.spouseIds?.forEach((spouseId) => {
      const spouse = people[spouseId];
      if (spouse && person.id < spouseId) familyFor([person.id, spouseId]).weddingDate = getWeddingDate(person, spouse);
    });
  }
  const childFamilies = new Map<string, { family: FamilyRecord; adopted: boolean }[]>();
  for (const person of peopleList) {
    const links: { family: FamilyRecord; adopted: boolean }[] = [];
    if (person.fatherId || person.motherId) links.push({ family: familyFor([person.fatherId, person.motherId]), adopted: false });
    if (person.adoptiveFatherId || person.adoptiveMotherId) links.push({ family: familyFor([person.adoptiveFatherId, person.adoptiveMotherId]), adopted: true });
    links.forEach(({ family, adopted }) => family.children.push({ id: person.id, adopted }));
    childFamilies.set(person.id, links);
  }

  const spouseFamilies = new Map<string, string[]>();
  families.forEach((family) => {
    [family.husb, family.wife].forEach((id) => {
      if (id) spouseFamilies.set(id, [...(spouseFamilies.get(id) ?? []), family.xref]);
    });
  });

  for (const person of peopleList) {
    out.push(`0 ${individualXref(person.id)} INDI`);
    out.push(`1 NAME ${person.name.replace(/\//g, '')} //`);
    out.push(`1 SEX ${person.gender === Gender.Male ? 'M' : person.gender === Gender.Female ? 'F' : 'U'}`);
    if (person.birthDate) out.push('1 BIRT', `2 DATE ${formatDateForGedcom(person.birthDate, person.birthDateApprox)}`);
    if (person.deathDate) out.push('1 DEAT', `2 DATE ${formatDateForGedcom(person.deathDate, person.deathDateApprox)}`);
    // "1 DEAT Y" is GEDCOM's way to say someone died on an unknown date.
    else if (person.deceased || person.deathLunar) out.push('1 DEAT Y');
    if (person.deathLunar) out.push(`2 _LUNAR ${person.deathLunar.day}/${person.deathLunar.month}`);
    if (person.burial) {
      const place = person.burial.placeId ? places[person.burial.placeId] : undefined;
      // Only the grave's own coordinates: a cemetery's position would come back as an exact grave.
      const grave = resolveGraveLocation(person, places);
      const exactGrave = grave && !grave.approximate ? grave : null;
      out.push('1 BURI');
      if (person.burial.reburialDate) out.push(`2 DATE ${formatDateForGedcom(person.burial.reburialDate)}`);
      const placeName = [place?.name, place?.address].filter(Boolean).join(', ');
      if (placeName || exactGrave) {
        // PLAC needs a value for MAP to hang under; UNNAMED_PLACE is skipped again on import.
        out.push(`2 PLAC ${placeName || UNNAMED_PLACE}`);
        if (exactGrave) out.push('3 MAP', `4 LATI ${formatLatitude(exactGrave.location.lat)}`, `4 LONG ${formatLongitude(exactGrave.location.lng)}`);
      }
      const burialNote = [person.burial.plot && `${PLOT_PREFIX}${person.burial.plot}`, person.burial.graveType, person.burial.notes]
        .filter(Boolean).join('\n');
      if (burialNote) out.push(...textLines(2, 'NOTE', burialNote));
    }
    if (person.branch) out.push(`1 _BRANCH ${person.branch}`);
    if (person.photoUrl) out.push('1 OBJE', `2 FILE ${person.photoUrl}`);
    if (person.bio) out.push(...textLines(1, 'NOTE', person.bio));
    childFamilies.get(person.id)?.forEach(({ family, adopted }) => {
      out.push(`1 FAMC ${family.xref}`, `2 PEDI ${adopted ? 'adopted' : 'birth'}`);
    });
    spouseFamilies.get(person.id)?.forEach((xref) => out.push(`1 FAMS ${xref}`));
  }

  families.forEach((family) => {
    out.push(`0 ${family.xref} FAM`);
    if (family.husb) out.push(`1 HUSB ${individualXref(family.husb)}`);
    if (family.wife) out.push(`1 WIFE ${individualXref(family.wife)}`);
    family.children.forEach(({ id }) => out.push(`1 CHIL ${individualXref(id)}`));
    if (family.weddingDate) out.push('1 MARR', `2 DATE ${formatDateForGedcom(family.weddingDate)}`);
  });

  out.push('0 TRLR');
  return out.join('\n') + '\n';
};

interface GedcomNode {
  tag: string;
  xref?: string;
  value: string;
  children: GedcomNode[];
}

const parseLines = (content: string): GedcomNode[] => {
  const roots: GedcomNode[] = [];
  const stack: GedcomNode[] = [];
  content.replace(/^﻿/, '').split(/\r?\n|\r/).forEach((rawLine) => {
    const match = rawLine.trim().match(/^(\d+)\s+(?:(@[^@]+@)\s+)?(\S+)(?:\s(.*))?$/);
    if (!match) return;
    const level = Number(match[1]);
    const node: GedcomNode = { tag: match[3].toUpperCase(), xref: match[2], value: match[4] ?? '', children: [] };
    stack.length = level;
    if (level === 0) roots.push(node);
    else stack[level - 1]?.children.push(node);
    stack[level] = node;
  });
  return roots;
};

const child = (node: GedcomNode, tag: string) => node.children.find((c) => c.tag === tag);
const children = (node: GedcomNode, tag: string) => node.children.filter((c) => c.tag === tag);

/** Joins a value with its CONT/CONC continuation lines. */
const fullText = (node: GedcomNode): string =>
  node.children.reduce((text, c) => (c.tag === 'CONT' ? `${text}\n${c.value}` : c.tag === 'CONC' ? text + c.value : text), node.value);

export interface GedcomImportResult {
  people: People;
  places: Places;
  rootId: string | null;
  warnings: string[];
}

export const importFromGedcom = (content: string): GedcomImportResult => {
  const records = parseLines(content);
  if (!records.some((r) => r.tag === 'HEAD')) throw new Error('Tệp không phải định dạng GEDCOM (thiếu HEAD).');

  const warnings: string[] = [];
  const idFor = new Map<string, string>();
  const people: People = {};
  const places: Places = {};
  const placeIdByName = new Map<string, string>();

  records.filter((r) => r.tag === 'INDI' && r.xref).forEach((record) => {
    // Ids exported by this app look like @I123@: keep "123" so re-imports keep the same ids.
    const bare = record.xref!.slice(1, -1);
    const id = /^I.+/.test(bare) ? bare.slice(1) : bare;
    idFor.set(record.xref!, id);

    const nameNode = child(record, 'NAME');
    const name = (nameNode?.value ?? '').replace(/\//g, ' ').replace(/\s+/g, ' ').trim() || '(Chưa rõ tên)';
    const sex = child(record, 'SEX')?.value.trim().toUpperCase();
    const notes: string[] = children(record, 'NOTE').map(fullText).filter(Boolean);

    const eventDate = (tag: string, label: string): { value: string; approx: boolean } | undefined => {
      const raw = child(child(record, tag) ?? { tag: '', value: '', children: [] }, 'DATE')?.value;
      if (!raw) return undefined;
      const parsed = parseGedcomDate(raw);
      if (!parsed) notes.push(`${label} (theo GEDCOM): ${raw}`);
      return parsed ?? undefined;
    };
    const birth = eventDate('BIRT', 'Ngày sinh');
    const death = eventDate('DEAT', 'Ngày mất');
    const deat = child(record, 'DEAT');
    const lunarMatch = deat && child(deat, '_LUNAR')?.value.match(/^(\d{1,2})\/(\d{1,2})$/);
    const deathLunar = lunarMatch && Number(lunarMatch[1]) >= 1 && Number(lunarMatch[1]) <= 30 && Number(lunarMatch[2]) >= 1 && Number(lunarMatch[2]) <= 12
      ? { day: Number(lunarMatch[1]), month: Number(lunarMatch[2]) } : undefined;

    people[id] = {
      id,
      name,
      gender: sex === 'M' ? Gender.Male : sex === 'F' ? Gender.Female : Gender.Other,
      birthDate: birth?.value,
      birthDateApprox: birth?.approx || undefined,
      deathDate: death?.value,
      deathDateApprox: death?.approx || undefined,
      // A DEAT record without a usable date still says the person has died.
      deceased: deat && !death ? true : undefined,
      deathLunar,
      branch: child(record, '_BRANCH')?.value || undefined,
      photoUrl: child(child(record, 'OBJE') ?? { tag: '', value: '', children: [] }, 'FILE')?.value || undefined,
      bio: notes.length > 0 ? notes.join('\n') : undefined,
    };

    // Burial: one cemetery Place per distinct PLAC text; MAP coordinates belong to the grave itself.
    const buri = child(record, 'BURI');
    if (buri) {
      const plac = child(buri, 'PLAC');
      const map = plac && child(plac, 'MAP');
      const location: LatLng = {
        lat: parseMapCoordinate(map && child(map, 'LATI')?.value),
        lng: parseMapCoordinate(map && child(map, 'LONG')?.value),
      };
      const placeName = plac?.value.trim() === UNNAMED_PLACE ? undefined : plac?.value.trim();
      let placeId: string | undefined;
      if (placeName) {
        placeId = placeIdByName.get(placeName);
        if (!placeId) {
          placeId = `p-ged-${placeIdByName.size + 1}`;
          placeIdByName.set(placeName, placeId);
          places[placeId] = { id: placeId, name: placeName, kind: PlaceKind.Cemetery };
        }
      }
      // Notes written by exportToGedcom carry "Vị trí: …" and the grave type on their own lines.
      const noteLines = children(buri, 'NOTE').map(fullText).join('\n').split('\n').filter(Boolean);
      const plotLine = noteLines.find((line) => line.startsWith(PLOT_PREFIX));
      const graveType = (Object.values(GraveType) as string[]).find((type) => noteLines.includes(type)) as GraveType | undefined;
      const otherNotes = noteLines.filter((line) => line !== plotLine && line !== graveType);
      people[id].burial = {
        placeId,
        location: isValidLatLng(location) ? location : undefined,
        plot: plotLine?.slice(PLOT_PREFIX.length) || undefined,
        graveType,
        reburialDate: parseGedcomDate(child(buri, 'DATE')?.value)?.value,
        notes: otherNotes.length > 0 ? otherNotes.join('\n') : undefined,
      };
    }
  });

  // Which children were adopted into which family, from each child's FAMC/PEDI.
  const adoptedInto = new Set<string>();
  records.filter((r) => r.tag === 'INDI' && r.xref).forEach((record) => {
    children(record, 'FAMC').forEach((famc) => {
      if (child(famc, 'PEDI')?.value.trim().toLowerCase() === 'adopted') adoptedInto.add(`${record.xref}|${famc.value.trim()}`);
    });
  });

  records.filter((r) => r.tag === 'FAM').forEach((family) => {
    const husb = idFor.get(child(family, 'HUSB')?.value.trim() ?? '');
    const wife = idFor.get(child(family, 'WIFE')?.value.trim() ?? '');
    if (husb && wife) {
      const weddingRaw = child(child(family, 'MARR') ?? { tag: '', value: '', children: [] }, 'DATE')?.value;
      const weddingDate = parseGedcomDate(weddingRaw)?.value;
      if (weddingRaw && !weddingDate) warnings.push(`Bỏ qua ngày cưới không đọc được "${weddingRaw}" (${people[husb].name} – ${people[wife].name}).`);
      [[husb, wife], [wife, husb]].forEach(([a, b]) => {
        const person = people[a];
        person.spouseIds = [...new Set([...(person.spouseIds ?? []), b])];
        if (weddingDate) person.weddingDates = { ...person.weddingDates, [b]: weddingDate };
      });
    }
    children(family, 'CHIL').forEach((chil) => {
      const childId = idFor.get(chil.value.trim());
      if (!childId) return;
      const person = people[childId];
      if (adoptedInto.has(`${chil.value.trim()}|${family.xref}`)) {
        person.adoptiveFatherId = husb ?? person.adoptiveFatherId;
        person.adoptiveMotherId = wife ?? person.adoptiveMotherId;
      } else {
        if (person.fatherId && husb && person.fatherId !== husb) warnings.push(`${person.name} có nhiều cha ruột trong tệp; giữ người đầu tiên.`);
        person.fatherId = person.fatherId ?? husb;
        person.motherId = person.motherId ?? wife;
      }
    });
  });

  return { people, places, rootId: pickRootId(people), warnings };
};
