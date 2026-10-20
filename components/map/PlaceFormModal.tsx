import React, { useEffect, useState } from 'react';
import { Person, Place, PlaceKind } from '../../types';
import Modal, { Button } from '../ui/Modal';
import LazyLocationPicker from './LazyLocationPicker';
import { isDeceased } from '../../utils/dates';

interface PlaceFormModalProps {
  isOpen: boolean;
  /** Existing place to edit, or null to create one. */
  place: Place | null;
  /** Kind preselected when creating (e.g. from the burial section of a member form). */
  defaultKind?: PlaceKind;
  peopleList: Person[];
  onClose: () => void;
  onSave: (data: Omit<Place, 'id'>, id?: string) => void;
  onDelete?: (id: string) => void;
}

export const PLACE_KIND_LABELS: Record<PlaceKind, string> = {
  [PlaceKind.Cemetery]: 'Nghĩa trang / khu mộ',
  [PlaceKind.Worship]: 'Nơi thờ tự (nhà thờ họ, từ đường, chùa, nhà riêng…)',
};

const PlaceFormModal: React.FC<PlaceFormModalProps> = ({ isOpen, place, defaultKind = PlaceKind.Cemetery, peopleList, onClose, onSave, onDelete }) => {
  const [form, setForm] = useState<Omit<Place, 'id'>>({ name: '', kind: defaultKind });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setForm(place ? { ...place } : { name: '', kind: defaultKind });
  }, [isOpen, place, defaultKind]);

  if (!isOpen) return null;

  const set = <K extends keyof Omit<Place, 'id'>>(key: K, value: Omit<Place, 'id'>[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Nested inside the member form's <form>: keep the submit from reaching it.
    e.stopPropagation();
    if (!form.name.trim()) {
      setError('Vui lòng nhập tên địa điểm.');
      return;
    }
    onSave({ ...form, name: form.name.trim(), address: form.address?.trim() || undefined, notes: form.notes?.trim() || undefined }, place?.id);
  };

  const inputStyle = 'mt-1 block w-full border border-gray-300 rounded-lg p-2 bg-white text-sm focus:outline-hidden focus:border-blue-500 focus:ring-3 focus:ring-blue-300/40';
  const living = peopleList.filter((p) => !isDeceased(p));

  // Modal renders in a portal: this dialog can be opened from inside the member form, and <form>s must not nest.
  return (
    <Modal
      open
      onClose={onClose}
      layer={60}
      title={place ? `Sửa địa điểm: ${place.name}` : 'Thêm địa điểm'}
      subtitle="Nghĩa trang, khu mộ, nhà thờ họ, từ đường, chùa…"
      footer={
        <>
          {place && onDelete && <Button tone="ghost" className="text-red-600! hover:bg-red-50!" onClick={() => onDelete(place.id)}>Xoá địa điểm</Button>}
          <Button className="ml-auto" onClick={onClose}>Hủy</Button>
          <Button tone="primary" type="submit" form="place-form">Lưu</Button>
        </>
      }
    >
        <form id="place-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && <p className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-md p-3" role="alert">{error}</p>}
          <div>
            <label className="block text-sm font-medium text-gray-700">Loại địa điểm</label>
            <select value={form.kind} onChange={(e) => set('kind', e.target.value as PlaceKind)} className={inputStyle}>
              {Object.values(PlaceKind).map((kind) => <option key={kind} value={kind}>{PLACE_KIND_LABELS[kind]}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Tên</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder={form.kind === PlaceKind.Cemetery ? 'VD: Nghĩa trang dòng họ Nguyễn' : 'VD: Nhà thờ họ Nguyễn'}
              className={inputStyle}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Địa chỉ</label>
            <input type="text" value={form.address ?? ''} onChange={(e) => set('address', e.target.value)} placeholder="Thôn, xã, huyện, tỉnh" className={inputStyle} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Người trông nom</label>
            <select value={form.caretakerId ?? ''} onChange={(e) => set('caretakerId', e.target.value || undefined)} className={inputStyle}>
              <option value="">Chưa chọn</option>
              {living.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tọa độ</label>
            <LazyLocationPicker value={form.location} onChange={(location) => set('location', location)} markerKind={form.kind === PlaceKind.Cemetery ? 'cemetery' : 'worship'} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Ghi chú</label>
            <textarea value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} rows={3} placeholder="Đường đi, sơ đồ khu mộ, lịch giỗ chạp, người liên hệ…" className={inputStyle} />
          </div>
        </form>
    </Modal>
  );
};

export default PlaceFormModal;
