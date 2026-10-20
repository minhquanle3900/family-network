import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Gender, People, Person } from '../types';
import { getWeddingDate } from '../utils/marriage';
import { describeLifespan, calculateAge } from '../utils/calculateAge';
import { formatLunarDate } from '../utils/lunarCalendar';
import { dateParts, deathLunarOf, isDateValue } from '../utils/dates';
import { splitNameNote } from '../utils/familyRoles';
import PersonAvatar from './PersonAvatar';
import PersonPicker from './relationship/PersonPicker';

type EventKind = 'birth' | 'wedding' | 'death' | 'reburial' | 'history';
type Scope = 'all' | 'branch' | 'individual';

interface TimelineEvent {
  key: string;
  /** 'YYYY-MM-DD', or 'YYYY-MM' / 'YYYY' when only part of the date is known. */
  date: string;
  /** The date is an estimate. */
  approx?: boolean;
  kind: EventKind;
  people: Person[];
  /** Main sentence, e.g. "chào đời", "kết hôn với". */
  verb: string;
  detail?: string;
}

interface TimelineViewProps {
  peopleList: Person[];
  people: People;
  onViewPerson: (person: Person) => void;
  findRelationship: (id1: string, id2: string) => string;
}

const KIND_STYLE: Record<EventKind, { label: string; dot: string; chip: string; icon: string }> = {
  birth: { label: 'Sinh', dot: 'bg-cyan-500', chip: 'bg-cyan-50 text-cyan-800 border-cyan-200', icon: '✦' },
  wedding: { label: 'Cưới', dot: 'bg-rose-500', chip: 'bg-rose-50 text-rose-800 border-rose-200', icon: '❤' },
  death: { label: 'Mất', dot: 'bg-slate-600', chip: 'bg-slate-100 text-slate-700 border-slate-300', icon: '✝' },
  reburial: { label: 'Cải táng', dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-800 border-amber-200', icon: '⌂' },
  history: { label: 'Mốc lịch sử', dot: 'bg-red-600', chip: 'bg-red-50 text-red-800 border-red-200', icon: '★' },
};

/** National milestones shown for context when "Mốc lịch sử" is on. */
const HISTORY: { date: string; text: string }[] = [
  { date: '1858-09-01', text: 'Liên quân Pháp – Tây Ban Nha nổ súng tấn công Đà Nẵng' },
  { date: '1930-02-03', text: 'Thành lập Đảng Cộng sản Việt Nam' },
  { date: '1945-09-02', text: 'Chủ tịch Hồ Chí Minh đọc Tuyên ngôn Độc lập' },
  { date: '1954-05-07', text: 'Chiến thắng Điện Biên Phủ' },
  { date: '1975-04-30', text: 'Giải phóng miền Nam, thống nhất đất nước' },
  { date: '1986-12-18', text: 'Đại hội VI, khởi xướng Đổi mới' },
];

const shortName = (p: Person) => splitNameNote(p.name).main;
/** Events rendered at first and added each time the end of the list scrolls into view. */
const PAGE_SIZE = 200;
/** Day and month under the year: "15/03", "tháng 03" or nothing when only the year is known. */
const formatDay = (iso: string, approx?: boolean) => {
  const parts = dateParts(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  const text = parts?.day ? `${pad(parts.day)}/${pad(parts.month!)}` : parts?.month ? `tháng ${pad(parts.month)}` : '';
  return approx ? `khoảng${text ? ` ${text}` : ''}` : text;
};
const hasDate = (iso?: string): iso is string => isDateValue(iso);
const ageAt = (p: Person, iso: string) => (p.birthDate ? calculateAge(p.birthDate, iso) : null);

/** Every dated life event in the family, oldest first. */
const buildEvents = (peopleList: Person[], people: People): TimelineEvent[] => {
  const events: TimelineEvent[] = [];
  peopleList.forEach((p) => {
    if (hasDate(p.birthDate)) {
      const parents = [p.fatherId, p.motherId].map((id) => id && people[id]).filter((x): x is Person => !!x);
      events.push({
        key: `b-${p.id}`, date: p.birthDate, approx: p.birthDateApprox, kind: 'birth', people: [p], verb: 'chào đời',
        detail: parents.length > 0 ? `${p.gender === Gender.Female ? 'Con gái' : p.gender === Gender.Male ? 'Con trai' : 'Con'} của ${parents.map(shortName).join(' và ')}` : undefined,
      });
    }
    p.spouseIds?.forEach((sid) => {
      const spouse = people[sid];
      const date = spouse && getWeddingDate(p, spouse);
      if (!spouse || !hasDate(date) || p.id > sid) return;
      const ages = [ageAt(p, date), ageAt(spouse, date)];
      events.push({
        key: `w-${p.id}-${sid}`, date, kind: 'wedding', people: [p, spouse], verb: 'kết hôn với',
        detail: ages.every((a) => a !== null) ? `Lúc ${ages[0]} và ${ages[1]} tuổi` : undefined,
      });
    });
    if (hasDate(p.deathDate)) {
      const lunar = deathLunarOf(p);
      events.push({
        key: `d-${p.id}`, date: p.deathDate, approx: p.deathDateApprox, kind: 'death', people: [p], verb: 'qua đời',
        detail: [describeLifespan(p), lunar && `ngày ${formatLunarDate(lunar)} âm lịch`].filter(Boolean).join(' · '),
      });
    }
    if (hasDate(p.burial?.reburialDate)) {
      events.push({ key: `r-${p.id}`, date: p.burial!.reburialDate!, kind: 'reburial', people: [p], verb: 'được cải táng', detail: p.burial?.plot });
    }
  });
  return events.sort((a, b) => a.date.localeCompare(b.date));
};

const TimelineView: React.FC<TimelineViewProps> = ({ peopleList, people, onViewPerson, findRelationship }) => {
  const [scope, setScope] = useState<Scope>('all');
  const [branch, setBranch] = useState<string>('');
  const [focusPerson, setFocusPerson] = useState<Person | null>(null);
  const [kinds, setKinds] = useState<Set<EventKind>>(new Set(['birth', 'wedding', 'death', 'reburial']));
  const decadeRefs = useRef<Record<number, HTMLElement | null>>({});

  const branches = useMemo(() => [...new Set(peopleList.map((p) => p.branch).filter(Boolean) as string[])].sort(), [peopleList]);
  const allEvents = useMemo(() => buildEvents(peopleList, people), [peopleList, people]);

  /** Close family of the focused person, with how each relates to them. */
  const circle = useMemo(() => {
    if (!focusPerson) return null;
    const ids = new Map<string, string>([[focusPerson.id, 'Bản thân']]);
    const add = (p?: Person) => { if (p && !ids.has(p.id)) ids.set(p.id, findRelationship(p.id, focusPerson.id)); };
    [focusPerson.fatherId, focusPerson.motherId, focusPerson.adoptiveFatherId, focusPerson.adoptiveMotherId].forEach((id) => add(id ? people[id] : undefined));
    focusPerson.spouseIds?.forEach((id) => add(people[id]));
    peopleList.forEach((c) => {
      if ([c.fatherId, c.motherId, c.adoptiveFatherId, c.adoptiveMotherId].includes(focusPerson.id)) {
        add(c);
        peopleList.forEach((g) => { if ([g.fatherId, g.motherId].includes(c.id)) add(g); });
      }
    });
    return ids;
  }, [focusPerson, people, peopleList, findRelationship]);

  const scoped = useMemo(() => allEvents.filter((e) => {
    if (scope === 'branch' && branch) return e.people.some((p) => p.branch === branch);
    if (scope === 'individual') return !!circle && e.people.some((p) => circle.has(p.id));
    return true;
  }), [allEvents, scope, branch, circle]);

  const counts = useMemo(() => {
    const c: Record<EventKind, number> = { birth: 0, wedding: 0, death: 0, reburial: 0, history: HISTORY.length };
    scoped.forEach((e) => { c[e.kind]++; });
    return c;
  }, [scoped]);

  const visible = useMemo(() => {
    const list = scoped.filter((e) => kinds.has(e.kind));
    if (kinds.has('history') && list.length > 0) {
      const dates = list.map((e) => e.date).sort();
      const [from, to] = [dates[0], dates[dates.length - 1]];
      HISTORY.filter((h) => h.date >= from && h.date <= to).forEach((h) => list.push({ key: `h-${h.date}`, date: h.date, kind: 'history', people: [], verb: h.text }));
    }
    // Newest first: the most recent events at the top.
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [scoped, kinds]);

  const byDecade = useMemo(() => {
    const groups = new Map<number, TimelineEvent[]>();
    visible.forEach((e) => {
      const decade = Math.floor(Number(e.date.slice(0, 4)) / 10) * 10;
      const group = groups.get(decade);
      if (group) group.push(e); else groups.set(decade, [e]);
    });
    return [...groups.entries()];
  }, [visible]);

  // A long family history renders in pages; jumping to a decade loads everything up to it.
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [scrollTo, setScrollTo] = useState<number | null>(null);
  useEffect(() => setLimit(PAGE_SIZE), [scope, branch, focusPerson, kinds]);
  const shownDecades = useMemo(() => {
    let left = limit;
    return byDecade.map(([decade, list]) => {
      const part = list.slice(0, Math.max(0, left));
      left -= part.length;
      return { decade, list: part, total: list.filter((e) => e.kind !== 'history').length };
    }).filter((d) => d.list.length > 0);
  }, [byDecade, limit]);
  const hasMore = limit < visible.length;
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = moreRef.current;
    if (!hasMore || !target || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setLimit((l) => l + PAGE_SIZE);
    }, { rootMargin: '800px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, limit]);
  useEffect(() => {
    if (scrollTo === null) return;
    decadeRefs.current[scrollTo]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setScrollTo(null);
  }, [scrollTo, shownDecades]);
  const goToDecade = (decade: number) => {
    // Events are newest first: everything up to the end of that decade must be rendered.
    let upTo = 0;
    for (const [d, list] of byDecade) { upTo += list.length; if (d === decade) break; }
    if (upTo > limit) setLimit(upTo + PAGE_SIZE);
    setScrollTo(decade);
  };
  const maxPerDecade = Math.max(1, ...byDecade.map(([, list]) => list.filter((e) => e.kind !== 'history').length));

  const toggleKind = (kind: EventKind) => setKinds((prev) => {
    const next = new Set(prev);
    if (next.has(kind)) next.delete(kind); else next.add(kind);
    return next;
  });

  const scopeButton = (value: Scope, label: string) => (
    <button
      onClick={() => setScope(value)}
      className={`px-3 py-1.5 text-sm font-semibold rounded-lg ${scope === value ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
    >{label}</button>
  );

  const NameLink: React.FC<{ p: Person }> = ({ p }) => (
    <button onClick={() => onViewPerson(p)} className="font-semibold text-gray-900 hover:text-blue-700 hover:underline">{shortName(p)}</button>
  );

  const years = visible.filter((e) => e.kind !== 'history').map((e) => Number(e.date.slice(0, 4)));

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="bg-white rounded-xl border shadow-xs p-3 flex flex-wrap items-center gap-3">
        <div className="flex gap-1 bg-gray-50 rounded-lg p-1">
          {scopeButton('all', 'Toàn tộc')}
          {scopeButton('branch', 'Theo chi')}
          {scopeButton('individual', 'Một người')}
        </div>
        {scope === 'branch' && (
          <select value={branch} onChange={(e) => setBranch(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm" aria-label="Chọn chi">
            <option value="">Chọn chi…</option>
            {branches.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        )}
        {scope === 'individual' && (
          focusPerson ? (
            <span className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full bg-blue-50 border border-blue-200 text-sm">
              <PersonAvatar person={focusPerson} size="sm" className="w-7! h-7!" />
              <b>{shortName(focusPerson)}</b> và gia đình gần
              <button onClick={() => setFocusPerson(null)} className="ml-1 text-gray-500 hover:text-gray-800" aria-label="Bỏ chọn">✕</button>
            </span>
          ) : (
            <div className="w-72"><PersonPicker people={peopleList} onPick={setFocusPerson} placeholder="Chọn một người…" /></div>
          )
        )}
        <div className="flex flex-wrap gap-1.5 md:ml-auto">
          {(Object.keys(KIND_STYLE) as EventKind[]).map((kind) => (
            <button
              key={kind}
              onClick={() => toggleKind(kind)}
              aria-pressed={kinds.has(kind)}
              className={`px-2.5 py-1 rounded-full border text-xs font-semibold transition ${kinds.has(kind) ? KIND_STYLE[kind].chip : 'bg-white text-gray-400 border-gray-200 line-through'}`}
            >
              {KIND_STYLE[kind].icon} {KIND_STYLE[kind].label} <span className="opacity-60">{counts[kind]}</span>
            </button>
          ))}
        </div>
      </div>

      {byDecade.length === 0 ? (
        <div className="bg-white rounded-xl border p-12 text-center text-gray-500">
          {scope === 'individual' && !focusPerson ? 'Chọn một người để xem các sự kiện của họ và gia đình gần.'
            : scope === 'branch' && !branch ? 'Chọn một chi để xem dòng thời gian của chi đó.'
            : 'Không có sự kiện nào có ngày tháng đầy đủ phù hợp với bộ lọc.'}
        </div>
      ) : (
        <>
          {/* Summary and decade navigator: bar height = number of events in that decade. */}
          <div className="bg-white rounded-xl border shadow-xs p-4">
            <p className="text-sm text-gray-600">
              <b className="text-gray-900">{visible.filter((e) => e.kind !== 'history').length}</b> sự kiện
              {years.length > 0 && <> · từ năm <b>{Math.min(...years)}</b> đến <b>{Math.max(...years)}</b> ({Math.max(...years) - Math.min(...years)} năm)</>}
            </p>
            <div className="mt-3 flex items-end gap-1 overflow-x-auto pb-1">
              {/* The decade bars read left to right in time, while the list below runs newest first. */}
              {[...byDecade].reverse().map(([decade, list]) => {
                const n = list.filter((e) => e.kind !== 'history').length;
                return (
                  <button
                    key={decade}
                    onClick={() => goToDecade(decade)}
                    className="group flex flex-col items-center gap-1 min-w-[42px]"
                    title={`Thập niên ${decade}: ${n} sự kiện`}
                  >
                    <span className="w-6 rounded-t bg-blue-200 group-hover:bg-blue-500 transition" style={{ height: `${8 + (n / maxPerDecade) * 40}px` }} />
                    <span className="text-[11px] text-gray-500 group-hover:text-blue-700">{decade}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Timeline */}
          <div className="bg-white rounded-xl border shadow-xs">
            {shownDecades.map(({ decade, list, total }) => (
              <section key={decade} ref={(el) => { decadeRefs.current[decade] = el; }} className="scroll-mt-24">
                <h3 className="sticky top-14 md:top-16 z-10 bg-white/95 backdrop-blur border-b px-5 py-2 text-sm font-bold text-gray-700">
                  Thập niên {decade}
                  <span className="ml-2 font-normal text-gray-400">{total} sự kiện</span>
                </h3>
                <ol className="relative px-5 py-3">
                  <span className="absolute left-[128px] top-0 bottom-0 w-px bg-gray-200" aria-hidden="true" />
                  {list.map((e) => {
                    const style = KIND_STYLE[e.kind];
                    const own = scope === 'individual' && focusPerson && e.people.some((p) => p.id === focusPerson.id);
                    const relation = scope === 'individual' && circle && e.people.map((p) => circle.get(p.id)).find(Boolean);
                    return (
                      <li key={e.key} className="relative grid grid-cols-[96px_1fr] gap-x-6 py-2">
                        <div className="text-right">
                          <p className="text-base font-bold text-gray-800 tabular-nums leading-tight">{e.date.slice(0, 4)}</p>
                          <p className="text-xs text-gray-400 tabular-nums">{formatDay(e.date, e.approx)}</p>
                        </div>
                        <span className={`absolute left-[102px] top-4 w-3 h-3 rounded-full ring-4 ring-white z-[1] ${style.dot}`} aria-hidden="true" />
                        {e.kind === 'history' ? (
                          <div className="rounded-lg border border-dashed border-red-200 bg-red-50/50 px-3 py-2 text-sm text-red-900">
                            <span className="text-xs font-semibold uppercase tracking-wide text-red-500 mr-2">{style.icon} Lịch sử</span>{e.verb}
                          </div>
                        ) : (
                          <div className={`rounded-lg border px-3 py-2 flex items-center gap-3 ${own ? 'border-blue-300 bg-blue-50/40' : 'border-gray-100 hover:border-gray-300'} transition`}>
                            <div className="flex -space-x-3 shrink-0">
                              {e.people.map((p) => <PersonAvatar key={p.id} person={p} size="md" ring />)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm text-gray-700">
                                <NameLink p={e.people[0]} /> {e.verb} {e.people[1] && <NameLink p={e.people[1]} />}
                              </p>
                              {e.detail && <p className="font-serif italic text-xs text-gray-500">{e.detail}</p>}
                            </div>
                            <div className="hidden sm:flex flex-col items-end gap-1 shrink-0">
                              <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${style.chip}`}>{style.icon} {style.label}</span>
                              {relation && relation !== 'Bản thân' && <span className="text-[11px] text-blue-700">{relation}</span>}
                              {!relation && e.people[0].branch && <span className="text-[11px] text-indigo-600">{e.people[0].branch}</span>}
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
            {hasMore && (
              <div ref={moreRef} className="py-4 text-center text-sm text-gray-500 border-t">
                Đang hiện {limit} / {visible.length} sự kiện ·{' '}
                <button onClick={() => setLimit((l) => l + PAGE_SIZE)} className="font-semibold text-blue-600 hover:underline">Hiện thêm</button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

// Memoised: dialogs opening and closing re-render App, not this whole page.
export default memo(TimelineView);
