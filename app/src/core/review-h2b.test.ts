// The fresh-eyes review of H2b (11/21). Two fruit share a class, and a fruit changes class as it ripens and rots, so an
// action that found its thing again by class every tick could slide onto the other fruit: out of your hand (a save the
// game then refused), from across the room, or onto nothing ("threw the thing"). An action now keeps to the thing it
// began on (`pet.target`), and "the fruit" means the one it holds, else the nearest.

import { describe, expect, it } from 'vitest';
import { beginAction } from './action.ts';
import { defaultGenome } from './genome.ts';
import { objectOfClass, setState } from './room.ts';
import { createSim, deserialize, serialize, step } from './sim.ts';
import { asR1Save, noDeath } from './testkit.ts';
import type { Critter, SimEvent, SimState, VerbName, WorldObject } from './types.ts';
import { CLASSES, TICK_HZ, VERBS } from './types.ts';

const FRUIT = CLASSES.indexOf('fruit');
const fruits = (s: SimState): WorldObject[] => s.objects.filter((o) => o.kind === 'fruit');

/** A fruit out on the floor at `x`, ripe, `leftTicks` before it goes overripe. */
function lay(s: SimState, f: WorldObject, x: number, leftTicks = 1000): void {
  f.present = true;
  f.x = x;
  f.homeX = x;
  f.on = -1;
  f.fellAt = s.tick - Math.round(s.critters[0].genome.world.fruitRipeSec * TICK_HZ) + leftTicks;
  setState(f, 'ripe');
}

/** The critter starts `verb` on "the fruit", and nothing else is decided for a while. */
function start(s: SimState, me: Critter, verb: VerbName): void {
  me.pet.attention = FRUIT;
  me.pet.action = VERBS.indexOf(verb);
  beginAction(s, me, []);
  me.brain.redecideAt = 1e9;
}

/** Steps while it keeps at `verb`; the effects it had. */
function whileDoing(s: SimState, me: Critter, verb: VerbName, maxSec: number): SimEvent[] {
  const out: SimEvent[] = [];
  for (let t = 0; t < maxSec * TICK_HZ && VERBS[me.pet.action] === verb; t++) out.push(...step(s).filter((e) => e.type === 'effect'));
  return out;
}

const notes = (ev: SimEvent[]): string[] => ev.map((e) => (e as { note?: string }).note ?? '');

describe('the H2b review: an action keeps to the fruit it began on', () => {
  it('picking up a fruit that goes overripe as it reaches: it never takes the other one out of your hand, and the game saves', () => {
    const s = createSim(3, noDeath(defaultGenome()), 'full');
    const me = s.critters[0];
    const [x, y] = fruits(s);
    lay(s, x, me.pet.x + 3, 3);
    lay(s, y, 300);
    step(s, [{ type: 'hold', id: y.id, x: me.pet.x + 6 }]);
    start(s, me, 'grab');
    for (let t = 0; t < 3 * TICK_HZ; t++) step(s, [{ type: 'hold', id: y.id, x: me.pet.x + 6 }]);
    expect(x.state).toBe('overripe');
    expect(me.pet.holding).not.toBe(y.id);
    expect(() => deserialize(serialize(s))).not.toThrow();
  });

  it('a held fruit that goes overripe mid-throw: nothing is thrown, the other fruit stays where it was, and nothing is "the thing"', () => {
    for (const otherOut of [false, true]) {
      const s = createSim(3, noDeath(defaultGenome()), 'full');
      const me = s.critters[0];
      const [x, y] = fruits(s);
      lay(s, x, me.pet.x, 2);
      me.pet.holding = x.id;
      if (otherOut) lay(s, y, 330);
      me.chem.drives.fill(0.6);
      start(s, me, 'throw');
      const ev = whileDoing(s, me, 'throw', 4);
      expect(notes(ev).some((n) => n.includes('the thing'))).toBe(false);
      expect(notes(ev).some((n) => n.startsWith('threw'))).toBe(false);
      if (otherOut) expect([y.present, y.x]).toEqual([true, 330]);
      expect(() => deserialize(serialize(s))).not.toThrow();
    }
  });

  it('eating a held fruit that goes overripe: it doesn’t eat the other fruit from across the room', () => {
    const s = createSim(3, noDeath(defaultGenome()), 'full');
    const me = s.critters[0];
    const [x, y] = fruits(s);
    lay(s, x, me.pet.x, 2);
    me.pet.holding = x.id;
    lay(s, y, 330);
    me.chem.drives.fill(0.6);
    start(s, me, 'eat');
    whileDoing(s, me, 'eat', 4);
    expect(y.present).toBe(true);
  });
});

describe('the H2b review: which fruit "the fruit" is', () => {
  it('the one it holds, else the nearest', () => {
    const s = createSim(3, noDeath(defaultGenome()), 'full');
    const me = s.critters[0];
    const [f0, f1] = fruits(s);
    lay(s, f0, 330);
    lay(s, f1, me.pet.x + 20);
    expect(objectOfClass(s, me, FRUIT)?.id).toBe(f1.id);
    me.pet.holding = f0.id;
    expect(objectOfClass(s, me, FRUIT)?.id).toBe(f0.id);
  });

  it('holding the second fruit with the first across the room, "eat" eats the one in its paws', () => {
    const s = createSim(3, noDeath(defaultGenome()), 'full');
    const me = s.critters[0];
    const [f0, f1] = fruits(s);
    lay(s, f0, 330);
    lay(s, f1, me.pet.x);
    me.pet.holding = f1.id;
    me.chem.drives.fill(0.6);
    const x0 = me.pet.x;
    start(s, me, 'eat');
    const ev: SimEvent[] = [];
    for (let t = 0; t < 6 * TICK_HZ && f1.present; t++) ev.push(...step(s).filter((e) => e.type === 'effect'));
    expect(notes(ev)).toContain('ate the fruit');
    expect([f1.present, f0.present]).toEqual([false, true]);
    // (Where it stood: it didn't walk across the room first.)
    expect(Math.abs(me.pet.x - x0)).toBeLessThan(10);
  });
});

describe('the H2b review: saves', () => {
  it('a save made mid-action carries on exactly as the game it was saved from (the pinned fruit is saved)', () => {
    const s = createSim(4, noDeath(defaultGenome()), 'full');
    const me = s.critters[0];
    const [f0, f1] = fruits(s);
    lay(s, f0, me.pet.x + 30);
    lay(s, f1, me.pet.x - 30);
    start(s, me, 'grab');
    step(s);
    expect(me.pet.target).toBeGreaterThanOrEqual(0);
    const copy = deserialize(serialize(s));
    for (let t = 0; t < 5 * TICK_HZ; t++) {
      step(s);
      step(copy);
    }
    expect(serialize(copy)).toBe(serialize(s));
  });

  it('an R1 save made while a critter held a fruit loads (the test helper lets go of things an R1 room never had)', () => {
    const s = createSim(6, noDeath(defaultGenome()), 'full');
    const me = s.critters[0];
    const [f0] = fruits(s);
    lay(s, f0, me.pet.x);
    me.pet.holding = f0.id;
    expect(() => deserialize(asR1Save(s))).not.toThrow();
  });
});
