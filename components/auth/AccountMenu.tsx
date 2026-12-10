import React, { useEffect, useRef, useState } from 'react';
import AccountModal from './AccountModal';
import JoinFamilyModal from '../family/JoinFamilyModal';
import NewFamilyModal from '../family/NewFamilyModal';
import UserIcon from '../icons/UserIcon';
import { useAuth } from '../../hooks/useAuth';
import { TreeSource } from '../../hooks/useFamilyTree';
import { FamilyTreeData } from '../../types';
import { api, errorMessage, FamilySummary } from '../../utils/api';
import { describeMembership } from '../../utils/permissions';

interface AccountMenuProps {
  source: TreeSource;
  onSwitchSource: (source: TreeSource) => void;
  /** The tree in this browser, when it is the one open (to copy it to the server). */
  localData: FamilyTreeData | null;
  suggestedName: string;
}

const itemStyle = 'w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-gray-100';

/**
 * Signing in, and choosing which tree to open: the one in this browser or a family on the server.
 */
const AccountMenu: React.FC<AccountMenuProps> = ({ source, onSwitchSource, localData, suggestedName }) => {
  const { user, openSignIn, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [families, setFamilies] = useState<FamilySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'account' | 'new' | 'join' | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !user) return;
    api.families().then((r) => { setFamilies(r.families); setError(null); }).catch((e) => setError(errorMessage(e)));
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  if (!user) {
    return (
      <button
        onClick={() => openSignIn()}
        className="p-2 md:p-2.5 sm:px-2.5 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-100 whitespace-nowrap flex items-center gap-1.5"
        title="Đăng nhập để dùng gia phả chung với cả họ"
        aria-label="Đăng nhập"
      >
        <UserIcon className="w-5 h-5 sm:hidden" />
        <span className="hidden sm:inline">Đăng nhập</span>
      </button>
    );
  }

  const choose = (next: TreeSource) => {
    setOpen(false);
    onSwitchSource(next);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className={`w-9 h-9 rounded-full font-bold text-sm flex items-center justify-center transition ${open ? 'bg-blue-700 text-white' : 'bg-blue-100 text-blue-800 hover:bg-blue-200'}`}
        title={`${user.name} (${user.email})`}
        aria-label="Tài khoản và gia phả"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {(user.name.trim()[0] ?? '?').toUpperCase()}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[min(92vw,20rem)] rounded-xl shadow-xl bg-white border z-40 p-1.5 modal-panel-in" role="menu">
          <div className="px-3 py-2 border-b mb-1">
            <p className="font-bold text-gray-900 truncate">{user.name}</p>
            <p className="text-xs text-gray-500 truncate">{user.email}</p>
          </div>
          <p className="px-3 pt-2 pb-1 text-[11px] font-semibold text-gray-400 uppercase tracking-wide">Gia phả trên máy chủ</p>
          {error && <p className="px-3 py-1 text-xs text-red-700">{error}</p>}
          {!families && !error && <p className="px-3 py-1 text-xs text-gray-500">Đang tải…</p>}
          {families?.length === 0 && <p className="px-3 py-1 text-xs text-gray-500">Bạn chưa tham gia gia phả nào. Tạo gia phả mới cho dòng họ, hoặc xin tham gia gia phả người trong họ đã lập.</p>}
          <div className="max-h-64 overflow-y-auto">
            {families?.map((f) => {
              const current = source.kind === 'remote' && source.familyId === f.id;
              return (
                <button key={f.id} role="menuitem" onClick={() => choose({ kind: 'remote', familyId: f.id })} className={`${itemStyle} ${current ? 'bg-blue-50' : ''}`}>
                  <span className="flex items-center gap-2">
                    <span className="flex-1 min-w-0 font-semibold text-gray-800 truncate">{current && '✓ '}{f.name}</span>
                    {f.pendingProposals > 0 && f.membership.role !== 'viewer' && <span className="px-1.5 rounded-full bg-amber-500 text-white text-[11px] font-bold" title="Đề xuất chờ duyệt">{f.pendingProposals}</span>}
                    {f.pendingJoinRequests > 0 && <span className="px-1.5 rounded-full bg-blue-600 text-white text-[11px] font-bold" title="Người xin tham gia chờ duyệt">＋{f.pendingJoinRequests}</span>}
                  </span>
                  <span className="block text-xs text-gray-500">{describeMembership(f.membership)} · {f.people} người · {f.members} thành viên</span>
                </button>
              );
            })}
          </div>
          <button role="menuitem" onClick={() => { setOpen(false); setDialog('new'); }} className={`${itemStyle} font-semibold text-blue-700`}>
            {source.kind === 'local' && localData && Object.keys(localData.people).length > 0 && !localData.isSample ? '＋ Đưa gia phả trên máy này lên máy chủ…' : '＋ Tạo gia phả mới trên máy chủ…'}
          </button>
          <button role="menuitem" onClick={() => { setOpen(false); setDialog('join'); }} className={`${itemStyle} font-semibold text-blue-700`}>
            ＋ Xin tham gia gia phả có sẵn…
          </button>
          <div className="border-t my-1" />
          <button role="menuitem" onClick={() => choose({ kind: 'local' })} className={`${itemStyle} ${source.kind === 'local' ? 'bg-blue-50' : ''}`}>
            <span className="block font-semibold text-gray-800">{source.kind === 'local' && '✓ '}Gia phả trên máy này</span>
            <span className="block text-xs text-gray-500">Chỉ lưu trong trình duyệt này, không chia sẻ</span>
          </button>
          <div className="border-t my-1" />
          <button role="menuitem" onClick={() => { setOpen(false); setDialog('account'); }} className={itemStyle}>Tài khoản và mật khẩu…</button>
          <button
            role="menuitem"
            onClick={async () => {
              setOpen(false);
              if (await signOut() && source.kind === 'remote') onSwitchSource({ kind: 'local' });
            }}
            className={itemStyle}
          >
            Đăng xuất
          </button>
        </div>
      )}
      {dialog === 'account' && <AccountModal open onClose={() => setDialog(null)} />}
      {dialog === 'join' && <JoinFamilyModal onClose={() => setDialog(null)} onOpenFamily={(familyId) => { setDialog(null); onSwitchSource({ kind: 'remote', familyId }); }} />}
      {dialog === 'new' && (
        <NewFamilyModal
          open
          onClose={() => setDialog(null)}
          localData={source.kind === 'local' ? localData : null}
          suggestedName={suggestedName}
          onCreated={(familyId) => { setDialog(null); onSwitchSource({ kind: 'remote', familyId }); }}
        />
      )}
    </div>
  );
};

export default AccountMenu;
