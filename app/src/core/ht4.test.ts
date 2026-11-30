// HT, slice 4 (Rob, 11/29; research/ht-gp-gw-night.md, "The fliers"): the spotted bees and their hive, the honey jar,
// honey and `sweet`, the humming warb with its nest and eggs, the warb feeder; and the plants' speed fix.

import { describe, expect, it } from 'vitest';
import { createSim, step } from './sim.ts';
import { noDeath, ticks } from './testkit.ts';
import type { Critter, SimEvent, SimState, WorldObject } from './types.ts';
import { CLASSES } from './types.ts';
import { FLOOR, GRABBABLE, LOAF_STATES, UNMOVABLE, classIndexFor } from './world.ts';
import { FENCE, HOOK_REACH } from './hearth.ts';
import { FEEDER_SPOT, HIVE, NEST } from './garden.ts';
import { affordanceFor } from './things/affordance.ts';
import { applyEffect } from './effects.ts';
import { apart } from './place.ts';
import { tickLiving } from './living/index.ts';
import { gardenView, livingThings } from './living/index.ts';
import { plantsOf } from './living/state.ts';
import { spotHas, tickPlants } from './living/plants.ts';
import { gardenCommand } from './living/actions.ts';
import { BRASSICA } from './living/kinds.ts';
import { animalsOf, bringOut, fromPool, gardenOk, lifeOk } from './living/state.ts';
import { BEE, FEEDER_DEF, GOLDFISH, HIVE_DEF, HONEY_JAR_DEF, NEST_DEF, STING, WARB } from './living/kinds.ts';
import { feederOf, feederStore, hiveOf, hiveStore, jarOf, jarStore, nestStore, sting, tickStings } from './living/fliers.ts';
import { watchAnimal } from './living/classes.ts';
import { SWEET, isSweetKind } from './sweet.ts';
import { ON_DASHBOARD_LATER } from './on-dashboard.ts';
import { deserialize, serialize } from './save.ts';

const hearth = (seed = 1): SimState => createSim(seed, noDeath(), 'hearth');
const one = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind && o.present)!;
/** The Garden alone, tick by tick (the critters wait). */
const live = (s: SimState, sec: number, ev: SimEvent[] = []): void => {
  for (let i = 0; i < ticks(sec); i++) {
    s.tick++;
    tickLiving(s, ev);
  }
};
const steps = (s: SimState, sec: number): void => {
  for (let i = 0; i < ticks(sec); i++) step(s);
};
const breadBite = (s: SimState, me: Critter): number => {
  const bread = { kind: 'bread', cls: classIndexFor('bread', LOAF_STATES[0]), state: LOAF_STATES[0], present: true, x: 0, on: -1 } as unknown as WorldObject;
  return affordanceFor(s, me, 'eat', bread)!.drives!.hunger!;
};
/** Empty every flower's nectar (so only the one a test sets up has any). */
const drainFlowers = (s: SimState): void => {
  for (const o of s.objects) if (o.life?.nectar !== undefined) o.life.nectar = 0;
};
const pin = (me: Critter, x: number, z: number): void => {
  me.pet.x = x;
  me.pet.z = z;
  me.pet.perch = FLOOR;
  me.pet.asleep = false;
};

describe('HT slice 4: the speed fix', () => {
  it("a spot's warmth and light are asked again at most once a second", () => {
    const s = hearth();
    const a = spotHas(s, 100, 250);
    s.tick += 5;
    expect(spotHas(s, 100, 250)).toBe(a);
    s.tick += ticks(1);
    expect(spotHas(s, 100, 250)).not.toBe(a);
  });
});

describe('HT slice 4: the fliers start at home', () => {
  it('four bees at the hive, one warb on its nest, the hive with a little honey, the jar and feeder empty', () => {
    const s = hearth();
    expect(animalsOf(s, BEE).length).toBe(4);
    expect(animalsOf(s, WARB).length).toBe(1);
    for (const b of animalsOf(s, BEE)) expect(apart(b, HIVE)).toBeLessThan(1);
    expect(apart(animalsOf(s, WARB)[0], NEST)).toBeLessThan(1);
    expect(animalsOf(s, WARB)[0].life!.up).toBe(NEST.y);
    expect(hiveStore(s).honey).toBe(HIVE_DEF.startHoney);
    expect(jarStore(s).honeys).toBe(0);
    expect(feederStore(s).state).toBe('empty');
    expect(CLASSES[one(s, 'hive').cls]).toBe('beehive');
    expect(CLASSES[one(s, 'honeyjar').cls]).toBe('empty honey jar');
    expect(CLASSES[one(s, 'feeder').cls]).toBe('warb feeder');
    expect(GRABBABLE).toContain('honeyjar');
    for (const k of ['hive', 'feeder', 'bee', 'warb'] as const) expect(UNMOVABLE).toContain(k);
    for (const k of ['hive', 'bee', 'warb', 'honeyjar', 'feeder'] as const) expect(ON_DASHBOARD_LATER[k]).toBeDefined();
    // (The feeder hangs on the Hearth's side of the fence, its mouth within a critter's reach.)
    const f = one(s, 'feeder');
    expect(f.z).toBeLessThan(FENCE.z);
    expect(FEEDER_SPOT.hook).toBeLessThanOrEqual(HOOK_REACH);
  });
});

describe('HT slice 4: flying', () => {
  it('a bee flies over the fence to a flower in the Hearth, high while it travels, and down to sip', () => {
    const s = hearth();
    drainFlowers(s);
    const d = fromPool(s, 'dayflower')!;
    bringOut(s, d, 40, 160, { of: 'dayflower', phase: 'flower', sec: 0, wet: 0, grown: 0 }, 'flower');
    live(s, 0.2);
    d.life!.nectar = 3;
    let crossed = false;
    let highest = 0;
    for (let i = 0; i < ticks(90) && !crossed; i++) {
      s.tick++;
      tickLiving(s);
      for (const b of animalsOf(s, BEE)) {
        highest = Math.max(highest, b.life!.up ?? 0);
        if ((b.z ?? 0) < FENCE.z && b.state === 'sipping') crossed = true;
      }
    }
    expect(crossed).toBe(true);
    expect(highest).toBeGreaterThanOrEqual(BEE.flies!.cruise);
    expect(d.life!.nectar!).toBeLessThan(3);
  });
});

describe('HT slice 4: the bees and the hive', () => {
  it('they bring nectar home: about a honey every minute or two while flowers are out, up to six', () => {
    const s = hearth();
    hiveStore(s).honey = 0;
    steps(s, 240);
    // (The jar beside the hive fills from it as it goes: count both.)
    const perMin = (hiveStore(s).honey + jarStore(s).honeys) / 4;
    expect(perMin).toBeGreaterThan(0.4);
    expect(perMin).toBeLessThan(1.3);
    hiveStore(s).honey = 5.9;
    steps(s, 120);
    expect(hiveStore(s).honey).toBeLessThanOrEqual(HIVE_DEF.most);
  }, 30000);

  it('at night they go home and sleep (and the warb too)', () => {
    const s = hearth();
    live(s, 30);
    s.night = true;
    live(s, 90);
    for (const b of animalsOf(s, BEE)) {
      expect(b.state).toBe('asleep');
      expect(apart(b, HIVE)).toBeLessThan(1);
    }
    for (const w of animalsOf(s, WARB)) {
      expect(w.state).toBe('asleep');
      expect(apart(w, NEST)).toBeLessThan(1);
    }
  });

  it('watching one eases loneliness and boredom a little while it moves; at home only loneliness; the warb less than the goldfish', () => {
    expect(watchAnimal(BEE, true)).toEqual({ loneliness: -0.05, boredom: -0.04 });
    expect(watchAnimal(BEE, false)).toEqual({ loneliness: -0.05 });
    const s = hearth();
    const me = s.critters[0];
    const b = animalsOf(s, BEE)[0];
    b.state = 'flying';
    expect(affordanceFor(s, me, 'look', b)!.drives).toEqual({ loneliness: -0.05, boredom: -0.04 });
    b.state = 'asleep';
    expect(affordanceFor(s, me, 'look', b)!.drives).toEqual({ loneliness: -0.05 });
    expect(-watchAnimal(WARB, true).loneliness!).toBeLessThan(-watchAnimal(GOLDFISH, true).loneliness!);
  });
});

describe('HT slice 4: stings', () => {
  it('near the hive, now and then, not every time; never away from it; a sting is the cauldron burn and a fright, and a Caution on the hive', () => {
    const s = hearth();
    const me = s.critters[0];
    const hive = hiveOf(s)!;
    const ev: SimEvent[] = [];
    let stung = 0;
    for (let i = 0; i < ticks(300); i++) {
      s.tick++;
      pin(me, hive.x + 6, (hive.z ?? 0) - 4);
      const before = s.garden!.log.length;
      tickStings(s, ev);
      if (s.garden!.log.length > before && s.garden!.log.at(-1)!.what === 'stung a critter') stung++;
    }
    // (By chance: about 3% a second over five minutes, at most one in each 20 s.)
    expect(stung).toBeGreaterThan(0);
    expect(stung).toBeLessThanOrEqual(300 / STING.againSec);
    const far = hearth();
    const it = far.critters[0];
    for (let i = 0; i < ticks(300); i++) {
      far.tick++;
      pin(it, 120, 250);
      tickStings(far, []);
    }
    expect(far.garden!.log.some((e) => e.what === 'stung a critter')).toBe(false);
    // (The sting itself.)
    const t = hearth();
    const c = t.critters[0];
    const pain = c.chem.drives[5];
    const fear = c.chem.drives[6];
    expect(sting(t, c, hiveOf(t)!, animalsOf(t, BEE)[0], [])).toBe(true);
    expect(c.chem.drives[5] - pain).toBeCloseTo(c.genome.heat.cauldronBurn, 2);
    expect(c.chem.drives[6]).toBeGreaterThan(fear);
    expect(c.pet.blame?.thing).toBe(hiveOf(t)!.id);
    // (Not twice within its wait.)
    expect(sting(t, c, hiveOf(t)!, animalsOf(t, BEE)[0], [])).toBe(false);
  });

  it('knocking the hive likely gets it stung', () => {
    let stung = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const s = hearth(seed);
      const me = s.critters[0];
      const hive = hiveOf(s)!;
      const push = affordanceFor(s, me, 'push', hive)!;
      expect(push.physical).toBe('living');
      applyEffect(s, me, 'push', hive, push, []);
      if (s.garden!.log.some((e) => e.what === 'stung a critter' && e.by === me.id)) stung++;
    }
    expect(stung).toBeGreaterThan(2);
  });
});

describe('HT slice 4: the honey jar and honey (sweet)', () => {
  it('fills by the hive with only what the hive holds, a honey every few seconds, not in a critter\'s paws', () => {
    const s = hearth();
    const jar = jarOf(s)!;
    const hive = hiveOf(s)!;
    expect(apart(jar, hive)).toBeLessThanOrEqual(HONEY_JAR_DEF.fillWithin);
    drainFlowers(s);
    hiveStore(s).honey = 2.5;
    s.critters[0].pet.holding = jar.id;
    live(s, 10);
    expect(jarStore(s).honeys).toBe(0);
    s.critters[0].pet.holding = -1;
    live(s, HONEY_JAR_DEF.fillSec * 3 + 1);
    expect(jarStore(s).honeys).toBe(2);
    expect(hiveStore(s).honey).toBeCloseTo(0.5, 1);
    expect(CLASSES[jar.cls]).toBe('honey jar');
    // (Away from the hive it doesn't fill.)
    hiveStore(s).honey = 5;
    jar.x = 120;
    live(s, 10);
    expect(jarStore(s).honeys).toBe(2);
  });

  it('a honey eaten from it is a sweet: a little less hunger than a bite of bread, and upset and tiredness eased', () => {
    const s = hearth();
    const me = s.critters[0];
    const jar = jarOf(s)!;
    jarStore(s).honeys = 2;
    live(s, 0.2);
    const eat = affordanceFor(s, me, 'eat', jar)!;
    expect(eat.drives!.hunger).toBeCloseTo(breadBite(s, me) * SWEET.hungerShare, 5);
    expect(-eat.drives!.hunger!).toBeLessThan(-breadBite(s, me));
    expect(eat.drives!.distress).toBe(-SWEET.calm);
    expect(eat.drives!.tiredness).toBe(-SWEET.rest);
    expect(isSweetKind('honeyjar')).toBe(true);
    expect(isSweetKind('melon')).toBe(false);
    applyEffect(s, me, 'eat', jar, eat, []);
    applyEffect(s, me, 'eat', jar, eat, []);
    expect(jarStore(s).honeys).toBe(0);
    expect(jar.state).toBe('empty');
    expect(affordanceFor(s, me, 'eat', jar)).toBeNull();
  });
});

describe('HT slice 4: the feeder and the warb', () => {
  it('a tomato put in by your hand turns to nectar; an apple does not go in; the jar pours a honey in', () => {
    const s = hearth();
    const f = feederOf(s)!;
    const tomato = fromPool(s, 'tomato')!;
    bringOut(s, tomato, 150, 140, { of: 'tomato', phase: 'ripe', sec: 0 }, 'ripe');
    steps(s, 0.2);
    step(s, [{ type: 'move', id: tomato.id, x: f.x + 2, z: (f.z ?? 0) - 2 }]);
    steps(s, 0.3);
    expect(feederStore(s).state).toBe('food');
    expect(tomato.present).toBe(false);
    steps(s, FEEDER_DEF.turnSec + 1);
    expect(feederStore(s).state).toBe('nectar');
    expect(feederStore(s).sips).toBe(FEEDER_DEF.sips);
    // (An apple is too big.)
    const t = hearth();
    const ft = feederOf(t)!;
    const apple = fromPool(t, 'apple')!;
    bringOut(t, apple, 150, 140, { of: 'apple', phase: 'ripe', sec: 0 }, 'ripe');
    steps(t, 0.2);
    step(t, [{ type: 'move', id: apple.id, x: ft.x + 2, z: (ft.z ?? 0) - 2 }]);
    steps(t, 0.3);
    expect(feederStore(t).state).toBe('empty');
    expect(apple.present).toBe(true);
    // (The jar, with honey, put down by it, pours one in.)
    const jar = jarOf(t)!;
    jarStore(t).honeys = 3;
    step(t, [{ type: 'move', id: jar.id, x: ft.x - 2, z: (ft.z ?? 0) - 3 }]);
    steps(t, 0.3);
    expect(jarStore(t).honeys).toBe(2);
    expect(feederStore(t).state).toBe('food');
    // (A critter can't drink from it.)
    expect(affordanceFor(t, t.critters[0], 'eat', ft)).toBeNull();
  });

  it('the warb comes to drink the nectar in the feeder', () => {
    const s = hearth();
    drainFlowers(s);
    const w = animalsOf(s, WARB)[0];
    w.life!.force = 0.5;
    feederStore(s).state = 'nectar';
    feederStore(s).sips = 4;
    let sipped = false;
    for (let i = 0; i < ticks(120) && !sipped; i++) {
      s.tick++;
      tickLiving(s);
      sipped = feederStore(s).sips < 4;
    }
    expect(sipped).toBe(true);
    expect(apart(w, feederOf(s)!)).toBeLessThan(2);
  });

  it('a full, grown warb on its nest lays eggs that hatch into more warbs, three at most', () => {
    const s = hearth();
    drainFlowers(s);
    const w = animalsOf(s, WARB)[0];
    for (let i = 0; i < ticks(NEST_DEF.eggWaitSec * 3 + NEST_DEF.hatchSec + 30); i++) {
      s.tick++;
      for (const a of animalsOf(s, WARB)) a.life!.force = 1;
      w.life!.act = 'rest at home';
      w.life!.actUntil = s.tick + 10;
      tickLiving(s);
      expect(animalsOf(s, WARB).length + nestStore(s).eggs.length).toBeLessThanOrEqual(WARB.maxPop);
    }
    expect(animalsOf(s, WARB).length).toBeGreaterThanOrEqual(2);
  }, 20000);

  it('it sings now and then, easing loneliness and boredom a little nearby', () => {
    const s = hearth();
    const me = s.critters[0];
    const w = animalsOf(s, WARB)[0];
    w.state = 'flying';
    let sang = false;
    for (let i = 0; i < ticks(300) && !sang; i++) {
      s.tick++;
      w.x = me.pet.x + 5;
      w.z = (me.pet.z ?? 0) + 5;
      w.life!.act = 'wander';
      w.life!.goal = { x: w.x, z: w.z };
      const lonely = me.chem.drives[3];
      tickLiving(s);
      if (s.garden!.log.at(-1)?.what === 'sang') {
        sang = true;
        expect(me.chem.drives[3]).toBeLessThan(lonely);
      }
    }
    expect(sang).toBe(true);
  });
});

describe('HT slice 4: a slice 3 gap, the brassica\'s cut stump', () => {
  it('a brassica whose head was taken says so (saved) until it grows its next head; one that never had one does not', () => {
    const s = hearth();
    for (let i = 0; i < 2; i++) tickPlants(s);
    const heads = plantsOf(s, BRASSICA).filter((o) => o.life?.phase === 'head');
    const leafy = plantsOf(s, BRASSICA).find((o) => o.life?.phase === 'leaves')!;
    const p = heads[0];
    const head = s.objects.find((h) => h.kind === 'brassicahead' && h.present && h.life?.stem === p.id)!;
    gardenCommand(s, { type: 'pick', id: head.id });
    for (let i = 0; i < 2; i++) tickPlants(s);
    expect(p.life!.phase).toBe('leaves');
    expect(p.life!.cut).toBe(true);
    expect(leafy.life!.cut).toBeUndefined();
    expect(livingThings(s).find((v) => v.id === p.id)!.cut).toBe(true);
    const t = deserialize(serialize(s));
    expect(t.objects.find((o) => o.id === p.id)!.life!.cut).toBe(true);
    // (Its next head: the stump is gone.)
    p.life!.phase = 'head';
    p.life!.sec = 0;
    p.life!.grown = 0;
    for (let i = 0; i < 2; i++) tickPlants(s);
    expect(p.life!.cut).toBeUndefined();
  });
});

describe('HT slice 4: saved and read back', () => {
  it('the hive, the jar, the nest, the feeder and the fliers keep through a save', () => {
    const s = hearth();
    steps(s, 20);
    hiveStore(s).honey = 3.5;
    jarStore(s).honeys = 2;
    nestStore(s).eggs = [12];
    feederStore(s).state = 'nectar';
    feederStore(s).sips = 3;
    const t = deserialize(serialize(s));
    expect(gardenOk(t)).toBe(true);
    expect(t.garden!.hive!.honey).toBe(3.5);
    expect(t.garden!.jar!.honeys).toBe(2);
    expect(t.garden!.nest!.eggs).toEqual([12]);
    expect(t.garden!.feeder!.sips).toBe(3);
    const ids = new Set(t.objects.map((o) => o.id));
    for (const b of animalsOf(t, BEE)) expect(lifeOk(b, ids)).toBe(true);
    const v = livingThings(t).find((x) => x.thing === 'bee')!;
    expect(v.up).toBeGreaterThan(0);
    const g = gardenView(t)!;
    expect(g.hive!.honey).toBe(3.5);
    expect(g.nest.eggs.length).toBe(1);
    expect(g.feeder!.state).toBe('nectar');
  });
});
