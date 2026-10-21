import React, { useEffect, useState } from 'react';
import Modal, { Button } from '../ui/Modal';
import { useDialogs } from '../ui/DialogProvider';
import { useAuth } from '../../hooks/useAuth';
import { api, errorMessage, InviteOffer } from '../../utils/api';
import { describeMembership } from '../../utils/permissions';

/** Opened from an invitation link (?invite=): shows the offer, signs in if needed, joins. */
const InviteModal: React.FC<{ token: string; onClose: () => void; onAccepted: (familyId: string) => void }> = ({ token, onClose, onAccepted }) => {
  const { status, user, openSignIn } = useAuth();
  const { notify } = useDialogs();
  const [offer, setOffer] = useState<InviteOffer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status !== 'ready') return;
    api.invite(token).then((r) => setOffer(r.invite)).catch((e) => setError(errorMessage(e)));
  }, [status, token]);

  const accept = async () => {
    setBusy(true);
    try {
      const { familyId } = await api.acceptInvite(token);
      notify({ message: `Đã tham gia gia phả "${offer?.familyName}"`, tone: 'success' });
      onAccepted(familyId);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const noServer = status === 'no-server';
  return (
    <Modal
      open
      onClose={onClose}
      title="Lời mời tham gia gia phả"
      size="sm"
      footer={
        <>
          <Button className="ml-auto" onClick={onClose}>{offer && !error ? 'Để sau' : 'Đóng'}</Button>
          {offer && !error && (user
            ? <Button tone="primary" onClick={accept} disabled={busy}>{busy ? 'Đang tham gia…' : 'Nhận lời mời'}</Button>
            : <Button tone="primary" onClick={() => openSignIn({ reason: `Đăng nhập (hoặc tạo tài khoản) để tham gia "${offer.familyName}".` })}>Đăng nhập để nhận</Button>)}
        </>
      }
    >
      {noServer ? <p className="text-sm text-red-700">Không kết nối được máy chủ để mở lời mời. Hãy thử lại sau.</p>
        : error ? <p className="text-sm text-red-700 font-semibold">{error}</p>
          : !offer ? <p className="text-sm text-gray-500">Đang mở lời mời…</p> : (
            <div className="space-y-3 text-sm text-gray-700">
              <p><b>{offer.invitedBy}</b> mời bạn tham gia gia phả <b>"{offer.familyName}"</b>.</p>
              <p>Vai trò: <b>{describeMembership(offer)}</b>{offer.role === 'viewer' && ' — xem toàn bộ gia phả, đề xuất thay đổi để quản trị viên duyệt'}.</p>
              {user && <p className="text-xs text-gray-500">Bạn sẽ tham gia bằng tài khoản {user.email}.</p>}
            </div>
          )}
    </Modal>
  );
};

export default InviteModal;
