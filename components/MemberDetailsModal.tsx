import React from 'react';
import { Person, Gender } from '../types';
import UserIcon from './icons/UserIcon';
import XIcon from './icons/XIcon';
import { calculateAge, calculateAgeInMonths, MAX_PLAUSIBLE_AGE } from '../utils/calculateAge';
import MaleIcon from './icons/MaleIcon';
import FemaleIcon from './icons/FemaleIcon';
import { getWeddingDate } from '../utils/marriage';
import { formatLunarDate, isoToLunar } from '../utils/lunarCalendar';

interface MemberDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  person: Person | null;
  getPerson: (id: string | undefined) => Person | undefined;
}

const DetailItem: React.FC<{ label: string, value?: string | number | null }> = ({ label, value }) => {
    if (!value && value !== 0) return null;
    return (
        <div>
            <p className="text-sm font-medium text-gray-500">{label}</p>
            <p className="text-lg text-gray-800">{value}</p>
        </div>
    );
};

const MemberDetailsModal: React.FC<MemberDetailsModalProps> = ({ isOpen, onClose, person, getPerson }) => {
  if (!isOpen || !person) return null;

  const father = getPerson(person.fatherId);
  const mother = getPerson(person.motherId);
  const adoptiveFather = getPerson(person.adoptiveFatherId);
  const adoptiveMother = getPerson(person.adoptiveMotherId);
  const spouses = person.spouseIds?.map(id => getPerson(id)).filter((p): p is Person => !!p) ?? [];
  const isDeceased = !!person.deathDate;
  const lunarDeath = isoToLunar(person.deathDate);
  const age = calculateAge(person.birthDate, person.deathDate);
  const AGE_LONGEVITY_THRESHOLD = 60;
  
  const ageLabel = isDeceased 
    ? (age !== null && age >= AGE_LONGEVITY_THRESHOLD ? "Thọ" : "Hưởng dương")
    : "Tuổi";

  const getAgeDisplay = () => {
    if (age === null) return 'N/A';

    if (isDeceased) {
        if (age < 1 && person.birthDate && person.deathDate) {
            const ageInMonths = calculateAgeInMonths(person.birthDate, person.deathDate);
            if (ageInMonths > 0) {
                return `${ageInMonths} tháng tuổi`;
            }
            return `dưới 1 tháng`;
        }
        return `${age} tuổi`;
    }

    return age > MAX_PLAUSIBLE_AGE ? `Chưa rõ ngày mất (sinh cách đây ${age} năm)` : `${age} tuổi`;
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex justify-center items-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex justify-between items-start">
             <div className="flex items-center space-x-4">
                {person.photoUrl ? (
                    <img src={person.photoUrl} alt={person.name} className={`w-24 h-24 rounded-full object-cover border-4 border-gray-200 ${isDeceased ? 'grayscale' : ''}`} />
                ) : (
                    <div className={`w-24 h-24 rounded-full bg-gray-200 flex items-center justify-center border-4 border-gray-300 ${isDeceased ? 'grayscale' : ''}`}>
                    <UserIcon className="w-12 h-12 text-gray-500" />
                    </div>
                )}
                <div>
                    <h2 className="text-3xl font-bold text-gray-800 flex items-center gap-2">
                      <span>{person.name}</span>
                      <span className="inline-flex" title="Nam">{person.gender === Gender.Male && <MaleIcon className="w-6 h-6 text-blue-500" />}</span>
                      <span className="inline-flex" title="Nữ">{person.gender === Gender.Female && <FemaleIcon className="w-6 h-6 text-pink-500" />}</span>
                    </h2>
                    <div className="flex items-center flex-wrap gap-2 mt-2">
                        {isDeceased && <p className="text-sm text-gray-500 font-semibold bg-gray-100 px-2 py-0.5 rounded-full inline-block">Đã mất</p>}
                        {person.branch && <p className="text-sm text-indigo-600 font-semibold bg-indigo-100 px-2 py-0.5 rounded-full inline-block">{person.branch}</p>}
                    </div>
                </div>
             </div>
             <button onClick={onClose} className="text-gray-500 hover:text-gray-800">
                <XIcon className="w-6 h-6" />
            </button>
          </div>
          
          <div className="mt-6 border-t border-gray-200 pt-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
                <DetailItem label="Ngày sinh" value={person.birthDate} />
                <DetailItem label="Ngày mất" value={person.deathDate} />
                {lunarDeath && <DetailItem label="Ngày giỗ (âm lịch)" value={formatLunarDate(lunarDeath)} />}
            </div>
             <div className="grid grid-cols-2 gap-4">
                 <DetailItem label={ageLabel} value={getAgeDisplay()} />
            </div>
            <div className="grid grid-cols-2 gap-4">
                <DetailItem label="Cha (ruột)" value={father?.name} />
                <DetailItem label="Mẹ (ruột)" value={mother?.name} />
            </div>
            <div className="grid grid-cols-2 gap-4">
                <DetailItem label="Cha (nuôi)" value={adoptiveFather?.name} />
                <DetailItem label="Mẹ (nuôi)" value={adoptiveMother?.name} />
            </div>
            {spouses.length > 0 && (
                <div>
                    <p className="text-sm font-medium text-gray-500">Vợ/Chồng</p>
                    <ul className="text-lg text-gray-800">
                        {spouses.map(s => {
                            const weddingDate = getWeddingDate(person, s);
                            return <li key={s.id}>{s.name}{weddingDate && <span className="text-sm text-gray-500"> · cưới {weddingDate}</span>}</li>;
                        })}
                    </ul>
                </div>
            )}
            {person.bio && (
                 <div>
                    <p className="text-sm font-medium text-gray-500">Tiểu sử</p>
                    <p className="text-base text-gray-700 mt-1 whitespace-pre-wrap">{person.bio}</p>
                </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MemberDetailsModal;