import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from '../server/nodeDb.ts';
import { ensureUser, createSession } from '../server/users.ts';
import { createFamily, commitChanges, createShare } from '../server/families.ts';
import { createSampleData } from '../utils/sampleData.ts';
import { checkDemo } from './check.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await fs.access(path.join(root, 'dist-server/index.js'));
await fs.access(path.join(root, 'dist/index.html'));
const folder = path.join(root, 'data/fn-demo01');
await fs.mkdir(folder, { recursive: true });
const database = path.join(folder, `run-${Date.now()}.db`);
const port = 8891;
const base = `http://127.0.0.1:${port}`;
const db = openDatabase(database);
const now = new Date();
const sample = createSampleData();
const admin = ensureUser(db, 'fn-demo01@example.invalid', 'Demo reviewer', now);
const familyId = db.transaction(() => createFamily(db, { name: 'FN-DEMO01 — Gia phả mẫu', data: sample, userId: admin.id, now }));
for (let index = 0; index < 204; index += 1) {
  const person = index % 2 === 0 ? { ...sample.people['10000'], bio: 'Synthetic history example' } : sample.people['10000'];
  db.transaction(() => commitChanges(db, { familyId, userId: admin.id, baseVersion: null, changes: { people: { '10000': person }, places: {} }, kind: 'edit', now }));
}
const cookie = 'gp_session=' + createSession(db, admin.id, now);
const share = createShare(db, { familyId, label: 'Local sample review', expiresAt: new Date(now.getTime() + 7 * 86_400_000).toISOString(), createdBy: admin.id, now });
db.close();
const shareUrl = `${base}/?share=${encodeURIComponent(share.token)}`;
const child = spawn(process.execPath, ['dist-server/index.js'], {
  cwd: root,
  env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), APP_URL: base, DB_PATH: database, STATIC_DIR: 'dist', SMTP_URL: '', GOOGLE_CLIENT_ID: '', DEV_MAILBOX: '0' },
  windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
});
const logs = [];
child.stdout.setEncoding('utf8');
child.stderr.setEncoding('utf8');
child.stdout.on('data', (text) => logs.push(text));
child.stderr.on('data', (text) => logs.push(text));
let spawnError;
child.on('error', (error) => { spawnError = error; });
const closed = new Promise((resolve) => child.once('close', resolve));
let keepRunning = false;
try {
  let ready = false;
  for (let index = 0; index < 100; index += 1) {
    if (spawnError) throw spawnError;
    if (child.exitCode !== null) throw new Error('Demo server exited: ' + logs.join(''));
    if (logs.join('').includes(base)) { ready = true; break; }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(ready, 'Demo server started');
  const report = await checkDemo({ base, familyId, shareUrl, cookie });
  const manifest = {
    at: new Date().toISOString(), base, familyId, shareUrl, database,
    gitHead: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', windowsHide: true }).trim(),
    includedCandidates: { PR01: '23cbe92e995c19d869b81c5dea158ddff2700852', PR02: 'ab6fd9b77acadf4e0002edbbd011106b9c286a7e', PR04patch: 'f120d4aa272658bdc9313e5d1d9ed98f5528c00d' },
    majorUpgradesIncluded: false, runtime: process.version,
    serverSha256: crypto.createHash('sha256').update(await fs.readFile(path.join(root, 'dist-server/index.js'))).digest('hex'),
    samplePeople: 23, samplePlaces: 3, historyEntries: 205,
  };
  await fs.writeFile(path.join(folder, 'latest.json'), JSON.stringify(manifest, null, 2));
  await fs.writeFile(path.join(folder, 'latest-checks.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ base, shareUrl, gitHead: manifest.gitHead, checks: report.checks.length, authenticatedIntegrationChecked: report.authenticatedIntegrationChecked }));
  if (!process.argv.includes('--check-only')) {
    keepRunning = true;
    const stop = () => { if (child.exitCode === null) child.kill('SIGTERM'); };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    await closed;
  }
} finally {
  if (!keepRunning && child.exitCode === null) child.kill('SIGTERM');
  await closed;
  await fs.writeFile(path.join(folder, 'server.log'), logs.join(''));
}
