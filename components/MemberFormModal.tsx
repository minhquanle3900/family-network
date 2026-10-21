import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Person, Gender, People, Place, Places } from '../types';
import BurialWorshipFields from './map/BurialWorshipFields';
import HomesFields from './map/HomesFields';
import ContactFields from './ContactFields';
import { cleanContact } from '../utils/contact';
import XIcon from './icons/XIcon';
import Modal, { Button } from './ui/Modal';
import { getWeddingDate } from '../utils/marriage';
import { formatLunarDate, isoToLunar } from '../utils/lunarCalendar';
import { dateYear, isDefinitelyBefore, isFullDate, isRecordedDeceased, lifeYears } from '../utils/dates';
import DateInput from './DateInput';
import PersonPicker, { normalizeName } from './relationship/PersonPicker';
import PersonSelect from './relationship/PersonSelect';
import { resizeImageToDataUrl } from '../utils/image';

interface MemberFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (personData: Omit<Person, 'id'> | (Partial<Person> & { id: string })) => void;
  initialData?: Person | null;
  people: People;
  defaultParentIds?: { fatherId?: string; motherId?: string };
  /** Adding the father or mother of someone already in the tree. */
  parentOf?: { child: Person; role: 'father' | 'mother' };
  /** Adding the husband or wife of someone already in the tree. */
  spouseOf?: Person;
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

const MemberFormModal: React.FC<MemberFormModalProps> = ({ isOpen, onClose, onSubmit, initialData, people, defaultParentIds, parentOf, spouseOf, places, onAddPlace }) => {
  const [formData, setFormData] = useState<Partial<Person>>({});
  const [errors, setErrors] = useState<string[]>([]);
  /** Date fields whose text is not a valid date yet. */
  const [invalidDates, setInvalidDates] = useState<ReadonlySet<string>>(new Set());
  const setDateValidity = useCallback((field: string, valid: boolean) => {
    setInvalidDates((prev) => {
      if (prev.has(field) === !valid) return prev;
      const next = new Set(prev);
      if (valid) next.delete(field); else next.add(field);
      return next;
    });
  }, []);

  useEffect(() => {
    setErrors([]);
    setInvalidDates(new Set());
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
        gender: parentOf?.role === 'mother' || spouseOf?.gender === Gender.Male ? Gender.Female : Gender.Male,
        fatherId: defaultParentIds?.fatherId,
        motherId: defaultParentIds?.motherId,
        spouseIds: spouseOf ? [spouseOf.id] : [],
        weddingDates: {},
        // A child joins the father's (else the mother's) branch; a spouse joins the partner's.
        branch: (defaultParentIds?.fatherId && people[defaultParentIds.fatherId]?.branch)
          || (defaultParentIds?.motherId && people[defaultParentIds.motherId]?.branch)
          || spouseOf?.branch || '',
      });
    }
    // `people` is deliberately left out: re-initialising while the form is open would wipe edits.
  }, [initialData, defaultParentIds, parentOf, spouseOf, isOpen]);

  const peopleList = useMemo(() => Object.values(people) as Person[], [people]);
  // Same name (ignoring accents and case) and a compatible birth year: likely entered twice.
  const nameKey = normalizeName(formData.name?.trim() ?? '').replace(/\s+/g, ' ');
  const possibleDuplicates = useMemo(() => {
    if (nameKey.length < 3) return [];
    const year = dateYear(formData.birthDate);
    return peopleList.filter((p) => p.id !== initialData?.id
      && normalizeName(p.name).replace(/\s+/g, ' ') === nameKey
      && (year === null || dateYear(p.birthDate) === null || dateYear(p.birthDate) === year)).slice(0, 3);
  }, [nameKey, formData.birthDate, peopleList, initialData?.id]);
  const getPerson = (id: string) => people[id];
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
    if (invalidDates.size > 0) problems.push('Có ngày chưa đúng dạng — ví dụ 15/3/1950, 3/1950 hoặc 1950.');
    if (isDefinitelyBefore(formData.deathDate, formData.birthDate)) {
      problems.push('Ngày mất không thể trước ngày sinh.');
    }
    if (formData.deathLunar && !(formData.deathLunar.day && formData.deathLunar.month)) {
      problems.push('Ngày giỗ âm lịch cần cả ngày và tháng.');
    }
    const parentChecks: [string | undefined, string][] = [
      [formData.fatherId, 'Cha (ruột)'], [formData.motherId, 'Mẹ (ruột)'],
      [formData.adoptiveFatherId, 'Cha (nuôi)'], [formData.adoptiveMotherId, 'Mẹ (nuôi)'],
    ];
    parentChecks.forEach(([parentId, label]) => {
      const parent = parentId ? people[parentId] : undefined;
      if (parent && (parent.birthDate === formData.birthDate && isFullDate(parent.birthDate) || isDefinitelyBefore(formData.birthDate, parent.birthDate))) {
        problems.push(`${label} (${parent.name}) phải sinh trước người con.`);
      }
    });
    Object.entries(formData.weddingDates || {}).forEach(([spouseId, date]) => {
      if (isDefinitelyBefore(date, formData.birthDate)) {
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
      // A full death date gives the giỗ itself, and any death date makes the "đã mất" flag redundant.
      deathLunar: isFullDate(formData.deathDate) ? undefined : formData.deathLunar,
      deceased: formData.deathDate ? undefined : formData.deceased || undefined,
      // Per-marriage dates only for someone with a spouse, so saving an unmarried person changes nothing there.
      weddingDates: formData.spouseIds?.length || Object.keys(formData.weddingDates ?? {}).length ? formData.weddingDates : undefined,
      birthDateApprox: formData.birthDate ? formData.birthDateApprox || undefined : undefined,
      deathDateApprox: formData.deathDate ? formData.deathDateApprox || undefined : undefined,
    } as Omit<Person, 'id'> | (Partial<Person> & { id: string }));
  };

  const parentOptions = (gender: Gender) =>
    peopleList.filter(p => p.gender === gender && !excludedParents.has(p.id));
  const males = parentOptions(Gender.Male);
  const females = parentOptions(Gender.Female);
  const potentialSpouses = peopleList.filter(p => p.id !== initialData?.id && !spouseIds.includes(p.id));
  const lunarDeath = isoToLunar(formData.deathDate);
  const deceased = isRecordedDeceased(formData);
  const setDeathLunar = (part: 'day' | 'month', value: string) => setFormData(prev => {
    const next = { day: prev.deathLunar?.day ?? 0, month: prev.deathLunar?.month ?? 0, [part]: Number(value) };
    return { ...prev, deathLunar: next.day || next.month ? next : undefined };
  });

  const inputStyle = "mt-1 block w-full border border-gray-300 rounded-lg p-2 bg-white text-sm focus:outline-hidden focus:border-blue-500 focus:ring-3 focus:ring-blue-300/40 transition";

  const sections = [
    { id: 'basic', label: 'Cơ bản' },
    { id: 'family', label: 'Gia đình' },
    ...(!deceased || formData.contact || formData.homes?.length ? [{ id: 'contact', label: 'Liên hệ & nhà ở' }] : []),
    { id: 'memorial', label: 'Mộ phần & thờ tự' },
  ];
  const scrollTo = (id: string) => document.getElementById(`member-form-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={initialData ? `Sửa thông tin: ${initialData.name}`
        : parentOf ? `Thêm ${parentOf.role === 'father' ? 'cha' : 'mẹ'} của ${parentOf.child.name}`
        : spouseOf ? `Thêm ${spouseOf.gender === Gender.Female ? 'chồng' : 'vợ'} của ${spouseOf.name}`
        : 'Thêm thành viên mới'}
      subtitle={initialData ? 'Các thay đổi được lưu khi bấm "Lưu"' : parentOf ? 'Người mới sẽ được nối làm cha/mẹ ruột theo giới tính chọn bên dưới' : 'Chỉ cần tên; các mục khác có thể bổ sung sau'}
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
              {possibleDuplicates.length > 0 && (
                <p className="mt-1 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1.5" role="status">
                  Đã có trong gia phả: {possibleDuplicates.map((p) => `${p.name}${lifeYears(p) ? ` (${lifeYears(p)})` : ''}${p.branch ? `, ${p.branch}` : ''}`).join('; ')}.
                  {' '}Kiểm tra để tránh nhập trùng một người.
                </p>
              )}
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
              <DateInput
                label="Ngày sinh"
                value={formData.birthDate}
                onChange={(birthDate) => setFormData(prev => ({ ...prev, birthDate }))}
                onValidityChange={(valid) => setDateValidity('birthDate', valid)}
                approx={formData.birthDateApprox}
                onApproxChange={(birthDateApprox) => setFormData(prev => ({ ...prev, birthDateApprox }))}
                hint="Không rõ ngày thì ghi tháng/năm hoặc chỉ năm"
              />
              <div>
                <DateInput
                  label="Ngày mất"
                  value={formData.deathDate}
                  onChange={(deathDate) => setFormData(prev => ({ ...prev, deathDate }))}
                  onValidityChange={(valid) => setDateValidity('deathDate', valid)}
                  approx={formData.deathDateApprox}
                  onApproxChange={(deathDateApprox) => setFormData(prev => ({ ...prev, deathDateApprox }))}
                  hint={lunarDeath ? `Âm lịch: ${formatLunarDate(lunarDeath)} (ngày giỗ)` : undefined}
                />
                {!formData.deathDate && (
                  <label className="mt-2 flex items-center gap-2 text-sm text-gray-700">
                    <input type="checkbox" checked={!!formData.deceased} onChange={(e) => setFormData(prev => ({ ...prev, deceased: e.target.checked || undefined }))} />
                    Đã mất, không rõ ngày
                  </label>
                )}
              </div>
            </div>
            {(formData.deceased || (formData.deathDate && !isFullDate(formData.deathDate)) || formData.deathLunar) && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3">
                <p className="text-sm font-medium text-amber-900">Ngày giỗ (âm lịch)</p>
                <p className="text-xs text-amber-800/80">Không rõ ngày mất dương lịch nhưng biết ngày giỗ thì ghi ở đây để nhắc giỗ hằng năm.</p>
                <div className="mt-2 flex items-center gap-2 text-sm">
                  <span>Ngày</span>
                  <select value={formData.deathLunar?.day || ''} onChange={(e) => setDeathLunar('day', e.target.value)} className="border border-gray-300 rounded-md p-1.5 bg-white" aria-label="Ngày giỗ âm lịch">
                    <option value="">–</option>
                    {Array.from({ length: 30 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                  </select>
                  <span>tháng</span>
                  <select value={formData.deathLunar?.month || ''} onChange={(e) => setDeathLunar('month', e.target.value)} className="border border-gray-300 rounded-md p-1.5 bg-white" aria-label="Tháng giỗ âm lịch">
                    <option value="">–</option>
                    {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i === 0 ? 'Giêng' : i === 11 ? 'Chạp' : i + 1}</option>)}
                  </select>
                  <span>âm lịch</span>
                </div>
              </div>
            )}
            <FormSection id="family" title="Gia đình" hint="Cha mẹ ruột, cha mẹ nuôi, vợ/chồng và ngày cưới" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <PersonSelect label="Cha (ruột)" value={formData.fatherId} candidates={males} emptyText="Không rõ" getPerson={getPerson} onChange={(fatherId) => setFormData(prev => ({ ...prev, fatherId }))} />
              <PersonSelect label="Mẹ (ruột)" value={formData.motherId} candidates={females} emptyText="Không rõ" getPerson={getPerson} onChange={(motherId) => setFormData(prev => ({ ...prev, motherId }))} />
              <PersonSelect label="Cha (nuôi)" value={formData.adoptiveFatherId} candidates={males} emptyText="Không có" getPerson={getPerson} onChange={(adoptiveFatherId) => setFormData(prev => ({ ...prev, adoptiveFatherId }))} />
              <PersonSelect label="Mẹ (nuôi)" value={formData.adoptiveMotherId} candidates={females} emptyText="Không có" getPerson={getPerson} onChange={(adoptiveMotherId) => setFormData(prev => ({ ...prev, adoptiveMotherId }))} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Vợ/Chồng</label>
              {spouseIds.length > 0 && (
                <ul className="mt-1 space-y-2">
                  {spouseIds.map(spouseId => (
                    <li key={spouseId} className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-md p-2">
                      <span className="flex-1 text-sm font-medium text-gray-800 truncate">{people[spouseId]?.name ?? spouseId}</span>
                      <span className="text-xs text-gray-500 whitespace-nowrap">Ngày cưới</span>
                      <DateInput
                        compact
                        label={`Ngày cưới với ${people[spouseId]?.name ?? ''}`}
                        value={formData.weddingDates?.[spouseId]}
                        onChange={(date) => setWeddingDate(spouseId, date ?? '')}
                        onValidityChange={(valid) => setDateValidity(`wedding-${spouseId}`, valid)}
                        className="w-36 shrink-0"
                        inputClassName="p-1!"
                      />
                      <button type="button" onClick={() => removeSpouse(spouseId)} className="p-1 text-gray-500 hover:text-red-600" title="Bỏ liên kết" aria-label={`Bỏ liên kết với ${people[spouseId]?.name ?? ''}`}>
                        <XIcon className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-1">
                <PersonPicker people={potentialSpouses} placeholder="+ Thêm vợ/chồng — gõ tên để chọn" ariaLabel="Thêm vợ/chồng" onPick={(p) => addSpouse(p.id)} />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Tiểu sử</label>
              <textarea name="bio" value={formData.bio || ''} onChange={handleChange} rows={3} className={inputStyle}></textarea>
            </div>
            {sections.some((sec) => sec.id === 'contact') && <FormSection id="contact" title="Liên hệ & nhà ở" hint="Để họ hàng gọi điện, nhắn Zalo, ghé thăm" />}
            {/* Contact details and homes are for the living, but kept editable if already filled in. */}
            {(!deceased || formData.contact) && (
              <ContactFields contact={formData.contact} onChange={(contact) => setFormData(prev => ({ ...prev, contact }))} />
            )}
            {(!deceased || (formData.homes?.length ?? 0) > 0) && (
              <HomesFields
                homes={formData.homes ?? []}
                onChange={(homes) => setFormData(prev => ({ ...prev, homes }))}
                personId={initialData?.id}
                spouseIds={formData.spouseIds ?? []}
                people={people}
              />
            )}
            <FormSection id="memorial" title="Mộ phần & thờ tự" />
            {deceased || formData.burial || formData.worship ? (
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
              <p className="text-sm text-gray-500 bg-gray-50 rounded-md p-3">Nhập <b>ngày mất</b> (hoặc đánh dấu <b>đã mất</b>) để thêm thông tin mộ phần, tọa độ và nơi thờ tự.</p>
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
