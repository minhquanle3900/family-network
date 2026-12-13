import { FamilyTreeData, Person, Place } from '../types';
import { TreeChanges } from './changes';
import { Membership, Role } from './permissions';

/**
 * Client of the optional server (server/, docs/may-chu.md). Without a server (e.g. on GitHub
 * Pages) `api.config()` fails and the app stays on the tree kept in this browser.
 */

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/** Relative to the page, so an app served under a sub-path finds its own server. */
const apiUrl = (path: string) => new URL(`api${path}`, document.baseURI).toString();

export const request = async <T>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> => {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      method,
      credentials: 'same-origin',
      // The server refuses changes without this header, which other sites cannot add.
      headers: { 'x-gia-pha': '1', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiRequestError(0, 'offline', 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  }
  const json = (await res.json().catch(() => null)) as (Record<string, unknown> & { error?: string; code?: string }) | null;
  if (!res.ok || json === null) {
    throw new ApiRequestError(res.status, json?.code ?? 'http', json?.error ?? `Máy chủ trả lỗi ${res.status}.`, json ?? {});
  }
  return json as T;
};

export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

export interface ServerInfo {
  server: true;
  googleClientId: string | null;
  devMailbox: boolean;
}

export interface User {
  id: string;
  email: string;
  name: string;
  hasPassword: boolean;
  hasGoogle: boolean;
}

export interface FamilySummary {
  id: string;
  name: string;
  version: number;
  updatedAt: string;
  membership: Membership;
  members: number;
  people: number;
  pendingProposals: number;
  /** Requests to join waiting for review (counted for admins only). */
  pendingJoinRequests: number;
}

export interface FamilyInfo {
  id: string;
  name: string;
  version: number;
  updatedAt: string;
  membership: Membership;
  pendingProposals: number;
}

export interface Member extends Membership {
  userId: string;
  name: string;
  email: string;
  joinedAt: string;
}

export interface Invite extends Membership {
  id: string;
  email: string | null;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
}

export interface InviteOffer extends Membership {
  familyId: string;
  familyName: string;
  invitedBy: string;
  email: string | null;
  expiresAt: string;
}

/** What someone outside a family sees of it before asking to join. */
export interface PublicFamily {
  id: string;
  name: string;
  description: string;
  people: number;
  members: number;
  isMember: boolean;
  /** Their request waiting for review, if any. */
  requestId: string | null;
}

export interface JoinSettings {
  joinCode: string | null;
  listed: boolean;
  description: string;
}

/** A request to join, as the family's admins see it. */
export interface JoinRequest {
  id: string;
  userId: string;
  name: string;
  email: string;
  message: string;
  via: 'code' | 'search';
  createdAt: string;
}

/** A request to join, as the person who sent it sees it. */
export interface MyJoinRequest {
  id: string;
  familyId: string;
  familyName: string;
  message: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt: string | null;
}

export interface ShareLink {
  id: string;
  label: string;
  url: string;
  createdAt: string;
  expiresAt: string | null;
  createdBy: string;
}

export type ProposalStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';

export interface Proposal {
  id: string;
  status: ProposalStatus;
  summary: string;
  message: string | null;
  note: string | null;
  createdAt: string;
  reviewedAt: string | null;
  baseVersion: number;
  author: { id: string; name: string };
  reviewer: string | null;
  changes: TreeChanges;
  /** What the proposal would replace in the tree as it is now. */
  current: TreeChanges;
  /** People and places someone changed after the proposal was written. */
  conflicts: string[];
  canReview: boolean;
}

export type ChangeKind = 'create' | 'edit' | 'proposal' | 'import' | 'revert';

export interface HistoryItem {
  version: number;
  kind: ChangeKind;
  summary: string;
  at: string;
  proposalId: string | null;
  user: { id: string; name: string } | null;
  approvedBy: string | null;
}

export interface HistoryEntry extends HistoryItem {
  changes: TreeChanges;
  previous: TreeChanges;
}

export interface SyncResult {
  version: number;
  name: string;
  membership: Membership;
  pendingProposals: number;
  changes?: { version: number; changes: TreeChanges }[];
  reload?: true;
}

export interface CommitResult {
  version: number;
  changes: TreeChanges;
}

const family = (id: string, rest = '') => `/families/${encodeURIComponent(id)}${rest}`;

export const api = {
  config: () => request<ServerInfo>('GET', '/config'),

  me: () => request<{ user: User | null }>('GET', '/auth/me'),
  rename: (name: string) => request<{ user: User }>('PATCH', '/auth/me', { name }),
  startEmail: (email: string) => request<{ ok: true }>('POST', '/auth/email/start', { email }),
  verifyEmail: (body: { email: string; code: string; name?: string } | { token: string }) => request<{ user: User }>('POST', '/auth/email/verify', body),
  register: (email: string, password: string, name: string) => request<{ ok: true }>('POST', '/auth/register', { email, password, name }),
  login: (email: string, password: string) => request<{ user: User }>('POST', '/auth/login', { email, password }),
  forgotPassword: (email: string) => request<{ ok: true }>('POST', '/auth/password/forgot', { email }),
  resetPassword: (body: ({ email: string; code: string } | { token: string }) & { password: string }) => request<{ user: User }>('POST', '/auth/password/reset', body),
  setPassword: (password: string, currentPassword?: string) => request<{ user: User }>('POST', '/auth/password', { password, currentPassword }),
  google: (credential: string) => request<{ user: User }>('POST', '/auth/google', { credential }),
  logout: () => request<{ ok: true }>('POST', '/auth/logout'),
  devOutbox: () => request<{ emails: { to: string; subject: string; text: string; sentAt: string }[] }>('GET', '/dev/outbox'),

  families: () => request<{ families: FamilySummary[] }>('GET', '/families'),
  createFamily: (name: string, data: FamilyTreeData) => request<{ family: FamilyInfo; data: FamilyTreeData }>('POST', '/families', { name, data }),
  family: (id: string) => request<{ family: FamilyInfo; data: FamilyTreeData }>('GET', family(id)),
  renameFamily: (id: string, name: string) => request<{ ok: true }>('PATCH', family(id), { name }),
  deleteFamily: (id: string) => request<{ ok: true }>('DELETE', family(id)),
  changesSince: (id: string, since: number) => request<SyncResult>('GET', family(id, `/changes?since=${since}`)),
  postChanges: (id: string, baseVersion: number, changes: TreeChanges) => request<CommitResult>('POST', family(id, '/changes'), { baseVersion, changes }),
  replaceData: (id: string, data: FamilyTreeData) => request<CommitResult>('PUT', family(id, '/data'), { data }),
  history: (id: string, before?: number) => request<{ history: HistoryItem[] }>('GET', family(id, `/history${before ? `?before=${before}` : ''}`)),
  historyEntry: (id: string, version: number) => request<{ entry: HistoryEntry }>('GET', family(id, `/history/${version}`)),
  revert: (id: string, version: number) => request<CommitResult>('POST', family(id, `/history/${version}/revert`)),

  members: (id: string) => request<{ members: Member[] }>('GET', family(id, '/members')),
  setMember: (id: string, userId: string, role: Role, branches: string[] | null) =>
    request<{ members: Member[] }>('PATCH', family(id, `/members/${encodeURIComponent(userId)}`), { role, branches }),
  removeMember: (id: string, userId: string) => request<{ members: Member[] }>('DELETE', family(id, `/members/${encodeURIComponent(userId)}`)),
  invites: (id: string) => request<{ invites: Invite[] }>('GET', family(id, '/invites')),
  createInvite: (id: string, body: { email: string | null; role: Role; branches: string[] | null }) =>
    request<{ invite: { id: string; url: string; expiresAt: string }; invites: Invite[] }>('POST', family(id, '/invites'), body),
  revokeInvite: (id: string, inviteId: string) => request<{ invites: Invite[] }>('DELETE', family(id, `/invites/${encodeURIComponent(inviteId)}`)),
  invite: (token: string) => request<{ invite: InviteOffer }>('GET', `/invites/${encodeURIComponent(token)}`),
  acceptInvite: (token: string) => request<{ familyId: string }>('POST', `/invites/${encodeURIComponent(token)}/accept`),
  shares: (id: string) => request<{ shares: ShareLink[] }>('GET', family(id, '/shares')),
  createShare: (id: string, label: string, expiresInDays: number | null) => request<{ shares: ShareLink[] }>('POST', family(id, '/shares'), { label, expiresInDays }),
  revokeShare: (id: string, shareId: string) => request<{ shares: ShareLink[] }>('DELETE', family(id, `/shares/${encodeURIComponent(shareId)}`)),
  shared: (token: string) => request<{ family: { name: string; version: number; updatedAt: string }; data: FamilyTreeData }>('GET', `/share/${encodeURIComponent(token)}`),

  joining: (id: string) => request<{ settings: JoinSettings; requests: JoinRequest[] }>('GET', family(id, '/joining')),
  updateJoining: (id: string, body: { code?: 'new' | 'off'; listed?: boolean; description?: string }) =>
    request<{ settings: JoinSettings }>('PATCH', family(id, '/joining'), body),
  approveJoin: (id: string, requestId: string, role: Role, branches: string[] | null) =>
    request<{ requests: JoinRequest[]; members: Member[] }>('POST', family(id, `/join-requests/${encodeURIComponent(requestId)}/approve`), { role, branches }),
  rejectJoin: (id: string, requestId: string) => request<{ requests: JoinRequest[] }>('POST', family(id, `/join-requests/${encodeURIComponent(requestId)}/reject`)),
  familyByCode: (code: string) => request<{ family: PublicFamily }>('GET', `/join/${encodeURIComponent(code)}`),
  searchFamilies: (query: string) => request<{ families: PublicFamily[] }>('GET', `/directory?q=${encodeURIComponent(query)}`),
  myJoinRequests: () => request<{ requests: MyJoinRequest[] }>('GET', '/join-requests'),
  requestJoin: (body: { code?: string; familyId?: string; message: string }) => request<{ requestId: string; requests: MyJoinRequest[] }>('POST', '/join-requests', body),
  withdrawJoin: (requestId: string) => request<{ requests: MyJoinRequest[] }>('DELETE', `/join-requests/${encodeURIComponent(requestId)}`),

  proposals: (id: string, status?: ProposalStatus) => request<{ proposals: Proposal[] }>('GET', family(id, `/proposals${status ? `?status=${status}` : ''}`)),
  propose: (id: string, baseVersion: number, changes: TreeChanges, message?: string) =>
    request<{ proposal: { id: string; summary: string } }>('POST', family(id, '/proposals'), { baseVersion, changes, message }),
  approve: (id: string, proposalId: string, force = false) => request<CommitResult>('POST', family(id, `/proposals/${encodeURIComponent(proposalId)}/approve`), { force }),
  reject: (id: string, proposalId: string, note?: string) => request<{ ok: true }>('POST', family(id, `/proposals/${encodeURIComponent(proposalId)}/reject`), { note }),
  withdraw: (id: string, proposalId: string) => request<{ ok: true }>('DELETE', family(id, `/proposals/${encodeURIComponent(proposalId)}`)),
};

/** Names of the people and places a conflict answer mentions, for the message shown. */
export const conflictNames = (error: ApiRequestError): string[] => {
  const current = error.body.current as { people?: Record<string, Person | null>; places?: Record<string, Place | null> } | undefined;
  return [
    ...Object.values(current?.people ?? {}).map((p) => p?.name).filter((n): n is string => !!n),
    ...Object.values(current?.places ?? {}).map((p) => p?.name).filter((n): n is string => !!n),
  ];
};
