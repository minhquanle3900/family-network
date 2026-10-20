import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import Modal, { Button } from './Modal';

export interface ConfirmOptions {
  title: string;
  message?: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  tone?: 'primary' | 'danger';
}

export interface NotifyOptions {
  message: string;
  detail?: string;
  tone?: 'success' | 'error' | 'info';
  /** A button in the toast, e.g. "Hoàn tác"; the toast closes when it is pressed. */
  action?: { label: string; onClick: () => void };
  /** Stays until closed, e.g. the "new version available" notice. */
  sticky?: boolean;
}

interface Dialogs {
  /** In-app replacement for window.confirm; resolves true when confirmed. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** Short message at the bottom of the screen (replaces window.alert). */
  notify: (options: NotifyOptions | string) => void;
}

const DialogContext = createContext<Dialogs | null>(null);

export const useDialogs = (): Dialogs => {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialogs must be used inside <DialogProvider>');
  return ctx;
};

interface Toast extends NotifyOptions { id: number }

const TOAST_STYLES = {
  success: 'bg-emerald-700',
  error: 'bg-red-700',
  info: 'bg-gray-900',
};

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pending, setPending] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    resolver.current?.(false);
    resolver.current = resolve;
    setPending(options);
  }), []);

  const answer = (value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setPending(null);
  };

  const notify = useCallback((options: NotifyOptions | string) => {
    const toast: Toast = { tone: 'info', ...(typeof options === 'string' ? { message: options } : options), id: nextId.current++ };
    setToasts((list) => [...list.slice(-2), toast]);
    // Errors, long details and toasts with an action stay longer.
    if (toast.sticky) return;
    const duration = toast.action ? 10000 : toast.tone === 'error' || toast.detail ? 8000 : 3500;
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== toast.id)), duration);
  }, []);

  return (
    <DialogContext.Provider value={{ confirm, notify }}>
      {children}

      <Modal
        open={!!pending}
        onClose={() => answer(false)}
        title={pending?.title}
        size="sm"
        layer={70}
        footer={
          <>
            <Button className="ml-auto" onClick={() => answer(false)}>{pending?.cancelText ?? 'Hủy'}</Button>
            <Button tone={pending?.tone === 'danger' ? 'danger' : 'primary'} onClick={() => answer(true)} autoFocus>{pending?.confirmText ?? 'Đồng ý'}</Button>
          </>
        }
      >
        <div className="text-sm text-gray-700 whitespace-pre-line">{pending?.message}</div>
      </Modal>

      {/* Toasts sit above the mobile bottom navigation. */}
      <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[80] flex flex-col items-center gap-2 w-[min(92vw,28rem)] pointer-events-none" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`pointer-events-auto w-full rounded-xl text-white shadow-lg px-4 py-3 text-sm modal-panel-in ${TOAST_STYLES[t.tone ?? 'info']}`}>
            <div className="flex items-start gap-3">
              <p className="flex-1 font-semibold">{t.message}</p>
              {t.action && (
                <button
                  onClick={() => { setToasts((list) => list.filter((x) => x.id !== t.id)); t.action!.onClick(); }}
                  className="-my-1 px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 font-semibold whitespace-nowrap"
                >
                  {t.action.label}
                </button>
              )}
              <button onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))} className="opacity-70 hover:opacity-100" aria-label="Đóng thông báo">✕</button>
            </div>
            {t.detail && <p className="mt-1 text-white/85 whitespace-pre-line text-xs">{t.detail}</p>}
          </div>
        ))}
      </div>
    </DialogContext.Provider>
  );
};
