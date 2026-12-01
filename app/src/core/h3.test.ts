// H3 (Rob, 11/22): the basket becomes the ice box, the fountain's water is cold, it sleeps more easily by the fountain,
// the fan bot, and the full room laid out like a house. The plan is research/critters-temperature-time.md, "H3".

import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { COLD, HOT, MIDDLE, airAt, tickBodyHeat, traitOf } from './heat.ts';
import { setState } from './room.ts';
import { canDo, createSim, deserialize, deserializeWithNotes, quietForSleep, run, serialize, step } from './sim.ts';
import { lulledAt, sleepLine } from './sleep.ts';
import { dropFruit } from './things/fruit.ts';
import { feverPace } from './fever.ts';
import { asVersion18Save, noDeath, ticks } from './testkit.ts';
import type { SimState, WorldObject } from './types.ts';
import { CLASSES, VERBS } from './types.ts';
import { AIR, FLOOR, HIGH_SHELF, LOW_SHELF, ROOMS, WALL_SPOT } from './world.ts';

const thing = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind)!;
const full = (seed = 1): SimState => createSim(seed, noDeath(defaultGenome()), 'full');
const V = (v: string): number => VERBS.indexOf(v as (typeof VERBS)[number]);
/** The critter out of the way at the far end, its feelings low, so nothing but the test moves things. */
function still(s: SimState): void {
  for (const c of s.critters) {
    c.pet.x = 335;
    c.chem.drives.fill(0.1);
    // (GF step C: long enough for the fruit's longer ripening.)
    c.brain.redecideAt = s.tick + ticks(3000);
  }
}

describe('H3: the ice box (the basket and the ice box are one thing: Rob, 11/22)', () => {
  it('is the basket\'s place and class, starts off, holds 3 and refuses a fourth; each thing has its own way out, to the floor beside it', () => {
    const s = full(1);
    const box = thing(s, 'icebox');
    expect(box.on).toBe(LOW_SHELF);
    expect(box.state).toBe('off');
    expect(CLASSES[box.cls]).toBe('ice box');
    const g = s.critters[0].genome;
    expect(g.world.iceboxHolds).toBe(3);
    const four = ['ball', 'doll', 'jack', 'urn'].map((k) => thing(s, k));
    for (const o of four) step(s, [{ type: 'icebox', id: o.id, put: true }]);
    expect(s.icebox).toEqual(four.slice(0, 3).map((o) => o.id));
    expect(four[3].present).toBe(true);
    // (Any of them, not only the last: each has its own button.)
    step(s, [{ type: 'icebox', id: four[1].id, put: false }]);
    expect(four[1].present).toBe(true);
    expect(four[1].on).toBe(FLOOR);
    expect(four[1].x).toBe(box.x - g.world.breadOutSide);
    expect(s.icebox).toEqual([four[0].id, four[2].id]);
  });

  it('takes the soup bowl too, not a lit candle; switched on, kept soup and water are cold in about 30 s, from hot', () => {
    const s = full(2);
    still(s);
    const box = thing(s, 'icebox');
    const soup = thing(s, 'soup');
    const urn = thing(s, 'urn');
    soup.temp = 0.9;
    urn.temp = 0.9;
    step(s, [{ type: 'icebox', id: soup.id, put: true }, { type: 'icebox', id: urn.id, put: true }]);
    expect(s.icebox).toEqual([soup.id, urn.id]);
    const candle = thing(s, 'candle');
    setState(candle, 'lit');
    step(s, [{ type: 'icebox', id: candle.id, put: true }]);
    expect(candle.present).toBe(true);
    step(s, [{ type: 'toggle', id: box.id }]);
    expect(box.state).toBe('on');
    run(s, ticks(25));
    expect(traitOf(s, { ...soup, present: true })).not.toBe(COLD);
    run(s, ticks(10));
    // (Cold: past the band's cold edge, about 30 s from hot.)
    expect(soup.temp!).toBeLessThan(1 / 3);
    expect(urn.temp!).toBeLessThan(1 / 3);
    // Taken out, cold soup is cold to it, and drifts back toward the room.
    step(s, [{ type: 'icebox', id: soup.id, put: false }]);
    expect(traitOf(s, soup)).toBe(COLD);
  });

  it('switched off, it only keeps things: what is in it goes to the room\'s warmth', () => {
    const s = full(3);
    still(s);
    const soup = thing(s, 'soup');
    soup.temp = 0.9;
    step(s, [{ type: 'icebox', id: soup.id, put: true }]);
    run(s, ticks(120));
    expect(soup.temp!).toBeGreaterThan(MIDDLE);
    expect(soup.temp!).toBeLessThan(0.9);
  });

  it('on, a kept fruit neither ripens nor spoils, and carries on where it left off once out; off, it ripens as on the floor', () => {
    const s = full(4);
    still(s);
    const w = s.critters[0].genome.world;
    const plant = thing(s, 'plant');
    setState(plant, 'flower');
    dropFruit(s, plant, 1, []);
    const f = s.objects.find((o) => o.kind === 'fruit' && o.present)!;
    run(s, ticks(30));
    const box = thing(s, 'icebox');
    step(s, [{ type: 'toggle', id: box.id }, { type: 'icebox', id: f.id, put: true }]);
    const age = (): number => (s.tick - f.fellAt!) / 10;
    const kept = age();
    run(s, ticks(w.fruitRipeSec + w.fruitRotSec + 60));
    expect(f.state).toBe('ripe');
    expect(f.fellAt).toBeDefined();
    expect(age()).toBeCloseTo(kept, 0);
    step(s, [{ type: 'icebox', id: f.id, put: false }]);
    still(s);
    // (HT: first its grace, as long as it was in, up to ten minutes: it doesn't age meanwhile.)
    const grace = (f.graceUntil! - s.tick) / 10;
    expect(grace).toBeGreaterThan(0);
    expect(grace).toBeLessThanOrEqual(600);
    run(s, ticks(grace));
    expect(age()).toBeCloseTo(kept, 0);
    run(s, ticks(w.fruitRipeSec - kept + 2));
    expect(f.state).toBe('overripe');
    // Off: a kept fruit ripens on.
    const s2 = full(5);
    still(s2);
    setState(thing(s2, 'plant'), 'flower');
    dropFruit(s2, thing(s2, 'plant'), 1, []);
    const f2 = s2.objects.find((o) => o.kind === 'fruit' && o.present)!;
    step(s2, [{ type: 'icebox', id: f2.id, put: true }]);
    run(s2, ticks(w.fruitRipeSec + 2));
    expect(f2.state).toBe('overripe');
  });

  it('with a loaf kept, the bread box gives another; with three kept and one out, it clunks', () => {
    const s = full(6);
    still(s);
    const box = thing(s, 'breadbox');
    const loaves = (): WorldObject[] => s.objects.filter((o) => o.kind === 'bread');
    expect(loaves()).toHaveLength(4);
    for (let i = 0; i < 3; i++) {
      const out = loaves().find((o) => o.present)!;
      step(s, [{ type: 'icebox', id: out.id, put: true }]);
      const ev = step(s, [{ type: 'toggle', id: box.id }]);
      expect(ev.some((e) => e.type === 'pressed' && e.gave)).toBe(true);
    }
    expect(s.icebox).toHaveLength(3);
    expect(loaves().filter((o) => o.present)).toHaveLength(1);
    const ev = step(s, [{ type: 'toggle', id: box.id }]);
    expect(ev.some((e) => e.type === 'pressed' && !e.gave)).toBe(true);
  });

  it('with plums kept, the plant still fruits: Rob can collect more fruit', () => {
    const s = full(7);
    still(s);
    const plant = thing(s, 'plant');
    setState(plant, 'flower');
    step(s, [{ type: 'toggle', id: thing(s, 'icebox').id }]);
    for (let i = 0; i < 3; i++) {
      dropFruit(s, plant, 1, []);
      const f = s.objects.find((o) => o.kind === 'fruit' && o.present)!;
      step(s, [{ type: 'icebox', id: f.id, put: true }]);
    }
    expect(s.icebox).toHaveLength(3);
    // Two more fall, as the plant's next fruiting would drop them.
    dropFruit(s, plant, 1, []);
    dropFruit(s, plant, -1, []);
    expect(s.objects.filter((o) => o.kind === 'fruit' && o.present)).toHaveLength(2);
  });

  it('the critter can\'t open it: what is in it is out of sight and reach', () => {
    const s = full(8);
    const ball = thing(s, 'ball');
    step(s, [{ type: 'icebox', id: ball.id, put: true }]);
    expect(ball.present).toBe(false);
    const me = s.critters[0];
    me.pet.attention = ball.cls;
    expect(canDo(s, me, V('grab'))).toBe(false);
  });
});

describe('H3: water from the fountain is cold (Rob, 11/22)', () => {
  it('the fountain fills the urn with cold water, tepid about 2 minutes later; the ice box makes it cold again, the lit cauldron hot', () => {
    const s = full(9);
    still(s);
    const urn = thing(s, 'urn');
    const fountain = thing(s, 'fountain');
    s.urn.drinks = 0;
    setState(urn, 'empty');
    step(s, [{ type: 'move', id: urn.id, x: fountain.x + 8 }]);
    still(s);
    run(s, ticks(12));
    expect(urn.state).toBe('full');
    expect(traitOf(s, urn)).toBe(COLD);
    step(s, [{ type: 'move', id: urn.id, x: 300 }]);
    still(s);
    run(s, ticks(60));
    expect(traitOf(s, urn)).toBe(COLD);
    run(s, ticks(70));
    expect(traitOf(s, urn)).toBe(-1);
    // The ice box, on: cold again.
    step(s, [{ type: 'toggle', id: thing(s, 'icebox').id }, { type: 'icebox', id: urn.id, put: true }]);
    run(s, ticks(30));
    expect(urn.temp!).toBeLessThan(1 / 3);
    // By the lit cauldron: hot.
    step(s, [{ type: 'icebox', id: urn.id, put: false }]);
    const cauldron = thing(s, 'cauldron');
    cauldron.state = 'lit';
    cauldron.cls = CLASSES.indexOf('lit cauldron');
    cauldron.warmth = 1;
    step(s, [{ type: 'move', id: urn.id, x: cauldron.x + 6 }]);
    for (let i = 0; i < ticks(240); i++) {
      cauldron.warmth = 1;
      still(s);
      step(s);
    }
    expect(traitOf(s, urn)).toBe(HOT);
  });
});

describe('H3: near the fountain it sleeps more easily (Rob, 11/22: "much like proximity to lamp makes it harder to sleep")', () => {
  it('within its sound it can go to sleep a little less tired, and the bed is within it', () => {
    const s = full(10);
    const me = s.critters[0];
    const g = me.genome;
    const fountain = thing(s, 'fountain');
    const bed = thing(s, 'bed');
    expect(lulledAt(s, me, bed.x)).toBe(true);
    expect(lulledAt(s, me, 300)).toBe(false);
    expect(sleepLine(s, me, bed.x)).toBeCloseTo(g.body.sleepAbove * g.body.lullSleepShare, 9);
    expect(sleepLine(s, me, 300)).toBe(g.body.sleepAbove);
    expect(Math.abs(fountain.x - bed.x)).toBeLessThanOrEqual(g.world.fountainLullRange);
    // Tired past the fountain's line but short of the usual one: it can sleep on the bed, not on the floor at the far end.
    me.chem.drives[1] = (g.body.sleepAbove * g.body.lullSleepShare + g.body.sleepAbove) / 2;
    me.pet.attention = bed.cls;
    expect(canDo(s, me, V('sleep'))).toBe(true);
    me.pet.attention = -1;
    me.pet.x = 300;
    expect(canDo(s, me, V('sleep'))).toBe(false);
  });

  it('a sleep there eases tiredness faster and is shorter; a light still keeps it from sleeping there by itself', () => {
    const asleep = (fountainX: number): { perSec: number; sec: number } => {
      // (No cap on how long it sleeps, so the length shows.)
      const g = noDeath(defaultGenome());
      g.body.sleepMinSec = 1;
      g.body.sleepMaxSec = 3600;
      const s = createSim(11, g, 'full');
      const me = s.critters[0];
      thing(s, 'fountain').x = fountainX;
      const bed = thing(s, 'bed');
      me.pet.x = bed.x;
      me.chem.drives[1] = 0.9;
      me.pet.attention = bed.cls;
      me.pet.action = V('sleep');
      me.pet.phase = 'act';
      me.brain.redecideAt = s.tick + ticks(600);
      step(s);
      const before = me.chem.drives[1];
      const sec = (me.pet.wakeAt - s.tick) / 10;
      run(s, ticks(10));
      return { perSec: (before - me.chem.drives[1]) / 10, sec };
    };
    const near = asleep(38);
    const far = asleep(330);
    const g = defaultGenome();
    expect(near.perSec / far.perSec).toBeCloseTo(g.body.lullSleepTimes, 1);
    expect(near.sec).toBeLessThan(far.sec);
    // The candle lit close to the bed: no sleeping there by itself, fountain or not.
    const s = full(12);
    setState(thing(s, 'candle'), 'lit');
    thing(s, 'candle').x = thing(s, 'bed').x + 6;
    expect(quietForSleep(s, s.critters[0], thing(s, 'bed').x)).toBe(false);
  });
});

describe('H3: the fan bot (Rob\'s TE11)', () => {
  it('hangs in the air, out of reach; dragged, it stays in the air; its button goes off, on, flying, off', () => {
    const s = full(13);
    const fan = thing(s, 'fan');
    expect(fan.on).toBe(AIR);
    expect(fan.state).toBe('off');
    const me = s.critters[0];
    me.pet.x = fan.x;
    me.pet.attention = fan.cls;
    expect(canDo(s, me, V('push'))).toBe(false);
    step(s, [{ type: 'move', id: fan.id, x: 60, onto: HIGH_SHELF }]);
    expect([fan.x, fan.on]).toEqual([60, AIR]);
    const states: string[] = [];
    for (let i = 0; i < 3; i++) {
      step(s, [{ type: 'toggle', id: fan.id }]);
      states.push(fan.state);
    }
    expect(states).toEqual(['on', 'flying', 'off']);
    expect(CLASSES[fan.cls]).toBe('fan bot');
  });

  it('turning, it cools the air below it; flying, it goes to the end of the room and back', () => {
    const s = full(14);
    still(s);
    const fan = thing(s, 'fan');
    const g = s.critters[0].genome;
    const before = airAt(s, g, fan.x, 0);
    step(s, [{ type: 'toggle', id: fan.id }]);
    expect(CLASSES[fan.cls]).toBe('turning fan bot');
    const under = airAt(s, g, fan.x, 0);
    expect(under).toBeLessThan(before - 0.1);
    expect(airAt(s, g, fan.x + 60, 0)).toBeCloseTo(airAt(s, g, fan.x + 60, 0, fan.id), 9);
    step(s, [{ type: 'toggle', id: fan.id }]);
    expect(fan.state).toBe('flying');
    const xs: number[] = [];
    for (let t = 0; t < ticks(130); t++) {
      still(s);
      step(s);
      xs.push(fan.x);
    }
    expect(Math.min(...xs)).toBeLessThan(10);
    expect(Math.max(...xs)).toBeGreaterThan(330);
  });

  it('blows out a lit candle or the lit torch it comes over, not the cauldron; a feverish critter under it cools faster', () => {
    const s = full(15);
    still(s);
    const fan = thing(s, 'fan');
    const candle = thing(s, 'candle');
    const torch = thing(s, 'torch');
    const cauldron = thing(s, 'cauldron');
    setState(candle, 'lit');
    setState(torch, 'lit');
    setState(cauldron, 'lit');
    const ev = step(s, [{ type: 'move', id: fan.id, x: torch.x }, { type: 'toggle', id: fan.id }]);
    expect(ev.some((e) => e.type === 'blownOut' && e.kind === 'torch')).toBe(true);
    expect(torch.state).toBe('out');
    expect(candle.state).toBe('lit');
    // (Over the cauldron it blows nothing out: its fire is under a pot. It goes out by itself now, as it does without the
    // torch close: that is the torch, not the fan.)
    const overPot = [...step(s, [{ type: 'move', id: fan.id, x: cauldron.x }]), ...step(s)];
    expect(overPot.some((e) => e.type === 'blownOut')).toBe(false);
    step(s, [{ type: 'move', id: fan.id, x: candle.x }]);
    step(s);
    expect(candle.state).toBe('out');
    // Under the turning fan the air is cold: its body cools toward it, and a fever runs its course faster.
    const under = (on: boolean): { temp: number; pace: number } => {
      const r = full(16);
      const me = r.critters[0];
      const f = thing(r, 'fan');
      if (on) step(r, [{ type: 'toggle', id: f.id }]);
      me.pet.x = f.x;
      me.pet.temp = MIDDLE;
      // (Its body alone, a minute under the fan bot: what it does meanwhile would warm it too.)
      for (let t = 0; t < ticks(60); t++) tickBodyHeat(r, me);
      return { temp: me.pet.temp, pace: feverPace(r, me) };
    };
    const g = defaultGenome();
    expect(under(true).temp).toBeLessThan(under(false).temp);
    expect(under(true).pace).toBe(g.sick.fever.coolTimes);
    expect(under(false).pace).toBe(1);
  });
});

describe('H3: the room laid out like a house (Rob, 11/22)', () => {
  it('left to right: the bedroom, the lounge, the hearth and the play area, with the shelves, the wall and the air holding what belongs there', () => {
    const s = full(17);
    const x = (k: string): number => thing(s, k).x;
    const bedroom = ['bed', 'candle'];
    const lounge = ['fountain', 'plant', 'torch'];
    const hearth = ['urn', 'soup', 'cauldron', 'breadbox', 'icebox'];
    const play = ['trampoline', 'jack', 'ball', 'doll', 'platform', 'lamp', 'jambox'];
    const max = (ks: string[]): number => Math.max(...ks.map(x));
    const min = (ks: string[]): number => Math.min(...ks.map(x));
    expect(max(bedroom)).toBeLessThan(min(lounge));
    expect(max(lounge)).toBeLessThan(min(hearth));
    expect(max(hearth)).toBeLessThan(min(play));
    expect(thing(s, 'lamp').on).toBe(HIGH_SHELF);
    expect(thing(s, 'jambox').on).toBe(HIGH_SHELF);
    expect(thing(s, 'icebox').on).toBe(LOW_SHELF);
    expect(thing(s, 'torch').on).toBe(WALL_SPOT);
    expect(s.wallSpots![0]).toBe(x('torch'));
    expect(s.wallSpots![1]).toBe(x('cauldron'));
    expect(thing(s, 'fan').on).toBe(AIR);
    // Nothing on the floating platform; the ladder reaches the high shelf; the ball on the play mat.
    const platform = thing(s, 'platform');
    expect(s.objects.some((o) => o.on === platform.id)).toBe(false);
    expect(x('ball')).toBeGreaterThanOrEqual(ROOMS.full.mat[0]);
    expect(x('ball')).toBeLessThanOrEqual(ROOMS.full.mat[1]);
  });

  it('with the lamp and the jambox on and the torch lit on its wall spot, the bed is still somewhere it goes to sleep by itself', () => {
    const s = full(18);
    step(s, [{ type: 'toggle', id: thing(s, 'lamp').id }, { type: 'toggle', id: thing(s, 'jambox').id }, { type: 'toggle', id: thing(s, 'torch').id }]);
    expect(thing(s, 'lamp').state).toBe('on');
    expect(thing(s, 'jambox').state).toBe('playing');
    expect(thing(s, 'torch').state).toBe('lit');
    expect(quietForSleep(s, s.critters[0], thing(s, 'bed').x)).toBe(true);
  });
});

describe('H3: saves (version 19)', () => {
  it('a version 18 save loads: the basket is the ice box, off, keeping 3 (a fourth comes out), the water cold, the room in its areas, the fan bot added', () => {
    const s = full(19);
    run(s, ticks(5));
    const kept = ['ball', 'doll', 'jack'].map((k) => thing(s, k));
    for (const o of kept) step(s, [{ type: 'icebox', id: o.id, put: true }]);
    const old = JSON.parse(asVersion18Save(s));
    // (The basket held 4: a fourth thing in it, as a version 18 save could have.)
    const urn = old.objects.find((o: WorldObject) => o.kind === 'urn');
    urn.present = false;
    old.basket.push(urn.id);
    for (const o of old.objects) if (o.kind === 'bed') o.x = 14;
    old.critters[0].genome.heat.fountainWater = 0.5;
    const { state, notes } = deserializeWithNotes(JSON.stringify(old));
    expect(state.version).toBe(20);
    const box = thing(state, 'icebox');
    expect(box.state).toBe('off');
    expect(CLASSES[box.cls]).toBe('ice box');
    expect(state.icebox).toEqual(kept.map((o) => o.id));
    expect(thing(state, 'urn').present).toBe(true);
    expect(thing(state, 'urn').on).toBe(FLOOR);
    expect(state.critters[0].genome.heat.fountainWater).toBe(defaultGenome().heat.fountainWater);
    expect(thing(state, 'bed').x).toBe(ROOMS.full.things.find((r) => r.kind === 'bed')!.x);
    expect(state.structure).toEqual(ROOMS.full.structure);
    expect(notes.addedThings.sort()).toEqual(['bread', 'fan', 'flower', 'fruit', 'leaf']);
    // What it learned about the basket is what it knows about the ice box.
    expect(state.layout.classes).toContain('ice box');
    expect(state.layout.classes).not.toContain('basket');
    expect(state.critters[0].genome.brain.instincts.some((g) => g.input === 'hear:ice box')).toBe(true);
    run(state, ticks(30));
    expect(serialize(state)).not.toMatch(/null|NaN|Infinity/);
  });

  it('the ice box on with a fruit and the soup in it, and the fan bot flying, carry on identically after a reload', () => {
    const s = full(20);
    run(s, ticks(5));
    setState(thing(s, 'plant'), 'flower');
    dropFruit(s, thing(s, 'plant'), 1, []);
    const f = s.objects.find((o) => o.kind === 'fruit' && o.present)!;
    const fan = thing(s, 'fan');
    step(s, [
      { type: 'toggle', id: thing(s, 'icebox').id },
      { type: 'icebox', id: f.id, put: true },
      { type: 'icebox', id: thing(s, 'soup').id, put: true },
      { type: 'toggle', id: fan.id },
      { type: 'toggle', id: fan.id },
    ]);
    run(s, ticks(20));
    expect(fan.state).toBe('flying');
    const copy = deserialize(serialize(s));
    for (let i = 0; i < ticks(60); i++) expect(step(copy)).toEqual(step(s));
    expect(serialize(copy)).toBe(serialize(s));
    // A fan bot anywhere but the air, or flying the wrong way, is refused.
    const bad = JSON.parse(serialize(s)) as SimState;
    thing(bad, 'fan').on = FLOOR;
    expect(() => deserialize(JSON.stringify(bad))).toThrow();
    const bad2 = JSON.parse(serialize(s)) as SimState;
    thing(bad2, 'fan').dir = 2;
    expect(() => deserialize(JSON.stringify(bad2))).toThrow();
  });
});
