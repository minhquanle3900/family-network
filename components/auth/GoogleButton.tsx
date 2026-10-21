import React, { useEffect, useRef, useState } from 'react';

interface GoogleIdentity {
  accounts: {
    id: {
      initialize(options: { client_id: string; callback: (response: { credential: string }) => void; ux_mode?: 'popup' }): void;
      renderButton(element: HTMLElement, options: Record<string, unknown>): void;
    };
  };
}

declare global {
  interface Window { google?: GoogleIdentity }
}

let script: Promise<GoogleIdentity> | null = null;

/** Google Identity Services, loaded the first time a sign-in dialog offers it. */
const loadGoogle = () => {
  script ??= new Promise<GoogleIdentity>((resolve, reject) => {
    if (window.google?.accounts) { resolve(window.google); return; }
    const tag = document.createElement('script');
    tag.src = 'https://accounts.google.com/gsi/client';
    tag.async = true;
    tag.onload = () => (window.google ? resolve(window.google) : reject(new Error('no google')));
    tag.onerror = () => { script = null; reject(new Error('blocked')); };
    document.head.appendChild(tag);
  });
  return script;
};

/** Google's own "Tiếp tục với Google" button; hands back the ID token for the server to check. */
const GoogleButton: React.FC<{ clientId: string; onCredential: (credential: string) => void }> = ({ clientId, onCredential }) => {
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadGoogle().then((google) => {
      if (!active || !ref.current) return;
      google.accounts.id.initialize({ client_id: clientId, callback: (response) => callback.current(response.credential), ux_mode: 'popup' });
      google.accounts.id.renderButton(ref.current, {
        theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'vi', width: Math.min(ref.current.offsetWidth || 320, 400),
      });
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [clientId]);

  if (failed) return <p className="text-xs text-gray-500 text-center">Không tải được nút đăng nhập Google (mạng hoặc trình chặn quảng cáo).</p>;
  return <div ref={ref} className="w-full min-h-[44px] flex justify-center" />;
};

export default GoogleButton;
