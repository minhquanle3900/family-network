import { Membership } from '../utils/permissions';
import { newId, normalizeJoinCode, randomJoinCode } from './crypto';
import { all, Db, one, run } from './db';
import { ApiError, notFound } from './errors';
import { addMember, membershipOf } from './families';
import { iso } from './users';

/**
 * Joining a family without an invitation. Admins either hand out a join code (or its link), or list
 * the family in the search. Either way the person only sends a request: an admin approves it and
 * picks the role, so nobody gets into a tree on their own.
 */

// --- Settings (admins) ---

interface SettingsRow {
  join_code: string | null;
  listed: number;
  description: string;
}

export const joinSettings = (db: Db, familyId: string) => {
  const row = one<SettingsRow>(db, 'SELECT join_code, listed, description FROM families WHERE id = ?', familyId);
  if (!row) throw notFound();
  return { joinCode: row.join_code, listed: row.listed === 1, description: row.description };
};

/** `code`: 'new' makes a fresh code (the old one stops working), 'off' turns joining by code off. */
export const updateJoinSettings = (db: Db, familyId: string, input: { code?: 'new' | 'off'; listed?: boolean; description?: string }) => {
  if (input.code === 'off') run(db, 'UPDATE families SET join_code = NULL WHERE id = ?', familyId);
  if (input.code === 'new') {
    // Codes are random over 8.5e11 values: a clash is unlikely, and the unique index catches one.
    for (let attempt = 0; ; attempt += 1) {
      const code = randomJoinCode();
      if (one(db, 'SELECT 1 AS x FROM families WHERE join_code = ?', code)) {
        if (attempt > 5) throw new ApiError(500, 'internal', 'Không tạo được mã tham gia. Hãy thử lại.');
        continue;
      }
      run(db, 'UPDATE families SET join_code = ? WHERE id = ?', code, familyId);
      break;
    }
  }
  if (input.listed !== undefined) run(db, 'UPDATE families SET listed = ? WHERE id = ?', input.listed ? 1 : 0, familyId);
  if (input.description !== undefined) run(db, 'UPDATE families SET description = ? WHERE id = ?', input.description, familyId);
  return joinSettings(db, familyId);
};

// --- Finding a family (anyone signed in) ---

interface PublicRow {
  id: string;
  name: string;
  description: string;
  people: number;
  members: number;
  created_at: string;
}

const PUBLIC_COLUMNS = `f.id, f.name, f.description, f.people, f.created_at,
  (SELECT COUNT(*) FROM memberships WHERE family_id = f.id) AS members`;

/** What someone outside sees of a family: its name and size, never the tree or who is in it. */
const describe = (db: Db, row: PublicRow, userId: string) => ({
  id: row.id,
  name: row.name,
  description: row.description,
  people: row.people,
  members: row.members,
  isMember: !!membershipOf(db, row.id, userId),
  requestId: one<{ id: string }>(db, "SELECT id FROM join_requests WHERE family_id = ? AND user_id = ? AND status = 'pending'", row.id, userId)?.id ?? null,
});

export type PublicFamily = ReturnType<typeof describe>;

export const familyByJoinCode = (db: Db, code: string, userId: string): PublicFamily | null => {
  const value = normalizeJoinCode(code);
  if (value.length !== 8) return null;
  const row = one<PublicRow>(db, `SELECT ${PUBLIC_COLUMNS} FROM families f WHERE f.join_code = ?`, value);
  return row ? describe(db, row, userId) : null;
};

/** Lower case without Vietnamese marks, so "nguyen" finds "Nguyễn" and "dang" finds "Đặng". */
export const fold = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const SEARCH_MAX = 20;

/** Listed families whose name or description holds every word of the query. */
export const searchFamilies = (db: Db, query: string, userId: string): PublicFamily[] => {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return all<PublicRow>(db, `SELECT ${PUBLIC_COLUMNS} FROM families f WHERE f.listed = 1 ORDER BY f.updated_at DESC`)
    .filter((row) => {
      const text = fold(`${row.name} ${row.description}`);
      return words.every((word) => text.includes(word));
    })
    .slice(0, SEARCH_MAX)
    .map((row) => describe(db, row, userId));
};

// --- Requests ---

export type JoinVia = 'code' | 'search';

interface RequestRow {
  id: string;
  family_id: string;
  user_id: string;
  message: string;
  via: JoinVia;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  created_at: string;
  reviewed_at: string | null;
}

/**
 * Asks to join. `familyId` must come with the join code, or be a listed family. A second request
 * while one is pending only updates its message.
 */
export const requestToJoin = (db: Db, input: { familyId?: string; code?: string; userId: string; message: string; now: Date }) => {
  let familyId: string | undefined;
  let via: JoinVia;
  if (input.code) {
    via = 'code';
    familyId = one<{ id: string }>(db, 'SELECT id FROM families WHERE join_code = ?', normalizeJoinCode(input.code))?.id;
    if (!familyId) throw new ApiError(404, 'not_found', 'Mã tham gia không đúng hoặc đã bị đổi.');
  } else {
    via = 'search';
    familyId = one<{ id: string }>(db, 'SELECT id FROM families WHERE id = ? AND listed = 1', input.familyId ?? '')?.id;
    if (!familyId) throw notFound('gia phả');
  }
  if (membershipOf(db, familyId, input.userId)) throw new ApiError(400, 'already_member', 'Bạn đã là thành viên của gia phả này.');
  const pending = one<{ id: string }>(db, "SELECT id FROM join_requests WHERE family_id = ? AND user_id = ? AND status = 'pending'", familyId, input.userId);
  if (pending) {
    run(db, 'UPDATE join_requests SET message = ? WHERE id = ?', input.message, pending.id);
    return { id: pending.id, familyId, created: false };
  }
  const id = newId();
  run(db, 'INSERT INTO join_requests (id, family_id, user_id, message, via, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    id, familyId, input.userId, input.message, via, iso(input.now));
  return { id, familyId, created: true };
};

/** Pending requests, for the family's admins. */
export const listJoinRequests = (db: Db, familyId: string) =>
  all<RequestRow & { name: string; email: string }>(db, `
    SELECT r.*, u.name, u.email FROM join_requests r JOIN users u ON u.id = r.user_id
    WHERE r.family_id = ? AND r.status = 'pending' ORDER BY r.created_at, r.rowid`, familyId)
    .map((r) => ({ id: r.id, userId: r.user_id, name: r.name, email: r.email, message: r.message, via: r.via, createdAt: r.created_at }));

const RECENT_DAYS = 30;

/** The person's own requests: pending ones, and those decided in the last 30 days. */
export const myJoinRequests = (db: Db, userId: string, now: Date) =>
  all<RequestRow & { family_name: string }>(db, `
    SELECT r.*, f.name AS family_name FROM join_requests r JOIN families f ON f.id = r.family_id
    WHERE r.user_id = ? AND (r.status = 'pending' OR (r.status IN ('approved', 'rejected') AND r.reviewed_at > ?))
    ORDER BY r.created_at DESC, r.rowid DESC`, userId, iso(new Date(now.getTime() - RECENT_DAYS * 86_400_000)))
    .map((r) => ({ id: r.id, familyId: r.family_id, familyName: r.family_name, message: r.message, status: r.status, createdAt: r.created_at, reviewedAt: r.reviewed_at }));

const pendingRequest = (db: Db, familyId: string, requestId: string) => {
  const row = one<RequestRow>(db, 'SELECT * FROM join_requests WHERE id = ? AND family_id = ?', requestId, familyId);
  if (!row) throw notFound('yêu cầu tham gia');
  if (row.status !== 'pending') throw new ApiError(400, 'not_pending', 'Yêu cầu này đã được xử lý.');
  return row;
};

/** Adds the person with the role the admin chose. Call inside a transaction. */
export const approveJoinRequest = (db: Db, input: { familyId: string; requestId: string; membership: Membership; reviewerId: string; now: Date }) => {
  const row = pendingRequest(db, input.familyId, input.requestId);
  addMember(db, input.familyId, row.user_id, input.membership, input.now);
  run(db, "UPDATE join_requests SET status = 'approved', reviewed_by = ?, reviewed_at = ? WHERE id = ?", input.reviewerId, iso(input.now), row.id);
  return row.user_id;
};

export const rejectJoinRequest = (db: Db, input: { familyId: string; requestId: string; reviewerId: string; now: Date }) => {
  const row = pendingRequest(db, input.familyId, input.requestId);
  run(db, "UPDATE join_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = ? WHERE id = ?", input.reviewerId, iso(input.now), row.id);
  return row.user_id;
};

export const withdrawJoinRequest = (db: Db, requestId: string, userId: string, now: Date) => {
  const changed = run(db, "UPDATE join_requests SET status = 'withdrawn', reviewed_at = ? WHERE id = ? AND user_id = ? AND status = 'pending'",
    iso(now), requestId, userId);
  if (Number(changed.changes) === 0) throw notFound('yêu cầu tham gia');
};
