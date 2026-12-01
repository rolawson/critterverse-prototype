// HT, slice 3 (Rob, 11/29; research/ht-gp-gw-night.md, "The Garden's plants"): corn, the brassica, the datulip, and
// nectar on the flowering plants for slice 4's fliers.

import { afterEach, describe, expect, it } from 'vitest';
import { createSim } from './sim.ts';
import { noDeath, ticks } from './testkit.ts';
import type { Critter, SimState, WorldObject } from './types.ts';
import { CLASSES, VERBS } from './types.ts';
import { GRABBABLE, KIND_DEFS, LOAF_STATES, classIndexFor } from './world.ts';
import { HOOK_REACH } from './hearth.ts';
import { affordanceFor } from './things/affordance.ts';
import { applyEffect } from './effects.ts';
import { reachableFromFloor } from './action.ts';
import { setEffectOverrides } from './overrides.ts';
import { lulledAt, lullTimes, sleepLine } from './sleep.ts';
import { tickPlants } from './living/plants.ts';
import { bringOut, fromPool, lifeOk, plantsOf, retire } from './living/state.ts';
import { gardenCommand } from './living/actions.ts';
import { livingThings } from './living/index.ts';
import { eatenByCritter } from './living/animals.ts';
import { APPLE, BRASSICA, BRASSICA_GROWS, CORN, CORN_SLOTS, CRITTER_EFFECTS as E, DATULIP, DAYFLOWER, FOOD_OF, LIKE_BREAD, ROSE_BUSH, SHUFFLEBUG, TOMATO, eatsThing, hangsOutOfReach } from './living/kinds.ts';
import { NECTAR, nectarOf, sipNectar } from './nectar.ts';
import { COMMANDS } from './your-actions.ts';
import { ON_DASHBOARD_LATER } from './on-dashboard.ts';
import { apart } from './place.ts';
import { gx, gz } from './garden.ts';
import { deserialize, serialize } from './save.ts';

const hearth = (seed = 1): SimState => createSim(seed, noDeath(), 'hearth');
const things = (s: SimState, kind: string): WorldObject[] => s.objects.filter((o) => o.kind === kind && o.present);
const run = (s: SimState, sec: number): void => {
  for (let i = 0; i < ticks(sec); i++) tickPlants(s);
};
const breadBite = (s: SimState, me: Critter): number => {
  const bread = { kind: 'bread', cls: classIndexFor('bread', LOAF_STATES[0]), state: LOAF_STATES[0], present: true, x: 0, on: -1 } as unknown as WorldObject;
  return affordanceFor(s, me, 'eat', bread)!.drives!.hunger!;
};
const tall = (s: SimState): WorldObject[] => plantsOf(s, CORN).filter((o) => o.life?.phase === 'tall');
const byPhase = (s: SimState, phase: string): WorldObject[] => plantsOf(s, BRASSICA).filter((o) => o.life?.phase === phase);

afterEach(() => setEffectOverrides({}));

describe('HT slice 3: the Garden starts with corn, brassicas and a datulip, at the mock-up spots', () => {
  it('eight stalks in the two corn rows, six brassicas in the middle rows, the datulip grown and closed', () => {
    const s = hearth();
    const corn = plantsOf(s, CORN);
    expect(corn.length).toBe(8);
    expect(corn.map((o) => o.life!.phase).sort()).toEqual(['sprout', 'sprout', 'stalk', 'stalk', 'tall', 'tall', 'tall', 'tall']);
    expect(corn.every((o) => Math.abs(o.x - gx(168)) < 0.01 || Math.abs(o.x - gx(157)) < 0.01)).toBe(true);
    const br = plantsOf(s, BRASSICA);
    expect(br.length).toBe(6);
    expect(br.every((o) => Math.abs(o.x - gx(140)) < 0.01 || Math.abs(o.x - gx(124)) < 0.01)).toBe(true);
    const d = plantsOf(s, DATULIP);
    expect(d.length).toBe(1);
    expect(d[0].x).toBeCloseTo(gx(47));
    expect(d[0].z).toBeCloseTo(gz(161));
    run(s, 0.2);
    expect(d[0].state).toBe('closed');
    expect(CLASSES[d[0].cls]).toBe('datulip');
    for (const k of ['cornstalk', 'cob', 'brassica', 'brassicahead', 'datulip'] as const) {
      expect(ON_DASHBOARD_LATER[k], k).toBeDefined();
      expect(KIND_DEFS[k].away, k).toBe(true);
    }
    expect(GRABBABLE).toEqual(expect.arrayContaining(['cob', 'brassicahead']));
    expect(FOOD_OF.cob).toBe('grains');
    expect(FOOD_OF.brassicahead).toBe('greens');
    expect(COMMANDS.pick).toHaveProperty('critter');
  });
});

describe('HT slice 3: corn', () => {
  it('a tall stalk grows up to two cobs, each within a critter\'s reach, each with four bites', () => {
    const s = hearth();
    const everySec = CORN.phases.find((p) => p.id === 'tall')!.gives!.fruit!.everySec;
    const first = tall(s);
    const on = (st: WorldObject) => things(s, 'cob').filter((c) => c.life?.stem === st.id);
    run(s, everySec + 0.5);
    for (const st of first) expect(on(st).length).toBe(1);
    run(s, everySec);
    for (const st of first) expect(on(st).length).toBe(CORN_SLOTS.length);
    run(s, everySec * 2);
    for (const st of first) expect(on(st).length).toBe(CORN_SLOTS.length);
    const cobs = first.flatMap(on);
    for (const c of cobs) {
      expect(c.life?.left).toBe(4);
      expect(hangsOutOfReach(c)).toBe(false);
      expect(reachableFromFloor(s, c, 'grab')).toBe(true);
    }
    expect(CORN_SLOTS.every((p) => p.up <= HOOK_REACH)).toBe(true);
    expect(livingThings(s).find((v) => v.id === cobs[0].id)?.left).toBe(4);
  }, 90_000);

  it('a bite is a bite of bread (Rob\'s number when he set one); four bites eat it up; the stalk grows another', () => {
    const s = hearth();
    const everySec = CORN.phases.find((p) => p.id === 'tall')!.gives!.fruit!.everySec;
    run(s, everySec + 0.5);
    const me = s.critters[0];
    const cob = things(s, 'cob')[0];
    const stalk = cob.life!.stem!;
    expect(affordanceFor(s, me, 'eat', cob)?.drives?.hunger).toBeCloseTo(breadBite(s, me) * LIKE_BREAD.cob, 9);
    setEffectOverrides({ 'Bread|ate a bite of the bread|hunger|drives': -0.31 });
    expect(breadBite(s, me)).toBe(-0.31);
    expect(affordanceFor(s, me, 'eat', cob)?.drives?.hunger).toBeCloseTo(-0.31, 9);
    for (let i = 0; i < 3; i++) eatenByCritter(s, me, cob);
    expect(cob.present && cob.life?.left).toBe(1);
    expect(cob.life?.stem).toBe(stalk);
    eatenByCritter(s, me, cob);
    expect(cob.present).toBe(false);
    expect(things(s, 'cob').filter((c) => c.life?.stem === stalk).length).toBe(0);
    run(s, everySec + 0.5);
    expect(things(s, 'cob').filter((c) => c.life?.stem === stalk).length).toBe(1);
  }, 90_000);

  it('picked by you or a critter; left on the ground it is gone after a while, not while held', () => {
    const s = hearth();
    const everySec = CORN.phases.find((p) => p.id === 'tall')!.gives!.fruit!.everySec;
    run(s, everySec + 0.5);
    const [a, b] = things(s, 'cob');
    gardenCommand(s, { type: 'pick', id: a.id });
    expect(a.life?.stem).toBeUndefined();
    const me = s.critters[0];
    me.pet.holding = b.id;
    run(s, 0.2);
    expect(b.life?.stem).toBeUndefined();
    run(s, CORN.fruit!.goneSec! - 1);
    expect(a.present).toBe(true);
    run(s, 1.5);
    expect(a.present).toBe(false);
    expect(b.present).toBe(true);
    me.pet.holding = -1;
    run(s, CORN.fruit!.goneSec! + 1);
    expect(b.present).toBe(false);
    // (Food to a shuffle bug, grains, the GF rule: it may carry one home first.)
    expect(eatsThing(SHUFFLEBUG, 'cob')).toBe(true);
  }, 90_000);
});

describe('HT slice 3: the brassica', () => {
  it('its leaves are a small snack (half a bite of bread), eaten off the plant, and grow back one at a time up to six', () => {
    const s = hearth();
    run(s, 0.2);
    const me = s.critters[0];
    const p = byPhase(s, 'leaves')[0];
    expect(p.life?.leaves).toBe(BRASSICA_GROWS.leavesMost);
    expect(CLASSES[p.cls]).toBe('brassica');
    expect(affordanceFor(s, me, 'eat', p)?.drives?.hunger).toBeCloseTo(breadBite(s, me) * LIKE_BREAD.leaf, 9);
    setEffectOverrides({ 'Bread|ate a bite of the bread|hunger|drives': -0.31 });
    expect(affordanceFor(s, me, 'eat', p)?.drives?.hunger).toBeCloseTo(-0.155, 9);
    for (let i = 0; i < BRASSICA_GROWS.leavesMost; i++) eatenByCritter(s, me, p);
    expect(p.present).toBe(true);
    expect(p.life?.leaves).toBe(0);
    expect(CLASSES[p.cls]).toBe('bare brassica');
    expect(affordanceFor(s, me, 'eat', p)?.drives?.hunger).toBeUndefined();
    // (Watered or not, it grows a leaf a minute of growth; dry, a minute is a minute.)
    p.life!.wet = 0;
    run(s, BRASSICA_GROWS.leafEverySec + 0.5);
    expect(p.life?.leaves).toBe(1);
    expect(CLASSES[p.cls]).toBe('brassica');
    expect(livingThings(s).find((v) => v.id === p.id)?.leaves).toBe(1);
  });

  it('left to grow it makes a head (a meal, eaten once); cut, it grows leaves again; not taken, it flowers', () => {
    const s = hearth();
    run(s, 0.2);
    const me = s.critters[0];
    const [p, q] = byPhase(s, 'head');
    const head = things(s, 'brassicahead').find((h) => h.life?.stem === p.id)!;
    expect(head).toBeDefined();
    expect(affordanceFor(s, me, 'eat', head)?.drives).toMatchObject({ hunger: -0.6 });
    gardenCommand(s, { type: 'pick', id: head.id });
    run(s, 0.2);
    expect(p.life?.phase).toBe('leaves');
    eatenByCritter(s, me, head);
    expect(head.present).toBe(false);
    // (The other one's head isn't taken: at the end of `head` it flowers.)
    q.life!.wet = 0;
    run(s, BRASSICA.phases.find((x) => x.id === 'head')!.sec + 1);
    expect(q.life?.phase).toBe('flowering');
    expect(things(s, 'brassicahead').some((h) => h.life?.stem === q.id)).toBe(false);
  }, 90_000);

  it('in flower: four flowers, a small snack each, then bare; and nectar', () => {
    const s = hearth();
    run(s, 0.2);
    const me = s.critters[0];
    const f = byPhase(s, 'flowering')[0];
    expect(CLASSES[f.cls]).toBe('brassica in flower');
    expect(f.life?.flowers).toBe(BRASSICA_GROWS.flowers);
    expect(f.life?.nectar).toBe(NECTAR['brassica in flower']!.most);
    expect(affordanceFor(s, me, 'eat', f)?.drives?.hunger).toBeCloseTo(breadBite(s, me) * LIKE_BREAD.flower, 9);
    for (let i = 0; i < BRASSICA_GROWS.flowers; i++) eatenByCritter(s, me, f);
    expect(f.life?.flowers).toBe(0);
    expect(CLASSES[f.cls]).toBe('bare brassica');
    run(s, 0.2);
    expect(f.life?.nectar).toBeUndefined();
    // (After flowering, in leaf again.)
    f.life!.wet = 0;
    run(s, BRASSICA.phases.find((x) => x.id === 'flowering')!.sec);
    expect(f.life?.phase).toBe('leaves');
    expect(f.life?.flowers).toBeUndefined();
  }, 90_000);
});

describe('HT slice 3: nectar, one shared property', () => {
  it('the flowering plants carry it, full as they flower, refilling slowly; sipped, it goes down', () => {
    const s = hearth();
    run(s, 0.2);
    const rose = plantsOf(s, ROSE_BUSH).find((o) => o.state === 'bloom')!;
    const day = plantsOf(s, DAYFLOWER).find((o) => o.state === 'flower')!;
    expect(rose.life?.nectar).toBe(NECTAR['rose bush in bloom']!.most);
    expect(day.life?.nectar).toBe(NECTAR['dayflower in flower']!.most);
    // (Not in flower: none.)
    expect(plantsOf(s, TOMATO).every((o) => o.life?.nectar === undefined)).toBe(true);
    expect(plantsOf(s, DATULIP)[0].life?.nectar).toBeUndefined();
    expect(sipNectar(day)).toBe(1);
    expect(sipNectar(day, 5)).toBe(2);
    expect(sipNectar(day)).toBe(0);
    run(s, NECTAR['dayflower in flower']!.refillSec + 0.5);
    expect(day.life!.nectar!).toBeGreaterThanOrEqual(1);
    expect(day.life!.nectar!).toBeLessThan(1.1);
    expect(nectarOf(plantsOf(s, CORN)[0])).toBeUndefined();
  }, 90_000);
});

describe('HT slice 3: the datulip', () => {
  it('by day a closed tulip: looking eases upset as a flowering plant; it is bitten, not eaten up, and brings on a fever', () => {
    const s = hearth();
    run(s, 0.2);
    const me = s.critters[0];
    const d = plantsOf(s, DATULIP)[0];
    expect(affordanceFor(s, me, 'look', d)?.drives).toEqual({ ...E.flowerLook });
    const bite = affordanceFor(s, me, 'eat', d)!;
    expect(bite).toMatchObject({ sickens: 'fever', physical: 'none' });
    expect(bite.drives?.hunger).toBeUndefined();
    me.pet.target = d.id;
    me.pet.action = VERBS.indexOf('eat');
    applyEffect(s, me, 'eat', d, bite, []);
    expect(me.pet.fever).toBeGreaterThan(0);
    expect(d.present).toBe(true);
  });

  it('at night it opens; its scent lulls a critter nearby to sleep as the fountain does; by day again it closes', () => {
    const s = hearth();
    run(s, 0.2);
    const me = s.critters[0];
    const d = plantsOf(s, DATULIP)[0];
    const near = { x: d.x + 5, z: (d.z ?? 0) };
    const far = { x: d.x + me.genome.world.fountainLullRange + 40, z: (d.z ?? 0) };
    expect(lulledAt(s, me, near)).toBe(false);
    s.night = true;
    run(s, 0.2);
    expect(d.state).toBe('open');
    expect(CLASSES[d.cls]).toBe('open datulip');
    expect(d.life?.nectar).toBe(NECTAR['open datulip']!.most);
    expect(affordanceFor(s, me, 'look', d)?.drives).toEqual({ ...E.flowerLook });
    expect(lulledAt(s, me, near)).toBe(true);
    expect(sleepLine(s, me, near)).toBeCloseTo(me.genome.body.sleepAbove * me.genome.body.lullSleepShare, 9);
    expect(apart(far, d)).toBeGreaterThan(me.genome.world.fountainLullRange);
    expect(sleepLine(s, me, far)).toBe(me.genome.body.sleepAbove);
    me.pet.x = near.x;
    me.pet.z = near.z;
    expect(lullTimes(s, me)).toBe(me.genome.body.lullSleepTimes);
    s.night = false;
    run(s, 0.2);
    expect(d.state).toBe('closed');
    expect(lulledAt(s, me, near)).toBe(false);
  });

  it('it grows only by moonlight; most plants stop growing at night', () => {
    const s = hearth();
    // (The Garden's one datulip makes way: one at a time, its max.)
    retire(s, plantsOf(s, DATULIP)[0]);
    const seed = bringOut(s, fromPool(s, 'seed')!, gx(30), gz(195), { of: 'datulip', phase: 'seed', sec: 0, wet: 0, more: 0 });
    const tomato = plantsOf(s, TOMATO).find((o) => o.life?.phase === 'sprout')!;
    run(s, 2);
    expect(seed.life?.sec).toBe(0);
    const tSec = tomato.life!.sec;
    expect(tSec).toBeGreaterThan(0);
    s.night = true;
    run(s, 2);
    expect(seed.life!.sec).toBeGreaterThan(1.5);
    expect(tomato.life!.sec).toBe(tSec);
  });
});

describe('HT slice 3: saved and loaded', () => {
  it('night, the leaves, flowers, nectar and a cob\'s bites come back as they were', () => {
    const s = hearth();
    const everySec = CORN.phases.find((p) => p.id === 'tall')!.gives!.fruit!.everySec;
    run(s, everySec + 0.5);
    s.night = true;
    run(s, 0.2);
    for (const o of s.objects) if (o.life) expect(lifeOk(o, new Set(s.objects.map((x) => x.id))), o.kind).toBe(true);
    const back = deserialize(serialize(s));
    expect(back).not.toBeNull();
    expect(back!.night).toBe(true);
    const b = back!.objects.find((o) => o.kind === 'brassica' && o.life?.phase === 'flowering')!;
    expect(b.life?.flowers).toBe(BRASSICA_GROWS.flowers);
    expect(back!.objects.find((o) => o.kind === 'cob' && o.present)?.life?.left).toBe(4);
    expect(back!.objects.find((o) => o.kind === 'datulip')?.state).toBe('open');
  }, 90_000);
});

describe('HT slice 2 fixes (from the page check)', () => {
  it('a picked apple lets go of its spot on the tree, so the spot is free for the next', () => {
    const s = hearth();
    run(s, APPLE.phases.find((p) => p.id === 'tree')!.gives!.fruit!.everySec + 0.5);
    const a = things(s, 'apple')[0];
    expect(a.life?.slot).toBe(0);
    gardenCommand(s, { type: 'pick', id: a.id });
    expect(a.life?.stem).toBeUndefined();
    expect(a.life?.slot).toBeUndefined();
    expect(livingThings(s).find((v) => v.id === a.id)?.slot).toBeUndefined();
  }, 90_000);

  it('a rose bush blooming again with a reused rose logs it as a new bloom', () => {
    const s = hearth();
    run(s, 0.2);
    const bush = plantsOf(s, ROSE_BUSH).find((o) => o.state === 'bloom')!;
    const rose = things(s, 'rose').find((r) => r.life?.stem === bush.id)!;
    gardenCommand(s, { type: 'pick', id: rose.id });
    retire(s, rose);
    s.garden!.log.length = 0;
    run(s, ROSE_BUSH.phases.find((p) => p.id === 'buds')!.sec + 1);
    const again = s.garden!.log.filter((e) => e.kind === 'rose');
    expect(again.map((e) => e.what)).toContain('flowered');
    expect(again.map((e) => e.what)).not.toContain('went to seed');
  }, 90_000);
});
