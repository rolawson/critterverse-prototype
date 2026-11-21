import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  DEFAULT_LOOK,
  EAR_SHAPES,
  LATER_EAR_SHAPES,
  LATER_TAIL_SHAPES,
  LATER_TOP_SHAPES,
  LOW_STATES,
  STATES,
  TAIL_SHAPES,
  TOP_SHAPES,
  completeLook,
  drawPuppet,
  type LookGenes,
  type PartsLook,
} from '../view/puppet.ts';
import { GENES, MO_LOOK, PIP_LOOK, makeRng, rollLook, rollSet } from './genes.ts';

/** A canvas context that draws nothing, but counts the drawing calls and any number it was given that was not finite. */
function fakeContext(): { ctx: CanvasRenderingContext2D; stats: { calls: number; bad: number } } {
  const stats = { calls: 0, bad: 0 };
  const store: Record<string | symbol, unknown> = {};
  const ctx = new Proxy(store, {
    get(target, key) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        stats.calls++;
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) stats.bad++;
      };
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, stats };
}

describe('the look lab (L1)', () => {
  it('rolls the same twelve critters for the same roll number', () => {
    expect(rollSet(7)).toEqual(rollSet(7));
    expect(rollSet(7)).not.toEqual(rollSet(8));
  });

  it('gives every one of the twelve a different pairing of ear shape and tail (LK3)', () => {
    for (let roll = 1; roll <= 200; roll++) {
      const set = rollSet(roll);
      expect(set).toHaveLength(12);
      const pairs = new Set(set.map((l) => `${l.earShape}/${l.tailShape}`));
      expect(pairs.size).toBe(12);
    }
  });

  it('has a control for every gene: today’s eight and the six new slots', () => {
    const keys = new Set(GENES.map((g) => g.key));
    expect(keys.size).toBe(14);
    for (const key of Object.keys(DEFAULT_LOOK)) expect(keys.has(key as keyof LookGenes)).toBe(true);
    expect(GENES.filter((g) => g.group === 'today')).toHaveLength(8);
    expect(GENES.filter((g) => g.group === 'new')).toHaveLength(6);
  });

  it('keeps rolled genes inside the slider ranges', () => {
    const rng = makeRng(3);
    for (let i = 0; i < 300; i++) {
      const look = rollLook(rng);
      for (const def of GENES) {
        if (def.kind === 'range') {
          const v = look[def.key] as number;
          expect(v).toBeGreaterThanOrEqual(def.min);
          expect(v).toBeLessThanOrEqual(def.max);
        }
        if (def.kind === 'options') expect(def.options).toContain(look[def.key]);
        if (def.kind === 'colour') expect(String(look[def.key])).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  it('tells Mo and Pip apart by shape', () => {
    expect(MO_LOOK.earShape).not.toBe(PIP_LOOK.earShape);
    expect(MO_LOOK.tailShape).not.toBe(PIP_LOOK.tailShape);
  });

  it('fills in the new genes on a look that has only today’s eight', () => {
    const today: Partial<LookGenes> = {
      body: DEFAULT_LOOK.body,
      belly: DEFAULT_LOOK.belly,
      spots: DEFAULT_LOOK.spots,
      earUnderside: DEFAULT_LOOK.earUnderside,
      size: DEFAULT_LOOK.size,
      roundness: DEFAULT_LOOK.roundness,
      earPetals: DEFAULT_LOOK.earPetals,
      eyeSize: DEFAULT_LOOK.eyeSize,
    };
    expect(completeLook(today)).toEqual(DEFAULT_LOOK);
    expect(completeLook(undefined)).toEqual(DEFAULT_LOOK);
    expect(completeLook({ earShape: 'pointed', size: Number.NaN }).size).toBe(DEFAULT_LOOK.size);
    expect(completeLook({ earShape: 'pointed' }).earShape).toBe('pointed');
  });

  it('keeps plants and fins out of the game set (Rob, 11/21)', () => {
    const banned = /petal|leaf|flower|sprout|grass|fin|wing|crest/;
    for (const name of [...EAR_SHAPES, ...TAIL_SHAPES, ...TOP_SHAPES]) expect(name).not.toMatch(banned);
    expect(EAR_SHAPES).toHaveLength(4);
    expect(TAIL_SHAPES).toHaveLength(4);
    expect(TOP_SHAPES).toHaveLength(4);
  });

  it('never rolls a later part, and a later part or an old "petal" never reaches a game look', () => {
    for (let roll = 1; roll <= 100; roll++) {
      for (const l of rollSet(roll)) {
        expect(LATER_EAR_SHAPES).not.toContain(l.earShape);
        expect(LATER_TAIL_SHAPES).not.toContain(l.tailShape);
        expect(LATER_TOP_SHAPES).not.toContain(l.topShape);
      }
    }
    expect(completeLook({ earShape: 'fin', tailShape: 'leaf', topShape: 'sprout' })).toEqual(DEFAULT_LOOK);
    expect(completeLook({ earShape: 'petal' }).earShape).toBe(DEFAULT_LOOK.earShape);
  });
});

describe('the puppet', () => {
  it('draws every state and action over several bodies without a bad number', () => {
    const looks = [DEFAULT_LOOK, MO_LOOK, PIP_LOOK, ...rollSet(5), ...rollSet(6)];
    for (const look of looks) {
      for (const state of [...STATES, ...LOW_STATES]) {
        for (const action of [null, ...ACTIONS]) {
          for (const time of [0, 0.37, 2.1, 9.9]) {
            for (const facing of [1, -1] as const) {
              const { ctx, stats } = fakeContext();
              drawPuppet(ctx, look, { state, action, time, facing, talking: time > 5, progress: time > 2 ? (time % 1) : undefined }, 100, 200, 1.2);
              expect(stats.calls).toBeGreaterThan(20);
              expect(stats.bad).toBe(0);
            }
          }
        }
      }
    }
  });

  it('draws every part option', () => {
    const rng = makeRng(11);
    for (const def of GENES) {
      if (def.kind !== 'options') continue;
      for (const opt of [...def.options, ...(def.later ?? [])]) {
        for (const petals of [1, 3]) {
          const look = { ...rollLook(rng), [def.key]: opt, earPetals: petals } as PartsLook;
          const { ctx, stats } = fakeContext();
          drawPuppet(ctx, look, { state: 'content', time: 1 }, 0, 0);
          expect(stats.bad).toBe(0);
        }
      }
    }
  });
});
