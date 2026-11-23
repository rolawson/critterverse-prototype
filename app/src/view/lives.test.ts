// The play reports (11/23): one record per critter life, kept across reloads and never written over.

import { describe, expect, it } from 'vitest';
import { createSim, serialize, step } from '../core/sim.ts';
import { teachNoun } from '../core/testkit.ts';
import { TICK_HZ } from '../core/index.ts';
import type { Command, SimState } from '../core/index.ts';
import { Lives, MAX_LIVES, MAX_ROWS, foodOut, hashText, stampOf, whereFrom } from './lives.ts';

function memory(): { text: string | null; get: () => string | null; set: (t: string) => void } {
  const m = { text: null as string | null, get: () => m.text, set: (t: string) => void (m.text = t) };
  return m;
}

function maker(store = memory(), build = 'abc 2026-11-23') {
  let n = 0;
  return { store, lives: new Lives(store, { build, now: () => new Date(Date.UTC(2026, 10, 23)), newId: () => `id${store.text ? 'b' : 'a'}${n++}` }) };
}

/** Run the room and let the recorder watch, as the page does: a tick or more a frame. */
function play(lives: Lives, s: SimState, sec: number, commands: (tick: number) => Command[] = () => []): void {
  for (let i = 0; i < sec * TICK_HZ; i++) lives.frame(s, step(s, commands(i)));
}

/** Nobody looks after it: it dies of something well inside 40 minutes. */
function untilDead(lives: Lives, s: SimState): void {
  for (let i = 0; i < 40 * 60 && !s.critters[0].pet.dead; i++) play(lives, s, 1);
}

describe('a record of each life', () => {
  it('says how long it lived, what it died of, when it first went low and how its feelings rose', () => {
    const { lives } = maker();
    const s = createSim(3, undefined, 'classic');
    // (Kept from its food, so it starves.)
    for (const o of s.objects) o.present = false;
    untilDead(lives, s);
    expect(s.critters[0].pet.dead).toBe(true);
    const [r] = lives.all();
    expect(lives.all().length).toBe(1);
    expect(r.alive).toBe(false);
    expect(r.ended).toBe('died');
    expect(r.diedOf).toBe(r.drives[s.critters[0].pet.diedOf]);
    expect(Math.abs(r.ageSec - s.critters[0].pet.diedAt / TICK_HZ)).toBeLessThan(1);
    expect(r.midLife).toBe(false);
    expect(r.firstLow!.sec).toBeGreaterThan(0);
    expect(r.closeCalls).toBeGreaterThan(0);
    const d = r.drives.indexOf(r.diedOf!);
    expect(r.lowSec[d]).toBeGreaterThan(180);
    expect(r.curve[r.curve.length - 1][1 + d]).toBeGreaterThanOrEqual(95);
    // Nothing more is counted once it is gone.
    const age = r.ageSec;
    play(lives, s, 30);
    expect(lives.all()[0].ageSec).toBe(age);
  });

  it('a new pet gets a record of its own, and the old one stays', () => {
    const { lives } = maker();
    play(lives, createSim(1, undefined, 'full'), 20);
    const first = lives.idOf(0)!;
    lives.roomGone('new pet');
    play(lives, createSim(2, undefined, 'full'), 20);
    expect(lives.idOf(0)).not.toBe(first);
    expect(lives.all().map((r) => [r.slot, r.ended])).toEqual([[0, 'new pet'], [0, null]]);
    expect(new Set(lives.all().map((r) => r.room)).size).toBe(2);
  });

  it('a second critter, and one that replaces a dead one, each have their own, in the same room', () => {
    const { lives } = maker();
    const s = createSim(1, undefined, 'full');
    play(lives, s, 20);
    lives.frame(s, step(s, [{ type: 'add' }]));
    play(lives, s, 5);
    expect(lives.all().map((r) => [r.slot, r.midLife])).toEqual([[0, false], [1, false]]);
    const second = lives.idOf(1);
    s.critters[1].pet.dead = true;
    s.critters[1].pet.diedOf = 0;
    play(lives, s, 1);
    expect(lives.all()[1].ended).toBe('died');
    lives.frame(s, step(s, [{ type: 'add' }]));
    play(lives, s, 5);
    expect(lives.all().length).toBe(3);
    expect(lives.idOf(1)).not.toBe(second);
    expect(new Set(lives.all().map((r) => r.room)).size).toBe(1);
  });

  it('counts pats, scoldings, what it was told and what it learned, and never the words or a name', () => {
    const { lives } = maker();
    const s = createSim(2, undefined, 'full');
    play(lives, s, 1);
    play(lives, s, 60, (i) => (i % 100 === 0 ? [{ type: 'say', text: 'zorblat' }] : i % 100 === 10 ? [{ type: 'pat' }] : i === 555 ? [{ type: 'scold' }] : []));
    const r = lives.all()[0];
    expect(r.pats).toBe(6);
    expect(r.scolds).toBe(1);
    expect(r.said).toBe(6);
    expect(JSON.stringify(lives.all())).not.toContain('zorblat');
    expect(lives.reportText()).not.toContain('zorblat');
    expect(r.curve[r.curve.length - 1].length).toBe(1 + r.drives.length + 4);
  });

  it('counts a meal only when hunger fell, and the time there was nothing to eat', () => {
    const { lives } = maker();
    const s = createSim(2, undefined, 'full');
    lives.frame(s, step(s, []));
    const eat = { type: 'effect' as const, tick: s.tick, who: 0, verb: 'eat' as const, target: 'fountain' as const, note: 'x' };
    s.critters[0].chem.drives[0] = 0.8;
    lives.frame(s, []);
    // A try that does nothing (the fountain), then a bite of bread, then hunger falling with no bite.
    lives.frame(s, [eat]);
    s.critters[0].chem.drives[0] = 0.5;
    lives.frame(s, [{ ...eat, target: 'food' }]);
    s.critters[0].chem.drives[0] = 0.2;
    lives.frame(s, []);
    const r = lives.all()[0];
    expect([r.eats, r.meals]).toEqual([2, 1]);
    expect(r.noFoodSec).toBe(0);
    for (const o of s.objects) if (o.kind === 'soup') o.state = 'empty'; else if (o.kind === 'bread' || o.kind === 'fruit') o.present = false;
    expect(foodOut(s)).toBe(false);
    s.tick += 50;
    lives.frame(s, []);
    expect(r.noFoodSec).toBe(5);
  });

  it('a real critter: its meals are the bites that fed it, and its tries many more', () => {
    const { lives } = maker();
    const s = createSim(8, undefined, 'full');
    let fed = 0;
    for (let i = 0; i < 600 * TICK_HZ; i++) {
      const was = s.critters[0].chem.drives[0];
      const ev = step(s, []);
      if (ev.some((e) => e.type === 'effect' && e.verb === 'eat') && was - s.critters[0].chem.drives[0] >= 0.02) fed++;
      lives.frame(s, ev);
    }
    const r = lives.all()[0];
    expect(fed).toBeGreaterThan(5);
    expect(Math.abs(r.meals! - fed)).toBeLessThanOrEqual(1);
    expect(r.eats).toBeGreaterThan(r.meals!);
  });

  it('counts a word it learned', () => {
    const { lives } = maker();
    const s = createSim(2, undefined, 'full');
    play(lives, s, 1);
    // (testkit's own steps aren't watched: the event is handed over as a frame's would be.)
    teachNoun(s, 'ball', 'ball');
    lives.frame(s, [{ type: 'learned', tick: s.tick, who: 0, word: 'ball', shown: 'ball', kind: 'noun', name: 'ball' }]);
    expect(lives.all()[0].learned).toBe(1);
  });

  it('only watches: the game runs exactly as it does without it', () => {
    const { lives } = maker();
    const a = createSim(7, undefined, 'full');
    const b = createSim(7, undefined, 'full');
    const say = (i: number): Command[] => (i % 70 === 0 ? [{ type: 'say', text: 'ball' }] : []);
    play(lives, a, 120, say);
    for (let i = 0; i < 120 * TICK_HZ; i++) step(b, say(i));
    expect(serialize(a)).toBe(serialize(b));
  });
});

describe('kept in the browser', () => {
  it('a reload carries on with the same record, on the new build too', () => {
    const { store, lives } = maker();
    const s = createSim(4, undefined, 'full');
    play(lives, s, 40);
    lives.save();
    const again = maker(store, 'def 2026-11-24').lives;
    play(again, s, 20);
    expect(again.all().length).toBe(1);
    const r = again.all()[0];
    expect(Math.round(r.ageSec)).toBe(60);
    expect(r.builds).toEqual(['abc 2026-11-23', 'def 2026-11-24']);
    expect(r.midLife).toBe(false);
  });

  it('a save older than the records is the same pet if only just, and another one if not', () => {
    const { store, lives } = maker();
    const s = createSim(4, undefined, 'full');
    play(lives, s, 40);
    const near = structuredClone(s);
    play(lives, s, 5);
    lives.save();
    const again = maker(store).lives;
    play(again, near, 10);
    expect(again.all().length).toBe(1);
    again.save();
    const other = maker(store).lives;
    play(other, createSim(5, undefined, 'full'), 10);
    expect(other.all().map((r) => r.ended)).toEqual(['lost', null]);
  });

  it('a pet from before the records starts one mid-life, and a dead one starts none', () => {
    const s = createSim(4, undefined, 'full');
    for (let i = 0; i < 600; i++) step(s, []);
    const { lives } = maker();
    play(lives, s, 5);
    expect(lives.all()[0].midLife).toBe(true);
    expect(lives.all()[0].ageSec).toBeLessThan(6);
    const dead = createSim(4, undefined, 'full');
    dead.critters[0].pet.dead = true;
    const other = maker().lives;
    play(other, dead, 5);
    expect(other.all().length).toBe(0);
  });

  it('a broken or missing store is no trouble', () => {
    for (const text of ['', 'nope', '{"v":1}', '{"v":1,"room":"r","tick":0,"lives":[{"id":3}]}']) {
      const { lives } = maker({ text, get: () => text, set: () => undefined });
      play(lives, createSim(1, undefined, 'full'), 2);
      expect(lives.all().length).toBe(1);
    }
    const locked = new Lives({ get: () => { throw new Error('no'); }, set: () => { throw new Error('no'); } }, { build: 'x' });
    play(locked, createSim(1, undefined, 'full'), 2);
    locked.save();
    expect(locked.all().length).toBe(1);
  });

  it('stays small: the rows thin out, and the oldest lives go', () => {
    const { lives } = maker();
    const s = createSim(4, undefined, 'full');
    lives.frame(s, step(s, []));
    for (let i = 0; i < 5000; i++) {
      s.tick += 15 * TICK_HZ;
      lives.frame(s, []);
    }
    const r = lives.all()[0];
    expect(r.curve.length).toBeLessThanOrEqual(MAX_ROWS);
    expect(r.curve[0][0]).toBe(0);
    expect(JSON.stringify(r).length).toBeLessThan(12_000);
    for (let i = 0; i < MAX_LIVES + 5; i++) {
      lives.roomGone('new pet');
      lives.frame(createSim(i + 1, undefined, 'full'), []);
    }
    expect(lives.all().length).toBe(MAX_LIVES);
  });

  it('knows which records have news, and marks a sped-up one', () => {
    const { lives } = maker();
    const s = createSim(4, undefined, 'full');
    play(lives, s, 5);
    const [r] = lives.unsent();
    lives.markSent(r.id, stampOf(r));
    expect(lives.unsent()).toEqual([]);
    expect(r.odd).toBe(false);
    lives.setOdd(true);
    play(lives, s, 5);
    expect(lives.unsent().length).toBe(1);
    expect(lives.all()[0].odd).toBe(true);
  });

  it('says what it was played on, and a record from before it did is filled in by its own browser', () => {
    const store = memory();
    const s = createSim(4, undefined, 'full');
    const old = new Lives(store, { build: 'a' });
    play(old, s, 5);
    old.save();
    const id = old.browser();
    expect('where' in old.all()[0]).toBe(false);
    const now = new Lives(store, { build: 'b', where: 'iPhone app' });
    play(now, s, 5);
    expect(now.all()[0].where).toBe('iPhone app');
    // The browser's id lasts; one kept before there was one gets one, and a broken one is replaced.
    expect(now.browser()).toBe(id);
    for (const bad of [undefined, 7, 'a/b', '']) {
      const k = JSON.parse(store.text!);
      if (bad === undefined) delete k.browser;
      else k.browser = bad;
      const again = new Lives({ get: () => JSON.stringify(k), set: () => undefined }, { build: 'b' });
      expect(again.browser()).toMatch(/^[\w-]{1,40}$/);
      expect(again.all().length).toBe(1);
    }
  });

  it('tells an app from a browser, coarsely', () => {
    const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
    expect(whereFrom(`${ios} Version/26.1 Mobile/15E148 Safari/604.1`, 5)).toBe('iPhone Safari');
    expect(whereFrom(`${ios} Mobile/15E148`, 5)).toBe('iPhone app');
    expect(whereFrom(`${ios} Mobile/15E148 Claude/1.2`, 5)).toBe('iPhone app');
    expect(whereFrom(`${ios} CriOS/142.0 Mobile/15E148 Safari/604.1`, 5)).toBe('iPhone Chrome');
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
    expect(whereFrom(`${mac} Version/26.1 Safari/605.1.15`, 0)).toBe('Mac Safari');
    expect(whereFrom(`${mac} Version/26.1 Safari/605.1.15`, 5)).toBe('iPad Safari');
    expect(whereFrom(`${mac} Claude/1.0 Chrome/142.0 Electron/39 Safari/537.36`, 0)).toBe('Mac app');
    expect(whereFrom('Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 Chrome/142.0 Mobile Safari/537.36', 5)).toBe('Android app');
    expect(whereFrom('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/142.0 Safari/537.36 Edg/142.0', 0)).toBe('Windows Edge');
    expect(whereFrom('', 0)).toBe('other browser');
  });

  it('a mark for tuned numbers tells two sets apart', () => {
    expect(hashText('{"a":1}')).not.toBe(hashText('{"a":2}'));
    expect(hashText('{"a":1}')).toMatch(/^[0-9a-f]{8}$/);
  });
});
