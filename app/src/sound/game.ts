// Sounds (SN, part 2): the game's ears. It turns what just happened in the game (its events and its state) into sounds,
// each at its place in the room, played in the version and with the sliders Rob kept on the sound board (sounds.json).
// One file for every page that shows the game: the page only says where in its window a place in the room is (`Ear`).
// Rob, 11/27: "id liek to test in game. if its still not good, we can do them last": so the critters' voices, the
// things and the room's own sounds each have a switch.

import type { Critter, DriveName, SimEvent, SimState } from '../core/types.ts';
import { DRIVES, TICK_HZ } from '../core/types.ts';
import { soundDef } from './catalog.ts';
import { createSound } from './engine.ts';
import type { Material } from './things.ts';
import type { Extras, Knobs, LoopHandle, Mood, Version, VoiceName, Where } from './types.ts';
import { DEFAULT_KNOBS, HERE, VERSIONS, knob } from './types.ts';

/** The three switches: the critters' voices; what things do and how they land (and the alert); the fountain and the music. */
export const GROUPS = ['voices', 'things', 'room'] as const;
export type Group = (typeof GROUPS)[number];
export type Switches = Record<Group, boolean>;

/** Where a place in the room (its steps along the floor) is for the player: the page knows its own window. */
export type Ear = (x: number) => Where;

/** A sound to play for something that just happened. */
export interface Cue {
  id: string;
  group: Group;
  /** Where in the room, or null for a sound that is nowhere (an alert). */
  x: number | null;
  extras: Extras;
  /** Seconds to wait first (a thrown thing lands a moment later). */
  delay: number;
}

/** What each thing is made of. A thing not here is wood. */
const MADE_OF: Record<string, Material> = {
  ball: 'rubber', trampoline: 'rubber',
  doll: 'cloth', bed: 'cloth', food: 'cloth', bread: 'cloth', fruit: 'cloth', leaf: 'cloth', flower: 'cloth',
  soup: 'ceramic', urn: 'ceramic', cauldron: 'ceramic', plant: 'ceramic', lamp: 'ceramic',
};
function dropOf(kind: string): string {
  return `drop-${MADE_OF[kind] ?? 'wood'}`;
}

/** Whose voice: by which critter it is, until the genome says. */
const VOICE_BY_ID: VoiceName[] = ['mid', 'small', 'big'];
/** A feeling this high colours its voice. */
const FELT = 0.6;
function moodOf(me: Critter): Mood {
  const feel = (name: DriveName): number => me.chem.drives[DRIVES.indexOf(name)] ?? 0;
  if (feel('fear') >= FELT) return 'scared';
  if (feel('pain') >= FELT) return 'sore';
  return 'content';
}

/** Events older than this (game seconds) are not played: a game catching up after a pause says nothing about the past. */
const STALE_SEC = 1.5;
/** How long a thrown thing is in the air before it lands (seconds): the arc the page draws. */
const THROW_SEC = 0.45;

/**
 * The sounds for what just happened. Nothing here needs a browser.
 * - A critter that says a word says it in its voice; told a word it is torn about, it asks; its cries; a sob.
 * - The doll's squeak, once however many heard it.
 * - A thing put down, let go of or thrown lands, by what it is made of and how hard; a critter that falls thuds.
 * - A feeling at its worst: the alert.
 */
export function cuesFor(events: SimEvent[], s: SimState): Cue[] {
  const out: Cue[] = [];
  const spoke = new Set<number>();
  const thrown = new Set(events.filter((e) => e.type === 'thrown').map((e) => (e as { kind: string }).kind));
  let squeaked = false;
  const thingX = (kind: string): number | null => s.objects.find((o) => o.kind === kind)?.x ?? null;
  for (const e of events) {
    if (s.tick - e.tick > STALE_SEC * TICK_HZ) continue;
    const me = s.critters.find((c) => c.id === e.who) ?? s.critters.find((c) => c.id === s.selected) ?? s.critters[0];
    if (!me) continue;
    const voice = (id: string, word?: string): void => {
      // (One thing at a time from one mouth.)
      if (spoke.has(me.id)) return;
      spoke.add(me.id);
      out.push({ id, group: 'voices', x: me.pet.x, extras: { voice: VOICE_BY_ID[me.id % VOICE_BY_ID.length], mood: moodOf(me), word }, delay: 0 });
    };
    const land = (kind: string, x: number | null, force: number, delay = 0): void => {
      out.push({ id: dropOf(kind), group: 'things', x, extras: { force }, delay });
    };
    switch (e.type) {
      case 'said':
        voice('say', e.text);
        break;
      case 'tilt':
        voice('ask', e.shown || e.word);
        break;
      case 'yelped':
        if (e.word) voice('say', e.word);
        else voice(e.kind === 'hurt' ? 'cry-hurt' : 'cry-delighted');
        break;
      case 'sob':
        voice('whimper');
        break;
      case 'dying':
        out.push({ id: 'alert-worst', group: 'things', x: null, extras: {}, delay: 0 });
        break;
      case 'squeak':
        if (!squeaked) out.push({ id: 'squeak', group: 'things', x: thingX('doll'), extras: {}, delay: 0 });
        squeaked = true;
        break;
      case 'moved':
        land(e.kind, e.x, 0.35);
        break;
      case 'holding':
        if (!e.held && !thrown.has(e.kind)) land(e.kind, thingX(e.kind) ?? me.pet.x, 0.3);
        break;
      case 'thrown':
        land(e.kind, thingX(e.kind) ?? me.pet.x, 0.85, THROW_SEC);
        break;
      case 'pressed':
        // The bread box: a loaf comes out, or it clunks.
        land('breadbox', thingX('breadbox'), e.gave ? 0.4 : 0.7);
        break;
      case 'fell':
        land('bed', me.pet.x, e.onBed ? 0.35 : 0.75);
        break;
    }
  }
  return out;
}

/** The loops the room should be playing now: the jambox's tune while it plays, the fountain while there is one. */
export function loopsFor(s: SimState): { id: string; x: number }[] {
  const out: { id: string; x: number }[] = [];
  if (!s.critters.some((c) => !c.pet.dead)) return out;
  const jam = s.objects.find((o) => o.kind === 'jambox');
  if (jam && jam.state === 'playing') out.push({ id: 'tune', x: jam.x });
  const fountain = s.objects.find((o) => o.kind === 'fountain');
  if (fountain) out.push({ id: 'fountain', x: fountain.x });
  return out;
}

/** Rob's pick for a sound, from the saved file, made safe; a sound he hasn't picked plays version A as designed. */
export function pickOf(saved: unknown, id: string): { version: Version; knobs: Knobs } {
  const all = saved && typeof saved === 'object' ? (saved as { picks?: unknown }).picks : null;
  const p = all && typeof all === 'object' ? (all as Record<string, unknown>)[id] : null;
  if (!p || typeof p !== 'object') return { version: 'A', knobs: { ...DEFAULT_KNOBS } };
  const { version, knobs } = p as { version?: unknown; knobs?: Record<string, unknown> };
  const k = knobs && typeof knobs === 'object' ? knobs : {};
  return {
    version: VERSIONS.includes(version as Version) ? (version as Version) : 'A',
    knobs: { pitch: knob(k.pitch), length: knob(k.length), bright: knob(k.bright), loud: knob(k.loud) },
  };
}

export interface GameSound {
  /** Call from inside a press: browsers allow sound only after a touch. */
  unlock(): void;
  /** Play what just happened. `quiet` (paused, or the page not showing) plays nothing. */
  hear(events: SimEvent[], s: SimState, ear: Ear, quiet: boolean): void;
  /** Keep the room's loops in step with the game. Call often: it only acts on a change. */
  room(s: SimState | null, ear: Ear, quiet: boolean): void;
  switches(): Switches;
  set(group: Group, on: boolean): void;
}

/** No one mouth speaks more often than this (milliseconds), however much it has to say. */
const VOICE_GAP_MS = 700;
/** A loop is moved only when its place has changed by this much, not on every frame. */
const MOVED = 0.02;

export function createGameSound(saved: unknown, start?: Partial<Switches>): GameSound {
  const sound = createSound();
  const on: Switches = { voices: start?.voices !== false, things: start?.things !== false, room: start?.room !== false };
  const lastSpoke = new Map<string, number>();
  const loops = new Map<string, { handle: LoopHandle; where: Where }>();
  const stopLoop = (id: string): void => {
    loops.get(id)?.handle.stop();
    loops.delete(id);
  };
  return {
    unlock: () => sound.unlock(),
    hear(events, s, ear, quiet) {
      if (quiet || !sound.ready()) return;
      const now = performance.now();
      for (const cue of cuesFor(events, s)) {
        if (!on[cue.group] || !soundDef(cue.id)) continue;
        if (cue.group === 'voices') {
          const mouth = cue.extras.voice ?? 'mid';
          if (now - (lastSpoke.get(mouth) ?? -Infinity) < VOICE_GAP_MS) continue;
          lastSpoke.set(mouth, now);
        }
        const pick = pickOf(saved, cue.id);
        const where = cue.x === null ? HERE : ear(cue.x);
        const go = (): number => sound.play(cue.id, pick.version, pick.knobs, cue.extras, where);
        if (cue.delay > 0) window.setTimeout(go, cue.delay * 1000);
        else go();
      }
    },
    room(s, ear, quiet) {
      const want = s && !quiet && on.room && sound.ready() ? loopsFor(s) : [];
      for (const id of [...loops.keys()]) if (!want.some((w) => w.id === id)) stopLoop(id);
      for (const w of want) {
        const where = ear(w.x);
        const pick = pickOf(saved, w.id);
        const playing = loops.get(w.id);
        if (!playing) {
          const handle = sound.start(w.id, pick.version, pick.knobs, {}, where);
          if (handle) loops.set(w.id, { handle, where });
        } else if (Math.abs(playing.where.pan - where.pan) > MOVED || Math.abs(playing.where.dist - where.dist) > MOVED) {
          playing.handle.set(pick.knobs, where);
          playing.where = where;
        }
      }
    },
    switches: () => ({ ...on }),
    set(group, value) {
      on[group] = value;
      if (group === 'room' && !value) for (const id of [...loops.keys()]) stopLoop(id);
    },
  };
}
