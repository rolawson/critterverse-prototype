// The teaching report and a copy of the save, for Claude to read from Rob's phone (11/22). Rob plays on his iPhone in a
// private claude.ai Artifact (the built page). There the page can keep data in the artifact's own database, which
// Claude can read: one small document per critter, `reports/<critter id>` (its teaching report, name, age, alive or
// not), and the save, split into parts under 200 KB (`saves/latest` says how many; `saves/latest/parts/<i>` holds each).
//
// Anywhere else (localhost, the tests, a page with no database) `window.claude.use('db')` is missing or gives null, and
// this does nothing at all. It writes at most once a minute, only what changed since the last write (or since the page
// loaded: never on load), and when the page is hidden. One write at a time per document; every error is caught and
// ignored, so the game never notices.

import type { SimState } from '../core/index.ts';
import { TICK_HZ, teachingReport } from '../core/index.ts';
import { describeMeaning } from './panel.ts';

/** The few calls this uses of the artifact's database (its full contract is the platform's db.d.ts). */
interface DocRef {
  set(data: Record<string, unknown>): Promise<void>;
}
interface Db {
  doc(path: string): DocRef;
}

/** A document is at most 256 KiB; each save part stays under this many bytes, serialized. */
const PART_BYTES = 200_000;
/** At most one round of writes a minute. */
const EVERY_MS = 60_000;

export interface CloudSource {
  /** The room now, or null before the first frame. */
  state: () => SimState | null;
  /** The save, as the page keeps it. */
  saveText: () => string;
  /** What the page calls this critter. */
  nameOf: (s: SimState, id: number) => string;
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

/** Writes one document at a time: a newer body waits for the one in flight, and only the latest is written. */
class Writer {
  private busy = false;
  private next: Record<string, unknown> | null = null;
  private readonly ref: DocRef;
  constructor(ref: DocRef) {
    this.ref = ref;
  }
  write(data: Record<string, unknown>): Promise<boolean> {
    if (this.busy) {
      this.next = data;
      return Promise.resolve(false);
    }
    this.busy = true;
    return this.ref
      .set(data)
      .then(() => true)
      .catch(() => false)
      .finally(() => {
        this.busy = false;
        const queued = this.next;
        this.next = null;
        if (queued) void this.write(queued);
      });
  }
}

/** What a document says, without its time: a write happens only when this changes. */
function keyOf(data: Record<string, unknown>): string {
  const { updatedAt: _, ...rest } = data;
  return JSON.stringify(rest);
}

/**
 * Start writing, if this page has a database (the phone's Artifact). Resolves once it knows; safe to call anywhere.
 * Returns whether it is writing.
 */
export async function startCloud(src: CloudSource): Promise<boolean> {
  let db: Db | null = null;
  try {
    db = ((await (window as { claude?: { use?: (name: string) => Promise<unknown> } }).claude?.use?.('db')) as Db | null | undefined) ?? null;
  } catch {
    db = null;
  }
  if (!db || typeof db.doc !== 'function') return false;
  const database = db;
  const writers = new Map<string, Writer>();
  const writer = (path: string): Writer | null => {
    let w = writers.get(path);
    if (!w) {
      try {
        w = new Writer(database.doc(path));
      } catch {
        return null;
      }
      writers.set(path, w);
    }
    return w;
  };
  /** What was last written (or was there when the page loaded), by document. */
  const written = new Map<string, string>();
  let saveWritten = '';
  let savesBusy = false;

  const reports = (s: SimState, at: string): [string, Record<string, unknown>][] => {
    const out: [string, Record<string, unknown>][] = [];
    for (const c of s.critters) {
      const doc = reportDoc(s, c.id, src.nameOf(s, c.id), at);
      if (doc) out.push([`reports/${c.id}`, doc]);
    }
    return out;
  };

  // Never on load: what is there now counts as written.
  const baseline = (): void => {
    const s = src.state();
    if (!s) return;
    for (const [path, doc] of reports(s, '')) written.set(path, keyOf(doc));
    try {
      saveWritten = src.saveText();
    } catch {
      saveWritten = '';
    }
  };

  const flush = (): void => {
    const s = src.state();
    if (!s) return;
    const at = new Date().toISOString();
    try {
      for (const [path, doc] of reports(s, at)) {
        const key = keyOf(doc);
        if (written.get(path) === key) continue;
        const w = writer(path);
        if (!w) continue;
        // (Counted as written once it is: a failed write is tried again next time.)
        void w.write(doc).then((ok) => {
          if (ok) written.set(path, key);
        });
      }
    } catch {
      // (A report that can't be made this time waits for the next.)
    }
    if (savesBusy) return;
    let text = '';
    try {
      text = src.saveText();
    } catch {
      return;
    }
    if (!text || text === saveWritten) return;
    const parts = splitSave(text);
    const version = (s as { version: number }).version;
    savesBusy = true;
    // (The parts first, then the note of how many: a reader never finds a count for parts not yet written.)
    void Promise.all(parts.map((p, i) => writer(`saves/latest/parts/${i}`)?.write({ text: p }) ?? Promise.resolve(false)))
      .then((ok) => {
        if (!ok.every(Boolean)) return;
        saveWritten = text;
        return writer('saves/latest')?.write({ updatedAt: at, parts: parts.length, version });
      })
      .catch(() => undefined)
      .finally(() => {
        savesBusy = false;
      });
  };

  // The first frame may not have come yet: the baseline is taken once it has.
  const waitForState = (): void => {
    if (src.state()) baseline();
    else setTimeout(waitForState, 500);
  };
  waitForState();
  setInterval(() => {
    try {
      flush();
    } catch {
      // (Ignored: the game goes on.)
    }
  }, EVERY_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    try {
      flush();
    } catch {
      // (Ignored.)
    }
  });
  return true;
}
