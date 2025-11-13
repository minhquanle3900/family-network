import { People, Person, Gender } from '../types';

/**
 * Formats a date string (YYYY-MM-DD) into a GEDCOM-compliant date string (e.g., 1 JAN 2024).
 * @param dateStr - The date string to format.
 * @returns The formatted date string or an empty string if input is invalid.
 */
const formatDateForGedcom = (dateStr?: string): string => {
    if (!dateStr) return '';
    try {
        const date = new Date(dateStr);
        if (isNaN(date.getTime())) return '';
        const day = date.getUTCDate();
        const month = date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase();
        const year = date.getUTCFullYear();
        return `${day} ${month} ${year}`;
    } catch (e) {
        console.error("Could not format date:", dateStr, e);
        return '';
    }
};

/**
 * Converts the application's internal People object into a GEDCOM 5.5.1 formatted string.
 * @param people - The record of all individuals in the family tree.
 * @returns A string containing the entire family tree in GEDCOM format.
 */
export const exportToGedcom = (people: People): string => {
    let gedcomString = '';

    // 1. Header
    gedcomString += '0 HEAD\n';
    gedcomString += '1 SOUR Family Tree App\n';
    gedcomString += `1 DATE ${formatDateForGedcom(new Date().toISOString().split('T')[0])}\n`;
    gedcomString += '1 GEDC\n';
    gedcomString += '2 VERS 5.5.1\n';
    gedcomString += '2 FORM LINEAGE-LINKED\n';
    gedcomString += '1 CHAR UTF-8\n';

    const peopleList = Object.values(people);
    const families = new Map<string, { husb?: string; wife?: string; children: Set<string>; weddingDate?: string }>();

    // --- Pass 1: Build all family structures ---
    // A family is defined by a couple. We create a unique key for each couple.
    for (const person of peopleList) {
        // Find families where this person is a child
        if (person.fatherId || person.motherId) {
            const parentIds = [person.fatherId, person.motherId].filter((id): id is string => !!id).sort();
            const familyKey = `F-${parentIds.join('-')}`;

            if (!families.has(familyKey)) {
                families.set(familyKey, { children: new Set() });
            }
            const family = families.get(familyKey)!;
            if (person.fatherId) family.husb = person.fatherId;
            if (person.motherId) family.wife = person.motherId;
            family.children.add(person.id);
        }

        // Find families where this person is a spouse (for childless couples)
        if (person.spouseIds) {
            for (const spouseId of person.spouseIds) {
                const coupleIds = [person.id, spouseId].sort();
                const familyKey = `F-${coupleIds.join('-')}`;

                if (!families.has(familyKey)) {
                    families.set(familyKey, { children: new Set() });
                }
                 const family = families.get(familyKey)!;
                 if (person.gender === Gender.Male) family.husb = person.id;
                 if (person.gender === Gender.Female) family.wife = person.id;

                 // Add wedding date if available, preferring the current person's record
                 if(person.weddingDate) family.weddingDate = person.weddingDate;
            }
        }
    }


    // --- Pass 2: Write Individual (INDI) Records ---
    for (const person of peopleList) {
        gedcomString += `0 @${person.id}@ INDI\n`;
        // Names with slashes need to be handled. Simple approach: remove them.
        gedcomString += `1 NAME ${person.name.replace(/\//g, '')} //\n`;
        gedcomString += `1 SEX ${person.gender === Gender.Male ? 'M' : (person.gender === Gender.Female ? 'F' : 'U')}\n`;

        if (person.birthDate) {
            gedcomString += '1 BIRT\n';
            gedcomString += `2 DATE ${formatDateForGedcom(person.birthDate)}\n`;
        }
        if (person.deathDate) {
            gedcomString += '1 DEAT\n';
            gedcomString += `2 DATE ${formatDateForGedcom(person.deathDate)}\n`;
        }
        if (person.bio) {
            // Handle multi-line notes using CONC tags
            const notes = person.bio.replace(/\r\n/g, '\n').split('\n');
            gedcomString += `1 NOTE ${notes[0]}\n`;
            for (let i = 1; i < notes.length; i++) {
                gedcomString += `2 CONC ${notes[i]}\n`;
            }
        }

        // Link to family as a child (FAMC)
        if (person.fatherId || person.motherId) {
            const parentIds = [person.fatherId, person.motherId].filter((id): id is string => !!id).sort();
            const familyKey = `F-${parentIds.join('-')}`;
            gedcomString += `1 FAMC @${familyKey}@\n`;
        }
        
        // Link to family as a spouse (FAMS)
        if (person.spouseIds) {
            for (const spouseId of person.spouseIds) {
                const coupleIds = [person.id, spouseId].sort();
                const familyKey = `F-${coupleIds.join('-')}`;
                gedcomString += `1 FAMS @${familyKey}@\n`;
            }
        }
    }

    // --- Pass 3: Write Family (FAM) Records ---
    for (const [familyId, family] of families.entries()) {
        gedcomString += `0 @${familyId}@ FAM\n`;
        if (family.husb) gedcomString += `1 HUSB @${family.husb}@\n`;
        if (family.wife) gedcomString += `1 WIFE @${family.wife}@\n`;
        for (const childId of family.children) {
            gedcomString += `1 CHIL @${childId}@\n`;
        }
        if (family.weddingDate) {
            gedcomString += '1 MARR\n';
            gedcomString += `2 DATE ${formatDateForGedcom(family.weddingDate)}\n`;
        }
    }


    // 4. Trailer
    gedcomString += '0 TRLR\n';

    return gedcomString;
};
