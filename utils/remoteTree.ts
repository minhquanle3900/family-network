import { FamilyTreeData } from '../types';
import { applyChanges, diffTrees, isEmptyChanges, TreeChanges } from './changes';

/**
 * A tree kept on the server, as one member's app holds it:
 *
 * - `confirmed`: the server's tree at `version`;
 * - `base`: confirmed plus the member's changes still being sent (they show at once);
 * - `local`: base plus changes the member may not make directly — the proposal being written.
 *
 * Changes are sent one at a time, each on the version the previous one produced. Changes by
 * other members arrive through `poll()` and are slipped under the member's own; when the server
 * refuses a change (someone edited the same person, or rights changed) the unsent changes are
 * dropped and the tree is loaded again, keeping the proposal being written.
 */

export interface RemoteTreeApi {
  load(): Promise<{ version: number; data: FamilyTreeData }>;
  postChanges(baseVersion: number, changes: TreeChanges): Promise<{ version: number; changes: TreeChanges }>;
  changesSince(version: number): Promise<{ version: number; changes?: { version: number; changes: TreeChanges }[]; reload?: true }>;
}

export class RemoteTree {
  confirmed: FamilyTreeData;
  version: number;
  base: FamilyTreeData;
  local: FamilyTreeData;
  private pending: TreeChanges[] = [];
  private sending = false;

  constructor(
    private readonly api: RemoteTreeApi,
    initial: { version: number; data: FamilyTreeData },
    /** Called with the tree to show whenever it changes. */
    private readonly onUpdate: (local: FamilyTreeData) => void,
    /** Called when sending failed; the tree has already been reloaded. */
    private readonly onError: (error: unknown) => void,
  ) {
    this.confirmed = initial.data;
    this.version = initial.version;
    this.base = initial.data;
    this.local = initial.data;
  }

  /** The proposal being written: what `local` changes on top of `base`. */
  draft(): TreeChanges {
    return diffTrees(this.base, this.local);
  }

  hasDraft(): boolean {
    return this.base !== this.local && !isEmptyChanges(this.draft());
  }

  /** Whether changes are still being sent (closing the page now would lose them). */
  busy(): boolean {
    return this.sending || this.pending.length > 0;
  }

  /** A change the member may make: shown now, sent after those before it. */
  send(after: FamilyTreeData, changes: TreeChanges) {
    this.base = applyChanges(this.base, changes);
    this.setLocal(after);
    this.pending.push(changes);
    void this.pump();
  }

  /** A change that becomes part of the proposal being written. */
  keep(after: FamilyTreeData) {
    this.setLocal(after);
  }

  /** Hands over the proposal being written (to send it) and shows the tree without it. */
  takeDraft(): TreeChanges {
    const draft = this.draft();
    this.setLocal(this.base);
    return draft;
  }

  /** Fetches what others changed, unless the member's own changes are on their way. */
  async poll(): Promise<boolean> {
    if (this.busy()) return false;
    const before = this.version;
    await this.catchUp();
    // A change made while fetching went to `pending`; the next poll or send brings both together.
    if (!this.busy()) this.rebase();
    return this.version !== before;
  }

  /** Loads the whole tree again, dropping unsent changes but keeping the proposal being written. */
  async reload() {
    const full = await this.api.load();
    this.confirmed = full.data;
    this.version = full.version;
    this.pending = [];
    this.rebase();
  }

  private setLocal(local: FamilyTreeData) {
    if (local === this.local) return;
    this.local = local;
    this.onUpdate(local);
  }

  private async catchUp() {
    const result = await this.api.changesSince(this.version);
    if (result.reload || !result.changes) {
      const full = await this.api.load();
      this.confirmed = full.data;
      this.version = full.version;
      return;
    }
    for (const change of result.changes) {
      if (change.version <= this.version) continue;
      this.confirmed = applyChanges(this.confirmed, change.changes);
      this.version = change.version;
    }
  }

  /** Rebuilds base and local on the confirmed tree, keeping unsent changes and the draft on top. */
  private rebase() {
    const draft = this.draft();
    this.base = this.pending.reduce(applyChanges, this.confirmed);
    this.setLocal(isEmptyChanges(draft) ? this.base : applyChanges(this.base, draft));
  }

  private async pump() {
    if (this.sending) return;
    this.sending = true;
    try {
      while (this.pending.length > 0) {
        const result = await this.api.postChanges(this.version, this.pending[0]);
        if (result.version === this.version + 1) {
          this.confirmed = applyChanges(this.confirmed, result.changes);
          this.version = result.version;
        } else if (result.version > this.version) {
          // Others changed something in between: fetch their changes along with ours.
          await this.catchUp();
        }
        this.pending.shift();
      }
      this.rebase();
    } catch (error) {
      this.pending = [];
      try {
        await this.reload();
      } catch {
        this.rebase();
      }
      this.onError(error);
    } finally {
      this.sending = false;
    }
  }
}
