import { describe, expect, it } from 'vitest';
import { Gender } from '../types';
import {
  datePrecision, dateYear, deathLunarOf, formatDate, isDateValue, isDeceased, isDefinitelyBefore, isFullDate,
  lifeYears, nextGioOf, parseDateInput,
} from '../utils/dates';
import { AGE_LONGEVITY_THRESHOLD, calculateAge, calculateAgeInMonths, describeLifespan } from '../utils/calculateAge';
import { person } from './fixtures';

const TODAY = new Date(2026, 9, 20);

describe('stored date values', () => {
  it('accepts full and partial ISO dates only when they exist', () => {
    expect(['1950', '1950-03', '1950-03-15', '2024-02-29'].every(isDateValue)).toBe(true);
    expect(['', '1950-13', '1950-02-30', '2023-02-29', '15/03/1950', '195'].some(isDateValue)).toBe(false);
  });

  it('knows the precision and the year', () => {
    expect([datePrecision('1950'), datePrecision('1950-03'), datePrecision('1950-03-15'), datePrecision('x')]).toEqual(['year', 'month', 'day', null]);
    expect(isFullDate('1950-03')).toBe(false);
    expect(dateYear('1950-03')).toBe(1950);
  });

  it('formats the Vietnamese way', () => {
    expect(formatDate('1950-03-05')).toBe('05/03/1950');
    expect(formatDate('1950-03')).toBe('03/1950');
    expect(formatDate('1950', true)).toBe('khoảng 1950');
  });
});

describe('parseDateInput', () => {
  it.each([
    ['15/3/1950', '1950-03-15'],
    ['5.3.1950', '1950-03-05'],
    ['05-03-1950', '1950-03-05'],
    ['3/1950', '1950-03'],
    ['1950', '1950'],
    ['1950-03-15', '1950-03-15'],
    ['  1950 ', '1950'],
  ])('%s → %s', (text, value) => {
    expect(parseDateInput(text)).toBe(value);
  });

  it('returns undefined when empty and null when invalid', () => {
    expect(parseDateInput('  ')).toBeUndefined();
    expect(parseDateInput('31/2/1950')).toBeNull();
    expect(parseDateInput('13/1950')).toBeNull();
    expect(parseDateInput('hôm qua')).toBeNull();
  });
});

describe('isDefinitelyBefore', () => {
  it('compares at the precision both dates share', () => {
    expect(isDefinitelyBefore('1949', '1950-05-01')).toBe(true);
    expect(isDefinitelyBefore('1950', '1950-05-01')).toBe(false);
    expect(isDefinitelyBefore('1950-04', '1950-05-01')).toBe(true);
    expect(isDefinitelyBefore('1950-05-01', '1950-05-01')).toBe(false);
    expect(isDefinitelyBefore(undefined, '1950')).toBe(false);
  });
});

describe('deceased or living', () => {
  it('uses recorded deaths, the đã mất flag and the giỗ day', () => {
    expect(isDeceased(person('a', Gender.Male, { deathDate: '1990' }), TODAY)).toBe(true);
    expect(isDeceased(person('a', Gender.Male, { deceased: true }), TODAY)).toBe(true);
    expect(isDeceased(person('a', Gender.Male, { deathLunar: { day: 1, month: 1 } }), TODAY)).toBe(true);
    expect(isDeceased(person('a', Gender.Male, { birthDate: '1950' }), TODAY)).toBe(false);
  });

  it('presumes dead someone born more than 110 years ago', () => {
    expect(isDeceased(person('a', Gender.Male, { birthDate: '1915' }), TODAY)).toBe(true);
    expect(isDeceased(person('a', Gender.Male, { birthDate: '1917' }), TODAY)).toBe(false);
  });

  it('prints compact life years', () => {
    expect(lifeYears(person('a', Gender.Male, { birthDate: '1850', birthDateApprox: true, deathDate: '1920' }), TODAY)).toBe('~1850 – 1920');
    expect(lifeYears(person('a', Gender.Male, { birthDate: '1950-01-01' }), TODAY)).toBe('1950');
    expect(lifeYears(person('a', Gender.Male, { deceased: true }), TODAY)).toBe('');
    expect(lifeYears(person('a', Gender.Male, { birthDate: '1900', deceased: true }), TODAY)).toBe('1900 – ?');
  });
});

describe('giỗ of a person', () => {
  it('comes from the full death date when there is one', () => {
    expect(deathLunarOf({ deathDate: '2024-01-20' })).toMatchObject({ day: 10, month: 12, year: 2023 });
  });

  it('comes from the lunar day otherwise, with the death year when known', () => {
    expect(deathLunarOf({ deathDate: '1925', deathLunar: { day: 8, month: 10 } })).toEqual({ day: 8, month: 10, isLeapMonth: false, year: 1925 });
    expect(nextGioOf({ deathDate: '1925', deathLunar: { day: 8, month: 10 } }, TODAY)?.years).toBe(101);
    expect(nextGioOf({ deathLunar: { day: 8, month: 10 } }, TODAY)?.years).toBeNull();
    expect(nextGioOf({ deathDate: '1925' }, TODAY)).toBeNull();
  });
});

describe('calculateAge', () => {
  it('counts whole years with full dates', () => {
    expect(calculateAge('1950-03-15', '2020-03-14')).toBe(69);
    expect(calculateAge('1950-03-15', '2020-03-15')).toBe(70);
  });

  it('uses whatever precision both dates have', () => {
    expect(calculateAge('1950', '2020-01-01')).toBe(70);
    expect(calculateAge('1950-06', '2020-05-31')).toBe(69);
    expect(calculateAge('1950-06-10', '2020-06')).toBe(70);
  });

  it('counts to today for the living and rejects bad dates', () => {
    expect(calculateAge('1950-10-21', undefined, TODAY)).toBe(75);
    expect(calculateAge('1950-10-20', undefined, TODAY)).toBe(76);
    expect(calculateAge('nope')).toBeNull();
    expect(calculateAge(undefined)).toBeNull();
  });

  it('counts months for infants', () => {
    expect(calculateAgeInMonths('2020-01-15', '2020-04-14')).toBe(2);
    expect(calculateAgeInMonths('2020', '2020-04-14')).toBe(0);
  });
});

describe('describeLifespan', () => {
  it('describes the living and the dead', () => {
    expect(describeLifespan({ birthDate: '1950-01-01' }, TODAY)).toBe('76 tuổi');
    expect(describeLifespan({ birthDate: '1950' }, TODAY)).toBe('khoảng 76 tuổi');
    expect(describeLifespan({ birthDate: '1900-01-01', deathDate: '1975-06-01' }, TODAY)).toBe(`Thọ 75 tuổi`);
    expect(describeLifespan({ birthDate: '1950-01-01', deathDate: '1990-06-01' }, TODAY)).toBe('Hưởng dương 40 tuổi');
    expect(describeLifespan({ birthDate: '2020-01-15', deathDate: '2020-04-20' }, TODAY)).toBe('Hưởng dương 3 tháng');
    expect(AGE_LONGEVITY_THRESHOLD).toBe(60);
  });

  it('gives no age when the death date is unknown', () => {
    expect(describeLifespan({ birthDate: '1950', deceased: true }, TODAY)).toBe('Đã mất');
    expect(describeLifespan({ birthDate: '1900-01-01' }, TODAY)).toBe('Chưa rõ ngày mất');
  });
});
