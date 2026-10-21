import React, { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { AuthMode } from '../components/auth/AuthModal';
import { NotifyOptions, useDialogs } from '../components/ui/DialogProvider';
import { api, errorMessage, ServerInfo, User } from '../utils/api';
import { takeParam } from '../utils/url';

/**
 * Whether there is a server and who is signed in to it. Without a server (or offline) the app
 * simply keeps working on the tree in this browser.
 */
interface Auth {
  status: 'loading' | 'no-server' | 'ready';
  server: ServerInfo | null;
  user: User | null;
  setUser: (user: User | null) => void;
  /** Opens the sign-in dialog; `reason` says why (e.g. to accept an invitation). */
  openSignIn: (options?: { reason?: string }) => void;
  signOut: () => Promise<boolean>;
}

const AuthContext = createContext<Auth | null>(null);

// Loaded when first opened: most visits never sign in.
const AuthModal = lazy(() => import('../components/auth/AuthModal'));

export const useAuth = (): Auth => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
};

interface Start {
  server: ServerInfo | null;
  user: User | null;
  resetToken: string | null;
  message: NotifyOptions | null;
}

// Once per page: the link from an email can be used only once (StrictMode runs effects twice).
let start: Promise<Start> | null = null;
const startOnce = () => {
  start ??= (async (): Promise<Start> => {
    const loginToken = takeParam('login');
    const resetToken = takeParam('reset');
    let server: ServerInfo;
    try {
      server = await api.config();
      if (!server?.server) throw new Error('not a server');
    } catch {
      return {
        server: null, user: null, resetToken: null,
        message: loginToken || resetToken ? { message: 'Không kết nối được máy chủ để dùng liên kết trong email.', tone: 'error' } : null,
      };
    }
    let user: User | null = null;
    try {
      user = (await api.me()).user;
    } catch { /* treated as signed out */ }
    let message: NotifyOptions | null = null;
    if (loginToken) {
      try {
        user = (await api.verifyEmail({ token: loginToken })).user;
        message = { message: `Xin chào ${user.name}! Bạn đã đăng nhập.`, tone: 'success' };
      } catch (error) {
        message = { message: 'Không đăng nhập được bằng liên kết', detail: errorMessage(error), tone: 'error' };
      }
    }
    return { server, user, resetToken, message };
  })();
  return start;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { notify } = useDialogs();
  const [status, setStatus] = useState<Auth['status']>('loading');
  const [server, setServer] = useState<ServerInfo | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [dialog, setDialog] = useState<{ mode: AuthMode; reason?: string; resetToken?: string } | null>(null);

  useEffect(() => {
    let active = true;
    void startOnce().then((result) => {
      if (!active) return;
      setServer(result.server);
      setUser(result.user);
      setStatus(result.server ? 'ready' : 'no-server');
      if (result.message) notify(result.message);
      if (result.resetToken) setDialog({ mode: 'reset', resetToken: result.resetToken });
    });
    return () => { active = false; };
  }, [notify]);

  const openSignIn = useCallback((options?: { reason?: string }) => setDialog({ mode: 'code', reason: options?.reason }), []);

  const signOut = useCallback(async () => {
    try {
      await api.logout();
    } catch (error) {
      notify({ message: 'Không đăng xuất được', detail: errorMessage(error), tone: 'error' });
      return false;
    }
    setUser(null);
    notify({ message: 'Đã đăng xuất.', tone: 'success' });
    return true;
  }, [notify]);

  const value = useMemo<Auth>(() => ({ status, server, user, setUser, openSignIn, signOut }), [status, server, user, openSignIn, signOut]);

  return (
    <AuthContext.Provider value={value}>
      {children}
      {dialog && server && (
        <Suspense fallback={null}>
        <AuthModal
          server={server}
          initialMode={dialog.mode}
          reason={dialog.reason}
          resetToken={dialog.resetToken}
          onClose={() => setDialog(null)}
          onSignedIn={(signedIn) => {
            setUser(signedIn);
            setDialog(null);
            notify({ message: `Xin chào ${signedIn.name}!`, tone: 'success' });
          }}
        />
        </Suspense>
      )}
    </AuthContext.Provider>
  );
};
