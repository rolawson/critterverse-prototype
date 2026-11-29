// The Sound fold's list (SQb): the tap rule and which rows, in what order, with what state. No browser.

import { describe, expect, it, vi } from 'vitest';
import type { HeardSound, Switches } from '../sound/game.ts';
import type { Tweaks } from '../sound/tweaks.ts';
import { nextSet, soundPic, soundRows } from './soundfold.ts';

// (The drawings need a browser's canvas: none here, and the rows don't draw.)
vi.mock('./pictures.ts', () => ({ thingPicture: () => null }));

const ALL_ON: Switches = { voices: true, things: true, room: true };
const heard = (id: string, count: number, last: number, loop = false, playing = false): HeardSound => ({ id, count, last, loop, playing });
const thing = (kind: string, state: string | null = null, present = true) => ({ kind, state, present }) as never;

describe('nextSet', () => {
  it('starts the first set from the game\'s own and changes only the sound tapped', () => {
    const baked: Tweaks = { fountain: { loud: 0.5 } };
    const next = nextSet(baked, 'squeak', 'quieter');
    expect(next).toEqual({ fountain: { loud: 0.5 }, squeak: { loud: 0.7 } });
    expect(baked).toEqual({ fountain: { loud: 0.5 } });
  });

  it('steps quieter and less often, and stops at the end', () => {
    let t: Tweaks = {};
    for (let i = 0; i < 6; i++) t = nextSet(t, 'squeak', 'quieter');
    expect(t.squeak).toEqual({ loud: 0.25 });
    t = nextSet(t, 'squeak', 'lessOften');
    t = nextSet(t, 'squeak', 'lessOften');
    expect(t.squeak).toEqual({ loud: 0.25, gap: 10 });
  });

  it('toggles off, keeping how quiet, and drops a sound that comes back as made', () => {
    let t = nextSet({ squeak: { loud: 0.7 } }, 'squeak', 'off');
    expect(t.squeak).toEqual({ loud: 0.7, off: true });
    t = nextSet(t, 'squeak', 'off');
    expect(t.squeak).toEqual({ loud: 0.7 });
    const back = nextSet(nextSet({}, 'drink', 'off'), 'drink', 'off');
    expect(back).toEqual({});
  });

  it('as made takes the sound out of the set, even over a tweak of the game\'s own', () => {
    expect(nextSet({ fountain: { loud: 0.5 }, squeak: { off: true } }, 'fountain', 'asMade')).toEqual({ squeak: { off: true } });
  });

  it('gives a loop no "less often"', () => {
    expect(nextSet({}, 'fountain', 'lessOften')).toEqual({});
  });

  it('works from how the sound plays now when given it', () => {
    expect(nextSet({}, 'squeak', 'quieter', { loud: 0.5 })).toEqual({ squeak: { loud: 0.35 } });
  });
});

describe('soundRows', () => {
  const room = [thing('doll'), thing('jack', 'shut'), thing('fountain'), thing('urn', 'full'), thing('ball'), thing('platform')];

  it('lists the sounds heard, newest first, then the tweaked ones not heard, in the board\'s order', () => {
    const rows = soundRows([heard('squeak', 3, 100), heard('fountain', 1, 300, true, true), heard('jack-pop', 12, 200)], { 'drop-wood': { gap: 3 }, 'lamp-switch': { off: true }, squeak: { loud: 0.7 } }, ALL_ON, room);
    expect(rows.map((r) => r.id)).toEqual(['fountain', 'jack-pop', 'squeak', 'lamp-switch', 'drop-wood']);
    expect(rows[0]).toMatchObject({ loop: true, playing: true, count: 1, tweak: {} });
    expect(rows[1]).toMatchObject({ count: 12, tweak: {}, pic: { kind: 'jack', look: 'open' } });
    expect(rows[2]).toMatchObject({ count: 3, tweak: { loud: 0.7 }, label: 'Doll squeak' });
    expect(rows[3]).toMatchObject({ count: 0, tweak: { off: true }, pic: null });
    expect(rows[4]).toMatchObject({ count: 0, tweak: { gap: 3 } });
  });

  it('skips a sound whose switch is off, and the voices and the alert while objects only', () => {
    const rows = soundRows([heard('fountain', 1, 3, true, true), heard('say', 2, 2), heard('alert-worst', 1, 1), heard('squeak', 1, 0)], { 'cry-hurt': { off: true } }, { ...ALL_ON, room: false }, room);
    expect(rows.map((r) => r.id)).toEqual(['squeak']);
  });

  it('keeps the rows in their places while the fold is open: new sounds join at the bottom, gone ones stay', () => {
    const kept = ['squeak', 'jack-pop', 'fountain'];
    const rows = soundRows([heard('drink', 1, 900), heard('fountain', 2, 800, true, true), heard('squeak', 5, 700), heard('lamp-switch', 1, 950)], { 'drop-wood': { gap: 3 } }, ALL_ON, room, kept);
    expect(rows.map((r) => r.id)).toEqual(['squeak', 'jack-pop', 'fountain', 'lamp-switch', 'drink', 'drop-wood']);
    // (Jack pops has dropped out of the window: it stays, heard 0 times.)
    expect(rows[0]).toMatchObject({ count: 5 });
    expect(rows[1]).toMatchObject({ id: 'jack-pop', count: 0, playing: false, tweak: {} });
    expect(rows[2]).toMatchObject({ count: 2, playing: true });
  });

  it('still leaves out a kept row whose switch is now off', () => {
    const rows = soundRows([heard('squeak', 1, 1)], {}, { ...ALL_ON, room: false }, room, ['fountain', 'squeak']);
    expect(rows.map((r) => r.id)).toEqual(['squeak']);
  });

  it('lists nothing that is not on the board', () => {
    expect(soundRows([heard('nope', 4, 1)], { nope: { off: true } } as Tweaks, ALL_ON, room)).toEqual([]);
  });
});

describe('soundPic', () => {
  it('draws the thing a sound is of, in its look, if the room has one', () => {
    expect(soundPic('tune', [thing('jambox', 'off')])).toEqual({ kind: 'jambox', look: 'playing' });
    expect(soundPic('tune', [thing('doll')])).toBeNull();
    expect(soundPic('fire', [thing('cauldron', 'out')])).toEqual({ kind: 'cauldron', look: 'lit' });
    expect(soundPic('slide', [thing('doll')])).toBeNull();
  });

  it('draws a landing as a thing of that material in the room, one that is out first', () => {
    expect(soundPic('drop-rubber', [thing('trampoline'), thing('ball')])).toEqual({ kind: 'trampoline', look: '' });
    expect(soundPic('drop-leaf', [thing('leaf', null, false), thing('flower')])).toEqual({ kind: 'flower', look: '' });
    expect(soundPic('drop-food', [thing('bread', 'whole', false)])).toEqual({ kind: 'bread', look: 'whole' });
    expect(soundPic('drop-wood', [thing('critter'), thing('hand'), thing('platform')])).toEqual({ kind: 'platform', look: '' });
    expect(soundPic('drop-metal', [thing('doll')])).toBeNull();
  });
});
