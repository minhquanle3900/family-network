import { FamilyTreeData, Person, Place } from '../types';
import { validatePeople, validatePlaces } from '../utils/backup';
import { applyChanges, diffTrees, isEmptyChanges, summarizeChanges, touchedKeys, TreeChanges, valuesBefore } from '../utils/changes';
import { checkChanges, Membership, Role } from '../utils/permissions';
import { pickRootId } from '../utils/relationshipPath';
import { migrateData, withSchemaVersion } from '../utils/schema';
import { newId, randomToken, sha256 } from './crypto';
import { all, Db, dropText, getText, one, putText, run } from './db';
import { ApiError, notFound } from './errors';
import { iso } from './users';

/**
 * Shared family trees: the data with its version, members and their roles, invitations, read-only
 * share links, proposals waiting for review and the history of accepted changes.
 */

// --- Data ---

export interface FamilyRow {
  id: string;
  name: string;
  data: string;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
}

export interface Family {
  row: FamilyRow;
  data: FamilyTreeData;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const readData = (json: string): FamilyTreeData => {
  const data = migrateData(JSON.parse(json));
  return { people: data.people, places: data.places, rootId: data.rootId };
};
const writeData = (data: FamilyTreeData) =>
  JSON.stringify(withSchemaVersion({ people: data.people, places: data.places, rootId: data.rootId }));

/** Parsed trees by family and version: parsing a large tree with photos on every request is wasteful. */
const cache = new WeakMap<Db, Map<string, { version: number; data: FamilyTreeData }>>();
const cacheOf = (db: Db) => {
  let map = cache.get(db);
  if (!map) cache.set(db, (map = new Map()));
  return map;
};

export const getFamily = (db: Db, id: string): Family | null => {
  const row = one<FamilyRow>(db, 'SELECT * FROM families WHERE id = ?', id);
  if (!row) return null;
  const cached = cacheOf(db).get(id);
  if (cached?.version === row.version) return { row, data: cached.data };
  const data = readData(getText(db, row.data));
  cacheOf(db).set(id, { version: row.version, data });
  return { row, data };
};

const problemsError = (problems: string[]) =>
  new ApiError(400, 'invalid_data', `Dữ liệu gia phả không hợp lệ: ${problems.slice(0, 3).join(' ')}`, { problems: problems.slice(0, 20) });

/** A whole tree sent by the app (a new family, or a backup restored over one). */
export const parseTree = (raw: unknown): FamilyTreeData => {
  if (!isRecord(raw)) throw new ApiError(400, 'invalid_data', 'Thiếu dữ liệu gia phả.');
  const problems = [...validatePeople(raw.people), ...validatePlaces(raw.places)];
  if (problems.length > 0) throw problemsError(problems);
  try {
    const data = migrateData(raw);
    return { people: data.people, places: data.places, rootId: data.rootId };
  } catch (error) {
    throw new ApiError(400, 'invalid_data', error instanceof Error ? error.message : String(error));
  }
};

/** A change sent by the app: each person and place in full, or null when removed. */
export const parseChanges = (raw: unknown): TreeChanges => {
  if (!isRecord(raw) || !isRecord(raw.people) || (raw.places !== undefined && !isRecord(raw.places))) {
    throw new ApiError(400, 'invalid_data', 'Thay đổi không hợp lệ.');
  }
  const split = <T>(record: Record<string, unknown>) => {
    const kept: Record<string, T | null> = {};
    const present: Record<string, unknown> = {};
    Object.entries(record).forEach(([id, value]) => {
      if (value === null) kept[id] = null;
      else { kept[id] = value as T; present[id] = value; }
    });
    return { kept, present };
  };
  const people = split<Person>(raw.people);
  const places = split<Place>(raw.places ?? {});
  const problems = [...validatePeople(people.present), ...validatePlaces(places.present)];
  if (problems.length > 0) throw problemsError(problems);
  const changes: TreeChanges = { people: people.kept, places: places.kept };
  if ('rootId' in raw) {
    if (raw.rootId !== null && typeof raw.rootId !== 'string') throw new ApiError(400, 'invalid_data', 'Thủy tổ không hợp lệ.');
    changes.rootId = raw.rootId;
  }
  return changes;
};

// --- Members ---

interface MemberRow {
  user_id: string;
  role: Role;
  branches: string | null;
  created_at: string;
}

const toMembership = (row: { role: Role; branches: string | null }): Membership =>
  ({ role: row.role, branches: row.role === 'editor' && row.branches ? JSON.parse(row.branches) : null });

/** Stored form: branches only for editors, and none at all meaning the whole tree. */
export const normalizeMembership = (role: Role, branches?: string[] | null): Membership => {
  const list = [...new Set((branches ?? []).map((b) => b.trim()).filter(Boolean))];
  return { role, branches: role === 'editor' && list.length > 0 ? list : null };
};

export const membershipOf = (db: Db, familyId: string, userId: string): Membership | null => {
  const row = one<MemberRow>(db, 'SELECT * FROM memberships WHERE family_id = ? AND user_id = ?', familyId, userId);
  return row ? toMembership(row) : null;
};

export const listFamilies = (db: Db, userId: string) =>
  all<FamilyRow & { role: Role; branches: string | null; members: number; people: number; pending: number; joins: number }>(db, `
    SELECT f.id, f.name, f.version, f.updated_at, m.role, m.branches,
      (SELECT COUNT(*) FROM memberships WHERE family_id = f.id) AS members,
      f.people,
      (SELECT COUNT(*) FROM proposals WHERE family_id = f.id AND status = 'pending') AS pending,
      CASE WHEN m.role = 'admin' THEN (SELECT COUNT(*) FROM join_requests WHERE family_id = f.id AND status = 'pending') ELSE 0 END AS joins
    FROM memberships m JOIN families f ON f.id = m.family_id
    WHERE m.user_id = ? ORDER BY f.updated_at DESC`, userId)
    .map((r) => ({
      id: r.id, name: r.name, version: r.version, updatedAt: r.updated_at,
      membership: toMembership(r), members: r.members, people: r.people, pendingProposals: r.pending, pendingJoinRequests: r.joins,
    }));

export const listMembers = (db: Db, familyId: string) =>
  all<MemberRow & { name: string; email: string }>(db, `
    SELECT m.user_id, m.role, m.branches, m.created_at, u.name, u.email
    FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.family_id = ? ORDER BY m.created_at, m.rowid`, familyId)
    .map((r) => ({ userId: r.user_id, name: r.name, email: r.email, joinedAt: r.created_at, ...toMembership(r) }));

const adminCount = (db: Db, familyId: string) =>
  one<{ n: number }>(db, "SELECT COUNT(*) AS n FROM memberships WHERE family_id = ? AND role = 'admin'", familyId)!.n;

const keepAnAdmin = (db: Db, familyId: string, userId: string) => {
  const current = membershipOf(db, familyId, userId);
  if (current?.role === 'admin' && adminCount(db, familyId) <= 1) {
    throw new ApiError(400, 'last_admin', 'Gia phả cần ít nhất một quản trị viên. Hãy giao quyền quản trị cho người khác trước.');
  }
};

export const setMembership = (db: Db, familyId: string, userId: string, membership: Membership) => {
  if (!membershipOf(db, familyId, userId)) throw notFound('thành viên');
  if (membership.role !== 'admin') keepAnAdmin(db, familyId, userId);
  run(db, 'UPDATE memberships SET role = ?, branches = ? WHERE family_id = ? AND user_id = ?',
    membership.role, membership.branches ? JSON.stringify(membership.branches) : null, familyId, userId);
};

export const removeMember = (db: Db, familyId: string, userId: string) => {
  if (!membershipOf(db, familyId, userId)) throw notFound('thành viên');
  keepAnAdmin(db, familyId, userId);
  run(db, 'DELETE FROM memberships WHERE family_id = ? AND user_id = ?', familyId, userId);
};

const strength = (m: Membership) => (m.role === 'admin' ? 3 : m.role === 'viewer' ? 0 : m.branches ? 1 : 2);

/** Joining twice keeps the stronger role; two branch-editor invitations add up. */
const mergeMembership = (a: Membership, b: Membership): Membership => {
  if (a.role === 'editor' && b.role === 'editor' && a.branches && b.branches) return normalizeMembership('editor', [...a.branches, ...b.branches]);
  return strength(b) > strength(a) ? b : a;
};

export const addMember = (db: Db, familyId: string, userId: string, membership: Membership, now: Date) => {
  const existing = membershipOf(db, familyId, userId);
  const next = existing ? mergeMembership(existing, membership) : membership;
  const branches = next.branches ? JSON.stringify(next.branches) : null;
  if (existing) run(db, 'UPDATE memberships SET role = ?, branches = ? WHERE family_id = ? AND user_id = ?', next.role, branches, familyId, userId);
  else run(db, 'INSERT INTO memberships (family_id, user_id, role, branches, created_at) VALUES (?, ?, ?, ?, ?)', familyId, userId, next.role, branches, iso(now));
};

// --- Families and their changes ---

export type ChangeKind = 'create' | 'edit' | 'proposal' | 'import' | 'revert';

export const createFamily = (db: Db, input: { name: string; data: FamilyTreeData; userId: string; now: Date }): string => {
  const id = newId();
  const at = iso(input.now);
  run(db, 'INSERT INTO families (id, name, data, people, version, created_by, created_at, updated_at, updated_by) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)',
    id, input.name, putText(db, writeData(input.data), id, newId), Object.keys(input.data.people).length, input.userId, at, at, input.userId);
  addMember(db, id, input.userId, { role: 'admin', branches: null }, input.now);
  // Version 1 is the starting tree; nobody syncs from before it, so its diff stays empty.
  run(db, 'INSERT INTO changes (family_id, version, user_id, kind, summary, keys, diff, created_at) VALUES (?, 1, ?, ?, ?, ?, ?, ?)',
    id, input.userId, 'create', `Tạo gia phả với ${Object.keys(input.data.people).length} người`, '[]',
    JSON.stringify({ changes: { people: {}, places: {} }, previous: { people: {}, places: {} } }), at);
  return id;
};

export const renameFamily = (db: Db, familyId: string, name: string) => run(db, 'UPDATE families SET name = ? WHERE id = ?', name, familyId);

export const deleteFamily = (db: Db, familyId: string) => {
  run(db, 'DELETE FROM families WHERE id = ?', familyId);
  run(db, 'DELETE FROM blobs WHERE family_id = ?', familyId);
  cacheOf(db).delete(familyId);
};

/** People and places that changes since `version` touched. */
const touchedSince = (db: Db, familyId: string, version: number): Set<string> =>
  new Set(all<{ keys: string }>(db, 'SELECT keys FROM changes WHERE family_id = ? AND version > ?', familyId, version)
    .flatMap((r) => JSON.parse(r.keys) as string[]));

/** References from people and places to people and places that are not in the tree. */
const brokenRefs = (data: FamilyTreeData): Set<string> => {
  const out = new Set<string>();
  const person = (from: string, id: string | undefined) => { if (id && !data.people[id]) out.add(`${from}>${id}`); };
  const place = (from: string, id: string | undefined) => { if (id && !data.places[id]) out.add(`${from}>place:${id}`); };
  Object.values(data.people).forEach((p) => {
    [p.fatherId, p.motherId, p.adoptiveFatherId, p.adoptiveMotherId, p.worship?.caretakerId, ...(p.spouseIds ?? [])].forEach((id) => person(p.id, id));
    place(p.id, p.burial?.placeId);
    place(p.id, p.worship?.placeId);
  });
  Object.values(data.places).forEach((pl) => person(`place:${pl.id}`, pl.caretakerId));
  return out;
};

const conflictError = (data: FamilyTreeData, keys: string[], version: number) => new ApiError(409, 'conflict',
  'Người khác vừa sửa cùng người hoặc địa điểm này. Hãy tải bản mới nhất rồi sửa lại.', {
    version,
    keys,
    current: {
      people: Object.fromEntries(keys.filter((k) => k.startsWith('person:')).map((k) => [k.slice(7), data.people[k.slice(7)] ?? null])),
      places: Object.fromEntries(keys.filter((k) => k.startsWith('place:')).map((k) => [k.slice(6), data.places[k.slice(6)] ?? null])),
    },
  });

export interface CommitInput {
  familyId: string;
  /** Who made the change (the author, for an approved proposal). */
  userId: string | null;
  /** The change, or a function building it from the latest tree. */
  changes: TreeChanges | ((current: FamilyTreeData) => TreeChanges);
  /**
   * Version the change was made on. Refused when a later change touched the same people or
   * places; null to apply on top of whatever is there.
   */
  baseVersion: number | null;
  /** Checked against the latest tree; omitted for changes already authorised. */
  membership?: Membership;
  kind: ChangeKind;
  summary?: string;
  proposalId?: string;
  approvedBy?: string;
  now: Date;
}

/**
 * Applies a change to the latest version of the tree and records it. Only what really changes
 * is kept, and the version stays the same when nothing does. Call inside a transaction.
 */
export const commitChanges = (db: Db, input: CommitInput): { version: number; changes: TreeChanges } => {
  const family = getFamily(db, input.familyId);
  if (!family) throw notFound();
  const { row, data: before } = family;
  if (input.baseVersion !== null && (input.baseVersion < 1 || input.baseVersion > row.version)) {
    throw new ApiError(409, 'conflict', 'Phiên bản gia phả không khớp. Hãy tải lại.', { version: row.version, keys: [] });
  }
  const requested = typeof input.changes === 'function' ? input.changes(before) : input.changes;
  const applied = applyChanges(before, requested);
  // Removing the founder without naming a new one: pick the most likely one, as the app does.
  const after = applied.rootId && applied.people[applied.rootId] ? applied : { ...applied, rootId: pickRootId(applied.people) };
  const changes = diffTrees(before, after);
  if (isEmptyChanges(changes)) return { version: row.version, changes };

  const keys = touchedKeys(changes);
  if (input.baseVersion !== null && input.baseVersion < row.version) {
    const since = touchedSince(db, row.id, input.baseVersion);
    const conflicts = keys.filter((k) => since.has(k));
    if (conflicts.length > 0) throw conflictError(before, conflicts, row.version);
  }
  if (input.membership) {
    const decision = checkChanges(input.membership, before, changes);
    if (!decision.allowed) throw new ApiError(403, 'forbidden', decision.reason, { ids: decision.ids, canPropose: true });
  }
  const brokenBefore = brokenRefs(before);
  const broken = [...brokenRefs(after)].filter((r) => !brokenBefore.has(r));
  if (broken.length > 0) {
    throw new ApiError(409, 'integrity', 'Thay đổi nhắc tới người hoặc địa điểm không còn trong gia phả (có thể vừa bị người khác xoá). Hãy tải bản mới nhất.',
      { version: row.version, keys: [], refs: broken.slice(0, 10) });
  }

  const version = row.version + 1;
  const at = iso(input.now);
  dropText(db, row.data);
  run(db, 'UPDATE families SET data = ?, people = ?, version = ?, updated_at = ?, updated_by = ? WHERE id = ?',
    putText(db, writeData(after), row.id, newId), Object.keys(after.people).length, version, at, input.userId, row.id);
  cacheOf(db).set(row.id, { version, data: after });
  run(db, 'INSERT INTO changes (family_id, version, user_id, kind, summary, keys, diff, proposal_id, approved_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    row.id, version, input.userId, input.kind, input.summary ?? summarizeChanges(before, changes), JSON.stringify(keys),
    putText(db, JSON.stringify({ changes, previous: valuesBefore(before, changes) }), row.id, newId), input.proposalId ?? null, input.approvedBy ?? null, at);
  return { version, changes };
};

const SYNC_LIMIT = 200;

/** What changed after `since`, for apps that already hold that version; `reload` when it is too much. */
export const changesSince = (db: Db, familyId: string, since: number) => {
  const rows = all<{ version: number; diff: string }>(db,
    'SELECT version, diff FROM changes WHERE family_id = ? AND version > ? ORDER BY version LIMIT ?', familyId, since, SYNC_LIMIT + 1);
  if (since < 1 || rows.length > SYNC_LIMIT) return { reload: true as const };
  return { changes: rows.map((r) => ({ version: r.version, changes: (JSON.parse(getText(db, r.diff)) as { changes: TreeChanges }).changes })) };
};

interface HistoryRow {
  version: number;
  kind: ChangeKind;
  summary: string;
  created_at: string;
  proposal_id: string | null;
  user_id: string | null;
  user_name: string | null;
  approved_name: string | null;
}

const historyItem = (r: HistoryRow) => ({
  version: r.version, kind: r.kind, summary: r.summary, at: r.created_at, proposalId: r.proposal_id,
  user: r.user_id ? { id: r.user_id, name: r.user_name ?? '' } : null, approvedBy: r.approved_name,
});

const HISTORY_SELECT = `SELECT c.version, c.kind, c.summary, c.created_at, c.proposal_id, c.user_id, u.name AS user_name, a.name AS approved_name
  FROM changes c LEFT JOIN users u ON u.id = c.user_id LEFT JOIN users a ON a.id = c.approved_by`;

export const listHistory = (db: Db, familyId: string, before: number, limit: number) =>
  all<HistoryRow>(db, `${HISTORY_SELECT} WHERE c.family_id = ? AND c.version < ? ORDER BY c.version DESC LIMIT ?`, familyId, before, limit).map(historyItem);

export const historyEntry = (db: Db, familyId: string, version: number) => {
  const row = one<HistoryRow & { diff: string }>(db, `${HISTORY_SELECT.replace('SELECT', 'SELECT c.diff,')} WHERE c.family_id = ? AND c.version = ?`, familyId, version);
  if (!row) return null;
  const { changes, previous } = JSON.parse(getText(db, row.diff)) as { changes: TreeChanges; previous: TreeChanges };
  return { ...historyItem(row), changes, previous };
};

// --- Proposals ---

interface ProposalRow {
  id: string;
  family_id: string;
  author_id: string;
  base_version: number;
  changes: string;
  summary: string;
  message: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  reviewer_id: string | null;
  reviewed_at: string | null;
  note: string | null;
  created_at: string;
}

export const createProposal = (db: Db, input: { familyId: string; authorId: string; baseVersion: number; changes: TreeChanges; message?: string; now: Date }) => {
  const family = getFamily(db, input.familyId);
  if (!family) throw notFound();
  const changes = diffTrees(family.data, applyChanges(family.data, input.changes));
  if (isEmptyChanges(changes)) throw new ApiError(400, 'no_changes', 'Đề xuất không có thay đổi nào so với gia phả hiện tại.');
  const id = newId();
  const summary = summarizeChanges(family.data, changes);
  run(db, 'INSERT INTO proposals (id, family_id, author_id, base_version, changes, summary, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    id, input.familyId, input.authorId, Math.min(input.baseVersion, family.row.version), putText(db, JSON.stringify(changes), input.familyId, newId), summary,
    input.message?.trim() || null, iso(input.now));
  return { id, summary };
};

const proposalRow = (db: Db, familyId: string, id: string) => {
  const row = one<ProposalRow>(db, 'SELECT * FROM proposals WHERE id = ? AND family_id = ?', id, familyId);
  if (!row) throw notFound('đề xuất');
  return row;
};

/** Who may decide on a proposal: an admin, or an editor allowed to make that change directly. */
const canReview = (membership: Membership, data: FamilyTreeData, changes: TreeChanges) =>
  membership.role === 'admin' || (membership.role === 'editor' && checkChanges(membership, data, changes).allowed);

/**
 * Proposals for a member: everything for admins and editors, their own for viewers. Each comes
 * with the current values of what it changes, and the keys someone changed since it was made.
 */
export const listProposals = (db: Db, familyId: string, viewer: { userId: string; membership: Membership }, status: string | null) => {
  const family = getFamily(db, familyId);
  if (!family) throw notFound();
  const own = viewer.membership.role === 'viewer' ? viewer.userId : null;
  const rows = all<ProposalRow & { author_name: string; reviewer_name: string | null }>(db, `
    SELECT p.*, u.name AS author_name, r.name AS reviewer_name
    FROM proposals p JOIN users u ON u.id = p.author_id LEFT JOIN users r ON r.id = p.reviewer_id
    WHERE p.family_id = ? AND (? IS NULL OR p.status = ?) AND (? IS NULL OR p.author_id = ?)
    ORDER BY p.created_at DESC, p.rowid DESC LIMIT 100`, familyId, status, status, own, own);
  return rows.map((r) => {
    const changes = JSON.parse(getText(db, r.changes)) as TreeChanges;
    const since = r.status === 'pending' ? touchedSince(db, familyId, r.base_version) : new Set<string>();
    return {
      id: r.id, status: r.status, summary: r.summary, message: r.message, note: r.note,
      createdAt: r.created_at, reviewedAt: r.reviewed_at, baseVersion: r.base_version,
      author: { id: r.author_id, name: r.author_name }, reviewer: r.reviewer_name,
      changes, current: valuesBefore(family.data, changes),
      conflicts: touchedKeys(changes).filter((k) => since.has(k)),
      canReview: r.status === 'pending' && canReview(viewer.membership, family.data, changes),
    };
  });
};

export const pendingProposals = (db: Db, familyId: string) =>
  one<{ n: number }>(db, "SELECT COUNT(*) AS n FROM proposals WHERE family_id = ? AND status = 'pending'", familyId)!.n;

/**
 * Applies a proposal. Refused when someone changed the same people since it was made, unless
 * `force` (the reviewer has looked at both and keeps the proposal). Call inside a transaction.
 */
export const approveProposal = (db: Db, input: { familyId: string; proposalId: string; reviewerId: string; membership: Membership; force: boolean; now: Date }) => {
  const row = proposalRow(db, input.familyId, input.proposalId);
  if (row.status !== 'pending') throw new ApiError(400, 'not_pending', 'Đề xuất này đã được xử lý.');
  const family = getFamily(db, input.familyId)!;
  const proposed = JSON.parse(getText(db, row.changes)) as TreeChanges;
  if (!canReview(input.membership, family.data, proposed)) throw new ApiError(403, 'forbidden', 'Bạn không có quyền duyệt đề xuất này.');
  const result = commitChanges(db, {
    familyId: input.familyId, userId: row.author_id, changes: proposed, baseVersion: input.force ? null : row.base_version,
    kind: 'proposal', summary: row.summary, proposalId: row.id, approvedBy: input.reviewerId, now: input.now,
  });
  run(db, "UPDATE proposals SET status = 'approved', reviewer_id = ?, reviewed_at = ? WHERE id = ?", input.reviewerId, iso(input.now), row.id);
  return result;
};

export const rejectProposal = (db: Db, input: { familyId: string; proposalId: string; reviewerId: string; membership: Membership; note?: string; now: Date }) => {
  const row = proposalRow(db, input.familyId, input.proposalId);
  if (row.status !== 'pending') throw new ApiError(400, 'not_pending', 'Đề xuất này đã được xử lý.');
  const family = getFamily(db, input.familyId)!;
  if (!canReview(input.membership, family.data, JSON.parse(getText(db, row.changes)))) throw new ApiError(403, 'forbidden', 'Bạn không có quyền duyệt đề xuất này.');
  run(db, "UPDATE proposals SET status = 'rejected', reviewer_id = ?, reviewed_at = ?, note = ? WHERE id = ?",
    input.reviewerId, iso(input.now), input.note?.trim() || null, row.id);
};

export const withdrawProposal = (db: Db, familyId: string, proposalId: string, userId: string, now: Date) => {
  const row = proposalRow(db, familyId, proposalId);
  if (row.author_id !== userId) throw new ApiError(403, 'forbidden', 'Chỉ người gửi mới rút được đề xuất.');
  if (row.status !== 'pending') throw new ApiError(400, 'not_pending', 'Đề xuất này đã được xử lý.');
  run(db, "UPDATE proposals SET status = 'withdrawn', reviewed_at = ? WHERE id = ?", iso(now), row.id);
};

// --- Invitations (join as a member) and share links (read-only, private details hidden) ---

const INVITE_DAYS = 14;

export const createInvite = (db: Db, input: { familyId: string; email: string | null; membership: Membership; createdBy: string; now: Date }) => {
  const id = newId();
  const token = randomToken();
  const expiresAt = iso(new Date(input.now.getTime() + INVITE_DAYS * 86_400_000));
  run(db, 'INSERT INTO invites (id, family_id, email, role, branches, token_hash, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id, input.familyId, input.email, input.membership.role, input.membership.branches ? JSON.stringify(input.membership.branches) : null,
    sha256(token), input.createdBy, iso(input.now), expiresAt);
  return { id, token, expiresAt };
};

interface InviteRow {
  id: string;
  family_id: string;
  email: string | null;
  role: Role;
  branches: string | null;
  created_by: string;
  created_at: string;
  expires_at: string;
}

export const listInvites = (db: Db, familyId: string, now: Date) =>
  all<InviteRow & { creator: string }>(db, `
    SELECT i.*, u.name AS creator FROM invites i JOIN users u ON u.id = i.created_by
    WHERE i.family_id = ? AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > ? ORDER BY i.created_at DESC, i.rowid DESC`, familyId, iso(now))
    .map((r) => ({ id: r.id, email: r.email, ...toMembership(r), createdBy: r.creator, createdAt: r.created_at, expiresAt: r.expires_at }));

export const revokeInvite = (db: Db, familyId: string, inviteId: string, now: Date) => {
  const changed = run(db, 'UPDATE invites SET revoked_at = ? WHERE id = ? AND family_id = ? AND revoked_at IS NULL', iso(now), inviteId, familyId);
  if (changed.changes === 0) throw notFound('lời mời');
};

const validInvite = (db: Db, token: string, now: Date) =>
  one<InviteRow & { family_name: string; creator: string }>(db, `
    SELECT i.*, f.name AS family_name, u.name AS creator FROM invites i
    JOIN families f ON f.id = i.family_id JOIN users u ON u.id = i.created_by
    WHERE i.token_hash = ? AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > ?`, sha256(token), iso(now));

/** What an invitation offers, shown before accepting. */
export const describeInvite = (db: Db, token: string, now: Date) => {
  const row = validInvite(db, token, now);
  return row ? { familyId: row.family_id, familyName: row.family_name, invitedBy: row.creator, email: row.email, ...toMembership(row), expiresAt: row.expires_at } : null;
};

/** Joins the family (once per invitation). Call inside a transaction. */
export const acceptInvite = (db: Db, token: string, userId: string, now: Date): string => {
  const row = validInvite(db, token, now);
  if (!row) throw new ApiError(404, 'not_found', 'Lời mời đã hết hạn, đã được dùng hoặc đã bị huỷ.');
  addMember(db, row.family_id, userId, toMembership(row), now);
  run(db, 'UPDATE invites SET accepted_by = ?, accepted_at = ? WHERE id = ?', userId, iso(now), row.id);
  return row.family_id;
};

export const createShare = (db: Db, input: { familyId: string; label: string; expiresAt: string | null; createdBy: string; now: Date }) => {
  const id = newId();
  const token = randomToken(24);
  run(db, 'INSERT INTO share_links (id, family_id, label, token, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, input.familyId, input.label, token, input.createdBy, iso(input.now), input.expiresAt);
  return { id, token };
};

export const listShares = (db: Db, familyId: string, now: Date) =>
  all<{ id: string; label: string; token: string; created_at: string; expires_at: string | null; creator: string }>(db, `
    SELECT s.id, s.label, s.token, s.created_at, s.expires_at, u.name AS creator FROM share_links s JOIN users u ON u.id = s.created_by
    WHERE s.family_id = ? AND s.revoked_at IS NULL AND (s.expires_at IS NULL OR s.expires_at > ?) ORDER BY s.created_at DESC, s.rowid DESC`, familyId, iso(now))
    .map((r) => ({ id: r.id, label: r.label, token: r.token, createdAt: r.created_at, expiresAt: r.expires_at, createdBy: r.creator }));

export const revokeShare = (db: Db, familyId: string, shareId: string, now: Date) => {
  const changed = run(db, 'UPDATE share_links SET revoked_at = ? WHERE id = ? AND family_id = ? AND revoked_at IS NULL', iso(now), shareId, familyId);
  if (changed.changes === 0) throw notFound('link chia sẻ');
};

export const familyByShare = (db: Db, token: string, now: Date): Family | null => {
  const row = one<{ family_id: string }>(db,
    'SELECT family_id FROM share_links WHERE token = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?)', token, iso(now));
  return row ? getFamily(db, row.family_id) : null;
};

/** Admins to tell about a new proposal. */
export const adminEmails = (db: Db, familyId: string, exceptUserId: string) =>
  all<{ email: string }>(db, "SELECT u.email FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.family_id = ? AND m.role = 'admin' AND u.id != ?",
    familyId, exceptUserId).map((r) => r.email);
