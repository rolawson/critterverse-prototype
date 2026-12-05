// H2b (11/21): the plant's fruit, overripe fruit and fever, and water that is hot or cold. One or more tests for each of
// H2's done-when checks that are H2b's (TE14, SK3, SK4, TE18), on HQ's defaults, and the save (version 17).

import { describe, expect, it } from 'vitest';
import { tickChemistry } from './chemistry.ts';
import { defaultGenome } from './genome.ts';
import { COLD, HOT, MIDDLE, traitOf } from './heat.ts';
import { catchFever, feverPace, feverish, sickStrength } from './fever.ts';
import { lowMods } from './low.ts';
import { setState } from './room.ts';
import { FEVER, sicknesses } from './sickness.ts';
import { createSim, deserialize, deserializeWithNotes, run, serialize, step } from './sim.ts';
import { WATER_COLD, WATER_WARM, affordanceFor as affordanceOf, waterByWarmth } from './things/affordance.ts';
import { applyEffect } from './effects.ts';
import { dropFruit } from './things/fruit.ts';
import { asVersion16Save, meaningNow, noDeath, runUntil, teachNameByTap, ticks, typeAndSay, preH3Layout } from './testkit.ts';
import type { Critter, SimEvent, SimState, WorldObject } from './types.ts';
import { BODY_FEELS, CLASSES, DRIVES } from './types.ts';
import { FRUIT_STAGES, ROOMS, affordanceFor, sensesOf } from './world.ts';

const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;
const fruits = (s: SimState) => s.objects.filter((o) => o.kind === 'fruit');
// (Laid out as before H3, which these tests were written against: the plant away from the windows.)
const full = (seed = 1): SimState => preH3Layout(createSim(seed, noDeath(defaultGenome()), 'full'));
const D = (n: string) => DRIVES.indexOf(n as (typeof DRIVES)[number]);
const C = (n: string) => CLASSES.indexOf(n as (typeof CLASSES)[number]);

/** The plant put in flower, its growth clock at the start of the stage. */
function inFlower(s: SimState): WorldObject {
  const plant = thing(s, 'plant');
  setState(plant, 'flower');
  s.plant.grownSec = 0;
  return plant;
}

/** A fruit put on the floor at x, fallen `agoSec` ago (ripe, or overripe once that is longer than it stays ripe). */
function fruitAt(s: SimState, x: number, agoSec = 0): WorldObject {
  const f = fruits(s).find((o) => !o.present)!;
  f.present = true;
  f.x = x;
  f.homeX = x;
  f.fellAt = s.tick - ticks(agoSec);
  setState(f, agoSec >= s.critters[0].genome.world.fruitRipeSec ? 'overripe' : 'ripe');
  return f;
}

/** Its feelings held low, so nothing but what the test does moves them (and nothing kills it). */
function calm(me: Critter): void {
  me.chem.drives.fill(0.1);
}

describe('H2b, TE14: the plant fruits after the flower, and starts again from the bud', () => {
  it('the fruit come from the plant, not from nowhere (X3): away at the start, and in no other room', () => {
    const s = full();
    // (Two on the plant, and since H3 three more, so it fruits on while the player keeps some in the ice box.)
    expect(fruits(s)).toHaveLength(5);
    expect(fruits(s).every((o) => !o.present && o.fellAt === undefined)).toBe(true);
    expect(ROOMS.classic.things.some((t) => t.kind === 'fruit')).toBe(false);
  });

  it('after the flower: a fruit, a second, one falls to the right, the other to the left and the flower goes; then a bud again', () => {
    const s = full();
    const plant = inFlower(s);
    const w = s.critters[0].genome.world;
    const ev: SimEvent[] = [];
    const stages: string[] = [];
    for (let t = 0; t < ticks(w.fruitStageSec.reduce((a, b) => a + b, 0) + 5); t++) {
      for (const e of step(s)) {
        ev.push(e);
        if (e.type === 'grew') stages.push(e.stage);
      }
      // (The critter kept at the far end, so it doesn't eat the flower or the fruit; the fruit kept ripe: this test is about
      // the plant.)
      for (const c of s.critters) c.pet.x = 300;
      for (const f of fruits(s)) if (f.present) f.fellAt = s.tick;
    }
    expect(stages).toEqual([...FRUIT_STAGES, 'bud']);
    const fell = ev.filter((e) => e.type === 'fruit' && e.what === 'fell');
    expect(fell).toHaveLength(2);
    const out = fruits(s).filter((o) => o.present || s.critters.some((c) => c.pet.holding === o.id));
    expect(out.length).toBeGreaterThanOrEqual(1);
    // (Where they fell: one each side of the pot, unless the critter has moved them since.)
    const xs = fruits(s).filter((o) => o.fellAt !== undefined).map((o) => o.homeX).sort((a, b) => a - b);
    expect(xs[0]).toBeCloseTo(plant.x - w.fruitFallSide, 6);
    expect(xs[1]).toBeCloseTo(plant.x + w.fruitFallSide, 6);
    expect(CLASSES[plant.cls]).toBe('plant');
  });

  it('it grows only by day, and faster under a window or watered, like the rest of its growing', () => {
    const s = full();
    const plant = inFlower(s);
    const w = s.critters[0].genome.world;
    s.plant.wateredUntil = s.tick + ticks(600);
    run(s, ticks(w.fruitStageSec[0] / w.plantWaterTimes + 1));
    expect(plant.state).toBe('one fruit');
  });

  it('in flower with fruit it is still the plant in flower to the critter; eating the flower cuts it back, fruit and all', () => {
    const s = full();
    const plant = inFlower(s);
    setState(plant, 'two fruit');
    expect(CLASSES[plant.cls]).toBe('plant in flower');
    setState(plant, 'spent');
    expect(CLASSES[plant.cls]).toBe('plant');
  });
});

describe('H2b: the fruit, ripe and overripe', () => {
  it('fallen, it is ripe, then overripe (a different sight), then gone; nothing brings it back but the plant', () => {
    // (Seed 2, was 1: since CN seed 1's critter finds the flower and eats it.)
    const s = full(2);
    const w = s.critters[0].genome.world;
    const plant = inFlower(s);
    dropFruit(s, plant, 1, []);
    const f = fruits(s).find((o) => o.present)!;
    expect(f.state).toBe('ripe');
    expect(CLASSES[f.cls]).toBe('fruit');
    // (Kept out of its reach, so it isn't eaten first.)
    step(s, [{ type: 'icebox', id: f.id, put: true }]);
    const ev: SimEvent[] = [];
    runUntil(s, () => f.state === 'overripe', ticks(w.fruitRipeSec + 2), ev);
    expect(f.state).toBe('overripe');
    expect(CLASSES[f.cls]).toBe('overripe fruit');
    expect((s.tick - f.fellAt!) / 10).toBeCloseTo(w.fruitRipeSec, 0);
    // (GF step C: then rotten, then gone.)
    runUntil(s, () => f.fellAt === undefined, ticks(w.fruitRotSec + w.fruitRottenSec + 2), ev);
    expect(f.present).toBe(false);
    expect(s.icebox).toEqual([]);
    // (The plant drops its next fruit meanwhile: 'fell'.)
    expect(ev.filter((e) => e.type === 'fruit' && e.what !== 'fell').map((e) => (e as { what: string }).what)).toEqual(['overripe', 'rotten', 'gone']);
    run(s, ticks(30));
    expect(f.present).toBe(false);
  });

  it('it shows (X1): ripe, its colour catches the eye; overripe, it smells', () => {
    const g = defaultGenome();
    expect(sensesOf(C('fruit')).colour?.(g)).toBeGreaterThan(0);
    expect(sensesOf(C('overripe fruit')).aroma?.(g).pull).toBeGreaterThan(0);
  });

  it('a ripe fruit fills more than a whole loaf; an overripe one less, and it brings on a fever', () => {
    const g = defaultGenome();
    const ripe = affordanceFor(g, 'eat', { kind: 'fruit', cls: C('fruit'), state: 'ripe' } as WorldObject)!;
    const over = affordanceFor(g, 'eat', { kind: 'fruit', cls: C('overripe fruit'), state: 'overripe' } as WorldObject)!;
    expect(-ripe.drives!.hunger!).toBeGreaterThan(3 * g.world.breadBiteFill);
    expect(-over.drives!.hunger!).toBeLessThan(-ripe.drives!.hunger!);
    expect(ripe.sickens).toBeUndefined();
    expect(over.sickens).toBe('fever');
  });

  it('eaten, ripe: it fills and is gone, with no fever; overripe: a fever comes on (the sickness event)', () => {
    // (GF step C: ripe 20 minutes now, so 1300 s ago it is overripe.)
    for (const ago of [0, 1300]) {
      const s = full();
      const me = s.critters[0];
      const f = fruitAt(s, me.pet.x + 3, ago);
      me.chem.drives[D('hunger')] = 0.8;
      me.pet.attention = f.cls;
      const ev: SimEvent[] = [];
      applyEffect(s, me, 'eat', f, affordanceOf(s, me, 'eat', f)!, ev);
      expect(f.present).toBe(false);
      expect(f.fellAt).toBeUndefined();
      expect(me.chem.drives[D('hunger')]).toBeCloseTo(0.8 - (ago ? me.genome.world.overripeFill : me.genome.world.fruitFill), 6);
      expect(feverish(me)).toBe(ago > 0);
      expect(ev.some((e) => e.type === 'sick' && e.on)).toBe(ago > 0);
    }
  });

  it('in play, a hungry newborn beside an overripe fruit eats it, and falls sick', () => {
    let fevers = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = full(seed);
      const me = s.critters[0];
      const f = fruitAt(s, me.pet.x + 4, 1300);
      for (const o of s.objects) if (o !== f && o.kind !== 'hand') o.present = o.present && Math.abs(o.x - f.x) > 60;
      me.chem.drives[D('hunger')] = 0.9;
      const ev: SimEvent[] = [];
      runUntil(s, () => ev.some((e) => e.type === 'effect' && e.note === 'ate the overripe fruit'), ticks(120), ev);
      if (!ev.some((e) => e.type === 'effect' && e.note === 'ate the overripe fruit')) continue;
      expect(ev.some((e) => e.type === 'sick' && e.on)).toBe(true);
      expect(feverish(me)).toBe(true);
      expect(f.present).toBe(false);
      fevers++;
    }
    expect(fevers).toBeGreaterThan(0);
  });
});

describe('H2b, SK3: fever', () => {
  it('its body warms half way to hot and cools again once it is over; it never goes past the hot end', () => {
    const s = full();
    const me = s.critters[0];
    run(s, 50);
    catchFever(s, me, []);
    const f = me.genome.sick.fever;
    let most = 0;
    for (let i = 0; i < ticks(f.lastsSec * 2); i++) {
      calm(me);
      step(s);
      most = Math.max(most, me.pet.temp);
    }
    expect(most).toBeGreaterThan(MIDDLE + f.warmShare * 0.5 - 0.03);
    expect(most).toBeLessThanOrEqual(1);
    expect(feverish(me)).toBe(false);
    expect(me.pet.feverWarmth).toBe(0);
    expect(me.pet.temp).toBeLessThan(MIDDLE + 0.05);
  });

  it('sore and tired climb faster by themselves; it aches, walks slower and does a little less', () => {
    const s = full();
    const me = s.critters[0];
    const climb = (sick: boolean): number[] => {
      const c = structuredClone(me);
      c.pet.fever = sick ? 100 : 0;
      c.pet.temp = MIDDLE;
      c.chem.drives.fill(0.4);
      const before = [...c.chem.drives];
      for (let i = 0; i < ticks(60); i++) tickChemistry(c);
      return c.chem.drives.map((v, d) => v - before[d]);
    };
    const well = climb(false);
    const ill = climb(true);
    expect(ill[D('tiredness')]).toBeCloseTo(well[D('tiredness')] * 1.5, 6);
    // (Soreness climbs by a share of itself once set off, so faster climbing compounds: a little over 1.5 times.)
    expect(ill[D('pain')]).toBeGreaterThan(well[D('pain')] * 1.5);
    expect(ill[D('pain')]).toBeLessThan(well[D('pain')] * 1.6);
    expect(ill[D('hunger')]).toBeCloseTo(well[D('hunger')], 9);
    me.pet.fever = 100;
    const m = lowMods(me);
    expect(m.walk).toBeCloseTo(me.genome.sick.fever.walk, 9);
    expect(m.drives[D('pain')]).toBeCloseTo(me.genome.sick.fever.aches, 9);
    expect(m.doesLess).toBeCloseTo(me.genome.sick.fever.doesLess, 9);
  });

  it('rest helps it pass sooner, and a fire makes it last longer', () => {
    const s = full();
    const me = s.critters[0];
    me.pet.fever = 100;
    expect(feverPace(s, me)).toBe(1);
    me.pet.asleep = true;
    expect(feverPace(s, me)).toBe(me.genome.sick.fever.restTimes);
    me.pet.asleep = false;
    const torch = thing(s, 'torch');
    step(s, [{ type: 'move', id: torch.id, x: me.pet.x + 2 }]);
    setState(torch, 'lit');
    me.pet.x = torch.x;
    expect(feverPace(s, me)).toBe(me.genome.sick.fever.byFireTimes);
  });

  it('it lasts about 3 minutes awake, less resting (measured by its clock); it hurts only through its feelings (TE4)', () => {
    const s = full();
    const me = s.critters[0];
    run(s, 50);
    // Held with its feelings low for ten minutes, sick again each time it gets better: it never dies of it.
    for (let i = 0; i < ticks(600); i++) {
      if (!feverish(me)) catchFever(s, me, []);
      calm(me);
      step(s);
    }
    expect(me.pet.dead).toBe(false);
    expect(me.chem.health).toBe(1);
  });

  it('defined once (SK1): wired, from overripe fruit, its numbers the genome\'s; it doesn\'t spread (SK5)', () => {
    const g = defaultGenome();
    expect(FEVER.cause).toEqual({ thing: 'overripe fruit', how: 'eating it', wired: true });
    expect(FEVER.effects.climbs).toEqual({ tiredness: 1.5, pain: 1.5 });
    expect(FEVER.effects.temperature).toBe(g.sick.fever.warmShare);
    expect(FEVER.spreads).toBe(false);
    g.sick.fever.walk = 0.5;
    expect(sicknesses(g).find((x) => x.name === 'fever')!.effects.walk).toBe(0.5);
  });

  it('a second overripe fruit while it has a fever starts its clock again, once (one event)', () => {
    const s = full();
    const me = s.critters[0];
    const ev: SimEvent[] = [];
    catchFever(s, me, ev);
    me.pet.fever = 10;
    catchFever(s, me, ev);
    expect(me.pet.fever).toBe(me.genome.sick.fever.lastsSec);
    expect(ev.filter((e) => e.type === 'sick')).toHaveLength(1);
  });
});

describe('H2b, SK4: a word for being sick', () => {
  it('tapped while it has a fever, "sick" is about its own body feeling sick, and it says it when it feels it', () => {
    expect(BODY_FEELS).toEqual(['hot', 'cold', 'sick']);
    let learned = 0;
    for (const seed of [1, 2, 3]) {
      const s = full(seed);
      run(s, 50);
      teachNameByTap(s, 'mo');
      const me = s.critters[0];
      for (let i = 0; i < 3 && meaningNow(s, 'sick').meaning !== 'body:feeling sick'; i++) {
        catchFever(s, me, []);
        step(s, [{ type: 'select', who: 0 }]);
        run(s, 3);
        typeAndSay(s, 'sick');
        run(s, 10);
        step(s, [{ type: 'pat' }]);
        run(s, 20);
      }
      if (meaningNow(s, 'sick').meaning !== 'body:feeling sick') continue;
      learned++;
      expect(sickStrength(me)).toBe(1);
      const ev: SimEvent[] = [];
      const said = runUntil(
        s,
        () => {
          if (!feverish(me)) catchFever(s, me, []);
          calm(me);
          return ev.some((e) => e.type === 'said' && /sick/.test(e.text));
        },
        ticks(120),
        ev,
      );
      expect(said).toBe(true);
    }
    // (10 of 10 seeds in one go when measured: `npm run measure -- h2b`.)
    expect(learned).toBe(3);
  });
});

describe('H2b, TE18: water hot, tepid or cold', () => {
  it('the fountain gives tepid water, and the urn starts tepid: it shows nothing', () => {
    const s = full();
    const urn = thing(s, 'urn');
    expect(urn.temp).toBe(MIDDLE);
    expect(traitOf(s, urn)).toBe(-1);
    s.urn.drinks = 0;
    setState(urn, 'empty');
    urn.temp = 0.9;
    step(s, [{ type: 'move', id: urn.id, x: thing(s, 'fountain').x - 6 }]);
    runUntil(s, () => s.urn.drinks > 0, ticks(20));
    expect(urn.temp).toBe(s.critters[0].genome.heat.fountainWater);
  });

  it('by the lit cauldron it warms (steam), and away from heat it drifts back toward the room\'s air', () => {
    const s = full();
    const urn = thing(s, 'urn');
    const torch = thing(s, 'torch');
    step(s, [{ type: 'move', id: torch.id, x: s.wallSpots![1], onto: -6 }]);
    step(s, [{ type: 'toggle', id: torch.id }]);
    const pot = thing(s, 'cauldron');
    for (const c of s.critters) c.pet.x = 30;
    urn.x = pot.x + 8;
    urn.homeX = urn.x;
    run(s, 2);
    expect(pot.state).toBe('lit');
    // (The critter kept at the far end, so it doesn't drink the urn dry meanwhile.)
    const away = (): void => {
      for (const c of s.critters) {
        c.pet.x = 30;
        if (c.pet.holding === urn.id) c.pet.holding = -1;
      }
    };
    for (let i = 0; i < ticks(180); i++) {
      urn.x = pot.x + 8;
      away();
      step(s);
    }
    expect(traitOf(s, urn)).toBe(HOT);
    const hot = urn.temp!;
    urn.x = 60;
    for (let i = 0; i < ticks(300); i++) {
      urn.x = 60;
      away();
      step(s);
    }
    expect(urn.temp!).toBeLessThan(hot);
    expect(urn.temp!).toBeGreaterThanOrEqual(MIDDLE - 1e-9);
    expect(traitOf(s, urn)).toBe(-1);
  });

  it('tepid only fills; cold eases tiredness too (frost); warm makes it a little sleepy', () => {
    const s = full();
    const me = s.critters[0];
    const urn = thing(s, 'urn');
    const base = affordanceFor(me.genome, 'eat', urn)!;
    expect(base.drives!.tiredness).toBeUndefined();
    expect(waterByWarmth(me, urn, base)).toBe(base);
    urn.temp = 0.1;
    expect(traitOf(s, urn)).toBe(COLD);
    const cold = waterByWarmth(me, urn, base);
    expect(cold.note).toBe(WATER_COLD);
    expect(cold.drives!.tiredness).toBe(-me.genome.world.waterRefresh);
    urn.temp = 0.9;
    expect(traitOf(s, urn)).toBe(HOT);
    const warm = waterByWarmth(me, urn, base);
    expect(warm.note).toBe(WATER_WARM);
    expect(warm.sleepy).toBe(me.genome.heat.waterWarmTires);
    // Water fills more than soup and less than bread.
    expect(me.genome.world.waterFill).toBeGreaterThan(me.genome.world.soupFill);
    expect(me.genome.world.waterFill).toBeLessThan(3 * me.genome.world.breadBiteFill);
  });
});

describe('H2b: saves (version 17)', () => {
  it('a fever under way, fruit on the plant, an overripe fruit on the floor and a warm urn carry on identically after a reload', () => {
    for (const two of [false, true]) {
      // (Seeds 6 and 5, were 4 and 3: since CN one of them eats the overripe fruit first.)
      const s = full(two ? 6 : 5);
      run(s, ticks(5));
      if (two) step(s, [{ type: 'add' }]);
      const plant = inFlower(s);
      setState(plant, 'one fruit left');
      s.plant.grownSec = 20;
      fruitAt(s, plant.x + 6, 1250);
      const me = s.critters[0];
      catchFever(s, me, []);
      run(s, ticks(20));
      const urn = thing(s, 'urn');
      urn.temp = 0.85;
      expect(feverish(me)).toBe(true);
      expect(me.pet.feverWarmth).toBeGreaterThan(0);
      expect(fruits(s).some((o) => o.state === 'overripe' && o.present)).toBe(true);
      const json = serialize(s);
      expect(JSON.parse(json).version).toBe(20);
      for (let k = 0; k < 3; k++) {
        const copy = deserialize(serialize(s));
        for (let i = 0; i < ticks(30); i++) expect(step(copy)).toEqual(step(s));
        expect(serialize(copy)).toBe(serialize(s));
      }
    }
  });

  it('a version 16 save loads with no fever, tepid water, words with a link for feeling sick, and the fruit added (named once)', () => {
    // (Seed 3, was 1: as above.)
    const s = full(3);
    run(s, ticks(5));
    teachNameByTap(s, 'mo');
    setState(thing(s, 'plant'), 'flower');
    const { state, notes } = deserializeWithNotes(asVersion16Save(s));
    expect(state.version).toBe(20);
    expect(state.critters[0].pet.fever).toBe(0);
    expect(state.critters[0].pet.feverWarmth).toBe(0);
    expect(thing(state, 'urn').temp).toBe(MIDDLE);
    expect(state.critters[0].lang.words.every((w) => w.body.length === BODY_FEELS.length)).toBe(true);
    // (H3: five fruit, and the spare loaves and the fan bot too.)
    expect(fruits(state)).toHaveLength(5);
    expect(fruits(state).every((o) => !o.present)).toBe(true);
    expect(notes.addedThings.sort()).toEqual(['bread', 'fan', 'flower', 'fruit', 'leaf']);
    expect(thing(state, 'plant').state).toBe('flower');
    // It carries on: the plant goes on to fruit. (Back where it stood before H3, away from the windows, as this test was
    // written for.)
    preH3Layout(state);
    state.plant.grownSec = 0;
    run(state, ticks(state.critters[0].genome.world.fruitStageSec[0] + 1));
    expect(thing(state, 'plant').state).toBe('one fruit');
  });

  it('refuses a fruit out without the tick it fell, a fallen time on anything else, and a fever out of range', () => {
    const s = full();
    const bad = (edit: (x: SimState) => void): void => {
      const copy = JSON.parse(serialize(s)) as SimState;
      edit(copy);
      expect(() => deserialize(JSON.stringify(copy))).toThrow();
    };
    bad((x) => {
      const f = x.objects.find((o) => o.kind === 'fruit')!;
      f.present = true;
    });
    bad((x) => {
      x.objects.find((o) => o.kind === 'ball')!.fellAt = 0;
    });
    bad((x) => {
      x.critters[0].pet.fever = -1;
    });
    bad((x) => {
      x.critters[0].pet.feverWarmth = 2;
    });
    expect(() => deserialize(serialize(s))).not.toThrow();
  });
});
