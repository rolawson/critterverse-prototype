// FD (Rob, 11/23): bread goes stale, cold bread more slowly; the fruit and the flower heal every ailment a little over time,
// at any temperature; hot bread makes it happier.

import { describe, expect, it } from 'vitest';
import { BODY_FEELS, CLASSES, DRIVES, TICK_HZ, VERBS } from './types.ts';
import type { Critter, SimEvent, SimState, WorldObject } from './types.ts';
import { createSim, deserialize, run, serialize, step } from './sim.ts';
import { applyEffect } from './effects.ts';
import { feverPace } from './fever.ts';
import { affordanceFor } from './things/affordance.ts';
import { pressBreadBox, biteLoaf, staleLoaf, tickBread } from './things/bread.ts';
import { tickPlantCure } from './things/plant.ts';
import { setState } from './room.ts';
import { noDeath } from './testkit.ts';

const full = (seed = 1): SimState => createSim(seed, noDeath(), 'full');
const thing = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind)!;
const me0 = (s: SimState): Critter => s.critters[0];
const D = (d: string): number => (DRIVES as readonly string[]).indexOf(d);
const g0 = (s: SimState) => me0(s).genome;

/** Age only the bread, for this many seconds, at a fixed temperature. */
function age(s: SimState, loaf: WorldObject, sec: number, temp: number): SimEvent[] {
  const ev: SimEvent[] = [];
  for (let t = 0; t < sec * TICK_HZ; t++) {
    loaf.temp = temp;
    tickBread(s, ev);
  }
  return ev;
}
/** It does this to that, at once. */
function act(s: SimState, verb: (typeof VERBS)[number], o: WorldObject): SimEvent[] {
  const ev: SimEvent[] = [];
  applyEffect(s, me0(s), verb, o, affordanceFor(s, me0(s), verb, o)!, ev);
  return ev;
}
function ripeFruit(s: SimState): WorldObject {
  const o = thing(s, 'fruit');
  o.present = true;
  o.fellAt = s.tick;
  return o;
}

describe('FD: bread goes stale', () => {
  it('after its time, once, saying so; a cold loaf takes four times as long', () => {
    const s = full();
    const loaf = thing(s, 'bread');
    const sec = g0(s).world.breadStaleSec;
    expect(age(s, loaf, sec - 1, 0.5)).toEqual([]);
    expect(staleLoaf(g0(s), loaf)).toBe(false);
    expect(age(s, loaf, 5, 0.5).filter((e) => e.type === 'stale').length).toBe(1);
    expect(staleLoaf(g0(s), loaf)).toBe(true);
    const cold = full();
    const c = thing(cold, 'bread');
    age(cold, c, sec * 3.9, 0.1);
    expect(staleLoaf(g0(cold), c)).toBe(false);
    age(cold, c, sec * 0.2, 0.1);
    expect(staleLoaf(g0(cold), c)).toBe(true);
    // Hot bread ages as tepid bread does.
    const hot = full();
    age(hot, thing(hot, 'bread'), sec + 1, 0.9);
    expect(staleLoaf(g0(hot), thing(hot, 'bread'))).toBe(true);
  });

  it('not at all in the ice box switched on, as a plum; switched off, as on the floor', () => {
    const s = full();
    const loaf = thing(s, 'bread');
    const box = thing(s, 'icebox');
    step(s, [{ type: 'icebox', id: loaf.id, put: true }]);
    setState(box, 'on');
    age(s, loaf, 2000, 0.1);
    expect(staleLoaf(g0(s), loaf)).toBe(false);
    setState(box, 'off');
    age(s, loaf, g0(s).world.breadStaleSec + 1, 0.5);
    expect(staleLoaf(g0(s), loaf)).toBe(true);
  });

  it('stale, a bite only fills, less than fresh, at any warmth; and it is still the one loaf out', () => {
    const s = full();
    const loaf = thing(s, 'bread');
    const fresh = affordanceFor(s, me0(s), 'eat', loaf)!;
    loaf.agedSec = g0(s).world.breadStaleSec;
    for (const t of [0.1, 0.5, 0.9]) {
      loaf.temp = t;
      const a = affordanceFor(s, me0(s), 'eat', loaf)!;
      expect(a.drives).toEqual({ hunger: fresh.drives!.hunger! * g0(s).world.breadStaleShare });
      expect(-a.drives!.hunger!).toBeLessThan(-fresh.drives!.hunger!);
      expect(a.physical).toBe('bite');
      expect(a.sickens).toBeUndefined();
    }
    expect(pressBreadBox(s, thing(s, 'breadbox'), 'you', [])).toBe(false);
  });

  it('eaten up, the next loaf from the box is fresh', () => {
    const s = full();
    const loaf = thing(s, 'bread');
    loaf.agedSec = 10000;
    for (let i = 0; i < 3; i++) biteLoaf(s, loaf);
    expect(loaf.present).toBe(false);
    expect(pressBreadBox(s, thing(s, 'breadbox'), 'you', [])).toBe(true);
    expect(staleLoaf(g0(s), s.objects.find((o) => o.kind === 'bread' && o.present)!)).toBe(false);
  });

  it('hot bread lifts upset and boredom more than before', () => {
    const s = full();
    const loaf = thing(s, 'bread');
    const tepid = affordanceFor(s, me0(s), 'eat', loaf)!.drives!;
    loaf.temp = 0.9;
    const hot = affordanceFor(s, me0(s), 'eat', loaf)!.drives!;
    expect(tepid.distress! - hot.distress!).toBeCloseTo(0.06, 6);
    expect(hot.boredom).toBeCloseTo(-0.08, 6);
    expect(hot.hunger).toBe(tepid.hunger);
  });
});

describe('FD: the plant as a cure', () => {
  for (const what of ['fruit', 'flower'] as const) {
    it(`a ${what} eases every feeling a little, down to the floor, and only for its time`, () => {
      const s = full();
      const me = me0(s);
      const w = me.genome.world;
      const o = what === 'fruit' ? ripeFruit(s) : thing(s, 'plant');
      if (what === 'flower') setState(o, 'flower');
      me.chem.drives.fill(0.5);
      act(s, 'eat', o);
      const start = me.chem.drives.slice();
      const until = me.pet.plantCureUntil;
      expect(until - s.tick).toBe(w.plantCureSec * TICK_HZ);
      while (s.tick < until) {
        tickPlantCure(s, me, []);
        s.tick++;
      }
      for (const [i, d] of DRIVES.entries()) expect(me.chem.drives[i], d).toBeCloseTo(Math.max(Math.min(start[i], w.plantCureFloor), start[i] - w.plantCureSec * w.plantCurePerSec), 6);
      tickPlantCure(s, me, []);
      expect(me.pet.plantCureUntil).toBe(-1);
      const after = me.chem.drives.slice();
      tickPlantCure(s, me, []);
      expect(me.chem.drives).toEqual(after);
    });
  }

  it('it teaches nothing by itself (quiet), mends a low state whose feeling has eased, and hurries a fever', () => {
    const s = full();
    const me = me0(s);
    me.pet.low[D('pain')] = 1;
    me.pet.ill = true;
    me.pet.fever = 100;
    const pace = feverPace(s, me);
    act(s, 'eat', ripeFruit(s));
    expect(feverPace(s, me)).toBeCloseTo(pace * me.genome.world.plantCureFeverTimes, 6);
    const reward = me.chem.reward;
    for (let i = 0; i < 600; i++) tickPlantCure(s, me, []);
    expect(me.pet.low[D('pain')]).toBeCloseTo(1 - 600 * (me.genome.world.plantCureMends / TICK_HZ), 6);
    expect(me.chem.reward).toBe(reward);
    expect(BODY_FEELS).toContain('sick');
  });

  it('an overripe fruit does not cure, and the flower keeps its own cure while low, on top', () => {
    const s = full();
    const o = ripeFruit(s);
    setState(o, 'overripe');
    act(s, 'eat', o);
    expect(me0(s).pet.plantCureUntil).toBe(-1);
    const plant = thing(s, 'plant');
    setState(plant, 'flower');
    me0(s).chem.drives[D('fear')] = 0.8;
    me0(s).pet.low[D('fear')] = 1;
    act(s, 'eat', plant);
    expect(me0(s).pet.cureUntil).toBeGreaterThan(s.tick);
    expect(me0(s).pet.plantCureUntil).toBeGreaterThan(s.tick);
  });
});

describe('FD: saves', () => {
  it('keeps a loaf\'s age and a cure under way, and fills in a save from before', () => {
    const s = full(3);
    run(s, 50);
    act(s, 'eat', ripeFruit(s));
    const back = deserialize(serialize(s));
    expect(thing(back, 'bread').agedSec).toBeCloseTo(5, 6);
    expect(back.critters[0].pet.plantCureUntil).toBe(me0(s).pet.plantCureUntil);
    const old = JSON.parse(serialize(s));
    delete old.critters[0].pet.plantCureUntil;
    for (const o of old.objects) delete o.agedSec;
    const h = old.critters[0].genome;
    for (const k of Object.keys(h.world)) if (/^(breadStale|breadCold|plantCure)/.test(k)) delete h.world[k];
    delete h.heat.hotBreadCalm;
    delete h.heat.hotBreadFun;
    h.heat.warmBreadCalm = 0.02;
    h.heat.warmBreadFun = 0.03;
    const up = deserialize(JSON.stringify(old));
    expect(up.critters[0].pet.plantCureUntil).toBe(-1);
    expect(up.critters[0].genome.world.breadStaleSec).toBe(600);
    expect(up.critters[0].genome.heat.hotBreadFun).toBe(0.08);
    run(up, 20);
    expect(CLASSES.length).toBe(up.critters[0].brain.attentionScores.length);
  });

  it('refuses a broken age', () => {
    const raw = JSON.parse(serialize(full()));
    raw.objects.find((o: WorldObject) => o.kind === 'bread').agedSec = -1;
    expect(() => deserialize(JSON.stringify(raw))).toThrow();
  });
});
