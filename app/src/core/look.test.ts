// C1b: the lab's look genes in the game's genome (11/21). A look is never rolled from the run's own random stream, so no
// number in any run moves; a save with no look genes loads with them filled in, and no version bump; the second critter
// differs by shape; and no later part (fin, leaf, sprout) is ever rolled or loaded.

import { describe, expect, it } from 'vitest';
import { completeGenome, defaultGenome } from './genome.ts';
import {
  BLUSH_SHAPES,
  DEFAULT_LOOK,
  EAR_SHAPES,
  LEGACY_SECOND,
  PAD_SHAPES,
  PATTERNS,
  TAIL_SHAPES,
  TOP_SHAPES,
  completeGameLook,
  hashSeed,
  lightness,
  lookApart,
  lookFromSeed,
  makeRng,
  rollLook,
} from './look.ts';
import { addCritter, asOneCritterSave, createSim, deserialize, deserializeWithNotes, run, serialize, step } from './sim.ts';
import { noDeath, ticks, typeAndSay } from './testkit.ts';
import type { SimState } from './types.ts';

const LATER = ['fin', 'leaf', 'sprout', 'petal', 'horn', 'crest'];

function isGameLook(l: ReturnType<typeof rollLook>): boolean {
  return (
    EAR_SHAPES.includes(l.earShape) &&
    TAIL_SHAPES.includes(l.tailShape) &&
    TOP_SHAPES.includes(l.topShape) &&
    PATTERNS.includes(l.pattern) &&
    BLUSH_SHAPES.includes(l.blushShape) &&
    PAD_SHAPES.includes(l.padShape) &&
    l.earPetals >= 1 &&
    l.earPetals <= 3 &&
    Number.isInteger(l.earPetals)
  );
}

/** A state with every critter's look taken out, to compare two runs by the sim's numbers alone. */
function withoutLooks(s: SimState): string {
  const copy = JSON.parse(serialize(s)) as SimState;
  for (const c of copy.critters) (c.genome as { look?: unknown }).look = null;
  return JSON.stringify(copy);
}

describe('looks and the main random stream (C1b)', () => {
  it('the genome has all fourteen look genes, and a new pet has today\'s pet\'s look', () => {
    const g = defaultGenome();
    expect(Object.keys(g.look).sort()).toEqual(Object.keys(DEFAULT_LOOK).sort());
    expect(Object.keys(g.look)).toHaveLength(14);
    expect(g.look).toEqual(DEFAULT_LOOK);
    expect(createSim(3).critters[0].genome.look).toEqual(DEFAULT_LOOK);
    expect(isGameLook(DEFAULT_LOOK)).toBe(true);
    // Three ears a side and a tuft crowd into a crown, so today's pet has a bare top.
    expect(DEFAULT_LOOK.topShape).toBe('bare');
  });

  it('adding a critter (which rolls a look) never advances the main random stream', () => {
    for (const seed of [1, 2, 3, 7, 11]) {
      const s = createSim(seed, defaultGenome(), 'full');
      run(s, ticks(5));
      const before = s.rng;
      addCritter(s);
      expect(s.rng).toBe(before);
    }
  });

  it('a look changes no number: the same run with another look on the second critter is the same run', () => {
    for (const seed of [1, 5, 9]) {
      const a = createSim(seed, noDeath(), 'full');
      const b = createSim(seed, noDeath(), 'full');
      run(a, ticks(4));
      run(b, ticks(4));
      addCritter(a);
      addCritter(b);
      // B's second critter, and its first, look another way entirely.
      b.critters[1].genome.look = lookFromSeed(seed + 100);
      b.critters[0].genome.look = lookFromSeed(seed + 200);
      for (let i = 0; i < 20; i++) {
        run(a, ticks(10));
        run(b, ticks(10));
        if (i === 3) {
          typeAndSay(a, 'ball');
          typeAndSay(b, 'ball');
        }
      }
      expect(a.rng).toBe(b.rng);
      expect(withoutLooks(a)).toBe(withoutLooks(b));
    }
  });

  it('a hash of the same numbers is the same, and rolling from it is the same', () => {
    expect(hashSeed(1, 2, 3)).toBe(hashSeed(1, 2, 3));
    expect(hashSeed(1, 2, 3)).not.toBe(hashSeed(1, 2, 4));
    expect(lookFromSeed(5)).toEqual(lookFromSeed(5));
    expect(lookFromSeed(5)).not.toEqual(lookFromSeed(6));
    expect(lookApart(DEFAULT_LOOK, 99)).toEqual(lookApart(DEFAULT_LOOK, 99));
    // A run adds the same second critter every time.
    const a = createSim(4, defaultGenome(), 'full');
    const b = createSim(4, defaultGenome(), 'full');
    run(a, ticks(3));
    run(b, ticks(3));
    expect(addCritter(a)!.genome.look).toEqual(addCritter(b)!.genome.look);
  });
});

describe('old saves get a look (no version bump)', () => {
  /** A saved look with only the eight genes it had before C1b. */
  function oldEight(look: Record<string, unknown>): Record<string, unknown> {
    const { body, belly, spots, earUnderside, size, roundness, earPetals, eyeSize } = look;
    return { body, belly, spots, earUnderside, size, roundness, earPetals, eyeSize };
  }

  it('a one-critter save without the six genes loads as today\'s pet, with no version bump of its own', () => {
    const s = createSim(2, defaultGenome(), 'full');
    const o = JSON.parse(serialize(s));
    o.critters[0].genome.look = oldEight(o.critters[0].genome.look);
    const { state } = deserializeWithNotes(JSON.stringify(o));
    expect(state.version).toBe(s.version); // looks add no version (R1 took 15 for levels)
    expect(state.critters[0].genome.look).toEqual(DEFAULT_LOOK);
    // And a version 13 save, the way an older build wrote it.
    const old = asOneCritterSave(s);
    old.genome.look = oldEight(old.genome.look);
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.critters[0].genome.look).toEqual(DEFAULT_LOOK);
  });

  it('a C1a pair (the second blue, with five ear petals) loads with a second look that differs by shape', () => {
    const s = createSim(2, defaultGenome(), 'full');
    addCritter(s);
    const o = JSON.parse(serialize(s));
    o.critters[0].genome.look = oldEight(o.critters[0].genome.look);
    o.critters[1].genome.look = { ...oldEight(o.critters[1].genome.look), body: '#8fb8e8', spots: '#5f87b8', size: 0.85, earPetals: 5 };
    const a = deserialize(JSON.stringify(o));
    const b = deserialize(JSON.stringify(o));
    const [first, second] = a.critters.map((c) => c.genome.look) as [typeof DEFAULT_LOOK, typeof DEFAULT_LOOK];
    expect(first).toEqual(DEFAULT_LOOK);
    expect(second.earShape).toBe(LEGACY_SECOND.earShape);
    expect(second.tailShape).toBe(LEGACY_SECOND.tailShape);
    expect(second.earShape).not.toBe(first.earShape);
    expect(second.tailShape).not.toBe(first.tailShape);
    expect(second.earPetals).toBeLessThanOrEqual(3);
    // Its old colour and size are kept.
    expect(second.body).toBe('#8fb8e8');
    expect(second.size).toBe(0.85);
    // Deterministic: loading twice gives the same.
    expect(b.critters.map((c) => c.genome.look)).toEqual(a.critters.map((c) => c.genome.look));
  });

  it('a save with a good look keeps it, and a bad value falls back one gene at a time', () => {
    const s = createSim(2, defaultGenome(), 'full');
    addCritter(s);
    const loaded = deserialize(serialize(s));
    expect(loaded.critters[1].genome.look).toEqual(s.critters[1].genome.look);
    const g = completeGenome({ look: { ...DEFAULT_LOOK, earShape: 'fin', tailShape: 'puff', size: 9, earPetals: 7, body: 'red' } });
    expect(g.look.earShape).toBe(DEFAULT_LOOK.earShape);
    expect(g.look.tailShape).toBe('puff');
    expect(g.look.size).toBe(1.35);
    expect(g.look.earPetals).toBe(3);
    expect(g.look.body).toBe(DEFAULT_LOOK.body);
    expect(completeGenome({}).look).toEqual(DEFAULT_LOOK);
  });
});

describe('the second critter differs by shape (LK3)', () => {
  it('over many runs: a different ear shape and tail, a different pattern, and a body that differs in grayscale', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const s = createSim(seed, defaultGenome(), 'full');
      run(s, ticks(seed % 7));
      const second = addCritter(s)!;
      const a = s.critters[0].genome.look;
      const b = second.genome.look;
      expect(b.earShape, `seed ${seed}`).not.toBe(a.earShape);
      expect(b.tailShape, `seed ${seed}`).not.toBe(a.tailShape);
      expect(b.pattern, `seed ${seed}`).not.toBe(a.pattern);
      expect(Math.abs(lightness(b.body) - lightness(a.body)), `seed ${seed}`).toBeGreaterThan(0.15);
      // The pattern shows on its own body in grayscale too.
      expect(Math.abs(lightness(b.spots) - lightness(b.body)), `seed ${seed}`).toBeGreaterThan(0.12);
      expect(isGameLook(b)).toBe(true);
    }
  });

  it('a rolled newcomer also differs from a survivor that was itself rolled, and never from a hand-built look by colour alone', () => {
    let survivor = lookFromSeed(1);
    for (let h = 1; h <= 300; h++) {
      const next = lookApart(survivor, hashSeed(h));
      expect(next.earShape).not.toBe(survivor.earShape);
      expect(next.tailShape).not.toBe(survivor.tailShape);
      expect(Math.abs(lightness(next.body) - lightness(survivor.body))).toBeGreaterThan(0.15);
      survivor = next;
    }
  });

  it('the coat is blue to violet, which a red-green colour-blind eye still tells from today\'s orange', () => {
    for (let h = 1; h <= 200; h++) {
      const look = lookApart(DEFAULT_LOOK, hashSeed(h));
      const n = parseInt(look.body.slice(1), 16);
      const r = (n >> 16) & 255;
      const g = (n >> 8) & 255;
      const b = n & 255;
      // Blue is the biggest of the three, and red and green are never pushed together against it.
      expect(b).toBeGreaterThan(r);
      expect(b).toBeGreaterThanOrEqual(g);
    }
  });
});

describe('no later part is ever rolled (Rob, 11/21: no fins, leaves or sprouts)', () => {
  it('rolls only game options, in range', () => {
    const rng = makeRng(12);
    for (let i = 0; i < 2000; i++) {
      const l = i % 3 === 0 ? rollLook(rng) : i % 3 === 1 ? lookFromSeed(i) : lookApart(DEFAULT_LOOK, hashSeed(i));
      expect(isGameLook(l)).toBe(true);
      for (const v of [l.earShape, l.tailShape, l.topShape, l.pattern, l.blushShape, l.padShape]) expect(LATER).not.toContain(v);
    }
  });

  it('three ears a side never come with a tuft or a bun (the crown)', () => {
    for (let i = 0; i < 2000; i++) {
      const l = lookFromSeed(i);
      if (l.earPetals === 3) expect(['tuft', 'bun']).not.toContain(l.topShape);
    }
  });

  it('a later part in a save never reaches the game', () => {
    const s = createSim(2, defaultGenome(), 'full');
    const o = JSON.parse(serialize(s));
    Object.assign(o.critters[0].genome.look, { earShape: 'fin', tailShape: 'leaf', topShape: 'sprout' });
    const loaded = deserialize(JSON.stringify(o));
    expect(loaded.critters[0].genome.look.earShape).toBe(DEFAULT_LOOK.earShape);
    expect(loaded.critters[0].genome.look.tailShape).toBe(DEFAULT_LOOK.tailShape);
    expect(loaded.critters[0].genome.look.topShape).toBe(DEFAULT_LOOK.topShape);
    expect(completeGameLook({ earShape: 'leaf' }).earShape).toBe(DEFAULT_LOOK.earShape);
  });

  it('steps still run with the new genome', () => {
    const s = createSim(1);
    expect(step(s, [])).toBeDefined();
  });
});
