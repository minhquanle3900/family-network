import React, { useState } from 'react';
import Modal, { Button } from '../ui/Modal';
import { useDialogs } from '../ui/DialogProvider';
import { FamilyTreeData } from '../../types';
import { api, errorMessage } from '../../utils/api';
import { EMPTY_DATA } from '../../utils/treeOps';

interface NewFamilyModalProps {
  open: boolean;
  onClose: () => void;
  /** The tree in this browser, offered as the starting point. */
  localData: FamilyTreeData | null;
  suggestedName: string;
  onCreated: (familyId: string) => void;
}

/** Creates a family on the server, from the tree in this browser or empty. */
const NewFamilyModal: React.FC<NewFamilyModalProps> = ({ open, onClose, localData, suggestedName, onCreated }) => {
  const { notify } = useDialogs();
  const count = localData ? Object.keys(localData.people).length : 0;
  const canCopy = !!localData && count > 0 && !localData.isSample;
  const [name, setName] = useState(suggestedName);
  const [fromLocal, setFromLocal] = useState(canCopy);
  const [busy, setBusy] = useState(false);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const data = fromLocal && localData ? { people: localData.people, places: localData.places, rootId: localData.rootId } : EMPTY_DATA;
      const { family } = await api.createFamily(name.trim(), data);
      notify({ message: `Đã tạo "${family.name}" trên máy chủ`, detail: 'Bạn là quản trị viên: mời người thân trong mục Thành viên.', tone: 'success' });
      onCreated(family.id);
    } catch (error) {
      notify({ message: 'Không tạo được gia phả trên máy chủ', detail: errorMessage(error), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Gia phả dùng chung trên máy chủ"
      size="sm"
      footer={
        <>
          <Button className="ml-auto" onClick={onClose}>Hủy</Button>
          <Button tone="primary" type="submit" form="new-family-form" disabled={busy || !name.trim()}>{busy ? 'Đang tạo…' : 'Tạo trên máy chủ'}</Button>
        </>
      }
    >
      <form id="new-family-form" onSubmit={create} className="space-y-4">
        <p className="text-sm text-gray-600">
          Gia phả trên máy chủ được cả họ cùng xem và giữ: bạn mời người thân, giao quyền sửa theo từng chi, duyệt đề xuất và xem
          lại mọi thay đổi.
        </p>
        <label className="block text-sm font-semibold text-gray-700">
          Tên gia phả
          <input
            required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} autoFocus
            className="mt-1 block w-full border border-gray-300 rounded-lg p-2 bg-white text-sm focus:outline-hidden focus:border-blue-500 focus:ring-3 focus:ring-blue-300/40"
          />
        </label>
        <fieldset className="space-y-2 text-sm">
          <legend className="font-semibold text-gray-700 mb-1">Bắt đầu từ</legend>
          <label className={`flex gap-2 items-start ${canCopy ? '' : 'opacity-50'}`}>
            <input type="radio" name="start" checked={fromLocal} disabled={!canCopy} onChange={() => setFromLocal(true)} className="mt-1" />
            <span>
              Gia phả đang có trên máy này{canCopy ? ` (${count} người)` : ''}
              <span className="block text-xs text-gray-500">
                {canCopy ? 'Bản trên máy này vẫn giữ nguyên; từ nay sửa trên máy chủ sẽ không cập nhật vào nó.' : 'Máy này chưa có gia phả (gia phả mẫu không được chép lên).'}
              </span>
            </span>
          </label>
          <label className="flex gap-2 items-start">
            <input type="radio" name="start" checked={!fromLocal} onChange={() => setFromLocal(false)} className="mt-1" />
            <span>Gia phả trống</span>
          </label>
        </fieldset>
      </form>
    </Modal>
  );
};

export default NewFamilyModal;
