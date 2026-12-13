import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import XIcon from '../icons/XIcon';

const SIZES = {
  sm: 'md:max-w-md',
  md: 'md:max-w-lg',
  lg: 'md:max-w-2xl',
  xl: 'md:max-w-4xl',
} as const;

/** Open modals, innermost last: only the top one reacts to Escape and owns the scroll lock. */
const stack: string[] = [];

interface ModalProps {
  open: boolean;
  onClose: () => void;
  /** Title shown in the standard header; omit when passing a custom `header`. */
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Replaces the standard header (e.g. the profile's coloured cover). */
  header?: React.ReactNode;
  /** Pinned under the scrolling body: primary actions stay reachable in long forms. */
  footer?: React.ReactNode;
  size?: keyof typeof SIZES;
  /** Stacking level; nested dialogs (a place form opened from the member form) go higher. */
  layer?: 50 | 60 | 70;
  /** Padding of the body; turn off for bodies that manage their own. */
  padded?: boolean;
  children: React.ReactNode;
}

/**
 * Shared popup shell: a centred card on desktop and a bottom sheet on phones, with a blurred
 * backdrop, Escape / backdrop click to close, a pinned header and footer and a scrolling body.
 * Rendered in a portal so it never nests inside another <form>.
 */
const Modal: React.FC<ModalProps> = ({ open, onClose, title, subtitle, header, footer, size = 'md', layer = 50, padded = true, children }) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const id = titleId;
    stack.push(id);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const previouslyFocused = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === id) {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(id), 1);
      if (stack.length === 0) document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, titleId]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 flex items-end md:items-center justify-center md:p-6 bg-slate-950/45 backdrop-blur-[3px] modal-backdrop-in"
      style={{ zIndex: layer }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={`relative w-full ${SIZES[size]} max-h-[94vh] md:max-h-[90vh] flex flex-col bg-white shadow-2xl shadow-slate-950/20 ring-1 ring-slate-900/5 rounded-t-2xl md:rounded-2xl overflow-hidden outline-none modal-panel-in`}
      >
        {/* Drag handle look on phones, where the dialog is a bottom sheet. */}
        <span className="md:hidden absolute top-1.5 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-slate-300 z-10" aria-hidden="true" />
        {header ?? (
          <div className="flex items-start gap-3 px-5 md:px-6 pt-5 pb-4 border-b border-slate-200/80 shrink-0">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-lg md:text-xl font-bold tracking-tight text-slate-900 leading-tight">{title}</h2>
              {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
            </div>
            <button type="button" onClick={onClose} className="-mr-1 p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition" aria-label="Đóng">
              <XIcon className="w-5 h-5" />
            </button>
          </div>
        )}
        <div className={`flex-1 overflow-y-auto overscroll-contain ${padded ? 'px-5 md:px-6 py-5' : ''}`}>{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/80 px-5 md:px-6 py-3 flex flex-wrap items-center gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default Modal;

/** Standard footer buttons, so every dialog looks the same. */
export const Button: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'secondary' | 'danger' | 'ghost' }> = ({
  tone = 'secondary', className = '', ...props
}) => {
  const tones = {
    primary: 'bg-teal-600 text-white hover:bg-teal-700 shadow-xs shadow-teal-900/10',
    secondary: 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-2xs',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-xs',
    ghost: 'text-slate-600 hover:bg-slate-100',
  };
  return <button type="button" {...props} className={`px-4 py-2 rounded-xl text-sm font-semibold transition disabled:opacity-50 ${tones[tone]} ${className}`} />;
};
