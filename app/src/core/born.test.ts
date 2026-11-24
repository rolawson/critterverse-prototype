// SC: each critter's own age. A critter has a birth tick; the panel shows its age from that, not from the room's start.

import { describe, expect, it } from 'vitest';
import { TICK_HZ } from './types.ts';
import { addCritter, createSim, deserialize, run, serialize } from './sim.ts';
import { inspect } from './inspect.ts';
import { asOneCritterSave } from './save.ts';
import { ticks } from './testkit.ts';

describe('SC: birth ticks', () => {
  it('the first critter is born at 0 and one added later at the tick it came in', () => {
    const s = createSim(5, undefined, 'full');
    run(s, ticks(30));
    expect(s.critters[0].born).toBe(0);
    const added = addCritter(s)!;
    expect(added.born).toBe(s.tick);
    run(s, ticks(10));
    expect(inspect(s, s.critters[0]).age).toBeCloseTo(40, 0);
    expect(inspect(s, added).age).toBeCloseTo(10, 0);
  });

  it('a save keeps each critter\'s birth tick, and so its age', () => {
    const s = createSim(6, undefined, 'full');
    run(s, ticks(20));
    const added = addCritter(s)!;
    run(s, ticks(5));
    const back = deserialize(serialize(s));
    expect(back.critters.map((c) => c.born)).toEqual([0, added.born]);
    expect(inspect(back, back.critters[1]).age).toBeCloseTo(5, 0);
  });

  it('a save without birth ticks counts from 0, the start of the room', () => {
    const s = createSim(7, undefined, 'full');
    run(s, ticks(12));
    addCritter(s);
    const raw = JSON.parse(serialize(s)) as { critters: { born?: number }[] };
    for (const c of raw.critters) delete c.born;
    const back = deserialize(JSON.stringify(raw));
    expect(back.critters.map((c) => c.born)).toEqual([0, 0]);
    expect(inspect(back, back.critters[0]).age).toBeCloseTo(back.tick / TICK_HZ, 5);
  });

  it('a version 13 one-critter save loads with age from 0', () => {
    const s = createSim(8, undefined, 'classic');
    run(s, ticks(8));
    const old = asOneCritterSave(s) as { born?: number };
    delete old.born;
    const back = deserialize(JSON.stringify(old));
    expect(back.critters[0].born).toBe(0);
  });

  it('having a birth tick changes nothing the critters do', () => {
    const a = createSim(9, undefined, 'full');
    const b = createSim(9, undefined, 'full');
    for (const c of b.critters) c.born = 123;
    run(a, ticks(20));
    run(b, ticks(20));
    expect(a.critters[0].chem.drives).toEqual(b.critters[0].chem.drives);
    expect(a.critters[0].pet.x).toBe(b.critters[0].pet.x);
  });
});
