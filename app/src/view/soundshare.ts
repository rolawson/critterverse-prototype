// The shared sound tweaks (pass SQ; Rob, 11/28: "Shared, like the dial"). How quiet, how often and whether each game sound
// plays (sound/tweaks.ts) is set in the game's Sound fold while playing. Each browser keeps its own set (SOUND_LOCAL_KEY: a
// TweakSet as JSON, with when it was set). On the claude.ai copy the owner's (or an editor's) set is also kept in the
// artifact's own database, one document `sound/tweaks`: { tweaks, at, updatedAt }. Every browser opening that link reads it
// at start, so a sound tamed on Rob's phone is tamed on the Mac app and any other device on the link.
//
// The same rules as the harm dial (harmshare.ts, copied rather than shared, so neither can break the other): the newest of
// this browser's set and the shared one wins; only the owner and editors write (DB_RULES in cloud.ts: `sound`, read view,
// write admin); one write at a time, and only the latest of those waiting; a refused write leaves this viewer with their own.
// No database (the Vercel copy, the Mac dev server, the tests): this browser's set only, exactly as with the dial.
//
// sounds.json's `tweaks` ("the game's own", copied in by scripts/apply-sound-tweaks.ts) is baked in at build.

import type { TweakSet } from '../sound/tweaks.ts';
import { sanitizeTweaks } from '../sound/tweaks.ts';
import { use } from './cloud.ts';

export const SOUND_LOCAL_KEY = 'critters.sound.tweaks.v1';
export const SOUND_DOC = 'sound/tweaks';

/** The bit of storage this uses (localStorage, or a stand-in). */
export interface SoundStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** 'none': no database, this browser's tweaks only. 'own': the shared ones are read, but this viewer's changes stay here.
 *  'shared': this viewer sets the shared ones. */
export type SoundKind = 'none' | 'own' | 'shared';

/** Where a change holds, in the fold's own sentence, as HARM_WHERE. */
export const SOUND_WHERE: Record<SoundKind, string> = {
  none: 'in this browser only',
  own: 'in this browser only, until the shared ones are next changed',
  shared: 'here and on every device that opens this link',
};

/** A when (ms) from anything: a positive number, else 0 (never). */
function when(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}

/** This browser's own set, made safe, or null if it never kept one. */
export function readLocalTweaks(store: SoundStore): TweakSet | null {
  try {
    const text = store.getItem(SOUND_LOCAL_KEY);
    if (text === null) return null;
    const raw = JSON.parse(text) as unknown;
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    return { tweaks: sanitizeTweaks(r.tweaks), at: when(r.at) };
  } catch {
    return null;
  }
}

/** Keep this browser's set (made safe first). */
export function saveLocalTweaks(store: SoundStore, set: TweakSet): void {
  try {
    store.setItem(SOUND_LOCAL_KEY, JSON.stringify({ tweaks: sanitizeTweaks(set.tweaks), at: when(set.at) }));
  } catch {
    // Not remembered: it holds until the page reloads.
  }
}

/** The shared document's set, made safe, or null if it isn't one (a set with no time is never read). */
export function readSharedTweaks(data: Record<string, unknown> | undefined): TweakSet | null {
  if (!data || !data.tweaks || typeof data.tweaks !== 'object') return null;
  const at = when(data.at);
  return at > 0 ? { tweaks: sanitizeTweaks(data.tweaks), at } : null;
}

/** The newer of two sets (this browser's on a tie), or null if neither. */
export function newestSet(own: TweakSet | null, shared: TweakSet | null): TweakSet | null {
  if (!own) return shared;
  if (!shared) return own;
  return shared.at > own.at ? shared : own;
}

interface SoundDoc {
  get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>;
  set(data: Record<string, unknown>): Promise<void>;
}
interface SoundDb {
  doc(path: string): SoundDoc;
}
interface SoundUser {
  isOwner(): Promise<boolean>;
  canEdit?(): Promise<boolean>;
}

export interface SharedTweaksSource {
  store: SoundStore;
  /** Put this set on the game now (the shared one was newer). It is also kept in this browser. */
  apply: (set: TweakSet) => void;
  /** Which kind of tweaks the fold has. */
  onKind: (kind: SoundKind) => void;
}

export interface SharedTweaks {
  /** This viewer just changed a sound (already kept locally): write the set to the shared one if they may. */
  changed: (set: TweakSet) => void;
}

/** Read the shared tweaks and keep them in step. Resolves with nothing to do where there's no database. */
export async function startSharedTweaks(src: SharedTweaksSource): Promise<SharedTweaks | null> {
  const db = await use<SoundDb>('db');
  if (!db || typeof db.doc !== 'function') {
    src.onKind('none');
    return null;
  }
  const user = await use<SoundUser>('user');
  let writer = false;
  try {
    writer = (await user?.isOwner()) === true || (await user?.canEdit?.()) === true;
  } catch {
    writer = false;
  }
  let ref: SoundDoc;
  try {
    ref = db.doc(SOUND_DOC);
  } catch {
    src.onKind('none');
    return null;
  }

  // One write at a time; a newer one waits, and only the latest is written. A refused write: this viewer can't set it after all.
  let busy = false;
  let next: TweakSet | null = null;
  const write = (set: TweakSet): void => {
    if (!writer) return;
    if (busy) {
      next = set;
      return;
    }
    busy = true;
    Promise.resolve()
      .then(() => ref.set({ tweaks: sanitizeTweaks(set.tweaks), at: set.at, updatedAt: new Date(set.at).toISOString() }))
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

  let shared: TweakSet | null = null;
  try {
    const snap = await ref.get();
    shared = snap.exists ? readSharedTweaks(snap.data()) : null;
  } catch {
    shared = null;
  }
  src.onKind(writer ? 'shared' : 'own');
  const own = readLocalTweaks(src.store);
  const win = newestSet(own, shared);
  if (win && win === shared) {
    saveLocalTweaks(src.store, shared);
    src.apply(shared);
  }
  // This writer's own set is newer than the shared one (or there is none yet): it becomes the shared one, stamped now if it
  // has no time.
  else if (win && writer) {
    const set = win.at > 0 ? win : { tweaks: win.tweaks, at: Date.now() };
    if (set !== win) saveLocalTweaks(src.store, set);
    write(set);
  }

  return { changed: write };
}
