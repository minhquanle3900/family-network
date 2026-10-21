import { newId, randomCode, randomToken, sameHash, sha256 } from './crypto';
import { Db, one, run } from './db';

/** Accounts, sessions and the one-time codes / links sent by email. */

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  google_sub: string | null;
  created_at: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  hasPassword: boolean;
  hasGoogle: boolean;
}

export const publicUser = (u: UserRow): PublicUser =>
  ({ id: u.id, email: u.email, name: u.name, hasPassword: !!u.password_hash, hasGoogle: !!u.google_sub });

export const iso = (date: Date): string => date.toISOString();
const later = (date: Date, ms: number) => new Date(date.getTime() + ms);
const MINUTE = 60_000;
const DAY = 86_400_000;

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();
const nameFromEmail = (email: string) => email.split('@')[0];

export const userById = (db: Db, id: string) => one<UserRow>(db, 'SELECT * FROM users WHERE id = ?', id);
export const userByEmail = (db: Db, email: string) => one<UserRow>(db, 'SELECT * FROM users WHERE email = ?', email);
export const userByGoogle = (db: Db, sub: string) => one<UserRow>(db, 'SELECT * FROM users WHERE google_sub = ?', sub);

/** The account for an email whose owner just proved it (code, link or Google), created if new. */
export const ensureUser = (db: Db, email: string, name: string | undefined, now: Date): UserRow => {
  const existing = userByEmail(db, email);
  if (existing) return existing;
  const id = newId();
  run(db, 'INSERT INTO users (id, email, name, created_at) VALUES (?, ?, ?, ?)', id, email, name?.trim() || nameFromEmail(email), iso(now));
  return userById(db, id)!;
};

export const setPassword = (db: Db, userId: string, passwordHash: string) =>
  run(db, 'UPDATE users SET password_hash = ? WHERE id = ?', passwordHash, userId);

// --- Sessions: a random token in an httpOnly cookie, stored hashed. ---

export const SESSION_DAYS = 30;

export const createSession = (db: Db, userId: string, now: Date, userAgent?: string): string => {
  const token = randomToken();
  run(db, 'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, user_agent) VALUES (?, ?, ?, ?, ?)',
    sha256(token), userId, iso(now), iso(later(now, SESSION_DAYS * DAY)), userAgent?.slice(0, 300) ?? null);
  return token;
};

/** The signed-in user, renewing the session once less than half of it is left. */
export const userBySession = (db: Db, token: string, now: Date): { user: UserRow; renewed: boolean } | null => {
  const hash = sha256(token);
  const row = one<UserRow & { session_expires: string }>(db,
    'SELECT u.*, s.expires_at AS session_expires FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?',
    hash, iso(now));
  if (!row) return null;
  const { session_expires: expires, ...user } = row;
  const renew = new Date(expires).getTime() - now.getTime() < (SESSION_DAYS / 2) * DAY;
  if (renew) run(db, 'UPDATE sessions SET expires_at = ? WHERE token_hash = ?', iso(later(now, SESSION_DAYS * DAY)), hash);
  return { user, renewed: renew };
};

export const deleteSession = (db: Db, token: string) => run(db, 'DELETE FROM sessions WHERE token_hash = ?', sha256(token));

/** Signs the user out everywhere (after a password change or reset), except the given session. */
export const deleteOtherSessions = (db: Db, userId: string, keepToken?: string) =>
  run(db, 'DELETE FROM sessions WHERE user_id = ? AND token_hash != ?', userId, keepToken ? sha256(keepToken) : '');

// --- One-time codes: a six-digit code to type and a link to click, sent together. ---

export type CodePurpose = 'login' | 'register' | 'reset';

interface CodeRow {
  id: string;
  email: string;
  purpose: CodePurpose;
  code_hash: string;
  link_hash: string;
  payload: string | null;
  expires_at: string;
  attempts: number;
  used_at: string | null;
}

const CODE_MINUTES = 15;
const MAX_ATTEMPTS = 5;

/** Login and registration codes replace each other (the latest email wins); reset codes are separate. */
const purposeGroup = (purpose: CodePurpose): CodePurpose[] => (purpose === 'reset' ? ['reset'] : ['login', 'register']);
const inList = (items: unknown[]) => items.map(() => '?').join(', ');

export const issueCode = (db: Db, email: string, purpose: CodePurpose, now: Date, payload?: object) => {
  const group = purposeGroup(purpose);
  run(db, `UPDATE login_codes SET used_at = ? WHERE email = ? AND used_at IS NULL AND purpose IN (${inList(group)})`, iso(now), email, ...group);
  const id = newId();
  const code = randomCode();
  const token = randomToken();
  run(db, 'INSERT INTO login_codes (id, email, purpose, code_hash, link_hash, payload, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    id, email, purpose, sha256(`${id}:${code}`), sha256(token), payload ? JSON.stringify(payload) : null,
    iso(later(now, CODE_MINUTES * MINUTE)), iso(now));
  return { code, token };
};

export interface UsedCode {
  email: string;
  purpose: CodePurpose;
  payload: Record<string, unknown> | null;
}

export type CodeResult = { ok: true; used: UsedCode } | { ok: false; message: string };

const use = (db: Db, row: CodeRow, now: Date): UsedCode => {
  run(db, 'UPDATE login_codes SET used_at = ? WHERE id = ?', iso(now), row.id);
  return { email: row.email, purpose: row.purpose, payload: row.payload ? JSON.parse(row.payload) : null };
};

/** Checks a typed code; five wrong tries lock it. */
export const checkCode = (db: Db, email: string, purpose: CodePurpose, code: string, now: Date): CodeResult => {
  const group = purposeGroup(purpose);
  const row = one<CodeRow>(db,
    `SELECT * FROM login_codes WHERE email = ? AND used_at IS NULL AND purpose IN (${inList(group)}) ORDER BY rowid DESC LIMIT 1`,
    email, ...group);
  if (!row || row.expires_at <= iso(now)) return { ok: false, message: 'Mã đã hết hạn hoặc chưa được gửi tới email này. Hãy gửi mã mới.' };
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false, message: 'Nhập sai quá nhiều lần. Hãy gửi mã mới.' };
  if (!sameHash(sha256(`${row.id}:${code.trim()}`), row.code_hash)) {
    run(db, 'UPDATE login_codes SET attempts = attempts + 1 WHERE id = ?', row.id);
    return { ok: false, message: row.attempts + 1 >= MAX_ATTEMPTS ? 'Nhập sai quá nhiều lần. Hãy gửi mã mới.' : 'Mã không đúng.' };
  }
  return { ok: true, used: use(db, row, now) };
};

/** Uses the link sent with a code. */
export const checkLink = (db: Db, token: string, purpose: CodePurpose, now: Date): CodeResult => {
  const row = one<CodeRow>(db, 'SELECT * FROM login_codes WHERE link_hash = ?', sha256(token));
  if (!row || !purposeGroup(purpose).includes(row.purpose) || row.used_at || row.expires_at <= iso(now)) {
    return { ok: false, message: 'Liên kết đã hết hạn hoặc đã được dùng. Hãy gửi lại email.' };
  }
  return { ok: true, used: use(db, row, now) };
};

/** Drops expired sessions and old codes. */
export const deleteExpired = (db: Db, now: Date) => {
  run(db, 'DELETE FROM sessions WHERE expires_at <= ?', iso(now));
  run(db, 'DELETE FROM login_codes WHERE expires_at <= ?', iso(later(now, -DAY)));
};
