import React, { memo, useMemo, useState } from 'react';
import { People, Person } from '../types';
import { callTerm, Kin, KIN_GROUPS, KinGroup } from '../utils/kinship';
import { lifeYears } from '../utils/dates';
import { splitNameNote } from '../utils/familyRoles';
import { findRelationshipPath } from '../utils/relationshipPath';
import PersonAvatar from './PersonAvatar';
import PersonPicker from './relationship/PersonPicker';
import RelationshipResult from './relationship/RelationshipResult';

interface KinViewProps {
  people: People;
  peopleList: Person[];
  meId: string | null;
  /** Everyone placed relative to me (see utils/kinship.ts); null until I am chosen. */
  kinship: Map<string, Kin> | null;
  onSetMe: (id: string | null) => void;
  onViewPerson: (person: Person) => void;
  onHighlightPath: (ids: string[]) => void;
  findRelationship: (id1: string, id2: string) => string;
}

/** People shown per group before "Xem thêm": groups such as "Bên nội" can hold thousands. */
const GROUP_PAGE = 24;

const shortName = (p: Person) => splitNameNote(p.name).main;

/** "Choose who you are" card, also used when changing it. */
const ChooseMe: React.FC<{ peopleList: Person[]; onPick: (p: Person) => void; onCancel?: () => void }> = ({ peopleList, onPick, onCancel }) => (
  <div className="bg-white rounded-2xl border shadow-sm p-5 md:p-8 max-w-2xl mx-auto text-center">
    <span className="inline-flex w-12 h-12 rounded-2xl bg-violet-100 text-violet-700 items-center justify-center text-2xl" aria-hidden="true">★</span>
    <h2 className="mt-3 text-xl md:text-2xl font-bold text-gray-900">Bạn là ai trong gia phả?</h2>
    <p className="mt-1 text-gray-600">
      Chọn chính mình để app cho biết bạn gọi từng người là gì, họ gọi bạn là gì và họ thuộc bên nội, bên
      ngoại hay bên vợ/chồng. Lựa chọn chỉ lưu trên máy này.
    </p>
    <div className="mt-4 text-left max-w-md mx-auto">
      <PersonPicker people={peopleList} onPick={onPick} placeholder="Gõ tên của bạn…" autoFocus={!!onCancel} />
    </div>
    {onCancel && <button onClick={onCancel} className="mt-3 text-sm text-gray-500 hover:underline">Giữ như cũ</button>}
  </div>
);

const KinView: React.FC<KinViewProps> = ({ people, peopleList, meId, kinship, onSetMe, onViewPerson, onHighlightPath, findRelationship }) => {
  const [changing, setChanging] = useState(false);
  const [group, setGroup] = useState<KinGroup | 'all'>('all');
  const [shown, setShown] = useState<Record<string, number>>({});
  const [target, setTarget] = useState<Person | null>(null);
  const me = meId ? people[meId] : undefined;

  const byGroup = useMemo(() => {
    const groups = new Map<KinGroup, Kin[]>();
    kinship?.forEach((kin) => {
      const list = groups.get(kin.group);
      if (list) list.push(kin); else groups.set(kin.group, [kin]);
    });
    // Closest first, then elders before juniors.
    groups.forEach((list) => list.sort((a, b) => a.distance - b.distance
      || (people[a.id].birthDate ?? '9999').localeCompare(people[b.id].birthDate ?? '9999')));
    return groups;
  }, [kinship, people]);

  if (!me || changing) {
    return <ChooseMe peopleList={peopleList} onPick={(p) => { onSetMe(p.id); setChanging(false); setTarget(null); }} onCancel={me ? () => setChanging(false) : undefined} />;
  }

  const visibleGroups = KIN_GROUPS.filter((g) => (byGroup.get(g.key)?.length ?? 0) > 0 && (group === 'all' || group === g.key));

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-xl border shadow-xs p-4 flex flex-wrap items-center gap-4">
        <PersonAvatar person={me} size="lg" className="w-16! h-16!" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-600">Bạn là</p>
          <p className="text-xl font-bold text-gray-900 truncate">{me.name}</p>
          <p className="text-sm text-gray-500">{kinship?.size ?? 0} người họ hàng trong gia phả{lifeYears(me) && ` · ${lifeYears(me)}`}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => onViewPerson(me)} className="px-3 py-2 rounded-lg border text-sm font-semibold text-gray-700 hover:bg-gray-50">Hồ sơ của tôi</button>
          <button onClick={() => setChanging(true)} className="px-3 py-2 rounded-lg border text-sm font-semibold text-violet-700 hover:bg-violet-50">Đổi</button>
          <button onClick={() => onSetMe(null)} className="px-3 py-2 rounded-lg text-sm text-gray-500 hover:bg-gray-100" title="Bỏ chọn: không hiện xưng hô theo bạn nữa">Bỏ chọn</button>
        </div>
      </section>

      <section className="bg-white rounded-xl border shadow-xs p-4">
        <h3 className="text-sm font-bold text-gray-900">Tôi gọi người này là gì?</h3>
        <p className="text-xs text-gray-500 mb-2">Gõ tên một người để xem hai bên xưng hô thế nào và liên hệ qua những ai.</p>
        <PersonPicker people={peopleList} excludeId={me.id} onPick={setTarget} placeholder="Gõ tên người cần tra…" />
        {target && people[target.id] && (
          <div className="mt-4">
            <RelationshipResult
              people={people}
              personA={me}
              personB={people[target.id]}
              personAIsMe
              findRelationship={findRelationship}
              onSelectPerson={onViewPerson}
              onHighlightPath={onHighlightPath}
            />
          </div>
        )}
      </section>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar" role="tablist" aria-label="Nhóm họ hàng">
        {[{ key: 'all' as const, label: 'Tất cả', count: kinship?.size ?? 0 }, ...KIN_GROUPS.map((g) => ({ key: g.key, label: g.label, count: byGroup.get(g.key)?.length ?? 0 }))]
          .filter((g) => g.count > 0)
          .map((g) => (
            <button
              key={g.key}
              role="tab"
              aria-selected={group === g.key}
              onClick={() => setGroup(g.key)}
              className={`px-3 py-1.5 rounded-full text-sm font-semibold whitespace-nowrap border ${group === g.key ? 'bg-violet-600 border-violet-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
            >
              {g.label} <span className={group === g.key ? 'text-violet-200' : 'text-gray-400'}>{g.count}</span>
            </button>
          ))}
      </div>

      {visibleGroups.length === 0 && (
        <p className="bg-white rounded-xl border p-8 text-center text-gray-500">Chưa có ai liên hệ với bạn trong gia phả. Thêm cha mẹ, vợ/chồng hoặc con trong hồ sơ của bạn.</p>
      )}

      {visibleGroups.map((g) => {
        const list = byGroup.get(g.key)!;
        const limit = shown[g.key] ?? GROUP_PAGE;
        return (
          <section key={g.key} className="bg-white rounded-xl border shadow-xs">
            <header className="px-4 py-3 border-b">
              <h3 className="font-bold text-gray-900">{g.label} <span className="font-normal text-gray-400">· {list.length} người</span></h3>
              <p className="text-xs text-gray-500">{g.hint}</p>
            </header>
            <div className="p-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {list.slice(0, limit).map((kin) => {
                const p = people[kin.id];
                return (
                  <div key={kin.id} className="flex items-center gap-3 rounded-xl border border-gray-100 hover:border-violet-300 px-3 py-2">
                    <button type="button" onClick={() => onViewPerson(p)} className="flex items-center gap-3 min-w-0 flex-1 text-left">
                      <PersonAvatar person={p} size="md" />
                      <span className="min-w-0">
                        <span className="block text-[11px] font-bold uppercase tracking-wide text-violet-700 truncate">{kin.call ?? 'Họ hàng xa'}</span>
                        <span className="block font-semibold text-gray-900 truncate">{shortName(p)}</span>
                        <span className="block text-xs text-gray-500 truncate">
                          gọi bạn: {callTerm(kin.reverse) ?? kin.reverse} · {kin.distance} bậc{lifeYears(p) && ` · ${lifeYears(p)}`}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { const path = findRelationshipPath(people, me.id, p.id); if (path) onHighlightPath(path.map((s) => s.id)); }}
                      className="shrink-0 p-1.5 rounded-lg text-gray-400 hover:text-violet-700 hover:bg-violet-50"
                      title={`Tô sáng đường liên hệ với ${p.name} trên cây`}
                      aria-label={`Đường liên hệ với ${p.name} trên cây`}
                    >
                      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M8 6h5a3 3 0 0 1 3 3v6.5" />
                      </svg>
                    </button>
                  </div>
                );
              })}
            </div>
            {list.length > limit && (
              <div className="px-4 pb-3">
                <button onClick={() => setShown((s) => ({ ...s, [g.key]: limit + GROUP_PAGE * 4 }))} className="text-sm font-semibold text-violet-700 hover:underline">
                  Xem thêm ({list.length - limit} người)
                </button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};

export default memo(KinView);
