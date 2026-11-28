// What the published page sends (11/22; a record per critter life since 11/23), against a stand-in database that keeps the
// rules the page is published with. The real one is only on claude.ai: nothing here has been run against it.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSim, deserialize, run, serialize, step } from '../core/sim.ts';
import { noDeath, teachNoun, ticks } from '../core/testkit.ts';
import type { SimState } from '../core/index.ts';
import { DB_RULES, reportDoc, splitSave, startCloud } from './cloud.ts';
import type { Cloud, CloudStatus, KeptCopy } from './cloud.ts';
import { Lives } from './lives.ts';

describe('the copy for Claude (the phone\'s database)', () => {
  it('splits a save into parts that each serialize under 200 KB and join back to the save', () => {
    const s = createSim(1, noDeath(), 'full');
    run(s, ticks(30));
    const text = serialize(s).repeat(4);
    const parts = splitSave(text);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join('')).toBe(text);
    const enc = new TextEncoder();
    for (const p of parts) expect(enc.encode(JSON.stringify({ text: p })).length).toBeLessThan(200_000);
    expect(splitSave('')).toEqual(['']);
  });

  it('a report document has its name, age, alive or not, the teaching report and when, and stays well under 256 KiB', () => {
    const s = createSim(2, noDeath(), 'full');
    run(s, ticks(5));
    teachNoun(s, 'ball', 'ball');
    const doc = reportDoc(s, 0, 'Mo', '2026-11-22T12:00:00.000Z')!;
    expect(doc.name).toBe('Mo');
    expect(doc.alive).toBe(true);
    expect(doc.ageSec).toBe(Math.round(s.tick / 10));
    expect(doc.updatedAt).toBe('2026-11-22T12:00:00.000Z');
    expect((doc.words as { word: string; means: string }[]).find((w) => w.word === 'ball')?.means).toBe('the ball');
    expect(JSON.stringify(doc).length).toBeLessThan(50_000);
    expect(reportDoc(s, 1, 'Pip', '')).toBeNull();
  });
});

/** How long the stand-in takes to answer a read, ms. */
let slow = 0;
const wait = (): Promise<void> => (slow > 0 ? new Promise((done) => setTimeout(done, slow)) : Promise.resolve());

type Docs = Map<string, Record<string, unknown>>;
type Level = 'view' | 'interact' | 'owner';

/** The database, with the page's rules as the platform describes them: the nearest rule at or above a path decides. */
function standIn(docs: Docs, uid: string, level: Level, log: string[] = []) {
  const rank: Record<string, number> = { view: 0, interact: 1, admin: 2, owner: 3 };
  const mayWrite = (path: string): boolean => {
    let best: { len: number; write: string } = { len: -1, write: 'interact' };
    for (const r of DB_RULES.rules) {
      const at = r.path.replace('{self}', uid);
      if (at !== '' && path !== at && !path.startsWith(`${at}/`)) continue;
      if (at.length > best.len) best = { len: at.length, write: r.write };
    }
    return rank[level] >= rank[best.write];
  };
  const mayRead = (): boolean => level === 'owner';
  return {
    collection: (path: string) => ({
      get: async () => wait().then(() => ({ docs: [...docs].filter(([k]) => mayRead() && k.startsWith(`${path}/`) && k.split('/').length === path.split('/').length + 1).map(([k, v]) => ({ id: k.split('/').pop()!, exists: true, data: () => v })) })),
    }),
    doc(path: string) {
      if (path.split('/').length % 2 !== 0) throw new TypeError(`not a document path: ${path}`);
      return {
        get: async () => wait().then(() => ({ id: path.split('/').pop()!, exists: docs.has(path), data: () => (mayRead() ? docs.get(path) : undefined) })),
        set: async (data: Record<string, unknown>) => {
          log.push(path);
          if (!mayWrite(path)) throw { code: 'invalid_argument', message: 'no' };
          docs.set(path, JSON.parse(JSON.stringify(data)));
        },
      };
    },
  };
}

interface Page {
  lives: Lives;
  s: SimState;
  status: CloudStatus[];
  copies: KeptCopy[];
  cloud: Cloud | null;
  log: string[];
  choose: (v: boolean) => void;
  run: (sec: number) => void;
}

async function page(docs: Docs, uid: string | null, level: Level, choice: boolean | null, seed = 1, opts: { forgot?: boolean; worth?: boolean } = {}): Promise<Page> {
  const log: string[] = [];
  const db = standIn(docs, uid ?? 'nobody', level, log);
  vi.stubGlobal('window', { claude: { use: async (n: string) => (n === 'db' ? db : n === 'user' ? { id: async () => uid, isOwner: async () => level === 'owner' } : null) } });
  const s = createSim(seed, noDeath(), 'full');
  const lives = new Lives({ get: () => null, set: () => undefined }, { build: 'abc' });
  const p: Page = { lives, s, status: [], copies: [], cloud: null, log, choose: () => undefined, run: (sec) => { for (let i = 0; i < sec * 10; i++) lives.frame(s, step(s, [])); } };
  let chosen = choice;
  p.run(2);
  p.cloud = await startCloud({ state: () => p.s, saveText: () => serialize(p.s), nameOf: () => 'Mo', lives, build: 'abc', where: 'iPhone app', choice: () => chosen, onStatus: (st) => p.status.push(st), forgot: opts.forgot ?? false, onCopy: (c) => p.copies.push(c), worthKeeping: () => opts.worth ?? true });
  p.choose = (v) => {
    chosen = v;
    p.cloud?.chosen();
  };
  return p;
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 60; i++) await Promise.resolve();
};

describe('what is sent, and by whom', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout'] });
    vi.stubGlobal('document', { hidden: false, addEventListener: () => undefined });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('with no database (localhost, the tests) or no id, nothing at all', async () => {
    vi.stubGlobal('window', {});
    const status: CloudStatus[] = [];
    const lives = new Lives({ get: () => null, set: () => undefined }, { build: 'x' });
    expect(await startCloud({ state: () => null, saveText: () => '', nameOf: () => '', lives, build: 'x', where: 'x', choice: () => true, onStatus: (st) => status.push(st), forgot: true, onCopy: () => undefined, worthKeeping: () => true })).toBeNull();
    expect(status).toEqual(['none']);
    const docs: Docs = new Map();
    const p = await page(docs, null, 'interact', true);
    expect(p.cloud).toBeNull();
    expect(docs.size).toBe(0);
  });

  it('a player who has not been asked, or said no, sends nothing; one who says yes sends lives only', async () => {
    const docs: Docs = new Map();
    const p = await page(docs, 'u_1', 'interact', null);
    expect(p.status).toEqual(['ask']);
    vi.advanceTimersByTime(180_000);
    await settle();
    expect(p.log).toEqual([]);
    p.choose(false);
    await settle();
    expect(p.status.at(-1)).toBe('off');
    expect(p.log).toEqual([]);
    p.choose(true);
    await settle();
    expect(p.status.at(-1)).toBe('on');
    expect([...docs.keys()]).toEqual(['lives/u_1', `lives/u_1/life/${p.lives.idOf(0)}`]);
    p.run(30);
    vi.advanceTimersByTime(60_000);
    await settle();
    expect(docs.get(`lives/u_1/life/${p.lives.idOf(0)}`)!.ageSec).toBe(32);
    // Nothing new, nothing written.
    const n = p.log.length;
    vi.advanceTimersByTime(300_000);
    await settle();
    expect(p.log.length).toBe(n);
    // Switched off again, it stops.
    p.choose(false);
    p.run(30);
    vi.advanceTimersByTime(300_000);
    await settle();
    expect(p.log.length).toBe(n);
  });

  it('two players, and a critter after another, never write over each other', async () => {
    const docs: Docs = new Map();
    const a = await page(docs, 'u_a', 'interact', true, 1);
    const b = await page(docs, 'u_b', 'interact', true, 2);
    for (const p of [a, b]) p.cloud!.flush();
    await settle();
    a.lives.roomGone('new pet');
    a.s = createSim(9, noDeath(), 'full');
    for (let i = 0; i < 50; i++) a.lives.frame(a.s, step(a.s, []));
    a.cloud!.flush();
    await settle();
    const lives = [...docs.keys()].filter((k) => k.includes('/life/'));
    expect(lives.filter((k) => k.startsWith('lives/u_a/')).length).toBe(2);
    expect(lives.filter((k) => k.startsWith('lives/u_b/')).length).toBe(1);
    expect(lives.filter((k) => docs.get(k)!.ended === 'new pet').length).toBe(1);
  });

  it('the owner is on without asking, and only the owner sends the teaching report and the save', async () => {
    const docs: Docs = new Map();
    const p = await page(docs, 'u_rob', 'owner', null);
    expect(p.status).toEqual(['on']);
    teachNoun(p.s, 'ball', 'ball');
    p.run(5);
    vi.advanceTimersByTime(60_000);
    await settle();
    const id = p.lives.idOf(0);
    // (GA, GB: a save is in as many parts as it needs; since the Garden's new sights, a one-critter save is two.)
    const parts = splitSave(serialize(p.s)).map((_, i) => `saves/${p.lives.browser()}/parts/${i}`);
    expect(parts.length).toBeGreaterThanOrEqual(1);
    expect([...docs.keys()].sort()).toEqual([`lives/u_rob`, `lives/u_rob/life/${id}`, `reports/${id}`, `saves/${p.lives.browser()}`, ...parts].sort());
    const off = await page(new Map(), 'u_rob', 'owner', false);
    expect(off.status).toEqual(['off']);
  });

  it('the owner\'s saves from two browsers don\'t share a slot, and each says where it came from', async () => {
    const docs: Docs = new Map();
    const app = await page(docs, 'u_rob', 'owner', null, 1);
    const safari = await page(docs, 'u_rob', 'owner', null, 2);
    app.run(5);
    safari.run(5);
    vi.advanceTimersByTime(60_000);
    await settle();
    expect(app.lives.browser()).not.toBe(safari.lives.browser());
    for (const p of [app, safari]) {
      expect(docs.get(`saves/${p.lives.browser()}`)!.where).toBe('iPhone app');
      // (Its parts, joined, are the save: GA, GB, more than one since the Garden's new sights.)
      const n = splitSave(serialize(p.s)).length;
      expect(Array.from({ length: n }, (_, i) => docs.get(`saves/${p.lives.browser()}/parts/${i}`)!.text).join('')).toBe(serialize(p.s));
    }
  });

  it('an app that forgets: the newest copy from the same kind of place is found, with its records, and they carry on', async () => {
    const docs: Docs = new Map();
    const before = await page(docs, 'u_rob', 'owner', null, 3);
    before.run(60);
    vi.advanceTimersByTime(60_000);
    await settle();
    const life = before.lives.idOf(0)!;
    // (An older one, and a newer one from somewhere else, aren't taken.)
    docs.set('saves/older', { ...docs.get(`saves/${before.lives.browser()}`)!, updatedAt: '2020-01-01T00:00:00Z' });
    docs.set('saves/elsewhere', { ...docs.get(`saves/${before.lives.browser()}`)!, updatedAt: '2990-01-01T00:00:00Z', where: 'iPhone Safari' });

    const after = await page(docs, 'u_rob', 'owner', null, 8, { forgot: true });
    expect(after.lives.browser()).not.toBe(before.lives.browser());
    await settle();
    expect(after.copies.length).toBe(1);
    const copy = after.copies[0];
    expect(copy.text).toBe(serialize(before.s));
    expect(copy.records.map((r) => r.id)).toEqual([life]);
    // What the page does with it: the room is loaded, and the newborn's record is gone.
    after.s = deserialize(copy.text);
    const age = before.lives.all()[0].ageSec;
    after.lives.rejoin({ browser: copy.browser, room: copy.room, open: copy.open, records: copy.records, tick: after.s.tick });
    for (let i = 0; i < 100; i++) after.lives.frame(after.s, step(after.s, []));
    expect(after.lives.all().length).toBe(1);
    expect(after.lives.idOf(0)).toBe(life);
    expect(Math.round(after.lives.all()[0].ageSec - Math.round(age))).toBe(10);
    expect(after.lives.all()[0].midLife).toBe(false);
    expect(after.lives.browser()).toBe(before.lives.browser());
    vi.advanceTimersByTime(60_000);
    await settle();
    // The same slot and the same record go on: nothing new was made.
    expect([...docs.keys()].filter((k) => k.includes('/life/'))).toEqual([`lives/u_rob/life/${life}`]);
    // (In as many parts as it takes: a save this old is over one part's length.)
    const parts = [...docs.keys()].filter((k) => k.startsWith(`saves/${before.lives.browser()}/parts/`)).sort();
    expect(parts.map((k) => docs.get(k)!.text).join('')).toBe(serialize(after.s));
  });

  it('nothing is sent while it looks, and an untouched newborn never stands in for a kept game', async () => {
    const docs: Docs = new Map();
    const p = await page(docs, 'u_rob', 'owner', null, 1, { forgot: true, worth: false });
    p.cloud!.flush();
    expect(p.log).toEqual([]);
    await settle();
    expect(p.copies).toEqual([]);
    p.run(5);
    vi.advanceTimersByTime(60_000);
    await settle();
    expect([...docs.keys()].some((k) => k.startsWith('saves/'))).toBe(false);
    expect([...docs.keys()].some((k) => k.startsWith('lives/'))).toBe(true);
  });

  it('a slow answer holds the sending up for 10 s at most, and is still offered when it comes', async () => {
    const docs: Docs = new Map();
    const before = await page(docs, 'u_rob', 'owner', null, 3);
    before.run(5);
    vi.advanceTimersByTime(60_000);
    await settle();
    slow = 15_000;
    const after = await page(docs, 'u_rob', 'owner', null, 8, { forgot: true, worth: false });
    after.run(5);
    vi.advanceTimersByTime(11_000);
    await settle();
    expect(after.copies.length).toBe(0);
    after.cloud!.flush();
    await settle();
    expect(after.log.length).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) {
      vi.advanceTimersByTime(15_000);
      await settle();
    }
    slow = 0;
    expect(after.copies.length).toBe(1);
  });

  it('a copy whose parts don\'t add up is not offered; nor is one to anybody but the owner, or where there was a save', async () => {
    const docs: Docs = new Map();
    const before = await page(docs, 'u_rob', 'owner', null, 3);
    before.run(5);
    vi.advanceTimersByTime(60_000);
    await settle();
    const other = await page(docs, 'u_1', 'interact', true, 8, { forgot: true });
    const kept = await page(docs, 'u_rob', 'owner', null, 8, { forgot: false });
    await settle();
    expect([other.copies, kept.copies]).toEqual([[], []]);
    docs.set(`saves/${before.lives.browser()}/parts/0`, { text: 'cut short' });
    const broken = await page(docs, 'u_rob', 'owner', null, 8, { forgot: true });
    await settle();
    expect(broken.copies).toEqual([]);
  });

  it('a database that refuses is tried once, and then not again that visit', async () => {
    const docs: Docs = new Map();
    const p = await page(docs, 'u_1', 'view', true);
    p.cloud!.flush();
    await settle();
    expect(p.status.at(-1)).toBe('refused');
    expect(p.log.length).toBe(1);
    p.run(60);
    vi.advanceTimersByTime(600_000);
    await settle();
    expect(p.log.length).toBe(1);
    expect(docs.size).toBe(0);
  });

  it('a write that fails for a moment is tried again', async () => {
    const docs: Docs = new Map();
    const p = await page(docs, 'u_1', 'interact', true);
    const real = Map.prototype.set;
    let fail = true;
    docs.set = function (k, v) {
      if (fail) throw { code: 'unavailable', message: 'later' };
      return real.call(this, k, v) as Docs;
    };
    p.cloud!.flush();
    await settle();
    expect(docs.size).toBe(0);
    fail = false;
    vi.advanceTimersByTime(60_000);
    await settle();
    expect(docs.size).toBe(2);
    expect(p.status.at(-1)).toBe('on');
  });

  it('the rules let nobody but the owner read or write outside their own lives', () => {
    const tries = async (uid: string, level: Level, path: string): Promise<boolean> =>
      standIn(new Map(), uid, level).doc(path).set({}).then(() => true, () => false);
    return Promise.all([
      tries('u_1', 'interact', 'lives/u_1/life/x'),
      tries('u_1', 'interact', 'lives/u_2/life/x'),
      tries('u_1', 'interact', 'saves/x'),
      tries('u_1', 'interact', 'reports/x'),
      tries('u_1', 'view', 'lives/u_1'),
      tries('u_rob', 'owner', 'saves/x'),
    ]).then((r) => expect(r).toEqual([true, false, false, false, false, true]));
  });
});
