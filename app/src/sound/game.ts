// Sounds (SN, part 2): the game's ears. It turns what just happened in the game (its events and its state) into sounds,
// each at its place in the room, played in the version and with the sliders Rob kept on the sound board (sounds.json).
// One file for every page that shows the game: the page only says where in its window a place in the room is (`Ear`).
// Rob, 11/27: "id liek to test in game. if its still not good, we can do them last": so the critters' voices, the
// things and the room's own sounds each have a switch.

import type { Critter, DriveName, LivingHappening, SimEvent, SimState } from '../core/types.ts';
import { HOT, traitOf } from '../core/heat.ts';
import { fanTurning } from '../core/things/fan.ts';
import { DRIVES, TICK_HZ } from '../core/types.ts';
import { soundDef } from './catalog.ts';
import { createSound } from './engine.ts';
import type { Tweak, Tweaks } from './tweaks.ts';
import { layer, sanitizeTweaks } from './tweaks.ts';
import type { Material } from './things.ts';
import type { Extras, Knobs, LoopHandle, Mood, Sound, Version, VoiceName, Where } from './types.ts';
import { DEFAULT_KNOBS, HERE, VERSIONS, knob } from './types.ts';

/** The three switches: the critters' voices; what things do and how they land (and the alert); the fountain and the music. */
export const GROUPS = ['voices', 'things', 'room'] as const;
export type Group = (typeof GROUPS)[number];
export type Switches = Record<Group, boolean>;

/**
 * Objects only (Rob, 11/28: "we are not doing critter sounds right now. just objects."). While this is true the critters'
 * voices (say, ask, the two cries, the sob) and the alert (a feeling at its worst) never play on any page, whatever a
 * switch saved in a browser says, and the critter-voices switch is not shown. Their code is all still here: **the pass
 * that brings them back sets this to false**, and nothing else has to change (the switch shows again, and a saved "off"
 * is still kept, since a page saves only the switches it shows).
 */
export const OBJECTS_ONLY: boolean = true;
/** Held off while objects only: the alert, though it is in the things group. */
const HELD_OFF = new Set(['alert-worst']);
/** The switches a page shows. */
export const SHOWN_GROUPS: readonly Group[] = OBJECTS_ONLY ? GROUPS.filter((g) => g !== 'voices') : GROUPS;
/** While the microphone listens, everything the game plays is turned down to this share, so it isn't heard as words. */
export const DUCK = 0.2;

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

/**
 * What each thing is made of. A thing not here is wood (the jack-in-the-box, the bread box, the torch's handle, the jambox,
 * the platform). SN part 3: metal is what the game draws as metal through and through: the iron cauldron, the fan bot's
 * orb and the ice box's chest (the lamp is mostly glass, so it stays with pottery). The loaf, the apple and the fruit are
 * food, a soft squash; the leaf and the picked flower rustle.
 */
export const MADE_OF: Record<string, Material> = {
  ball: 'rubber', trampoline: 'rubber',
  doll: 'cloth', bed: 'cloth',
  food: 'food', bread: 'food', fruit: 'food',
  // (HT slice 2: the Garden's apples and the sweet melon are fruit; the picked rose rustles as the flower.)
  apple: 'food', melon: 'food',
  leaf: 'leaf', flower: 'leaf', rose: 'leaf',
  soup: 'ceramic', urn: 'ceramic', plant: 'ceramic', lamp: 'ceramic',
  cauldron: 'metal', fan: 'metal', icebox: 'metal',
};
export function dropOf(kind: string): string {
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
 * - SN part 3: the jack pops (it pushed, hit or picked it up) and is shut; the lamp and the ice box switched; the bread box
 *   gives a loaf; the torch lit, or a flame catching from it; a bounce on the trampoline; a drink from the urn.
 * - GF step B: the gong rung.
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
    const does = (id: string, kind: string): void => {
      out.push({ id, group: 'things', x: thingX(kind) ?? me.pet.x, extras: {}, delay: 0 });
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
        if (e.gave) does('bread-give', 'breadbox');
        else land('breadbox', thingX('breadbox'), 0.7);
        break;
      case 'effect':
        // (What it did to what it was looking at: `target` is the thing as it saw it.)
        // (The jack is 'jack' shut or open: only the note tells a pop from a boing on the open jack's spring.)
        if (e.target === 'jack' && e.note.includes('popped out')) does('jack-pop', 'jack');
        else if (e.target === 'jack' && e.note.includes('boinged')) does('bounce', 'jack');
        else if (e.target === 'trampoline' && e.verb === 'jump') does('bounce', 'trampoline');
        else if ((e.target === 'water' || e.target === 'tea') && e.verb === 'eat') does('drink', 'urn');
        break;
      case 'toggled':
        if (e.kind === 'jack' && e.state === 'shut') does('jack-shut', 'jack');
        else if (e.kind === 'lamp') does('lamp-switch', 'lamp');
        else if (e.kind === 'icebox') does('icebox-switch', 'icebox');
        else if (e.kind === 'torch' && e.state === 'lit') does('torch-light', 'torch');
        break;
      case 'fire':
        // The lit torch lit a candle or the cauldron: a flame catching.
        if (e.lit) does('torch-light', e.kind);
        break;
      case 'fell':
        land('bed', me.pet.x, e.onBed ? 0.35 : 0.75);
        break;
      case 'rang':
        // (GF step B: the gong, rung by you or by a critter hitting it, where it stands.)
        out.push({ id: 'gong', group: 'things', x: s.objects.find((o) => o.id === e.id)?.x ?? thingX('gong'), extras: {}, delay: 0 });
        break;
    }
  }
  return out;
}

/**
 * HT slice 2: the sounds for what happened to the Garden's living things (the rules' `garden.log`) that `isNew` says are
 * new: a whole sweet melon cracking open where it landed. (A crack is noted when the rules see the melon let go, so it
 * comes from the log, not the events.) Nothing older than `STALE_SEC`.
 */
export function livingCues(s: SimState, isNew: (e: LivingHappening) => boolean = () => false): Cue[] {
  const out: Cue[] = [];
  for (const e of s.garden?.log ?? []) {
    if (s.tick - e.tick > STALE_SEC * TICK_HZ || !isNew(e)) continue;
    if (e.kind === 'melon' && e.what.startsWith('cracked')) out.push({ id: 'melon-crack', group: 'things', x: s.objects.find((o) => o.id === e.id)?.x ?? null, extras: {}, delay: 0 });
    // (HT slice 4: the warb singing, where it is.)
    if (e.kind === 'warb' && e.what === 'sang') out.push({ id: 'warb-song', group: 'things', x: s.objects.find((o) => o.id === e.id)?.x ?? null, extras: {}, delay: 0 });
  }
  return out;
}
/** A log entry as a key: the same happening on any copy of the state. */
export const happeningKey = (e: LivingHappening): string => `${e.tick}:${e.id}:${e.what}`;

/**
 * The loops the room should be playing now: the jambox's tune while it plays, the fountain while there is one; and (SN part
 * 3) fire at each lit torch and under a lit cauldron (the Hearth's fire ring), the cauldron bubbling while it is hot (by the
 * rules' own steam: `traitOf`), the fan bot humming while its propellers turn, the ice box humming while it is on. A sound
 * that can play in two places at once has a `key` for each.
 */
export interface RoomLoop {
  id: string;
  x: number;
  key?: string;
}
export function loopsFor(s: SimState): RoomLoop[] {
  const out: RoomLoop[] = [];
  if (!s.critters.some((c) => !c.pet.dead)) return out;
  const jam = s.objects.find((o) => o.kind === 'jambox');
  if (jam && jam.state === 'playing') out.push({ id: 'tune', x: jam.x });
  const fountain = s.objects.find((o) => o.kind === 'fountain');
  if (fountain) out.push({ id: 'fountain', x: fountain.x });
  for (const o of s.objects) {
    if (!o.present) continue;
    if ((o.kind === 'torch' || o.kind === 'cauldron') && o.state === 'lit') out.push({ id: 'fire', x: o.x, key: `fire:${o.id}` });
    if (o.kind === 'cauldron' && traitOf(s, o) === HOT) out.push({ id: 'cauldron', x: o.x, key: `cauldron:${o.id}` });
    if (fanTurning(o)) out.push({ id: 'fan-hum', x: o.x, key: `fan-hum:${o.id}` });
    if (o.kind === 'icebox' && o.state === 'on') out.push({ id: 'icebox-hum', x: o.x, key: `icebox-hum:${o.id}` });
  }
  // (HT slice 4: the bees' hum, at the hive, while any bee is out of it and alive.)
  const hive = s.objects.find((o) => o.kind === 'hive' && o.present);
  if (hive && s.objects.some((o) => o.kind === 'bee' && o.present && (o.state === 'flying' || o.state === 'sipping'))) out.push({ id: 'bee-hum', x: hive.x });
  return out;
}

/**
 * What actually plays of `cuesFor`: the cues whose switch is on, and (objects only) never a critter's voice or the alert.
 */
export function heardCues(events: SimEvent[], s: SimState, on: Switches, isNew?: (e: LivingHappening) => boolean): Cue[] {
  return [...cuesFor(events, s), ...livingCues(s, isNew)].filter((c) => on[c.group] && !(OBJECTS_ONLY && (c.group === 'voices' || HELD_OFF.has(c.id))));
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
  /**
   * Play what just happened. `quiet` (paused, or the page not showing) plays nothing. (HT slice 2: also what happened to the
   * Garden's living things since the last call, so a page calls it every frame, with no events too.)
   */
  hear(events: SimEvent[], s: SimState, ear: Ear, quiet: boolean): void;
  /** Keep the room's loops in step with the game. Call often: it only acts on a change. */
  room(s: SimState | null, ear: Ear, quiet: boolean): void;
  switches(): Switches;
  set(group: Group, on: boolean): void;
  /** The microphone is listening (or has stopped): everything is turned down to `DUCK`, then back up. */
  listening(on: boolean): void;
  /** For checking (you can't hear a test): the last sounds started, newest last, and the loops playing now. */
  recent(): { played: string[]; loops: string[]; ducked: boolean; places: Record<string, Where> };
  /** SQ: the player's own set of tweaks (null: they never chose, so the game's own plays). It holds at once, on a loop
   *  playing now too. Once there is one it is the whole of it (tweaks.ts, `layer`). */
  setChosen(t: Tweaks | null): void;
  /** The player's set, or null if they never chose. */
  chosen(): Tweaks | null;
  /** The game's own tweaks, from sounds.json (`tweaks`). */
  baked(): Tweaks;
  /** How a sound plays now: the player's tweak for it, else the game's own, else as made ({}). */
  effective(id: string): Tweak;
  /** The sounds heard lately (the last `windowSec` seconds, 300 if left out), newest first: for the Sound fold. */
  heard(windowSec?: number): HeardSound[];
}

/** A sound heard lately. */
export interface HeardSound {
  id: string;
  /** How many times it started in the window. */
  count: number;
  /** When it last started (performance.now() ms). */
  last: number;
  loop: boolean;
  /** A loop playing now. */
  playing: boolean;
}

/** For the tests: a seeded random for the variation, and the clock (ms). A page leaves both out. */
export interface GameSoundOptions {
  random?: () => number;
  now?: () => number;
}

/** No one mouth speaks more often than this (milliseconds), however much it has to say. */
const VOICE_GAP_MS = 700;
/** A loop is moved only when its place has changed by this much, not on every frame. */
const MOVED = 0.02;
/** SQ: the same sound never starts twice within this (seconds), whatever its tweak. */
export const FLOOR_SEC = 0.15;
/** SQ: each start of a one-shot is a little different, so it isn't the same each time: the pitch slider moves up to this
 *  either way, and its loudness by up to this share either way. A loop doesn't change. */
export const VARY_PITCH = 0.02;
export const VARY_LOUD = 0.1;
/** The loudness slider as a gain is (2 x loud) ** 1.6 (kit.ts, `loudness`): so a gain times `share` is the slider times this. */
const LOUD_POWER = 1.6;
/** Starts kept for `heard`: at most this many, none older than an hour. */
const HEARD_KEEP = 2000;
const HEARD_KEEP_MS = 3_600_000;

/** The sliders with the loudness times `share` as a gain (exactly: the slider is scaled through the curve). */
export function louder(k: Knobs, share: number): Knobs {
  return share === 1 ? k : { ...k, loud: knob(k.loud * share ** (1 / LOUD_POWER)) };
}

/** `engine` is for the tests: a page leaves it out and gets the browser's sound. */
export function createGameSound(saved: unknown, start?: Partial<Switches>, engine: () => Sound = createSound, opts: GameSoundOptions = {}): GameSound {
  const sound = engine();
  const random = opts.random ?? Math.random;
  const clock = opts.now ?? (() => performance.now());
  // SQ: the game's own tweaks (sounds.json) and the player's.
  const bakedTweaks = sanitizeTweaks(saved && typeof saved === 'object' ? (saved as { tweaks?: unknown }).tweaks : null);
  let chosenTweaks: Tweaks | null = null;
  let tweaks: Tweaks = layer(bakedTweaks, null);
  const tweakOf = (id: string): Tweak => tweaks[id] ?? {};
  /** When each one-shot last started, and every start (one-shots and loops) for `heard`. */
  const lastStart = new Map<string, number>();
  const starts: { id: string; at: number }[] = [];
  const noteStart = (id: string, at: number): void => {
    starts.push({ id, at });
    while (starts.length > HEARD_KEEP || (starts.length > 0 && starts[0].at < at - HEARD_KEEP_MS)) starts.shift();
  };
  /** What `room` was last told, so a change of tweak is heard at once. */
  let lastRoom: { s: SimState | null; ear: Ear; quiet: boolean } | null = null;
  // (Objects only: the voices are off, whatever was saved.)
  const on: Switches = { voices: !OBJECTS_ONLY && start?.voices !== false, things: start?.things !== false, room: start?.room !== false };
  const lastSpoke = new Map<string, number>();
  /** HT slice 2: the Garden log's entries `hear` last saw. */
  let livedKeys: Set<string> | null = null;
  const played: string[] = [];
  let ducked = false;
  const loops = new Map<string, { id: string; handle: LoopHandle; where: Where; knobs: Knobs }>();
  const stopLoop = (id: string): void => {
    loops.get(id)?.handle.stop();
    loops.delete(id);
  };
  const api: GameSound = {
    unlock: () => sound.unlock(),
    hear(events, s, ear, quiet) {
      // (The Garden's log: only what wasn't there at the last call; on the first call, none.)
      const log = s.garden?.log ?? [];
      const first = livedKeys === null;
      const before = livedKeys ?? new Set<string>();
      livedKeys = new Set(log.map(happeningKey));
      const isNew = (e: LivingHappening): boolean => !first && !before.has(happeningKey(e));
      if (quiet || !sound.ready()) return;
      const now = performance.now();
      for (const cue of heardCues(events, s, on, isNew)) {
        if (!soundDef(cue.id)) continue;
        if (cue.group === 'voices') {
          const mouth = cue.extras.voice ?? 'mid';
          if (now - (lastSpoke.get(mouth) ?? -Infinity) < VOICE_GAP_MS) continue;
          lastSpoke.set(mouth, now);
        }
        const pick = pickOf(saved, cue.id);
        const where = cue.x === null ? HERE : ear(cue.x);
        const go = (): number => {
          // SQ: off never starts; the same sound not again within its gap (and never within FLOOR_SEC), in real time.
          const t = tweakOf(cue.id);
          if (t.off) return 0;
          const at = clock();
          const gapMs = Math.max(FLOOR_SEC, t.gap ?? 0) * 1000;
          if (at - (lastStart.get(cue.id) ?? -Infinity) < gapMs) return 0;
          lastStart.set(cue.id, at);
          noteStart(cue.id, at);
          // A little different each time: the pitch slider, then the loudness.
          const pitch = knob(pick.knobs.pitch + (random() * 2 - 1) * VARY_PITCH);
          const vary = 1 + (random() * 2 - 1) * VARY_LOUD;
          const knobs = louder({ ...pick.knobs, pitch }, (t.loud ?? 1) * vary);
          played.push(cue.id);
          if (played.length > 30) played.shift();
          return sound.play(cue.id, pick.version, knobs, cue.extras, where);
        };
        if (cue.delay > 0) window.setTimeout(go, cue.delay * 1000);
        else go();
      }
    },
    room(s, ear, quiet) {
      lastRoom = { s, ear, quiet };
      // (SQ: a loop turned off is not wanted.)
      const want = s && !quiet && on.room && sound.ready() ? loopsFor(s).filter((w) => !tweakOf(w.id).off) : [];
      const keyOf = (w: RoomLoop): string => w.key ?? w.id;
      for (const key of [...loops.keys()]) if (!want.some((w) => keyOf(w) === key)) stopLoop(key);
      for (const w of want) {
        const where = ear(w.x);
        const pick = pickOf(saved, w.id);
        const knobs = louder(pick.knobs, tweakOf(w.id).loud ?? 1);
        const playing = loops.get(keyOf(w));
        if (!playing) {
          const handle = sound.start(w.id, pick.version, knobs, {}, where);
          if (handle) {
            loops.set(keyOf(w), { id: w.id, handle, where, knobs });
            noteStart(w.id, clock());
          }
        } else if (playing.knobs.loud !== knobs.loud || Math.abs(playing.where.pan - where.pan) > MOVED || Math.abs(playing.where.dist - where.dist) > MOVED) {
          // (Moved, or made quieter or louder while it plays: only its loudness and place change, so it isn't restarted.)
          playing.handle.set(knobs, where);
          playing.where = where;
          playing.knobs = knobs;
        }
      }
    },
    switches: () => ({ ...on }),
    set(group, value) {
      if (OBJECTS_ONLY && group === 'voices') return;
      on[group] = value;
      if (group === 'room' && !value) for (const id of [...loops.keys()]) stopLoop(id);
    },
    listening: (hearing) => {
      ducked = hearing;
      sound.duck(hearing ? DUCK : 1);
    },
    recent: () => ({ played: [...played], loops: [...loops.keys()], ducked, places: Object.fromEntries([...loops].map(([k, l]) => [k, { ...l.where }])) }),
    setChosen(t) {
      chosenTweaks = t === null ? null : sanitizeTweaks(t);
      tweaks = layer(bakedTweaks, chosenTweaks);
      // At once: a loop turned off stops, one turned back on starts, one made quieter is turned down as it plays.
      if (lastRoom) api.room(lastRoom.s, lastRoom.ear, lastRoom.quiet);
    },
    chosen: () => (chosenTweaks === null ? null : structuredClone(chosenTweaks)),
    baked: () => structuredClone(bakedTweaks),
    effective: (id) => ({ ...tweakOf(id) }),
    heard(windowSec = 300) {
      const since = clock() - windowSec * 1000;
      const by = new Map<string, HeardSound>();
      for (const st of starts) {
        if (st.at < since) continue;
        const had = by.get(st.id);
        if (had) {
          had.count++;
          had.last = Math.max(had.last, st.at);
        } else by.set(st.id, { id: st.id, count: 1, last: st.at, loop: soundDef(st.id)?.loop === true, playing: false });
      }
      // A loop playing now is listed even if it started before the window.
      for (const l of loops.values()) {
        const had = by.get(l.id);
        if (had) had.playing = true;
        else {
          const began = starts.filter((st) => st.id === l.id).at(-1)?.at ?? since;
          by.set(l.id, { id: l.id, count: 0, last: began, loop: true, playing: true });
        }
      }
      return [...by.values()].sort((a, b) => b.last - a.last);
    },
  };
  return api;
}
