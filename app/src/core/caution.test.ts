// CN: Caution (Rob, 11/24): a jolt away from what hurt or scared it, then a fading wariness of it.

import { describe, expect, it } from 'vitest';
import { awayFrom, blamePlace, blameThing, cautionNow, cautionWalk, cameDownFrom, fleeing, tickCaution, wary, waryDo, waryLook } from './caution.ts';
import { raiseDrive } from './chemistry.ts';
import { defaultGenome } from './genome.ts';
import { knock, walkToward } from './movement.ts';
import { deserialize, serialize } from './save.ts';
import { addCritter, createSim, run, step } from './sim.ts';
import { BODY_ID } from './others.ts';
import { noDeath, ticks } from './testkit.ts';
import { squeak } from './things/doll.ts';
import type { Critter, SimState, WorldObject } from './types.ts';
import { DRIVES, TICK_HZ, VERBS } from './types.ts';
import { FLOOR, HIGH_SHELF, PIECE_DEFS } from './world.ts';

const V = (v: string): number => VERBS.indexOf(v as never);
const D = (d: string): number => DRIVES.indexOf(d as never);
const FEAR = D('fear');
const PAIN = D('pain');
const thing = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind)!;

function room(seed = 1): { s: SimState; me: Critter } {
  const s = createSim(seed, noDeath(), 'full');
  return { s, me: s.critters[0] };
}

/** It is doing this to that right now, beside it. */
function actingOn(s: SimState, me: Critter, kind: string, verb = 'push'): WorldObject {
  const o = thing(s, kind);
  me.pet.attention = o.cls;
  me.pet.target = o.id;
  me.pet.action = V(verb);
  me.pet.phase = 'act';
  me.pet.x = o.x - 5;
  me.brain.redecideAt = -1;
  return o;
}

/** A rise in this drive, and the tick of Caution after it. */
function hit(s: SimState, me: Critter, drive: number, amount: number): void {
  raiseDrive(s, me, drive, amount, 'test');
  tickCaution(s, me, []);
}

describe('CN: what starts it', () => {
  const g = defaultGenome().caution;

  it('a sudden rise in scared or sore, and which bar it shows on', () => {
    for (const [drive, bar] of [[FEAR, 'fear'], [PAIN, 'pain']] as const) {
      const { s, me } = room();
      const o = actingOn(s, me, 'jack');
      hit(s, me, drive, g.fearJolt + 0.01);
      expect(wary(me)).toBe(true);
      expect(fleeing(me)).toBe(true);
      expect(me.pet.caution.thing).toBe(o.id);
      const now = cautionNow(me)!;
      expect(now[bar]).toBe(true);
      expect(now[bar === 'fear' ? 'pain' : 'fear']).toBe(false);
    }
  });

  it('small rises that add up in a second count; spread out they do not; a drift never does', () => {
    const quick = room();
    actingOn(quick.s, quick.me, 'jack');
    for (let i = 0; i < 4; i++) hit(quick.s, quick.me, FEAR, 0.04);
    expect(wary(quick.me)).toBe(true);
    const slow = room();
    actingOn(slow.s, slow.me, 'jack');
    for (let i = 0; i < 100; i++) {
      hit(slow.s, slow.me, FEAR, i % 10 === 0 ? 0.04 : 0);
    }
    expect(wary(slow.me)).toBe(false);
    const drift = room();
    drift.me.chem.drives[FEAR] = 0.95;
    drift.me.chem.drives[PAIN] = 0.95;
    for (let i = 0; i < 100; i++) tickCaution(drift.s, drift.me, []);
    expect(wary(drift.me)).toBe(false);
  });

  it('a level that stays high never starts it again, only a new rise does', () => {
    const { s, me } = room();
    actingOn(s, me, 'jack');
    me.chem.drives[FEAR] = 0.65;
    hit(s, me, FEAR, 0.06); // over the low line
    expect(wary(me)).toBe(true);
    for (let i = 0; i < ticks(60); i++) tickCaution(s, me, []);
    expect(me.chem.drives[FEAR]).toBeGreaterThan(0.69);
    expect(wary(me)).toBe(false);
  });

  it('off (lastsSec 0) it never starts', () => {
    const { s, me } = room();
    me.genome.caution.lastsSec = 0;
    actingOn(s, me, 'jack');
    hit(s, me, FEAR, 0.5);
    knock(s, me, [], 'high shelf');
    tickCaution(s, me, []);
    cameDownFrom(me, HIGH_SHELF);
    expect(wary(me)).toBe(false);
  });
});

describe('CN: what it came from', () => {
  it('the thing, by object: the jack stays the source when it pops and shuts (its class changes)', () => {
    const { s, me } = room();
    const j = actingOn(s, me, 'jack');
    hit(s, me, FEAR, 0.2);
    const open = { ...j, cls: j.cls + 1 };
    expect(waryLook(s, me, open)).toBeGreaterThan(0);
    expect(waryLook(s, me, thing(s, 'ball'))).toBe(0);
  });

  it('a squeak blames the doll, and the other critter’s swat blames the other', () => {
    const { s, me } = room(3);
    actingOn(s, me, 'ball');
    me.genome.world.squeakFright = 0.3;
    squeak(s, me, [], 'it');
    tickCaution(s, me, []);
    expect(me.pet.caution.thing).toBe(thing(s, 'doll').id);
    const two = room(3);
    addCritter(two.s);
    const other = two.s.critters[1];
    blameThing(two.me, BODY_ID + other.id);
    hit(two.s, two.me, PAIN, 0.3);
    expect(two.me.pet.caution.thing).toBe(BODY_ID + other.id);
  });

  it('a fall, of any size, blames the place; done nothing for a while, it blames the spot', () => {
    const { s, me } = room();
    me.pet.perch = HIGH_SHELF;
    me.pet.x = 330;
    knock(s, me, [], 'high shelf');
    tickCaution(s, me, []);
    expect(me.pet.caution.place).toBe(HIGH_SHELF);
    expect(fleeing(me)).toBe(true);
    expect(waryDo(s, me, thing(s, 'lamp'), V('push'))).toBeLessThan(0);
    const other = room();
    other.me.pet.x = 100;
    hit(other.s, other.me, PAIN, 0.3);
    expect(other.me.pet.caution).toMatchObject({ thing: -1, place: FLOOR, x: 100 });
  });

  it('its source gone, it is over', () => {
    const { s, me } = room();
    const j = actingOn(s, me, 'jack');
    hit(s, me, FEAR, 0.2);
    j.present = false;
    tickCaution(s, me, []);
    expect(wary(me)).toBe(false);
  });
});

describe('CN: the jolt', () => {
  it('it moves away from the source whatever it looks at, faster, and is further off in a few seconds', () => {
    const { s, me } = room(2);
    const j = actingOn(s, me, 'jack');
    hit(s, me, FEAR, 0.2);
    expect(awayFrom(s, me)).toBe(-1);
    me.pet.action = V('leave');
    expect(cautionWalk(me)).toBe(me.genome.caution.walk);
    const was = Math.abs(me.pet.x - j.x);
    me.brain.redecideAt = s.tick;
    run(s, ticks(4));
    expect(Math.abs(me.pet.x - j.x)).toBeGreaterThan(was + 20);
  });

  it('walking is as it was without it', () => {
    const a = room(2);
    const b = room(2);
    b.me.pet.action = V('leave');
    walkToward(a.s, a.me, a.me.pet.x + 50);
    walkToward(b.s, b.me, b.me.pet.x + 50);
    expect(b.me.pet.x).toBe(a.me.pet.x);
  });

  it('holding the source, it puts it down', () => {
    const { s, me } = room();
    const doll = actingOn(s, me, 'doll', 'grab');
    me.pet.holding = doll.id;
    hit(s, me, FEAR, 0.2);
    expect(me.pet.holding).toBe(-1);
  });

  it('up high it steps back from an edge and does not choose to come down', () => {
    const { s, me } = room();
    me.pet.perch = HIGH_SHELF;
    me.pet.x = 322 + PIECE_DEFS.highShelf.half - 1;
    blamePlace(me, HIGH_SHELF);
    hit(s, me, FEAR, 0.2);
    expect(waryDo(s, me, null, V('leave'))).toBeGreaterThan(0);
    expect(waryDo(s, me, null, V('descend'))).toBeLessThan(0);
    expect(awayFrom(s, me)).toBe(0);
  });

  it('asleep, or turned to look at the doll you squeezed, it waits, and follows', () => {
    const { s, me } = room();
    actingOn(s, me, 'jack');
    hit(s, me, FEAR, 0.2);
    const left = me.pet.caution.left;
    me.pet.asleep = true;
    for (let i = 0; i < 50; i++) tickCaution(s, me, []);
    expect(fleeing(me)).toBe(false);
    expect(me.pet.caution.left).toBe(left);
    me.pet.asleep = false;
    expect(fleeing(me)).toBe(true);
    me.pet.startled = true;
    tickCaution(s, me, []);
    expect(me.pet.caution.left).toBe(left);
  });
});

describe('CN: the fade', () => {
  it('lasts about `lastsSec`, counting for less and less, then changes nothing', () => {
    const { s, me } = room();
    const j = actingOn(s, me, 'jack');
    hit(s, me, FEAR, 0.2);
    me.pet.phase = 'approach';
    let last = Infinity;
    let n = 0;
    while (wary(me) && n < 1000) {
      const now = waryLook(s, me, j);
      expect(now).toBeLessThanOrEqual(last);
      last = now;
      tickCaution(s, me, []);
      n++;
    }
    expect(n / TICK_HZ).toBeCloseTo(me.genome.caution.lastsSec, 0);
    for (let v = 0; v < VERBS.length; v++) expect(waryDo(s, me, j, v)).toBe(0);
    expect(waryLook(s, me, j)).toBe(0);
  });

  it('a climb-down starts it with no jolt, about the place: it is slower to go back up', () => {
    const { s, me } = room();
    cameDownFrom(me, HIGH_SHELF);
    expect(wary(me)).toBe(true);
    expect(fleeing(me)).toBe(false);
    expect(waryDo(s, me, thing(s, 'jambox'), V('push'))).toBeLessThan(0);
    expect(waryDo(s, me, thing(s, 'ball'), V('push'))).toBe(0);
  });

  it('a real need that the thing eases wins; so does being asked for it', () => {
    const { s, me } = room();
    const loaf = actingOn(s, me, 'bread', 'eat');
    hit(s, me, FEAR, 0.2);
    expect(waryDo(s, me, loaf, V('eat'))).toBeLessThan(0);
    expect(waryLook(s, me, loaf)).toBeGreaterThan(0);
    me.chem.drives[D('hunger')] = 0.8;
    expect(waryDo(s, me, loaf, V('eat'))).toBe(0);
    expect(waryLook(s, me, loaf)).toBe(0);
    expect(waryDo(s, me, loaf, V('hit'))).toBeLessThan(0);
    me.chem.drives[D('hunger')] = 0.1;
    me.brain.heardNoun[loaf.cls] = 1;
    expect(waryDo(s, me, loaf, V('eat'))).toBe(0);
  });

  it('a pat ends it at once', () => {
    const { s, me } = room();
    actingOn(s, me, 'jack');
    hit(s, me, FEAR, 0.2);
    step(s, [{ type: 'pat' }]);
    expect(wary(me)).toBe(false);
  });

  it('the same source again and again wears thin, until it doesn’t start; another source is fresh', () => {
    const { s, me } = room();
    const totals: number[] = [];
    for (let i = 0; i < 8; i++) {
      actingOn(s, me, 'jack');
      me.chem.drives[FEAR] = 0;
      hit(s, me, FEAR, 0.2);
      totals.push(wary(me) ? me.pet.caution.total : 0);
      for (let k = 0; k < ticks(20); k++) tickCaution(s, me, []);
    }
    for (let i = 1; i < totals.length; i++) expect(totals[i]).toBeLessThanOrEqual(totals[i - 1]);
    expect(totals[7]).toBe(0);
    actingOn(s, me, 'doll');
    hit(s, me, FEAR, 0.2);
    expect(me.pet.caution.total).toBe(totals[0]);
  });
});

describe('CN: it teaches nothing and draws no chance', () => {
  it('a tick of it, starting or under way, leaves the random sequence and what it has learned alone', () => {
    const { s, me } = room();
    actingOn(s, me, 'jack');
    const brain = JSON.stringify([me.brain.attention, me.brain.decision]);
    const rng = s.rng;
    hit(s, me, FEAR, 0.3);
    for (let i = 0; i < 50; i++) tickCaution(s, me, []);
    expect(s.rng).toBe(rng);
    expect(JSON.stringify([me.brain.attention, me.brain.decision])).toBe(brain);
  });
});

describe('CN: saves', () => {
  it('one saved while wary carries on identically', () => {
    const { s, me } = room(9);
    run(s, ticks(10));
    actingOn(s, me, 'jack');
    raiseDrive(s, me, FEAR, 0.3, 'test');
    run(s, ticks(2));
    expect(wary(me)).toBe(true);
    const copy = deserialize(serialize(s));
    for (let i = 0; i < ticks(40); i++) expect(step(copy)).toEqual(step(s));
    expect(serialize(copy)).toBe(serialize(s));
  });

  it('a save from before loads, wary of nothing; one wary of a thing not in the room isn’t any more; a broken one is refused', () => {
    const { s } = room(4);
    run(s, ticks(5));
    const old = JSON.parse(serialize(s)) as SimState;
    for (const c of old.critters) {
      for (const k of ['caution', 'jolt', 'rose', 'blame', 'actedOnThing']) delete (c.pet as unknown as Record<string, unknown>)[k];
      delete (c.genome as unknown as Record<string, unknown>).caution;
    }
    const loaded = deserialize(JSON.stringify(old));
    expect(wary(loaded.critters[0])).toBe(false);
    expect(loaded.critters[0].genome.caution).toEqual(defaultGenome().caution);
    run(loaded, ticks(20));
    const gone = JSON.parse(serialize(s)) as SimState;
    gone.critters[0].pet.caution = { thing: 777, place: -1, x: 0, left: 10, total: 20, flee: 0, fear: true, pain: false };
    expect(wary(deserialize(JSON.stringify(gone)).critters[0])).toBe(false);
    gone.critters[0].pet.caution = { thing: 1, place: -1, x: 0, left: 30, total: 20, flee: 0, fear: true, pain: false };
    expect(() => deserialize(JSON.stringify(gone))).toThrow();
  });
});
