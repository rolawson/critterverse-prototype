// The shared harm dial (pass ST; Rob, 11/28). On the claude.ai copy, the dial the owner (or an editor) sets in the Harm dial
// fold is also kept in the artifact's own database, in one document, `dial/harm`: { pct, at, updatedAt }. Every browser
// opening that link reads it at start, so a dial set on Rob's phone reaches the Mac app and any other device on the link.
//
// Each browser still keeps its own dial (pass GD, harmlocal.ts: the percent under HARM_LOCAL_KEY) and, since ST, when it was
// set (HARM_AT_KEY, ms). The newest of the two wins: the shared one when it was set after this browser's, this browser's
// when it was set after the shared one. Until the database answers, and wherever there is none (the Vercel copy, the Mac dev
// server, the tests), this browser's own dial is the only one, exactly as before. A viewer who can't write keeps a dial for
// their own browser; only the owner's and editors' changes are written (DB_RULES in cloud.ts: `dial`, read view, write admin).
//
// The effects.json dial (status/apply-dial.mjs, on Rob's word) is still baked in at build: it is "the game's own".

import { use } from './cloud.ts';
import { HARM_LOCAL_KEY, readHarmPct } from './harmlocal.ts';

export const HARM_AT_KEY = 'critters.harm.at';
export const HARM_DOC = 'dial/harm';

/** A dial and when it was set (ms since 1970). */
export interface DialChoice {
  pct: number;
  at: number;
}

/** The bit of storage this uses (localStorage, or a stand-in). */
export interface DialStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** 'none': no database, this browser's dial only. 'own': the shared one is read, but this viewer's changes stay here.
 *  'shared': this viewer sets the shared one. */
export type DialKind = 'none' | 'own' | 'shared';

/** Where a change holds, in the fold's own sentence ("It changes the game at once, ..."). */
export const HARM_WHERE: Record<DialKind, string> = {
  none: 'in this browser only',
  own: 'in this browser only, until the shared one is next changed',
  shared: 'here and on every device that opens this link',
};

/** This browser's own choice, or null if it never made one. No pct kept but a time kept: it chose the game's own then. */
export function readLocalDial(store: DialStore, gamePct: number): DialChoice | null {
  try {
    const pct = readHarmPct(store.getItem(HARM_LOCAL_KEY));
    const at = Number(store.getItem(HARM_AT_KEY));
    const when = Number.isFinite(at) && at > 0 ? at : 0;
    if (pct === null && when === 0) return null;
    return { pct: pct ?? gamePct, at: when };
  } catch {
    return null;
  }
}

/** Keep this browser's dial, as GD always has (the game's own is kept as no percent), with when it was set. */
export function saveLocalDial(store: DialStore, pct: number, gamePct: number, at: number): void {
  try {
    if (pct === gamePct) store.removeItem(HARM_LOCAL_KEY);
    else store.setItem(HARM_LOCAL_KEY, String(pct));
    store.setItem(HARM_AT_KEY, String(at));
  } catch {
    // Not remembered: it holds until the page reloads.
  }
}

/** The shared document's dial, or null if it isn't one. */
export function readSharedDial(data: Record<string, unknown> | undefined): DialChoice | null {
  if (!data) return null;
  const pct = readHarmPct(typeof data.pct === 'number' ? String(data.pct) : null);
  const at = data.at;
  return pct !== null && typeof at === 'number' && Number.isFinite(at) && at > 0 ? { pct, at } : null;
}

/** The newer of two choices (this browser's on a tie), or null if neither. */
export function newest(own: DialChoice | null, shared: DialChoice | null): DialChoice | null {
  if (!own) return shared;
  if (!shared) return own;
  return shared.at > own.at ? shared : own;
}

interface DialDoc {
  get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>;
  set(data: Record<string, unknown>): Promise<void>;
}
interface DialDb {
  doc(path: string): DialDoc;
}
interface DialUser {
  isOwner(): Promise<boolean>;
  canEdit?(): Promise<boolean>;
}

export interface SharedDialSource {
  /** The effects.json dial, as a percent. */
  gamePct: number;
  store: DialStore;
  /** Put this percent on the game now (the shared one was newer). */
  apply: (pct: number) => void;
  /** Which kind of dial the fold has. */
  onKind: (kind: DialKind) => void;
}

export interface SharedDial {
  /** This viewer just set the dial (already kept locally): write it to the shared one if they may. */
  changed: (choice: DialChoice) => void;
}

/** Read the shared dial and keep it in step. Resolves with nothing to do where there's no database. */
export async function startSharedDial(src: SharedDialSource): Promise<SharedDial | null> {
  const db = await use<DialDb>('db');
  if (!db || typeof db.doc !== 'function') {
    src.onKind('none');
    return null;
  }
  const user = await use<DialUser>('user');
  let writer = false;
  try {
    writer = (await user?.isOwner()) === true || (await user?.canEdit?.()) === true;
  } catch {
    writer = false;
  }
  let ref: DialDoc;
  try {
    ref = db.doc(HARM_DOC);
  } catch {
    src.onKind('none');
    return null;
  }

  // One write at a time; a newer one waits, and only the latest is written. A refused write: this viewer can't set it after all.
  let busy = false;
  let next: DialChoice | null = null;
  const write = (c: DialChoice): void => {
    if (!writer) return;
    if (busy) {
      next = c;
      return;
    }
    busy = true;
    Promise.resolve()
      .then(() => ref.set({ pct: c.pct, at: c.at, updatedAt: new Date(c.at).toISOString() }))
      .catch(() => {
        writer = false;
        src.onKind('own');
      })
      .finally(() => {
        busy = false;
        const queued = next;
        next = null;
        if (queued) write(queued);
      });
  };

  let shared: DialChoice | null = null;
  try {
    const snap = await ref.get();
    shared = snap.exists ? readSharedDial(snap.data()) : null;
  } catch {
    shared = null;
  }
  src.onKind(writer ? 'shared' : 'own');
  const own = readLocalDial(src.store, src.gamePct);
  const win = newest(own, shared);
  if (win && win === shared) src.apply(shared.pct);
  // This writer's own dial is newer than the shared one (or there is none yet): it becomes the shared one. A dial kept
  // before ST has no time, and a shared one with no time is never read back, so it is stamped now, here and in the copy.
  else if (win && writer) {
    const c = win.at > 0 ? win : { pct: win.pct, at: Date.now() };
    if (c !== win) saveLocalDial(src.store, c.pct, src.gamePct, c.at);
    write(c);
  }

  return { changed: write };
}
