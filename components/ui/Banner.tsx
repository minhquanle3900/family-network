import React from 'react';

type Tone = 'sky' | 'amber' | 'red' | 'indigo' | 'violet';

const TONES: Record<Tone, { box: string; primary: string }> = {
  sky: {
    box: 'bg-white border-zinc-200 text-zinc-800',
    primary: 'bg-zinc-900 hover:bg-zinc-800 text-white',
  },
  amber: {
    box: 'bg-amber-50/70 border-amber-200 text-amber-950',
    primary: 'bg-amber-700 hover:bg-amber-800 text-white',
  },
  red: {
    box: 'bg-red-50/80 border-red-200 text-red-900',
    primary: 'bg-red-600 hover:bg-red-700 text-white',
  },
  indigo: {
    box: 'bg-white border-zinc-200 text-zinc-800',
    primary: 'bg-zinc-900 hover:bg-zinc-800 text-white',
  },
  violet: {
    box: 'bg-white border-zinc-200 text-zinc-800',
    primary: 'bg-zinc-900 hover:bg-zinc-800 text-white',
  },
};

interface Action { label: string; onClick: () => void }

interface BannerProps {
  tone: Tone;
  children: React.ReactNode;
  primary?: Action;
  secondary?: Action;
  role?: 'alert' | 'status';
}

/**
 * One-line notice above the page: message on the left, at most two buttons on the right.
 * Compact on phones so the tree under it stays in view.
 */
const Banner: React.FC<BannerProps> = ({ tone, children, primary, secondary, role }) => {
  const t = TONES[tone];
  return (
    <div className={`mb-3 border rounded-lg px-3.5 py-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm ${t.box}`} role={role}>
      <p className="flex-1 min-w-[14rem] leading-snug">{children}</p>
      {(primary || secondary) && (
        <div className="flex gap-1.5 shrink-0 ml-auto">
          {primary && (
            <button onClick={primary.onClick} className={`font-medium text-xs md:text-sm py-1.5 px-3 rounded-md whitespace-nowrap transition ${t.primary}`}>{primary.label}</button>
          )}
          {secondary && (
            <button onClick={secondary.onClick} className="font-medium text-xs md:text-sm py-1.5 px-2.5 rounded-md text-zinc-600 hover:bg-black/5 whitespace-nowrap transition">{secondary.label}</button>
          )}
        </div>
      )}
    </div>
  );
};

export default Banner;
