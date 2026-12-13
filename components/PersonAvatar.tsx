import React, { useState } from 'react';
import { Gender, Person } from '../types';
import { isDeceased } from '../utils/dates';

const SIZES = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-12 h-12 text-sm',
  lg: 'w-20 h-20 text-xl',
  xl: 'w-28 h-28 text-3xl',
} as const;

/** Initials of the last two words: "Nguyễn Văn An" → "VA". */
const initials = (name: string) =>
  name.replace(/\([^)]*\)/g, '').trim().split(/\s+/).slice(-2).map((w) => w[0]?.toUpperCase() ?? '').join('');

/** Photo, or coloured initials when there is none or it fails to load (offline, dead link); greyed out for the deceased. */
const PersonAvatar: React.FC<{ person: Person; size?: keyof typeof SIZES; ring?: boolean; className?: string }> = ({
  person, size = 'md', ring = false, className = '',
}) => {
  const deceased = isDeceased(person);
  // Remembers which address failed, so a new photo is tried again.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showPhoto = !!person.photoUrl && failedUrl !== person.photoUrl;
  const tint = person.gender === Gender.Male ? 'bg-zinc-100 text-zinc-700' : person.gender === Gender.Female ? 'bg-stone-100 text-stone-700' : 'bg-zinc-100 text-zinc-600';
  const base = `${SIZES[size]} rounded-full shrink-0 object-cover ${ring ? 'ring-4 ring-white shadow-md' : ''} ${deceased ? 'grayscale' : ''} ${className}`;
  return showPhoto ? (
    <img src={person.photoUrl} alt={person.name} className={base} onError={() => setFailedUrl(person.photoUrl ?? null)} />
  ) : (
    <div className={`${base} ${tint} flex items-center justify-center font-bold`} aria-label={person.name}>{initials(person.name)}</div>
  );
};

export default PersonAvatar;
