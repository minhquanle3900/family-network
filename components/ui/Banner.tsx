import React from 'react';

type Tone = 'sky' | 'amber' | 'red' | 'indigo' | 'violet';

const TONES: Record<Tone, { box: string; primary: string }> = {
  sky: { box: 'bg-sky-50 border-sky-200 text-sky-900', primary: 'bg-sky-600 hover:bg-sky-700 text-white' },
  amber: { box: 'bg-amber-50 border-amber-300 text-amber-900', primary: 'bg-amber-600 hover:bg-amber-700 text-white' },
  red: { box: 'bg-red-50 border-red-300 text-red-800', primary: 'bg-red-600 hover:bg-red-700 text-white' },
  indigo: { box: 'bg-indigo-50 border-indigo-200 text-indigo-900', primary: 'bg-indigo-600 hover:bg-indigo-700 text-white' },
  violet: { box: 'bg-violet-50 border-violet-200 text-violet-900', primary: 'bg-violet-600 hover:bg-violet-700 text-white' },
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
    <div className={`mb-3 border rounded-xl px-3 py-2 md:py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm ${t.box}`} role={role}>
      <p className="flex-1 min-w-[14rem] leading-snug">{children}</p>
      {(primary || secondary) && (
        <div className="flex gap-1.5 shrink-0 ml-auto">
          {primary && (
            <button onClick={primary.onClick} className={`font-semibold py-1.5 px-3 rounded-lg whitespace-nowrap transition ${t.primary}`}>{primary.label}</button>
          )}
          {secondary && (
            <button onClick={secondary.onClick} className="font-semibold py-1.5 px-2.5 rounded-lg hover:bg-black/5 whitespace-nowrap transition">{secondary.label}</button>
          )}
        </div>
      )}
    </div>
  );
};

export default Banner;
