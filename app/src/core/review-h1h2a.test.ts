// The fresh-eyes review of H1 and H2a together (11/21). Two of its findings lost a game on reload: one critter finished
// the loaf the other was holding, so the holder held a thing gone from the room and the save was refused; and a save from
// before H1 got the cauldron with its soup bowl left by where the apple was, out of reach, so the bowl never filled again.

import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { setState } from './room.ts';
import { createSim, deserialize, deserializeWithNotes, serialize, step } from './sim.ts';
import { asR1Save, noDeath } from './testkit.ts';
import { biteLoaf } from './things/bread.ts';
import type { SimState } from './types.ts';
import { FLOOR, ROOMS } from './world.ts';

const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;

/** Two critters in the full room, the second holding the loaf. */
function secondHoldsLoaf(seed: number): SimState {
  const s = createSim(seed, noDeath(defaultGenome()), 'full');
  step(s, [{ type: 'add' }]);
  const loaf = thing(s, 'bread');
  expect(loaf.present).toBe(true);
  for (const c of s.critters) c.pet.holding = -1;
  s.critters[1].pet.holding = loaf.id;
  return s;
}

describe('the H1/H2a review: a thing eaten from the other critter’s paws', () => {
  it('the last bite of a loaf the other critter holds: it lets go, and the game saves and loads', () => {
    const s = secondHoldsLoaf(3);
    const loaf = thing(s, 'bread');
    setState(loaf, 'last bite');
    biteLoaf(s, loaf);
    expect(loaf.present).toBe(false);
    expect(s.critters.map((c) => c.pet.holding)).toEqual([-1, -1]);
    const loaded = deserialize(serialize(s));
    expect(loaded.critters).toHaveLength(2);
  });

  it('a save already holding a thing gone from the room loads, the critter letting go (not a newborn in its place)', () => {
    const s = secondHoldsLoaf(4);
    const loaf = thing(s, 'bread');
    const saved = JSON.parse(serialize(s)) as SimState;
    const savedLoaf = saved.objects.find((o) => o.id === loaf.id)!;
    savedLoaf.present = false;
    savedLoaf.returnsAt = -1;
    const { state: loaded } = deserializeWithNotes(JSON.stringify(saved));
    expect(loaded.critters).toHaveLength(2);
    expect(loaded.critters[1].pet.holding).toBe(-1);
    expect(loaded.critters[1].lang).toEqual(s.critters[1].lang);
  });
});

describe('the H1/H2a review: a save from before H1 gets its bowl by the cauldron', () => {
  it('the bowl goes where a new room has it, within the cauldron’s reach, and fills there', () => {
    const s = createSim(2, noDeath(defaultGenome()), 'full');
    // (Where R1's room had the bowl: beside the apple.)
    const bowl = thing(s, 'soup');
    bowl.x = 71;
    bowl.homeX = 71;
    setState(bowl, 'empty');
    const { state: loaded } = deserializeWithNotes(asR1Save(s));
    const home = ROOMS.full.things.find((r) => r.kind === 'soup')!;
    const after = thing(loaded, 'soup');
    expect([after.x, after.homeX, after.on]).toEqual([home.x, home.x, FLOOR]);
    const pot = thing(loaded, 'cauldron');
    expect(Math.abs(pot.x - after.x)).toBeLessThanOrEqual(defaultGenome().heat.fillRange);
    // (Left to itself, the cauldron fills it.)
    for (let i = 0; i < 20 * 20 && after.state === 'empty'; i++) step(loaded, []);
    expect(after.state).toBe('full');
  });
});

describe('the H1/H2a review: nothing out of the room is pressed', () => {
  it('a candle or a jack-in-the-box out of the room stays as it was when pressed', () => {
    const s = createSim(1, noDeath(defaultGenome()), 'full');
    for (const kind of ['candle', 'jack']) {
      const o = thing(s, kind);
      if (kind === 'jack') setState(o, 'open');
      o.present = false;
      const before = o.state;
      step(s, [{ type: 'toggle', id: o.id }]);
      expect(o.state).toBe(before);
    }
  });
});
