// The three reaches that can be set in edit mode (AV, 11/27): `Fan bot|wind|range`, `Fountain|lull|range`, `<Thing>|smell|range`.
// Each is read where the game uses the number; with none set the game's own plays.

import { afterEach, describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { senseRows } from './effect-rows.ts';
import { KIND_NAMES } from './kindnames.ts';
import { numberLimits } from './effect-rows.ts';
import { rangeKey, setEffectOverrides } from './overrides.ts';
import { SOUP_SMELL_REACH, givesOffAll } from './reach.ts';
import { setState } from './room.ts';
import { createSim, step } from './sim.ts';
import { lulledAt } from './sleep.ts';
import { noDeath, ticks } from './testkit.ts';
import type { SimState, WorldObject } from './types.ts';

const thing = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind)!;
const full = (): SimState => createSim(1, noDeath(defaultGenome()), 'full');
afterEach(() => setEffectOverrides({}));

describe('reach keys', () => {
  it('the keys are the names edit mode shows, with limits 0 to 230', () => {
    expect(rangeKey('fan', 'wind')).toBe(`${KIND_NAMES.fan}|wind|range`);
    expect(rangeKey('fountain', 'lull')).toBe('Fountain|lull|range');
    for (const k of ['Fan bot|wind|range', 'Fountain|lull|range', 'Soup|smell|range']) expect(numberLimits(k)).toEqual({ min: 0, max: 230 });
    const rows = new Map(senseRows().map((r) => [r.key, r.given]));
    const g = defaultGenome();
    expect(rows.get('Fan bot|wind|range')).toBe(g.world.fanBlowRange);
    expect(rows.get('Fountain|lull|range')).toBe(g.world.fountainLullRange);
    expect(rows.get('Soup|smell|range')).toBe(SOUP_SMELL_REACH);
    expect(rows.get('Fruit|smell|range')).toBe(SOUP_SMELL_REACH);
  });

  it('the fan blows out a torch at the number set, and the game\'s own once it is cleared', () => {
    const blown = (): boolean => {
      const s = full();
      for (const c of s.critters) {
        c.pet.x = 335;
        c.chem.drives.fill(0.1);
        c.brain.redecideAt = s.tick + ticks(600);
      }
      const torch = thing(s, 'torch');
      setState(torch, 'lit');
      const fan = thing(s, 'fan');
      const ev = [...step(s, [{ type: 'move', id: fan.id, x: torch.x + 20 }, { type: 'toggle', id: fan.id }]), ...step(s)];
      return ev.some((e) => e.type === 'blownOut');
    };
    expect(defaultGenome().world.fanBlowRange).toBeLessThan(20);
    expect(blown()).toBe(false);
    setEffectOverrides({ 'Fan bot|wind|range': 40 });
    expect(blown()).toBe(true);
    setEffectOverrides({});
    expect(blown()).toBe(false);
  });

  it('the fountain lulls out to the number set; the wind and lull show in what is drawn', () => {
    const s = full();
    const me = s.critters[0];
    const fountain = thing(s, 'fountain');
    const at = fountain.x + 60;
    expect(lulledAt(s, me, at)).toBe(false);
    setEffectOverrides({ 'Fountain|lull|range': 90 });
    expect(lulledAt(s, me, at)).toBe(true);
    setEffectOverrides({ 'Fountain|lull|range': 1 });
    expect(lulledAt(s, me, fountain.x + 10)).toBe(false);
    setEffectOverrides({});
    expect(lulledAt(s, me, fountain.x + 10)).toBe(true);
    // The fan's wind as drawn follows its key too.
    const fan = thing(s, 'fan');
    setState(fan, 'on');
    const wind = (): number | undefined => givesOffAll(s, fan).find((x) => x.sense === 'wind')?.range;
    expect(wind()).toBe(defaultGenome().world.fanBlowRange);
    setEffectOverrides({ 'Fan bot|wind|range': 55 });
    expect(wind()).toBe(55);
    setEffectOverrides({});
    expect(wind()).toBe(defaultGenome().world.fanBlowRange);
  });

  it('a smell is drawn to the number set, and the sim has no smell range', () => {
    const s = full();
    const soup = thing(s, 'soup');
    setState(soup, 'full');
    const smell = (): number | undefined => givesOffAll(s, soup).find((x) => x.sense === 'smell')?.range;
    expect(smell()).toBe(SOUP_SMELL_REACH);
    setEffectOverrides({ 'Soup|smell|range': 70 });
    expect(smell()).toBe(70);
    setEffectOverrides({});
    expect(smell()).toBe(SOUP_SMELL_REACH);
  });
});
