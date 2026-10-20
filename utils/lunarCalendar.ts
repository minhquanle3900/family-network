/**
 * Vietnamese lunar calendar (âm lịch) conversion, based on Hồ Ngọc Đức's published
 * algorithm (astronomical new moons and solar terms). Vietnam has computed its calendar for
 * UTC+7 since 1968; before that it followed the UTC+8 (Chinese) calendar, so historic
 * dates are converted with UTC+8 to match what families recorded at the time.
 * Valid for roughly 1800–2199, which covers every date a family tree needs.
 */

const timeZoneForYear = (year: number): number => (year < 1968 ? 8 : 7);

export interface LunarDate {
  day: number;
  month: number;
  year: number;
  isLeapMonth: boolean;
}

export interface SolarDate {
  day: number;
  month: number;
  year: number;
}

const jdFromDate = (dd: number, mm: number, yy: number): number => {
  const a = Math.floor((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  if (jd < 2299161) {
    jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
  }
  return jd;
};

const jdToDate = (jd: number): SolarDate => {
  let b: number;
  let c: number;
  if (jd > 2299160) {
    const a = jd + 32044;
    b = Math.floor((4 * a + 3) / 146097);
    c = a - Math.floor((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return {
    day: e - Math.floor((153 * m + 2) / 5) + 1,
    month: m + 3 - 12 * Math.floor(m / 10),
    year: b * 100 + d - 4800 + Math.floor(m / 10),
  };
};

/** Julian day of the k-th new moon after 1900-01-01. */
const newMoon = (k: number): number => {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = Math.PI / 180;
  let jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let c1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  c1 = c1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  c1 = c1 - 0.0004 * Math.sin(dr * 3 * Mpr);
  c1 = c1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  c1 = c1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  c1 = c1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  c1 = c1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const deltat = T < -11
    ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
    : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return jd1 + c1 - deltat;
};

/** Sun longitude in radians, normalised to [0, 2π). */
const sunLongitude = (jdn: number): number => {
  const T = (jdn - 2451545.0) / 36525;
  const T2 = T * T;
  const dr = Math.PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L -= Math.PI * 2 * Math.floor(L / (Math.PI * 2));
  return L;
};

/** Major solar term (0..11) at local midnight starting the given day. */
const getSunLongitude = (dayNumber: number, tz: number): number =>
  Math.floor((sunLongitude(dayNumber - 0.5 - tz / 24) / Math.PI) * 6);

const getNewMoonDay = (k: number, tz: number): number => Math.floor(newMoon(k) + 0.5 + tz / 24);

/** Day number of the start of lunar month 11 (the month containing the winter solstice) of year yy. */
const getLunarMonth11 = (yy: number, tz: number): number => {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = Math.floor(off / 29.530588853);
  const nm = getNewMoonDay(k, tz);
  return getSunLongitude(nm, tz) >= 9 ? getNewMoonDay(k - 1, tz) : nm;
};

/** Offset (in months after month 11) of the leap month in a 13-month lunar year. */
const getLeapMonthOffset = (a11: number, tz: number): number => {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last: number;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, tz), tz);
  do {
    last = arc;
    i++;
    arc = getSunLongitude(getNewMoonDay(k + i, tz), tz);
  } while (arc !== last && i < 14);
  return i - 1;
};

export const solarToLunar = ({ day, month, year }: SolarDate): LunarDate => {
  const tz = timeZoneForYear(year);
  const dayNumber = jdFromDate(day, month, year);
  // k from the mean lunation can be one too high when the true new moon runs late, which left
  // dates such as 1939-04-19 on "day 0": step back until the month has started.
  let k = Math.floor((dayNumber - 2415021.076998695) / 29.530588853) + 1;
  let monthStart = getNewMoonDay(k, tz);
  while (monthStart > dayNumber) monthStart = getNewMoonDay(--k, tz);

  let a11 = getLunarMonth11(year, tz);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = year;
    a11 = getLunarMonth11(year - 1, tz);
  } else {
    lunarYear = year + 1;
    b11 = getLunarMonth11(year + 1, tz);
  }

  const lunarDay = dayNumber - monthStart + 1;
  const diff = Math.floor((monthStart - a11) / 29);
  let isLeapMonth = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, tz);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) isLeapMonth = true;
    }
  }
  if (lunarMonth > 12) lunarMonth -= 12;
  if (lunarMonth >= 11 && diff < 4) lunarYear -= 1;

  return { day: lunarDay, month: lunarMonth, year: lunarYear, isLeapMonth };
};

/** Returns null when a leap month is requested in a year that does not have it. */
export const lunarToSolar = ({ day, month, year, isLeapMonth }: LunarDate): SolarDate | null => {
  const tz = timeZoneForYear(year);
  let a11: number;
  let b11: number;
  if (month < 11) {
    a11 = getLunarMonth11(year - 1, tz);
    b11 = getLunarMonth11(year, tz);
  } else {
    a11 = getLunarMonth11(year, tz);
    b11 = getLunarMonth11(year + 1, tz);
  }
  const k = Math.floor(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  let off = month - 11;
  if (off < 0) off += 12;
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, tz);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) leapMonth += 12;
    if (isLeapMonth && month !== leapMonth) return null;
    if (isLeapMonth || off >= leapOff) off += 1;
  } else if (isLeapMonth) {
    return null;
  }
  const monthStart = getNewMoonDay(k + off, tz);
  return jdToDate(monthStart + day - 1);
};

const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];

/** Can Chi name of a lunar year, e.g. 2024 → "Giáp Thìn". */
export const canChiYear = (lunarYear: number): string => `${CAN[(lunarYear + 6) % 10]} ${CHI[(lunarYear + 8) % 12]}`;

/** Parses a 'YYYY-MM-DD' string without going through Date (no timezone shifts). */
export const parseIsoDate = (value?: string): SolarDate | null => {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
};

export const formatLunarDate = (lunar: Pick<LunarDate, 'day' | 'month' | 'isLeapMonth'> & { year?: number }, withYear = true): string => {
  const monthLabel = `${lunar.month}${lunar.isLeapMonth ? ' (nhuận)' : ''}`;
  const base = `${lunar.day}/${monthLabel}`;
  return withYear && lunar.year !== undefined ? `${base} năm ${canChiYear(lunar.year)}` : base;
};

/** Lunar date of an ISO solar date string, or null when the string is not a full date. */
export const isoToLunar = (value?: string): LunarDate | null => {
  const solar = parseIsoDate(value);
  return solar ? solarToLunar(solar) : null;
};

/**
 * Solar date of the anniversary of a lunar day in the given lunar year. Anniversaries are
 * kept in the regular (non-leap) month, and a day 30 falls back to day 29 when that month
 * only has 29 days — the usual custom for giỗ.
 */
// Many people share a giỗ day; each (day, month, year) is converted once. Times, not Dates,
// so callers cannot change a cached value.
const anniversaryCache = new Map<string, number | null>();

export const lunarAnniversaryInYear = (lunar: LunarDate, lunarYear: number): Date | null => {
  const key = `${lunar.day}/${lunar.month}/${lunarYear}`;
  if (!anniversaryCache.has(key)) {
    let time: number | null = null;
    for (const day of lunar.day === 30 ? [30, 29] : [lunar.day]) {
      const solar = lunarToSolar({ day, month: lunar.month, year: lunarYear, isLeapMonth: false });
      if (!solar) break;
      // Converting back catches a day 30 that overflowed into the next month.
      const check = solarToLunar(solar);
      if (check.day === day && check.month === lunar.month && !check.isLeapMonth) {
        time = new Date(solar.year, solar.month - 1, solar.day).getTime();
        break;
      }
    }
    anniversaryCache.set(key, time);
  }
  const time = anniversaryCache.get(key)!;
  return time === null ? null : new Date(time);
};

export interface Anniversary<Years extends number | null = number | null> {
  date: Date;
  /** Lunar years since the death (1 = giỗ đầu); null when the year of death is unknown. */
  years: Years;
  lunar: LunarDate;
}

/**
 * Next anniversary of a lunar day and month on or after `from`. When the lunar year of death is
 * known, only later years count (the first anniversary is a year after the death).
 */
export const nextLunarAnniversary = (
  lunarDay: { day: number; month: number },
  deathLunarYear: number | null,
  from: Date = new Date(),
): Anniversary | null => {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const currentLunarYear = solarToLunar({ day: today.getDate(), month: today.getMonth() + 1, year: today.getFullYear() }).year;
  for (const lunarYear of [currentLunarYear, currentLunarYear + 1, currentLunarYear + 2]) {
    if (deathLunarYear !== null && lunarYear <= deathLunarYear) continue;
    const date = lunarAnniversaryInYear({ ...lunarDay, year: lunarYear, isLeapMonth: false }, lunarYear);
    if (date && date >= today) {
      return { date, years: deathLunarYear === null ? null : lunarYear - deathLunarYear, lunar: { ...lunarDay, year: lunarYear, isLeapMonth: false } };
    }
  }
  return null;
};

/**
 * Next death anniversary (giỗ) on or after `from`, following the lunar calendar.
 * `years` counts lunar years since the death (1 = giỗ đầu).
 */
export const nextDeathAnniversary = (deathDate: string | undefined, from: Date = new Date()): Anniversary<number> | null => {
  const lunarDeath = isoToLunar(deathDate);
  if (!lunarDeath) return null;
  return nextLunarAnniversary(lunarDeath, lunarDeath.year, from) as Anniversary<number> | null;
};

/** Customary name of a death anniversary: giỗ đầu, giỗ hết (đại tường), then "Giỗ N năm". */
export const deathAnniversaryLabel = (years: number | null): string =>
  years === null ? 'Ngày giỗ' : years === 1 ? 'Giỗ đầu' : years === 2 ? 'Giỗ hết (đại tường)' : `Giỗ ${years} năm`;
