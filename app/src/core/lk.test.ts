// LK (Rob, 11/25): affinity, liking that is earned, and what it does. Liking comes from what happens between them; the
// other catches its eye less as it gets to know it; company wears thin and then tires it; one it doesn't like it walks
// away from, pushes only when upset, swats only when very upset; jealous when the other takes what it was going for;
// upset comes with sore and scared, and with a let-down; bodies ease apart.

import { afterEach, describe, expect, it } from 'vitest';
import { canDo } from './action.ts';
import { companyEases, fedUp, movingCatch, OTHER_MOVING, tickAffinityRules, tickJealous } from './affinity.ts';
import { cautionNow, wary } from './caution.ts';
import { driftDrive, raiseDrive } from './chemistry.ts';
import { defaultGenome, RETUNED_LK } from './genome.ts';
import { setHarmDial } from './harm.ts';
import { BODY_ID, CRITTER, bodyOf, tickAffinity } from './others.ts';
import { buildUpShare, touchOther } from './pair.ts';
import { apart } from './place.ts';
import { addCritter, createSim, deserialize, serialize, step } from './sim.ts';
import { visibility } from './sight.ts';
import { ticks } from './testkit.ts';
import { affordanceFor } from './things/affordance.ts';
import { getUsedTo } from './used.ts';
import type { Critter, DriveName, SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS } from './types.ts';
import { FLOOR } from './world.ts';

afterEach(() => setHarmDial(1));

const D = (d: DriveName): number => DRIVES.indexOf(d);
const level = (me: Critter, d: DriveName): number => me.chem.drives[D(d)];
const V = (v: string): number => VERBS.indexOf(v as (typeof VERBS)[number]);

/** Two critters in a room (flat unless `room` says), both calm, each at a spot. */
function pair(room: 'full' | 'roam' = 'full', ax = 100, bx = 110): { s: SimState; a: Critter; b: Critter } {
  const s = createSim(4, undefined, room);
  addCritter(s);
  const [a, b] = s.critters;
  for (const c of [a, b]) {
    for (let d = 0; d < DRIVES.length; d++) c.chem.drives[d] = 0.1;
    c.pet.perch = FLOOR;
    c.pet.phase = 'act';
    c.pet.action = V('wait');
    c.pet.attention = -1;
  }
  a.pet.x = ax;
  b.pet.x = bx;
  if (room === 'roam') {
    a.pet.z = 60;
    b.pet.z = 60;
  }
  return { s, a, b };
}

describe('LK 1: liking comes from what happens between them', () => {
  it('being near alone raises it only a little: 3 minutes close takes a stranger nowhere near following (0.3)', () => {
    const g = defaultGenome();
    const me = { genome: g, social: { affinity: g.social.affinityStart } } as Critter;
    for (let k = 0; k < ticks(180); k++) tickAffinity(me, true, 1, TICK_HZ);
    expect(me.social.affinity).toBeLessThan(0.25);
    // (Before LK, at 0.003 a second, it reached about 0.48: full pull in 3 minutes.)
    const old = { genome: { ...g, social: { ...g.social, closePerSec: 0.003 } }, social: { affinity: 0.1 } } as Critter;
    for (let k = 0; k < ticks(180); k++) tickAffinity(old, true, 1, TICK_HZ);
    expect(old.social.affinity).toBeGreaterThan(0.45);
  });

  it('a nuzzle warms both by meetRise; coming to it, comeRise', () => {
    const { s, a, b } = pair();
    const ev: SimEvent[] = [];
    touchOther(s, a, b, 'nuzzle', 1, ev);
    const r = a.genome.social.meetRise;
    expect(a.social.affinity).toBeCloseTo(0.1 + 0.9 * r, 6);
    expect(b.social.affinity).toBeCloseTo(0.1 + 0.9 * r, 6);
    const before = a.social.affinity;
    touchOther(s, a, b, 'meet', 1, ev);
    expect(a.social.affinity).toBeCloseTo(before + (1 - before) * a.genome.social.comeRise, 6);
  });

  it('resting side by side raises it; one resting and one not, only the nearness', () => {
    const { s, a, b } = pair();
    for (const c of [a, b]) c.pet.action = V('rest');
    for (let k = 0; k < ticks(60); k++) tickAffinityRules(s, a, b, []);
    const together = a.social.affinity;
    expect(together).toBeGreaterThan(0.1 + 0.9 * (1 - Math.pow(1 - a.genome.social.sideBySidePerSec / TICK_HZ, ticks(60))) - 0.01);
    const t = pair();
    t.a.pet.action = V('rest');
    for (let k = 0; k < ticks(60); k++) tickAffinityRules(t.s, t.a, t.b, []);
    expect(t.a.social.affinity).toBe(0.1);
  });

  it('a push from one that dislikes it lowers its liking, shoves it away and eases nothing', () => {
    const { s, a, b } = pair();
    b.social.affinity = 0.5;
    const lonely = level(b, 'loneliness');
    touchOther(s, a, b, 'shove', 1, []);
    expect(b.social.affinity).toBeCloseTo(0.5 - b.genome.social.pushDrop, 6);
    expect(b.pet.x).toBeCloseTo(110 + a.genome.social.pushShove, 6);
    expect(level(b, 'loneliness')).toBe(lonely);
  });

  it('in the roaming room a shove pushes it away along the line between them, depth and all', () => {
    const { s, a, b } = pair('roam', 100, 106);
    b.pet.z = 68;
    const was = apart(a.pet, b.pet);
    touchOther(s, a, b, 'shove', 1, []);
    expect(apart(a.pet, b.pet)).toBeCloseTo(was + a.genome.social.pushShove, 4);
    expect(b.pet.z!).toBeGreaterThan(68);
  });
});

describe('LK 2: a critter it knows catches its eye less each time it moves', () => {
  it('the other walking pulls on its eye less the more it has seen it set off', () => {
    const { s, a, b } = pair('full', 100, 140);
    a.social.affinity = 0.5;
    b.pet.phase = 'approach';
    const fresh = visibility(s, a, bodyOf(b));
    expect(movingCatch(a)).toBe(1);
    for (let i = 0; i < 10; i++) getUsedTo(a, OTHER_MOVING, a.genome.social.moveWears);
    const used = visibility(s, a, bodyOf(b));
    expect(used).toBeLessThan(fresh);
    expect(movingCatch(a)).toBeCloseTo(Math.pow(a.genome.mind.getsUsed, 10 * a.genome.social.moveWears), 6);
  });

  it('counts each time it sets off in sight, not each tick it walks', () => {
    const { s, a, b } = pair('full', 100, 140);
    b.pet.phase = 'approach';
    for (let k = 0; k < ticks(5); k++) tickAffinityRules(s, a, b, []);
    expect(a.pet.used[OTHER_MOVING]).toBeCloseTo(a.genome.social.moveWears, 2);
    b.pet.phase = 'act';
    tickAffinityRules(s, a, b, []);
    b.pet.phase = 'approach';
    tickAffinityRules(s, a, b, []);
    expect(a.pet.used[OTHER_MOVING]).toBeGreaterThan(1.9 * a.genome.social.moveWears);
  });
});

describe('LK 3: company wears thin, and after a while tires it, less the more it likes the other', () => {
  it('close by, loneliness does not build up at first (EM); then more and more does, and the other draws its eye less', () => {
    const { s, a, b } = pair();
    const g = a.genome.social;
    const lasts = g.companyLastsSec * (1 + g.likedLasts * a.social.affinity);
    expect(buildUpShare(s, a)).toBe(0);
    a.social.company = lasts * 0.9;
    expect(buildUpShare(s, a)).toBe(0);
    expect(fedUp(a)).toBe(0);
    a.social.company = lasts * 1.5;
    expect(buildUpShare(s, a)).toBeCloseTo(0.5, 6);
    expect(fedUp(a)).toBeCloseTo(0.5, 6);
    a.social.company = lasts * 2;
    expect(companyEases(a)).toBe(0);
    expect(fedUp(a)).toBe(1);
    // (Tired of it, it doesn't go over to it by itself.)
    a.social.affinity = 0.6;
    a.social.company = g.companyLastsSec * (1 + g.likedLasts * 0.6) * 2;
    b.pet.x = 160;
    a.pet.attention = CRITTER;
    expect(canDo(s, a, V('come'))).toBe(false);
    a.social.company = 0;
    expect(canDo(s, a, V('come'))).toBe(true);
  });

  it('it lasts longer the more it likes the other', () => {
    const { a } = pair();
    a.social.company = 400;
    a.social.affinity = 0.1;
    const stranger = fedUp(a);
    a.social.affinity = 0.9;
    expect(fedUp(a)).toBeLessThan(stranger);
  });

  it('adds up close by and awake, and halves apart', () => {
    const { s, a, b } = pair();
    for (let k = 0; k < ticks(10); k++) tickAffinityRules(s, a, b, []);
    expect(a.social.company).toBeCloseTo(10, 1);
    b.pet.x = 300;
    for (let k = 0; k < ticks(a.genome.social.companyRestSec); k++) tickAffinityRules(s, a, b, []);
    expect(a.social.company).toBeCloseTo(5, 1);
  });
});

describe('LK 4: one it doesn\'t like', () => {
  it('walks away when the other comes over to it, and not from one it likes', () => {
    const { s, a, b } = pair('full', 100, 125);
    a.social.affinity = 0.05;
    b.pet.phase = 'approach';
    b.pet.attention = CRITTER;
    tickAffinityRules(s, a, b, []);
    expect(wary(a)).toBe(true);
    expect(a.pet.caution.thing).toBe(BODY_ID + b.id);
    expect(cautionNow(a)!.away).toBe(true);
    expect(a.pet.caution.fear || a.pet.caution.pain).toBe(false);
    const t = pair('full', 100, 125);
    t.a.social.affinity = 0.4;
    t.b.pet.phase = 'approach';
    t.b.pet.attention = CRITTER;
    tickAffinityRules(t.s, t.a, t.b, []);
    expect(wary(t.a)).toBe(false);
  });

  it('stays when a need is pressing, or while it is busy at a thing', () => {
    const { s, a, b } = pair('full', 100, 125);
    a.social.affinity = 0.05;
    a.chem.drives[D('hunger')] = 0.8;
    b.pet.phase = 'approach';
    b.pet.attention = CRITTER;
    tickAffinityRules(s, a, b, []);
    expect(wary(a)).toBe(false);
  });

  it('pushes it only while upset, and a push is a shove, never a nuzzle; it swats or nips only while very upset', () => {
    const { s, a, b } = pair('full', 100, 105);
    const g = a.genome.social;
    a.pet.attention = CRITTER;
    a.social.affinity = 0.05;
    expect(canDo(s, a, V('push'))).toBe(false);
    a.chem.drives[D('distress')] = g.pushUpsetAbove;
    expect(canDo(s, a, V('push'))).toBe(true);
    expect(affordanceFor(s, a, 'push', bodyOf(b))?.physical).toBe('shove');
    expect(canDo(s, a, V('hit'))).toBe(false);
    expect(canDo(s, a, V('eat'))).toBe(false);
    a.chem.drives[D('distress')] = g.swatUpsetAbove;
    expect(canDo(s, a, V('hit'))).toBe(true);
    expect(canDo(s, a, V('eat'))).toBe(true);
    // (One it likes: a push is a nuzzle, and calm it nuzzles.)
    a.social.affinity = 0.5;
    a.chem.drives[D('distress')] = 0;
    expect(canDo(s, a, V('push'))).toBe(true);
    expect(affordanceFor(s, a, 'push', bodyOf(b))?.physical).toBe('nuzzle');
    expect(canDo(s, a, V('hit'))).toBe(false);
  });

  it('jealous: the other takes what it was going for; more upset the less it likes it, and likes it less', () => {
    const run = (liking: number): { upset: number; liking: number } => {
      const { s, a, b } = pair('full', 100, 105);
      const bread = s.objects.find((o) => o.present && o.kind === 'ball')!;
      a.social.affinity = liking;
      a.pet.attention = bread.cls;
      a.pet.phase = 'approach';
      const ev: SimEvent[] = [{ type: 'effect', tick: s.tick, verb: 'grab', target: CLASSES[bread.cls], note: 'picked it up', who: b.id } as SimEvent];
      const upset = level(a, 'distress');
      tickJealous(s, a, ev);
      return { upset: level(a, 'distress') - upset, liking: a.social.affinity };
    };
    const disliked = run(0.1);
    const liked = run(0.8);
    expect(disliked.upset).toBeGreaterThan(0);
    expect(disliked.upset).toBeGreaterThan(liked.upset);
    expect(disliked.liking).toBeCloseTo(0.1 - defaultGenome().social.takenDrop, 6);
    expect(liked.liking).toBeLessThan(0.8);
  });

  it('not jealous when it was only looking, or the other took something else', () => {
    const { s, a, b } = pair('full', 100, 105);
    const ball = s.objects.find((o) => o.present && o.kind === 'ball')!;
    a.pet.attention = ball.cls;
    a.pet.action = V('look');
    const ev: SimEvent[] = [{ type: 'effect', tick: s.tick, verb: 'grab', target: CLASSES[ball.cls], note: 'picked it up', who: b.id } as SimEvent];
    tickJealous(s, a, ev);
    expect(level(a, 'distress')).toBe(0.1);
    expect(a.social.affinity).toBe(0.1);
  });
});

describe('LK 5: upset goes with scared and sore', () => {
  it('a rise in sore or scared raises upset by half as much, through the harm dial, quietly', () => {
    const s = createSim(1, undefined, 'full');
    const me = s.critters[0];
    for (let d = 0; d < DRIVES.length; d++) me.chem.drives[d] = 0;
    me.chem.punishment = 0;
    raiseDrive(s, me, D('pain'), 0.2, 'a test hurt');
    expect(level(me, 'distress')).toBeCloseTo(0.1, 6);
    // (The punishment is the hurt's own: upset following it adds none.)
    expect(me.chem.punishment).toBeCloseTo(0.2 * me.genome.chem.punishmentPerDriveRise, 6);
    setHarmDial(0.5);
    raiseDrive(s, me, D('fear'), 0.2, 'a test fright');
    expect(level(me, 'distress')).toBeCloseTo(0.1 + 0.05, 6);
    driftDrive(me, D('fear'), 0.1);
    expect(level(me, 'distress')).toBeCloseTo(0.15 + 0.025, 6);
    // (An easing doesn't ease upset.)
    driftDrive(me, D('fear'), -0.1);
    expect(level(me, 'distress')).toBeCloseTo(0.175, 6);
  });

  it('sore climbing by itself upsets it too; 0 turns it off', () => {
    const s = createSim(1, undefined, 'full');
    const me = s.critters[0];
    for (let d = 0; d < DRIVES.length; d++) me.chem.drives[d] = 0;
    me.chem.drives[D('pain')] = 0.5;
    const before = level(me, 'pain');
    step(s);
    const rose = level(me, 'pain') - before;
    expect(rose).toBeGreaterThan(0);
    expect(level(me, 'distress')).toBeGreaterThan(0.4 * rose);
    const t = createSim(1, undefined, 'full');
    t.critters[0].genome.chem.upsetWithHurt = 0;
    for (let d = 0; d < DRIVES.length; d++) t.critters[0].chem.drives[d] = 0;
    raiseDrive(t, t.critters[0], D('pain'), 0.2, 'a test hurt');
    expect(level(t.critters[0], 'distress')).toBe(0);
  });

  it('a let-down raises upset (it was a lesson only)', () => {
    expect(defaultGenome().mind.disappointUpset).toBe(1);
  });
});

describe('LK 6: bodies apart', () => {
  it('two standing on the same spot ease apart to spaceApart, both rooms', () => {
    for (const room of ['full', 'roam'] as const) {
      const { s, a, b } = pair(room, 100, 100);
      for (let k = 0; k < ticks(5); k++) {
        tickAffinityRules(s, a, b, []);
        tickAffinityRules(s, b, a, []);
      }
      expect(apart(a.pet, b.pet)).toBeGreaterThanOrEqual(a.genome.social.spaceApart - 0.5);
      expect(apart(a.pet, b.pet)).toBeLessThan(a.genome.social.spaceApart + 1);
    }
  });

  it('not asleep, not while walking over, not off what it is doing', () => {
    const { s, a, b } = pair('full', 100, 104);
    a.pet.asleep = true;
    tickAffinityRules(s, a, b, []);
    expect(a.pet.x).toBe(100);
    a.pet.asleep = false;
    a.pet.phase = 'approach';
    tickAffinityRules(s, a, b, []);
    expect(a.pet.x).toBe(100);
  });

  it('in the roaming room it eases away in depth too', () => {
    const { s, a, b } = pair('roam', 100, 100);
    b.pet.z = 64;
    for (let k = 0; k < ticks(3); k++) tickAffinityRules(s, a, b, []);
    expect(a.pet.z!).toBeLessThan(60);
  });
});

describe('LK: saves', () => {
  it('an old save loads: no company kept, and the old numbers take today\'s', () => {
    const s = createSim(2, undefined, 'full');
    addCritter(s);
    const raw = JSON.parse(serialize(s));
    for (const c of raw.critters) {
      delete c.social.company;
      delete c.social.sawMoving;
      c.genome.social.closePerSec = 0.003;
      c.genome.mind.disappointUpset = 0;
      for (const k of ['comeRise', 'sideBySidePerSec', 'takenDrop', 'avoidBelow', 'spaceApart']) delete c.genome.social[k];
    }
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded).not.toBeNull();
    for (const c of loaded!.critters) {
      expect(c.genome.social.closePerSec).toBe(defaultGenome().social.closePerSec);
      expect(c.genome.mind.disappointUpset).toBe(1);
      expect(c.genome.social.spaceApart).toBe(defaultGenome().social.spaceApart);
    }
    for (let k = 0; k < ticks(5); k++) step(loaded!);
    expect(RETUNED_LK.length).toBe(2);
  });

  it('a save made now keeps its company and loads', () => {
    const { s, a } = pair();
    a.social.company = 42;
    const back = deserialize(serialize(s));
    expect(back!.critters[0].social.company).toBe(42);
  });
});
