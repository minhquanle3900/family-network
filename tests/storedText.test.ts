import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { all, dropText, getText, putText } from '../server/db';
import { approveProposal, commitChanges, createFamily, createProposal, getFamily, historyEntry } from '../server/families';
import { openDatabase } from '../server/nodeDb';
import { ensureUser } from '../server/users';
import { FamilyTreeData } from '../types';
import { createBackup, parseBackup } from '../utils/backup';
import { familyData } from './fixtures';

/** Longest part putText stores, in UTF-16 units. */
const PART = 500_000;
const now = new Date('2026-10-21T08:00:00Z');

/** toBe without printing megabytes when it fails. */
const expectSame = (actual: string | undefined, expected: string) => {
  expect(actual?.length).toBe(expected.length);
  const at = [...Array(expected.length).keys()].find((i) => actual![i] !== expected[i]);
  expect(at === undefined ? 'same' : `differs at ${at}: ${JSON.stringify(actual!.slice(at - 2, at + 4))}`).toBe('same');
};

describe('large stored texts', () => {
  let db: ReturnType<typeof openDatabase>;
  beforeEach(() => { db = openDatabase(':memory:'); });
  afterEach(() => { db.close(); });

  const parts = () => all<{ part: string }>(db, 'SELECT part FROM blobs ORDER BY id, seq').map((r) => r.part);
  const roundTrip = (text: string) => getText(db, putText(db, text, 'f', () => 'id'));

  it.each([
    ['Vietnamese', 'ệ'],
    ['Han in the basic plane', '阮'],
    ['emoji', '😀'],
    ['Han, extension B', '𠀀'],
    ['Nôm, extension B', '𡨸'],
    ['Han, extension G', '𰻝'],
    ['family emoji with joiners', '👨‍👩‍👧'],
    ['ideograph with a variation selector', '阮󠄀'],
    ['decomposed Vietnamese', 'ệ'],
  ])('keeps a character on either side of, and across, a cut: %s', (_name, char) => {
    for (let before = 0; before <= char.length; before++) {
      const text = 'a'.repeat(PART - before) + char + 'z'.repeat(10);
      expectSame(roundTrip(text), text);
      dropText(db, '@blob:id');
    }
  });

  it.each([0, 1])('keeps text made only of such characters over many parts (offset %i)', (offset) => {
    const text = 'a'.repeat(offset) + '𡨸😀'.repeat(400_000);
    expectSame(roundTrip(text), text);
    expect(parts().length).toBeGreaterThan(3);
    expect(Math.max(...parts().map((p) => p.length))).toBeLessThanOrEqual(PART);
  });

  it('keeps mixed Vietnamese, Han, Nôm and emoji text', () => {
    const text = 'Cụ Nguyễn 阮 viết chữ 𡨸喃 😀 👨‍👩‍👧\n'.repeat(60_000);
    expectSame(roundTrip(text), text);
  });

  it('cuts other text as before, and keeps short text in the column', () => {
    expect(roundTrip('a'.repeat(PART))).toHaveLength(PART);
    expect(parts()).toEqual([]);
    roundTrip('ệ'.repeat(PART * 2 + 1));
    expect(parts().map((p) => p.length)).toEqual([PART, PART, 1]);
  });
});

describe('large trees with Nôm and emoji', () => {
  let dir: string;
  let db: ReturnType<typeof openDatabase>;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'gia-pha-'));
    db = openDatabase(join(dir, 'db.sqlite'));
  });
  afterEach(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  /** Opens the file again, so that trees come from storage and not from the cache. */
  const restart = () => { db.close(); db = openDatabase(join(dir, 'db.sqlite')); };

  /** Both offsets are tried: at one of them every cut falls inside a character. */
  const biography = (offset: number, char: string) => 'a'.repeat(offset) + char.repeat(600_000);
  const withBio = (bio: string): FamilyTreeData => {
    const data = familyData();
    data.people.con = { ...data.people.con, bio };
    return data;
  };

  it.each([0, 1])('survive creating, editing, proposing, history and restoring (offset %i)', (offset) => {
    const user = ensureUser(db, 'a@example.com', 'A', now);
    const first = biography(offset, '𡨸');
    const second = biography(offset, '😀');
    const third = biography(offset, '𠀀');
    const familyId = db.transaction(() => createFamily(db, { name: 'Họ', data: withBio(first), userId: user.id, now }));
    const bio = () => getFamily(db, familyId)!.data.people.con.bio;
    restart();
    expectSame(bio(), first);

    const edit = { people: { con: withBio(second).people.con }, places: {} };
    db.transaction(() => commitChanges(db, { familyId, userId: user.id, changes: edit, baseVersion: 1, kind: 'edit', now }));
    restart();
    expectSame(bio(), second);
    const entry = historyEntry(db, familyId, 2)!;
    expectSame(entry.previous.people.con!.bio, first);
    expectSame(entry.changes.people.con!.bio, second);

    const changes = { people: { con: withBio(third).people.con }, places: {} };
    const proposal = db.transaction(() => createProposal(db, { familyId, authorId: user.id, baseVersion: 2, changes, now }));
    restart();
    db.transaction(() => approveProposal(db, {
      familyId, proposalId: proposal.id, reviewerId: user.id, membership: { role: 'admin', branches: null }, force: false, now,
    }));
    restart();
    expectSame(bio(), third);
    expectSame(parseBackup(createBackup(getFamily(db, familyId)!.data)).people.con.bio, third);
  }, 30_000);
});
