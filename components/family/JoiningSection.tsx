import React, { useCallback, useEffect, useState } from 'react';
import { Button } from '../ui/Modal';
import { useDialogs } from '../ui/DialogProvider';
import { LinkBox, RolePicker } from './FamilyPanel';
import { api, errorMessage, JoinRequest, JoinSettings, Member } from '../../utils/api';
import { describeMembership, Membership } from '../../utils/permissions';

const inputStyle = 'block w-full border border-gray-300 rounded-lg p-2 bg-white text-sm focus:outline-hidden focus:border-blue-500 focus:ring-3 focus:ring-blue-300/40';
const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

/** XXXX-XXXX, easier to read out over the phone. */
export const formatJoinCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** The page address with ?join=, for a link that opens the join dialog with the code filled in. */
const joinLink = (code: string) => `${window.location.origin}${window.location.pathname}?join=${code}`;

/**
 * For admins, in the Members tab: requests to join waiting for review, and how outsiders can ask
 * (a join code, a listing in the family search).
 */
const JoiningSection: React.FC<{
  familyId: string;
  /** 'requests': those waiting for review (nothing when none); 'settings': the join code and the listing. */
  part: 'requests' | 'settings';
  branches?: string[];
  onMembers?: (members: Member[]) => void;
}> = ({ familyId, part, branches = [], onMembers }) => {
  const { confirm, notify } = useDialogs();
  const [settings, setSettings] = useState<JoinSettings | null>(null);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [roles, setRoles] = useState<Record<string, Membership>>({});
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const run = useCallback(async <T,>(action: () => Promise<T>, failure: string): Promise<T | null> => {
    setBusy(true);
    try {
      return await action();
    } catch (error) {
      notify({ message: failure, detail: errorMessage(error), tone: 'error' });
      return null;
    } finally {
      setBusy(false);
    }
  }, [notify]);

  useEffect(() => {
    api.joining(familyId).then((r) => {
      setSettings(r.settings);
      setDescription(r.settings.description);
      setRequests(r.requests);
    }).catch((error) => notify({ message: 'Không tải được yêu cầu tham gia', detail: errorMessage(error), tone: 'error' }));
  }, [familyId, notify]);

  const update = async (body: Parameters<typeof api.updateJoining>[1], done?: string) => {
    const result = await run(() => api.updateJoining(familyId, body), 'Không lưu được');
    if (!result) return;
    setSettings(result.settings);
    setDescription(result.settings.description);
    if (done) notify({ message: done, tone: 'success' });
  };

  const approve = async (r: JoinRequest) => {
    const membership = roles[r.id] ?? { role: 'viewer', branches: null };
    const result = await run(() => api.approveJoin(familyId, r.id, membership.role, membership.branches), 'Không duyệt được');
    if (!result) return;
    setRequests(result.requests);
    onMembers?.(result.members);
    notify({ message: `Đã nhận ${r.name || r.email}: ${describeMembership(membership)}.`, tone: 'success' });
  };

  const reject = async (r: JoinRequest) => {
    if (!await confirm({ title: `Từ chối ${r.name || r.email}?`, message: 'Người này sẽ thấy yêu cầu bị từ chối và có thể gửi lại sau.', confirmText: 'Từ chối', tone: 'danger' })) return;
    const result = await run(() => api.rejectJoin(familyId, r.id), 'Không từ chối được');
    if (result) setRequests(result.requests);
  };

  const newCode = async () => {
    if (settings?.joinCode && !await confirm({
      title: 'Đổi mã tham gia?', message: 'Mã và link cũ sẽ không dùng được nữa. Những yêu cầu đã gửi vẫn giữ nguyên.', confirmText: 'Đổi mã',
    })) return;
    await update({ code: 'new' });
  };

  if (!settings) return null;
  if (part === 'requests') {
    return requests.length === 0 ? null : (
      <section className="space-y-2">
        <h3 className="font-bold text-gray-900">Xin tham gia <span className="font-normal text-gray-500">({requests.length} chờ duyệt)</span></h3>
        <ul className="divide-y rounded-lg border border-amber-300 bg-amber-50/40">
          {requests.map((r) => (
            <li key={r.id} className="p-3 flex flex-col md:flex-row md:items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-gray-900 truncate">{r.name || r.email}</p>
                <p className="text-xs text-gray-500 truncate">{r.email} · {r.via === 'code' ? 'dùng mã tham gia' : 'tìm thấy qua tìm kiếm'} · {when(r.createdAt)}</p>
                {r.message && <p className="mt-1 text-sm text-gray-800 whitespace-pre-wrap">"{r.message}"</p>}
              </div>
              <div className="md:w-72 space-y-2">
                <RolePicker value={roles[r.id] ?? { role: 'viewer', branches: null }} branches={branches} onChange={(m) => setRoles((all) => ({ ...all, [r.id]: m }))} />
                <div className="flex gap-2 justify-end">
                  <Button tone="ghost" className="text-red-700!" onClick={() => reject(r)} disabled={busy}>Từ chối</Button>
                  <Button tone="primary" onClick={() => approve(r)} disabled={busy}>Duyệt</Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <section className="space-y-3">
      <h3 className="font-bold text-gray-900">Cho người trong họ tự xin tham gia</h3>
      <p className="text-sm text-gray-600">Người xin tham gia cần có tài khoản. Họ chỉ vào được gia phả sau khi một quản trị viên duyệt và chọn quyền.</p>
      <div className="rounded-lg border p-3 space-y-2 bg-gray-50">
        <h4 className="text-sm font-semibold text-gray-700">Mã tham gia</h4>
        {settings.joinCode ? (
          <>
            <p className="text-2xl font-mono font-bold tracking-widest text-gray-900">{formatJoinCode(settings.joinCode)}</p>
            <LinkBox url={joinLink(settings.joinCode)} />
            <p className="text-xs text-gray-500">Gửi mã hoặc link này vào nhóm Zalo của họ. Ai có mã đều gửi được yêu cầu, nhưng vẫn cần bạn duyệt.</p>
            <div className="flex gap-2">
              <Button onClick={newCode} disabled={busy}>Đổi mã</Button>
              <Button tone="ghost" onClick={() => update({ code: 'off' }, 'Đã tắt mã tham gia.')} disabled={busy}>Tắt mã</Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-gray-600">Chưa bật. Tạo mã để người trong họ nhập vào và xin tham gia.</p>
            <Button tone="primary" onClick={newCode} disabled={busy}>Tạo mã tham gia</Button>
          </>
        )}
      </div>
      <div className="rounded-lg border p-3 space-y-2 bg-gray-50">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5" checked={settings.listed} disabled={busy}
            onChange={(e) => update({ listed: e.target.checked }, e.target.checked ? 'Gia phả đã hiện trong tìm kiếm.' : 'Đã ẩn gia phả khỏi tìm kiếm.')} />
          <span>
            <span className="font-semibold text-gray-700">Hiện trong tìm kiếm</span>
            <span className="block text-xs text-gray-500">Người đã đăng nhập tìm theo tên sẽ thấy tên gia phả, mô tả, số người và số thành viên — không thấy cây hay thông tin ai.</span>
          </span>
        </label>
        <label className="block text-sm font-semibold text-gray-700">
          Mô tả ngắn <span className="font-normal text-gray-500">(quê quán, nhà thờ họ… giúp người tìm nhận ra đúng họ mình)</span>
          <div className="flex gap-2 mt-1">
            <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} className={inputStyle} placeholder="Ví dụ: Họ Nguyễn làng Đông Ngạc, Hà Nội" />
            {description.trim() !== settings.description && <Button tone="primary" onClick={() => update({ description: description.trim() }, 'Đã lưu mô tả.')} disabled={busy}>Lưu</Button>}
          </div>
        </label>
      </div>
    </section>
  );
};

export default JoiningSection;
