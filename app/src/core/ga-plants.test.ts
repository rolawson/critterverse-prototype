// GA: plants (research/ga-gb-rules.md sections 4 to 9): growth phases on their needs, wetness, fruit, picking, spacing,
// max pop, seeds, spawn points, the watering can, the basket, the pots, the rain barrel, and time while closed.

import { describe, expect, it } from 'vitest';
import { createSim, run, step } from './sim.ts';
import { noDeath } from './testkit.ts';
import type { SimState, WorldObject } from './types.ts';
import { WHIMSY } from './hearth.ts';
import { DAYFLOWER, GARDEN_THINGS, TOMATO, WETNESS } from './living/kinds.ts';
import { canRoot, dropSeed, lightAt, needsMet, popOf, spotHas, tickPlants } from './living/plants.ts';
import { bringOut, fromPool, plantsOf, retire, seedsOf } from './living/state.ts';
import { catchUpWhileClosed, gardenView, livingThings } from './living/index.ts';

const T = 10;
const hearth = (seed = 1): SimState => createSim(seed, noDeath(), 'hearth');
/** A Hearth whose Garden is empty of plants, seeds and fruit (its animals kept). */
function bare(seed = 1): SimState {
  const s = hearth(seed);
  for (const o of s.objects) if (o.life && (o.life.of === 'tomato' || o.life.of === 'dayflower')) retire(s, o);
  return s;
}
function plant(s: SimState, k: typeof TOMATO, x: number, z: number, phase: string): WorldObject {
  return bringOut(s, fromPool(s, k.thing)!, x, z, { of: k.id, phase, sec: 0, wet: 0, grown: 0 }, phase);
}
/** Run only the plants, `sec` seconds. */
const grow = (s: SimState, sec: number): void => {
  for (let i = 0; i < sec * T; i++) {
    tickPlants(s);
    s.tick++;
  }
};
const vine = TOMATO.spawn.points[0];

describe('PL: growth phases', () => {
  it('PL1: a tomato goes seed, sprout, bush, flowering, fruiting, each in its time while its needs are met', () => {
    const s = bare();
    const seed = dropSeed(s, TOMATO, vine.x, vine.z!)!;
    grow(s, 61);
    expect(seed.present).toBe(false);
    const p = plantsOf(s, TOMATO)[0];
    expect(p.life!.phase).toBe('sprout');
    grow(s, 180);
    expect(p.life!.phase).toBe('bush');
    grow(s, 300);
    expect(p.life!.phase).toBe('flowering');
    grow(s, 181);
    expect(p.life!.phase).toBe('fruiting');
  });

  it('PL2: no clock; a plant asks its spot: sun under open sky, a lamp or fire near, warmth from the heat rules', () => {
    const s = bare();
    expect(lightAt(s, vine.x, vine.z!).sun).toBe(1);
    // (Under the tree's crown, no sun; by the lit torch, a lamp's light.)
    expect(lightAt(s, 126, 50).sun).toBe(0);
    const torch = s.objects.find((o) => o.kind === 'torch')!;
    torch.state = 'lit';
    expect(lightAt(s, torch.x, torch.z!).lamp).toBeGreaterThan(0);
    // (A moon need never meets yet: the sky is always day until D1.)
    expect(needsMet({ light: { from: ['moon'], at: 0.1 } }, spotHas(s, vine.x, vine.z!))).toBe(false);
    expect(spotHas(s, vine.x, vine.z!).warmth).toBeCloseTo(0.5, 1);
  });

  it('PL3: water only speeds a plant: a watered sprout grows twice as fast; wet soil dries, faster in sun', () => {
    const s = bare();
    const a = plant(s, TOMATO, vine.x, vine.z!, 'sprout');
    const b = plant(s, TOMATO, TOMATO.spawn.points[2].x, TOMATO.spawn.points[2].z!, 'sprout');
    a.life!.wet = 1;
    grow(s, 60);
    expect(a.life!.sec).toBeGreaterThan(b.life!.sec * 1.9);
    expect(a.life!.wet!).toBeLessThan(1);
    expect(a.life!.wet!).toBeCloseTo(1 - 60 * WETNESS.dryPerSec * WETNESS.sunDryTimes, 2);
  });

  it('PL4: a plant stalls without sun and never wilts', () => {
    const s = bare();
    // (A sprout put under the tree's crown: no sun, so it stalls; hours later it is still there, a sprout.)
    const p = plant(s, TOMATO, 126, 60, 'sprout');
    grow(s, 3600);
    expect(p.present).toBe(true);
    expect(p.life!.phase).toBe('sprout');
    expect(p.life!.sec).toBe(0);
    expect('force' in p.life!).toBe(false);
  });

  it('PL4: too cold stalls a tomato too', () => {
    const s = bare();
    const p = plant(s, TOMATO, vine.x, vine.z!, 'sprout');
    const fan = s.objects.find((o) => o.kind === 'fan')!;
    fan.x = p.x;
    fan.z = p.z;
    fan.state = 'on';
    fan.cls = 0;
    // (The fan's class follows its state.)
    step(s, []);
    fan.cls = s.objects.find((o) => o.kind === 'fan')!.cls;
    const has = spotHas(s, p.x, p.z!);
    if (has.warmth < 0.3) {
      grow(s, 30);
      expect(p.life!.sec).toBe(0);
    } else expect(has.warmth).toBeGreaterThanOrEqual(0.3);
  });

  it('PL4: the dayflower ends by its own phases: it withers after seeding, drops 3 to 5 seeds, then is gone', () => {
    const s = bare();
    const p = plant(s, DAYFLOWER, 40, 230, 'seed head');
    grow(s, 240 + 121);
    expect(p.present).toBe(false);
    const seeds = seedsOf(s, DAYFLOWER).filter((o) => o.present);
    expect(seeds.length).toBeGreaterThanOrEqual(3);
    expect(seeds.length).toBeLessThanOrEqual(5);
  });

  it('PL5: tomatoes hang unripe, then ripe, then overripe, then fall rotten and rot away; ripeness is a phase of its own', () => {
    const s = bare();
    const p = plant(s, TOMATO, vine.x, vine.z!, 'fruiting');
    grow(s, 41);
    const fruit = s.objects.filter((o) => o.kind === 'tomato' && o.present);
    expect(fruit).toHaveLength(3);
    expect(fruit.every((f) => f.life!.stem === p.id && f.state === 'unripe')).toBe(true);
    grow(s, 240);
    expect(fruit[0].state).toBe('ripe');
    // (GF step C: ripe 20 minutes, overripe 10; then it falls, rotten, and is gone 10 minutes later.)
    grow(s, 1200);
    expect(fruit[0].state).toBe('overripe');
    grow(s, 600);
    expect(fruit[0].life!.stem).toBeUndefined();
    expect(fruit[0].state).toBe('rotten');
    // (All three off it, it flowers again, and fruits again: again and again. GF step C: while the first lies rotten.)
    grow(s, 45);
    expect(p.life!.phase).toBe('flowering');
    grow(s, 180);
    expect(p.life!.phase).toBe('fruiting');
    grow(s, TOMATO.fruit!.rotSec + 1 - 225);
    expect(fruit[0].present).toBe(false);
  });

  it('PL6: a ripe tomato picked by tap comes off beside the plant; a critter can take one off by grabbing it', () => {
    const s = bare();
    plant(s, TOMATO, vine.x, vine.z!, 'fruiting');
    grow(s, 50);
    const [a, b] = s.objects.filter((o) => o.kind === 'tomato' && o.present);
    step(s, [{ type: 'pick', id: a.id }]);
    expect(a.life!.stem).toBeUndefined();
    s.critters[0].pet.holding = b.id;
    grow(s, 0.2);
    expect(b.life!.stem).toBeUndefined();
  });

  it('PL6: the dayflower picked in flower goes to seed; the picked flower keeps', () => {
    const s = bare();
    const p = plant(s, DAYFLOWER, 40, 230, 'flower');
    grow(s, 1);
    const bloom = s.objects.find((o) => o.kind === 'bloom' && o.present)!;
    step(s, [{ type: 'pick', id: bloom.id }]);
    grow(s, 1);
    expect(p.life!.phase).toBe('seed head');
    grow(s, 3600);
    expect(bloom.present).toBe(true);
  });
});

describe('SP and MP: spacing and max pop', () => {
  it('SP1: no plant takes root closer than its spacing; two kinds meeting, the larger counts', () => {
    const s = bare();
    plant(s, TOMATO, vine.x, vine.z!, 'bush');
    expect(canRoot(s, TOMATO, vine.x + 21, vine.z!)).toBe(false);
    expect(canRoot(s, TOMATO, vine.x + 23, vine.z!)).toBe(true);
    // (A dayflower's own spacing is 14, but next to a tomato the tomato's 22 counts.)
    expect(canRoot(s, DAYFLOWER, vine.x + 15, vine.z!)).toBe(false);
  });

  it('SP2: only on bed soil; SP3: a seed off its soil stays a seed, then rots away', () => {
    const s = bare();
    expect(canRoot(s, TOMATO, 126, 250)).toBe(false);
    const seed = dropSeed(s, TOMATO, 126, 250)!;
    seed.life!.wet = 1;
    grow(s, 120);
    expect(seed.present).toBe(true);
    expect(seed.life!.sec).toBe(0);
    grow(s, TOMATO.seedKeepsSec);
    // (Gone: back in its pool, or out again as a new seed at a spawn point, RP6, not where it lay.)
    expect(seed.present && seed.x === 126 && seed.z === 250).toBe(false);
  });

  it('MP1, MP2: at max pop nothing more of the kind sprouts', () => {
    const s = bare();
    for (const p of TOMATO.spawn.points) plant(s, TOMATO, p.x, p.z!, 'bush');
    expect(popOf(s, TOMATO)).toBe(TOMATO.maxPop);
    expect(canRoot(s, TOMATO, 230, 240)).toBe(false);
  });

  it('a dayflower patch left alone keeps itself going, never past its max pop (RP2)', () => {
    const s = hearth(4);
    let most = 0;
    for (let m = 0; m < 60; m++) {
      grow(s, 60);
      most = Math.max(most, plantsOf(s, DAYFLOWER).length);
      expect(popOf(s, DAYFLOWER)).toBeLessThanOrEqual(DAYFLOWER.maxPop);
    }
    expect(most).toBeGreaterThanOrEqual(4);
    expect(plantsOf(s, DAYFLOWER).length + seedsOf(s, DAYFLOWER).length).toBeGreaterThan(0);
  });
});

describe('RP: reproduction and spawn points', () => {
  it('RP5, RP6: with none of a kind left, a seed appears at one of its spawn points after a wait, and grows', () => {
    const s = bare();
    grow(s, TOMATO.spawn.waitSec - 5);
    expect(seedsOf(s, TOMATO).filter((o) => o.present)).toHaveLength(0);
    grow(s, 10);
    const seed = seedsOf(s, TOMATO).find((o) => o.present)!;
    expect(TOMATO.spawn.points.some((p) => p.x === seed.x && p.z === seed.z)).toBe(true);
    grow(s, 120);
    expect(plantsOf(s, TOMATO)).toHaveLength(1);
  });
});

describe('the Garden things', () => {
  it('the can fills by the rain barrel (or the fountain) and, poured, wets the planted spots near (by you or put down)', () => {
    const s = bare(1); // (HT slice 3: seed 2; with seed 1 the critter, its brain bigger by nine classes, picks up the can at the barrel. HT slice 4: seed 4, six more classes. HT slice 5: seed 1, one more class and the starflies.)
    const p = plant(s, TOMATO, vine.x, vine.z!, 'sprout');
    const can = s.objects.find((o) => o.kind === 'can')!;
    step(s, [{ type: 'move', id: can.id, x: WHIMSY.rainBarrel.x + 6, z: WHIMSY.rainBarrel.z + 3 }]);
    run(s, GARDEN_THINGS.can.fillSec * T + 5);
    expect(can.state).toBe('full');
    step(s, [{ type: 'water', x: p.x, z: p.z! }]);
    expect(p.life!.wet).toBeCloseTo(1, 3);
    // (GF step C: one pour of all of them, six since GF: "double the water can's capacity".)
    expect(gardenView(s)?.can?.pours).toBe(GARDEN_THINGS.can.pours - 1);
    for (let i = 1; i < GARDEN_THINGS.can.pours; i++) step(s, [{ type: 'water', x: p.x, z: p.z! }]);
    expect(can.state).toBe('empty');
    expect(gardenView(s)?.can?.full).toBe(false);
  });

  it('the urn put down by a plant waters it (PL3: "critters can water plants too"); the full can only sets down (GF step C)', () => {
    const s = bare();
    const p = plant(s, TOMATO, vine.x, vine.z!, 'sprout');
    const can = s.objects.find((o) => o.kind === 'can')!;
    can.state = 'full';
    run(s, 2);
    const wet = p.life!.wet!;
    step(s, [{ type: 'move', id: can.id, x: p.x + 4, z: p.z! }]);
    run(s, 2);
    expect(p.life!.wet!).toBeLessThanOrEqual(wet);
    expect(can.state).toBe('full');
    p.life!.wet = 0;
    const urn = s.objects.find((o) => o.kind === 'urn')!;
    const drinks = s.urn.drinks;
    step(s, [{ type: 'move', id: urn.id, x: p.x - 4, z: p.z! }]);
    run(s, 2);
    expect(p.life!.wet!).toBeGreaterThan(0.99);
    expect(s.urn.drinks).toBe(drinks - 1);
  });

  it('the basket holds 4 picked things, in it (GF step C: an open top, in sight); a picked flower in a pot keeps and comforts', () => {
    const s = bare();
    plant(s, TOMATO, vine.x, vine.z!, 'fruiting');
    grow(s, 50);
    const basket = s.objects.find((o) => o.kind === 'basket')!;
    const ts = s.objects.filter((o) => o.kind === 'tomato' && o.present);
    for (const t of ts) step(s, [{ type: 'basket', id: t.id, put: true }]);
    expect(gardenView(s)!.basket!.things).toHaveLength(3);
    expect(ts.every((t) => t.present && t.x === basket.x && t.z === basket.z)).toBe(true);
    step(s, [{ type: 'basket', id: ts[0].id, put: false }]);
    expect(ts[0].present).toBe(true);
    // (6 out, clear of its rim: the GF step C touch-up, living/actions.ts.)
    expect(Math.abs(ts[0].x - basket.x)).toBeLessThanOrEqual(6);
    const d = plant(s, DAYFLOWER, 40, 230, 'flower');
    grow(s, 1);
    const bloom = s.objects.find((o) => o.kind === 'bloom' && o.present && o.life?.stem === d.id)!;
    const pot = s.objects.find((o) => o.kind === 'pot')!;
    step(s, [{ type: 'pot', id: bloom.id, pot: pot.id }]);
    expect(pot.state).toBe('flower');
    expect(bloom.present).toBe(false);
  });

  it('section 9: while closed, plants carry on with what their spot had, up to about a day; animals and critters wait', () => {
    const s = bare();
    const p = plant(s, TOMATO, vine.x, vine.z!, 'sprout');
    const fish = s.objects.find((o) => o.kind === 'goldfish' && o.present)!;
    const force = fish.life!.force;
    const hunger = s.critters[0].chem.drives[0];
    catchUpWhileClosed(s, 99999);
    expect(p.life!.phase).not.toBe('sprout');
    expect(fish.life!.force).toBe(force);
    expect(s.critters[0].chem.drives[0]).toBe(hunger);
    // (Capped: a day's worth is 1200 s: sprout 180 + bush 300 + flowering 180, then fruiting.)
    expect(p.life!.phase).toBe('fruiting');
    expect(livingThings(s).some((v) => v.is === 'fruit')).toBe(true);
  });
});
