import React from 'react';
import { Person, Gender } from '../types';
import UserIcon from './icons/UserIcon';
import XIcon from './icons/XIcon';
import LinkIcon from './icons/LinkIcon';
import MaleIcon from './icons/MaleIcon';
import FemaleIcon from './icons/FemaleIcon';

interface RelationshipModalProps {
  isOpen: boolean;
  onClose: () => void;
  person1: Person | null;
  person2: Person | null;
  relationshipText: string;
}

const PersonDisplay: React.FC<{ person: Person | null }> = ({ person }) => {
    if (!person) return null;
    return (
        <div className="flex flex-col items-center text-center">
            {person.photoUrl ? (
                <img src={person.photoUrl} alt={person.name} className="w-24 h-24 rounded-full object-cover border-4 border-gray-200" />
            ) : (
                <div className="w-24 h-24 rounded-full bg-gray-200 flex items-center justify-center border-4 border-gray-300">
                    <UserIcon className="w-12 h-12 text-gray-500" />
                </div>
            )}
            <p className="mt-2 font-semibold text-lg text-gray-800 flex items-center gap-2">
              <span>{person.name}</span>
              <span className="inline-flex" title="Nam">{person.gender === Gender.Male && <MaleIcon className="w-5 h-5 text-blue-500" />}</span>
              <span className="inline-flex" title="Nữ">{person.gender === Gender.Female && <FemaleIcon className="w-5 h-5 text-pink-500" />}</span>
            </p>
        </div>
    );
};


const RelationshipModal: React.FC<RelationshipModalProps> = ({ isOpen, onClose, person1, person2, relationshipText }) => {
  if (!isOpen || !person1 || !person2) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex justify-center items-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg">
        <div className="p-6 relative">
          <button onClick={onClose} className="absolute top-4 right-4 text-gray-500 hover:text-gray-800">
            <XIcon className="w-6 h-6" />
          </button>
          
          <h2 className="text-2xl font-bold text-gray-800 text-center mb-6">Mối Quan Hệ</h2>

          <div className="flex justify-around items-center">
            <PersonDisplay person={person2} />
            <div className="flex flex-col items-center text-center mx-4">
                <LinkIcon className="w-10 h-10 text-purple-500" />
                <p className="mt-2 text-purple-700 font-bold text-xl bg-purple-100 px-3 py-1 rounded-full">
                    {relationshipText}
                </p>
                <p className="text-sm text-gray-500">của</p>
            </div>
            <PersonDisplay person={person1} />
          </div>

           <div className="mt-8 text-center text-lg text-gray-700">
                <p><span className="font-bold">{person2.name}</span> là <span className="font-bold text-purple-700">{relationshipText.toLowerCase()}</span> của <span className="font-bold">{person1.name}</span>.</p>
           </div>
        </div>
      </div>
    </div>
  );
};

export default RelationshipModal;