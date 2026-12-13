import React from 'react';

type Tone = 'sky' | 'amber' | 'red' | 'indigo' | 'violet';

const TONES: Record<Tone, { box: string; dot: string; primary: string }> = {
  sky: {
    box: 'bg-teal-50/80 border-teal-200/80 text-teal-950',
    dot: 'bg-teal-500',
    primary: 'bg-teal-600 hover:bg-teal-700 text-white shadow-xs',
  },
  amber: {
    box: 'bg-amber-50/85 border-amber-200/90 text-amber-950',
    dot: 'bg-amber-500',
    primary: 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs',
  },
  red: {
    box: 'bg-rose-50/90 border-rose-200 text-rose-950',
    dot: 'bg-rose-500',
    primary: 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs',
  },
  indigo: {
    box: 'bg-indigo-50/80 border-indigo-200/80 text-indigo-950',
    dot: 'bg-indigo-500',
    primary: 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs',
  },
  violet: {
    box: 'bg-violet-50/80 border-violet-200/80 text-violet-950',
    dot: 'bg-violet-500',
    primary: 'bg-violet-600 hover:bg-violet-700 text-white shadow-xs',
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
    <div className={`mb-3 border rounded-xl px-3.5 py-2 md:py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm shadow-2xs ${t.box}`} role={role}>
      <span className={`w-2 h-2 rounded-full shrink-0 ${t.dot}`} aria-hidden="true" />
      <p className="flex-1 min-w-[14rem] leading-snug">{children}</p>
      {(primary || secondary) && (
        <div className="flex gap-1.5 shrink-0 ml-auto">
          {primary && (
            <button onClick={primary.onClick} className={`font-semibold text-xs md:text-sm py-1.5 px-3 rounded-lg whitespace-nowrap transition ${t.primary}`}>{primary.label}</button>
          )}
          {secondary && (
            <button onClick={secondary.onClick} className="font-semibold text-xs md:text-sm py-1.5 px-2.5 rounded-lg hover:bg-black/5 whitespace-nowrap transition">{secondary.label}</button>
          )}
        </div>
      )}
    </div>
  );
};

export default Banner;
