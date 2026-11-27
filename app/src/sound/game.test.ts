// Sounds (SN, part 2): which sounds the game asks for, for what just happened. No browser needed.

import { describe, expect, it } from 'vitest';
import saved from '../../sounds.json';
import { createSim } from '../core/sim.ts';
import { DRIVES, TICK_HZ } from '../core/types.ts';
import type { SimEvent, SimState } from '../core/types.ts';
import { CATALOG } from './catalog.ts';
import { cuesFor, loopsFor, pickOf } from './game.ts';
import { DEFAULT_KNOBS, VERSIONS } from './types.ts';

function room(): SimState {
  const s = createSim(1);
  s.tick = 100;
  return s;
}
const at = (s: SimState, e: Record<string, unknown>): SimEvent => ({ tick: s.tick, who: s.critters[0].id, ...e }) as unknown as SimEvent;

describe('what the game plays for what happened', () => {
  it('a critter that says a word says it in its own voice, where it stands', () => {
    const s = room();
    const [cue] = cuesFor([at(s, { type: 'said', text: 'babu' })], s);
    expect(cue).toMatchObject({ id: 'say', group: 'voices', x: s.critters[0].pet.x, delay: 0 });
    expect(cue.extras).toEqual({ voice: 'mid', mood: 'content', word: 'babu' });
  });
  it('a word it is torn about is asked; a cry is a cry, or its own word for it', () => {
    const s = room();
    expect(cuesFor([at(s, { type: 'tilt', word: 'eat', shown: 'Eat' })], s)[0]).toMatchObject({ id: 'ask', extras: { word: 'Eat' } });
    expect(cuesFor([at(s, { type: 'yelped', kind: 'hurt', word: null })], s)[0].id).toBe('cry-hurt');
    expect(cuesFor([at(s, { type: 'yelped', kind: 'delighted', word: null })], s)[0].id).toBe('cry-delighted');
    expect(cuesFor([at(s, { type: 'yelped', kind: 'hurt', word: 'no' })], s)[0]).toMatchObject({ id: 'say', extras: { word: 'no' } });
    expect(cuesFor([at(s, { type: 'sob' })], s)[0].id).toBe('whimper');
  });
  it('one mouth says one thing at a time', () => {
    const s = room();
    expect(cuesFor([at(s, { type: 'yelped', kind: 'hurt', word: null }), at(s, { type: 'said', text: 'babu' })], s).map((c) => c.id)).toEqual(['cry-hurt']);
  });
  it('how it feels colours its voice: scared before sore', () => {
    const s = room();
    s.critters[0].chem.drives[DRIVES.indexOf('pain')] = 0.8;
    expect(cuesFor([at(s, { type: 'said', text: 'babu' })], s)[0].extras.mood).toBe('sore');
    s.critters[0].chem.drives[DRIVES.indexOf('fear')] = 0.8;
    expect(cuesFor([at(s, { type: 'said', text: 'babu' })], s)[0].extras.mood).toBe('scared');
  });
  it('says nothing about the past: a game catching up is silent', () => {
    const s = room();
    const old = { ...at(s, { type: 'said', text: 'babu' }), tick: s.tick - 5 * TICK_HZ } as SimEvent;
    expect(cuesFor([old], s)).toEqual([]);
  });
  it('a thing lands by what it is made of and how hard; a thrown one lands a moment later, once', () => {
    const s = room();
    expect(cuesFor([at(s, { type: 'moved', kind: 'ball', x: 3, on: false })], s)[0]).toMatchObject({ id: 'drop-rubber', group: 'things', x: 3, extras: { force: 0.35 }, delay: 0 });
    expect(cuesFor([at(s, { type: 'moved', kind: 'doll', x: 3, on: false })], s)[0].id).toBe('drop-cloth');
    expect(cuesFor([at(s, { type: 'moved', kind: 'soup', x: 3, on: false })], s)[0].id).toBe('drop-ceramic');
    expect(cuesFor([at(s, { type: 'moved', kind: 'candle', x: 3, on: false })], s)[0].id).toBe('drop-wood');
    const thrown = cuesFor([at(s, { type: 'holding', kind: 'ball', held: false }), at(s, { type: 'thrown', kind: 'ball' })], s);
    expect(thrown).toHaveLength(1);
    expect(thrown[0].extras.force).toBe(0.85);
    expect(thrown[0].delay).toBeGreaterThan(0);
  });
  it('the doll squeaks once however many heard it, and the alert is nowhere in the room', () => {
    const s = room();
    expect(cuesFor([at(s, { type: 'squeak', by: 'you', fright: 0 }), at(s, { type: 'squeak', by: 'you', fright: 0 })], s).map((c) => c.id)).toEqual(['squeak']);
    expect(cuesFor([at(s, { type: 'dying', drive: 'hunger' })], s)[0]).toMatchObject({ id: 'alert-worst', group: 'things', x: null });
  });
  it('every sound it asks for is on the board', () => {
    const s = room();
    const events = ['said', 'tilt', 'sob', 'dying', 'squeak', 'fell'].map((type) => at(s, { type, text: 'a', word: 'a', shown: 'a' }));
    const ids = new Set(CATALOG.map((d) => d.id));
    for (const who of [0]) for (const e of events) for (const cue of cuesFor([{ ...e, who } as SimEvent], s)) expect(ids.has(cue.id), cue.id).toBe(true);
    for (const kind of ['ball', 'doll', 'soup', 'candle']) expect(ids.has(cuesFor([at(s, { type: 'moved', kind, x: 1, on: false })], s)[0].id)).toBe(true);
  });
});

describe("the room's own sounds", () => {
  it('the tune plays while the jambox plays, and nothing once every critter has died', () => {
    const s = createSim(1, undefined, 'full');
    const jam = s.objects.find((o) => o.kind === 'jambox')!;
    expect(loopsFor(s).some((l) => l.id === 'tune')).toBe(false);
    jam.state = 'playing';
    expect(loopsFor(s)).toContainEqual({ id: 'tune', x: jam.x });
    for (const c of s.critters) c.pet.dead = true;
    expect(loopsFor(s)).toEqual([]);
  });
  it('the fountain runs while there is one', () => {
    expect(loopsFor(room()).some((l) => l.id === 'fountain')).toBe(false);
    const full = createSim(1, undefined, 'full');
    expect(loopsFor(full).some((l) => l.id === 'fountain')).toBe(true);
  });
});

describe("Rob's picks", () => {
  it('a sound he has not picked, or a file that is not picks, plays version A as designed', () => {
    for (const junk of [null, 7, {}, { picks: 'x' }, { picks: { say: 'x' } }]) expect(pickOf(junk, 'say')).toEqual({ version: 'A', knobs: DEFAULT_KNOBS });
  });
  it('a pick is made safe: an unknown version is A, a slider out of range is brought in', () => {
    expect(pickOf({ picks: { say: { version: 'Z', knobs: { pitch: 9, loud: 'x' } } } }, 'say')).toEqual({ version: 'A', knobs: { pitch: 1, length: 0.5, bright: 0.5, loud: 0.5 } });
  });
  it('the saved file names only sounds on the board, each with a real version', () => {
    const ids = new Set(CATALOG.map((d) => d.id));
    for (const [id, p] of Object.entries(saved.picks)) {
      expect(ids.has(id), id).toBe(true);
      expect(VERSIONS).toContain(p.version);
    }
  });
});
