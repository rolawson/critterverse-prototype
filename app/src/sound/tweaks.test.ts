// Taming the sounds (SQ): the rules for a tweak. No browser needed.

import { describe, expect, it } from 'vitest';
import { CATALOG } from './catalog.ts';
import { GAP_STEPS, LOUD_STEPS, layer, lessOften, quieter, sanitizeTweaks, toggleOff } from './tweaks.ts';

describe('a tweak, a step at a time (SQ)', () => {
  it('quieter walks down the loudness steps and stays at the quietest', () => {
    let t = quieter(undefined);
    const seen = [t.loud];
    for (let i = 0; i < 6; i++) seen.push((t = quieter(t)).loud);
    expect(seen).toEqual([0.7, 0.5, 0.35, 0.25, 0.25, 0.25, 0.25]);
    expect(LOUD_STEPS[0]).toBe(1);
  });
  it('less often walks up the gap steps and stays at the longest', () => {
    let t = lessOften(undefined);
    const seen = [t.gap];
    for (let i = 0; i < 5; i++) seen.push((t = lessOften(t)).gap);
    expect(seen).toEqual([3, 10, 30, 90, 90, 90]);
    expect(GAP_STEPS[0]).toBe(0);
  });
  it('off and back on keeps how quiet and how often; the steps keep the other parts', () => {
    const t = { loud: 0.5, gap: 10 };
    expect(toggleOff(t)).toEqual({ loud: 0.5, gap: 10, off: true });
    expect(toggleOff(toggleOff(t))).toEqual(t);
    expect(toggleOff(undefined)).toEqual({ off: true });
    expect(toggleOff({ off: true })).toEqual({});
    expect(quieter({ gap: 3, off: true })).toEqual({ loud: 0.7, gap: 3, off: true });
    expect(lessOften({ loud: 0.35 })).toEqual({ loud: 0.35, gap: 3 });
  });
  it('a number between steps is taken as its nearest step first', () => {
    expect(quieter({ loud: 0.52 }).loud).toBe(0.35);
    expect(lessOften({ gap: 12 }).gap).toBe(30);
  });
});

describe('tweaks made safe (SQ)', () => {
  it('only sounds in the catalog; values snapped to the nearest step; as made dropped; no gap on a loop', () => {
    expect(
      sanitizeTweaks({
        'no-such-sound': { loud: 0.5 },
        squeak: { loud: 0.48, gap: 11, off: true },
        bounce: { loud: 1, gap: 0, off: false },
        'jack-pop': { loud: 9, gap: -4 },
        'fan-hum': { loud: 0.27, gap: 30 },
        fountain: { gap: 90 },
        drink: 'loud',
        'lamp-switch': { loud: 'x', gap: Infinity, off: 'yes' },
        'torch-light': { gap: 95 },
      }),
    ).toEqual({
      squeak: { loud: 0.5, gap: 10, off: true },
      'fan-hum': { loud: 0.25 },
      'torch-light': { gap: 90 },
    });
  });
  it('anything that is not tweaks is none', () => {
    for (const junk of [null, undefined, 7, 'x', [], [{ loud: 0.5 }]]) expect(sanitizeTweaks(junk)).toEqual({});
  });
  it('every loop and one-shot in the catalog can be tweaked', () => {
    for (const d of CATALOG) expect(sanitizeTweaks({ [d.id]: { off: true } })).toEqual({ [d.id]: { off: true } });
  });
});

describe('the game\'s own and the player\'s (SQ)', () => {
  it('the player\'s set, once there is one, is the whole of it; until then the game\'s own', () => {
    const baked = { squeak: { loud: 0.5 }, bounce: { gap: 3 } };
    expect(layer(baked, { squeak: { off: true } })).toEqual({ squeak: { off: true } });
    expect(layer(baked, null)).toEqual(baked);
    // (A player who put everything back hears it all as made, the game's own tweaks too.)
    expect(layer(baked, {})).toEqual({});
    expect(layer({}, { drink: { loud: 0.7 } })).toEqual({ drink: { loud: 0.7 } });
  });
});
