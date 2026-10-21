import React, { useMemo, useState } from 'react';
import Modal, { Button } from '../ui/Modal';
import { useDialogs } from '../ui/DialogProvider';
import ChangeList from './ChangeList';
import { FamilyTreeData } from '../../types';
import { summarizeChanges, TreeChanges, valuesBefore } from '../../utils/changes';
import { describeChanges, nameLookup } from '../../utils/changeDetails';
import { errorMessage } from '../../utils/api';

interface ProposalDialogProps {
  open: boolean;
  draft: TreeChanges;
  /** The tree without the proposal, to show what it changes. */
  base: FamilyTreeData;
  onSubmit: (message: string) => Promise<void>;
  onDiscard: () => void;
  onClose: () => void;
}

/** Reviews the changes collected as a proposal, adds a note for the reviewer, and sends them. */
const ProposalDialog: React.FC<ProposalDialogProps> = ({ open, draft, base, onSubmit, onDiscard, onClose }) => {
  const { confirm, notify } = useDialogs();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const items = useMemo(() => describeChanges(draft, valuesBefore(base, draft), nameLookup(draft.people, base.people)), [draft, base]);

  const send = async () => {
    setBusy(true);
    try {
      await onSubmit(message.trim());
      setMessage('');
      notify({ message: 'Đã gửi đề xuất', detail: 'Quản trị viên sẽ xem và duyệt; thay đổi hiện lên cây khi được duyệt.', tone: 'success' });
      onClose();
    } catch (error) {
      notify({ message: 'Không gửi được đề xuất', detail: errorMessage(error), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const discard = async () => {
    const ok = await confirm({ title: 'Bỏ các thay đổi chưa gửi?', message: 'Những thay đổi trong đề xuất sẽ mất.', confirmText: 'Bỏ thay đổi', tone: 'danger' });
    if (!ok) return;
    onDiscard();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Gửi đề xuất thay đổi"
      subtitle={summarizeChanges(base, draft)}
      size="lg"
      footer={
        <>
          <Button tone="ghost" className="text-red-700!" onClick={discard} disabled={busy}>Bỏ thay đổi</Button>
          <Button className="ml-auto" onClick={onClose}>Để sau</Button>
          <Button tone="primary" onClick={send} disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi đề xuất'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-gray-600">
          Bạn chưa có quyền sửa trực tiếp những người này. Đề xuất sẽ được gửi tới quản trị viên; khi được duyệt, thay đổi
          hiện lên gia phả của cả họ.
        </p>
        <ChangeList items={items} />
        <label className="block text-sm font-semibold text-gray-700">
          Lời nhắn cho người duyệt <span className="font-normal text-gray-500">(không bắt buộc)</span>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="Ví dụ: theo lời kể của bác Hai, có ảnh giấy khai sinh."
            className="mt-1 block w-full border border-gray-300 rounded-lg p-2 bg-white text-sm focus:outline-hidden focus:border-blue-500 focus:ring-3 focus:ring-blue-300/40"
          />
        </label>
      </div>
    </Modal>
  );
};

export default ProposalDialog;
