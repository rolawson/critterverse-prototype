// The shared harm dial (pass ST), against a small stand-in for window.claude that keeps the page's DB_RULES for `dial`.
// The real database is only on claude.ai: nothing here has been run against it.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { DB_RULES } from './cloud.ts';
import { HARM_LOCAL_KEY } from './harmlocal.ts';
import { HARM_AT_KEY, HARM_DOC, newest, readLocalDial, saveLocalDial, startSharedDial } from './harmshare.ts';
import type { DialKind, DialStore } from './harmshare.ts';

const GAME = 75;
const settle = async (): Promise<void> => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

function memStore(init: Record<string, string> = {}): DialStore & { m: Map<string, string> } {
  const m = new Map(Object.entries(init));
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

type Level = 'view' | 'interact' | 'admin' | 'owner';
const rank: Record<Level, number> = { view: 0, interact: 1, admin: 2, owner: 3 };

/** A database holding `docs`, with the nearest DB_RULES rule at or above a path deciding. */
function claude(docs: Map<string, Record<string, unknown>>, level: Level) {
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
        if (rank[level] < rank[rule(path).write as Level]) throw { code: 'not_granted' };
        docs.set(path, JSON.parse(JSON.stringify(data)));
      },
    }),
  };
  const user = { isOwner: async () => level === 'owner', canEdit: async () => rank[level] >= rank.admin };
  vi.stubGlobal('window', { claude: { use: async (n: string) => (n === 'db' ? db : n === 'user' ? user : null) } });
}

async function open(store: DialStore) {
  const applied: number[] = [];
  const kinds: DialKind[] = [];
  const dial = await startSharedDial({ gamePct: GAME, store, apply: (p) => applied.push(p), onKind: (k) => kinds.push(k) });
  await settle();
  return { dial, applied, kinds };
}

describe('the shared harm dial (ST)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('everyone may read it, only the owner and editors may write it, and it is clear of the play-report paths', () => {
    const r = DB_RULES.rules.find((x) => x.path === 'dial')!;
    expect(r).toEqual({ path: 'dial', read: 'view', write: 'admin' });
    expect(HARM_DOC.split('/')).toHaveLength(2);
    for (const other of ['lives', 'reports', 'saves']) expect(HARM_DOC.startsWith(other)).toBe(false);
  });

  it('with no database, today\'s behaviour: nothing is read or written, the browser\'s own dial stands', async () => {
    vi.stubGlobal('window', {});
    const store = memStore({ [HARM_LOCAL_KEY]: '60' });
    const { dial, applied, kinds } = await open(store);
    expect(dial).toBeNull();
    expect(applied).toEqual([]);
    expect(kinds).toEqual(['none']);
    expect([...store.m]).toEqual([[HARM_LOCAL_KEY, '60']]);
    // The fold still keeps the dial as GD did: the game's own is no percent at all.
    saveLocalDial(store, GAME, GAME, 1000);
    expect(store.getItem(HARM_LOCAL_KEY)).toBeNull();
    saveLocalDial(store, 50, GAME, 2000);
    expect(store.getItem(HARM_LOCAL_KEY)).toBe('50');
  });

  it('the owner\'s change writes the shared document; a viewer\'s stays in their browser', async () => {
    const docs = new Map<string, Record<string, unknown>>();
    claude(docs, 'owner');
    const own = await open(memStore());
    expect(own.kinds).toEqual(['shared']);
    own.dial!.changed({ pct: 60, at: 5000 });
    await settle();
    expect(docs.get(HARM_DOC)).toMatchObject({ pct: 60, at: 5000 });

    claude(docs, 'interact');
    const guest = await open(memStore());
    expect(guest.kinds).toEqual(['own']);
    expect(guest.applied).toEqual([60]);
    guest.dial!.changed({ pct: 100, at: 6000 });
    await settle();
    expect(docs.get(HARM_DOC)).toMatchObject({ pct: 60, at: 5000 });
  });

  it('a fresh browser with empty storage starts at the shared value', async () => {
    const docs = new Map<string, Record<string, unknown>>([[HARM_DOC, { pct: 45, at: 9000, updatedAt: 'x' }]]);
    claude(docs, 'view');
    const store = memStore();
    const { applied, kinds } = await open(store);
    expect(applied).toEqual([45]);
    expect(kinds).toEqual(['own']);
    expect(store.m.size).toBe(0);
  });

  it('newest wins, both ways', async () => {
    expect(newest({ pct: 50, at: 2 }, { pct: 90, at: 1 })).toEqual({ pct: 50, at: 2 });
    expect(newest({ pct: 50, at: 1 }, { pct: 90, at: 2 })).toEqual({ pct: 90, at: 2 });
    expect(readLocalDial(memStore({ [HARM_AT_KEY]: '7' }), GAME)).toEqual({ pct: GAME, at: 7 });

    // The shared one is newer: it takes over this browser's.
    const docs = new Map<string, Record<string, unknown>>([[HARM_DOC, { pct: 45, at: 9000 }]]);
    claude(docs, 'view');
    expect((await open(memStore({ [HARM_LOCAL_KEY]: '100', [HARM_AT_KEY]: '8000' }))).applied).toEqual([45]);
    // This browser's is newer: it stays.
    expect((await open(memStore({ [HARM_LOCAL_KEY]: '100', [HARM_AT_KEY]: '9500' }))).applied).toEqual([]);
    // A dial kept before ST has no time: the shared one is newer.
    expect((await open(memStore({ [HARM_LOCAL_KEY]: '100' }))).applied).toEqual([45]);

    // The owner's own browser is newer than the shared one: it becomes the shared one.
    claude(docs, 'owner');
    const owner = await open(memStore({ [HARM_LOCAL_KEY]: '30', [HARM_AT_KEY]: '9900' }));
    expect(owner.applied).toEqual([]);
    expect(docs.get(HARM_DOC)).toMatchObject({ pct: 30, at: 9900 });
  });

  it('the owner\'s dial from before ST (no time) is shared with a time, so other devices read it', async () => {
    const docs = new Map<string, Record<string, unknown>>();
    claude(docs, 'owner');
    const store = memStore({ [HARM_LOCAL_KEY]: '55' });
    await open(store);
    const doc = docs.get(HARM_DOC)!;
    expect(doc).toMatchObject({ pct: 55 });
    expect(doc.at as number).toBeGreaterThan(0);
    expect(store.getItem(HARM_AT_KEY)).toBe(String(doc.at));
    // Another device, empty, starts at it.
    claude(docs, 'view');
    expect((await open(memStore())).applied).toEqual([55]);
  });
});
