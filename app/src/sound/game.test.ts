// Sounds (SN, part 2): which sounds the game asks for, for what just happened. No browser needed.

import { describe, expect, it } from 'vitest';
import saved from '../../sounds.json';
import { createSim } from '../core/sim.ts';
import { DRIVES, TICK_HZ } from '../core/types.ts';
import type { SimEvent, SimState } from '../core/types.ts';
import { CATALOG } from './catalog.ts';
import { DUCK, GROUPS, MADE_OF, OBJECTS_ONLY, SHOWN_GROUPS, createGameSound, cuesFor, dropOf, heardCues, loopsFor, pickOf } from './game.ts';
import { HOT, traitOf } from '../core/heat.ts';
import { DEFAULT_KNOBS, VERSIONS } from './types.ts';
import type { Sound } from './types.ts';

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
    expect(cuesFor([at(s, { type: 'moved', kind: 'bread', x: 3, on: false })], s)[0].id).toBe('drop-food');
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

describe('what things do (SN part 3)', () => {
  const full = (): SimState => {
    const s = createSim(1, undefined, 'full');
    s.tick = 100;
    return s;
  };
  const xOf = (s: SimState, kind: string): number => s.objects.find((o) => o.kind === kind)!.x;
  const one = (s: SimState, e: Record<string, unknown>) => cuesFor([at(s, e)], s);
  it('the jack pops when it pushes, hits or picks it up, not when it bites it; shut, its lid', () => {
    const s = full();
    for (const verb of ['push', 'hit', 'grab', 'carry', 'throw']) expect(one(s, { type: 'effect', verb, target: 'jack', note: 'the jack-in-the-box popped out (eek!)' })[0]).toMatchObject({ id: 'jack-pop', group: 'things', x: xOf(s, 'jack') });
    // The open jack, boinged on its spring: a bounce, not a pop. Anything else done to it: nothing.
    expect(one(s, { type: 'effect', verb: 'push', target: 'jack', note: 'boinged the open jack-in-the-box' })[0]).toMatchObject({ id: 'bounce', group: 'things' });
    expect(one(s, { type: 'effect', verb: 'look', target: 'jack', note: 'watched the jack-in-the-box' })).toEqual([]);
    expect(one(s, { type: 'effect', verb: 'eat', target: 'jack', note: '' })).toEqual([]);
    expect(one(s, { type: 'toggled', kind: 'jack', state: 'shut' })[0]).toMatchObject({ id: 'jack-shut', x: xOf(s, 'jack') });
  });
  it('the lamp and the ice box click either way; the torch only when lit, and a flame catching from it', () => {
    const s = full();
    for (const state of ['on', 'off']) {
      expect(one(s, { type: 'toggled', kind: 'lamp', state, by: 'it' })[0].id).toBe('lamp-switch');
      expect(one(s, { type: 'toggled', kind: 'icebox', state })[0].id).toBe('icebox-switch');
    }
    expect(one(s, { type: 'toggled', kind: 'torch', state: 'lit' })[0]).toMatchObject({ id: 'torch-light', x: xOf(s, 'torch') });
    expect(one(s, { type: 'toggled', kind: 'torch', state: 'out' })).toEqual([]);
    expect(one(s, { type: 'fire', kind: 'cauldron', lit: true })[0]).toMatchObject({ id: 'torch-light', x: xOf(s, 'cauldron') });
    expect(one(s, { type: 'fire', kind: 'cauldron', lit: false })).toEqual([]);
  });
  it('the bread box gives a loaf, or clunks as wood; a bounce on the trampoline; a drink of water or tea', () => {
    const s = full();
    expect(one(s, { type: 'pressed', by: 'you', gave: true })[0]).toMatchObject({ id: 'bread-give', x: xOf(s, 'breadbox') });
    expect(one(s, { type: 'pressed', by: 'it', gave: false })[0]).toMatchObject({ id: 'drop-wood', extras: { force: 0.7 } });
    expect(one(s, { type: 'effect', verb: 'jump', target: 'trampoline', note: '' })[0]).toMatchObject({ id: 'bounce', x: xOf(s, 'trampoline') });
    expect(one(s, { type: 'effect', verb: 'push', target: 'trampoline', note: '' })).toEqual([]);
    for (const target of ['water', 'tea']) expect(one(s, { type: 'effect', verb: 'eat', target, note: '' })[0]).toMatchObject({ id: 'drink', x: xOf(s, 'urn') });
  });
  it('metal, food and leaf land as themselves', () => {
    expect(['cauldron', 'fan', 'icebox'].map(dropOf)).toEqual(['drop-metal', 'drop-metal', 'drop-metal']);
    expect(['food', 'bread', 'fruit'].map(dropOf)).toEqual(['drop-food', 'drop-food', 'drop-food']);
    expect(['leaf', 'flower'].map(dropOf)).toEqual(['drop-leaf', 'drop-leaf']);
    const ids = new Set(CATALOG.map((d) => d.id));
    for (const kind of [...Object.keys(MADE_OF), 'jack', 'torch']) expect(ids.has(dropOf(kind)), kind).toBe(true);
  });
  it('every sound it asks for is on the board', () => {
    const s = full();
    const events = [
      { type: 'effect', verb: 'push', target: 'jack', note: '' }, { type: 'effect', verb: 'jump', target: 'trampoline', note: '' }, { type: 'effect', verb: 'eat', target: 'water', note: '' },
      { type: 'toggled', kind: 'jack', state: 'shut' }, { type: 'toggled', kind: 'lamp', state: 'on' }, { type: 'toggled', kind: 'icebox', state: 'on' }, { type: 'toggled', kind: 'torch', state: 'lit' },
      { type: 'pressed', by: 'you', gave: true }, { type: 'fire', kind: 'candle', lit: true },
    ];
    const ids = new Set(CATALOG.map((d) => d.id));
    for (const e of events) for (const cue of one(s, e)) expect(ids.has(cue.id), cue.id).toBe(true);
  });
});

describe("the room's own sounds", () => {
  it('fire at each lit torch and lit cauldron, the cauldron bubbling while hot, the fan bot and ice box humming while on', () => {
    const s = createSim(1, undefined, 'full');
    const kinds = (id: string): number => loopsFor(s).filter((l) => l.id === id).length;
    const torch = s.objects.find((o) => o.kind === 'torch')!;
    const pot = s.objects.find((o) => o.kind === 'cauldron')!;
    const fan = s.objects.find((o) => o.kind === 'fan')!;
    const box = s.objects.find((o) => o.kind === 'icebox')!;
    torch.state = 'out';
    pot.state = 'out';
    pot.warmth = 0.5;
    fan.state = 'off';
    box.state = 'off';
    expect(['fire', 'cauldron', 'fan-hum', 'icebox-hum'].map(kinds)).toEqual([0, 0, 0, 0]);
    torch.state = 'lit';
    pot.state = 'lit';
    expect(kinds('fire')).toBe(2);
    expect(new Set(loopsFor(s).filter((l) => l.id === 'fire').map((l) => l.key)).size).toBe(2);
    // (Lit is not yet hot: it bubbles by the rules' own steam.)
    pot.warmth = 1;
    expect(traitOf(s, pot)).toBe(HOT);
    expect(kinds('cauldron')).toBe(1);
    pot.state = 'out';
    expect(kinds('cauldron')).toBe(1);
    expect(kinds('fire')).toBe(1);
    fan.state = 'flying';
    box.state = 'on';
    expect(loopsFor(s)).toContainEqual({ id: 'fan-hum', x: fan.x, key: `fan-hum:${fan.id}` });
    expect(loopsFor(s)).toContainEqual({ id: 'icebox-hum', x: box.x, key: `icebox-hum:${box.id}` });
    const ids = new Set(CATALOG.map((d) => d.id));
    for (const l of loopsFor(s)) expect(ids.has(l.id), l.id).toBe(true);
  });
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

/** An engine that records what it is asked, for the parts of createGameSound that need no browser. */
function fakeEngine(): Sound & { played: string[]; ducks: number[] } {
  const played: string[] = [];
  const ducks: number[] = [];
  return {
    played,
    ducks,
    unlock: () => {},
    ready: () => true,
    play: (id) => {
      played.push(id);
      return 0.2;
    },
    start: () => null,
    stopAll: () => {},
    duck: (to) => void ducks.push(to),
    level: () => 0,
  };
}

describe('objects only (Rob, 11/28: "we are not doing critter sounds right now. just objects")', () => {
  const voicesAndAlert = (s: SimState): SimEvent[] => [
    at(s, { type: 'said', text: 'babu' }),
    at(s, { type: 'tilt', word: 'eat', shown: 'Eat' }),
    at(s, { type: 'yelped', kind: 'hurt', word: null }),
    at(s, { type: 'sob' }),
    at(s, { type: 'dying', drive: 'hunger' }),
  ];
  it('is on, and the critter-voices switch is not shown', () => {
    expect(OBJECTS_ONLY).toBe(true);
    expect(SHOWN_GROUPS).toEqual(GROUPS.filter((g) => g !== 'voices'));
  });
  it('a critter speaking, crying or sobbing, and a feeling at its worst, are never played, even with every switch on', () => {
    const s = room();
    expect(cuesFor(voicesAndAlert(s), s).length).toBeGreaterThan(0);
    expect(heardCues(voicesAndAlert(s), s, { voices: true, things: true, room: true })).toEqual([]);
  });
  it('a "voices on" saved in a browser does not bring them back, and the switch cannot be turned on', () => {
    const s = room();
    const engine = fakeEngine();
    const sound = createGameSound(saved, { voices: true, things: true, room: true }, () => engine);
    expect(sound.switches().voices).toBe(false);
    sound.set('voices', true);
    expect(sound.switches().voices).toBe(false);
    sound.hear(voicesAndAlert(s), s, () => ({ pan: 0, dist: 0 }), false);
    expect(engine.played).toEqual([]);
  });
  it('things still play: the squeak, and a fall thuds as a landing', () => {
    const s = room();
    const engine = fakeEngine();
    const sound = createGameSound(saved, { voices: true }, () => engine);
    sound.hear([...voicesAndAlert(s), at(s, { type: 'squeak' }), at(s, { type: 'fell', onBed: false })], s, () => ({ pan: 0, dist: 0 }), false);
    expect(engine.played).toEqual(['squeak', dropOf('bed')]);
  });
});

describe('the microphone does not hear the game', () => {
  it('while it listens everything is turned down to a fifth, and back up when it stops', () => {
    const engine = fakeEngine();
    const sound = createGameSound(saved, {}, () => engine);
    sound.listening(true);
    sound.listening(false);
    expect(DUCK).toBeCloseTo(0.2);
    expect(engine.ducks).toEqual([DUCK, 1]);
  });
});

describe("Rob's picks (11/29, after he finished picking)", () => {
  it('the game plays his object picks from sounds.json', () => {
    expect(pickOf(saved, 'jack-pop')).toEqual({ version: 'A', knobs: { pitch: 0.68, length: 0.91, bright: 0.88, loud: 0.62 } });
    expect(pickOf(saved, 'drink')).toEqual({ version: 'B', knobs: { pitch: 0.79, length: 0.08, bright: 0, loud: 0.5 } });
    expect(pickOf(saved, 'fan-hum')).toMatchObject({ version: 'B', knobs: { pitch: 0.1 } });
    expect(pickOf(saved, 'bounce').version).toBe('C');
    expect(pickOf(saved, 'fire').version).toBe('C');
    expect(pickOf(saved, 'squeak')).toEqual({ version: 'B', knobs: { pitch: 0.45, length: 0.82, bright: 0.75, loud: 0.5 } });
    expect(pickOf(saved, 'tune').version).toBe('C');
    expect(pickOf(saved, 'fountain').version).toBe('B');
    expect(saved.updated).toBe('2026-11-29T01:24:21.009Z');
  });
  it('the critter sounds are left as they were', () => {
    for (const id of ['say', 'ask', 'cry-delighted', 'cry-hurt', 'whimper']) expect(pickOf(saved, id), id).toEqual({ version: 'A', knobs: { ...DEFAULT_KNOBS } });
  });
});
