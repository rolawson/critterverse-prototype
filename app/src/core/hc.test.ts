// HC (Rob, 11/23): hot, tepid and cold. The pot is tepid left alone, hot from the torch, cold from the fan; tepid food
// changes no body; hot and cold food have their own good; a thing you hold fills; and a jump on nothing tires it little.

import { describe, expect, it } from 'vitest';
import { CLASSES, DRIVES, TICK_HZ, VERBS } from './types.ts';
import type { SimEvent, SimState, WorldObject } from './types.ts';
import { HOT, COLD, MIDDLE, airAt, cauldronSoup, cauldronWarmth, foodHeat, potHeat, tickBodyHeat, traitOf } from './heat.ts';
import { createSim, deserialize, run, serialize, step } from './sim.ts';
import { defaultGenome } from './genome.ts';
import { affordanceFor } from './things/affordance.ts';
import { effortOf } from './body.ts';
import { setState } from './room.ts';
import { runUntil, ticks } from './testkit.ts';

const full = (seed = 1): SimState => createSim(seed, undefined, 'full');
const thing = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind)!;
const fanOver = (s: SimState, x: number, state = 'on'): WorldObject => {
  const fan = thing(s, 'fan');
  step(s, [{ type: 'move', id: fan.id, x }]);
  setState(fan, state);
  return fan;
};
const torchOver = (s: SimState): WorldObject => {
  const torch = thing(s, 'torch');
  step(s, [{ type: 'toggle', id: torch.id }]);
  step(s, [{ type: 'move', id: torch.id, x: s.wallSpots![1], onto: -6 }]);
  return torch;
};

describe('HC: the pot', () => {
  it('starts and stays tepid left alone: neither steam nor frost, no heat in the air, and its soup as warm as the room', () => {
    const s = full();
    const g = s.critters[0].genome;
    const pot = thing(s, 'cauldron');
    for (let i = 0; i < 10; i++) run(s, ticks(60));
    expect(traitOf(s, pot)).toBe(-1);
    expect(cauldronSoup(s, pot)).toBeCloseTo(g.heat.roomAir, 6);
    expect(potHeat(g, pot)).toBe(0);
  });

  it('the turning fan over it makes it cold as fast as the torch makes it hot, and it goes back to tepid, slowly', () => {
    const s = full();
    const g = s.critters[0].genome;
    const pot = thing(s, 'cauldron');
    const fan = fanOver(s, pot.x);
    expect(runUntil(s, () => cauldronWarmth(pot) <= 0, ticks(31))).toBe(true);
    expect(s.tick / TICK_HZ).toBeGreaterThan(28);
    expect(traitOf(s, pot)).toBe(COLD);
    const hot = full();
    torchOver(hot);
    expect(runUntil(hot, () => cauldronWarmth(thing(hot, 'cauldron')) >= 1, ticks(31))).toBe(true);
    // Cold soup from it, and it cools the air as much as a hot one warms it.
    const bowl = thing(s, 'soup');
    step(s, [{ type: 'move', id: bowl.id, x: pot.x - 5 }]);
    setState(bowl, 'empty');
    const ev: SimEvent[] = [];
    expect(runUntil(s, () => bowl.state === 'full', ticks(12), ev)).toBe(true);
    expect(traitOf(s, bowl)).toBe(COLD);
    setState(fan, 'off');
    expect(airAt(s, g, pot.x, 0)).toBeLessThan(g.heat.roomAir - 0.4);
    // Off: still cold 4 minutes later, tepid by 6.
    run(s, ticks(240));
    expect(traitOf(s, pot)).toBe(COLD);
    expect(runUntil(s, () => traitOf(s, pot) === -1, ticks(120))).toBe(true);
  });

  it('a fan that is off, or too far, does nothing to it; under both the torch and the fan it stays as it is', () => {
    const s = full();
    const pot = thing(s, 'cauldron');
    fanOver(s, pot.x, 'off');
    run(s, ticks(40));
    expect(cauldronWarmth(pot)).toBe(0.5);
    const far = full();
    fanOver(far, thing(far, 'cauldron').x + far.critters[0].genome.heat.fanChillsWithin + 2);
    run(far, ticks(40));
    expect(cauldronWarmth(thing(far, 'cauldron'))).toBe(0.5);
    // (Beside the torch but too far to blow it out.)
    const both = full();
    torchOver(both);
    run(both, ticks(10));
    const w = cauldronWarmth(thing(both, 'cauldron'));
    fanOver(both, thing(both, 'cauldron').x + 11);
    expect(thing(both, 'torch').state).toBe('lit');
    run(both, ticks(10));
    expect(cauldronWarmth(thing(both, 'cauldron'))).toBeCloseTo(w, 1);
  });
});

describe('HC: food and body heat', () => {
  it('tepid food and drink never move its body; hot warms and cold cools, the same either way', () => {
    const g = defaultGenome();
    for (const t of [g.heat.bandLow, 0.4, MIDDLE, 0.6, g.heat.bandHigh]) expect(foodHeat(g, t)).toBe(0);
    expect(foodHeat(g, g.heat.hotSoup)).toBeGreaterThan(0);
    expect(foodHeat(g, g.heat.coldSoup)).toBeCloseTo(-foodHeat(g, g.heat.hotSoup), 9);
  });

  it('only hot soup heals; tepid fills; cold fills, refreshes and bores', () => {
    const s = full();
    const me = s.critters[0];
    const bowl = thing(s, 'soup');
    const eat = (temp: number) => {
      bowl.temp = temp;
      return affordanceFor(s, me, 'eat', bowl)!;
    };
    const hot = eat(0.9);
    expect(hot.drives!.pain).toBeLessThan(0);
    expect(hot.drives!.fear).toBeLessThan(0);
    expect(hot.mends).toBeGreaterThan(0);
    for (const t of [MIDDLE, 0.1]) {
      const a = eat(t);
      expect(a.drives!.hunger).toBe(hot.drives!.hunger);
      expect(a.drives!.pain ?? 0).toBe(0);
      expect(a.drives!.fear ?? 0).toBe(0);
      expect(a.mends).toBe(0);
    }
    expect(eat(0.1).drives!.tiredness).toBeLessThan(0);
    expect(eat(0.1).drives!.boredom).toBeGreaterThan(0);
    expect(eat(MIDDLE).drives!.tiredness ?? 0).toBe(0);
  });

  it('the fan cools a hot body about as fast as the torch warms a cold one, and neither past the middle by that help', () => {
    const secs = (fan: boolean): number => {
      const s = full();
      const me = s.critters[0];
      for (const o of s.objects) if (o.kind !== 'fan' && o.kind !== 'torch') o.present = false;
      const g = me.genome.heat;
      if (fan) me.pet.x = fanOver(s, 120).x;
      else {
        step(s, [{ type: 'toggle', id: thing(s, 'torch').id }]);
        me.pet.x = thing(s, 'torch').x;
      }
      me.pet.temp = fan ? 0.8 : 0.2;
      for (let t = 0; t < ticks(600); t++) {
        tickBodyHeat(s, me);
        if (fan ? me.pet.temp <= g.bandHigh : me.pet.temp >= g.bandLow) return t / TICK_HZ;
      }
      return Infinity;
    };
    const cooled = secs(true);
    const warmed = secs(false);
    expect(cooled).toBeLessThan(120);
    expect(Math.abs(cooled - warmed)).toBeLessThan(45);
  });

  it('the ice box gives off a little cold while it is on, none while it is off', () => {
    const s = full();
    const g = s.critters[0].genome;
    const box = thing(s, 'icebox');
    for (const o of s.objects) if (o !== box) o.present = false;
    const h = 8;
    setState(box, 'off');
    expect(airAt(s, g, box.x, h)).toBe(g.heat.roomAir);
    setState(box, 'on');
    const by = airAt(s, g, box.x, h);
    expect(by).toBeLessThan(g.heat.roomAir);
    expect(by).toBeGreaterThan(g.heat.bandLow);
    expect(airAt(s, g, box.x + 40, h)).toBe(g.heat.roomAir);
  });

  it('a lit pot hurts less than it did', () => {
    const g = defaultGenome();
    expect(g.heat.cauldronBurn).toBeLessThan(g.world.candleBurn);
  });
});

describe('HC: things you hold fill', () => {
  it('an empty bowl held by the pot fills in about 2 s, and set down elsewhere it stays full', () => {
    const s = full();
    const bowl = thing(s, 'soup');
    const pot = thing(s, 'cauldron');
    setState(bowl, 'empty');
    step(s, [{ type: 'hold', id: bowl.id, x: pot.x - 4 }]);
    expect(s.youHold).toBe(bowl.id);
    const from = s.tick;
    expect(runUntil(s, () => bowl.state === 'full', ticks(4))).toBe(true);
    expect((s.tick - from) / TICK_HZ).toBeLessThan(2.5);
    step(s, [{ type: 'hold', id: bowl.id, x: 250 }, { type: 'move', id: bowl.id, x: 250 }, { type: 'hold', id: -1 }]);
    step(s);
    expect(bowl.state).toBe('full');
    expect(bowl.x).toBeCloseTo(250, 0);
  });

  it('a held bowl of old soup is swapped for fresh when the pot is hotter; on the floor it is left', () => {
    const s = full();
    const bowl = thing(s, 'soup');
    const pot = thing(s, 'cauldron');
    pot.warmth = 1;
    bowl.temp = 0.4;
    setState(bowl, 'full');
    step(s, [{ type: 'hold', id: bowl.id, x: pot.x - 4 }]);
    run(s, ticks(3));
    expect(traitOf(s, bowl)).toBe(HOT);
    // (Not again and again: it is fresh now.)
    const again = run(s, ticks(5)).filter((e) => e.type === 'filled').length;
    expect(again).toBe(0);
  });

  it('held by the fountain the urn fills in about 2 s, and one gone warm is swapped for cold', () => {
    const s = full();
    const urn = thing(s, 'urn');
    const f = thing(s, 'fountain');
    s.urn.drinks = 0;
    setState(urn, 'empty');
    step(s, [{ type: 'hold', id: urn.id, x: f.x + 3 }]);
    const from = s.tick;
    expect(runUntil(s, () => s.urn.drinks >= s.critters[0].genome.world.urnDrinks, ticks(5))).toBe(true);
    expect((s.tick - from) / TICK_HZ).toBeLessThan(3);
    urn.temp = 0.8;
    run(s, ticks(3));
    expect(urn.temp!).toBeLessThan(s.critters[0].genome.heat.bandLow);
  });
});

describe('HC: jumping', () => {
  it('a jump on nothing tires it a tiny bit; a bounce on the bed or the trampoline tires it much more, and is much more fun', () => {
    const s = full();
    const me = s.critters[0];
    const g = me.genome;
    const row = (kind: string | null) => {
      const a = affordanceFor(s, me, 'jump', kind ? thing(s, kind) : null)!;
      return { tires: effortOf(g, 'jump', a.effortTimes) * g.body.tirePerEffort, fun: -(a.drives!.boredom ?? 0), calm: -(a.drives!.distress ?? 0) };
    };
    const plain = row(null);
    const ball = row('ball');
    const bed = row('bed');
    const tramp = row('trampoline');
    expect(plain.tires).toBeGreaterThan(0);
    expect(plain.tires).toBeLessThan(0.006);
    expect(ball).toEqual(plain);
    for (const b of [bed, tramp]) {
      expect(b.tires).toBeGreaterThan(plain.tires * 5);
      expect(b.fun).toBeGreaterThan(plain.fun * 5);
      expect(b.calm).toBeGreaterThan(0);
    }
    expect(tramp.fun).toBeGreaterThan(bed.fun);
  });
});

describe('HC: saves', () => {
  it('a version 19 save loads with the pot tepid (a hot one still hot) and today\'s numbers for its critters', () => {
    for (const warmth of [0, 0.4, 0.9]) {
      const s = full(4);
      run(s, ticks(20));
      const old = JSON.parse(serialize(s)) as SimState;
      (old as { version: number }).version = 19;
      old.objects.find((o) => o.kind === 'cauldron')!.warmth = warmth;
      for (const c of old.critters) {
        Object.assign(c.genome.heat, { foodWarms: 0.1, bodyPerSec: 0.00025, cauldronBurn: 0.9, cauldronCoolHalfSec: 100 });
        c.genome.body.effort.jump = 1;
        c.genome.world.trampolineJumpEffort = 1.5;
        delete (c.genome.heat as Partial<typeof c.genome.heat>).heldFillSec;
      }
      const back = deserialize(JSON.stringify(old));
      expect(back.version).toBe(20);
      expect(thing(back, 'cauldron').warmth).toBe(Math.max(0.5, warmth));
      const g = defaultGenome();
      for (const c of back.critters) {
        expect(c.genome.heat).toEqual(g.heat);
        expect(c.genome.body.effort).toEqual(g.body.effort);
        expect(c.genome.world.trampolineJumpEffort).toBe(g.world.trampolineJumpEffort);
      }
      run(back, ticks(20));
      expect(deserialize(serialize(back)).version).toBe(20);
    }
    expect(CLASSES.length * VERBS.length * DRIVES.length).toBeGreaterThan(0);
  });
});
