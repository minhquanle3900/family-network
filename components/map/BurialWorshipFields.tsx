import React, { useState } from 'react';
import { BurialInfo, GraveType, Person, Place, PlaceKind, Places, WorshipInfo } from '../../types';
import LazyLocationPicker from './LazyLocationPicker';
import { resizeImageToDataUrl } from '../../utils/image';
import { useDialogs } from '../ui/DialogProvider';
import PlaceFormModal from './PlaceFormModal';

interface BurialWorshipFieldsProps {
  burial?: BurialInfo;
  worship?: WorshipInfo;
  onBurialChange: (burial: BurialInfo | undefined) => void;
  onWorshipChange: (worship: WorshipInfo | undefined) => void;
  places: Places;
  peopleList: Person[];
  onAddPlace: (data: Omit<Place, 'id'>) => string;
}

/** Drops empty fields so an untouched section is stored as `undefined`, not `{}`. */
const compact = <T extends object>(value: T): T | undefined => {
  const entries = Object.entries(value).filter(([, v]) => v !== undefined && v !== '');
  return entries.length > 0 ? (Object.fromEntries(entries) as T) : undefined;
};

const inputStyle = 'mt-1 block w-full border border-gray-300 rounded-md shadow-xs p-2 bg-gray-50 focus:border-blue-400 focus:ring-3 focus:ring-blue-300/50';

/** "Mộ phần" and "Thờ tự" sections of the member form. */
const BurialWorshipFields: React.FC<BurialWorshipFieldsProps> = ({
  burial = {}, worship = {}, onBurialChange, onWorshipChange, places, peopleList, onAddPlace,
}) => {
  const [newPlaceKind, setNewPlaceKind] = useState<PlaceKind | null>(null);
  const { notify } = useDialogs();
  const cemeteries = (Object.values(places) as Place[]).filter((p) => p.kind === PlaceKind.Cemetery);
  const worshipPlaces = (Object.values(places) as Place[]).filter((p) => p.kind === PlaceKind.Worship);
  const cemetery = burial.placeId ? places[burial.placeId] : undefined;

  const setBurial = <K extends keyof BurialInfo>(key: K, value: BurialInfo[K]) => onBurialChange(compact({ ...burial, [key]: value }));
  const setWorship = <K extends keyof WorshipInfo>(key: K, value: WorshipInfo[K]) => onWorshipChange(compact({ ...worship, [key]: value }));

  const placeSelect = (kind: PlaceKind, value: string | undefined, options: Place[], onChange: (id: string | undefined) => void, emptyLabel: string) => (
    <div className="flex gap-2 mt-1">
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)} className={`${inputStyle} mt-0!`}>
        <option value="">{emptyLabel}</option>
        {options.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button type="button" onClick={() => setNewPlaceKind(kind)} className="px-3 text-sm rounded-md bg-gray-100 hover:bg-gray-200 whitespace-nowrap">+ Mới</button>
    </div>
  );

  return (
    <>
      <fieldset className="border border-gray-200 rounded-lg p-4 space-y-3">
        <legend className="px-1 text-sm font-semibold text-gray-700">Mộ phần</legend>
        <div>
          <label className="block text-sm font-medium text-gray-700">Nghĩa trang / khu mộ</label>
          {placeSelect(PlaceKind.Cemetery, burial.placeId, cemeteries, (id) => setBurial('placeId', id), 'Không thuộc khu mộ nào')}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700">Vị trí trong khu mộ</label>
            <input type="text" value={burial.plot ?? ''} onChange={(e) => setBurial('plot', e.target.value)} placeholder="VD: Khu B, hàng 3, mộ số 12" className={inputStyle} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Loại mộ</label>
            <select value={burial.graveType ?? ''} onChange={(e) => setBurial('graveType', (e.target.value || undefined) as GraveType | undefined)} className={inputStyle}>
              <option value="">Chưa rõ</option>
              {Object.values(GraveType).map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">Ngày cải táng (nếu có)</label>
          <input type="date" value={burial.reburialDate ?? ''} onChange={(e) => setBurial('reburialDate', e.target.value)} className={inputStyle} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Tọa độ ngôi mộ</label>
          <LazyLocationPicker value={burial.location} onChange={(location) => setBurial('location', location)} fallbackCenter={cemetery?.location} />
          {!burial.location && cemetery?.location && (
            <p className="mt-1 text-xs text-amber-700">Chưa có tọa độ riêng: bản đồ sẽ hiển thị vị trí của "{cemetery.name}".</p>
          )}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">Ảnh ngôi mộ / bia mộ</label>
          <div className="mt-1 flex items-center gap-3">
            {burial.photoUrl ? (
              <img src={burial.photoUrl} alt="Ảnh mộ" className="w-24 h-16 rounded-md object-cover border" />
            ) : (
              <div className="w-24 h-16 rounded-md border border-dashed border-gray-300 bg-gray-50" />
            )}
            <label className="text-sm font-medium text-blue-600 hover:text-blue-800 cursor-pointer">
              {burial.photoUrl ? 'Đổi ảnh…' : 'Tải ảnh lên…'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    // Larger than an avatar so the inscription stays legible, still small enough for localStorage.
                    setBurial('photoUrl', await resizeImageToDataUrl(file, 640, 0.78));
                  } catch (error) {
                    notify({ message: 'Không tải được ảnh', detail: error instanceof Error ? error.message : undefined, tone: 'error' });
                  }
                }}
              />
            </label>
            {burial.photoUrl && <button type="button" onClick={() => setBurial('photoUrl', undefined)} className="text-sm text-gray-500 hover:text-red-600">Xoá ảnh</button>}
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">Ghi chú mộ phần</label>
          <textarea value={burial.notes ?? ''} onChange={(e) => setBurial('notes', e.target.value)} rows={2} placeholder="Hướng mộ, bia ghi, người chăm sóc, lần tu sửa…" className={inputStyle} />
        </div>
      </fieldset>

      <fieldset className="border border-gray-200 rounded-lg p-4 space-y-3">
        <legend className="px-1 text-sm font-semibold text-gray-700">Thờ tự</legend>
        <div>
          <label className="block text-sm font-medium text-gray-700">Nơi thờ</label>
          {placeSelect(PlaceKind.Worship, worship.placeId, worshipPlaces, (id) => setWorship('placeId', id), 'Chưa chọn')}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">Người giữ hương hỏa</label>
          <select value={worship.caretakerId ?? ''} onChange={(e) => setWorship('caretakerId', e.target.value || undefined)} className={inputStyle}>
            <option value="">Chưa chọn</option>
            {peopleList.filter((p) => !p.deathDate).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">Ghi chú thờ tự</label>
          <textarea value={worship.notes ?? ''} onChange={(e) => setWorship('notes', e.target.value)} rows={2} placeholder="Vị trí bài vị, di ảnh, lễ vật giỗ…" className={inputStyle} />
        </div>
      </fieldset>

      <PlaceFormModal
        isOpen={newPlaceKind !== null}
        place={null}
        defaultKind={newPlaceKind ?? PlaceKind.Cemetery}
        peopleList={peopleList}
        onClose={() => setNewPlaceKind(null)}
        onSave={(data) => {
          const id = onAddPlace(data);
          // Link the new place right away in the section it was created from.
          if (data.kind === PlaceKind.Cemetery) setBurial('placeId', id);
          else setWorship('placeId', id);
          setNewPlaceKind(null);
        }}
      />
    </>
  );
};

export default BurialWorshipFields;
