import React, { memo, useMemo, useState } from 'react';
import { Gender, Person, Places } from '../types';
import { calculateAge, describeLifespan } from '../utils/calculateAge';
import { dateYear, isDeceased } from '../utils/dates';
import { getWeddingDate } from '../utils/marriage';
import { resolveGraveLocation } from '../utils/geo';
import { splitNameNote } from '../utils/familyRoles';
import PersonAvatar from './PersonAvatar';

interface DashboardViewProps {
  peopleList: Person[];
  getPerson: (id: string | undefined) => Person | undefined;
  onViewPerson: (person: Person) => void;
  rootId: string | null;
  generations: Map<string, number>;
  places: Places;
  roles: Record<string, string>;
}

/*
 * Colours (validated with the dataviz palette checker against the light surface):
 * - one series / magnitude: blue #2a78d6, meter track #cde2fb (same ramp)
 * - living vs deceased is an emphasis pair: blue + neutral gray, always with legend and labels
 * - men / women: blue #2a78d6 + magenta #e87ba4 (CVD ΔE 13); magenta is < 3:1 on white,
 *   so its value is always printed beside it.
 */
const C = {
  primary: '#2a78d6',
  track: '#cde2fb',
  muted: '#b8b5ad',
  female: '#e87ba4',
};

const shortName = (p: Person) => splitNameNote(p.name).main;

/** Hover tooltip shared by the charts: follows the mark being hovered. */
const useTooltip = () => {
  const [tip, setTip] = useState<{ x: number; y: number; title: string; lines: string[] } | null>(null);
  const bind = (title: string, lines: string[]) => ({
    onMouseEnter: (e: React.MouseEvent) => setTip({ x: e.clientX, y: e.clientY, title, lines }),
    onMouseMove: (e: React.MouseEvent) => setTip((t) => (t ? { ...t, x: e.clientX, y: e.clientY } : t)),
    onMouseLeave: () => setTip(null),
    onFocus: (e: React.FocusEvent) => { const r = (e.target as HTMLElement).getBoundingClientRect(); setTip({ x: r.right, y: r.top, title, lines }); },
    onBlur: () => setTip(null),
    tabIndex: 0,
  });
  const node = tip && (
    <div className="fixed z-50 pointer-events-none rounded-lg bg-white shadow-lg border px-3 py-2 text-xs" style={{ left: tip.x + 14, top: tip.y + 14 }} role="tooltip">
      <p className="font-semibold text-gray-900">{tip.title}</p>
      {tip.lines.map((l) => <p key={l} className="text-gray-600 tabular-nums">{l}</p>)}
    </div>
  );
  return { bind, node };
};

const Card: React.FC<{ title: string; subtitle?: string; className?: string; action?: React.ReactNode; children: React.ReactNode }> = ({ title, subtitle, className = '', action, children }) => (
  <section className={`bg-white rounded-2xl border shadow-xs p-5 ${className}`}>
    <div className="flex items-start justify-between gap-2 mb-4">
      <div>
        <h3 className="font-bold text-gray-900">{title}</h3>
        {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

const StatTile: React.FC<{ label: string; value: React.ReactNode; detail?: React.ReactNode }> = ({ label, value, detail }) => (
  <div className="bg-white rounded-2xl border shadow-xs p-4">
    <p className="text-xs font-semibold text-gray-500">{label}</p>
    <p className="mt-1 text-3xl font-bold text-gray-900 tabular-nums leading-none">{value}</p>
    {detail && <p className="mt-1.5 text-xs text-gray-500">{detail}</p>}
  </div>
);

/** "Show the numbers" disclosure: every chart has a table view. */
const DataTable: React.FC<{ head: string[]; rows: (string | number)[][] }> = ({ head, rows }) => (
  <details className="mt-3 text-xs text-gray-600">
    <summary className="cursor-pointer select-none font-semibold text-gray-500 hover:text-gray-800">Xem số liệu</summary>
    <table className="mt-2 w-full">
      <thead><tr>{head.map((h) => <th key={h} className="text-left font-semibold py-1 pr-2 border-b">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="py-1 pr-2 border-b border-gray-100 tabular-nums">{c}</td>)}</tr>)}</tbody>
    </table>
  </details>
);

const LegendItem: React.FC<{ color: string; label: string }> = ({ color, label }) => (
  <span className="inline-flex items-center gap-1.5 text-xs text-gray-600"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} />{label}</span>
);

const DashboardView: React.FC<DashboardViewProps> = ({ peopleList, getPerson, onViewPerson, generations, places, roles }) => {
  const { bind, node: tooltip } = useTooltip();

  const stats = useMemo(() => {
    const living = peopleList.filter((p) => !isDeceased(p));
    const deceased = peopleList.filter((p) => isDeceased(p));
    // Only deaths with a date give an age; "đã mất" without one would count up to today.
    const lifespans = deceased.filter((p) => p.deathDate).map((p) => ({ p, age: calculateAge(p.birthDate, p.deathDate) })).filter((x): x is { p: Person; age: number } => x.age !== null);
    const avgLifespan = lifespans.length ? Math.round(lifespans.reduce((s, x) => s + x.age, 0) / lifespans.length) : null;

    // Members per generation, split living / deceased.
    const genRows = new Map<number, { living: number; deceased: number }>();
    peopleList.forEach((p) => {
      const g = generations.get(p.id);
      if (!g) return;
      const row = genRows.get(g) ?? { living: 0, deceased: 0 };
      if (isDeceased(p)) row.deceased++; else row.living++;
      genRows.set(g, row);
    });
    const byGeneration = [...genRows.entries()].sort(([a], [b]) => a - b);

    const branchCounts = new Map<string, number>();
    peopleList.forEach((p) => { if (p.branch) branchCounts.set(p.branch, (branchCounts.get(p.branch) ?? 0) + 1); });
    const byBranch = [...branchCounts.entries()].sort((a, b) => b[1] - a[1]);

    const births = new Map<number, number>();
    peopleList.forEach((p) => { const y = dateYear(p.birthDate); if (y) births.set(Math.floor(y / 10) * 10, (births.get(Math.floor(y / 10) * 10) ?? 0) + 1); });
    const decades = births.size ? (() => { const keys = [...births.keys()]; const out: [number, number][] = []; for (let d = Math.min(...keys); d <= Math.max(...keys); d += 10) out.push([d, births.get(d) ?? 0]); return out; })() : [];

    const BANDS: [string, number, number][] = [['Dưới 40', 0, 39], ['40–59', 40, 59], ['60–69', 60, 69], ['70–79', 70, 79], ['80–89', 80, 89], ['Từ 90', 90, 200]];
    const lifespanBands = BANDS.map(([label, lo, hi]) => [label, lifespans.filter((x) => x.age >= lo && x.age <= hi).length] as [string, number]);

    const males = peopleList.filter((p) => p.gender === Gender.Male).length;
    const females = peopleList.filter((p) => p.gender === Gender.Female).length;

    const oldestLiving = [...living].filter((p) => p.birthDate).sort((a, b) => a.birthDate!.localeCompare(b.birthDate!))[0];
    const longestLived = [...lifespans].sort((a, b) => b.age - a.age)[0];
    const couples: { a: Person; b: Person; years: number }[] = [];
    peopleList.forEach((p) => p.spouseIds?.forEach((sid) => {
      const s = getPerson(sid);
      const w = s && getWeddingDate(p, s);
      if (!s || !w || p.id > sid) return;
      if ([p, s].some((x) => isDeceased(x) && !x.deathDate)) return; // the marriage's end is unknown
      const end = [p.deathDate, s.deathDate].filter(Boolean).sort()[0];
      const yearsTogether = calculateAge(w, end);
      if (yearsTogether !== null) couples.push({ a: p, b: s, years: yearsTogether });
    }));
    const longestMarriage = couples.sort((x, y) => y.years - x.years)[0];
    const youngest = [...peopleList].filter((p) => p.birthDate).sort((a, b) => b.birthDate!.localeCompare(a.birthDate!))[0];

    const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
    const completeness = [
      { label: 'Có ngày sinh', done: peopleList.filter((p) => p.birthDate).length, total: peopleList.length },
      { label: 'Có ảnh', done: peopleList.filter((p) => p.photoUrl).length, total: peopleList.length },
      { label: 'Có cha hoặc mẹ', done: peopleList.filter((p) => p.fatherId || p.motherId || p.adoptiveFatherId || p.adoptiveMotherId).length, total: peopleList.length },
      { label: 'Người mất có vị trí mộ', done: deceased.filter((p) => resolveGraveLocation(p, places)).length, total: deceased.length },
      { label: 'Người mất có nơi thờ', done: deceased.filter((p) => p.worship?.placeId).length, total: deceased.length },
      { label: 'Người sống có liên hệ', done: living.filter((p) => p.contact?.phones?.length || p.contact?.socials?.length).length, total: living.length },
      { label: 'Người sống có địa chỉ', done: living.filter((p) => p.homes?.length).length, total: living.length },
    ].map((c) => ({ ...c, pct: pct(c.done, c.total) }));

    const names = new Map<string, number>();
    peopleList.forEach((p) => {
      const given = shortName(p).trim().split(/\s+/).filter((w) => !/^\d+$/.test(w)).pop();
      if (given) names.set(given, (names.get(given) ?? 0) + 1);
    });
    const topNames = [...names.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);

    return {
      total: peopleList.length, living: living.length, deceased: deceased.length, avgLifespan, lifespanCount: lifespans.length,
      generationCount: byGeneration.length ? byGeneration[byGeneration.length - 1][0] : 0,
      byGeneration, byBranch, decades, lifespanBands, males, females,
      oldestLiving, longestLived, longestMarriage, youngest, completeness, topNames,
      overallCompleteness: Math.round(completeness.reduce((s, c) => s + c.pct, 0) / completeness.length),
    };
  }, [peopleList, getPerson, generations, places]);

  if (peopleList.length === 0) {
    return <div className="bg-white rounded-xl border p-12 text-center text-gray-500">Chưa có dữ liệu để thống kê.</div>;
  }

  const maxGen = Math.max(1, ...stats.byGeneration.map(([, r]) => r.living + r.deceased));
  const maxBranch = Math.max(1, ...stats.byBranch.map(([, n]) => n));
  const maxDecade = Math.max(1, ...stats.decades.map(([, n]) => n));
  const maxBand = Math.max(1, ...stats.lifespanBands.map(([, n]) => n));
  const peakDecade = stats.decades.reduce((best, d) => (d[1] > best[1] ? d : best), [0, 0] as [number, number]);

  const Highlight: React.FC<{ label: string; person?: Person; detail?: string; extra?: React.ReactNode }> = ({ label, person, detail, extra }) => (
    <button onClick={() => person && onViewPerson(person)} disabled={!person} className="flex items-center gap-3 w-full text-left rounded-xl border px-3 py-2.5 hover:border-blue-300 hover:bg-blue-50/40 disabled:hover:bg-transparent disabled:hover:border-gray-200">
      {person ? <PersonAvatar person={person} size="md" /> : <span className="w-12 h-12 rounded-full bg-gray-100" />}
      <span className="min-w-0">
        <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-400">{label}</span>
        <span className="block font-semibold text-gray-900 truncate">{person ? shortName(person) : 'Chưa có dữ liệu'}{extra}</span>
        {detail && <span className="block text-xs text-gray-500">{detail}</span>}
      </span>
    </button>
  );

  return (
    <div className="space-y-4">
      {tooltip}

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatTile label="Thành viên" value={stats.total} detail={<>{stats.living} còn sống · {stats.deceased} đã mất</>} />
        <StatTile label="Số đời" value={stats.generationCount} detail="Tính từ đời thủy tổ" />
        <StatTile label="Số chi" value={stats.byBranch.length} detail={stats.byBranch[0] ? `Đông nhất: ${stats.byBranch[0][0]}` : undefined} />
        <StatTile label="Tuổi thọ trung bình" value={stats.avgLifespan ?? '—'} detail={`Dựa trên ${stats.lifespanCount} người có năm sinh và năm mất`} />
        <StatTile
          label="Độ đầy đủ dữ liệu"
          value={<>{stats.overallCompleteness}<span className="text-lg">%</span></>}
          detail={<span className="block mt-1 h-1.5 rounded-full" style={{ background: C.track }}><span className="block h-1.5 rounded-full" style={{ width: `${stats.overallCompleteness}%`, background: C.primary }} /></span>}
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        {/* Members per generation: stacked bars, living emphasised against deceased. */}
        <Card title="Thành viên theo đời" subtitle="Mỗi đời gồm cả con cháu và người kết hôn vào họ" className="lg:col-span-2"
          action={<div className="flex gap-3"><LegendItem color={C.primary} label="Còn sống" /><LegendItem color={C.muted} label="Đã mất" /></div>}>
          <div className="space-y-2.5">
            {stats.byGeneration.map(([g, r]) => {
              const total = r.living + r.deceased;
              return (
                <div key={g} className="flex items-center gap-3" {...bind(`Đời thứ ${g}`, [`${total} người`, `${r.living} còn sống · ${r.deceased} đã mất`])}>
                  <span className="w-14 shrink-0 text-xs font-semibold text-gray-600">Đời {g}</span>
                  <div className="flex-1 flex items-center h-5">
                    <div className="flex h-5 gap-[2px]" style={{ width: `${(total / maxGen) * 100}%` }}>
                      {r.deceased > 0 && <span className="h-full rounded-l-none first:rounded-l-sm" style={{ flex: r.deceased, background: C.muted, borderRadius: r.living === 0 ? '2px 4px 4px 2px' : '2px 0 0 2px' }} />}
                      {r.living > 0 && <span className="h-full" style={{ flex: r.living, background: C.primary, borderRadius: r.deceased === 0 ? '2px 4px 4px 2px' : '0 4px 4px 0' }} />}
                    </div>
                    <span className="ml-2 text-xs font-semibold text-gray-700 tabular-nums">{total}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <DataTable head={['Đời', 'Còn sống', 'Đã mất', 'Tổng']} rows={stats.byGeneration.map(([g, r]) => [g, r.living, r.deceased, r.living + r.deceased])} />
        </Card>

        {/* Men / women */}
        <Card title="Giới tính" subtitle={`${stats.males + stats.females} người có ghi giới tính`}>
          <div className="flex h-6 gap-[2px] rounded overflow-hidden" {...bind('Giới tính', [`Nam: ${stats.males}`, `Nữ: ${stats.females}`])}>
            <span style={{ flex: stats.males || 0.0001, background: C.primary }} className="rounded-l" />
            <span style={{ flex: stats.females || 0.0001, background: C.female }} className="rounded-r" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: C.primary }} /><span className="text-gray-600">Nam</span><b className="ml-auto tabular-nums">{stats.males}</b></div>
            <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: C.female }} /><span className="text-gray-600">Nữ</span><b className="ml-auto tabular-nums">{stats.females}</b></div>
          </div>
          <h4 className="mt-6 mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Tên đặt nhiều nhất</h4>
          <ol className="space-y-1.5">
            {stats.topNames.map(([name, n]) => (
              <li key={name} className="flex items-center gap-2 text-sm">
                <span className="w-20 truncate text-gray-700">{name}</span>
                <span className="flex-1 h-2 rounded-full" style={{ background: C.track }}><span className="block h-2 rounded-full" style={{ width: `${(n / stats.topNames[0][1]) * 100}%`, background: C.primary }} /></span>
                <span className="w-6 text-right tabular-nums text-xs text-gray-600">{n}</span>
              </li>
            ))}
          </ol>
        </Card>

        {/* Births per decade */}
        <Card title="Số người sinh theo thập niên" subtitle={peakDecade[1] ? `Nhiều nhất: thập niên ${peakDecade[0]} (${peakDecade[1]} người)` : undefined} className="lg:col-span-2">
          <div className="flex items-end gap-[2px] h-40 border-b border-gray-200 overflow-x-auto">
            {stats.decades.map(([d, n]) => (
              <div key={d} className="flex-1 min-w-[22px] h-full flex flex-col justify-end items-center" {...bind(`Thập niên ${d}`, [`${n} người sinh ra`])}>
                {n === peakDecade[1] && n > 0 && <span className="text-[11px] font-semibold text-gray-700 mb-0.5 tabular-nums">{n}</span>}
                <span className="w-full max-w-6 rounded-t" style={{ height: `${(n / maxDecade) * 85}%`, background: n ? C.primary : 'transparent', minHeight: n ? 3 : 0 }} />
              </div>
            ))}
          </div>
          <div className="flex gap-[2px] mt-1 overflow-x-auto">
            {stats.decades.map(([d], i) => <span key={d} className="flex-1 min-w-[22px] text-center text-[10px] text-gray-400">{i % 2 === 0 ? d : ''}</span>)}
          </div>
          <DataTable head={['Thập niên', 'Số người sinh']} rows={stats.decades.map(([d, n]) => [d, n])} />
        </Card>

        {/* Lifespan distribution */}
        <Card title="Tuổi thọ người đã mất" subtitle={stats.avgLifespan ? `Trung bình ${stats.avgLifespan} tuổi` : 'Chưa đủ ngày sinh / ngày mất'}>
          <div className="space-y-2">
            {stats.lifespanBands.map(([label, n]) => (
              <div key={label} className="flex items-center gap-3" {...bind(`Hưởng thọ ${label.toLowerCase()} tuổi`, [`${n} người`])}>
                <span className="w-14 shrink-0 text-xs text-gray-600">{label}</span>
                <div className="flex-1 flex items-center h-4">
                  <span className="h-4" style={{ width: `${(n / maxBand) * 100}%`, background: C.primary, borderRadius: '2px 4px 4px 2px', minWidth: n ? 3 : 0 }} />
                  <span className="ml-2 text-xs text-gray-700 tabular-nums">{n}</span>
                </div>
              </div>
            ))}
          </div>
          <DataTable head={['Nhóm tuổi', 'Số người']} rows={stats.lifespanBands} />
        </Card>

        {/* Branches */}
        {stats.byBranch.length > 0 && (
          <Card title="Thành viên theo chi" subtitle="Số người ghi thuộc mỗi chi, kể cả dâu rể">
            <div className="space-y-2.5">
              {stats.byBranch.map(([b, n]) => (
                <div key={b} className="flex items-center gap-3" {...bind(b, [`${n} người`, `${Math.round((n / stats.total) * 100)}% gia phả`])}>
                  <span className="w-16 shrink-0 text-xs font-semibold text-gray-600 truncate">{b}</span>
                  <div className="flex-1 flex items-center h-5">
                    <span className="h-5" style={{ width: `${(n / maxBranch) * 100}%`, background: C.primary, borderRadius: '2px 4px 4px 2px' }} />
                    <span className="ml-2 text-xs font-semibold text-gray-700 tabular-nums">{n}</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Notable people */}
        <Card title="Nổi bật" subtitle="Bấm để mở hồ sơ" className={stats.byBranch.length > 0 ? '' : 'lg:col-span-1'}>
          <div className="space-y-2">
            <Highlight label="Cao tuổi nhất (còn sống)" person={stats.oldestLiving} detail={stats.oldestLiving ? describeLifespan(stats.oldestLiving) ?? undefined : undefined} />
            <Highlight label="Thọ nhất" person={stats.longestLived?.p} detail={stats.longestLived ? `Thọ ${stats.longestLived.age} tuổi` : undefined} />
            <Highlight label="Nhỏ tuổi nhất" person={stats.youngest} detail={stats.youngest ? `${roles[stats.youngest.id] ?? ''} · sinh ${stats.youngest.birthDate?.slice(0, 4)}` : undefined} />
            <Highlight
              label="Gắn bó lâu nhất"
              person={stats.longestMarriage?.a}
              extra={stats.longestMarriage && <span className="font-normal text-gray-500"> & {shortName(stats.longestMarriage.b)}</span>}
              detail={stats.longestMarriage ? `${stats.longestMarriage.years} năm bên nhau` : undefined}
            />
          </div>
        </Card>

        {/* Data completeness: meters on the same ramp. */}
        <Card title="Độ đầy đủ của gia phả" subtitle="Những phần nên bổ sung thêm">
          <div className="space-y-3">
            {stats.completeness.map((c) => (
              <div key={c.label} {...bind(c.label, [`${c.done}/${c.total} người (${c.pct}%)`])}>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-600">{c.label}</span>
                  <span className="font-semibold text-gray-800 tabular-nums">{c.done}/{c.total}</span>
                </div>
                <span className="mt-1 block h-2 rounded-full" style={{ background: C.track }}>
                  <span className="block h-2 rounded-full" style={{ width: `${c.pct}%`, background: C.primary }} />
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

// Memoised: dialogs opening and closing re-render App, not this whole page.
export default memo(DashboardView);
