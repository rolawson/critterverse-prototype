// The Look Pass (11/22): every thing in the room is drawn in one soft light (finish.ts). These draw every thing in each of
// its looks, warm and cold, on the wall and on the floor, mid-squeak and mid-clunk, at several moments, and check that
// nothing draws a bad number and that a hot thing and a cold one are told apart by what is drawn, not by a colour alone.

import { describe, expect, it } from 'vitest';
import { CLASSES, KIND_DEFS, PLANT_STAGES, WALL_SPOT, createSim } from '../../core/index.ts';
import type { SimState } from '../../core/index.ts';
import { drawBed, drawPlatform, drawTrampoline } from './furniture.ts';
import { drawGlimmer } from './garden.ts';
import { clunk } from './sources.ts';
import { drawStructure } from './structure.ts';
import { drawCandleLight, drawLampLight, drawPlate, drawThing, drawTorchLight } from './things.ts';

type Obj = SimState['objects'][number];

/** A canvas context that draws nothing but counts its calls, the numbers that were not finite, and what was drawn how. */
function fakeContext(): { ctx: CanvasRenderingContext2D; stats: { calls: number; bad: number; strokes: number; fills: number } } {
  const stats = { calls: 0, bad: 0, strokes: 0, fills: 0 };
  const check = (args: unknown[]): void => {
    stats.calls++;
    for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) stats.bad++;
  };
  const gradient = { addColorStop: (...args: unknown[]) => check(args) };
  const store: Record<string | symbol, unknown> = { globalAlpha: 1 };
  const ctx = new Proxy(store, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'measureText') return () => ({ width: 40 });
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return (...args: unknown[]) => (check(args), gradient);
      if (key === 'stroke') return () => (stats.strokes++, check([]));
      if (key === 'fill') return () => (stats.fills++, check([]));
      return (...args: unknown[]) => check(args);
    },
    set(target, key, value) {
      if (typeof value === 'number' && !Number.isFinite(value)) stats.bad++;
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, stats };
}

function setLook(o: Obj, state: string): void {
  o.state = state;
  o.cls = CLASSES.indexOf(KIND_DEFS[o.kind].classFor(state) as (typeof CLASSES)[number]);
}

/** Every thing in the full room, in each of its looks (the plant at every stage, with fruit and spent), as copies. */
function everyLook(s: SimState): Obj[] {
  const out: Obj[] = [];
  for (const o of s.objects) {
    if (o.kind === 'hand') continue;
    const looks = o.kind === 'plant' ? [...PLANT_STAGES, 'one fruit', 'two fruit', 'one fruit left', 'spent'] : KIND_DEFS[o.kind].states.length ? [...KIND_DEFS[o.kind].states] : [''];
    for (const look of looks) {
      const t = { ...o, on: -1 };
      if (look) setLook(t, look);
      out.push(t);
    }
  }
  return out;
}

describe('the room\'s things, in soft light (Look Pass)', () => {
  it('every thing draws in each look, warm, cold and in between, at several moments, with no bad numbers', () => {
    const s = createSim(1, undefined, 'full');
    s.tick = 400;
    const { ctx, stats } = fakeContext();
    for (const o of everyLook(s)) {
      for (const temp of [0, 0.5, 1]) {
        if (typeof o.temp === 'number' || o.kind === 'soup' || o.kind === 'urn') o.temp = temp;
        for (const drinks of [0, s.critters[0].genome.world.urnDrinks]) {
          s.urn.drinks = drinks;
          for (const time of [0, 0.37, 1.35, 7.9, 123.4]) drawThing(ctx, s, o, 300, time);
        }
      }
    }
    expect(stats.calls).toBeGreaterThan(1000);
    expect(stats.bad).toBe(0);
  });

  it('the torch on a wall spot, the doll mid-squeak and the bread box mid-clunk draw cleanly', () => {
    const s = createSim(1, undefined, 'full');
    s.tick = 400;
    const { ctx, stats } = fakeContext();
    const torch = { ...s.objects.find((o) => o.kind === 'torch')!, on: WALL_SPOT };
    for (const state of ['out', 'lit']) {
      setLook(torch, state);
      drawThing(ctx, s, torch, 300, 2.2);
    }
    for (const c of s.critters) c.pet.squeakAt = s.tick - 3;
    drawThing(ctx, s, s.objects.find((o) => o.kind === 'doll')!, 300, 2.2);
    clunk.at = 2;
    for (const time of [2, 2.1, 2.3, 2.44, 3]) drawThing(ctx, s, s.objects.find((o) => o.kind === 'breadbox')!, 300, time);
    clunk.at = -Infinity;
    expect(stats.bad).toBe(0);
  });

  it('the furniture, the plate, the lights, the glimmer and the room\'s structure draw cleanly', () => {
    const s = createSim(1, undefined, 'full');
    const { ctx, stats } = fakeContext();
    drawBed(ctx, 300);
    for (const dip of [0, 0.5, 1]) drawTrampoline(ctx, 300, dip);
    drawPlatform(ctx, 300, 1.35);
    drawPlate(ctx, 300);
    drawCandleLight(ctx, s, 300, 0);
    drawLampLight(ctx, s, 300);
    drawTorchLight(ctx, s, 300, 0);
    drawGlimmer(ctx, 300, 200, 0.3, 1.35);
    drawStructure(ctx, s);
    expect(stats.calls).toBeGreaterThan(100);
    expect(stats.bad).toBe(0);
  });

  it('hot soup and cold soup are told apart by what is drawn on them (steam over one, frost on the other), not by a colour', () => {
    const s = createSim(1, undefined, 'full');
    const soup = { ...s.objects.find((o) => o.kind === 'soup')!, on: -1 };
    setLook(soup, 'full');
    const drawn = (temp: number): { strokes: number; fills: number } => {
      soup.temp = temp;
      const { ctx, stats } = fakeContext();
      drawThing(ctx, s, soup, 300, 1.35);
      return stats;
    };
    const tepid = drawn(0.5);
    const hot = drawn(1);
    const cold = drawn(0);
    // Steam: filled wisps over the bowl. Frost: a stroked crust and icicles on its rim.
    expect(hot.fills).toBeGreaterThan(tepid.fills);
    expect(cold.strokes).toBeGreaterThan(tepid.strokes);
    expect(hot.strokes).toBe(tepid.strokes);
  });
});
