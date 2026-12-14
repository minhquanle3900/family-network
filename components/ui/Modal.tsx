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
  const returnFocusRef = useRef<HTMLElement | null>(null);
  // A child's autoFocus runs before effects, so remember the opener before mounting the portal.
  if (open && !dialogRef.current && typeof document !== 'undefined') {
    returnFocusRef.current = document.activeElement as HTMLElement | null;
  }
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const id = titleId;
    stack.push(id);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const previouslyFocused = returnFocusRef.current;
    const dialog = dialogRef.current;
    dialog?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id || !dialog) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      } else if (e.key === 'Tab' && !e.defaultPrevented) {
        const controls = Array.from(dialog.querySelectorAll<HTMLElement>(
          'a[href], button, input, select, textarea, [tabindex]',
        )).filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]')
          && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
        const first = controls[0];
        const last = controls[controls.length - 1];
        const current = document.activeElement;
        if (!first) {
          e.preventDefault();
          dialog.focus({ preventScroll: true });
        } else if (e.shiftKey && (current === first || current === dialog || !dialog.contains(current))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (current === last || !dialog.contains(current))) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const onFocus = (e: FocusEvent) => {
      if (stack[stack.length - 1] === id && dialog && e.target instanceof Node && !dialog.contains(e.target)) {
        dialog.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocus);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocus);
      const wasTopmost = stack[stack.length - 1] === id;
      stack.splice(stack.indexOf(id), 1);
      if (stack.length === 0) document.body.style.overflow = previousOverflow;
      if (wasTopmost && previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
    };
  }, [open, titleId]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 flex items-end md:items-center justify-center md:p-6 bg-black/40 backdrop-blur-[1px] modal-backdrop-in"
      style={{ zIndex: layer }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={`relative w-full ${SIZES[size]} max-h-[94vh] md:max-h-[90vh] flex flex-col bg-white shadow-xl border border-zinc-200 rounded-t-2xl md:rounded-xl overflow-hidden outline-none modal-panel-in`}
      >
        {/* Drag handle look on phones, where the dialog is a bottom sheet. */}
        <span className="md:hidden absolute top-1.5 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-zinc-300 z-10" aria-hidden="true" />
        {header ?? (
          <div className="flex items-start gap-3 px-5 md:px-6 pt-5 pb-4 border-b border-zinc-200 shrink-0">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-base md:text-lg font-semibold tracking-tight text-zinc-900 leading-tight">{title}</h2>
              {subtitle && <p className="mt-0.5 text-sm text-zinc-500">{subtitle}</p>}
            </div>
            <button type="button" onClick={onClose} className="-mr-1 p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition" aria-label="Đóng">
              <XIcon className="w-5 h-5" />
            </button>
          </div>
        )}
        <div className={`flex-1 overflow-y-auto overscroll-contain ${padded ? 'px-5 md:px-6 py-5' : ''}`}>{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-zinc-200 bg-zinc-50 px-5 md:px-6 py-3 flex flex-wrap items-center gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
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
    primary: 'bg-zinc-900 text-white hover:bg-zinc-800',
    secondary: 'bg-white border border-zinc-200 text-zinc-800 hover:bg-zinc-50',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    ghost: 'text-zinc-600 hover:bg-zinc-100',
  };
  return <button type="button" {...props} className={`px-3.5 py-2 rounded-lg text-sm font-medium transition disabled:opacity-50 ${tones[tone]} ${className}`} />;
};
