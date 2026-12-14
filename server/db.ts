/**
 * The database the server runs on: SQLite, either Node's built-in driver (server/nodeDb.ts, for
 * `npm start` and the tests) or the storage of a Cloudflare Durable Object (server/worker/). Both
 * are synchronous, so the same code runs on each. The schema is created and upgraded by the
 * numbered migrations below; each runs once, in a transaction.
 */

export type Param = string | number | null;

export interface Statement {
  get(...params: Param[]): unknown;
  all(...params: Param[]): unknown[];
  run(...params: Param[]): { changes: number | bigint };
}

export interface Db {
  /** Runs SQL without parameters; it may hold several statements. */
  exec(sql: string): void;
  prepare(sql: string): Statement;
  /** Runs `fn` in a transaction (rolled back if it throws) and returns its result. */
  transaction<T>(fn: () => T): T;
}

const MIGRATIONS: string[] = [
  `
  -- Every account has proven its email: it is created only after a code, a link or Google.
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL DEFAULT '',
    password_hash TEXT,
    google_sub TEXT UNIQUE,
    created_at TEXT NOT NULL
  );
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    user_agent TEXT
  );
  CREATE INDEX sessions_user ON sessions(user_id);
  -- One-time codes and links: login, registration (payload: the chosen password), password reset.
  CREATE TABLE login_codes (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    purpose TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    link_hash TEXT NOT NULL UNIQUE,
    payload TEXT,
    expires_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    used_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX login_codes_email ON login_codes(email, purpose);
  -- The tree is one JSON document per family; version grows by one per accepted change.
  CREATE TABLE families (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    data TEXT NOT NULL,
    version INTEGER NOT NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    updated_by TEXT
  );
  CREATE TABLE memberships (
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    branches TEXT,
    created_at TEXT NOT NULL,
    PRIMARY KEY (family_id, user_id)
  );
  CREATE INDEX memberships_user ON memberships(user_id);
  CREATE TABLE invites (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    email TEXT,
    role TEXT NOT NULL,
    branches TEXT,
    token_hash TEXT NOT NULL UNIQUE,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    accepted_by TEXT,
    accepted_at TEXT,
    revoked_at TEXT
  );
  -- Read-only links. The token is kept as is (unlike invitations and sessions) so admins can copy
  -- the link again; it only shows what a copy of this database would show anyway.
  CREATE TABLE share_links (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    label TEXT NOT NULL DEFAULT '',
    token TEXT NOT NULL UNIQUE,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT,
    revoked_at TEXT
  );
  CREATE TABLE proposals (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    author_id TEXT NOT NULL,
    base_version INTEGER NOT NULL,
    changes TEXT NOT NULL,
    summary TEXT NOT NULL,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    reviewer_id TEXT,
    reviewed_at TEXT,
    note TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX proposals_family ON proposals(family_id, status);
  -- Every accepted change: who, when, what (new and previous values) for history and syncing,
  -- and the people/places it touched (keys) for spotting conflicting edits.
  CREATE TABLE changes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    user_id TEXT,
    kind TEXT NOT NULL,
    summary TEXT NOT NULL,
    keys TEXT NOT NULL,
    diff TEXT NOT NULL,
    proposal_id TEXT,
    approved_by TEXT,
    created_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX changes_family ON changes(family_id, version);
  `,
  `
  -- Large texts (a tree with many photos, a restore) split in parts: a Durable Object keeps at most
  -- 2 MB in one value. The column then holds a reference to the parts (see putText).
  CREATE TABLE blobs (
    id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    family_id TEXT,
    part TEXT NOT NULL,
    PRIMARY KEY (id, seq)
  );
  CREATE INDEX blobs_family ON blobs(family_id);
  -- Number of people, kept with the tree so listing families does not read every tree.
  ALTER TABLE families ADD COLUMN people INTEGER NOT NULL DEFAULT 0;
  UPDATE families SET people = (SELECT COUNT(*) FROM json_each(families.data, '$.people'));
  `,
  `
  -- Joining without an invitation: a code admins hand out, or a listing in the family search.
  ALTER TABLE families ADD COLUMN join_code TEXT;
  CREATE UNIQUE INDEX families_join_code ON families(join_code) WHERE join_code IS NOT NULL;
  ALTER TABLE families ADD COLUMN listed INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE families ADD COLUMN description TEXT NOT NULL DEFAULT '';
  CREATE TABLE join_requests (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message TEXT NOT NULL DEFAULT '',
    via TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    reviewed_by TEXT,
    reviewed_at TEXT
  );
  CREATE UNIQUE INDEX join_requests_pending ON join_requests(family_id, user_id) WHERE status = 'pending';
  CREATE INDEX join_requests_user ON join_requests(user_id);
  `,
];

/** Creates or upgrades the schema. */
export const migrate = (db: Db): Db => {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)');
  const applied = new Set((db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map((r) => r.version));
  MIGRATIONS.forEach((sql, index) => {
    const version = index + 1;
    if (applied.has(version)) return;
    db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(version, new Date().toISOString());
    });
  });
  return db;
};

/** Runs `fn` in a transaction (rolled back if it throws) and returns its result. */
export const transaction = <T>(db: Db, fn: () => T): T => db.transaction(fn);

/** Typed single-row and multi-row helpers over prepared statements. */
export const one = <T>(db: Db, sql: string, ...params: Param[]): T | undefined =>
  db.prepare(sql).get(...params) as T | undefined;
export const all = <T>(db: Db, sql: string, ...params: Param[]): T[] =>
  db.prepare(sql).all(...params) as T[];
export const run = (db: Db, sql: string, ...params: Param[]) => db.prepare(sql).run(...params);

// --- Large texts ---

/** Longest text kept inline: 1.5 MB even if every character took three bytes in UTF-8. */
const INLINE_MAX = 500_000;
/** Stored JSON always starts with '{', so this cannot be mistaken for a value kept inline. */
const BLOB_PREFIX = '@blob:';

/**
 * The value to store for `text`: the text itself, or a reference to parts saved in `blobs`
 * (tagged with the family, so they go when the family does).
 */
export const putText = (db: Db, text: string, familyId: string, newId: () => string): string => {
  if (text.length <= INLINE_MAX) return text;
  const id = newId();
  for (let seq = 0, at = 0; at < text.length; seq += 1) {
    let end = Math.min(at + INLINE_MAX, text.length);
    // An emoji or a rare Han/Nôm character takes two units; UTF-8 cannot store half of one.
    if (text.codePointAt(end - 1)! > 0xffff) end -= 1;
    run(db, 'INSERT INTO blobs (id, seq, family_id, part) VALUES (?, ?, ?, ?)', id, seq, familyId, text.slice(at, end));
    at = end;
  }
  return `${BLOB_PREFIX}${id}`;
};

/** The text behind a stored value (see putText). */
export const getText = (db: Db, stored: string): string => {
  if (!stored.startsWith(BLOB_PREFIX)) return stored;
  return all<{ part: string }>(db, 'SELECT part FROM blobs WHERE id = ? ORDER BY seq', stored.slice(BLOB_PREFIX.length)).map((r) => r.part).join('');
};

/** Removes the parts of a stored value that is being replaced. */
export const dropText = (db: Db, stored: string) => {
  if (stored.startsWith(BLOB_PREFIX)) run(db, 'DELETE FROM blobs WHERE id = ?', stored.slice(BLOB_PREFIX.length));
};
