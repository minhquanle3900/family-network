import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useReadOnly } from './family/access';
import { Gender, Person } from '../types';
import PersonAvatar from './PersonAvatar';
import PencilIcon from './icons/PencilIcon';
import TrashIcon from './icons/TrashIcon';
import { describeLifespan } from '../utils/calculateAge';
import { formatLunarDate } from '../utils/lunarCalendar';
import { deathLunarOf, formatDate, isDeceased, lifeYears } from '../utils/dates';
import { nameAnnotation, splitNameNote } from '../utils/familyRoles';
import { formatPhone, telUrl } from '../utils/contact';
import { downloadFile } from '../utils/backup';
import { Kin, KIN_GROUPS, KinGroup } from '../utils/kinship';

interface ListViewProps {
  peopleList: Person[];
  getPerson: (id: string | undefined) => Person | undefined;
  onView: (person: Person) => void;
  onEdit: (person: Person) => void;
  onDelete: (id: string) => void;
  /** Position in the family (vai vế) of each person. */
  roles: Record<string, string>;
  /** Generation of each person from the founder (1 = founder). */
  generations: Map<string, number>;
  /** The viewer and everyone relative to them: adds "Bạn gọi" and the "Gần tôi" sort and grouping. */
  meId?: string | null;
  kinship?: Map<string, Kin> | null;
}

type Status = 'all' | 'living' | 'deceased';
type SortKey = 'generation' | 'name' | 'birth' | 'branch' | 'kin';
type GroupBy = 'none' | 'generation' | 'branch' | 'kin';
type Layout = 'table' | 'cards';

const fold = (s?: string) => (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
const years = (p: Person) => lifeYears(p) || '?';
const shortName = (p: Person) => splitNameNote(p.name).main;

/** Rows rendered at first and added each time the end of the list scrolls into view. */
const PAGE_SIZE = 150;

const SORTS: Record<SortKey, string> = { generation: 'Theo đời', name: 'Theo tên', birth: 'Theo năm sinh', branch: 'Theo chi', kin: 'Gần tôi nhất' };
const KIN_ORDER = KIN_GROUPS.map((g) => g.key);

/** Name used for alphabetical order: Vietnamese names sort by the given name (last word). */
const givenName = (p: Person) => fold(shortName(p).split(/\s+/).pop());

const ListView: React.FC<ListViewProps> = ({ peopleList, getPerson, onView, onEdit, onDelete, roles, generations, meId, kinship }) => {
  const readOnly = useReadOnly();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Status>('all');
  const [branch, setBranch] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [sortKey, setSortKey] = useState<SortKey>('generation');
  const [groupBy, setGroupBy] = useState<GroupBy>('generation');
  const [layout, setLayout] = useState<Layout>(() => (typeof window !== 'undefined' && window.innerWidth < 1024 ? 'cards' : 'table'));

  const branches = useMemo(() => [...new Set(peopleList.map((p) => p.branch).filter(Boolean) as string[])].sort(), [peopleList]);
  const gen = (p: Person) => generations.get(p.id) ?? 99;
  const distance = (p: Person) => (p.id === meId ? -1 : kinship?.get(p.id)?.distance ?? 999);

  const filtered = useMemo(() => {
    const q = fold(query.trim());
    return peopleList.filter((p) =>
      (!q || fold(p.name).includes(q) || fold(roles[p.id]).includes(q) || fold(p.bio).includes(q))
      && (status === 'all' || (status === 'living' ? !isDeceased(p) : isDeceased(p)))
      && (!branch || p.branch === branch)
      && (!gender || p.gender === gender));
  }, [peopleList, query, status, branch, gender, roles]);

  const sorted = useMemo(() => {
    const byBirth = (a: Person, b: Person) => (a.birthDate ?? '9999').localeCompare(b.birthDate ?? '9999');
    const compare: Record<SortKey, (a: Person, b: Person) => number> = {
      generation: (a, b) => gen(a) - gen(b) || byBirth(a, b),
      name: (a, b) => givenName(a).localeCompare(givenName(b), 'vi') || fold(a.name).localeCompare(fold(b.name), 'vi'),
      birth: byBirth,
      branch: (a, b) => (a.branch ?? '~').localeCompare(b.branch ?? '~') || gen(a) - gen(b) || byBirth(a, b),
      // Me first, then by links away; people not connected to me last.
      kin: (a, b) => distance(a) - distance(b) || byBirth(a, b),
    };
    return [...filtered].sort(compare[kinship ? sortKey : sortKey === 'kin' ? 'generation' : sortKey]);
    // gen and distance read `generations` and `kinship`, already dependencies.
  }, [filtered, sortKey, generations, kinship]);

  const groups = useMemo(() => {
    if (groupBy === 'none' || (groupBy === 'kin' && !kinship)) return [{ key: 'all', title: '', people: sorted }];
    const map = new Map<string, Person[]>();
    sorted.forEach((p) => {
      const key = groupBy === 'generation' ? String(gen(p))
        : groupBy === 'kin' ? (p.id === meId ? 'me' : kinship!.get(p.id)?.group ?? 'none')
        : p.branch ?? '';
      const group = map.get(key);
      if (group) group.push(p); else map.set(key, [p]);
    });
    const kinRank = (key: string) => (key === 'me' ? -1 : key === 'none' ? 99 : KIN_ORDER.indexOf(key as KinGroup));
    const keys = [...map.keys()].sort((a, b) => (groupBy === 'generation' ? Number(a) - Number(b)
      : groupBy === 'kin' ? kinRank(a) - kinRank(b)
      : (a || '~').localeCompare(b || '~')));
    return keys.map((key) => ({
      key,
      title: groupBy === 'generation' ? (key === '99' ? 'Chưa xác định đời' : `Đời thứ ${key}`)
        : groupBy === 'kin' ? (key === 'me' ? 'Bạn' : key === 'none' ? 'Không liên hệ với bạn' : KIN_GROUPS.find((g) => g.key === key)!.label)
        : key || 'Chưa có chi',
      people: map.get(key)!,
    }));
  }, [sorted, groupBy, generations, kinship, meId]);

  // Long lists render in pages: the first rows show at once, more follow while scrolling.
  const [limit, setLimit] = useState(PAGE_SIZE);
  useEffect(() => setLimit(PAGE_SIZE), [query, status, branch, gender, sortKey, groupBy, layout]);
  const shownGroups = useMemo(() => {
    let left = limit;
    return groups.map((group) => {
      const people = group.people.slice(0, Math.max(0, left));
      left -= people.length;
      return { ...group, total: group.people.length, people };
    }).filter((group) => group.people.length > 0);
  }, [groups, limit]);
  const hasMore = limit < sorted.length;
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

  const livingCount = filtered.filter((p) => !isDeceased(p)).length;
  /** What the viewer calls this person, under the name. */
  const KinTag: React.FC<{ p: Person }> = ({ p }) => {
    if (p.id === meId) return <p className="text-[11px] font-bold text-emerald-700">★ Bạn</p>;
    const kin = kinship?.get(p.id);
    return kin?.call ? <p className="text-[11px] font-semibold text-violet-700 truncate max-w-[16rem]">Bạn gọi: {kin.call} · {kin.distance} bậc</p> : null;
  };
  /** Rows and cards open the profile on click, Enter or Space. */
  const openable = (p: Person) => ({
    tabIndex: 0,
    onClick: () => onView(p),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onView(p); }
    },
  });
  const hasFilters = query || status !== 'all' || branch || gender;
  const resetFilters = () => { setQuery(''); setStatus('all'); setBranch(''); setGender(''); };

  /** Spreadsheet of the rows on screen (opens in Excel / Google Sheets; UTF-8 BOM keeps Vietnamese intact). */
  const exportCsv = () => {
    const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Họ tên', 'Vai vế', 'Giới tính', 'Đời', 'Chi', 'Ngày sinh', 'Ngày mất', 'Giỗ (âm lịch)', 'Cha', 'Mẹ', 'Vợ/Chồng', 'Điện thoại', 'Địa chỉ'];
    const rows = sorted.map((p) => {
      const lunar = deathLunarOf(p);
      const home = p.homes?.find((h) => h.primary) ?? p.homes?.[0];
      return [
        p.name, roles[p.id], p.gender, generations.get(p.id), p.branch, formatDate(p.birthDate, p.birthDateApprox), p.deathDate ? formatDate(p.deathDate, p.deathDateApprox) : isDeceased(p) ? 'đã mất' : '', lunar && formatLunarDate(lunar, false),
        getPerson(p.fatherId)?.name, getPerson(p.motherId)?.name,
        (p.spouseIds ?? []).map((id) => getPerson(id)?.name).filter(Boolean).join('; '),
        (p.contact?.phones ?? []).map((ph) => ph.number).join('; '), home?.address,
      ].map(cell).join(',');
    });
    downloadFile(`﻿${[header.map(cell).join(','), ...rows].join('\r\n')}`, `danh_sach_gia_pha_${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
  };

  const segmented = <T extends string>(value: T, set: (v: T) => void, options: [T, string][], label: string) => (
    <div className="flex gap-0.5 bg-gray-100 rounded-lg p-0.5" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} onClick={() => set(v)} aria-pressed={value === v} className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap ${value === v ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-800'}`}>{text}</button>
      ))}
    </div>
  );

  const RowActions: React.FC<{ p: Person }> = ({ p }) => (readOnly ? null : (
    <div className="flex items-center justify-end gap-1">
      <button onClick={(e) => { e.stopPropagation(); onEdit(p); }} className="p-2 rounded-lg text-gray-500 hover:text-blue-700 hover:bg-blue-50" title="Chỉnh sửa" aria-label={`Sửa ${p.name}`}><PencilIcon className="w-4 h-4" /></button>
      <button onClick={(e) => { e.stopPropagation(); onDelete(p.id); }} className="p-2 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50" title="Xóa" aria-label={`Xóa ${p.name}`}><TrashIcon className="w-4 h-4" /></button>
    </div>
  ));

  const ParentLinks: React.FC<{ p: Person }> = ({ p }) => {
    const parents = [getPerson(p.fatherId), getPerson(p.motherId)].filter((x): x is Person => !!x);
    const adoptive = [getPerson(p.adoptiveFatherId), getPerson(p.adoptiveMotherId)].filter((x): x is Person => !!x);
    if (parents.length + adoptive.length === 0) return <span className="text-gray-300">—</span>;
    return (
      <span>
        {parents.map((x, i) => (
          <React.Fragment key={x.id}>{i > 0 && ' & '}<button onClick={(e) => { e.stopPropagation(); onView(x); }} className="hover:text-blue-700 hover:underline">{shortName(x)}</button></React.Fragment>
        ))}
        {adoptive.length > 0 && <span className="block text-xs text-emerald-700">nuôi: {adoptive.map(shortName).join(' & ')}</span>}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border shadow-xs p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo tên, vai vế, tiểu sử…"
            className="flex-1 min-w-[12rem] border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:border-blue-500 focus:ring-3 focus:ring-blue-300/40"
            aria-label="Tìm trong danh sách"
          />
          {segmented<Layout>(layout, setLayout, [['table', 'Bảng'], ['cards', 'Thẻ']], 'Kiểu hiển thị')}
          <button onClick={exportCsv} disabled={sorted.length === 0} className="px-3 py-2 rounded-lg border text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50" title="Tải danh sách đang lọc để mở bằng Excel / Google Sheets">
            Xuất Excel (CSV)
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {segmented<Status>(status, setStatus, [['all', 'Tất cả'], ['living', 'Còn sống'], ['deceased', 'Đã mất']], 'Tình trạng')}
          {segmented<Gender | ''>(gender, setGender, [['', 'Nam & nữ'], [Gender.Male, 'Nam'], [Gender.Female, 'Nữ']], 'Giới tính')}
          {branches.length > 0 && (
            <select value={branch} onChange={(e) => setBranch(e.target.value)} className="border border-gray-300 rounded-lg px-2 py-1 text-xs font-semibold text-gray-700" aria-label="Lọc theo chi">
              <option value="">Mọi chi</option>
              {branches.map((b) => <option key={b}>{b}</option>)}
            </select>
          )}
          <span className="hidden md:block w-px h-5 bg-gray-200" />
          <label className="flex items-center gap-1 text-xs text-gray-500">
            Sắp xếp
            <select value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)} className="border border-gray-300 rounded-lg px-2 py-1 text-xs font-semibold text-gray-700">
              {(Object.keys(SORTS) as SortKey[]).filter((k) => k !== 'kin' || kinship).map((k) => <option key={k} value={k}>{SORTS[k]}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1 text-xs text-gray-500">
            Nhóm
            <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)} className="border border-gray-300 rounded-lg px-2 py-1 text-xs font-semibold text-gray-700">
              <option value="generation">Theo đời</option>
              <option value="branch">Theo chi</option>
              {kinship && <option value="kin">Theo quan hệ với tôi</option>}
              <option value="none">Không nhóm</option>
            </select>
          </label>
          <p className="md:ml-auto text-xs text-gray-500">
            <b className="text-gray-800">{filtered.length}</b>/{peopleList.length} người · {livingCount} còn sống · {filtered.length - livingCount} đã mất
            {hasFilters && <button onClick={resetFilters} className="ml-2 font-semibold text-blue-600 hover:underline">Bỏ lọc</button>}
          </p>
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="bg-white rounded-xl border p-12 text-center text-gray-500">
          {peopleList.length === 0 ? 'Chưa có thành viên nào. Bấm "Thêm thành viên" để bắt đầu.' : 'Không có ai khớp bộ lọc.'}
          {hasFilters && <div><button onClick={resetFilters} className="mt-3 font-semibold text-blue-600 hover:underline">Bỏ lọc</button></div>}
        </div>
      ) : layout === 'table' ? (
        <div className="relative bg-white rounded-xl border shadow-xs overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-2.5">Thành viên</th>
                <th className="px-3 py-2.5">Đời · Chi</th>
                <th className="px-3 py-2.5">Năm sinh – mất</th>
                <th className="px-3 py-2.5">Cha mẹ</th>
                <th className="px-3 py-2.5">Vợ / chồng</th>
                <th className="px-3 py-2.5">Liên hệ</th>
                <th className="px-3 py-2.5"><span className="sr-only">Thao tác</span></th>
              </tr>
            </thead>
            {shownGroups.map((group) => (
              <tbody key={group.key} className="divide-y divide-gray-100">
                {group.title && (
                  <tr className="bg-amber-50/70">
                    <th colSpan={7} className="px-4 py-1.5 text-left text-xs font-bold text-amber-900">
                      {group.title} <span className="font-normal text-amber-700">· {group.total} người</span>
                    </th>
                  </tr>
                )}
                {group.people.map((p) => {
                  const deceased = isDeceased(p);
                  const lunar = deathLunarOf(p);
                  const spouses = (p.spouseIds ?? []).map((id) => getPerson(id)).filter((x): x is Person => !!x);
                  const phone = p.contact?.phones?.[0]?.number ?? p.homes?.find((h) => h.phone)?.phone;
                  return (
                    <tr key={p.id} {...openable(p)} className={`cursor-pointer hover:bg-blue-50/50 outline-none focus-visible:bg-blue-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400 ${deceased ? 'bg-stone-50/60' : ''}`}>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3 min-w-[14rem]">
                          <PersonAvatar person={p} size="md" />
                          <div className="min-w-0">
                            <p className={`font-semibold ${deceased ? 'text-gray-600' : 'text-gray-900'}`}>
                              {shortName(p)}
                              <span className={`ml-1 text-xs ${p.gender === Gender.Female ? 'text-pink-500' : p.gender === Gender.Male ? 'text-blue-500' : 'text-gray-400'}`}>{p.gender === Gender.Female ? '♀' : p.gender === Gender.Male ? '♂' : ''}</span>
                            </p>
                            {nameAnnotation(p, roles[p.id]) && <p className="font-serif italic text-xs text-gray-500 truncate max-w-[16rem]">{nameAnnotation(p, roles[p.id])}</p>}
                            <KinTag p={p} />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {generations.get(p.id) && <span className="text-gray-700">Đời {generations.get(p.id)}</span>}
                        {p.branch && <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">{p.branch}</span>}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span className="tabular-nums text-gray-800">{years(p)}</span>
                        <span className="block text-xs text-gray-500">
                          {describeLifespan(p)}{lunar && <span className="text-amber-700"> · giỗ {formatLunarDate(lunar, false)} ÂL</span>}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-gray-700"><ParentLinks p={p} /></td>
                      <td className="px-3 py-2.5 text-gray-700">
                        {spouses.length > 0 ? spouses.map((s, i) => (
                          <React.Fragment key={s.id}>{i > 0 && ', '}<button onClick={(e) => { e.stopPropagation(); onView(s); }} className="hover:text-blue-700 hover:underline">{shortName(s)}</button></React.Fragment>
                        )) : <span className="text-gray-300">—</span>}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {phone && !deceased ? (
                          <a href={telUrl(phone)} onClick={(e) => e.stopPropagation()} className="text-emerald-700 font-medium hover:underline tabular-nums">{formatPhone(phone)}</a>
                        ) : <span className="text-gray-300">—</span>}
                      </td>
                      <td className="px-3 py-2.5"><RowActions p={p} /></td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      ) : (
        <div className="space-y-5">
          {shownGroups.map((group) => (
            <section key={group.key}>
              {group.title && (
                <h3 className="sticky top-14 md:top-16 z-10 -mx-1 px-1 py-1.5 bg-gray-100/95 backdrop-blur text-sm font-bold text-gray-700">
                  {group.title} <span className="font-normal text-gray-400">· {group.total} người</span>
                </h3>
              )}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 mt-2">
                {group.people.map((p) => {
                  const deceased = isDeceased(p);
                  const lunar = deathLunarOf(p);
                  return (
                    <div key={p.id} {...openable(p)} className={`group relative rounded-xl border bg-white hover:border-blue-300 hover:shadow-md transition cursor-pointer overflow-hidden outline-none focus-visible:ring-4 focus-visible:ring-blue-400 ${deceased ? 'bg-stone-50' : ''}`}>
                      <div className={`h-1 ${deceased ? 'bg-slate-400' : p.gender === Gender.Female ? 'bg-pink-500' : p.gender === Gender.Male ? 'bg-blue-500' : 'bg-gray-400'}`} />
                      <div className="p-3 flex gap-3">
                        <PersonAvatar person={p} size="lg" className="w-14! h-14!" />
                        <div className="min-w-0 flex-1">
                          <p className={`font-bold leading-tight ${deceased ? 'text-gray-600' : 'text-gray-900'}`}>{shortName(p)}</p>
                          {nameAnnotation(p, roles[p.id]) && <p className="font-serif italic text-xs text-gray-500 line-clamp-1">{nameAnnotation(p, roles[p.id])}</p>}
                          <KinTag p={p} />
                          <p className="text-xs text-gray-600 mt-1 tabular-nums">{years(p)} · {describeLifespan(p)}</p>
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {generations.get(p.id) && <span className="px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-semibold">Đời {generations.get(p.id)}</span>}
                            {p.branch && <span className="px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-semibold">{p.branch}</span>}
                            {lunar && <span className="px-1.5 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[10px]">Giỗ {formatLunarDate(lunar, false)} ÂL</span>}
                          </div>
                        </div>
                      </div>
                      <div className="absolute top-2 right-1 opacity-0 group-hover:opacity-100 transition bg-white/90 rounded-lg"><RowActions p={p} /></div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
      {hasMore && (
        <div ref={moreRef} className="py-4 text-center text-sm text-gray-500">
          Đang hiện {limit} / {sorted.length} người ·{' '}
          <button onClick={() => setLimit((l) => l + PAGE_SIZE)} className="font-semibold text-blue-600 hover:underline">Hiện thêm</button>
        </div>
      )}
    </div>
  );
};

// Memoised: opening a profile or a dialog re-renders App, not this long list.
export default memo(ListView);
