import { describe, expect, it } from 'vitest';
import {
  canChiYear, deathAnniversaryLabel, formatLunarDate, lunarAnniversaryInYear, lunarToSolar, nextDeathAnniversary,
  nextLunarAnniversary, solarToLunar,
} from '../utils/lunarCalendar';

const lunar = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number);
  return solarToLunar({ year, month, day });
};
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

describe('solarToLunar', () => {
  it.each([
    '1950-02-17', '1990-01-27', '2000-02-05', '2010-02-14', '2020-01-25', '2023-01-22', '2024-02-10', '2025-01-29',
  ])('Tết on %s', (iso) => {
    expect(lunar(iso)).toMatchObject({ day: 1, month: 1, year: Number(iso.slice(0, 4)), isLeapMonth: false });
  });

  // UTC+7 puts these new moons on a different day than China's UTC+8 calendar.
  it.each([
    ['1968-01-29', 'Tết Mậu Thân, a day before China'],
    ['1985-01-21', 'Tết Ất Sửu, a month before China (20/2/1985)'],
    ['2007-02-17', 'Tết Đinh Hợi, a day before China'],
  ])('Vietnamese Tết on %s (%s)', (iso) => {
    expect(lunar(iso)).toMatchObject({ day: 1, month: 1, isLeapMonth: false });
  });

  it('finds leap months', () => {
    expect(lunar('2023-03-22')).toMatchObject({ day: 1, month: 2, isLeapMonth: true });
    expect(lunar('2020-05-23')).toMatchObject({ day: 1, month: 4, isLeapMonth: true });
  });

  it('no longer returns "day 0" when the true new moon runs late', () => {
    expect(lunar('1939-04-19')).toMatchObject({ day: 30, month: 2 });
    for (const iso of ['1947-03-22', '2054-05-07', '2062-04-09']) expect(lunar(iso).day).toBeGreaterThanOrEqual(1);
  });

  it('is valid and converts back for every day of 1900–2099', () => {
    const bad: string[] = [];
    for (let t = Date.UTC(1900, 0, 1); t < Date.UTC(2100, 0, 1); t += 86400000) {
      const d = new Date(t);
      const solar = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
      const l = solarToLunar(solar);
      const back = lunarToSolar(l);
      if (l.day < 1 || l.day > 30 || l.month < 1 || l.month > 12 || !back
        || back.year !== solar.year || back.month !== solar.month || back.day !== solar.day) {
        bad.push(`${solar.year}-${solar.month}-${solar.day}`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('lunarToSolar', () => {
  it('rejects a leap month the year does not have', () => {
    expect(lunarToSolar({ day: 1, month: 3, year: 2023, isLeapMonth: true })).toBeNull();
    expect(lunarToSolar({ day: 1, month: 2, year: 2023, isLeapMonth: true })).toEqual({ year: 2023, month: 3, day: 22 });
  });
});

describe('canChiYear', () => {
  it.each([[1984, 'Giáp Tý'], [2024, 'Giáp Thìn'], [2026, 'Bính Ngọ'], [1945, 'Ất Dậu']])('%i is %s', (year, name) => {
    expect(canChiYear(year)).toBe(name);
  });
});

describe('death anniversaries', () => {
  it('counts the first giỗ one lunar year after a death late in the lunar year', () => {
    // 20/1/2024 is 10/12 of the lunar year 2023.
    expect(lunar('2024-01-20')).toMatchObject({ day: 10, month: 12, year: 2023 });
    const next = nextDeathAnniversary('2024-01-20', new Date(2024, 0, 21))!;
    expect(ymd(next.date)).toBe('2025-01-09');
    expect(next.years).toBe(1);
    expect(deathAnniversaryLabel(next.years)).toBe('Giỗ đầu');
  });

  it('keeps the giỗ of a death in a leap month in the regular month', () => {
    expect(lunar('2020-06-15')).toMatchObject({ day: 24, month: 4, isLeapMonth: true });
    const next = nextDeathAnniversary('2020-06-15', new Date(2026, 9, 20))!;
    expect(ymd(next.date)).toBe('2027-05-29');
    expect(next).toMatchObject({ years: 7, lunar: { day: 24, month: 4, isLeapMonth: false } });
  });

  it('moves day 30 to day 29 in a short month', () => {
    let checked = 0;
    for (let year = 2025; year <= 2040; year++) {
      for (let month = 1; month <= 12; month++) {
        const solar = lunarToSolar({ day: 30, month, year, isLeapMonth: false })!;
        if (solarToLunar(solar).day === 30) continue; // a long month: day 30 exists
        const date = lunarAnniversaryInYear({ day: 30, month, year, isLeapMonth: false }, year)!;
        expect(solarToLunar({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() })).toMatchObject({ day: 29, month });
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('works from a lunar day alone, without the year of death', () => {
    const next = nextLunarAnniversary({ day: 15, month: 3 }, null, new Date(2026, 9, 20))!;
    expect(next.years).toBeNull();
    expect(lunar(ymd(next.date))).toMatchObject({ day: 15, month: 3, year: 2027 });
    expect(deathAnniversaryLabel(null)).toBe('Ngày giỗ');
  });

  it('labels the customary anniversaries', () => {
    expect(deathAnniversaryLabel(2)).toBe('Giỗ hết (đại tường)');
    expect(deathAnniversaryLabel(10)).toBe('Giỗ 10 năm');
  });
});

describe('formatLunarDate', () => {
  it('shows the leap month and the year when known', () => {
    expect(formatLunarDate({ day: 1, month: 2, year: 2023, isLeapMonth: true })).toBe('1/2 (nhuận) năm Quý Mão');
    expect(formatLunarDate({ day: 15, month: 3, isLeapMonth: false })).toBe('15/3');
  });
});
