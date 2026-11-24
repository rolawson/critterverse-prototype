// SL (Rob, 11/23): what helps it sleep. The doll, the fountain and the candle's outer glow ease more than tiredness; the
// candle keeps it awake only close by; and a nap is as short as it needs.

import { describe, expect, it } from 'vitest';
import { CLASSES, DRIVES, VERBS } from './types.ts';
import type { SimState, WorldObject } from './types.ts';
import { createSim, deserialize, restShare, run, serialize, step } from './sim.ts';
import { defaultGenome } from './genome.ts';
import { affordanceFor } from './things/affordance.ts';
import { lullTimes, lulledAt, quietForSleep, whyNoSleep } from './sleep.ts';
import { setState } from './room.ts';
import { ticks } from './testkit.ts';

const D = (d: string): number => DRIVES.indexOf(d as never);
const thing = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind)!;
const stillGenome = () => {
  const g = defaultGenome();
  g.body.actSeconds.wait = 60;
  return g;
};
/** Keep it where it is, doing nothing. */
function holdStill(s: SimState): void {
  const { pet, brain } = s.critters[0];
  pet.attention = CLASSES.indexOf('bed');
  pet.action = VERBS.indexOf('wait');
  pet.phase = 'act';
  pet.phaseTicks = 0;
  pet.effectDone = true;
  brain.redecideAt = -1;
}
/** A still critter by itself, with every thing far off but the ones named, and those where they are put. */
function room(at: Record<string, number>): SimState {
  const s = createSim(7, stillGenome(), 'full');
  for (const o of s.objects) o.x = at[o.kind] ?? 320;
  s.critters[0].pet.x = 150;
  return s;
}
function candleAt(off: number): SimState {
  const s = room({ candle: 150 + off });
  setState(thing(s, 'candle'), 'lit');
  return s;
}
const drive = (s: SimState, d: string): number => s.critters[0].chem.drives[D(d)];

describe('SL: the lit candle', () => {
  const g = defaultGenome();

  it('close, it keeps it awake and spoils its sleep; farther in its light, it does neither, and a sleep eases faster', () => {
    for (const off of [0, 5, g.world.candleWakesWithin]) {
      const s = candleAt(off);
      const me = s.critters[0];
      expect(whyNoSleep(s, me, me.pet.x), `${off}`).toBe('candle');
      expect(restShare(s, me), `${off}`).toBe(g.world.candleSleepShare);
      expect(lullTimes(s, me), `${off}`).toBe(1);
    }
    for (const off of [g.world.candleWakesWithin + 1, 20, g.world.candleLightRange]) {
      const s = candleAt(off);
      const me = s.critters[0];
      expect(quietForSleep(s, me, me.pet.x), `${off}`).toBe(true);
      expect(restShare(s, me), `${off}`).toBe(1);
      expect(lullTimes(s, me), `${off}`).toBe(g.body.lullSleepTimes);
    }
    const out = candleAt(g.world.candleLightRange + 1);
    expect(lullTimes(out, out.critters[0])).toBe(1);
    // Put out, it does nothing.
    const off = candleAt(20);
    setState(thing(off, 'candle'), 'out');
    expect(lullTimes(off, off.critters[0])).toBe(1);
  });

  it('farther in its light, tired, scared and upset ease, quietly; close, only tired', () => {
    const after = (off: number): Record<string, number> => {
      const s = candleAt(off);
      const me = s.critters[0];
      for (const d of ['tiredness', 'fear', 'distress']) me.chem.drives[D(d)] = 0.5;
      holdStill(s);
      const b = room({});
      for (const d of ['tiredness', 'fear', 'distress']) b.critters[0].chem.drives[D(d)] = 0.5;
      holdStill(b);
      run(s, ticks(10));
      run(b, ticks(10));
      return Object.fromEntries(['tiredness', 'fear', 'distress'].map((d) => [d, drive(s, d) - drive(b, d)]));
    };
    const far = after(20);
    expect(far.tiredness).toBeCloseTo(-10 * g.world.candleRestPerSec, 2);
    expect(far.fear).toBeCloseTo(-10 * g.world.candleGlowBravePerSec, 2);
    expect(far.distress).toBeCloseTo(-10 * g.world.candleGlowCalmPerSec, 2);
    const close = after(8);
    expect(close.tiredness).toBeCloseTo(-10 * g.world.candlePerkPerSec, 2);
    expect(close.fear).toBeCloseTo(0, 2);
    expect(close.distress).toBeCloseTo(0, 2);
  });

  it('where it and the fountain both lull, a sleep there eases faster once, not twice', () => {
    const s = room({ candle: 170, fountain: 150 });
    setState(thing(s, 'candle'), 'lit');
    expect(lulledAt(s, s.critters[0], 150)).toBe(true);
    expect(lullTimes(s, s.critters[0])).toBe(g.body.lullSleepTimes);
  });
});

describe('SL: the doll and the fountain', () => {
  const g = defaultGenome();
  const SLEEP = VERBS[VERBS.indexOf('sleep')];

  it('with the doll it sleeps faster than on the floor, and eases lonely, scared and upset', () => {
    const s = room({ doll: 152 });
    const me = s.critters[0];
    // (Its comfort for the lonely starts with its first squeak.)
    expect(affordanceFor(s, me, SLEEP, thing(s, 'doll'))!.drivesPerSec!.loneliness).toBeUndefined();
    me.pet.squeaksHeard = 1;
    const doll = affordanceFor(s, me, SLEEP, thing(s, 'doll'))!.drivesPerSec!;
    expect(-doll.tiredness!).toBeGreaterThan(g.world.sleepFloorPerSec * 1.4);
    expect(doll.loneliness).toBeLessThan(0);
    expect(doll.distress).toBeLessThan(0);
    expect(-doll.fear!).toBeGreaterThan(g.world.sleepCalmsFearPerSec);
  });

  it('on the bed with the doll beside it, it has the bed\'s sleep and the doll\'s comfort', () => {
    const s = room({ bed: 150, doll: 152 });
    const me = s.critters[0];
    me.pet.squeaksHeard = 1;
    const bed = affordanceFor(room({ bed: 150 }), me, SLEEP, thing(s, 'bed'))!.drivesPerSec!;
    const both = affordanceFor(s, me, SLEEP, thing(s, 'bed'))!.drivesPerSec!;
    for (const d of ['tiredness', 'loneliness', 'fear', 'distress'] as const) expect(both[d]!, d).toBeLessThan(bed[d] ?? 0);
  });

  it('asleep by the fountain, upset eases too, and only there', () => {
    const upset = (fountain: number): number => {
      const s = room({ fountain, bed: 150 });
      const me = s.critters[0];
      me.chem.drives[D('tiredness')] = 0.9;
      me.chem.drives[D('distress')] = 0.5;
      me.pet.attention = CLASSES.indexOf('bed');
      me.pet.action = VERBS.indexOf('sleep');
      me.pet.phase = 'act';
      me.brain.redecideAt = s.tick + ticks(600);
      run(s, 1);
      expect(me.pet.asleep).toBe(true);
      const at = drive(s, 'distress');
      run(s, ticks(5));
      return at - drive(s, 'distress');
    };
    expect(upset(150) - upset(320)).toBeCloseTo(5 * g.world.lullCalmPerSec, 2);
  });
});

describe('SL: saves', () => {
  it('a critter on the old numbers takes today\'s; one whose number was changed by hand keeps it', () => {
    const g = defaultGenome();
    const s = createSim(3, undefined, 'full');
    const w = s.critters[0].genome;
    w.world.sleepDollPerSec = 0.035;
    w.world.candleGlowCalmPerSec = 0.002;
    w.body.sleepMinSec = 20;
    const raw = JSON.parse(serialize(s)) as { critters: { genome: { world: Record<string, number> } }[] };
    for (const k of ['candleWakesWithin', 'candleRestPerSec', 'candleGlowBravePerSec', 'dollSleepCalmPerSec', 'dollSleepBravePerSec', 'lullCalmPerSec']) delete raw.critters[0].genome.world[k];
    const back = deserialize(JSON.stringify(raw)).critters[0].genome;
    expect(back.world.sleepDollPerSec).toBe(g.world.sleepDollPerSec);
    expect(back.body.sleepMinSec).toBe(g.body.sleepMinSec);
    expect(back.world.candleGlowCalmPerSec).toBe(0.002);
    for (const k of ['candleWakesWithin', 'candleRestPerSec', 'candleGlowBravePerSec', 'dollSleepCalmPerSec', 'dollSleepBravePerSec', 'lullCalmPerSec'] as const) expect(back.world[k], k).toBe(g.world[k]);
  });

  it('the same run twice with the candle lit is the same', () => {
    const go = (): string => {
      const s = createSim(11, undefined, 'full');
      step(s, [{ type: 'toggle', id: thing(s, 'candle').id }]);
      run(s, ticks(60));
      return serialize(s);
    };
    expect(go()).toBe(go());
  });
});
