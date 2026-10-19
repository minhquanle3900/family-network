import React from 'react';
import { Person, Gender } from '../types';
import UserIcon from './icons/UserIcon';
import PencilIcon from './icons/PencilIcon';
import TrashIcon from './icons/TrashIcon';
import { calculateAge, calculateAgeInMonths, MAX_PLAUSIBLE_AGE } from '../utils/calculateAge';
import MaleIcon from './icons/MaleIcon';
import FemaleIcon from './icons/FemaleIcon';

interface ListViewProps {
  peopleList: Person[];
  getPerson: (id: string | undefined) => Person | undefined;
  onView: (person: Person) => void;
  onEdit: (person: Person) => void;
  onDelete: (id: string) => void;
}

const ListView: React.FC<ListViewProps> = ({ peopleList, getPerson, onView, onEdit, onDelete }) => {
  if (peopleList.length === 0) {
    return (
      <div className="text-center bg-white p-12 rounded-lg shadow-md">
        <h2 className="text-2xl font-semibold mb-4">Chưa có thành viên nào</h2>
        <p className="text-gray-600">Bắt đầu bằng cách nhấn vào nút "Thêm Thành Viên".</p>
      </div>
    );
  }
  
  const AGE_LONGEVITY_THRESHOLD = 60;

  return (
    <div className="bg-white rounded-lg shadow-md overflow-hidden">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tên</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Chi/Phái</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Ngày sinh</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tuổi</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Cha/Mẹ</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Vợ/Chồng</th>
              <th scope="col" className="relative px-6 py-3">
                <span className="sr-only">Hành động</span>
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {peopleList.map((person) => {
              const father = getPerson(person.fatherId);
              const mother = getPerson(person.motherId);
              const adoptiveFather = getPerson(person.adoptiveFatherId);
              const adoptiveMother = getPerson(person.adoptiveMotherId);
              const spouses = person.spouseIds?.map(id => getPerson(id)).filter((p): p is Person => !!p) ?? [];
              const isDeceased = !!person.deathDate;
              const age = calculateAge(person.birthDate, person.deathDate);

              return (
                <tr key={person.id} onClick={() => onView(person)} className={`hover:bg-gray-100 cursor-pointer transition-colors ${isDeceased ? 'bg-gray-50' : ''}`}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <div className="shrink-0 h-10 w-10">
                        {person.photoUrl ? (
                          <img className={`h-10 w-10 rounded-full object-cover ${isDeceased ? 'grayscale' : ''}`} src={person.photoUrl} alt={person.name} />
                        ) : (
                          <div className={`h-10 w-10 rounded-full bg-gray-200 flex items-center justify-center ${isDeceased ? 'grayscale' : ''}`}>
                            <UserIcon className="h-6 w-6 text-gray-500" />
                          </div>
                        )}
                      </div>
                      <div className="ml-4">
                        <div className={`text-sm font-medium ${isDeceased ? 'text-gray-700' : 'text-gray-900'} flex items-center gap-1.5`}>
                          {person.name}
                          <span className="inline-flex" title="Nam">{person.gender === Gender.Male && <MaleIcon className="w-3.5 h-3.5 text-blue-500" />}</span>
                          <span className="inline-flex" title="Nữ">{person.gender === Gender.Female && <FemaleIcon className="w-3.5 h-3.5 text-pink-500" />}</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {person.branch ? (
                        <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-indigo-100 text-indigo-800">
                            {person.branch}
                        </span>
                    ) : (
                        <span className="text-sm text-gray-500">N/A</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">{person.birthDate || 'N/A'}</div>
                    {person.deathDate && <div className="text-sm text-gray-500">Mất: {person.deathDate}</div>}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {age !== null ? (
                      <span className={`text-sm font-semibold ${isDeceased ? 'text-gray-600' : 'text-green-700'}`}>
                        {(() => {
                            if (!isDeceased) {
                                return age > MAX_PLAUSIBLE_AGE ? 'Chưa rõ ngày mất' : `${age} tuổi`;
                            }

                            // Deceased
                            if (age < 1 && person.birthDate && person.deathDate) {
                                const ageInMonths = calculateAgeInMonths(person.birthDate, person.deathDate);
                                if (ageInMonths > 0) {
                                    return `Hưởng dương ${ageInMonths} tháng`;
                                }
                                return `Hưởng dương`;
                            }
                            
                            if (age >= AGE_LONGEVITY_THRESHOLD) {
                                return `Thọ ${age} tuổi`;
                            }

                            return `Hưởng dương ${age} tuổi`;
                        })()}
                      </span>
                    ) : (
                      <span className="text-sm text-gray-500">N/A</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {father && <div>Cha: {father.name} (ruột)</div>}
                    {mother && <div>Mẹ: {mother.name} (ruột)</div>}
                    {adoptiveFather && <div>Cha: {adoptiveFather.name} (nuôi)</div>}
                    {adoptiveMother && <div>Mẹ: {adoptiveMother.name} (nuôi)</div>}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {spouses.length > 0 ? spouses.map(s => s.name).join(', ') : 'Chưa có'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <div className="flex items-center justify-end space-x-2">
                       <button onClick={(e) => { e.stopPropagation(); onEdit(person); }} className="p-2 text-blue-600 hover:text-blue-900 hover:bg-blue-100 rounded-full transition-colors" title="Chỉnh sửa">
                          <PencilIcon className="w-5 h-5" />
                       </button>
                       <button onClick={(e) => { e.stopPropagation(); onDelete(person.id); }} className="p-2 text-red-600 hover:text-red-900 hover:bg-red-100 rounded-full transition-colors" title="Xóa">
                           <TrashIcon className="w-5 h-5" />
                       </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ListView;