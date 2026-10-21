import React, { useState } from 'react';
import Modal, { Button } from '../ui/Modal';
import GoogleButton from './GoogleButton';
import { inputStyle } from './styles';
import { api, errorMessage, ServerInfo, User } from '../../utils/api';

export type AuthMode = 'code' | 'password' | 'register' | 'forgot' | 'reset';

interface AuthModalProps {
  server: ServerInfo;
  initialMode: AuthMode;
  reason?: string;
  /** From the link in a password-reset email. */
  resetToken?: string;
  onClose: () => void;
  onSignedIn: (user: User) => void;
}

const labelStyle = 'block text-sm font-semibold text-gray-700';
const linkStyle = 'text-sm font-semibold text-blue-700 hover:underline';

const titleOf = (mode: AuthMode) =>
  mode === 'register' ? 'Tạo tài khoản' : mode === 'forgot' ? 'Quên mật khẩu' : mode === 'reset' ? 'Đặt mật khẩu mới' : 'Đăng nhập';

/**
 * Sign in by a code sent to the email (the account is created the first time), by password, or
 * with Google; register with a password (confirmed by a code); reset a forgotten password.
 */
const AuthModal: React.FC<AuthModalProps> = ({ server, initialMode, reason, resetToken, onClose, onSignedIn }) => {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  /** Code flows: the code has been sent and is being typed. */
  const [codeSent, setCodeSent] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setCodeSent(false);
    setCode('');
    setError(null);
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    void run(async () => {
      if (mode === 'code' && !codeSent) { await api.startEmail(email); setCodeSent(true); return; }
      if (mode === 'code' || (mode === 'register' && codeSent)) { onSignedIn((await api.verifyEmail({ email, code, name: name || undefined })).user); return; }
      if (mode === 'register') { await api.register(email, password, name); setCodeSent(true); return; }
      if (mode === 'password') { onSignedIn((await api.login(email, password)).user); return; }
      if (mode === 'forgot' && !codeSent) { await api.forgotPassword(email); setCodeSent(true); return; }
      if (mode === 'forgot') { onSignedIn((await api.resetPassword({ email, code, password })).user); return; }
      if (mode === 'reset' && resetToken) onSignedIn((await api.resetPassword({ token: resetToken, password })).user);
    });
  };

  const resend = () => void run(async () => {
    if (mode === 'register') await api.register(email, password, name);
    else if (mode === 'forgot') await api.forgotPassword(email);
    else await api.startEmail(email);
    setCode('');
  });

  /** Development only: read the code from the server's test mailbox. */
  const fillFromOutbox = () => void run(async () => {
    const { emails } = await api.devOutbox();
    const found = emails.find((m) => m.to === email.trim().toLowerCase())?.text.match(/\b\d{6}\b/);
    if (!found) throw new Error('Chưa có email nào gửi tới địa chỉ này.');
    setCode(found[0]);
  });

  const emailField = (
    <label className={labelStyle}>
      Email
      <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputStyle} disabled={codeSent} autoFocus />
    </label>
  );
  const passwordField = (label: string, autoComplete: string) => (
    <label className={labelStyle}>
      {label}
      <input type="password" required minLength={mode === 'password' ? 1 : 8} autoComplete={autoComplete} value={password} onChange={(e) => setPassword(e.target.value)} className={inputStyle} />
      {mode !== 'password' && <span className="block mt-1 text-xs font-normal text-gray-500">Ít nhất 8 ký tự.</span>}
    </label>
  );
  const codeField = (
    <div className="space-y-2">
      <p className="text-sm text-gray-700 bg-blue-50 border border-blue-100 rounded-lg p-3">
        Đã gửi mã tới <b>{email}</b>. Nhập mã 6 chữ số trong email, hoặc bấm vào liên kết trong email đó. Không thấy thư? Xem cả mục Spam.
      </p>
      <label className={labelStyle}>
        Mã xác nhận
        <input
          inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className={`${inputStyle} tracking-[0.4em] text-lg text-center font-mono`} autoFocus
        />
      </label>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <button type="button" className={linkStyle} onClick={resend} disabled={busy}>Gửi lại mã</button>
        <button type="button" className={linkStyle} onClick={() => { setCodeSent(false); setCode(''); }}>Đổi email</button>
        {server.devMailbox && <button type="button" className={linkStyle} onClick={fillFromOutbox}>Lấy mã từ hộp thư thử nghiệm</button>}
      </div>
    </div>
  );

  const primaryLabel = mode === 'code' ? (codeSent ? 'Đăng nhập' : 'Gửi mã đăng nhập')
    : mode === 'password' ? 'Đăng nhập'
      : mode === 'register' ? (codeSent ? 'Xác nhận và tạo tài khoản' : 'Tạo tài khoản')
        : mode === 'forgot' ? (codeSent ? 'Đặt mật khẩu mới' : 'Gửi mã đặt lại')
          : 'Lưu mật khẩu mới';

  return (
    <Modal
      open
      onClose={onClose}
      title={titleOf(mode)}
      subtitle={reason}
      size="sm"
      layer={60}
      footer={
        <>
          <Button className="ml-auto" onClick={onClose}>Đóng</Button>
          <Button tone="primary" type="submit" form="auth-form" disabled={busy}>{busy ? 'Đang xử lý…' : primaryLabel}</Button>
        </>
      }
    >
      <form id="auth-form" onSubmit={submit} className="space-y-4">
        {(mode === 'code' || mode === 'password') && (
          <>
            {!reason && (
              <p className="text-sm text-gray-600">
                Đăng nhập để cùng cả họ xem và giữ gìn gia phả trên máy chủ. Gia phả lưu trên máy này vẫn dùng được mà không cần tài khoản.
              </p>
            )}
            {server.googleClientId && !codeSent && (
              <>
                <GoogleButton clientId={server.googleClientId} onCredential={(credential) => void run(async () => onSignedIn((await api.google(credential)).user))} />
                <div className="flex items-center gap-3 text-xs text-gray-400"><span className="flex-1 border-t" />hoặc bằng email<span className="flex-1 border-t" /></div>
              </>
            )}
            <div className="grid grid-cols-2 gap-1 bg-gray-100 rounded-xl p-1" role="tablist">
              {([['code', 'Mã qua email'], ['password', 'Mật khẩu']] as const).map(([m, label]) => (
                <button
                  key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => switchMode(m)}
                  className={`py-1.5 rounded-lg text-sm font-semibold ${mode === m ? 'bg-white shadow-sm text-blue-700' : 'text-gray-600'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        )}

        {mode === 'code' && (
          <>
            {emailField}
            {codeSent ? codeField : <p className="text-xs text-gray-500">Lần đầu đăng nhập, tài khoản được tạo tự động. Không cần nhớ mật khẩu.</p>}
          </>
        )}

        {mode === 'password' && (
          <>
            {emailField}
            {passwordField('Mật khẩu', 'current-password')}
            <div className="flex flex-wrap justify-between gap-2">
              <button type="button" className={linkStyle} onClick={() => switchMode('forgot')}>Quên mật khẩu?</button>
              <button type="button" className={linkStyle} onClick={() => switchMode('register')}>Tạo tài khoản bằng mật khẩu</button>
            </div>
          </>
        )}

        {mode === 'register' && (
          <>
            {!codeSent && (
              <label className={labelStyle}>
                Tên của bạn
                <input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputStyle} placeholder="Ví dụ: Nguyễn Văn An" />
              </label>
            )}
            {emailField}
            {!codeSent && passwordField('Mật khẩu', 'new-password')}
            {codeSent && codeField}
            <button type="button" className={linkStyle} onClick={() => switchMode('password')}>← Đã có tài khoản? Đăng nhập</button>
          </>
        )}

        {mode === 'forgot' && (
          <>
            {emailField}
            {codeSent && (
              <>
                {codeField}
                {passwordField('Mật khẩu mới', 'new-password')}
              </>
            )}
            <button type="button" className={linkStyle} onClick={() => switchMode('password')}>← Quay lại đăng nhập</button>
          </>
        )}

        {mode === 'reset' && passwordField('Mật khẩu mới', 'new-password')}

        {error && <p className="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg p-3" role="alert">{error}</p>}
      </form>
    </Modal>
  );
};

export default AuthModal;
