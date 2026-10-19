import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import { Person, Gender } from '../types';
import UserIcon from './icons/UserIcon';
import PlusIcon from './icons/PlusIcon';
import PencilIcon from './icons/PencilIcon';
import TrashIcon from './icons/TrashIcon';
import SubtreeIcon from './icons/SubtreeIcon';
import CornerRibbonIcon from './icons/CornerRibbonIcon';
import { calculateAge, calculateAgeInMonths, MAX_PLAUSIBLE_AGE } from '../utils/calculateAge';
import MaleIcon from './icons/MaleIcon';
import FemaleIcon from './icons/FemaleIcon';

// Using memo for performance optimization in React Flow
const FamilyNode = memo(({ data }: { data: any }) => {
  const { 
    person, 
    onView, 
    onEdit, 
    onDelete, 
    onAddChild, 
    onSetRoot, 
    showAvatar, 
    isLinkingActive, 
    isSelectedForLinking 
  } = data;
    
  const handleAddChildClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    
    let defaultFatherId: string | undefined;
    let defaultMotherId: string | undefined;

    if (person.gender === Gender.Male) {
        defaultFatherId = person.id;
        if (person.spouseIds?.length === 1) {
            defaultMotherId = person.spouseIds[0];
        }
    } else if (person.gender === Gender.Female) {
        defaultMotherId = person.id;
        if (person.spouseIds?.length === 1) {
            defaultFatherId = person.spouseIds[0];
        }
    }
    onAddChild(defaultFatherId, defaultMotherId);
  }

  const isDeceased = !!person.deathDate;
  const age = calculateAge(person.birthDate, person.deathDate);
  const AGE_LONGEVITY_THRESHOLD = 60;

  const borderClass = isSelectedForLinking 
    ? 'border-4 border-purple-500 ring-2 ring-purple-300'
    : isLinkingActive 
    ? 'hover:border-purple-400 border-2 border-dashed border-gray-300'
    : 'border-2 border-gray-200';

  const containerBgClass = isDeceased ? 'bg-gray-50' : 'bg-white';
  const avatarFilterClass = isDeceased ? 'grayscale' : '';
  const nameColorClass = isDeceased ? 'text-gray-600' : 'text-gray-800';

  const getGenderIcon = () => {
    const iconProps = { className: "w-3 h-3 shrink-0" };
    if (person.gender === Gender.Male) {
        return <span className="inline-flex" title="Nam"><MaleIcon className={`${iconProps.className} text-blue-500`} /></span>;
    }
    if (person.gender === Gender.Female) {
        return <span className="inline-flex" title="Nữ"><FemaleIcon className={`${iconProps.className} text-pink-500`} /></span>;
    }
    return null;
  };

  return (
    <>
      <Handle id="top" type="target" position={Position.Top} isConnectable={false} className="bg-gray-400!" />
      {/* Side handles anchor the marriage line between spouses placed next to each other. */}
      <Handle id="left" type="target" position={Position.Left} isConnectable={false} className="opacity-0!" />
      <Handle id="right" type="source" position={Position.Right} isConnectable={false} className="opacity-0!" />
      <div 
          className={`${containerBgClass} p-2 rounded-lg shadow-md text-center w-36 m-1 flex flex-col items-center relative group transition-all duration-200 transform ${!isLinkingActive ? 'hover:scale-105' : ''} cursor-pointer overflow-hidden`}
          onClick={() => onView(person)}
      >
        {isDeceased && (
          <div className="absolute top-0 left-0 w-6 h-6" title="Đã mất">
            <CornerRibbonIcon className="text-gray-700 opacity-75" />
          </div>
        )}
        {showAvatar && (
          person.photoUrl ? (
              <img src={person.photoUrl} alt={person.name} className={`w-16 h-16 rounded-full object-cover mx-auto ${borderClass} ${avatarFilterClass} transition-all duration-200`} />
          ) : (
              <div className={`w-16 h-16 rounded-full bg-gray-200 flex items-center justify-center mx-auto ${borderClass} ${avatarFilterClass} transition-all duration-200`}>
              <UserIcon className="w-8 h-8 text-gray-500" />
              </div>
          )
        )}
        <div className={`flex items-center justify-center gap-1 ${showAvatar ? 'mt-2' : ''}`}>
          <p className={`font-semibold text-sm ${nameColorClass}`}>{person.name}</p>
          {getGenderIcon()}
        </div>

        {person.branch && (
          <p className="text-[11px] font-semibold text-indigo-600 bg-indigo-100 px-2 py-0.5 rounded-full mt-1 mb-1">{person.branch}</p>
        )}
        <div className="text-[10px] leading-tight text-gray-500">
          <p>{person.birthDate} {person.deathDate ? `- ${person.deathDate}` : ''}</p>
          {age !== null && (
              <p className="font-semibold">
                  {(() => {
                      if (!isDeceased) return age > MAX_PLAUSIBLE_AGE ? '(Chưa rõ ngày mất)' : `(${age} tuổi)`;
                      if (age < 1 && person.birthDate && person.deathDate) {
                          const ageInMonths = calculateAgeInMonths(person.birthDate, person.deathDate);
                          return ageInMonths > 0 ? `(Hưởng dương ${ageInMonths} tháng)` : `(Hưởng dương)`;
                      }
                      return age >= AGE_LONGEVITY_THRESHOLD ? `(Thọ ${age} tuổi)` : `(Hưởng dương ${age} tuổi)`;
                  })()}
              </p>
          )}
        </div>
        
        {!isLinkingActive && (
          <div className="absolute top-1 right-1 flex flex-col space-y-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <button onClick={handleAddChildClick} className="p-1 bg-green-100 text-green-600 rounded-full hover:bg-green-200" title="Thêm con">
                  <PlusIcon className="w-3.5 h-3.5" />
              </button>
               <button onClick={(e) => { e.stopPropagation(); onSetRoot(person.id); }} className="p-1 bg-cyan-100 text-cyan-600 rounded-full hover:bg-cyan-200" title="Xem cây con">
                  <SubtreeIcon className="w-3.5 h-3.5" />
              </button>
              <button onClick={(e) => { e.stopPropagation(); onEdit(person); }} className="p-1 bg-blue-100 text-blue-600 rounded-full hover:bg-blue-200" title="Chỉnh sửa">
                  <PencilIcon className="w-3.5 h-3.5" />
              </button>
              <button onClick={(e) => { e.stopPropagation(); onDelete(person.id); }} className="p-1 bg-red-100 text-red-600 rounded-full hover:bg-red-200" title="Xóa">
                  <TrashIcon className="w-3.5 h-3.5" />
              </button>
          </div>
        )}
      </div>
      <Handle id="bottom" type="source" position={Position.Bottom} isConnectable={false} className="bg-gray-400!" />
    </>
  );
});

export default FamilyNode;