import React, { useCallback, useEffect, useState } from 'react';
import Modal, { Button } from '../ui/Modal';
import { useDialogs } from '../ui/DialogProvider';
import { useAuth } from '../../hooks/useAuth';
import { api, errorMessage, MyJoinRequest, PublicFamily } from '../../utils/api';

const inputStyle = 'block w-full border border-gray-300 rounded-lg p-2 bg-white text-sm focus:outline-hidden focus:border-blue-500 focus:ring-3 focus:ring-blue-300/40';
const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');

type Mode = 'code' | 'search';

const STATUS: Record<MyJoinRequest['status'], { label: string; style: string }> = {
  pending: { label: 'Chờ duyệt', style: 'bg-amber-100 text-amber-800' },
  approved: { label: 'Đã được nhận', style: 'bg-emerald-100 text-emerald-800' },
  rejected: { label: 'Bị từ chối', style: 'bg-red-100 text-red-800' },
};

interface JoinFamilyModalProps {
  onClose: () => void;
  /** Opens a family the person already belongs to (or was just let into). */
  onOpenFamily: (familyId: string) => void;
  /** From a join link (?join=): the code, looked up straight away. */
  initialCode?: string | null;
}

/**
 * Joining a family that already exists without an invitation: by the code an admin handed out, or
 * by finding a family its admins listed. Either way an admin approves the request.
 */
const JoinFamilyModal: React.FC<JoinFamilyModalProps> = ({ onClose, onOpenFamily, initialCode }) => {
  const { status, user, openSignIn } = useAuth();
  const { notify } = useDialogs();
  const [mode, setMode] = useState<Mode>('code');
  const [code, setCode] = useState(initialCode ?? '');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicFamily[] | null>(null);
  const [chosen, setChosen] = useState<{ family: PublicFamily; via: Mode; code?: string } | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<MyJoinRequest[]>([]);

  useEffect(() => {
    if (!user) return;
    api.myJoinRequests().then((r) => setMine(r.requests)).catch(() => { /* the list is a convenience */ });
  }, [user]);

  const lookUp = useCallback(async (value: string) => {
    setError(null);
    setChosen(null);
    setBusy(true);
    try {
      const { family } = await api.familyByCode(value);
      setChosen({ family, via: 'code', code: value });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }, []);

  // A join link: look the code up once signed in.
  useEffect(() => {
    if (initialCode && user) void lookUp(initialCode);
  }, [initialCode, user, lookUp]);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setError(null);
    setChosen(null);
    setBusy(true);
    try {
      setResults((await api.searchFamilies(query.trim())).families);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      const body = chosen.via === 'code' ? { code: chosen.code, message: message.trim() } : { familyId: chosen.family.id, message: message.trim() };
      const result = await api.requestJoin(body);
      setMine(result.requests);
      setChosen({ ...chosen, family: { ...chosen.family, requestId: result.requestId } });
      notify({ message: `Đã gửi yêu cầu tham gia "${chosen.family.name}"`, detail: 'Quản trị viên sẽ xem và duyệt. Bạn sẽ nhận email khi được nhận.', tone: 'success' });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async (requestId: string) => {
    try {
      setMine((await api.withdrawJoin(requestId)).requests);
      setChosen((c) => c && c.family.requestId === requestId ? { ...c, family: { ...c.family, requestId: null } } : c);
      setResults((list) => list && list.map((f) => (f.requestId === requestId ? { ...f, requestId: null } : f)));
    } catch (e) {
      notify({ message: 'Không rút được yêu cầu', detail: errorMessage(e), tone: 'error' });
    }
  };

  const switchMode = (next: Mode) => { setMode(next); setChosen(null); setError(null); };

  const familyCard = (family: PublicFamily, via: Mode) => (
    <div className="rounded-lg border p-3 space-y-2 bg-white">
      <div>
        <p className="font-bold text-gray-900">{family.name}</p>
        {family.description && <p className="text-sm text-gray-600">{family.description}</p>}
        <p className="text-xs text-gray-500">{family.people} người · {family.members} thành viên</p>
      </div>
      {family.isMember ? (
        <Button tone="primary" onClick={() => onOpenFamily(family.id)}>Bạn đã là thành viên — mở gia phả</Button>
      ) : family.requestId ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-amber-800">Đã gửi yêu cầu, đang chờ quản trị viên duyệt.</span>
          <Button tone="ghost" onClick={() => withdraw(family.requestId!)}>Rút yêu cầu</Button>
        </div>
      ) : chosen?.family.id === family.id ? (
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-gray-700">
            Lời nhắn cho quản trị viên <span className="font-normal text-gray-500">(bạn là ai trong họ, con cháu chi nào…)</span>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} rows={3} className={`${inputStyle} mt-1`}
              placeholder="Ví dụ: Cháu là con anh Minh, cháu nội ông Hai, chi 2." />
          </label>
          <Button tone="primary" onClick={send} disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi yêu cầu tham gia'}</Button>
        </div>
      ) : (
        <Button onClick={() => { setChosen({ family, via, code: chosen?.code }); setMessage(''); }}>Xin tham gia</Button>
      )}
    </div>
  );

  const pendingOrRecent = mine.filter((r) => r.status === 'pending' || r.status === 'approved' || r.status === 'rejected');

  return (
    <Modal open onClose={onClose} title="Tham gia gia phả có sẵn" size="md" footer={<Button className="ml-auto" onClick={onClose}>Đóng</Button>}>
      {status === 'no-server' ? <p className="text-sm text-red-700">Không kết nối được máy chủ. Hãy thử lại sau.</p>
        : !user ? (
          <div className="space-y-3 text-sm text-gray-700">
            <p>Hãy đăng nhập (hoặc tạo tài khoản) để xin tham gia gia phả của dòng họ.</p>
            <Button tone="primary" onClick={() => openSignIn({ reason: 'Đăng nhập để xin tham gia gia phả.' })}>Đăng nhập</Button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Xin vào gia phả mà người trong họ đã lập. Quản trị viên của gia phả sẽ xem lời nhắn, chọn quyền cho bạn rồi duyệt.
            </p>
            <div className="flex gap-1 rounded-lg bg-gray-100 p-1" role="tablist">
              {([['code', 'Nhập mã tham gia'], ['search', 'Tìm theo tên']] as const).map(([id, label]) => (
                <button key={id} role="tab" aria-selected={mode === id} onClick={() => switchMode(id)}
                  className={`flex-1 rounded-md px-3 py-1.5 text-sm font-semibold ${mode === id ? 'bg-white shadow-sm text-gray-900' : 'text-gray-600 hover:text-gray-900'}`}>
                  {label}
                </button>
              ))}
            </div>

            {mode === 'code' ? (
              <form onSubmit={(e) => { e.preventDefault(); if (code.trim()) void lookUp(code.trim()); }} className="space-y-2">
                <label className="block text-sm font-semibold text-gray-700">
                  Mã tham gia <span className="font-normal text-gray-500">(8 ký tự, xin từ quản trị viên gia phả)</span>
                  <div className="flex gap-2 mt-1">
                    <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className={`${inputStyle} font-mono tracking-widest uppercase`}
                      placeholder="ABCD-2345" maxLength={12} autoComplete="off" spellCheck={false} />
                    <Button tone="primary" type="submit" disabled={busy || !code.trim()}>Tìm</Button>
                  </div>
                </label>
                {chosen?.via === 'code' && familyCard(chosen.family, 'code')}
              </form>
            ) : (
              <div className="space-y-2">
                <form onSubmit={search} className="flex gap-2">
                  <input value={query} onChange={(e) => setQuery(e.target.value)} className={inputStyle} placeholder="Ví dụ: Họ Nguyễn Đông Ngạc" aria-label="Tên gia phả" />
                  <Button tone="primary" type="submit" disabled={busy || !query.trim()}>Tìm</Button>
                </form>
                <p className="text-xs text-gray-500">Chỉ tìm thấy gia phả mà quản trị viên đã cho phép hiện trong tìm kiếm.</p>
                {results?.length === 0 && <p className="text-sm text-gray-600">Không thấy gia phả nào. Hãy thử tên khác, hoặc xin mã tham gia từ người trong họ.</p>}
                <div className="space-y-2">{results?.map((f) => <React.Fragment key={f.id}>{familyCard(f, 'search')}</React.Fragment>)}</div>
              </div>
            )}

            {error && <p className="text-sm text-red-700 font-semibold">{error}</p>}

            {pendingOrRecent.length > 0 && (
              <section>
                <h3 className="text-sm font-bold text-gray-900 mb-1">Yêu cầu của bạn</h3>
                <ul className="divide-y rounded-lg border text-sm">
                  {pendingOrRecent.map((r) => (
                    <li key={r.id} className="p-2.5 flex items-center gap-2">
                      <span className="flex-1 min-w-0">
                        <span className="font-semibold">{r.familyName}</span>
                        <span className="block text-xs text-gray-500">Gửi {day(r.createdAt)}</span>
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS[r.status].style}`}>{STATUS[r.status].label}</span>
                      {r.status === 'pending' && <Button tone="ghost" onClick={() => withdraw(r.id)}>Rút</Button>}
                      {r.status === 'approved' && <Button onClick={() => onOpenFamily(r.familyId)}>Mở</Button>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
    </Modal>
  );
};

export default JoinFamilyModal;
