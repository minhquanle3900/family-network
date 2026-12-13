import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Modal, { Button } from '../ui/Modal';
import { useDialogs } from '../ui/DialogProvider';
import ChangeList from './ChangeList';
import JoiningSection from './JoiningSection';
import { useAuth } from '../../hooks/useAuth';
import { RemoteInfo } from '../../hooks/useFamilyTree';
import { FamilyTreeData } from '../../types';
import { api, ApiRequestError, errorMessage, HistoryEntry, HistoryItem, Invite, Member, Proposal, ShareLink } from '../../utils/api';
import { describeChanges, nameLookup } from '../../utils/changeDetails';
import { describeMembership, Membership, Role, ROLE_LABELS } from '../../utils/permissions';

export type FamilyTab = 'members' | 'share' | 'proposals' | 'history' | 'settings';

interface FamilyPanelProps {
  open: boolean;
  onClose: () => void;
  info: RemoteInfo;
  data: FamilyTreeData;
  initialTab?: FamilyTab;
  /** Fetches the tree again after a change made here (approval, undo, roles). */
  onSynced: () => Promise<void>;
  onRenamed: (name: string) => void;
  /** The member left the family, or it was deleted. */
  onLeft: () => void;
}

const inputStyle = 'block w-full border border-gray-300 rounded-lg p-2 bg-white text-sm focus:outline-hidden focus:border-blue-500 focus:ring-3 focus:ring-blue-300/40';
const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');

const copy = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

/** A link to hand out, with a copy button (falls back to selecting the text). */
export const LinkBox: React.FC<{ url: string }> = ({ url }) => {
  const { notify } = useDialogs();
  return (
    <div className="flex gap-2">
      <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className={`${inputStyle} font-mono text-xs`} aria-label="Đường link" />
      <Button onClick={async () => notify(await copy(url) ? { message: 'Đã chép link.', tone: 'success' } : { message: 'Không chép được, hãy chọn link rồi chép tay.', tone: 'error' })}>Chép</Button>
    </div>
  );
};

/** Role and, for an editor, the branches (chi) they may edit; none ticked means the whole tree. */
export const RolePicker: React.FC<{ value: Membership; branches: string[]; onChange: (m: Membership) => void }> = ({ value, branches, onChange }) => (
  <div className="space-y-2">
    <select
      value={value.role}
      onChange={(e) => onChange({ role: e.target.value as Role, branches: e.target.value === 'editor' ? value.branches : null })}
      className={inputStyle}
      aria-label="Vai trò"
    >
      <option value="viewer">{ROLE_LABELS.viewer} — xem, gửi đề xuất</option>
      <option value="editor">{ROLE_LABELS.editor} — sửa trực tiếp</option>
      <option value="admin">{ROLE_LABELS.admin} — mọi quyền, mời người</option>
    </select>
    {value.role === 'editor' && branches.length > 0 && (
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <legend className="text-xs text-gray-500 mb-1">Chỉ được sửa các chi (bỏ trống: cả cây)</legend>
        {branches.map((b) => (
          <label key={b} className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={!!value.branches?.includes(b)}
              onChange={(e) => {
                const next = e.target.checked ? [...(value.branches ?? []), b] : (value.branches ?? []).filter((x) => x !== b);
                onChange({ role: 'editor', branches: next.length ? next : null });
              }}
            />
            {b}
          </label>
        ))}
      </fieldset>
    )}
  </div>
);

const useBranches = (data: FamilyTreeData) => useMemo(
  () => [...new Set(Object.values(data.people).map((p) => p.branch?.trim()).filter((b): b is string => !!b))].sort((a, b) => a.localeCompare(b, 'vi')),
  [data.people],
);

/** Runs a request, reporting failures; returns the result or null. */
const useRequest = () => {
  const { notify } = useDialogs();
  return useCallback(async <T,>(action: () => Promise<T>, failure = 'Không thực hiện được'): Promise<T | null> => {
    try {
      return await action();
    } catch (error) {
      notify({ message: failure, detail: errorMessage(error), tone: 'error' });
      return null;
    }
  }, [notify]);
};

// --- Members and invitations ---

const MembersTab: React.FC<{ info: RemoteInfo; data: FamilyTreeData; onSynced: () => Promise<void>; onLeft: () => void }> = ({ info, data, onSynced, onLeft }) => {
  const { user } = useAuth();
  const { confirm, notify } = useDialogs();
  const request = useRequest();
  const branches = useBranches(data);
  const isAdmin = info.membership.role === 'admin';
  const [members, setMembers] = useState<Member[] | null>(null);
  const [edits, setEdits] = useState<Record<string, Membership>>({});
  const [invites, setInvites] = useState<Invite[]>([]);
  const [invite, setInvite] = useState<{ email: string; membership: Membership }>({ email: '', membership: { role: 'viewer', branches: null } });
  const [created, setCreated] = useState<{ url: string; email: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void request(() => api.members(info.familyId), 'Không tải được danh sách thành viên').then((r) => r && setMembers(r.members));
    if (isAdmin) void request(() => api.invites(info.familyId)).then((r) => r && setInvites(r.invites));
  }, [info.familyId, isAdmin, request]);

  const save = async (member: Member) => {
    const next = edits[member.userId];
    const result = await request(() => api.setMember(info.familyId, member.userId, next.role, next.branches), 'Không đổi được quyền');
    if (!result) return;
    setMembers(result.members);
    setEdits(({ [member.userId]: _done, ...rest }) => rest);
    notify({ message: `${member.name}: ${describeMembership(next)}.`, tone: 'success' });
    if (member.userId === user?.id) await onSynced();
  };

  const remove = async (member: Member) => {
    const self = member.userId === user?.id;
    const ok = await confirm(self
      ? { title: 'Rời gia phả này?', message: 'Bạn sẽ không xem được gia phả này nữa cho tới khi được mời lại.', confirmText: 'Rời gia phả', tone: 'danger' }
      : { title: `Mời ${member.name} ra khỏi gia phả?`, message: 'Người này sẽ không xem hay sửa được gia phả nữa.', confirmText: 'Mời ra', tone: 'danger' });
    if (!ok) return;
    const result = await request(() => api.removeMember(info.familyId, member.userId), 'Không thực hiện được');
    if (!result) return;
    if (self) { onLeft(); return; }
    setMembers(result.members);
  };

  const createInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const email = invite.email.trim();
    const result = await request(() => api.createInvite(info.familyId, { email: email || null, ...invite.membership }), 'Không tạo được lời mời');
    setBusy(false);
    if (!result) return;
    setInvites(result.invites);
    setCreated({ url: result.invite.url, email });
    setInvite((v) => ({ ...v, email: '' }));
  };

  const revoke = async (id: string) => {
    const result = await request(() => api.revokeInvite(info.familyId, id), 'Không huỷ được lời mời');
    if (result) setInvites(result.invites);
  };

  return (
    <div className="space-y-6">
      {isAdmin && <JoiningSection familyId={info.familyId} part="requests" branches={branches} onMembers={setMembers} />}
      <section>
        <h3 className="font-bold text-gray-900 mb-2">Thành viên {members && <span className="font-normal text-gray-500">({members.length})</span>}</h3>
        {!members ? <p className="text-sm text-gray-500">Đang tải…</p> : (
          <ul className="divide-y rounded-lg border">
            {members.map((m) => {
              const edit = edits[m.userId];
              return (
                <li key={m.userId} className="p-3 flex flex-col md:flex-row md:items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900 truncate">{m.name}{m.userId === user?.id && <span className="ml-1.5 text-xs font-bold text-emerald-700">(bạn)</span>}</p>
                    <p className="text-xs text-gray-500 truncate">{m.email} · tham gia {day(m.joinedAt)}</p>
                    {!isAdmin && <p className="text-xs font-semibold text-gray-700 mt-0.5">{describeMembership(m)}</p>}
                  </div>
                  {isAdmin ? (
                    <div className="md:w-72 space-y-2">
                      <RolePicker value={edit ?? m} branches={branches} onChange={(next) => setEdits((all) => ({ ...all, [m.userId]: next }))} />
                      <div className="flex gap-2 justify-end">
                        {m.userId !== user?.id && <Button tone="ghost" className="text-red-700!" onClick={() => remove(m)}>Mời ra</Button>}
                        {edit && <Button tone="primary" onClick={() => save(m)}>Lưu</Button>}
                      </div>
                    </div>
                  ) : m.userId === user?.id && <Button tone="ghost" className="text-red-700! self-start" onClick={() => remove(m)}>Rời gia phả</Button>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {isAdmin && (
        <section className="space-y-3">
          <h3 className="font-bold text-gray-900">Mời người tham gia</h3>
          <form onSubmit={createInvite} className="rounded-lg border p-3 space-y-3 bg-gray-50">
            <label className="block text-sm font-semibold text-gray-700">
              Email <span className="font-normal text-gray-500">(không bắt buộc — để trống thì chỉ tạo link để tự gửi qua Zalo, Messenger…)</span>
              <input type="email" value={invite.email} onChange={(e) => setInvite((v) => ({ ...v, email: e.target.value }))} className={`${inputStyle} mt-1`} placeholder="ten@example.com" />
            </label>
            <RolePicker value={invite.membership} branches={branches} onChange={(membership) => setInvite((v) => ({ ...v, membership }))} />
            <Button tone="primary" type="submit" disabled={busy}>{busy ? 'Đang tạo…' : invite.email.trim() ? 'Gửi lời mời' : 'Tạo link mời'}</Button>
            {created && (
              <div className="space-y-1.5 pt-1">
                <p className="text-sm text-emerald-800 font-semibold">{created.email ? `Đã gửi lời mời tới ${created.email}. Link mời:` : 'Đã tạo link mời — gửi cho người cần mời:'}</p>
                <LinkBox url={created.url} />
                <p className="text-xs text-gray-500">Link dùng được một lần, trong 14 ngày. Người nhận cần đăng nhập (hoặc tạo tài khoản) để nhận lời mời.</p>
              </div>
            )}
          </form>
          {invites.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-gray-700 mb-1">Lời mời chưa dùng</h4>
              <ul className="divide-y rounded-lg border text-sm">
                {invites.map((i) => (
                  <li key={i.id} className="p-2.5 flex items-center gap-2">
                    <span className="flex-1 min-w-0">
                      <span className="font-semibold">{i.email ?? 'Link mời'}</span> · {describeMembership(i)}
                      <span className="block text-xs text-gray-500">{i.createdBy} tạo {day(i.createdAt)}, hết hạn {day(i.expiresAt)}</span>
                    </span>
                    <Button tone="ghost" onClick={() => revoke(i.id)}>Huỷ</Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {isAdmin && <JoiningSection familyId={info.familyId} part="settings" />}
    </div>
  );
};

// --- Read-only share links ---

const ShareTab: React.FC<{ info: RemoteInfo }> = ({ info }) => {
  const request = useRequest();
  const [shares, setShares] = useState<ShareLink[] | null>(null);
  const [label, setLabel] = useState('');
  const [days, setDays] = useState<number | null>(null);

  useEffect(() => {
    void request(() => api.shares(info.familyId), 'Không tải được link chia sẻ').then((r) => r && setShares(r.shares));
  }, [info.familyId, request]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await request(() => api.createShare(info.familyId, label.trim(), days), 'Không tạo được link');
    if (result) { setShares(result.shares); setLabel(''); }
  };
  const revoke = async (id: string) => {
    const result = await request(() => api.revokeShare(info.familyId, id), 'Không thu hồi được link');
    if (result) setShares(result.shares);
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-gray-600">
        Ai có link chia sẻ đều xem được gia phả mà không cần tài khoản, nhưng không sửa được. Với người còn sống, link ẩn số
        điện thoại, email, địa chỉ nhà và ngày sinh chi tiết (chỉ hiện năm sinh).
      </p>
      <form onSubmit={create} className="rounded-lg border p-3 bg-gray-50 grid gap-3 md:grid-cols-[1fr_auto_auto] md:items-end">
        <label className="block text-sm font-semibold text-gray-700">
          Ghi chú cho link
          <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={100} className={`${inputStyle} mt-1`} placeholder="Ví dụ: nhóm Zalo họ Nguyễn" />
        </label>
        <label className="block text-sm font-semibold text-gray-700">
          Thời hạn
          <select value={days ?? ''} onChange={(e) => setDays(e.target.value ? Number(e.target.value) : null)} className={`${inputStyle} mt-1`}>
            <option value="">Không hết hạn</option>
            <option value="7">7 ngày</option>
            <option value="30">30 ngày</option>
            <option value="365">1 năm</option>
          </select>
        </label>
        <Button tone="primary" type="submit">Tạo link</Button>
      </form>
      {!shares ? <p className="text-sm text-gray-500">Đang tải…</p> : shares.length === 0 ? <p className="text-sm text-gray-500">Chưa có link chia sẻ nào.</p> : (
        <ul className="space-y-3">
          {shares.map((s) => (
            <li key={s.id} className="rounded-lg border p-3 space-y-2">
              <div className="flex items-start gap-2">
                <p className="flex-1 text-sm">
                  <b>{s.label || 'Link chia sẻ'}</b>
                  <span className="block text-xs text-gray-500">{s.createdBy} tạo {day(s.createdAt)} · {s.expiresAt ? `hết hạn ${day(s.expiresAt)}` : 'không hết hạn'}</span>
                </p>
                <Button tone="ghost" className="text-red-700!" onClick={() => revoke(s.id)}>Thu hồi</Button>
              </div>
              <LinkBox url={s.url} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

// --- Proposals ---

const STATUS: Record<Proposal['status'], { label: string; style: string }> = {
  pending: { label: 'Chờ duyệt', style: 'bg-amber-100 text-amber-800' },
  approved: { label: 'Đã duyệt', style: 'bg-emerald-100 text-emerald-800' },
  rejected: { label: 'Từ chối', style: 'bg-red-100 text-red-800' },
  withdrawn: { label: 'Đã rút', style: 'bg-gray-100 text-gray-600' },
};

const ProposalCard: React.FC<{ proposal: Proposal; data: FamilyTreeData; mine: boolean; onAct: (action: 'approve' | 'reject' | 'withdraw', note?: string) => Promise<void> }> = ({ proposal: p, data, mine, onAct }) => {
  const [open, setOpen] = useState(p.status === 'pending');
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const items = useMemo(() => describeChanges(p.changes, p.current, nameLookup(p.changes.people, data.people, p.current.people)), [p, data.people]);
  const act = async (action: 'approve' | 'reject' | 'withdraw', withNote?: string) => {
    setBusy(true);
    await onAct(action, withNote);
    setBusy(false);
  };

  return (
    <li className="rounded-lg border p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={`px-1.5 py-0.5 rounded text-xs font-bold ${STATUS[p.status].style}`}>{STATUS[p.status].label}</span>
        <b className="text-gray-900">{p.summary}</b>
      </div>
      <p className="text-xs text-gray-500">
        {p.author.name}{mine && ' (bạn)'} gửi {when(p.createdAt)}
        {p.reviewer && ` · ${p.reviewer} ${p.status === 'approved' ? 'duyệt' : 'xử lý'} ${p.reviewedAt ? when(p.reviewedAt) : ''}`}
      </p>
      {p.message && <p className="text-sm bg-gray-50 border rounded-lg p-2 whitespace-pre-line">“{p.message}”</p>}
      {p.note && <p className="text-sm text-red-800 bg-red-50 border border-red-100 rounded-lg p-2 whitespace-pre-line">Lý do từ chối: {p.note}</p>}
      {p.conflicts.length > 0 && <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">Có người đã sửa một số người trong đề xuất này sau khi nó được gửi; duyệt sẽ ghi đè các sửa đổi đó.</p>}
      <button className="text-sm font-semibold text-blue-700 hover:underline" onClick={() => setOpen((v) => !v)}>{open ? 'Ẩn chi tiết' : 'Xem chi tiết'}</button>
      {open && <ChangeList items={items} conflicts={p.conflicts} />}
      {p.status === 'pending' && (p.canReview || mine) && (
        rejecting ? (
          <div className="space-y-2">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} className={inputStyle} placeholder="Lý do (người gửi sẽ thấy)" autoFocus />
            <div className="flex gap-2 justify-end">
              <Button onClick={() => setRejecting(false)}>Thôi</Button>
              <Button tone="danger" disabled={busy} onClick={() => act('reject', note.trim() || undefined)}>Từ chối</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2 justify-end">
            {mine && <Button tone="ghost" disabled={busy} onClick={() => act('withdraw')}>Rút đề xuất</Button>}
            {p.canReview && <Button disabled={busy} onClick={() => setRejecting(true)}>Từ chối…</Button>}
            {p.canReview && <Button tone="primary" disabled={busy} onClick={() => act('approve')}>Duyệt</Button>}
          </div>
        )
      )}
    </li>
  );
};

const ProposalsTab: React.FC<{ info: RemoteInfo; data: FamilyTreeData; onSynced: () => Promise<void> }> = ({ info, data, onSynced }) => {
  const { user } = useAuth();
  const { confirm, notify } = useDialogs();
  const request = useRequest();
  const [onlyPending, setOnlyPending] = useState(true);
  const [proposals, setProposals] = useState<Proposal[] | null>(null);

  const reload = useCallback(async () => {
    const result = await request(() => api.proposals(info.familyId, onlyPending ? 'pending' : undefined), 'Không tải được đề xuất');
    if (result) setProposals(result.proposals);
  }, [info.familyId, onlyPending, request]);

  useEffect(() => { void reload(); }, [reload]);

  const act = async (p: Proposal, action: 'approve' | 'reject' | 'withdraw', note?: string) => {
    try {
      if (action === 'approve') {
        let force = false;
        if (p.conflicts.length > 0) {
          force = await confirm({ title: 'Duyệt và ghi đè?', message: 'Một số người trong đề xuất đã được sửa sau khi đề xuất được gửi. Duyệt sẽ thay những sửa đổi đó bằng nội dung đề xuất.', confirmText: 'Duyệt và ghi đè', tone: 'danger' });
          if (!force) return;
        }
        await api.approve(info.familyId, p.id, force);
        notify({ message: `Đã duyệt: ${p.summary}`, tone: 'success' });
      } else if (action === 'reject') {
        await api.reject(info.familyId, p.id, note);
        notify({ message: 'Đã từ chối đề xuất.', tone: 'success' });
      } else {
        await api.withdraw(info.familyId, p.id);
        notify({ message: 'Đã rút đề xuất.', tone: 'success' });
      }
    } catch (error) {
      const conflict = error instanceof ApiRequestError && (error.code === 'conflict' || error.code === 'integrity');
      notify({ message: conflict ? 'Đề xuất không còn khớp với gia phả' : 'Không thực hiện được', detail: errorMessage(error), tone: 'error' });
    }
    await Promise.all([reload(), onSynced()]);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-gray-600">
          {info.membership.role === 'viewer'
            ? 'Đề xuất bạn đã gửi và kết quả duyệt.'
            : 'Thay đổi do người chỉ xem (hoặc biên tập viên sửa ngoài chi của mình) gửi lên, chờ người có quyền duyệt.'}
        </p>
        <label className="inline-flex items-center gap-1.5 text-sm"><input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} /> Chỉ chờ duyệt</label>
      </div>
      {!proposals ? <p className="text-sm text-gray-500">Đang tải…</p> : proposals.length === 0 ? <p className="text-sm text-gray-500">Không có đề xuất nào{onlyPending ? ' đang chờ duyệt' : ''}.</p> : (
        <ul className="space-y-3">
          {proposals.map((p) => <ProposalCard key={p.id} proposal={p} data={data} mine={p.author.id === user?.id} onAct={(action, note) => act(p, action, note)} />)}
        </ul>
      )}
    </div>
  );
};

// --- History ---

const KINDS: Record<HistoryItem['kind'], string> = { create: 'Tạo', edit: 'Sửa', proposal: 'Đề xuất', import: 'Nhập', revert: 'Hoàn tác' };

const HistoryTab: React.FC<{ info: RemoteInfo; data: FamilyTreeData; onSynced: () => Promise<void> }> = ({ info, data, onSynced }) => {
  const { confirm, notify } = useDialogs();
  const request = useRequest();
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [more, setMore] = useState(false);
  const [details, setDetails] = useState<Record<number, HistoryEntry>>({});

  const load = useCallback(async (before?: number) => {
    const result = await request(() => api.history(info.familyId, before), 'Không tải được nhật ký');
    if (!result) return;
    setItems((list) => (before && list ? [...list, ...result.history] : result.history));
    setMore(result.history.length === 50);
  }, [info.familyId, request]);

  useEffect(() => { void load(); }, [load]);

  const toggle = async (version: number) => {
    if (details[version]) { setDetails(({ [version]: _hidden, ...rest }) => rest); return; }
    const result = await request(() => api.historyEntry(info.familyId, version), 'Không tải được chi tiết');
    if (result) setDetails((all) => ({ ...all, [version]: result.entry }));
  };

  const revert = async (item: HistoryItem) => {
    const ok = await confirm({ title: 'Hoàn tác thay đổi này?', message: `“${item.summary}” (${when(item.at)}) sẽ được đưa về như trước. Việc hoàn tác cũng được ghi vào nhật ký.`, confirmText: 'Hoàn tác' });
    if (!ok) return;
    try {
      await api.revert(info.familyId, item.version);
      notify({ message: `Đã hoàn tác: ${item.summary}`, tone: 'success' });
    } catch (error) {
      notify({ message: 'Không hoàn tác được', detail: error instanceof ApiRequestError && error.code === 'conflict' ? 'Những người trong thay đổi này đã được sửa tiếp sau đó.' : errorMessage(error), tone: 'error' });
    }
    await Promise.all([load(), onSynced()]);
  };

  const canRevert = info.membership.role !== 'viewer';

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">Mọi thay đổi đã lưu vào gia phả: ai sửa, lúc nào, sửa gì.</p>
      {!items ? <p className="text-sm text-gray-500">Đang tải…</p> : (
        <ul className="divide-y rounded-lg border">
          {items.map((item) => {
            const entry = details[item.version];
            return (
              <li key={item.version} className="p-3 space-y-2">
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 px-1.5 py-0.5 rounded text-[11px] font-bold bg-gray-100 text-gray-700 whitespace-nowrap">{KINDS[item.kind]}</span>
                  <div className="flex-1 min-w-0 text-sm">
                    <p className="font-semibold text-gray-900">{item.summary}</p>
                    <p className="text-xs text-gray-500">
                      {item.user?.name ?? 'Không rõ'}{item.approvedBy && `, ${item.approvedBy} duyệt`} · {when(item.at)} · bản {item.version}
                    </p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    {item.kind !== 'create' && <Button tone="ghost" onClick={() => toggle(item.version)}>{entry ? 'Ẩn' : 'Chi tiết'}</Button>}
                    {canRevert && item.kind !== 'create' && <Button tone="ghost" onClick={() => revert(item)}>Hoàn tác</Button>}
                  </div>
                </div>
                {entry && <ChangeList items={describeChanges(entry.changes, entry.previous, nameLookup(entry.changes.people, entry.previous.people, data.people))} />}
              </li>
            );
          })}
        </ul>
      )}
      {more && items && <Button onClick={() => load(items[items.length - 1].version)}>Xem thêm</Button>}
    </div>
  );
};

// --- Settings ---

const SettingsTab: React.FC<{ info: RemoteInfo; onRenamed: (name: string) => void; onLeft: () => void }> = ({ info, onRenamed, onLeft }) => {
  const { user } = useAuth();
  const { confirm, notify } = useDialogs();
  const request = useRequest();
  const [name, setName] = useState(info.name);
  const isAdmin = info.membership.role === 'admin';

  const rename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || name.trim() === info.name) return;
    if (await request(() => api.renameFamily(info.familyId, name.trim()), 'Không đổi được tên')) {
      onRenamed(name.trim());
      notify({ message: 'Đã đổi tên gia phả.', tone: 'success' });
    }
  };

  const leave = async () => {
    if (!user) return;
    const ok = await confirm({ title: 'Rời gia phả này?', message: 'Bạn sẽ không xem được gia phả này nữa cho tới khi được mời lại.', confirmText: 'Rời gia phả', tone: 'danger' });
    if (ok && await request(() => api.removeMember(info.familyId, user.id), 'Không rời được gia phả')) onLeft();
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Xoá vĩnh viễn "${info.name}"?`,
      message: 'Gia phả, nhật ký, lời mời và link chia sẻ sẽ bị xoá khỏi máy chủ cho mọi thành viên, không khôi phục được. Hãy tải bản sao lưu trước.',
      confirmText: 'Xoá vĩnh viễn',
      tone: 'danger',
    });
    if (ok && await request(() => api.deleteFamily(info.familyId), 'Không xoá được gia phả')) {
      notify({ message: `Đã xoá gia phả "${info.name}".`, tone: 'success' });
      onLeft();
    }
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-gray-600">Quyền của bạn: <b>{describeMembership(info.membership)}</b>.</p>
      {isAdmin && (
        <form onSubmit={rename} className="space-y-2">
          <label className="block text-sm font-semibold text-gray-700">
            Tên gia phả
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={`${inputStyle} mt-1`} />
          </label>
          <Button tone="primary" type="submit" disabled={!name.trim() || name.trim() === info.name}>Đổi tên</Button>
        </form>
      )}
      <section className="rounded-lg border border-red-200 p-3 space-y-2">
        <h3 className="font-bold text-red-800">Rời hoặc xoá</h3>
        <div className="flex flex-wrap gap-2">
          <Button onClick={leave}>Rời gia phả</Button>
          {isAdmin && <Button tone="danger" onClick={remove}>Xoá gia phả khỏi máy chủ</Button>}
        </div>
        <p className="text-xs text-gray-500">Gia phả cần ít nhất một quản trị viên: hãy giao quyền quản trị cho người khác trước khi rời.</p>
      </section>
    </div>
  );
};

/** Members, invitations, share links, proposals and history of a family on the server. */
const FamilyPanel: React.FC<FamilyPanelProps> = ({ open, onClose, info, data, initialTab = 'members', onSynced, onRenamed, onLeft }) => {
  const [tab, setTab] = useState<FamilyTab>(initialTab);
  useEffect(() => { if (open) setTab(initialTab); }, [open, initialTab]);
  const isAdmin = info.membership.role === 'admin';
  const tabs: { id: FamilyTab; label: string }[] = [
    { id: 'members', label: 'Thành viên' },
    ...(isAdmin ? [{ id: 'share' as const, label: 'Link chia sẻ' }] : []),
    { id: 'proposals', label: `Đề xuất${info.pendingProposals ? ` (${info.pendingProposals})` : ''}` },
    { id: 'history', label: 'Nhật ký' },
    { id: 'settings', label: 'Cài đặt' },
  ];

  return (
    <Modal open={open} onClose={onClose} title={info.name} subtitle={`Gia phả trên máy chủ · ${describeMembership(info.membership)}`} size="xl" padded={false}>
      <div className="sticky top-0 z-10 bg-white border-b px-3 md:px-5 pt-2">
        <div className="flex gap-1 overflow-x-auto no-scrollbar" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px ${tab === t.id ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-600 hover:text-gray-900'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="px-5 md:px-6 py-5">
        {tab === 'members' && <MembersTab info={info} data={data} onSynced={onSynced} onLeft={onLeft} />}
        {tab === 'share' && isAdmin && <ShareTab info={info} />}
        {tab === 'proposals' && <ProposalsTab info={info} data={data} onSynced={onSynced} />}
        {tab === 'history' && <HistoryTab info={info} data={data} onSynced={onSynced} />}
        {tab === 'settings' && <SettingsTab info={info} onRenamed={onRenamed} onLeft={onLeft} />}
      </div>
    </Modal>
  );
};

export default FamilyPanel;
