// Ambient visuals (AV, Rob 11/27): every range the rules give a thing is drawn, to the rules' own distance, while and
// only while the rules apply it. These check `givesOffAll` against the rules' own senses and genome numbers.

import { describe, expect, it } from 'vitest';
import { heatOf, potRest } from './heat.ts';
import { nearRangeOf } from './overrides.ts';
import { SOUP_SMELL_REACH, SQUEAK_BURST_SEC, givesOffAll } from './reach.ts';
import { roomWidth, setState, worldGenome } from './room.ts';
import { createSim, step } from './sim.ts';
import { noWidening } from './testkit.ts';
import type { GiveSense, Gives } from './reach.ts';
import type { KindName, SimState, WorldObject } from './types.ts';
import { TICK_HZ } from './types.ts';
import { classIndexFor, sensesOf } from './world.ts';

const thing = (s: SimState, kind: KindName): WorldObject => {
  const o = s.objects.find((t) => t.kind === kind);
  if (!o) throw new Error(`no ${kind} in the room: ${s.objects.map((t) => t.kind).join(', ')}`);
  return o;
};
const put = setState;
const sense = (all: Gives[], k: GiveSense): Gives | undefined => all.find((g) => g.sense === k);
const room = (): SimState => createSim(1, noWidening(), 'full');

describe('ambient visuals (AV)', () => {
  it('the fan bot: cold to fanRange and wind to fanBlowRange while on or flying, nothing while off', () => {
    const s = room();
    const fan = thing(s, 'fan');
    const g = worldGenome(s);
    put(fan, 'off');
    expect(givesOffAll(s, fan)).toEqual([]);
    for (const st of ['on', 'flying']) {
      put(fan, st);
      const all = givesOffAll(s, fan);
      expect(sense(all, 'cold')?.range).toBe(g.heat.fanRange);
      expect(sense(all, 'cold')?.range).toBe(sensesOf(fan.cls).heat!(g).range);
      expect(sense(all, 'wind')?.range).toBe(g.world.fanBlowRange);
      expect(sense(all, 'warmth')).toBeUndefined();
    }
  });

  it('the candle and the torch: light and warmth to their ranges while lit, nothing unlit', () => {
    const s = room();
    const g = worldGenome(s);
    for (const [kind, light, heat] of [
      ['candle', g.world.candleLightRange, g.heat.candleRange],
      ['torch', g.heat.torchLightRange, g.heat.torchRange],
    ] as const) {
      const o = thing(s, kind);
      put(o, 'out');
      expect(givesOffAll(s, o), kind).toEqual([]);
      put(o, 'lit');
      const all = givesOffAll(s, o);
      expect(sense(all, 'light')?.range, kind).toBe(sensesOf(o.cls).light!(g).range);
      expect(sense(all, 'light')?.range, kind).toBe(light);
      expect(sense(all, 'warmth')?.range, kind).toBe(heat);
    }
  });

  it('the cauldron: warmth while hot, cold while chilled, nothing as warm as the room', () => {
    const s = room();
    const g = worldGenome(s);
    const pot = thing(s, 'cauldron');
    pot.warmth = 1;
    expect(sense(givesOffAll(s, pot), 'warmth')?.range).toBe(g.heat.cauldronRange);
    pot.warmth = 0;
    expect(sense(givesOffAll(s, pot), 'cold')?.range).toBe(g.heat.cauldronRange);
    // As warm as the room: the sim's own heat is none, and so is the drawing.
    pot.warmth = potRest(g);
    expect(heatOf(g, pot)).toBeUndefined();
    expect(givesOffAll(s, pot)).toEqual([]);
  });

  it('the bed always warms, to bedRange', () => {
    const s = room();
    expect(sense(givesOffAll(s, thing(s, 'bed')), 'warmth')?.range).toBe(worldGenome(s).heat.bedRange);
  });

  it('the ice box chills to iceboxChillRange while on, nothing while off', () => {
    const s = room();
    const box = thing(s, 'icebox');
    put(box, 'off');
    expect(givesOffAll(s, box)).toEqual([]);
    put(box, 'on');
    expect(givesOffAll(s, box)).toEqual([{ sense: 'cold', range: worldGenome(s).heat.iceboxChillRange, full: 0 }]);
  });

  it('the fountain sounds to fountainSoundRange, soft', () => {
    const s = room();
    const all = givesOffAll(s, thing(s, 'fountain'));
    expect(all).toEqual([{ sense: 'sound', range: nearRangeOf('fountain', worldGenome(s).world.fountainSoundRange), full: 0, tone: 'water' }]);
  });

  it('a fruit smells only once it is overripe', () => {
    const s = room();
    const fruit = s.objects.find((o) => o.kind === 'fruit') ?? thing(s, 'soup');
    if (fruit.kind === 'fruit') {
      put(fruit, 'ripe');
      fruit.present = true;
      expect(givesOffAll(s, fruit)).toEqual([]);
      put(fruit, 'overripe');
      expect(givesOffAll(s, fruit)).toEqual([{ sense: 'smell', range: SOUP_SMELL_REACH, full: 0 }]);
    } else {
      // (No fruit in this room yet: its classes say the same.)
      expect(sensesOf(classIndexFor('fruit', 'ripe')).aroma).toBeUndefined();
      expect(sensesOf(classIndexFor('fruit', 'overripe')).aroma).toBeDefined();
    }
  });

  it('the doll: one burst right after a squeak, to the far wall, then nothing', () => {
    const s = room();
    const doll = thing(s, 'doll');
    expect(givesOffAll(s, doll)).toEqual([]);
    step(s, [{ type: 'toggle', id: doll.id }]);
    const burst = givesOffAll(s, doll);
    expect(burst).toHaveLength(1);
    expect(burst[0]).toMatchObject({ sense: 'sound', tone: 'squeak', range: Math.max(doll.x, roomWidth(s) - doll.x) });
    for (let i = 0; i < Math.ceil(SQUEAK_BURST_SEC * TICK_HZ) + 1; i++) step(s, []);
    expect(givesOffAll(s, doll)).toEqual([]);
  });

  it('a thing out of the room gives off nothing', () => {
    const s = room();
    const bed = thing(s, 'bed');
    bed.present = false;
    expect(givesOffAll(s, bed)).toEqual([]);
  });
});
