import React, { memo, useMemo, useState } from 'react';
import { Person, Places } from '../types';
import PersonAvatar from './PersonAvatar';
import { getWeddingDate } from '../utils/marriage';
import { deathAnniversaryLabel, formatLunarDate, parseIsoDate, solarToLunar } from '../utils/lunarCalendar';
import { dateYear, isDeceased, nextGioOf } from '../utils/dates';
import { splitNameNote } from '../utils/familyRoles';
import { formatPhone, telUrl } from '../utils/contact';
import { directionsUrl } from '../utils/geo';
import { downloadFile } from '../utils/backup';
import { Kin } from '../utils/kinship';

type EventType = 'Giỗ' | 'Sinh nhật' | 'Mừng thọ' | 'Ngày cưới' | 'Đầy tháng' | '100 ngày';

interface UpcomingEvent {
  key: string;
  date: Date;
  type: EventType;
  person: Person;
  title: string;
  details: string[];
  /** Where the family gathers (place of worship for a giỗ, the person's home otherwise). */
  venue?: { name: string; location?: { lat: number; lng: number } };
  /** Who to call about it (the incense keeper for a giỗ). */
  contact?: { name: string; phone?: string };
}

interface UpcomingEventsViewProps {
  peopleList: Person[];
  getPerson: (id: string | undefined) => Person | undefined;
  onViewPerson: (person: Person) => void;
  places: Places;
  /** The viewer and everyone relative to them: "Giỗ ông nội của bạn", and a filter for close relatives. */
  meId?: string | null;
  kinship?: Map<string, Kin> | null;
}

const TYPE_STYLE: Record<EventType, { icon: string; badge: string; bar: string }> = {
  'Giỗ': { icon: '🕯', badge: 'bg-amber-100 text-amber-900', bar: 'bg-amber-500' },
  'Sinh nhật': { icon: '🎂', badge: 'bg-pink-100 text-pink-800', bar: 'bg-pink-500' },
  'Mừng thọ': { icon: '🍑', badge: 'bg-red-100 text-red-800', bar: 'bg-red-500' },
  'Ngày cưới': { icon: '💍', badge: 'bg-rose-100 text-rose-800', bar: 'bg-rose-500' },
  'Đầy tháng': { icon: '👶', badge: 'bg-sky-100 text-sky-800', bar: 'bg-sky-500' },
  '100 ngày': { icon: '🙏', badge: 'bg-slate-200 text-slate-800', bar: 'bg-slate-600' },
};

/** "Close relatives" for the events filter: up to great-grandparents, first cousins and their children. */
const CLOSE_KIN_LINKS = 4;

const RANGES = [
  { days: 30, label: '30 ngày' },
  { days: 90, label: '3 tháng' },
  { days: 365, label: '12 tháng' },
];

const DAY_MS = 86400000;
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const daysUntil = (date: Date, today: Date) => Math.round((date.getTime() - today.getTime()) / DAY_MS);
const lunarOf = (date: Date) => solarToLunar({ day: date.getDate(), month: date.getMonth() + 1, year: date.getFullYear() });
const shortName = (p: Person) => splitNameNote(p.name).main;

/** Next yearly occurrence of a 'YYYY-MM-DD' date on or after today (Feb 29 falls on Feb 28). */
const nextYearly = (iso: string, today: Date): { date: Date; years: number } | null => {
  const d = parseIsoDate(iso);
  if (!d) return null;
  for (const year of [today.getFullYear(), today.getFullYear() + 1]) {
    const day = d.month === 2 && d.day === 29 && new Date(year, 1, 29).getMonth() !== 1 ? 28 : d.day;
    const date = new Date(year, d.month - 1, day);
    if (date >= today) return { date, years: year - d.year };
  }
  return null;
};

const generateEvents = (peopleList: Person[], getPerson: (id: string | undefined) => Person | undefined, places: Places, today: Date, horizon: Date): UpcomingEvent[] => {
  const events: UpcomingEvent[] = [];
  const within = (date: Date) => date >= today && date < horizon;
  const home = (p: Person) => {
    const h = p.homes?.find((x) => x.primary) ?? p.homes?.[0];
    return h ? { name: `Nhà ${shortName(p)}`, location: h.location } : undefined;
  };
  const phoneOf = (p?: Person) => p?.contact?.phones?.[0]?.number ?? p?.homes?.find((h) => h.phone)?.phone;

  peopleList.forEach((person) => {
    const alive = !isDeceased(person, today);

    if (alive && person.birthDate) {
      const next = nextYearly(person.birthDate, today);
      if (next && within(next.date) && next.years > 0) {
        const longevity = [60, 70, 80, 90, 100].includes(next.years);
        events.push({
          key: `b-${person.id}`, date: next.date, type: longevity ? 'Mừng thọ' : 'Sinh nhật', person,
          title: longevity ? `Mừng thọ ${next.years} tuổi` : `Sinh nhật lần thứ ${next.years}`,
          details: [], venue: home(person), contact: { name: shortName(person), phone: phoneOf(person) },
        });
      }
      const birth = parseIsoDate(person.birthDate);
      if (birth) {
        const fullMonth = new Date(birth.year, birth.month, birth.day);
        if (within(fullMonth)) events.push({ key: `fm-${person.id}`, date: fullMonth, type: 'Đầy tháng', person, title: 'Lễ đầy tháng', details: [], venue: home(person) });
      }
    }

    // Giỗ follows the lunar calendar.
    const gio = nextGioOf(person, today);
    if (gio && within(gio.date)) {
      const worshipPlace = person.worship?.placeId ? places[person.worship.placeId] : undefined;
      const keeper = getPerson(person.worship?.caretakerId);
      events.push({
        key: `g-${person.id}`, date: gio.date, type: 'Giỗ', person,
        title: deathAnniversaryLabel(gio.years),
        details: [`Ngày ${formatLunarDate(gio.lunar, false)} âm lịch`, ...(dateYear(person.deathDate) ? [`Mất năm ${dateYear(person.deathDate)}`] : [])],
        venue: worshipPlace ? { name: worshipPlace.name, location: worshipPlace.location } : undefined,
        contact: keeper ? { name: `${shortName(keeper)} (giữ hương hỏa)`, phone: phoneOf(keeper) } : undefined,
      });
    }

    const death = parseIsoDate(person.deathDate);
    if (death) {
      // Lễ 100 ngày counts the day of death as day 1.
      const hundred = new Date(death.year, death.month - 1, death.day + 99);
      if (within(hundred)) events.push({ key: `h-${person.id}`, date: hundred, type: '100 ngày', person, title: 'Lễ 100 ngày (tốt khốc)', details: [] });
    }

    // Wedding anniversaries, once per couple while both are alive.
    if (alive) {
      person.spouseIds?.forEach((sid) => {
        const spouse = getPerson(sid);
        const wedding = spouse && getWeddingDate(person, spouse);
        if (!spouse || isDeceased(spouse, today) || person.id > spouse.id || !wedding) return;
        const next = nextYearly(wedding, today);
        if (next && within(next.date) && next.years > 0) {
          events.push({
            key: `w-${person.id}-${sid}`, date: next.date, type: 'Ngày cưới', person,
            title: `${next.years} năm ngày cưới`, details: [`Cùng ${shortName(spouse)}`],
            venue: home(person), contact: { name: shortName(person), phone: phoneOf(person) },
          });
        }
      });
    }
  });
  return events.sort((a, b) => a.date.getTime() - b.date.getTime());
};

/** iCalendar file of the listed events, for Google Calendar / iPhone / Outlook. */
const toIcs = (events: UpcomingEvent[]) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  const ymd = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gia pha dong ho//VI', 'CALSCALE:GREGORIAN'];
  events.forEach((e) => {
    const end = new Date(e.date.getTime() + DAY_MS);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.key}-${ymd(e.date)}@gia-pha`,
      `DTSTAMP:${ymd(new Date())}T000000Z`,
      `DTSTART;VALUE=DATE:${ymd(e.date)}`,
      `DTEND;VALUE=DATE:${ymd(end)}`,
      `SUMMARY:${esc(`${e.type}: ${shortName(e.person)} — ${e.title}`)}`,
      `DESCRIPTION:${esc([...e.details, e.venue && `Tại: ${e.venue.name}`].filter(Boolean).join('\n'))}`,
      ...(e.venue?.name ? [`LOCATION:${esc(e.venue.name)}`] : []),
      // Reminder two days before.
      'BEGIN:VALARM', 'TRIGGER:-P2D', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`${e.type} ${shortName(e.person)}`)}`, 'END:VALARM',
      'END:VEVENT',
    );
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
};

const UpcomingEventsView: React.FC<UpcomingEventsViewProps> = ({ peopleList, getPerson, onViewPerson, places, meId, kinship }) => {
  const [rangeDays, setRangeDays] = useState(90);
  const [hidden, setHidden] = useState<Set<EventType>>(new Set());
  const [branch, setBranch] = useState('');
  const [closeOnly, setCloseOnly] = useState(false);
  const today = useMemo(startOfToday, []);
  const horizon = useMemo(() => new Date(today.getTime() + rangeDays * DAY_MS), [today, rangeDays]);
  const branches = useMemo(() => [...new Set(peopleList.map((p) => p.branch).filter(Boolean) as string[])].sort(), [peopleList]);

  const allEvents = useMemo(() => generateEvents(peopleList, getPerson, places, today, horizon), [peopleList, getPerson, places, today, horizon]);
  const isClose = (e: UpcomingEvent) => e.person.id === meId || (kinship?.get(e.person.id)?.distance ?? Infinity) <= CLOSE_KIN_LINKS;
  const inBranch = allEvents.filter((e) => (!branch || e.person.branch === branch) && (!closeOnly || !kinship || isClose(e)));
  const events = inBranch.filter((e) => !hidden.has(e.type));
  const counts = inBranch.reduce<Partial<Record<EventType, number>>>((acc, e) => ({ ...acc, [e.type]: (acc[e.type] ?? 0) + 1 }), {});
  const todayEvents = events.filter((e) => daysUntil(e.date, today) === 0);
  const nextUp = events.filter((e) => daysUntil(e.date, today) > 0).slice(0, 3);

  // Agenda grouped by solar month.
  const months = useMemo(() => {
    const groups = new Map<string, UpcomingEvent[]>();
    events.forEach((e) => {
      const key = `${e.date.getFullYear()}-${String(e.date.getMonth() + 1).padStart(2, '0')}`;
      groups.set(key, [...(groups.get(key) ?? []), e]);
    });
    return [...groups.entries()];
  }, [events]);

  const todayLunar = lunarOf(today);
  const toggleType = (type: EventType) => setHidden((prev) => { const next = new Set(prev); if (next.has(type)) next.delete(type); else next.add(type); return next; });
  /** "ông nội của bạn" next to the name, when the viewer is chosen. */
  const KinNote: React.FC<{ e: UpcomingEvent }> = ({ e }) => {
    if (e.person.id === meId) return <span className="ml-1 text-xs font-semibold text-emerald-700">(bạn)</span>;
    const call = kinship?.get(e.person.id)?.call;
    return call ? <span className="ml-1 text-xs font-semibold text-violet-700">({call.toLowerCase()} của bạn)</span> : null;
  };
  const when = (e: UpcomingEvent) => { const d = daysUntil(e.date, today); return d === 0 ? 'Hôm nay' : d === 1 ? 'Ngày mai' : `Còn ${d} ngày`; };

  const Actions: React.FC<{ e: UpcomingEvent; compact?: boolean }> = ({ e, compact }) => (
    <div className={`flex flex-wrap gap-1.5 ${compact ? '' : 'mt-2'}`}>
      <button onClick={() => onViewPerson(e.person)} className="px-2.5 py-1 rounded-full border text-xs font-semibold hover:bg-gray-50">Hồ sơ</button>
      {e.venue?.location && <a href={directionsUrl(e.venue.location)} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-full border text-xs font-semibold hover:bg-gray-50">Chỉ đường</a>}
      {e.contact?.phone && <a href={telUrl(e.contact.phone)} className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">Gọi {formatPhone(e.contact.phone)}</a>}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Today */}
      <div className="rounded-2xl bg-gradient-to-r from-amber-500 to-red-500 text-white p-5 shadow-md flex flex-wrap items-center gap-4">
        <div>
          <p className="text-sm opacity-90">Hôm nay</p>
          <p className="text-2xl font-bold capitalize">{today.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' })}</p>
          <p className="font-serif italic opacity-90">Âm lịch: {formatLunarDate(todayLunar)}</p>
        </div>
        <div className="ml-auto text-right">
          {todayEvents.length > 0 ? (
            todayEvents.map((e) => <p key={e.key} className="font-semibold">{TYPE_STYLE[e.type].icon} {e.type} {shortName(e.person)}</p>)
          ) : (
            <p className="opacity-90">Không có sự kiện nào hôm nay</p>
          )}
          <p className="text-sm opacity-90 mt-1">{events.length} sự kiện trong {RANGES.find((r) => r.days === rangeDays)?.label.toLowerCase()} tới</p>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white rounded-xl border shadow-xs p-3 flex flex-wrap items-center gap-3">
        <div className="flex gap-1 bg-gray-50 rounded-lg p-1" role="group" aria-label="Khoảng thời gian">
          {RANGES.map((r) => (
            <button key={r.days} onClick={() => setRangeDays(r.days)} className={`px-3 py-1.5 text-sm font-semibold rounded-lg ${rangeDays === r.days ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-100'}`}>{r.label}</button>
          ))}
        </div>
        {kinship && (
          <label className="flex items-center gap-1.5 text-sm font-semibold text-violet-800 bg-violet-50 border border-violet-200 rounded-lg px-2.5 py-1.5" title={`Chỉ người cách bạn tối đa ${CLOSE_KIN_LINKS} bậc`}>
            <input type="checkbox" checked={closeOnly} onChange={(e) => setCloseOnly(e.target.checked)} />
            Họ hàng gần tôi
          </label>
        )}
        {branches.length > 0 && (
          <select value={branch} onChange={(e) => setBranch(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm" aria-label="Lọc theo chi">
            <option value="">Tất cả các chi</option>
            {branches.map((b) => <option key={b}>{b}</option>)}
          </select>
        )}
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(TYPE_STYLE) as EventType[]).filter((t) => counts[t]).map((t) => (
            <button
              key={t}
              onClick={() => toggleType(t)}
              aria-pressed={!hidden.has(t)}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold transition ${hidden.has(t) ? 'bg-white border text-gray-400 line-through' : TYPE_STYLE[t].badge}`}
            >
              {TYPE_STYLE[t].icon} {t} <span className="opacity-60">{counts[t]}</span>
            </button>
          ))}
        </div>
        <button
          onClick={() => downloadFile(toIcs(events), `su_kien_gia_pha_${today.toISOString().slice(0, 10)}.ics`, 'text/calendar;charset=utf-8')}
          disabled={events.length === 0}
          className="md:ml-auto px-3 py-1.5 rounded-lg border text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          title="Tải tệp .ics để thêm vào Google Calendar, iPhone, Outlook (có nhắc trước 2 ngày)"
        >
          📅 Thêm vào lịch điện thoại
        </button>
      </div>

      {events.length === 0 ? (
        <div className="bg-white rounded-xl border p-12 text-center text-gray-500">Không có sự kiện nào trong khoảng thời gian và bộ lọc đã chọn.</div>
      ) : (
        <>
          {/* Next up */}
          {nextUp.length > 0 && (
            <div className="grid md:grid-cols-3 gap-3">
              {nextUp.map((e) => (
                <div key={e.key} className="bg-white rounded-xl border shadow-xs overflow-hidden">
                  <div className={`h-1.5 ${TYPE_STYLE[e.type].bar}`} />
                  <div className="p-4">
                    <div className="flex items-center justify-between">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${TYPE_STYLE[e.type].badge}`}>{TYPE_STYLE[e.type].icon} {e.type}</span>
                      <span className="text-sm font-bold text-gray-800">{when(e)}</span>
                    </div>
                    <div className="flex items-center gap-3 mt-3">
                      <PersonAvatar person={e.person} size="md" />
                      <div className="min-w-0">
                        <p className="font-bold text-gray-900 truncate">{shortName(e.person)}</p>
                        <KinNote e={e} />
                        <p className="text-sm text-gray-600">{e.title}</p>
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-gray-500 capitalize">
                      {e.date.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' })} · {formatLunarDate(lunarOf(e.date), false)} ÂL
                    </p>
                    {e.venue && <p className="text-xs text-gray-500">Tại: {e.venue.name}</p>}
                    <Actions e={e} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Agenda by month */}
          <div className="bg-white rounded-xl border shadow-xs">
            {months.map(([key, list]) => {
              const first = list[0].date;
              return (
                <section key={key}>
                  <h3 className="sticky top-14 md:top-16 z-10 bg-white/95 backdrop-blur border-b px-5 py-2 flex items-baseline gap-2">
                    <span className="font-bold text-gray-800">Tháng {first.getMonth() + 1}/{first.getFullYear()}</span>
                    <span className="text-sm text-gray-400">{list.length} sự kiện</span>
                  </h3>
                  <ul className="divide-y">
                    {list.map((e) => {
                      const lunar = lunarOf(e.date);
                      const d = daysUntil(e.date, today);
                      return (
                        <li key={e.key} className={`flex gap-4 px-5 py-3 ${d === 0 ? 'bg-amber-50' : ''}`}>
                          <div className="w-16 shrink-0 text-center">
                            <p className="text-[11px] uppercase text-gray-400">{e.date.toLocaleDateString('vi-VN', { weekday: 'short' })}</p>
                            <p className="text-2xl font-bold text-gray-800 leading-none tabular-nums">{e.date.getDate()}</p>
                            <p className="text-[11px] text-amber-700 font-serif italic">{lunar.day}/{lunar.month} ÂL</p>
                          </div>
                          <PersonAvatar person={e.person} size="md" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm">
                              <span className={`mr-2 px-1.5 py-0.5 rounded text-[11px] font-semibold ${TYPE_STYLE[e.type].badge}`}>{TYPE_STYLE[e.type].icon} {e.type}</span>
                              <button onClick={() => onViewPerson(e.person)} className="font-semibold text-gray-900 hover:text-blue-700">{shortName(e.person)}</button>
                              <KinNote e={e} />
                              <span className="text-gray-600"> — {e.title}</span>
                            </p>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {[...e.details, e.venue && `Tại ${e.venue.name}`, e.contact && `Liên hệ: ${e.contact.name}`].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                          <div className="hidden sm:flex flex-col items-end gap-1 shrink-0">
                            <span className={`text-xs font-semibold ${d <= 7 ? 'text-red-600' : 'text-gray-500'}`}>{when(e)}</span>
                            <Actions e={e} compact />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

// Memoised: dialogs opening and closing re-render App, not this whole page.
export default memo(UpcomingEventsView);
