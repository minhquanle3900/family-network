import React, { useState, useEffect, useMemo } from 'react';
import { Person, Gender, People, Place, Places } from '../types';
import BurialWorshipFields from './map/BurialWorshipFields';
import HomesFields from './map/HomesFields';
import ContactFields from './ContactFields';
import { cleanContact } from '../utils/contact';
import XIcon from './icons/XIcon';
import Modal, { Button } from './ui/Modal';
import { getWeddingDate } from '../utils/marriage';
import { formatLunarDate, isoToLunar } from '../utils/lunarCalendar';
import { resizeImageToDataUrl } from '../utils/image';

interface MemberFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (personData: Omit<Person, 'id'> | (Partial<Person> & { id: string })) => void;
  initialData?: Person | null;
  people: People;
  defaultParentIds?: { fatherId?: string; motherId?: string };
  places: Places;
  onAddPlace: (data: Omit<Place, 'id'>) => string;
}

/** Ids of everyone descended from `id` (biological or adoptive), used to block cyclic parent links. */
const getDescendantIds = (people: People, id: string): Set<string> => {
  const result = new Set<string>();
  const queue = [id];
  while (queue.length > 0) {
    const current = queue.shift()!;
    (Object.values(people) as Person[]).forEach((p) => {
      const isChild = p.fatherId === current || p.motherId === current || p.adoptiveFatherId === current || p.adoptiveMotherId === current;
      if (isChild && !result.has(p.id)) {
        result.add(p.id);
        queue.push(p.id);
      }
    });
  }
  return result;
};

const MemberFormModal: React.FC<MemberFormModalProps> = ({ isOpen, onClose, onSubmit, initialData, people, defaultParentIds, places, onAddPlace }) => {
  const [formData, setFormData] = useState<Partial<Person>>({});
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    setErrors([]);
    if (initialData) {
      // Move any legacy single wedding date into the per-marriage map so it is edited per spouse.
      const weddingDates: Record<string, string> = {};
      initialData.spouseIds?.forEach((spouseId) => {
        const spouse = people[spouseId];
        const date = spouse && getWeddingDate(initialData, spouse);
        if (date) weddingDates[spouseId] = date;
      });
      setFormData({ ...initialData, weddingDates, weddingDate: undefined });
    } else {
      setFormData({
        gender: Gender.Male,
        fatherId: defaultParentIds?.fatherId,
        motherId: defaultParentIds?.motherId,
        spouseIds: [],
        weddingDates: {},
        branch: '',
      });
    }
    // `people` is deliberately left out: re-initialising while the form is open would wipe edits.
  }, [initialData, defaultParentIds, isOpen]);

  const peopleList = useMemo(() => Object.values(people) as Person[], [people]);
  // A person's own descendants can never be their parent.
  const excludedParents = useMemo(() => {
    if (!initialData) return new Set<string>();
    const ids = getDescendantIds(people, initialData.id);
    ids.add(initialData.id);
    return ids;
  }, [people, initialData]);

  if (!isOpen) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value || undefined }));
  };

  const spouseIds = formData.spouseIds || [];
  const isUploadedPhoto = !!formData.photoUrl?.startsWith('data:');

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const photoUrl = await resizeImageToDataUrl(file);
      setFormData(prev => ({ ...prev, photoUrl }));
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'Không tải được ảnh.']);
    }
  };

  const addSpouse = (spouseId: string) => {
    if (!spouseId || spouseIds.includes(spouseId)) return;
    setFormData(prev => ({ ...prev, spouseIds: [...(prev.spouseIds || []), spouseId] }));
  };

  const removeSpouse = (spouseId: string) => {
    setFormData(prev => {
      const weddingDates = { ...prev.weddingDates };
      delete weddingDates[spouseId];
      return { ...prev, spouseIds: (prev.spouseIds || []).filter(id => id !== spouseId), weddingDates };
    });
  };

  const setWeddingDate = (spouseId: string, date: string) => {
    setFormData(prev => {
      const weddingDates = { ...prev.weddingDates };
      if (date) weddingDates[spouseId] = date; else delete weddingDates[spouseId];
      return { ...prev, weddingDates };
    });
  };

  const validate = (): string[] => {
    const problems: string[] = [];
    if (!formData.name?.trim()) problems.push('Vui lòng nhập tên.');
    if (formData.birthDate && formData.deathDate && formData.deathDate < formData.birthDate) {
      problems.push('Ngày mất không thể trước ngày sinh.');
    }
    const parentChecks: [string | undefined, string][] = [
      [formData.fatherId, 'Cha (ruột)'], [formData.motherId, 'Mẹ (ruột)'],
      [formData.adoptiveFatherId, 'Cha (nuôi)'], [formData.adoptiveMotherId, 'Mẹ (nuôi)'],
    ];
    parentChecks.forEach(([parentId, label]) => {
      const parent = parentId ? people[parentId] : undefined;
      if (parent?.birthDate && formData.birthDate && parent.birthDate >= formData.birthDate) {
        problems.push(`${label} (${parent.name}) phải sinh trước người con.`);
      }
    });
    Object.entries(formData.weddingDates || {}).forEach(([spouseId, date]) => {
      if (formData.birthDate && date < formData.birthDate) {
        problems.push(`Ngày cưới với ${people[spouseId]?.name ?? 'vợ/chồng'} không thể trước ngày sinh.`);
      }
    });
    return problems;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const problems = validate();
    setErrors(problems);
    if (problems.length > 0) {
      document.getElementById('member-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    // Drop empty addresses and contact rows; set them to undefined explicitly so clearing them on edit sticks.
    const homes = formData.homes?.filter((h) => h.address.trim() || h.location);
    onSubmit({
      ...formData,
      name: formData.name!.trim(),
      homes: homes?.length ? homes : undefined,
      contact: cleanContact(formData.contact),
    } as Omit<Person, 'id'> | (Partial<Person> & { id: string }));
  };

  const parentOptions = (gender: Gender) =>
    peopleList.filter(p => p.gender === gender && !excludedParents.has(p.id));
  const males = parentOptions(Gender.Male);
  const females = parentOptions(Gender.Female);
  const potentialSpouses = peopleList.filter(p => p.id !== initialData?.id && !spouseIds.includes(p.id));
  const lunarDeath = isoToLunar(formData.deathDate);

  const inputStyle = "mt-1 block w-full border border-gray-300 rounded-lg p-2 bg-white text-sm focus:outline-hidden focus:border-blue-500 focus:ring-3 focus:ring-blue-300/40 transition";

  const sections = [
    { id: 'basic', label: 'Cơ bản' },
    { id: 'family', label: 'Gia đình' },
    ...(!formData.deathDate || formData.contact || formData.homes?.length ? [{ id: 'contact', label: 'Liên hệ & nhà ở' }] : []),
    { id: 'memorial', label: 'Mộ phần & thờ tự' },
  ];
  const scrollTo = (id: string) => document.getElementById(`member-form-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={initialData ? `Sửa thông tin: ${initialData.name}` : 'Thêm thành viên mới'}
      subtitle={initialData ? 'Các thay đổi được lưu khi bấm "Lưu"' : 'Chỉ cần tên; các mục khác có thể bổ sung sau'}
      padded={false}
      footer={
        <>
          {errors.length > 0 && <span className="text-sm text-red-600 font-medium">Còn {errors.length} lỗi cần sửa</span>}
          <Button className="ml-auto" onClick={onClose}>Hủy</Button>
          <Button tone="primary" type="submit" form="member-form">{initialData ? 'Lưu thay đổi' : 'Thêm thành viên'}</Button>
        </>
      }
    >
      {/* Section shortcuts, pinned while the long form scrolls. */}
      <nav className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b px-5 md:px-6 py-2 flex gap-1.5 overflow-x-auto no-scrollbar" aria-label="Các mục của biểu mẫu">
        {sections.map((sec) => (
          <button key={sec.id} type="button" onClick={() => scrollTo(sec.id)} className="px-3 py-1 rounded-full bg-gray-100 text-xs font-semibold text-gray-700 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap">
            {sec.label}
          </button>
        ))}
      </nav>
          <form id="member-form" onSubmit={handleSubmit} className="space-y-4 px-5 md:px-6 py-5" noValidate>
            {errors.length > 0 && (
              <ul className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3 list-disc list-inside" role="alert">
                {errors.map(error => <li key={error}>{error}</li>)}
              </ul>
            )}
            <FormSection id="basic" title="Thông tin cơ bản" />
            <div>
              <label className="block text-sm font-medium text-gray-700">Tên đầy đủ</label>
              <input type="text" name="name" value={formData.name || ''} onChange={handleChange} required className={inputStyle}/>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Giới tính</label>
                <select name="gender" value={formData.gender || ''} onChange={handleChange} className={inputStyle}>
                  {Object.values(Gender).map(g => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Chi/Phái</label>
                <input type="text" name="branch" value={formData.branch || ''} onChange={handleChange} placeholder="VD: Chi 1, Chi 2..." className={inputStyle}/>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Vai vế / danh xưng <span className="font-normal text-gray-400">(tuỳ chọn)</span></label>
              <input type="text" name="title" value={formData.title || ''} onChange={handleChange} placeholder="VD: Trưởng tộc, Cháu đích tôn — để trống để tự xác định" className={inputStyle}/>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Ảnh đại diện</label>
              <div className="mt-1 flex items-center gap-3">
                {formData.photoUrl ? (
                  <img src={formData.photoUrl} alt="" className="w-14 h-14 rounded-full object-cover border border-gray-200 shrink-0" />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-gray-100 border border-dashed border-gray-300 shrink-0" />
                )}
                <div className="flex-1 min-w-0 space-y-2">
                  {isUploadedPhoto ? (
                    <p className="text-sm text-gray-600">Ảnh đã tải lên từ máy</p>
                  ) : (
                    <input type="url" name="photoUrl" value={formData.photoUrl || ''} onChange={handleChange} placeholder="Dán đường dẫn ảnh https://..." className={`${inputStyle} mt-0!`}/>
                  )}
                  <div className="flex items-center gap-3 text-sm">
                    <label className="text-blue-600 hover:text-blue-800 cursor-pointer font-medium">
                      Tải ảnh từ máy…
                      <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                    </label>
                    {formData.photoUrl && (
                      <button type="button" onClick={() => setFormData(prev => ({ ...prev, photoUrl: undefined }))} className="text-gray-500 hover:text-red-600">
                        Xoá ảnh
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Ngày sinh</label>
                <input type="date" name="birthDate" value={formData.birthDate || ''} onChange={handleChange} className={inputStyle}/>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Ngày mất</label>
                <input type="date" name="deathDate" value={formData.deathDate || ''} onChange={handleChange} className={inputStyle}/>
                {lunarDeath && <p className="mt-1 text-xs text-gray-500">Âm lịch: {formatLunarDate(lunarDeath)} (ngày giỗ)</p>}
              </div>
            </div>
            <FormSection id="family" title="Gia đình" hint="Cha mẹ ruột, cha mẹ nuôi, vợ/chồng và ngày cưới" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Cha (ruột)</label>
                <select name="fatherId" value={formData.fatherId || ''} onChange={handleChange} className={inputStyle}>
                  <option value="">Không rõ</option>
                  {males.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Mẹ (ruột)</label>
                <select name="motherId" value={formData.motherId || ''} onChange={handleChange} className={inputStyle}>
                  <option value="">Không rõ</option>
                  {females.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Cha (nuôi)</label>
                <select name="adoptiveFatherId" value={formData.adoptiveFatherId || ''} onChange={handleChange} className={inputStyle}>
                  <option value="">Không có</option>
                  {males.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Mẹ (nuôi)</label>
                <select name="adoptiveMotherId" value={formData.adoptiveMotherId || ''} onChange={handleChange} className={inputStyle}>
                  <option value="">Không có</option>
                  {females.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Vợ/Chồng</label>
              {spouseIds.length > 0 && (
                <ul className="mt-1 space-y-2">
                  {spouseIds.map(spouseId => (
                    <li key={spouseId} className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-md p-2">
                      <span className="flex-1 text-sm font-medium text-gray-800 truncate">{people[spouseId]?.name ?? spouseId}</span>
                      <label className="text-xs text-gray-500" htmlFor={`wedding-${spouseId}`}>Ngày cưới</label>
                      <input
                        id={`wedding-${spouseId}`}
                        type="date"
                        value={formData.weddingDates?.[spouseId] || ''}
                        onChange={(e) => setWeddingDate(spouseId, e.target.value)}
                        className="border border-gray-300 rounded-md p-1 text-sm bg-white"
                      />
                      <button type="button" onClick={() => removeSpouse(spouseId)} className="p-1 text-gray-500 hover:text-red-600" title="Bỏ liên kết" aria-label={`Bỏ liên kết với ${people[spouseId]?.name ?? ''}`}>
                        <XIcon className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <select value="" onChange={(e) => addSpouse(e.target.value)} className={inputStyle} aria-label="Thêm vợ/chồng">
                <option value="">+ Thêm vợ/chồng…</option>
                {potentialSpouses.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Tiểu sử</label>
              <textarea name="bio" value={formData.bio || ''} onChange={handleChange} rows={3} className={inputStyle}></textarea>
            </div>
            {sections.some((sec) => sec.id === 'contact') && <FormSection id="contact" title="Liên hệ & nhà ở" hint="Để họ hàng gọi điện, nhắn Zalo, ghé thăm" />}
            {/* Contact details and homes are for the living, but kept editable if already filled in. */}
            {(!formData.deathDate || formData.contact) && (
              <ContactFields contact={formData.contact} onChange={(contact) => setFormData(prev => ({ ...prev, contact }))} />
            )}
            {(!formData.deathDate || (formData.homes?.length ?? 0) > 0) && (
              <HomesFields
                homes={formData.homes ?? []}
                onChange={(homes) => setFormData(prev => ({ ...prev, homes }))}
                personId={initialData?.id}
                spouseIds={formData.spouseIds ?? []}
                people={people}
              />
            )}
            <FormSection id="memorial" title="Mộ phần & thờ tự" />
            {formData.deathDate || formData.burial || formData.worship ? (
              <BurialWorshipFields
                burial={formData.burial}
                worship={formData.worship}
                onBurialChange={(burial) => setFormData(prev => ({ ...prev, burial }))}
                onWorshipChange={(worship) => setFormData(prev => ({ ...prev, worship }))}
                places={places}
                peopleList={peopleList}
                onAddPlace={onAddPlace}
              />
            ) : (
              <p className="text-sm text-gray-500 bg-gray-50 rounded-md p-3">Nhập <b>ngày mất</b> để thêm thông tin mộ phần, tọa độ và nơi thờ tự.</p>
            )}
          </form>
    </Modal>
  );
};

/** Heading that the section shortcuts scroll to. */
const FormSection: React.FC<{ id: string; title: string; hint?: string }> = ({ id, title, hint }) => (
  <div id={`member-form-${id}`} className="scroll-mt-14 pt-2 first:pt-0">
    <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide">{title}</h3>
    {hint && <p className="text-xs text-gray-500">{hint}</p>}
  </div>
);

export default MemberFormModal;
