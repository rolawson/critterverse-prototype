// Reach (RS): each drawing ends where the sim's own effect ends. The drawings read `givesOff` and `togethers`; these check
// that those say the same as the sim does, at the edge and one step past it.

import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { SOUP_SMELL_REACH, givesOff, togethers } from './reach.ts';
import { livedSpan, setState } from './room.ts';
import { inEarshot } from './sight.ts';
import { createSim, restShare, step } from './sim.ts';
import { noWidening } from './testkit.ts';
import type { KindName, SimState, WorldObject } from './types.ts';
import { sensesOf } from './world.ts';

const thing = (s: SimState, kind: KindName): WorldObject => s.objects.find((o) => o.kind === kind)!;
const press = (s: SimState, kind: KindName): void => void step(s, [{ type: 'toggle', id: thing(s, kind).id }]);
const quiet = (s: SimState, sec = 1): void => {
  for (let i = 0; i < sec * 10; i++) step(s, []);
};

describe('reach', () => {
  it('draws nothing for a thing that is off or empty', () => {
    const s = createSim(1, noWidening(), 'full');
    expect(givesOff(s, thing(s, 'jambox'))).toBeNull();
    expect(givesOff(s, thing(s, 'lamp'))).toBeNull();
    const bowl = thing(s, 'soup');
    setState(bowl, 'empty');
    expect(givesOff(s, bowl)).toBeNull();
    expect(givesOff(s, thing(s, 'candle'))).toBeNull();
  });

  it('the lamp’s sparkles reach to the light’s own range, where the sim’s light stops', () => {
    const s = createSim(1, noWidening(), 'full');
    press(s, 'lamp');
    const lamp = thing(s, 'lamp');
    const range = sensesOf(lamp.cls).light!(defaultGenome()).range;
    expect(givesOff(s, lamp)).toEqual({ sense: 'light', range, full: 0 });
    const me = s.critters[0];
    me.pet.x = lamp.x - range + 1;
    expect(restShare(s, me)).toBeLessThan(1);
    me.pet.x = lamp.x - range - 1;
    expect(restShare(s, me)).toBe(1);
  });

  it('the music reaches as far as a critter can hear it, and is at its best out to jamNearRange', () => {
    const s = createSim(1, noWidening(), 'full');
    press(s, 'jambox');
    const box = thing(s, 'jambox');
    const g = givesOff(s, box)!;
    expect(g.sense).toBe('sound');
    expect(g.range).toBeCloseTo(s.critters[0].genome.brain.sightShare * livedSpan(s), 6);
    expect(g.full).toBe(s.critters[0].genome.world.jamNearRange);
    const me = s.critters[0];
    me.pet.x = box.x - g.range + 0.5;
    expect(inEarshot(s, me, box.x)).toBe(true);
    me.pet.x = box.x - g.range - 0.5;
    expect(inEarshot(s, me, box.x)).toBe(false);
    press(s, 'jambox');
    expect(givesOff(s, box)).toBeNull();
  });

  it('a full bowl smells 25 steps for the drawing (the sim has no smell range), an empty one not at all', () => {
    const s = createSim(1, noWidening(), 'full');
    const bowl = thing(s, 'soup');
    setState(bowl, 'full');
    expect(givesOff(s, bowl)).toEqual({ sense: 'smell', range: SOUP_SMELL_REACH, full: 0 });
    expect(SOUP_SMELL_REACH).toBe(25);
  });

  it('urn and fountain sparkle exactly where the fountain fills the urn', () => {
    const w = defaultGenome().world;
    for (const [dx, near] of [[w.fountainFillRange, true], [w.fountainFillRange + 1, false]] as const) {
      const s = createSim(1, noWidening(), 'full');
      const urn = thing(s, 'urn');
      const fountain = thing(s, 'fountain');
      urn.on = fountain.on;
      urn.x = fountain.x + dx;
      urn.vx = 0;
      s.urn.drinks = 0;
      urn.state = 'empty';
      expect(togethers(s).some((p) => p.kind === 'urn and fountain'), `dx ${dx}`).toBe(near);
      quiet(s, 2);
      expect((s.fountain?.fillSec ?? 0) > 0 || s.urn.drinks > 0, `fills at dx ${dx}`).toBe(near);
    }
  });

  it('a full urn, or one in a hand, has no sparkle', () => {
    const s = createSim(1, noWidening(), 'full');
    const urn = thing(s, 'urn');
    const fountain = thing(s, 'fountain');
    urn.on = fountain.on;
    urn.x = fountain.x + 2;
    urn.vx = 0;
    s.urn.drinks = 0;
    expect(togethers(s).some((p) => p.kind === 'urn and fountain')).toBe(true);
    s.urn.drinks = defaultGenome().world.urnDrinks;
    expect(togethers(s).some((p) => p.kind === 'urn and fountain')).toBe(false);
    s.urn.drinks = 0;
    s.youHold = urn.id;
    expect(togethers(s).some((p) => p.kind === 'urn and fountain')).toBe(false);
  });

  it('bowl and cauldron sparkle exactly where the cauldron fills the bowl', () => {
    const h = defaultGenome().heat;
    for (const [dx, near] of [[h.fillRange, true], [h.fillRange + 1, false]] as const) {
      const s = createSim(1, noWidening(), 'full');
      const bowl = thing(s, 'soup');
      const pot = thing(s, 'cauldron');
      bowl.on = pot.on;
      bowl.x = pot.x + dx;
      bowl.state = 'empty';
      expect(togethers(s).some((p) => p.kind === 'bowl and cauldron'), `dx ${dx}`).toBe(near);
      step(s, []);
      expect(typeof bowl.fillsAt === 'number', `fills at dx ${dx}`).toBe(near);
    }
  });

  it('torch and candle, torch and cauldron sparkle exactly where the lit torch lights them', () => {
    const h = defaultGenome().heat;
    for (const kind of ['candle', 'cauldron'] as const) {
      for (const [dx, near] of [[h.lightsWithin, true], [h.lightsWithin + 1, false]] as const) {
        const s = createSim(1, noWidening(), 'full');
        const torch = thing(s, 'torch');
        torch.state = 'lit';
        const o = thing(s, kind);
        o.x = torch.x + dx;
        o.state = kind === 'candle' ? 'out' : 'out';
        const pair = `torch and ${kind}`;
        expect(togethers(s).some((p) => p.kind === pair), `${kind} dx ${dx}`).toBe(near);
        step(s, []);
        expect(o.state === 'lit', `${kind} lit at dx ${dx}`).toBe(near);
      }
    }
  });

  it('is only a hint: the sim runs the same with or without asking', () => {
    const run = (ask: boolean): string => {
      const s = createSim(7, noWidening(), 'full');
      press(s, 'jambox');
      for (let i = 0; i < 600; i++) {
        if (ask) {
          togethers(s);
          for (const o of s.objects) givesOff(s, o);
        }
        step(s, []);
      }
      return JSON.stringify(s.critters.map((c) => [c.pet.x, c.chem.drives]));
    };
    expect(run(true)).toBe(run(false));
  });
});
