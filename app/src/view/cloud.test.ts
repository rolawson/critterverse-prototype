// The copy for Claude (11/22): the save split into parts under 200 KB, and each critter's report document. The page's
// database itself is only on Rob's phone; here, as at localhost, there is none, and `startCloud` does nothing.

import { describe, expect, it } from 'vitest';
import { createSim, run, serialize } from '../core/sim.ts';
import { noDeath, teachNoun, ticks } from '../core/testkit.ts';
import { reportDoc, splitSave, startCloud } from './cloud.ts';

describe('the copy for Claude (the phone\'s database)', () => {
  it('splits a save into parts that each serialize under 200 KB and join back to the save', () => {
    const s = createSim(1, noDeath(), 'full');
    run(s, ticks(30));
    const text = serialize(s).repeat(4);
    const parts = splitSave(text);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join('')).toBe(text);
    const enc = new TextEncoder();
    for (const p of parts) expect(enc.encode(JSON.stringify({ text: p })).length).toBeLessThan(200_000);
    expect(splitSave('')).toEqual(['']);
  });

  it('a report document has its name, age, alive or not, the teaching report and when, and stays well under 256 KiB', () => {
    const s = createSim(2, noDeath(), 'full');
    run(s, ticks(5));
    teachNoun(s, 'ball', 'ball');
    const doc = reportDoc(s, 0, 'Mo', '2026-11-22T12:00:00.000Z')!;
    expect(doc.name).toBe('Mo');
    expect(doc.alive).toBe(true);
    expect(doc.ageSec).toBe(Math.round(s.tick / 10));
    expect(doc.updatedAt).toBe('2026-11-22T12:00:00.000Z');
    expect((doc.words as { word: string; means: string }[]).find((w) => w.word === 'ball')?.means).toBe('the ball');
    expect(JSON.stringify(doc).length).toBeLessThan(50_000);
    expect(reportDoc(s, 1, 'Pip', '')).toBeNull();
  });

  it('with no database (localhost, the tests), it does nothing at all', async () => {
    (globalThis as { window?: unknown }).window ??= {};
    expect(await startCloud({ state: () => null, saveText: () => '', nameOf: () => '' })).toBe(false);
  });
});
