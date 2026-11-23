// Where H1 and H2a met (11/21): the two passes were built side by side and never ran with each other's things in the
// room. One full-room save with everything new going at once, the torch lit, the cauldron filling the bowl, a half-eaten
// loaf, the urn filling at the fountain and a thing in the ice box, carries on exactly as the game it was saved from.
// (H2b: and the plant about to drop a fruit, an overripe fruit by the pot, and a fever under way.)

import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { HOT, traitOf } from './heat.ts';
import { setState } from './room.ts';
import { createSim, deserialize, run, serialize, step } from './sim.ts';
import { noDeath, ticks, preH3Layout } from './testkit.ts';
import { catchFever } from './fever.ts';
import type { SimState } from './types.ts';

const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;

/** The full room with H1's and H2a's things all at work. */
function everythingGoing(seed: number, two: boolean): SimState {
  // (Laid out as before H3, which this test was written against.)
  const s = preH3Layout(createSim(seed, noDeath(defaultGenome()), 'full'));
  run(s, ticks(5));
  if (two) step(s, [{ type: 'add' }]);
  // The torch lit, in the ring by the cauldron, so the cauldron is lit.
  const torch = thing(s, 'torch');
  step(s, [{ type: 'move', id: torch.id, x: s.wallSpots![1], onto: -6 }]);
  step(s, [{ type: 'toggle', id: torch.id }]);
  // An empty bowl beside the cauldron: it is filling.
  const bowl = thing(s, 'soup');
  setState(bowl, 'empty');
  step(s, [{ type: 'move', id: bowl.id, x: thing(s, 'cauldron').x + 4 }]);
  // A loaf from the bread box, one bite gone.
  const loaf = thing(s, 'bread');
  if (!loaf.present) step(s, [{ type: 'toggle', id: thing(s, 'breadbox').id }]);
  setState(loaf, 'bitten');
  // The urn, empty, by the fountain: it is filling.
  s.urn.drinks = 0;
  setState(thing(s, 'urn'), 'empty');
  step(s, [{ type: 'move', id: thing(s, 'urn').id, x: thing(s, 'fountain').x - 6 }]);
  // The ball in the ice box.
  step(s, [{ type: 'icebox', id: thing(s, 'ball').id, put: true }]);
  // (H2b) Two fruit on the plant, close to the first falling; the other fruit fallen and overripe by the pot; a fever
  // under way.
  const plant = thing(s, 'plant');
  setState(plant, 'two fruit');
  s.plant.grownSec = s.critters[0].genome.world.fruitStageSec[2] - 5;
  const fruit = s.objects.find((o) => o.kind === 'fruit')!;
  fruit.present = true;
  fruit.x = plant.x - 6;
  fruit.homeX = fruit.x;
  fruit.fellAt = s.tick - ticks(150);
  setState(fruit, 'overripe');
  catchFever(s, s.critters[0], []);
  run(s, 2);
  return s;
}

describe('where H1 and H2a met: one full-room save with everything going', () => {
  it('the torch lit, the cauldron filling, a half-eaten loaf, the urn at the fountain and the ball in the icebox carry on identically after a reload', () => {
    for (const [seed, two] of [[1, false], [2, true]] as const) {
      const s = everythingGoing(seed, two);
      expect(thing(s, 'torch').state).toBe('lit');
      expect(thing(s, 'cauldron').state).toBe('lit');
      expect(thing(s, 'soup').state).toBe('empty');
      expect(thing(s, 'soup').fillsAt).toBeGreaterThan(s.tick);
      expect(thing(s, 'bread').state).toBe('bitten');
      expect(thing(s, 'bread').present).toBe(true);
      expect(thing(s, 'breadbox').state).toBe('given');
      expect(s.fountain!.fillSec).toBeGreaterThan(0);
      expect(s.icebox).toEqual([thing(s, 'ball').id]);
      expect(s.critters.length).toBe(two ? 2 : 1);
      expect(s.critters[0].pet.fever).toBeGreaterThan(0);
      expect(thing(s, 'plant').state).toBe('two fruit');
      // Reloaded now and twice more as things happen (the bowl filled hot, the urn filling, the loaf eaten), each copy
      // runs 20 seconds beside the game it came from, event for event, and ends as the same save.
      for (let k = 0; k < 3; k++) {
        const copy = deserialize(serialize(s));
        for (let i = 0; i < ticks(20); i++) expect(step(copy)).toEqual(step(s));
        expect(serialize(copy)).toBe(serialize(s));
      }
      // (By now the cauldron has filled the bowl, hot, unless it has just been eaten from; and the urn has drinks in it.)
      const bowl = thing(s, 'soup');
      if (bowl.state === 'full') expect(traitOf(s, bowl)).toBe(HOT);
      expect(s.urn.drinks).toBeGreaterThan(0);
    }
  });
});
