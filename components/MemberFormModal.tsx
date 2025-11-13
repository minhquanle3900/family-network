import React, { useState, useEffect } from 'react';
import { Person, Gender, People } from '../types';
import XIcon from './icons/XIcon';

interface MemberFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (personData: Omit<Person, 'id'> | (Partial<Person> & { id: string })) => void;
  initialData?: Person | null;
  people: People;
  defaultParentIds?: { fatherId?: string; motherId?: string };
}

const MemberFormModal: React.FC<MemberFormModalProps> = ({ isOpen, onClose, onSubmit, initialData, people, defaultParentIds }) => {
  const [formData, setFormData] = useState<Partial<Person>>({});

  useEffect(() => {
    if (initialData) {
      setFormData(initialData);
    } else {
      setFormData({
        gender: Gender.Male,
        fatherId: defaultParentIds?.fatherId,
        motherId: defaultParentIds?.motherId,
        spouseIds: [],
        branch: '',
      });
    }
  }, [initialData, defaultParentIds, isOpen]);

  if (!isOpen) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'spouseIds' && e.target instanceof HTMLSelectElement) {
      const selectedIds = Array.from(e.target.selectedOptions, (option: HTMLOptionElement) => option.value);
      setFormData(prev => ({ ...prev, spouseIds: selectedIds }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) {
      alert('Vui lòng nhập tên.');
      return;
    }
    onSubmit(formData as any);
  };

  const peopleList: Person[] = Object.values(people);
  const males = peopleList.filter(p => p.gender === Gender.Male && p.id !== initialData?.id);
  const females = peopleList.filter(p => p.gender === Gender.Female && p.id !== initialData?.id);
  const potentialSpouses = peopleList.filter(p => p.id !== initialData?.id);
  
  const inputStyle = "mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2 bg-gray-50 focus:border-blue-400 focus:ring focus:ring-blue-300 focus:ring-opacity-50 transition duration-150 ease-in-out";


  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-bold text-gray-800">{initialData ? 'Chỉnh sửa thông tin' : 'Thêm thành viên mới'}</h2>
            <button onClick={onClose} className="text-gray-500 hover:text-gray-800">
              <XIcon className="w-6 h-6" />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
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
                <label className="block text-sm font-medium text-gray-700">Ảnh đại diện (URL)</label>
                <input type="text" name="photoUrl" value={formData.photoUrl || ''} onChange={handleChange} className={inputStyle}/>
              </div>
            </div>
             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Chi/Phái</label>
                <input type="text" name="branch" value={formData.branch || ''} onChange={handleChange} placeholder="VD: Chi 1, Chi 2..." className={inputStyle}/>
              </div>
               <div>
                <label className="block text-sm font-medium text-gray-700">Ngày cưới</label>
                <input type="date" name="weddingDate" value={formData.weddingDate || ''} onChange={handleChange} className={inputStyle}/>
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
              </div>
            </div>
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
              <select 
                name="spouseIds" 
                multiple 
                value={formData.spouseIds || []} 
                onChange={handleChange} 
                className={`${inputStyle} h-32`}
              >
                {potentialSpouses.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Tiểu sử</label>
              <textarea name="bio" value={formData.bio || ''} onChange={handleChange} rows={3} className={inputStyle}></textarea>
            </div>
            <div className="flex justify-end pt-4">
              <button type="button" onClick={onClose} className="bg-gray-200 text-gray-800 px-4 py-2 rounded-md mr-2 hover:bg-gray-300">Hủy</button>
              <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700">Lưu</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default MemberFormModal;