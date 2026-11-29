// The shared sound tweaks (pass SQ), against a small stand-in for window.claude that keeps the page's DB_RULES for `sound`.
// The real database is only on claude.ai: nothing here has been run against it.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { DB_RULES } from './cloud.ts';
import { HARM_DOC } from './harmshare.ts';
import { SOUND_DOC, SOUND_LOCAL_KEY, SOUND_WHERE, newestSet, readLocalTweaks, readSharedTweaks, saveLocalTweaks, startSharedTweaks } from './soundshare.ts';
import type { SoundKind, SoundStore } from './soundshare.ts';
import type { TweakSet } from '../sound/tweaks.ts';

const settle = async (): Promise<void> => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

function memStore(init: Record<string, string> = {}): SoundStore & { m: Map<string, string> } {
  const m = new Map(Object.entries(init));
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}
const kept = (set: TweakSet): Record<string, string> => ({ [SOUND_LOCAL_KEY]: JSON.stringify(set) });

type Level = 'view' | 'interact' | 'admin' | 'owner';
const rank: Record<Level, number> = { view: 0, interact: 1, admin: 2, owner: 3 };

/** A database holding `docs`, with the nearest DB_RULES rule at or above a path deciding. `slow` holds each write until let go. */
function claude(docs: Map<string, Record<string, unknown>>, level: Level, opts: { slow?: (() => void)[]; writes?: Record<string, unknown>[] } = {}) {
  const rule = (path: string) => {
    let best: { len: number; read: string; write: string } = { len: -1, read: 'view', write: 'interact' };
    for (const r of DB_RULES.rules) {
      if (r.path !== '' && path !== r.path && !path.startsWith(`${r.path}/`)) continue;
      if (r.path.length > best.len) best = { len: r.path.length, read: r.read, write: r.write };
    }
    return best;
  };
  const db = {
    doc: (path: string) => ({
      get: async () => ({ exists: docs.has(path) && rank[level] >= rank[rule(path).read as Level], data: () => docs.get(path) }),
      set: async (data: Record<string, unknown>) => {
        if (opts.slow) await new Promise<void>((go) => opts.slow!.push(go));
        if (rank[level] < rank[rule(path).write as Level]) throw { code: 'not_granted' };
        opts.writes?.push(JSON.parse(JSON.stringify(data)));
        docs.set(path, JSON.parse(JSON.stringify(data)));
      },
    }),
  };
  const user = { isOwner: async () => level === 'owner', canEdit: async () => rank[level] >= rank.admin };
  vi.stubGlobal('window', { claude: { use: async (n: string) => (n === 'db' ? db : n === 'user' ? user : null) } });
}

async function open(store: SoundStore) {
  const applied: TweakSet[] = [];
  const kinds: SoundKind[] = [];
  const share = await startSharedTweaks({ store, apply: (t) => applied.push(t), onKind: (k) => kinds.push(k) });
  await settle();
  return { share, applied, kinds };
}

describe('the shared sound tweaks (SQ; Rob, 11/28: "Shared, like the dial")', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('everyone may read them, only the owner and editors may write them, clear of the play reports and the dial', () => {
    const r = DB_RULES.rules.find((x) => x.path === 'sound')!;
    expect(r).toEqual({ path: 'sound', read: 'view', write: 'admin' });
    expect(DB_RULES.rules.map((x) => x.path)).toEqual(['', 'lives', 'lives/{self}', 'dial', 'sound']);
    expect(SOUND_DOC).toBe('sound/tweaks');
    for (const other of ['lives', 'reports', 'saves', HARM_DOC]) expect(SOUND_DOC.startsWith(other)).toBe(false);
    expect(Object.keys(SOUND_WHERE)).toEqual(['none', 'own', 'shared']);
  });

  it('a browser\'s own set is kept made safe, and junk is none', () => {
    const store = memStore();
    expect(readLocalTweaks(store)).toBeNull();
    saveLocalTweaks(store, { tweaks: { squeak: { loud: 0.49 }, nope: { off: true } } as never, at: 5 });
    expect(JSON.parse(store.getItem(SOUND_LOCAL_KEY)!)).toEqual({ tweaks: { squeak: { loud: 0.5 } }, at: 5 });
    expect(readLocalTweaks(store)).toEqual({ tweaks: { squeak: { loud: 0.5 } }, at: 5 });
    for (const junk of ['{', 'null', '7', '{"tweaks":3}']) expect(readLocalTweaks(memStore({ [SOUND_LOCAL_KEY]: junk }))?.tweaks ?? {}).toEqual({});
    expect(readLocalTweaks(memStore({ [SOUND_LOCAL_KEY]: '{"tweaks":{"bounce":{"off":true}}}' }))).toEqual({ tweaks: { bounce: { off: true } }, at: 0 });
    expect(readSharedTweaks({ tweaks: { bounce: { off: true } } })).toBeNull();
    expect(readSharedTweaks({ tweaks: { bounce: { off: true }, fountain: { gap: 3 } }, at: 9 })).toEqual({ tweaks: { bounce: { off: true } }, at: 9 });
    expect(readSharedTweaks(undefined)).toBeNull();
  });

  it('with no database: nothing is read or written, the browser\'s own set stands', async () => {
    vi.stubGlobal('window', {});
    const store = memStore(kept({ tweaks: { squeak: { off: true } }, at: 10 }));
    const { share, applied, kinds } = await open(store);
    expect(share).toBeNull();
    expect(applied).toEqual([]);
    expect(kinds).toEqual(['none']);
    expect(readLocalTweaks(store)).toEqual({ tweaks: { squeak: { off: true } }, at: 10 });
  });

  it('the owner\'s change writes the shared document; a viewer\'s stays in their browser', async () => {
    const docs = new Map<string, Record<string, unknown>>();
    claude(docs, 'owner');
    const own = await open(memStore());
    expect(own.kinds).toEqual(['shared']);
    own.share!.changed({ tweaks: { 'fan-hum': { loud: 0.5 } }, at: 5000 });
    await settle();
    expect(docs.get(SOUND_DOC)).toEqual({ tweaks: { 'fan-hum': { loud: 0.5 } }, at: 5000, updatedAt: new Date(5000).toISOString() });

    claude(docs, 'interact');
    const store = memStore();
    const guest = await open(store);
    expect(guest.kinds).toEqual(['own']);
    expect(guest.applied).toEqual([{ tweaks: { 'fan-hum': { loud: 0.5 } }, at: 5000 }]);
    expect(readLocalTweaks(store)).toEqual({ tweaks: { 'fan-hum': { loud: 0.5 } }, at: 5000 });
    guest.share!.changed({ tweaks: { 'fan-hum': { off: true } }, at: 6000 });
    await settle();
    expect(docs.get(SOUND_DOC)).toMatchObject({ at: 5000 });
  });

  it('one write at a time; only the latest of those waiting is written; a refusal says own', async () => {
    const docs = new Map<string, Record<string, unknown>>();
    const slow: (() => void)[] = [];
    const writes: Record<string, unknown>[] = [];
    claude(docs, 'owner', { slow, writes });
    const kinds: SoundKind[] = [];
    const share = (await startSharedTweaks({ store: memStore(), apply: () => {}, onKind: (k) => kinds.push(k) }))!;
    share.changed({ tweaks: { squeak: { loud: 0.7 } }, at: 1 });
    await settle();
    share.changed({ tweaks: { squeak: { loud: 0.5 } }, at: 2 });
    share.changed({ tweaks: { squeak: { loud: 0.35 } }, at: 3 });
    expect(slow).toHaveLength(1);
    slow.shift()!();
    await settle();
    expect(slow).toHaveLength(1);
    slow.shift()!();
    await settle();
    expect(writes.map((w) => w.at)).toEqual([1, 3]);

    // A write the database refuses: this viewer's changes stay here from then on.
    const db = { doc: () => ({ get: async () => ({ exists: false, data: () => undefined }), set: async () => Promise.reject(new Error('no')) }) };
    vi.stubGlobal('window', { claude: { use: async (n: string) => (n === 'db' ? db : n === 'user' ? { isOwner: async () => true } : null) } });
    const k2: SoundKind[] = [];
    const s2 = (await startSharedTweaks({ store: memStore(), apply: () => {}, onKind: (k) => k2.push(k) }))!;
    s2.changed({ tweaks: { squeak: { off: true } }, at: 4 });
    await settle();
    expect(k2).toEqual(['shared', 'own']);
    // (And it tries no more.)
    s2.changed({ tweaks: {}, at: 5 });
    await settle();
    expect(k2).toEqual(['shared', 'own']);
  });

  it('newest wins, both ways', async () => {
    const a = { tweaks: { squeak: { off: true as const } }, at: 2 };
    const b = { tweaks: { bounce: { gap: 3 } }, at: 1 };
    expect(newestSet(a, b)).toBe(a);
    expect(newestSet(b, a)).toBe(a);
    expect(newestSet(null, b)).toBe(b);
    expect(newestSet(a, { ...a })).toBe(a);

    const docs = new Map<string, Record<string, unknown>>([[SOUND_DOC, { tweaks: { bounce: { gap: 10 } }, at: 9000 }]]);
    claude(docs, 'view');
    // The shared set is newer: it takes over this browser's.
    expect((await open(memStore(kept({ tweaks: { squeak: { off: true } }, at: 8000 })))).applied).toEqual([{ tweaks: { bounce: { gap: 10 } }, at: 9000 }]);
    // This browser's is newer: it stays.
    expect((await open(memStore(kept({ tweaks: { squeak: { off: true } }, at: 9500 })))).applied).toEqual([]);
    // A fresh browser starts at the shared set.
    expect((await open(memStore())).applied).toHaveLength(1);

    // The owner's own browser is newer than the shared one: it becomes the shared one.
    claude(docs, 'owner');
    const owner = await open(memStore(kept({ tweaks: { squeak: { loud: 0.25 } }, at: 9900 })));
    expect(owner.applied).toEqual([]);
    expect(docs.get(SOUND_DOC)).toMatchObject({ tweaks: { squeak: { loud: 0.25 } }, at: 9900 });
  });

  it('the owner\'s set with no time is shared with a time, so other devices read it', async () => {
    const docs = new Map<string, Record<string, unknown>>();
    claude(docs, 'owner');
    const store = memStore({ [SOUND_LOCAL_KEY]: '{"tweaks":{"drink":{"loud":0.5}}}' });
    await open(store);
    const doc = docs.get(SOUND_DOC)!;
    expect(doc).toMatchObject({ tweaks: { drink: { loud: 0.5 } } });
    expect(doc.at as number).toBeGreaterThan(0);
    expect(readLocalTweaks(store)?.at).toBe(doc.at);
    claude(docs, 'view');
    expect((await open(memStore())).applied).toEqual([{ tweaks: { drink: { loud: 0.5 } }, at: doc.at }]);
  });
});
