import { describe, expect, it } from 'vitest';
import { FamilyTreeData, Gender } from '../types';
import { applyChanges, diffTrees, isEmptyChanges, touchedKeys, TreeChanges } from '../utils/changes';
import { RemoteTree } from '../utils/remoteTree';
import { addPerson, updatePerson } from '../utils/treeOps';
import { familyData } from './fixtures';

/** The server's side, reduced to versions and conflict checks; `edit` is another member's change. */
const fakeServer = (initial: FamilyTreeData) => {
  let data = initial;
  let version = 1;
  const log: { version: number; changes: TreeChanges }[] = [];
  const touchedSince = (since: number) => new Set(log.filter((l) => l.version > since).flatMap((l) => touchedKeys(l.changes)));
  const commit = (baseVersion: number, changes: TreeChanges) => {
    const effective = diffTrees(data, applyChanges(data, changes));
    if (isEmptyChanges(effective)) return { version, changes: effective };
    const since = touchedSince(baseVersion);
    if (touchedKeys(effective).some((k) => since.has(k))) throw Object.assign(new Error('conflict'), { code: 'conflict' });
    data = applyChanges(data, effective);
    version += 1;
    log.push({ version, changes: effective });
    return { version, changes: effective };
  };
  return {
    get data() { return data; },
    get version() { return version; },
    edit: (change: (d: FamilyTreeData) => FamilyTreeData) => commit(version, diffTrees(data, change(data))),
    api: {
      load: async () => ({ version, data }),
      postChanges: async (baseVersion: number, changes: TreeChanges) => commit(baseVersion, changes),
      changesSince: async (since: number) => ({ version, changes: log.filter((l) => l.version > since) }),
    },
  };
};

const setup = () => {
  const server = fakeServer(familyData());
  const shown: FamilyTreeData[] = [];
  const errors: unknown[] = [];
  const tree = new RemoteTree(server.api, { version: 1, data: server.data }, (d) => shown.push(d), (e) => errors.push(e));
  /** An edit made in the app, sent as the app sends it. */
  const send = (change: (d: FamilyTreeData) => FamilyTreeData) => {
    const after = change(tree.local);
    tree.send(after, diffTrees(tree.local, after));
  };
  const settled = async () => { for (let i = 0; i < 20 && tree.busy(); i++) await new Promise((r) => setTimeout(r, 0)); };
  return { server, tree, shown, errors, send, settled };
};

describe('RemoteTree', () => {
  it('shows edits at once and sends them in order', async () => {
    const { server, tree, send, settled } = setup();
    send((d) => updatePerson(d, 'co', { bio: 'một' }));
    send((d) => updatePerson(d, 'co', { bio: 'hai' })); // same person again: built on the first, not a conflict
    send((d) => addPerson(d, 'moi', { name: 'Mới', gender: Gender.Male, fatherId: 'con' }));
    expect(tree.local.people.co.bio).toBe('hai');
    await settled();
    expect(server.version).toBe(4);
    expect(tree.version).toBe(4);
    expect(server.data.people.co.bio).toBe('hai');
    expect(tree.local).toEqual(server.data);
  });

  it('takes in changes others made meanwhile', async () => {
    const { server, tree, send, settled } = setup();
    server.edit((d) => updatePerson(d, 'mo', { bio: 'người khác' }));
    send((d) => updatePerson(d, 'cau', { bio: 'tôi' }));
    await settled();
    expect(tree.version).toBe(3);
    expect(tree.local.people.mo.bio).toBe('người khác');
    expect(tree.local.people.cau.bio).toBe('tôi');
  });

  it('keeps the proposal being written on top of new versions', async () => {
    const { server, tree } = setup();
    const after = updatePerson(tree.local, 'bac', { bio: 'đề xuất' });
    tree.keep(after);
    expect(Object.keys(tree.draft().people)).toEqual(['bac']);
    server.edit((d) => updatePerson(d, 'mo', { bio: 'người khác' }));
    expect(await tree.poll()).toBe(true);
    expect(tree.local.people.mo.bio).toBe('người khác');
    expect(tree.local.people.bac.bio).toBe('đề xuất');
    expect(tree.base.people.bac.bio).toBeUndefined();
    const draft = tree.takeDraft();
    expect(Object.keys(draft.people)).toEqual(['bac']);
    expect(tree.local).toBe(tree.base);
    expect(tree.hasDraft()).toBe(false);
  });

  it('reloads after a refused change, keeping the proposal', async () => {
    const { server, tree, send, settled, errors } = setup();
    tree.keep(updatePerson(tree.local, 'bac', { bio: 'đề xuất' }));
    server.edit((d) => updatePerson(d, 'co', { bio: 'người khác' }));
    send((d) => updatePerson(d, 'co', { bio: 'tôi' }));
    await settled();
    expect(errors).toHaveLength(1);
    expect(tree.version).toBe(2);
    expect(tree.local.people.co.bio).toBe('người khác');
    expect(tree.local.people.bac.bio).toBe('đề xuất');
  });
});
