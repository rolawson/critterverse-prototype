// C1b: the game draws every critter with the puppet, and every state shows by shape, pose or motion (X2), never by a body
// tint. These check which face the sim's state gets, that the six low states each have their own look, and that nothing
// draws a bad number or tints the body.

import { describe, expect, it } from 'vitest';
import { DRIVES, addCritter, createSim, defaultGenome, step } from '../../core/index.ts';
import type { Critter, SimState } from '../../core/index.ts';
import { mixColour } from '../puppet.ts';
import { drawPet, drawCard, layoutCards, poseFor, stateOf, wordOf } from './critter.ts';

/** A canvas context that draws nothing but records the colours it was given and any number that was not finite. */
function fakeContext(): { ctx: CanvasRenderingContext2D; fills: Set<string>; stats: { calls: number; bad: number } } {
  const stats = { calls: 0, bad: 0 };
  const fills = new Set<string>();
  const store: Record<string | symbol, unknown> = {};
  const ctx = new Proxy(store, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'measureText') return () => ({ width: 40 });
      return (...args: unknown[]) => {
        stats.calls++;
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) stats.bad++;
      };
    },
    set(target, key, value) {
      if (key === 'fillStyle' && typeof value === 'string') fills.add(value);
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, fills, stats };
}

function fresh(): { s: SimState; me: Critter } {
  const s = createSim(3, defaultGenome(), 'full');
  // Everything quiet, so only what a test sets shows.
  const me = s.critters[0];
  me.chem.drives.fill(0.1);
  return { s, me };
}

const LOW_FOR_DRIVE: Record<string, string> = {
  hunger: 'stupor',
  tiredness: 'languor',
  boredom: 'depression',
  loneliness: 'depression',
  distress: 'angry',
  pain: 'handicapped',
  fear: 'trauma',
};
const FEELING_FOR_DRIVE: Record<string, string> = {
  hunger: 'hungry',
  tiredness: 'tired',
  boredom: 'bored',
  loneliness: 'lonely',
  distress: 'upset',
  pain: 'sore',
  fear: 'scared',
};

describe('which face a critter wears (C1b)', () => {
  it('is content when nothing is strong, and asleep when it sleeps', () => {
    const { s, me } = fresh();
    expect(stateOf(s, me)).toBe('content');
    me.pet.asleep = true;
    expect(stateOf(s, me)).toBe('asleep');
  });

  it('shows each strong feeling with its own face', () => {
    const seen = new Set<string>();
    DRIVES.forEach((name, d) => {
      const { s, me } = fresh();
      me.chem.drives[d] = 0.97;
      const state = stateOf(s, me);
      expect(state, name).toBe(FEELING_FOR_DRIVE[name]);
      seen.add(state);
    });
    expect(seen.size).toBe(DRIVES.length);
  });

  it('gives each low state its own look, and the low state wins over the feeling', () => {
    const seen = new Set<string>();
    DRIVES.forEach((name, d) => {
      const { s, me } = fresh();
      me.chem.drives[d] = 0.97;
      me.pet.low[d] = 1;
      const state = stateOf(s, me);
      expect(state, name).toBe(LOW_FOR_DRIVE[name]);
      // (Stupor, languor, depression, anger, handicapped, trauma: six, with depression for boredom and loneliness both.)
      seen.add(state);
      // And the card says the low state's own name.
      expect(wordOf(me, state)).toBe(me.genome.low.states[name as keyof typeof me.genome.low.states].name);
    });
    expect(seen.size).toBe(6);
    // No low state is also how a plain feeling looks.
    for (const low of seen) expect(Object.values(FEELING_FOR_DRIVE)).not.toContain(low);
  });

  it('draws every state, every action and a pair without a bad number, and never tints the body', () => {
    const { s, me } = fresh();
    for (let d = 0; d < DRIVES.length; d++) {
      for (const low of [0, 1]) {
        me.chem.drives.fill(0.1);
        me.chem.drives[d] = 0.97;
        me.pet.low.fill(0);
        me.pet.low[d] = low;
        for (let verb = 0; verb < 17; verb++) {
          me.pet.action = verb;
          me.pet.phase = 'act';
          me.pet.attention = 0;
          me.pet.phaseTicks = 7;
          for (const time of [0, 1.3, 7.7]) {
            const pose = poseFor(s, 300, time, time > 5);
            const { ctx, fills, stats } = fakeContext();
            drawPet(ctx, s, pose, time, me);
            expect(stats.bad).toBe(0);
            expect(stats.calls).toBeGreaterThan(20);
            // The body is its own colour in every state: none of the old stupor-green or anger-red mixes.
            expect(fills.has(me.genome.look.body)).toBe(true);
            expect(fills.has(mixColour(me.genome.look.body, '#a9c48a', 0.6))).toBe(false);
            expect(fills.has(mixColour(me.genome.look.body, '#e0412f', 0.45))).toBe(false);
          }
        }
      }
    }
  });

  it('puts a card over each of two critters, apart, with a name and a word', () => {
    const s = createSim(3, defaultGenome(), 'full');
    addCritter(s);
    s.critters[0].pet.x = 40;
    s.critters[1].pet.x = 43;
    s.critters[1].chem.drives[0] = 0.97;
    const poses = s.critters.map((c, i) => poseFor(s, 400 + i * 20, 1, false, c));
    const { ctx, stats } = fakeContext();
    const cards = layoutCards(ctx, s, poses, { 0: 'Mo', 1: 'Pip' });
    expect(cards).toHaveLength(2);
    expect(cards.map((c) => c.name).sort()).toEqual(['Mo', 'Pip']);
    expect(cards.find((c) => c.name === 'Pip')!.word).toBe('hungry');
    const [a, b] = [...cards].sort((x, y) => x.left - y.left);
    expect(a.left + a.w).toBeLessThanOrEqual(b.left);
    expect(cards.filter((c) => c.selected)).toHaveLength(1);
    for (const c of cards) drawCard(ctx, c, 1);
    expect(stats.bad).toBe(0);
    // (Rob, 11/23: a card shows only for a moment, so only the one that was tapped or fell ill.)
    expect(layoutCards(ctx, s, poses, { 0: 'Mo', 1: 'Pip' }, new Set([1])).map((c) => c.name)).toEqual(['Pip']);
  });

  it('a step of the sim never needs the puppet (the sim does not read looks)', () => {
    const { s } = fresh();
    expect(step(s, [])).toBeDefined();
  });
});

describe('H1: hot or cold on its face and its card', () => {
  it('past the comfortable band it wears hot or cold (and the card says so); inside it, as before; asleep still wins', () => {
    const { s, me } = fresh();
    me.pet.temp = 0.6;
    expect(stateOf(s, me)).toBe('content');
    me.pet.temp = 0.8;
    expect(stateOf(s, me)).toBe('hot');
    expect(wordOf(me, 'hot')).toBe('hot');
    me.pet.temp = 0.2;
    expect(stateOf(s, me)).toBe('cold');
    expect(wordOf(me, 'cold')).toBe('cold');
    me.pet.asleep = true;
    expect(stateOf(s, me)).toBe('asleep');
  });
});

describe('H2b: a fever on its face and its card', () => {
  it('feverish (swaying, spiral eyes, a thermometer) ahead of hot; a low state and asleep still come first', () => {
    const { s, me } = fresh();
    me.pet.temp = 0.8;
    expect(stateOf(s, me)).toBe('hot');
    me.pet.fever = 60;
    expect(stateOf(s, me)).toBe('feverish');
    expect(wordOf(me, 'feverish')).toBe('feverish');
    const { ctx, stats } = fakeContext();
    drawPet(ctx, s, poseFor(s, 200, 1.2, false, me), 1.2, me);
    expect(stats.bad).toBe(0);
    me.pet.low[DRIVES.indexOf('pain')] = 1;
    expect(stateOf(s, me)).toBe('handicapped');
  });
});
