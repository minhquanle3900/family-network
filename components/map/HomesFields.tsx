import React, { useState } from 'react';
import { HomeAddress, HomeKind, People, Person } from '../../types';
import LazyLocationPicker from './LazyLocationPicker';

interface HomesFieldsProps {
  homes: HomeAddress[];
  onChange: (homes: HomeAddress[] | undefined) => void;
  /** The person being edited (unsaved new people have no id yet). */
  personId?: string;
  spouseIds: string[];
  people: People;
}

const newId = () => `h-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const inputStyle = 'block w-full border border-gray-300 rounded-md p-2 text-sm bg-white focus:border-blue-400 focus:ring-3 focus:ring-blue-300/50';

/** "Địa chỉ nhà" section of the member form: any number of addresses, each with optional map position and phone. */
const HomesFields: React.FC<HomesFieldsProps> = ({ homes, onChange, personId, spouseIds, people }) => {
  // Which addresses have their map picker open (the picker is heavy, so it opens on demand).
  const [openMaps, setOpenMaps] = useState<Set<string>>(new Set());

  const emit = (next: HomeAddress[]) => onChange(next.length > 0 ? next : undefined);
  const update = (id: string, patch: Partial<HomeAddress>) => emit(homes.map((h) => (h.id === id ? { ...h, ...patch } : h)));
  const add = (home?: Partial<HomeAddress>) =>
    emit([...homes, { id: newId(), kind: HomeKind.Residence, address: '', primary: homes.length === 0, ...home }]);
  const remove = (id: string) => {
    const rest = homes.filter((h) => h.id !== id);
    // Keep exactly one primary address.
    if (rest.length > 0 && !rest.some((h) => h.primary)) rest[0] = { ...rest[0], primary: true };
    emit(rest);
  };
  const makePrimary = (id: string) => emit(homes.map((h) => ({ ...h, primary: h.id === id })));

  // A couple usually shares a home: offer to copy the spouse's addresses.
  const spouseHomes = spouseIds
    .map((id) => people[id])
    .filter((s): s is Person => !!s && s.id !== personId && (s.homes?.length ?? 0) > 0);

  return (
    <fieldset className="border border-gray-200 rounded-lg p-4 space-y-3">
      <legend className="px-1 text-sm font-semibold text-gray-700">Địa chỉ nhà <span className="font-normal text-gray-400">(để họ hàng ghé thăm)</span></legend>
      {homes.length === 0 && <p className="text-sm text-gray-500">Chưa có địa chỉ.</p>}
      {homes.map((home) => (
        <div key={home.id} className={`rounded-lg border p-3 space-y-2 ${home.primary ? 'border-emerald-300 bg-emerald-50/40' : 'border-gray-200'}`}>
          <div className="flex flex-wrap items-center gap-2">
            <select value={home.kind} onChange={(e) => update(home.id, { kind: e.target.value as HomeKind })} className="border border-gray-300 rounded-md p-1.5 text-sm bg-white" aria-label="Loại địa chỉ">
              {Object.values(HomeKind).map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
            {home.primary ? (
              <span className="text-xs font-semibold text-emerald-700">★ Địa chỉ chính</span>
            ) : (
              <button type="button" onClick={() => makePrimary(home.id)} className="text-xs text-gray-500 hover:text-emerald-700">Đặt làm địa chỉ chính</button>
            )}
            <button type="button" onClick={() => remove(home.id)} className="ml-auto text-xs text-gray-500 hover:text-red-600">Xoá</button>
          </div>
          <input type="text" value={home.address} onChange={(e) => update(home.id, { address: e.target.value })} placeholder="Số nhà, đường/thôn, xã/phường, tỉnh/thành phố" className={inputStyle} aria-label="Địa chỉ" />
          <div className="grid sm:grid-cols-2 gap-2">
            <input type="tel" value={home.phone ?? ''} onChange={(e) => update(home.id, { phone: e.target.value || undefined })} placeholder="Số điện thoại (tuỳ chọn)" className={inputStyle} aria-label="Số điện thoại" />
            <input type="text" value={home.note ?? ''} onChange={(e) => update(home.id, { note: e.target.value || undefined })} placeholder="Ghi chú: ngõ vào, giờ có nhà…" className={inputStyle} aria-label="Ghi chú" />
          </div>
          {openMaps.has(home.id) ? (
            <LazyLocationPicker value={home.location} onChange={(location) => update(home.id, { location })} markerKind="home" />
          ) : (
            <button type="button" onClick={() => setOpenMaps((s) => new Set(s).add(home.id))} className="text-sm font-medium text-blue-600 hover:text-blue-800">
              {home.location ? '⌖ Đã gắn vị trí — sửa trên bản đồ' : '⌖ Gắn vị trí trên bản đồ (để chỉ đường)'}
            </button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => add()} className="px-3 py-1.5 rounded-md border border-dashed border-gray-300 text-sm font-semibold text-gray-700 hover:border-blue-400 hover:text-blue-700">+ Thêm địa chỉ</button>
        {spouseHomes.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => emit([...homes, ...s.homes!.map((h, i) => ({ ...h, id: newId(), primary: homes.length === 0 && i === 0 }))])}
            className="px-3 py-1.5 rounded-md border border-gray-200 text-sm text-gray-600 hover:bg-gray-50"
          >
            Dùng địa chỉ của {s.name}
          </button>
        ))}
      </div>
    </fieldset>
  );
};

export default HomesFields;
