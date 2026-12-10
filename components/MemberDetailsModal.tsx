import React, { useEffect, useMemo, useState } from 'react';
import { useReadOnly } from './family/access';
import { Gender, People, Person, Places } from '../types';
import XIcon from './icons/XIcon';
import Modal from './ui/Modal';
import MaleIcon from './icons/MaleIcon';
import FemaleIcon from './icons/FemaleIcon';
import PersonAvatar from './PersonAvatar';
import PersonPicker from './relationship/PersonPicker';
import RelationshipResult from './relationship/RelationshipResult';
import LineageTree from './LineageTree';
import { formatPhone, SOCIAL_NETWORKS, telUrl, zaloPhoneUrl } from '../utils/contact';
import { describeLifespan } from '../utils/calculateAge';
import { getWeddingDate } from '../utils/marriage';
import { deathAnniversaryLabel, formatLunarDate, isoToLunar } from '../utils/lunarCalendar';
import { deathLunarOf, formatDate, isDeceased, isRecordedDeceased, lifeYears, nextGioOf } from '../utils/dates';
import { directionsUrl, formatLatLng, resolveGraveLocation } from '../utils/geo';
import { findRelationshipPath, getGenerations } from '../utils/relationshipPath';
import { nameAnnotation, splitNameNote } from '../utils/familyRoles';
import { Kin, KIN_GROUPS } from '../utils/kinship';

type Tab = 'overview' | 'family' | 'lineage' | 'contact' | 'memorial' | 'relation';

interface MemberDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  person: Person | null;
  people: People;
  places: Places;
  rootId: string | null;
  getPerson: (id: string | undefined) => Person | undefined;
  findRelationship: (id1: string, id2: string) => string;
  onEdit: (person: Person) => void;
  onAddChild: (fatherId?: string, motherId?: string) => void;
  /** Add a new person as this person's father or mother. */
  onAddParent: (child: Person, role: 'father' | 'mother') => void;
  /** Add a new person as this person's husband or wife. */
  onAddSpouse: (person: Person) => void;
  onSetRoot: (id: string) => void;
  onShowOnMap: (person: Person) => void;
  /** Open the map in "click to mark the grave" mode for this person. */
  onMarkGrave: (person: Person) => void;
  /** Highlight a chain of people on the tree (closes the modal). */
  onHighlightPath: (ids: string[]) => void;
  /** Tab to open on, e.g. 'relation' when coming from the "find relationship" mode. */
  initialTab?: Tab;
  /** Second person preselected in the relationship tab. */
  initialRelationTargetId?: string;
  /** The viewer ("Đây là tôi") and everyone relative to them. */
  meId?: string | null;
  kinship?: Map<string, Kin> | null;
  onSetMe?: (id: string | null) => void;
  /** Position in the family (vai vế) of each person. */
  roles: Record<string, string>;
}

const formatLongDate = (date: Date) => date.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' });
const years = (p: Person) => lifeYears(p);
const byBirth = (a: Person, b: Person) => (a.birthDate ?? '9999').localeCompare(b.birthDate ?? '9999');

/** Header colours: grey for the deceased, blue/pink by gender otherwise. */
const coverClass = (p: Person) =>
  isDeceased(p) ? 'from-slate-700 to-slate-500'
    : p.gender === Gender.Male ? 'from-blue-600 to-indigo-500'
    : p.gender === Gender.Female ? 'from-pink-500 to-rose-400'
    : 'from-gray-600 to-gray-400';

const Section: React.FC<{ title: string; count?: number; children: React.ReactNode }> = ({ title, count, children }) => (
  <section>
    <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
      {title}{count !== undefined && <span className="ml-1 text-gray-400">({count})</span>}
    </h3>
    {children}
  </section>
);

const Fact: React.FC<{ label: string; value?: React.ReactNode; hint?: React.ReactNode }> = ({ label, value, hint }) =>
  value ? (
    <div className="rounded-xl bg-gray-50 border border-gray-100 px-3 py-2">
      <p className="text-[11px] font-medium text-gray-500 uppercase tracking-wide">{label}</p>
      <p className="text-base font-semibold text-gray-800">{value}</p>
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  ) : null;

/** "Nothing yet — click to add" in a profile; plain text where the tree cannot be edited (share link). */
const AddHint: React.FC<{ onClick: () => void; className: string; children: React.ReactNode }> = ({ onClick, className, children }) => (
  useReadOnly()
    ? <p className="text-sm text-gray-400 italic">Chưa có thông tin.</p>
    : <button onClick={onClick} className={className}>{children}</button>
);

const MemberDetailsModal: React.FC<MemberDetailsModalProps> = ({
  isOpen, onClose, person, people, places, rootId, getPerson, findRelationship, meId, kinship, onSetMe,
  onEdit, onAddChild, onAddParent, onAddSpouse, onSetRoot, onShowOnMap, onMarkGrave, onHighlightPath, roles, initialTab = 'overview', initialRelationTargetId,
}) => {
  const readOnly = useReadOnly();
  // The modal can walk through relatives; `history` holds the people visited before.
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [relationTargetId, setRelationTargetId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCurrentId(person?.id ?? null);
    setHistory([]);
    setTab(initialTab);
    // The relationship tab starts with the viewer as the second person, when chosen.
    setRelationTargetId(initialRelationTargetId ?? (meId && meId !== person?.id ? meId : null));
  }, [isOpen, person?.id, initialTab, initialRelationTargetId, meId]);

  const generations = useMemo(() => getGenerations(people, rootId), [people, rootId]);
  const current = currentId ? people[currentId] : undefined;

  const family = useMemo(() => {
    if (!current) return null;
    const all = Object.values(people) as Person[];
    const isParentOf = (c: Person, id: string) => [c.fatherId, c.motherId, c.adoptiveFatherId, c.adoptiveMotherId].includes(id);
    const parents = [
      { p: getPerson(current.fatherId), label: 'Cha ruột' },
      { p: getPerson(current.motherId), label: 'Mẹ ruột' },
      { p: getPerson(current.adoptiveFatherId), label: 'Cha nuôi' },
      { p: getPerson(current.adoptiveMotherId), label: 'Mẹ nuôi' },
    ].filter((x): x is { p: Person; label: string } => !!x.p);
    const spouses = (current.spouseIds ?? []).map((id) => people[id]).filter(Boolean) as Person[];
    const children = all.filter((c) => isParentOf(c, current.id)).sort(byBirth);
    const parentIds = new Set(parents.map((x) => x.p.id));
    const siblings = all.filter((s) => s.id !== current.id && [s.fatherId, s.motherId, s.adoptiveFatherId, s.adoptiveMotherId].some((id) => id && parentIds.has(id))).sort(byBirth);
    const grandchildren = all.filter((g) => children.some((c) => isParentOf(g, c.id))).sort(byBirth);
    return { parents, spouses, children, siblings, grandchildren };
  }, [current, people, getPerson]);

  if (!isOpen || !current || !family) return null;

  const goTo = (p: Person) => {
    if (p.id === current.id) return;
    setHistory((h) => [...h, current.id]);
    setCurrentId(p.id);
    setTab('overview');
    setRelationTargetId(meId && meId !== p.id ? meId : null);
  };
  const goBack = () => {
    setHistory((h) => {
      const prev = h[h.length - 1];
      if (prev) setCurrentId(prev);
      return h.slice(0, -1);
    });
  };

  const deceased = isDeceased(current);
  const lifespan = describeLifespan(current);
  // "Đã mất" alone repeats the deceased badge; only an age is worth its own chip.
  const age = lifespan && /\d/.test(lifespan) ? lifespan : null;
  const generation = generations.get(current.id);
  const lunarBirth = isoToLunar(current.birthDate);
  const lunarDeath = deathLunarOf(current);
  const nextGio = nextGioOf(current);
  const cemetery = current.burial?.placeId ? places[current.burial.placeId] : undefined;
  const grave = resolveGraveLocation(current, places);
  const worshipPlace = current.worship?.placeId ? places[current.worship.placeId] : undefined;
  const caretaker = getPerson(current.worship?.caretakerId);
  const hasMemorial = isRecordedDeceased(current) || !!current.burial || !!current.worship;
  const relationTarget = relationTargetId ? people[relationTargetId] : undefined;
  const isMe = current.id === meId;
  const kin = kinship?.get(current.id);

  const addChild = () => {
    const single = current.spouseIds?.length === 1 ? current.spouseIds[0] : undefined;
    if (current.gender === Gender.Female) onAddChild(single, current.id);
    else onAddChild(current.id, single);
  };

  // Life milestones for the overview timeline.
  const milestones: { date: string; approx?: boolean; text: string; tone: string }[] = [];
  if (current.birthDate) milestones.push({ date: current.birthDate, approx: current.birthDateApprox, text: 'Chào đời', tone: 'bg-cyan-500' });
  family.spouses.forEach((s) => {
    const d = getWeddingDate(current, s);
    if (d) milestones.push({ date: d, text: `Kết hôn với ${s.name}`, tone: 'bg-rose-500' });
  });
  family.children.forEach((c) => { if (c.birthDate) milestones.push({ date: c.birthDate, text: `${c.gender === Gender.Female ? 'Con gái' : c.gender === Gender.Male ? 'Con trai' : 'Con'} ${c.name} chào đời`, tone: 'bg-emerald-500' }); });
  if (current.deathDate) milestones.push({ date: current.deathDate, approx: current.deathDateApprox, text: 'Qua đời', tone: 'bg-slate-600' });
  if (current.burial?.reburialDate) milestones.push({ date: current.burial.reburialDate, text: 'Cải táng', tone: 'bg-amber-500' });
  milestones.sort((a, b) => a.date.localeCompare(b.date));

  const RelativeCard: React.FC<{ p: Person; label: string; extra?: string }> = ({ p, label, extra }) => (
    <button type="button" onClick={() => goTo(p)} className="flex items-center gap-3 w-full text-left rounded-xl border border-gray-100 bg-white hover:border-blue-300 hover:shadow-sm px-3 py-2 transition">
      <PersonAvatar person={p} size="md" />
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold text-blue-700 uppercase tracking-wide">{label}</span>
        <span className="block font-semibold text-gray-800 truncate">{p.name}</span>
        <span className="block text-xs text-gray-500 truncate">{[years(p), extra].filter(Boolean).join(' · ')}</span>
      </span>
      <span aria-hidden="true" className="text-gray-300">›</span>
    </button>
  );

  const tabs: { key: Tab; label: string; show: boolean; count?: number }[] = [
    { key: 'overview', label: 'Tổng quan', show: true },
    { key: 'family', label: 'Gia đình', show: true, count: family.parents.length + family.spouses.length + family.children.length + family.siblings.length },
    { key: 'memorial', label: 'Mộ & thờ tự', show: hasMemorial },
    { key: 'lineage', label: 'Trực hệ', show: true },
    { key: 'contact', label: 'Liên hệ', show: true, count: (current.contact?.phones?.length ?? 0) + (current.homes?.length ?? 0) || undefined },
    { key: 'relation', label: 'Quan hệ', show: true },
  ];

  const actionBtn = 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold bg-white/15 text-white hover:bg-white/25 ring-1 ring-white/25 whitespace-nowrap';

  const header = (
    <div className="shrink-0">
        {/* Cover */}
        <div className={`relative bg-gradient-to-br ${coverClass(current)} px-5 md:px-6 pt-4 pb-4 text-white`}>
          <div className="flex justify-between items-center min-h-8">
            {history.length > 0 ? (
              <button onClick={goBack} className="text-sm font-semibold text-white/90 hover:text-white truncate">‹ {splitNameNote(people[history[history.length - 1]]?.name ?? '').main}</button>
            ) : <span className="text-xs font-semibold uppercase tracking-wider text-white/70">Hồ sơ thành viên</span>}
            <button onClick={onClose} className="p-1.5 -mr-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/15" aria-label="Đóng"><XIcon className="w-5 h-5" /></button>
          </div>
          <div className="flex items-center gap-4 mt-1">
            <PersonAvatar person={current} size="xl" ring className="w-20! h-20! md:w-24! md:h-24!" />
            <div className="min-w-0 pb-1">
              <h2 id="profile-name" className="text-2xl md:text-3xl font-bold leading-tight flex items-center gap-2">
                <span className="truncate">{splitNameNote(current.name).main}</span>
                {current.gender === Gender.Male && <MaleIcon className="w-5 h-5 shrink-0" />}
                {current.gender === Gender.Female && <FemaleIcon className="w-5 h-5 shrink-0" />}
              </h2>
              {nameAnnotation(current, roles[current.id]) && (
                <p className="mt-0.5 font-serif italic text-sm text-white/85">{nameAnnotation(current, roles[current.id])}</p>
              )}
              <div className="flex flex-wrap gap-1.5 mt-2 text-xs font-semibold">
                {current.branch && <span className="px-2 py-0.5 rounded-full bg-white/20">{current.branch}</span>}
                {generation && <span className="px-2 py-0.5 rounded-full bg-white/20">Đời thứ {generation}</span>}
                {age && <span className="px-2 py-0.5 rounded-full bg-white/20">{age}</span>}
                {deceased && <span className="px-2 py-0.5 rounded-full bg-black/25">Đã mất</span>}
                {isMe && <span className="px-2 py-0.5 rounded-full bg-emerald-300 text-emerald-950">★ Bạn</span>}
                {kin?.call && <span className="px-2 py-0.5 rounded-full bg-violet-200 text-violet-950">Bạn gọi: {kin.call}</span>}
              </div>
            </div>
          </div>
          <div className="flex gap-2 mt-4 overflow-x-auto no-scrollbar md:flex-wrap -mx-1 px-1 pb-0.5">
            {!readOnly && <button className={`${actionBtn} bg-white! text-gray-900! ring-0!`} onClick={() => onEdit(current)}>✎ Sửa</button>}
            {!readOnly && <button className={actionBtn} onClick={addChild}>＋ Thêm con</button>}
            <button className={actionBtn} onClick={() => { onSetRoot(current.id); onClose(); }}>⑂ Xem nhánh</button>
            <button className={actionBtn} onClick={() => setTab('relation')}>⇄ Quan hệ với…</button>
            {onSetMe && !isMe && <button className={actionBtn} onClick={() => onSetMe(current.id)} title="Chọn người này là bạn: app sẽ cho biết bạn gọi từng người là gì">★ Đây là tôi</button>}
            {grave && <button className={actionBtn} onClick={() => onShowOnMap(current)}>⌖ Mộ trên bản đồ</button>}
            {deceased && !grave && !readOnly && <button className={actionBtn} onClick={() => onMarkGrave(current)}>⌖ Đánh dấu mộ trên bản đồ</button>}
          </div>
        </div>

        {/* Tabs, pinned under the cover */}
        <div className="flex gap-0.5 px-3 md:px-4 border-b bg-white overflow-x-auto overflow-y-hidden no-scrollbar" role="tablist">
          {tabs.filter((t) => t.show).map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px ${tab === t.key ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
            >
              {t.label}{t.count ? <span className="ml-1 text-xs text-gray-400">{t.count}</span> : null}
            </button>
          ))}
        </div>
    </div>
  );

  return (
    <Modal open onClose={onClose} size="lg" padded={false} header={header}>
        <div className="p-5 md:p-6 space-y-5">
          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Fact label="Ngày sinh" value={formatDate(current.birthDate, current.birthDateApprox)} hint={lunarBirth && `Âm lịch: ${formatLunarDate(lunarBirth)}`} />
                <Fact
                  label="Ngày mất"
                  value={current.deathDate ? formatDate(current.deathDate, current.deathDateApprox) : isRecordedDeceased(current) ? 'Không rõ ngày' : undefined}
                  hint={lunarDeath && (current.deathDate && lunarDeath.year !== undefined ? `Âm lịch: ${formatLunarDate(lunarDeath)}` : `Giỗ ngày ${formatLunarDate(lunarDeath, false)} âm lịch`)}
                />
                <Fact label={deceased ? 'Hưởng thọ' : 'Tuổi'} value={age} />
                <Fact
                  label="Giỗ sắp tới"
                  value={nextGio && formatLongDate(nextGio.date)}
                  hint={nextGio && `${deathAnniversaryLabel(nextGio.years)} · ${formatLunarDate(nextGio.lunar, false)} âm lịch`}
                />
                <Fact label="Con cái" value={family.children.length > 0 ? `${family.children.length} người` : undefined} hint={family.grandchildren.length > 0 ? `${family.grandchildren.length} cháu` : undefined} />
                <Fact label="Vợ/Chồng" value={family.spouses.length > 0 ? family.spouses.map((s) => s.name).join(', ') : undefined} />
                {kin && (
                  <div className="col-span-2 rounded-xl bg-violet-50 border border-violet-100 px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <div className="flex-1 min-w-[12rem]">
                      <p className="text-[11px] font-medium text-violet-700 uppercase tracking-wide">Quan hệ với bạn · {KIN_GROUPS.find((g) => g.key === kin.group)?.label} · {kin.distance} bậc</p>
                      <p className="text-base font-semibold text-violet-950">Bạn gọi là {kin.relation}</p>
                      <p className="text-xs text-violet-800">{splitNameNote(current.name).main} gọi bạn là {kin.reverse}</p>
                    </div>
                    <button
                      onClick={() => { const path = meId && findRelationshipPath(people, meId, current.id); if (path) { onHighlightPath(path.map((s) => s.id)); onClose(); } }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-violet-200 text-sm font-semibold text-violet-700 hover:bg-violet-100"
                    >
                      Đường liên hệ trên cây
                    </button>
                  </div>
                )}
              </div>

              <Section title="Tiểu sử">
                {current.bio ? (
                  <blockquote className="border-l-4 border-blue-200 bg-blue-50/40 rounded-r-xl px-4 py-3 text-gray-700 whitespace-pre-wrap">{current.bio}</blockquote>
                ) : (
                  <AddHint onClick={() => onEdit(current)} className="w-full rounded-xl border border-dashed border-gray-300 px-4 py-3 text-sm text-gray-500 hover:border-blue-400 hover:text-blue-600">
                    Chưa có tiểu sử — bấm để viết về {current.name}
                  </AddHint>
                )}
              </Section>

              {milestones.length > 0 && (
                <Section title="Cột mốc cuộc đời">
                  <ol className="relative border-l-2 border-gray-100 ml-2 space-y-3">
                    {milestones.map((m, i) => (
                      <li key={i} className="pl-4 relative">
                        <span className={`absolute -left-[7px] top-1.5 w-3 h-3 rounded-full ring-2 ring-white ${m.tone}`} />
                        <p className="text-xs text-gray-500">{formatDate(m.date, m.approx)}</p>
                        <p className="text-sm text-gray-800">{m.text}</p>
                      </li>
                    ))}
                  </ol>
                </Section>
              )}
            </>
          )}

          {tab === 'family' && (
            <>
              <Section title="Cha mẹ">
                <div className="grid sm:grid-cols-2 gap-2">
                  {family.parents.map(({ p, label }) => <RelativeCard key={p.id + label} p={p} label={label} />)}
                  {/* Building the tree upwards: missing parents can be added right here. */}
                  {!current.fatherId && !readOnly && (
                    <button onClick={() => onAddParent(current, 'father')} className="rounded-xl border border-dashed border-gray-300 px-3 py-3 text-sm font-semibold text-gray-500 hover:border-blue-400 hover:text-blue-700">＋ Thêm cha</button>
                  )}
                  {!current.motherId && !readOnly && (
                    <button onClick={() => onAddParent(current, 'mother')} className="rounded-xl border border-dashed border-gray-300 px-3 py-3 text-sm font-semibold text-gray-500 hover:border-pink-400 hover:text-pink-700">＋ Thêm mẹ</button>
                  )}
                </div>
              </Section>
              <Section title="Vợ / chồng" count={family.spouses.length || undefined}>
                <div className="grid sm:grid-cols-2 gap-2">
                  {family.spouses.map((s) => {
                    const wedding = getWeddingDate(current, s);
                    return <RelativeCard key={s.id} p={s} label={s.gender === Gender.Female ? 'Vợ' : s.gender === Gender.Male ? 'Chồng' : 'Vợ/Chồng'} extra={wedding ? `cưới ${formatDate(wedding)}` : undefined} />;
                  })}
                  {!readOnly && (
                    <button onClick={() => onAddSpouse(current)} className="rounded-xl border border-dashed border-gray-300 px-3 py-3 text-sm font-semibold text-gray-500 hover:border-rose-400 hover:text-rose-700">
                      ＋ Thêm {current.gender === Gender.Female ? 'chồng' : current.gender === Gender.Male ? 'vợ' : 'vợ/chồng'}
                    </button>
                  )}
                </div>
              </Section>
              {family.siblings.length > 0 && (
                <Section title="Anh chị em" count={family.siblings.length}>
                  <div className="grid sm:grid-cols-2 gap-2">{family.siblings.map((s) => <RelativeCard key={s.id} p={s} label={findRelationship(s.id, current.id)} />)}</div>
                </Section>
              )}
              {family.children.length > 0 && (
                <Section title="Con" count={family.children.length}>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {family.children.map((c) => {
                      const otherParent = [c.fatherId, c.motherId].find((id) => id && id !== current.id);
                      return (
                        <RelativeCard
                          key={c.id}
                          p={c}
                          label={findRelationship(c.id, current.id)}
                          extra={family.spouses.length > 1 && otherParent ? `với ${people[otherParent]?.name}` : undefined}
                        />
                      );
                    })}
                  </div>
                </Section>
              )}
              {family.grandchildren.length > 0 && (
                <Section title="Cháu" count={family.grandchildren.length}>
                  <div className="flex flex-wrap gap-2">
                    {family.grandchildren.map((g) => (
                      <button key={g.id} onClick={() => goTo(g)} className="flex items-center gap-1.5 rounded-full border border-gray-200 pl-0.5 pr-3 py-0.5 text-sm hover:border-blue-300">
                        <PersonAvatar person={g} size="sm" className="w-7! h-7!" />
                        {g.name}
                      </button>
                    ))}
                  </div>
                </Section>
              )}
              {family.children.length === 0 && (
                <Section title="Con">
                  <button onClick={addChild} className="w-full sm:w-1/2 rounded-xl border border-dashed border-gray-300 px-3 py-3 text-sm font-semibold text-gray-500 hover:border-emerald-400 hover:text-emerald-700">＋ Thêm con</button>
                </Section>
              )}
            </>
          )}

          {tab === 'memorial' && (
            <>
              <Section title="Mộ phần">
                {current.burial || grave ? (
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 space-y-1.5 text-sm text-gray-700">
                    {current.burial?.photoUrl && (
                      <img src={current.burial.photoUrl} alt={`Mộ ${current.name}`} className="w-full max-h-56 object-cover rounded-lg border mb-2" />
                    )}
                    {cemetery && <p><b>{cemetery.name}</b>{cemetery.address && <span className="text-gray-500"> · {cemetery.address}</span>}</p>}
                    {current.burial?.plot && <p>Vị trí: {current.burial.plot}</p>}
                    {current.burial?.graveType && <p>Loại mộ: {current.burial.graveType}</p>}
                    {current.burial?.reburialDate && <p>Cải táng: {formatDate(current.burial.reburialDate)}</p>}
                    {grave && <p className="text-xs text-gray-500">Tọa độ: {formatLatLng(grave.location)}{grave.approximate && ' (theo vị trí khu mộ)'}</p>}
                    {current.burial?.notes && <p className="whitespace-pre-wrap text-gray-600">{current.burial.notes}</p>}
                    {grave && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        <button onClick={() => onShowOnMap(current)} className="px-3 py-1.5 text-sm font-semibold rounded-lg bg-white border hover:bg-gray-100">Xem trên bản đồ</button>
                        {!readOnly && <button onClick={() => onMarkGrave(current)} className="px-3 py-1.5 text-sm font-semibold rounded-lg bg-white border hover:bg-gray-100">{grave.approximate ? 'Đánh dấu vị trí chính xác' : 'Đánh dấu lại vị trí'}</button>}
                        <a href={directionsUrl(grave.location)} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700">Chỉ đường đến mộ</a>
                      </div>
                    )}
                  </div>
                ) : readOnly ? <p className="text-sm text-gray-400 italic">Chưa có thông tin.</p> : (
                  <div className="grid sm:grid-cols-2 gap-2">
                    <button onClick={() => onMarkGrave(current)} className="rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-3 text-sm font-semibold text-blue-700 hover:bg-blue-50">⌖ Đánh dấu vị trí mộ trên bản đồ</button>
                    <button onClick={() => onEdit(current)} className="rounded-xl border border-dashed border-gray-300 px-4 py-3 text-sm text-gray-500 hover:border-blue-400 hover:text-blue-600">Nhập thông tin mộ phần chi tiết</button>
                  </div>
                )}
              </Section>
              <Section title="Thờ tự">
                {current.worship ? (
                  <div className="rounded-xl border border-red-100 bg-red-50/40 p-4 space-y-1.5 text-sm text-gray-700">
                    {worshipPlace && <p><b>{worshipPlace.name}</b>{worshipPlace.address && <span className="text-gray-500"> · {worshipPlace.address}</span>}</p>}
                    {caretaker && <p>Giữ hương hỏa: <button onClick={() => goTo(caretaker)} className="text-blue-700 hover:underline">{caretaker.name}</button></p>}
                    {nextGio && <p>Giỗ sắp tới: {formatLongDate(nextGio.date)} ({formatLunarDate(nextGio.lunar, false)} ÂL)</p>}
                    {current.worship.notes && <p className="whitespace-pre-wrap text-gray-600">{current.worship.notes}</p>}
                    {worshipPlace?.location && (
                      <a href={directionsUrl(worshipPlace.location)} target="_blank" rel="noopener noreferrer" className="inline-block mt-1 px-3 py-1.5 text-sm font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700">Chỉ đường đến nơi thờ</a>
                    )}
                  </div>
                ) : (
                  <AddHint onClick={() => onEdit(current)} className="w-full rounded-xl border border-dashed border-gray-300 px-4 py-3 text-sm text-gray-500 hover:border-blue-400 hover:text-blue-600">Chưa có thông tin thờ tự — bấm để thêm</AddHint>
                )}
              </Section>
            </>
          )}

          {tab === 'lineage' && (
            <LineageTree
              person={current}
              people={people}
              onSelect={goTo}
              onHighlightLine={(ids) => { onHighlightPath(ids); onClose(); }}
            />
          )}

          {tab === 'contact' && (
            <>
              <Section title="Liên hệ">
                {current.contact ? (
                  <div className="space-y-2">
                    {current.contact.phones?.map((phone, i) => (
                      <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-100 bg-gray-50 px-3 py-2">
                        <span className="text-xs font-semibold text-gray-500 w-16">{phone.label ?? 'Điện thoại'}</span>
                        <span className="font-semibold text-gray-800 tabular-nums">{formatPhone(phone.number)}</span>
                        <span className="ml-auto flex gap-1.5">
                          <a href={telUrl(phone.number)} className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">Gọi</a>
                          <a href={zaloPhoneUrl(phone.number)} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-full bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700">Zalo</a>
                          <button onClick={() => navigator.clipboard?.writeText(phone.number)} className="px-2.5 py-1 rounded-full bg-white border text-xs font-semibold hover:bg-gray-100">Sao chép</button>
                        </span>
                      </div>
                    ))}
                    {current.contact.email && (
                      <a href={`mailto:${current.contact.email}`} className="flex items-center gap-2 rounded-xl border border-gray-100 bg-gray-50 px-3 py-2 hover:border-blue-300">
                        <span className="text-xs font-semibold text-gray-500 w-16">Email</span>
                        <span className="font-semibold text-blue-700">{current.contact.email}</span>
                      </a>
                    )}
                    {(current.contact.socials?.length ?? 0) > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {current.contact.socials!.map((social, i) => (
                          <a
                            key={i}
                            href={SOCIAL_NETWORKS[social.network].toUrl(social.value)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-white text-sm font-semibold ${SOCIAL_NETWORKS[social.network].color} hover:opacity-90`}
                            title={social.value}
                          >
                            {SOCIAL_NETWORKS[social.network].label}
                            <span className="font-normal opacity-80 max-w-[10rem] truncate">{social.value.replace(/^https?:\/\/(www\.)?/, '')}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <AddHint onClick={() => onEdit(current)} className="w-full rounded-xl border border-dashed border-gray-300 px-4 py-3 text-sm text-gray-500 hover:border-blue-400 hover:text-blue-600">
                    Chưa có số điện thoại, Zalo, Facebook… — bấm để thêm
                  </AddHint>
                )}
              </Section>

              <Section title="Địa chỉ nhà" count={current.homes?.length}>
                {(current.homes?.length ?? 0) > 0 ? (
                  <div className="space-y-2">
                    {[...current.homes!].sort((a, b) => Number(!!b.primary) - Number(!!a.primary)).map((home) => (
                      <div key={home.id} className={`rounded-xl border px-4 py-3 text-sm ${home.primary ? 'border-emerald-200 bg-emerald-50/50' : 'border-gray-100 bg-gray-50'}`}>
                        <p className="text-xs font-semibold text-emerald-800">{home.kind}{home.primary && ' · địa chỉ chính'}</p>
                        <p className="font-semibold text-gray-800">{home.address || '(chưa ghi địa chỉ)'}</p>
                        {home.phone && <p className="text-gray-600">ĐT: <a href={telUrl(home.phone)} className="text-blue-700 hover:underline">{formatPhone(home.phone)}</a></p>}
                        {home.note && <p className="font-serif italic text-gray-500">{home.note}</p>}
                        <div className="flex flex-wrap gap-2 pt-2">
                          {home.location ? (
                            <>
                              <a href={directionsUrl(home.location)} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700">Chỉ đường đến nhà</a>
                              <button onClick={() => onShowOnMap(current)} className="px-3 py-1.5 rounded-lg bg-white border text-xs font-semibold hover:bg-gray-100">Xem trên bản đồ</button>
                            </>
                          ) : home.address ? (
                            <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(home.address)}`} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg bg-white border text-xs font-semibold hover:bg-gray-100">Tìm địa chỉ trên Google Maps</a>
                          ) : null}
                          <button onClick={() => navigator.clipboard?.writeText(home.address)} className="px-3 py-1.5 rounded-lg bg-white border text-xs font-semibold hover:bg-gray-100">Sao chép địa chỉ</button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <AddHint onClick={() => onEdit(current)} className="w-full rounded-xl border border-dashed border-gray-300 px-4 py-3 text-sm text-gray-500 hover:border-blue-400 hover:text-blue-600">
                    {deceased ? 'Có thể ghi quê quán hoặc nơi ở cũ — bấm để thêm' : 'Chưa có địa chỉ nhà — bấm để thêm'}
                  </AddHint>
                )}
              </Section>
            </>
          )}

          {tab === 'relation' && (
            <>
              <Section title={`Xác định quan hệ giữa ${current.name} và…`}>
                <PersonPicker people={Object.values(people) as Person[]} excludeId={current.id} onPick={(p) => setRelationTargetId(p.id)} placeholder="Gõ tên người thứ hai…" />
              </Section>
              {relationTarget && relationTarget.id === meId ? (
                // With the viewer as the second person, phrase it as "Bạn gọi … là".
                <RelationshipResult
                  people={people}
                  personA={relationTarget}
                  personB={current}
                  personAIsMe
                  findRelationship={findRelationship}
                  onSelectPerson={goTo}
                  onHighlightPath={(ids) => { onHighlightPath(ids); onClose(); }}
                />
              ) : relationTarget ? (
                <RelationshipResult
                  people={people}
                  personA={current}
                  personB={relationTarget}
                  findRelationship={findRelationship}
                  onSelectPerson={goTo}
                  onSwap={() => { setHistory((h) => [...h, current.id]); setCurrentId(relationTarget.id); setRelationTargetId(current.id); }}
                  onHighlightPath={(ids) => { onHighlightPath(ids); onClose(); }}
                />
              ) : (
                <p className="text-sm text-gray-500">Chọn một người để xem cách xưng hô hai chiều và đường liên hệ trong gia phả.</p>
              )}
            </>
          )}
        </div>
    </Modal>
  );
};

export default MemberDetailsModal;
