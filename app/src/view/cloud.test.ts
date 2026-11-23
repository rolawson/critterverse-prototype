// What the published page sends (11/22; a record per critter life since 11/23), against a stand-in database that keeps the
// rules the page is published with. The real one is only on claude.ai: nothing here has been run against it.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSim, run, serialize, step } from '../core/sim.ts';
import { noDeath, teachNoun, ticks } from '../core/testkit.ts';
import type { SimState } from '../core/index.ts';
import { DB_RULES, reportDoc, splitSave, startCloud } from './cloud.ts';
import type { Cloud, CloudStatus } from './cloud.ts';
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
  return {
    doc(path: string) {
      if (path.split('/').length % 2 !== 0) throw new TypeError(`not a document path: ${path}`);
      return {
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
  cloud: Cloud | null;
  log: string[];
  choose: (v: boolean) => void;
  run: (sec: number) => void;
}

async function page(docs: Docs, uid: string | null, level: Level, choice: boolean | null, seed = 1): Promise<Page> {
  const log: string[] = [];
  const db = standIn(docs, uid ?? 'nobody', level, log);
  vi.stubGlobal('window', { claude: { use: async (n: string) => (n === 'db' ? db : n === 'user' ? { id: async () => uid, isOwner: async () => level === 'owner' } : null) } });
  const s = createSim(seed, noDeath(), 'full');
  const lives = new Lives({ get: () => null, set: () => undefined }, { build: 'abc' });
  const p: Page = { lives, s, status: [], cloud: null, log, choose: () => undefined, run: (sec) => { for (let i = 0; i < sec * 10; i++) lives.frame(s, step(s, [])); } };
  let chosen = choice;
  p.run(2);
  p.cloud = await startCloud({ state: () => p.s, saveText: () => serialize(p.s), nameOf: () => 'Mo', lives, build: 'abc', where: 'iPhone app', choice: () => chosen, onStatus: (st) => p.status.push(st) });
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
    expect(await startCloud({ state: () => null, saveText: () => '', nameOf: () => '', lives, build: 'x', where: 'x', choice: () => true, onStatus: (st) => status.push(st) })).toBeNull();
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
    expect([...docs.keys()].sort()).toEqual([`lives/u_rob`, `lives/u_rob/life/${id}`, `reports/${id}`, `saves/${p.lives.browser()}`, `saves/${p.lives.browser()}/parts/0`].sort());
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
      expect(docs.get(`saves/${p.lives.browser()}/parts/0`)!.text).toBe(serialize(p.s));
    }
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
