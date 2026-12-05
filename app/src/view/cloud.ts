// What the published phone page (a claude.ai Artifact) sends to the artifact's own database, for Claude to read (11/22;
// one record per critter life since 11/23).
//
//   lives/<player>                 one small document per player: that they have sent something, and which build.
//   lives/<player>/life/<life>     one document per critter life (lives.ts). Counts only. Every player who said yes, each
//                                  under their own id (an opaque one, from the page's `user` capability): nobody writes
//                                  over anyone else's, and a new critter never takes an old one's place.
//   reports/<life>                 the artifact's owner only (the owner's own phone): the teaching report, with its name and words.
//   saves/<browser>, .../parts/<i> the owner only: a copy of each browser's save, in parts under 200 KB. (Until 11/23's fix
//                                  they shared one slot, `saves/latest`, and wrote over each other.)
//
// The owner is always on (it is his own page) unless he switches it off; anyone else sends nothing until they say yes.
// Some apps forget what a page keeps (Claude's iPhone app did, 11/23): opened there with no save, the owner's page looks for
// the newest copy from the same kind of place and offers it back (main.ts). Nobody else's save is ever sent or read.
// `DB_RULES` is what the page must be published with, so a player can read and write only their own lives.
//
// Anywhere else (localhost, the tests, a page with no database) `window.claude.use('db')` is missing or gives null, and
// nothing is sent. It writes at most once a minute, only what changed, when the page is hidden, and when a critter dies.
// One write at a time per document; every error is caught, so the game never notices. A write the database refuses (an
// outside visitor may only look) stops it for the rest of the visit.

import type { SimState } from '../core/index.ts';
import { TICK_HZ, teachingReport } from '../core/index.ts';
import type { LifeRecord, Lives } from './lives.ts';
import { isRecord, stampOf, tidy } from './lives.ts';
import { describeMeaning } from './meaning.ts';

/** The few calls this uses of the artifact's database (its full contract is the platform's db.d.ts). */
interface Snap {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}
interface DocRef {
  set(data: Record<string, unknown>): Promise<void>;
  get(): Promise<Snap>;
}
interface Db {
  doc(path: string): DocRef;
  collection(path: string): { get(): Promise<{ docs: Snap[] }> };
}

/** A document is at most 256 KiB; each save part stays under this many bytes, serialized. */
const PART_BYTES = 200_000;
/** At most one round of writes a minute. */
const EVERY_MS = 60_000;

/** The facts this uses of the viewer (the `user` capability). */
interface User {
  id(): Promise<string | null>;
  isOwner(): Promise<boolean>;
}

/** The rules the page's database must be published with: `capabilities: { db: DB_RULES, user: {} }`. */
export const DB_RULES = {
  rules: [
    { path: '', read: 'owner', write: 'owner' },
    { path: 'lives', read: 'owner', write: 'owner' },
    { path: 'lives/{self}', read: 'view', write: 'interact' },
    // The shared harm dial (pass ST, harmshare.ts): everyone reads it, only the owner and editors set it.
    { path: 'dial', read: 'view', write: 'admin' },
    // The shared sound tweaks (pass SQ, soundshare.ts): the same, everyone reads them, only the owner and editors set them.
    { path: 'sound', read: 'view', write: 'admin' },
  ],
} as const;

/** 'none': no database here. 'ask': it could send, once the player says yes. 'refused': the database won't take it. */
export type CloudStatus = 'none' | 'ask' | 'off' | 'on' | 'refused';

export interface CloudSource {
  /** The room now, or null before the first frame. */
  state: () => SimState | null;
  /** The save, as the page keeps it. */
  saveText: () => string;
  /** What the page calls this critter. */
  nameOf: (s: SimState, id: number) => string;
  lives: Lives;
  build: string;
  /** The kind of device, and a browser or an app (lives.ts). */
  where: string;
  /** What the player chose: true, false, or null for not asked yet. */
  choice: () => boolean | null;
  onStatus: (status: CloudStatus, owner: boolean) => void;
  /** This browser had no save of its own when the page opened: look for a kept copy (the owner's only). */
  forgot: boolean;
  /** A copy was found. */
  onCopy: (copy: KeptCopy) => void;
  /** Is the room worth a copy yet? (A newborn the page opened with, not yet touched, must not stand in for a real one.) */
  worthKeeping: () => boolean;
}

/** The newest copy of a save from this kind of place, with the records that go with it. */
export interface KeptCopy {
  text: string;
  updatedAt: string;
  browser: string;
  room: string | null;
  open: Record<string, string>;
  records: LifeRecord[];
}

export interface Cloud {
  /** Send what is new now (a critter died, or the player just said yes). */
  flush: () => void;
  /** The choice changed. */
  chosen: () => void;
}

/** Split a save into parts whose documents each serialize to under `PART_BYTES` (a part's quotes are escaped). */
export function splitSave(text: string, maxBytes = PART_BYTES): string[] {
  const enc = new TextEncoder();
  const size = (chunk: string): number => enc.encode(JSON.stringify({ text: chunk })).length;
  const parts: string[] = [];
  let at = 0;
  while (at < text.length) {
    let len = Math.min(text.length - at, Math.floor(maxBytes * 0.75));
    while (len > 1 && size(text.slice(at, at + len)) > maxBytes) len = Math.floor(len * 0.9);
    parts.push(text.slice(at, at + len));
    at += len;
  }
  return parts.length ? parts : [''];
}

/** One critter's report document: the teaching report, with its name, age and whether it is alive. */
export function reportDoc(s: SimState, id: number, name: string, at: string): Record<string, unknown> | null {
  const me = s.critters.find((c) => c.id === id);
  if (!me) return null;
  const r = teachingReport(s, me);
  return {
    name,
    id,
    ageSec: Math.round(s.tick / TICK_HZ),
    alive: !me.pet.dead,
    diedOf: me.pet.dead ? me.pet.diedOf : null,
    words: r.words.map((w) => ({ ...w, means: describeMeaning(w.kind, w.name, true) })),
    unsure: r.unsure.map((w) => ({ ...w, means: w.guess ? describeMeaning(w.guess.kind, w.guess.name, false) : null })),
    obeyed: r.obeyed,
    asFast: r.asFast,
    counted: r.counted,
    updatedAt: at,
  };
}

/** Codes that mean "not this visit": the write can't work however often it is tried. */
const REFUSED = new Set(['invalid_argument', 'not_granted', 'capability_disabled', 'capability_removed', 'revoked', 'quota_exceeded', 'transform_error']);

/** Writes one document at a time: a newer body waits for the one in flight, and only the latest is written. */
class Writer {
  private busy = false;
  private next: { data: Record<string, unknown>; done: (ok: boolean) => void } | null = null;
  private readonly ref: DocRef;
  private readonly refused: () => void;
  constructor(ref: DocRef, refused: () => void) {
    this.ref = ref;
    this.refused = refused;
  }
  /** True once this body is written; false if it failed, or a newer one took its place. */
  write(data: Record<string, unknown>): Promise<boolean> {
    if (this.busy) {
      this.next?.done(false);
      return new Promise((done) => {
        this.next = { data, done };
      });
    }
    this.busy = true;
    return Promise.resolve()
      .then(() => this.ref.set(data))
      .then(() => true)
      .catch((e: unknown) => {
        if (REFUSED.has(String((e as { code?: unknown } | null)?.code))) this.refused();
        return false;
      })
      .finally(() => {
        this.busy = false;
        const queued = this.next;
        this.next = null;
        if (queued) void this.write(queued.data).then(queued.done);
      });
  }
}

/** What a document says, without its time: a write happens only when this changes. */
function keyOf(data: Record<string, unknown>): string {
  const { updatedAt: _, ...rest } = data;
  return JSON.stringify(rest);
}

/** A capability's namespace, or null where the page has none (anywhere but claude.ai). */
export async function use<T>(name: string): Promise<T | null> {
  try {
    return ((await (window as { claude?: { use?: (name: string) => Promise<unknown> } }).claude?.use?.(name)) as T | null | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Start, if this page has a database and knows who is playing. Null anywhere else; safe to call anywhere. */
export async function startCloud(src: CloudSource): Promise<Cloud | null> {
  const db = await use<Db>('db');
  const user = db && typeof db.doc === 'function' ? await use<User>('user') : null;
  let uid: string | null = null;
  let owner = false;
  try {
    uid = (await user?.id()) ?? null;
    owner = (await user?.isOwner()) ?? false;
  } catch {
    uid = null;
  }
  // (No id: an invited guest the platform gives none. Nowhere of their own to write, so nothing is sent.)
  if (!db || !uid) {
    src.onStatus('none', false);
    return null;
  }
  const database = db;
  const player = uid;
  let refused = false;
  const sending = (): boolean => !refused && (src.choice() ?? owner);
  const tell = (): void => src.onStatus(refused ? 'refused' : sending() ? 'on' : src.choice() === null ? 'ask' : 'off', owner);

  const writers = new Map<string, Writer>();
  const writer = (path: string): Writer | null => {
    let w = writers.get(path);
    if (!w) {
      try {
        w = new Writer(database.doc(path), () => {
          if (refused) return;
          refused = true;
          tell();
        });
      } catch {
        return null;
      }
      writers.set(path, w);
    }
    return w;
  };
  let hello = false;
  const written = new Map<string, string>();
  let saveWritten = '';
  let savesBusy = false;

  const sendLives = async (at: string): Promise<void> => {
    const news = src.lives.unsent();
    if (news.length === 0) return;
    // The player's own document first: their lives are found through it.
    if (!hello) {
      hello = (await writer(`lives/${player}`)?.write({ v: 1, build: src.build, updatedAt: at })) ?? false;
      if (!hello) return;
    }
    for (const r of news) {
      if (!sending()) return;
      const stamp = stampOf(r);
      const ok = await writer(`lives/${player}/life/${r.id}`)?.write({ ...tidy(r) });
      if (ok) src.lives.markSent(r.id, stamp);
    }
    src.lives.save();
  };

  const sendOwn = (s: SimState, at: string): void => {
    for (const c of s.critters) {
      const id = src.lives.idOf(c.id);
      const doc = id ? reportDoc(s, c.id, src.nameOf(s, c.id), at) : null;
      if (!doc) continue;
      const path = `reports/${id}`;
      const key = keyOf(doc);
      if (written.get(path) === key) continue;
      // (Counted as written once it is: a failed write is tried again next time.)
      void writer(path)
        ?.write(doc)
        .then((ok) => {
          if (ok) written.set(path, key);
        });
    }
    if (savesBusy || !src.worthKeeping()) return;
    const text = src.saveText();
    if (!text || text === saveWritten) return;
    const parts = splitSave(text);
    const version = (s as { version: number }).version;
    const slot = `saves/${src.lives.browser()}`;
    const place = src.lives.place();
    savesBusy = true;
    // (The parts first, then the note of how many: a reader never finds a count for parts not yet written.)
    void Promise.all(parts.map((p, i) => writer(`${slot}/parts/${i}`)?.write({ text: p }) ?? Promise.resolve(false)))
      .then((ok) => {
        if (!ok.every(Boolean)) return;
        saveWritten = text;
        return writer(slot)?.write({ updatedAt: at, parts: parts.length, chars: text.length, version, where: src.where, ...place });
      })
      .catch(() => undefined)
      .finally(() => {
        savesBusy = false;
      });
  };

  /** The newest copy kept from this kind of place (an app that forgets has a new browser id each time). */
  const findCopy = async (): Promise<KeptCopy | null> => {
    const { docs } = await database.collection('saves').get();
    const newest = docs
      .map((d) => ({ id: d.id, data: d.data() ?? {} }))
      .filter((d) => d.id !== src.lives.browser() && d.data.where === src.where && typeof d.data.updatedAt === 'string' && Number.isInteger(d.data.parts))
      .sort((a, b) => (String(a.data.updatedAt) < String(b.data.updatedAt) ? 1 : -1))[0];
    if (!newest) return null;
    const n = Number(newest.data.parts);
    if (n < 1 || n > 40) return null;
    const parts = await Promise.all(Array.from({ length: n }, (_, i) => database.doc(`saves/${newest.id}/parts/${i}`).get()));
    const text = parts.map((p) => String(p.data()?.text ?? '')).join('');
    // (Parts from two different moments don't add up to what the note says.)
    if (typeof newest.data.chars === 'number' && newest.data.chars !== text.length) return null;
    const open = newest.data.open && typeof newest.data.open === 'object' ? Object.fromEntries(Object.entries(newest.data.open as object).filter(([, id]) => typeof id === 'string')) : {};
    const found = await Promise.all((Object.values(open) as string[]).map(async (id) => (await database.doc(`lives/${player}/life/${id}`).get()).data()));
    const records = found.flatMap((r: unknown) => (isRecord(r) ? [structuredClone(r)] : []));
    return { text, updatedAt: String(newest.data.updatedAt), browser: newest.id, room: typeof newest.data.room === 'string' ? newest.data.room : null, open: open as Record<string, string>, records };
  };
  // Nothing is sent while it looks (10 s at most): the newborn the page opened with must not be written down first.
  let looking = owner && src.forgot && sending();

  let busy = false;
  const flush = (): void => {
    const s = src.state();
    if (!s || busy || looking || !sending()) return;
    busy = true;
    const at = new Date().toISOString();
    void sendLives(at)
      .catch(() => undefined)
      .finally(() => {
        busy = false;
      });
    if (!owner) return;
    try {
      sendOwn(s, at);
    } catch {
      // (What can't be made this time waits for the next.)
    }
  };

  // Never on load: what the owner's own copy holds now counts as already there.
  const baseline = (): void => {
    const s = src.state();
    if (!s) {
      setTimeout(baseline, 500);
      return;
    }
    for (const c of s.critters) {
      const id = src.lives.idOf(c.id);
      const doc = id ? reportDoc(s, c.id, src.nameOf(s, c.id), '') : null;
      if (doc) written.set(`reports/${id}`, keyOf(doc));
    }
    try {
      saveWritten = src.saveText();
    } catch {
      saveWritten = '';
    }
  };
  if (owner) baseline();
  setInterval(flush, EVERY_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush();
  });
  tell();
  if (looking) {
    // (A slow answer stops holding the sending up, and is still offered when it comes.)
    setTimeout(() => {
      looking = false;
    }, 10_000);
    void findCopy()
      .catch(() => null)
      .then((copy) => {
        looking = false;
        if (copy) src.onCopy(copy);
      })
      .catch(() => undefined);
  }
  return { flush, chosen: () => { tell(); flush(); } };
}
