import React, { useState } from 'react';
import Modal, { Button } from '../ui/Modal';
import { useDialogs } from '../ui/DialogProvider';
import { inputStyle } from './styles';
import { useAuth } from '../../hooks/useAuth';
import { api, errorMessage } from '../../utils/api';

/** Name and password of the signed-in account. */
const AccountModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { user, setUser } = useAuth();
  const { notify } = useDialogs();
  const [name, setName] = useState(user?.name ?? '');
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      notify({ message: 'Không lưu được', detail: errorMessage(error), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const saveName = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      setUser((await api.rename(name.trim())).user);
      notify({ message: 'Đã đổi tên.', tone: 'success' });
    });
  };

  const savePassword = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      setUser((await api.setPassword(password, user.hasPassword ? current : undefined)).user);
      setCurrent('');
      setPassword('');
      notify({ message: 'Đã lưu mật khẩu', detail: 'Các phiên đăng nhập trên máy khác đã được đăng xuất.', tone: 'success' });
    });
  };

  return (
    <Modal open={open} onClose={onClose} title="Tài khoản" subtitle={user.email} size="sm" footer={<Button className="ml-auto" onClick={onClose}>Đóng</Button>}>
      <div className="space-y-6">
        <form onSubmit={saveName} className="space-y-2">
          <label className="block text-sm font-semibold text-gray-700">
            Tên hiển thị
            <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={inputStyle} />
          </label>
          <Button tone="primary" type="submit" disabled={busy || !name.trim() || name.trim() === user.name}>Lưu tên</Button>
        </form>
        <form onSubmit={savePassword} className="space-y-2">
          <h3 className="text-sm font-bold text-gray-900">{user.hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu'}</h3>
          {!user.hasPassword && <p className="text-xs text-gray-500">Bạn đang đăng nhập bằng mã qua email{user.hasGoogle ? ' hoặc Google' : ''}. Đặt mật khẩu để đăng nhập nhanh hơn.</p>}
          {user.hasPassword && (
            <label className="block text-sm font-semibold text-gray-700">
              Mật khẩu hiện tại
              <input type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputStyle} />
            </label>
          )}
          <label className="block text-sm font-semibold text-gray-700">
            Mật khẩu mới
            <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputStyle} />
            <span className="block mt-1 text-xs font-normal text-gray-500">Ít nhất 8 ký tự.</span>
          </label>
          <Button tone="primary" type="submit" disabled={busy}>Lưu mật khẩu</Button>
        </form>
        {user.hasGoogle && <p className="text-xs text-gray-500">Tài khoản đã liên kết với Google.</p>}
      </div>
    </Modal>
  );
};

export default AccountModal;
