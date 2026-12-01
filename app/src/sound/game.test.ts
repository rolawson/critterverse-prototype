// Sounds (SN, part 2): which sounds the game asks for, for what just happened. No browser needed.

import { describe, expect, it } from 'vitest';
import saved from '../../sounds.json';
import { createSim } from '../core/sim.ts';
import { DRIVES, TICK_HZ } from '../core/types.ts';
import type { SimEvent, SimState } from '../core/types.ts';
import { CATALOG } from './catalog.ts';
import { DUCK, FLOOR_SEC, GROUPS, MADE_OF, OBJECTS_ONLY, SHOWN_GROUPS, VARY_LOUD, VARY_PITCH, createGameSound, cuesFor, dropOf, heardCues, livingCues, loopsFor, pickOf } from './game.ts';
import { loudness } from './kit.ts';
import { HOT, traitOf } from '../core/heat.ts';
import { DEFAULT_KNOBS, VERSIONS } from './types.ts';
import type { Knobs, Sound } from './types.ts';

function room(): SimState {
  const s = createSim(1);
  s.tick = 100;
  return s;
}
const at = (s: SimState, e: Record<string, unknown>): SimEvent => ({ tick: s.tick, who: s.critters[0].id, ...e }) as unknown as SimEvent;

describe('what the game plays for what happened', () => {
  it('HT slice 2: a melon cracking open (the Garden log) plays the crack once, where it is, and not when stale', () => {
    const s = createSim(1, undefined, 'hearth');
    s.tick = 500;
    const melon = s.objects.find((o) => o.kind === 'melon')!;
    s.garden!.log.push({ tick: 499, id: melon.id, kind: 'melon', what: 'cracked (dropped)' });
    expect(livingCues(s, () => true)).toEqual([{ id: 'melon-crack', group: 'things', x: melon.x, extras: {}, delay: 0 }]);
    expect(livingCues(s, () => false)).toEqual([]);
    s.tick = 499 + 2 * TICK_HZ;
    expect(livingCues(s, () => true)).toEqual([]);
    expect(dropOf('melon')).toBe('drop-food');
  });

  it('HT slice 4: the warb singing (the Garden log) plays its song where it is; the bees hum at the hive only while one is out', () => {
    const s = createSim(1, undefined, 'hearth');
    s.tick = 500;
    const warb = s.objects.find((o) => o.kind === 'warb' && o.present)!;
    s.garden!.log.push({ tick: 499, id: warb.id, kind: 'warb', what: 'sang' });
    expect(livingCues(s, () => true)).toEqual([{ id: 'warb-song', group: 'things', x: warb.x, extras: {}, delay: 0 }]);
    const hive = s.objects.find((o) => o.kind === 'hive')!;
    const bees = s.objects.filter((o) => o.kind === 'bee');
    for (const b of bees) b.state = 'home';
    expect(loopsFor(s).some((l) => l.id === 'bee-hum')).toBe(false);
    bees[0]!.state = 'flying';
    expect(loopsFor(s)).toContainEqual({ id: 'bee-hum', x: hive.x });
  });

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

/** An engine that records every sound asked for, with its sliders, and every loop with what it was told while playing. */
function tapeEngine() {
  const plays: { id: string; knobs: Knobs }[] = [];
  const loops: { id: string; knobs: Knobs; sets: Knobs[]; stopped: boolean }[] = [];
  const engine: Sound = {
    unlock: () => {},
    ready: () => true,
    play: (id, _v, knobs) => {
      plays.push({ id, knobs: { ...knobs! } });
      return 0.2;
    },
    start: (id, _v, knobs) => {
      const l = { id, knobs: { ...knobs! }, sets: [] as Knobs[], stopped: false };
      loops.push(l);
      return { set: (k) => void l.sets.push({ ...k }), stop: () => void (l.stopped = true) };
    },
    stopAll: () => {},
    duck: () => {},
    level: () => 0,
  };
  return { engine, plays, loops };
}

describe('taming the sounds (SQ; Rob, 11/28: "some of the sounds are annoying already")', () => {
  const here = () => ({ pan: 0, dist: 0 });
  /** A game sound on a clock the test moves, with no variation unless asked. */
  const make = (file: unknown = saved, random: () => number = () => 0.5) => {
    const tape = tapeEngine();
    let t = 1_000_000;
    const sound = createGameSound(file, {}, () => tape.engine, { random, now: () => t });
    return { ...tape, sound, wait: (sec: number) => void (t += sec * 1000), now: () => t };
  };
  const squeak = (s: SimState) => [at(s, { type: 'squeak', by: 'you', fright: 0 })];
  const ids = (plays: { id: string }[]) => plays.map((p) => p.id);

  it('off: a one-shot never starts', () => {
    const s = room();
    const g = make();
    g.sound.setChosen({ squeak: { off: true } });
    g.sound.hear(squeak(s), s, here, false);
    expect(g.plays).toEqual([]);
    g.sound.setChosen(null);
    g.wait(1);
    g.sound.hear(squeak(s), s, here, false);
    expect(ids(g.plays)).toEqual(['squeak']);
  });

  it('quieter multiplies the gain exactly, and the sound is otherwise as picked', () => {
    const s = room();
    const pick = pickOf(saved, 'squeak');
    for (const share of [1, 0.7, 0.5, 0.35, 0.25]) {
      const g = make();
      g.sound.setChosen({ squeak: { loud: share } });
      g.sound.hear(squeak(s), s, here, false);
      const k = g.plays[0].knobs;
      expect(loudness(k) / loudness(pick.knobs)).toBeCloseTo(share, 12);
      expect({ ...k, loud: 0 }).toEqual({ ...pick.knobs, loud: 0 });
    }
  });

  it('less often: the same sound is skipped within its gap, in real time; another sound is not', () => {
    const s = room();
    const g = make();
    g.sound.setChosen({ squeak: { gap: 10 } });
    const both = (): SimEvent[] => [...squeak(s), at(s, { type: 'moved', kind: 'ball', x: 3, on: false })];
    g.sound.hear(both(), s, here, false);
    g.wait(9.9);
    g.sound.hear(both(), s, here, false);
    g.wait(0.2);
    g.sound.hear(both(), s, here, false);
    expect(ids(g.plays)).toEqual(['squeak', 'drop-rubber', 'drop-rubber', 'squeak', 'drop-rubber']);
  });

  it('never the same one-shot twice within 0.15 s, whatever its tweak', () => {
    const s = room();
    const g = make();
    expect(FLOOR_SEC).toBe(0.15);
    g.sound.hear(squeak(s), s, here, false);
    g.wait(0.1);
    g.sound.hear(squeak(s), s, here, false);
    g.wait(0.06);
    g.sound.hear(squeak(s), s, here, false);
    expect(ids(g.plays)).toEqual(['squeak', 'squeak']);
  });

  it('each start is a little different: pitch up to 0.02 either way, loudness up to a tenth either way', () => {
    const s = room();
    const pick = pickOf(saved, 'squeak');
    for (const [r, sign] of [[1, 1], [0, -1]] as const) {
      const g = make(saved, () => r);
      g.sound.setChosen({ squeak: { loud: 0.5 } });
      g.sound.hear(squeak(s), s, here, false);
      const k = g.plays[0].knobs;
      expect(k.pitch).toBeCloseTo(pick.knobs.pitch + sign * VARY_PITCH, 12);
      expect(loudness(k) / loudness(pick.knobs)).toBeCloseTo(0.5 * (1 + sign * VARY_LOUD), 12);
    }
    // A seeded random: the same seed, the same sounds.
    const seeded = () => {
      let x = 7;
      return () => ((x = (x * 16807) % 2147483647) / 2147483647);
    };
    const runs = [0, 1].map(() => {
      const g = make(saved, seeded());
      for (let i = 0; i < 5; i++) {
        g.sound.hear(squeak(s), s, here, false);
        g.wait(1);
      }
      return g.plays.map((p) => p.knobs);
    });
    expect(runs[0]).toEqual(runs[1]);
    expect(new Set(runs[0].map((k) => k.pitch)).size).toBe(5);
  });

  it('a loop: off stops it at once and starts it again when back on; quieter turns it down as it plays; gap is ignored', () => {
    const s = createSim(1, undefined, 'full');
    // (As made: without the game's own tweaks, which since 11/29 turn the fountain down.)
    const g = make({ ...saved, tweaks: {} });
    g.sound.room(s, here, false);
    const fountain = () => g.loops.filter((l) => l.id === 'fountain');
    expect(fountain()).toHaveLength(1);
    const pick = pickOf(saved, 'fountain');
    expect(fountain()[0].knobs).toEqual(pick.knobs);

    g.sound.setChosen({ fountain: { loud: 0.35 } });
    expect(fountain()).toHaveLength(1);
    expect(loudness(fountain()[0].sets.at(-1)!) / loudness(pick.knobs)).toBeCloseTo(0.35, 12);
    // (Only once: the next frames leave it be.)
    g.sound.room(s, here, false);
    expect(fountain()[0].sets).toHaveLength(1);

    g.sound.setChosen({ fountain: { off: true } });
    expect(fountain()[0].stopped).toBe(true);
    g.sound.room(s, here, false);
    expect(fountain()).toHaveLength(1);
    g.sound.setChosen({ fountain: { gap: 90 } });
    expect(fountain()).toHaveLength(2);
    expect(fountain()[1].knobs).toEqual(pick.knobs);
  });

  it('the game\'s own (sounds.json) plays until the player chooses; then the player\'s set is the whole of it', () => {
    const s = room();
    const file = { ...saved, tweaks: { squeak: { off: true }, bounce: { loud: 0.5 }, 'not-a-sound': { off: true } } };
    const g = make(file);
    expect(g.sound.baked()).toEqual({ squeak: { off: true }, bounce: { loud: 0.5 } });
    expect(g.sound.chosen()).toBeNull();
    expect(g.sound.effective('squeak')).toEqual({ off: true });
    g.sound.hear(squeak(s), s, here, false);
    expect(g.plays).toEqual([]);
    g.sound.setChosen({ squeak: { loud: 0.7 } });
    expect(g.sound.chosen()).toEqual({ squeak: { loud: 0.7 } });
    expect(g.sound.effective('squeak')).toEqual({ loud: 0.7 });
    // (Not in the player's set: as made, the game's own tweak too. The fold starts a first set from the game's own.)
    expect(g.sound.effective('bounce')).toEqual({});
    expect(g.sound.effective('drink')).toEqual({});
    g.sound.hear(squeak(s), s, here, false);
    expect(ids(g.plays)).toEqual(['squeak']);
    // What is handed back is a copy.
    g.sound.chosen()!.squeak!.loud = 0.25;
    expect(g.sound.effective('squeak')).toEqual({ loud: 0.7 });
    // Back to never having chosen: the game's own again.
    g.sound.setChosen(null);
    expect(g.sound.chosen()).toBeNull();
    expect(g.sound.effective('bounce')).toEqual({ loud: 0.5 });
  });

  it("sounds.json's tweaks (Rob's choices, copied in by HQ) are all good ones, with when they were set", () => {
    // (Anything the rules wouldn't keep would be dropped silently: so the file must hold only what sanitizeTweaks keeps.)
    expect(make().sound.baked()).toEqual(saved.tweaks);
    expect(Object.keys(saved.tweaks).length === 0 || typeof saved.tweaksUpdated === 'string').toBe(true);
  });

  it('heard: one-shots started in the window, with how many and when, and the loops playing, newest first', () => {
    const s = createSim(1, undefined, 'full');
    const g = make();
    g.sound.room(s, here, false);
    const fountainAt = g.now();
    g.wait(1);
    for (let i = 0; i < 3; i++) {
      g.sound.hear(squeak(s), s, here, false);
      g.wait(1);
    }
    const lastSqueak = g.now() - 1000;
    // (Skipped by the floor: not heard.)
    g.sound.hear([at(s, { type: 'moved', kind: 'ball', x: 3, on: false })], s, here, false);
    g.sound.hear([at(s, { type: 'moved', kind: 'ball', x: 3, on: false })], s, here, false);
    const heard = g.sound.heard();
    expect(heard[0]).toEqual({ id: 'drop-rubber', count: 1, last: g.now(), loop: false, playing: false });
    expect(heard.find((h) => h.id === 'squeak')).toEqual({ id: 'squeak', count: 3, last: lastSqueak, loop: false, playing: false });
    expect(heard.find((h) => h.id === 'fountain')).toEqual({ id: 'fountain', count: 1, last: fountainAt, loop: true, playing: true });
    expect(heard.map((h) => h.last)).toEqual([...heard.map((h) => h.last)].sort((a, b) => b - a));

    // Ten minutes on: the one-shots are gone from the default five minutes, the loop still playing is listed.
    g.wait(600);
    expect(g.sound.heard().map((h) => h.id).sort()).toEqual(g.loops.filter((l) => !l.stopped).map((l) => l.id).sort());
    expect(g.sound.heard(3600).find((h) => h.id === 'squeak')?.count).toBe(3);
    // A loop stopped and out of the window is not.
    g.sound.room(null, here, false);
    expect(g.sound.heard()).toEqual([]);
  });
});
