import React, { useCallback, useEffect, useState } from 'react';
import App from './App';
import InviteModal from './components/family/InviteModal';
import JoinFamilyModal from './components/family/JoinFamilyModal';
import type { FamilyTab } from './components/family/FamilyPanel';
import { useDialogs } from './components/ui/DialogProvider';
import { useAuth } from './hooks/useAuth';
import { TreeSource } from './hooks/useFamilyTree';
import { readParam, removeParams, takeParam } from './utils/url';

/** Which tree was open last: a family on the server, or (by default) the one in this browser. */
const SOURCE_KEY = 'familyTreeData.source';

const storedSource = (): TreeSource => {
  try {
    const value = localStorage.getItem(SOURCE_KEY);
    if (value?.startsWith('family:')) return { kind: 'remote', familyId: value.slice(7) };
  } catch { /* storage blocked: start with this browser's tree */ }
  return { kind: 'local' };
};

const rememberSource = (source: TreeSource) => {
  try {
    if (source.kind === 'remote') localStorage.setItem(SOURCE_KEY, `family:${source.familyId}`);
    else if (source.kind === 'local') localStorage.removeItem(SOURCE_KEY);
  } catch { /* a preference only */ }
};

/** From the page address: a share link, a family (from an email), or the last tree opened. */
const initialSource = (): TreeSource => {
  const share = readParam('share');
  if (share) return { kind: 'share', token: share };
  const family = readParam('family');
  if (family) {
    rememberSource({ kind: 'remote', familyId: family });
    return { kind: 'remote', familyId: family };
  }
  return storedSource();
};

/**
 * Chooses the tree to show and mounts App for it. App is keyed by the source (and, for a family
 * on the server, by who is signed in), so switching starts from a clean state.
 */
const AppRoot: React.FC = () => {
  const auth = useAuth();
  const { notify } = useDialogs();
  const [source, setSource] = useState<TreeSource>(initialSource);
  const [generation, setGeneration] = useState(0);
  const [inviteToken, setInviteToken] = useState<string | null>(() => takeParam('invite'));
  const [joinCode, setJoinCode] = useState<string | null>(() => takeParam('join'));
  const [panelTab, setPanelTab] = useState<FamilyTab | null>(() => (readParam('proposals') ? 'proposals' : null));

  useEffect(() => { removeParams('family', 'proposals'); }, []);

  const switchSource = useCallback((next: TreeSource) => {
    rememberSource(next);
    if (next.kind !== 'share') removeParams('share');
    setPanelTab(null);
    setSource(next);
    setGeneration((g) => g + 1);
  }, []);

  // A family on the server needs the server: without it, open this browser's tree for now.
  const offline = source.kind === 'remote' && auth.status === 'no-server';
  useEffect(() => {
    if (offline) notify({ message: 'Không kết nối được máy chủ', detail: 'Đang mở gia phả lưu trên máy này. Gia phả trên máy chủ sẽ mở lại khi có kết nối.', tone: 'error' });
  }, [offline, notify]);
  const shown: TreeSource = offline ? { kind: 'local' } : source;

  const waiting = shown.kind === 'remote' && auth.status === 'loading';
  const key = shown.kind === 'remote' ? `${generation}:remote:${auth.user?.id ?? 'anon'}` : `${generation}:${shown.kind}`;

  return (
    <>
      {waiting
        ? <div className="min-h-screen bg-gray-100 flex items-center justify-center text-gray-500" role="status">Đang mở gia phả…</div>
        : <App key={key} source={shown} loadKey={key} onSwitchSource={switchSource} initialPanelTab={panelTab} />}
      {inviteToken && (
        <InviteModal
          token={inviteToken}
          onClose={() => setInviteToken(null)}
          onAccepted={(familyId) => { setInviteToken(null); switchSource({ kind: 'remote', familyId }); }}
        />
      )}
      {joinCode && !inviteToken && (
        <JoinFamilyModal
          initialCode={joinCode}
          onClose={() => setJoinCode(null)}
          onOpenFamily={(familyId) => { setJoinCode(null); switchSource({ kind: 'remote', familyId }); }}
        />
      )}
    </>
  );
};

export default AppRoot;
