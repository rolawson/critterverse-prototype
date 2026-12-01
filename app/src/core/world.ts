// The world as data: what each kind of object is and what it gives off when the pet acts on it.
//
// Objects never touch the brain. They only give off drive raisers and drive reducers.
// The chemistry turns those into reward or punishment, and that is what the brain learns from.
// So adding a new object later is a new entry here, not a brain change.

import type { Genome } from './genome.ts';
import type { ClassName, DriveName, KindName, RoomName, VerbName, WorldObject, YelpName } from './types.ts';
import type { Arc } from './hearth.ts';
import type { SlideDef } from './hearth.ts';
import { GARDEN_CLASS_DEFS } from './living/classes.ts';
import { COURT, DECKS, FENCE, GROUND, SLIDE, STONE_HALF, STONES, TORCH_STONE, TREE, polar, rampFoot, slideSolids, stoneSpot, torchSpot, whimsySolids, FOUNTAIN_SPOT, GONG_SPOT, PLANT_SPOT, URN_SPOT, WHIMSY_HALF, BALL_SPOT, CANDLE_SPOT, DOLL_SPOT, JACK_SPOT, ON_PLATFORM, PLATFORM_SPOT, TRAMPOLINE_SPOT, HOOKS, STOOL_SPOT } from './hearth.ts';
import type { RampDef } from './ramp.ts';
import type { Solid } from './solids.ts';
import type { Fence } from './fences.ts';
import { BEDS, PLACE, WATERING_CAN, BASKET, POTS, GARDEN, BENCH, HIVE, HONEY_JAR_SPOT, FEEDER_SPOT } from './garden.ts';
import { SEATS, SOFTS, type Bounce, type Rest } from './softs.ts';
import { JAR_LIGHT } from './lanterns.ts';
import { APPLE_FILL, MOUND_DEF, STARFLY_DEF } from './living/kinds.ts';
import { PRICKLY } from './prickly.ts';
import type { PlaceDef } from './zones.ts';
import { underOpenSky } from './zones.ts';
import { CLASSES } from './types.ts';
import { GONG_FUN, GONG_LOUD } from './louds.ts';
import { COMPANY_GIVEN, anyOverrides, companyOf, overridesVersion, rangeOf, senseOverride } from './overrides.ts';

/** Negative numbers reduce a drive, positive numbers raise it. */
export type DriveChanges = Partial<Record<DriveName, number>>;

/**
 * 'pop': the jack-in-the-box springs open. 'grab': it picks the thing up. 'drop': it puts down what it holds. 'climb'
 * and 'descend': up onto the floating platform and down again. 'squeak': the doll squeaks. 'empty': the soup bowl is
 * empty now (eaten or spilled) until the player refills it. 'throw': it throws the thing (twelfth pass), which flies and
 * rolls. 'play': the jambox starts its music, or turns it off if it was playing.
 */
export type PhysicalEffect = 'none' | 'consume' | 'roll' | 'kick' | 'nudge' | 'pop' | 'grab' | 'drop' | 'climb' | 'descend' | 'squeak' | 'empty' | 'throw' | 'play'
  // Thirteenth pass: 'flower', the flower is eaten and the plant cut back; 'drink', a drink from the urn uses one;
  // 'spill', the urn is knocked over and empties. 'switch', the lava lamp goes on or off.
  | 'flower' | 'drink' | 'spill' | 'switch'
  // C1a: 'meet', it came to the other critter; 'nuzzle', it nuzzled it; 'swat', it swatted or nipped it (see sim.ts).
  | 'meet' | 'nuzzle' | 'swat'
  // C3b: 'give', it puts the food it holds down within the other critter's reach (helping.ts).
  | 'give'
  // LK: 'shove', it pushed away the other critter, one it doesn't like.
  | 'shove'
  // H2a: 'bite', a bite of the loaf (the last one finishes it); 'dispense', the bread box gives a loaf; 'clunk', it gives
  // nothing (a loaf is out already). See things/bread.ts.
  | 'bite' | 'dispense' | 'clunk'
  // H2b: 'finish', eaten up and gone, with nothing coming back by itself (the fruit: things/fruit.ts).
  | 'finish'
  // GA, GB: 'living', it touched a living thing that answers by itself (a bug swatted, the mound pushed: core/living/).
  | 'living'
  // GF: 'gate', it pushed the shut gate open (core/living/gate.ts).
  | 'gate'
  // GF step B: 'ring', it hit the gong and it rang (core/things/gong.ts).
  | 'ring'
  // HT: 'snuff', it hit the lit candle lantern and put it out (core/things/lantern.ts).
  | 'snuff'
  // HT slice 4: 'honey', it ate a honey from the honey jar (core/living/fliers.ts).
  | 'honey';

export interface Affordance {
  /** One-off drive changes at the moment the action lands. */
  drives?: DriveChanges;
  /**
   * A reduction above brings a drive down no lower than this. Relief only counts while the drive is above it: the
   * hand comforts a lonely pet, the way food only pays when it is hungry, and does nothing for one that isn't.
   */
  floors?: DriveChanges;
  /** Drive changes per second for as long as the action lasts. */
  drivesPerSec?: DriveChanges;
  /**
   * What the thing itself does when the one-off reducers above had nothing to reduce: eating when full gives a tummy ache.
   * (Since 11/21 only the food's own effects. Playing when not bored used to tire it for nothing here; a go that pays
   * nothing when it paid before is the mind's disappointment now, and a thing with its own effect here has that instead.)
   */
  ifNoRelief?: DriveChanges;
  /** Relief smaller than this counts as "nothing was relieved". Defaults to NO_RELIEF_BELOW. */
  worthwhileAbove?: number;
  physical?: PhysicalEffect;
  /**
   * This thing makes the action harder (or easier) on the body: its effort is the body's row (`body.effort` in the genome)
   * times this. A thing never charges a cost of its own (Rob, 11/21: each effect has one home); this is how it says what
   * is special about it ("jumping on the trampoline ×1.5"). See body.ts.
   */
  effortTimes?: number;
  /**
   * It makes it sleepy (the soup, a cuddle with the doll): tiredness, not unpleasant, so no punishment comes of it. Not a
   * cost: it is what the thing does, not what the action takes out of it (that is the body's effort, above).
   */
  sleepy?: number;
  /** It gets up onto the thing to do this (jumping on the bed or the trampoline): it walks to where the thing is. */
  onIt?: boolean;
  /**
   * Drives that build up a second while the action lasts, the way they drift: no punishment comes of it (sleeping on the
   * bed makes it a little bored and hungry).
   */
  drifts?: DriveChanges;
  /** Brings it this much nearer the end of every low state it is in (the soup is medicine). */
  mends?: number;
  /** The thing catches its eye this much when the action lands (a bounce on the bed). */
  catches?: number;
  /**
   * A yuck (biting the ball, chewing the bed): besides the upset under `drives`, a lesson of its own that reaches only
   * what is about this thing (`yuckLesson` in the genome). It changes no drive, so it adds no lasting upset.
   */
  yuck?: boolean;
  /**
   * What it gets used to, by name, when that isn't simply what it did to what (every way of popping the jack is the one
   * pop). See mind.ts: fun and frights wear thin with repeats.
   */
  source?: string;
  /**
   * How much of a repeat a go counts toward getting used to it (NP: the trampoline's fun wears thin more slowly). The
   * mind's one rule still decides how much a repeat is worth (`mind.getsUsed`); this is the thing saying what is special
   * about it. 1 if not given.
   */
  wears?: number;
  /** It makes it sick (H2b, SK1): the name of the sickness it brings on ("fever", from overripe fruit). See fever.ts. */
  sickens?: string;
  /**
   * HT slice 2 (Rob, 11/29: "dayflowers ease a little more upset by day"): what it gives on top of `drives` by day (the
   * sky's: things/fruit.ts `growsNow`, always day until slice 5 adds night). things/affordance.ts adds it.
   */
  byDay?: DriveChanges;
  /**
   * HT slice 3: eaten like a bite of bread, this share of it: its hunger is the bread's bite's (Rob's own number for it, if
   * he set one) times this (a corn cob's bite 1, a brassica leaf 0.5: living/kinds.ts `LIKE_BREAD`). things/affordance.ts
   * fills it in.
   */
  likeBread?: number;
  /** Plain words for the event log. "{thing}" is filled in with what it was done to. */
  note: string;
}

/**
 * An affordance can read its numbers from the genome (the candle's burn, the jack's fright), so every number that
 * could differ between two pets lives in the genome. Older objects keep their fixed numbers here.
 */
export type AffordanceSource = Affordance | ((g: Genome, state?: string) => Affordance);

/** The lit candle's light (SL), and since HT the lit candle lantern's: one light, the same numbers. */
function candleLight(g: Genome): Light {
  return { glow: g.world.flameDrawsEye, range: g.world.candleLightRange, lights: g.world.candleLightPull, restShare: g.world.candleSleepShare, wakes: g.world.candleWakesWithin, widens: g.world.candleSight };
}

/** HT: a starfly jar's glow (core/lanterns.ts): soft, never spoiling rest or keeping it awake (`wakes` below 0: nowhere). */
function jarLight(g: Genome): Light {
  return { glow: g.world.flameDrawsEye * JAR_LIGHT.glowShare, range: JAR_LIGHT.range, lights: g.world.candleLightPull * JAR_LIGHT.glowShare, restShare: 1, wakes: -1, widens: JAR_LIGHT.widens };
}

/** HT: a rest on a seat or a soft thing (core/softs.ts): eased above `restPaysAbove`, a little boring, as every lie-down. */
function sitOn(g: Genome, rest: Rest, note: string): Affordance {
  return { drivesPerSec: { tiredness: -rest.perSec(g), boredom: g.world.restBoredPerSec }, floors: { tiredness: g.world.restPaysAbove }, note };
}

/** HT: a bounce on a soft thing (core/softs.ts): fun and calming, catching the eye as the bed's does; soft, so never sore. */
function bounceOn(g: Genome, b: Bounce, onIt: boolean, note: string): Affordance {
  return { drives: { boredom: -b.fun(g), distress: -b.calm(g) }, effortTimes: b.effort(g), ...(onIt ? { onIt: true } : {}), catches: g.world.bounceCatch, note };
}

/** The plant's stages, smallest first (thirteenth pass). The last is the flower. */
export const PLANT_STAGES = ['sprout', 'seedling', 'leafy', 'bud', 'flower'] as const;

/**
 * After the flower (H2b, Rob's TE14: his stages 6 to 9): a fruit grows on it, then a second, then one falls, then the
 * other falls and the flower goes ('spent'). From 'spent' it is a bud again. Each still has its flower but 'spent'.
 */
export const FRUIT_STAGES = ['one fruit', 'two fruit', 'one fruit left', 'spent'] as const;

/** Is this plant stage one with its flower out (the flower, or the flower with fruit on it)? */
export function inFlower(state: string | undefined): boolean {
  return state === 'flower' || state === 'one fruit' || state === 'two fruit' || state === 'one fruit left';
}

/** How many fruit hang on the plant at this stage (H2b). */
export function fruitOnPlant(state: string | undefined): number {
  return state === 'two fruit' ? 2 : state === 'one fruit' || state === 'one fruit left' ? 1 : 0;
}

/**
 * How big the plant is at a stage, as a share of the flower: what looking at it does scales with it. In flower with fruit
 * it is the flower; spent, the flower gone, it is as a bud.
 */
export function plantShare(g: Genome, state: string | undefined): number {
  const st = inFlower(state) ? 'flower' : state === 'spent' ? 'bud' : state;
  const i = Math.max(0, (PLANT_STAGES as readonly string[]).indexOf(st ?? 'flower'));
  return g.world.plantStageShares[i] ?? (i + 1) / PLANT_STAGES.length;
}

/** Seconds of plain growth from one stage to the next (index 0: sprout to seedling). */
export function plantStageSec(g: Genome, i: number): number {
  return g.world.plantFirstStageSec * Math.pow(g.world.plantStageGrows, i);
}

/** Minutes from sprout to flower, growing plainly (not under a window, not watered). */
export function plantFlowerMin(g: Genome): number {
  let sec = 0;
  for (let i = 0; i < PLANT_STAGES.length - 1; i++) sec += plantStageSec(g, i);
  return sec / 60;
}

/** Minutes of one fruiting, growing plainly (H2b): from the flower through its two fruit to spent, then bud to flower again. */
export function fruitCycleMin(g: Genome): number {
  const fruiting = g.world.fruitStageSec.reduce((a, b) => a + b, 0);
  return (fruiting + plantStageSec(g, PLANT_STAGES.length - 2)) / 60;
}

export interface ClassDef {
  /** If the object gets used up, how long until a new one appears. */
  returnsAfterSec: number;
  affordances: Partial<Record<VerbName, AffordanceSource>>;
  /** What it gives off to the critter's senses in this state: motion, light, sound, smell, colour. See `Senses`. */
  senses?: Senses;
  /** Anything else it does that isn't one action (holding the doll is a comfort), in plain words, for its info card. */
  extras?: (g: Genome) => string[];
}

/**
 * What a thing gives off to the critter's senses, in one state (Rob, 11/21: one set of properties for every thing, so
 * it is plain why a thing catches its eye or keeps it awake, and a new thing only has to say which it has). The numbers
 * live in the genome; `senses` says which are this thing's. Each property works the same for every thing that has it:
 *
 * - `moves`: it moves by itself (the lava lamp's blobs). It catches the eye the way anything moving does
 *   (`brain.movementPull`), the same as a rolling ball. The text says what moves.
 * - `light`: it gives off light. The light itself catches the eye (`glow`). Within `range` steps, other things catch the
 *   eye up to `lights` more, the nearer the more; rest and sleep ease tiredness at only `restShare` of the rate; and it
 *   won't go to sleep there by itself. (Where two lights overlap, the stronger counts.) With `wakes` (SL: the candle's),
 *   that is only within `wakes` steps, and farther out in its light it soothes: a sleep there eases faster.
 * - `sound`: it makes a sound. The sound catches the eye (`pull`), and within `keepsAwake` steps it won't go to sleep by
 *   itself; within `lulls` steps it sleeps more easily (H3: the fountain's). (It hears about as far as it sees; what the
 *   sound does to its feelings is the thing's own, like the music's.)
 * - `aroma` (HT slice 2, a shared property: the soup, the overripe fruit, the rose): a smell that reaches. It catches the
 *   eye `pull`, as smells always did, and within its reach (`reach`, the page's `<Thing>|smell|range` when Rob sets one;
 *   missing, `SOUP_SMELL_REACH`) it eases or raises a feeling `perSec` a second (core/aroma.ts). The soup's and the overripe
 *   fruit's only catch the eye.
 * - `colour`: its looks alone catch the eye this much (the flower).
 *
 * What just happened to a thing (dropped, thrown, popped, switched on) catches the eye too, fading: those are moments,
 * not properties (see `catchEye` in sim.ts and `eyeEffects` in balance.ts).
 */
export interface Senses {
  moves?: string;
  light?: (g: Genome) => Light;
  sound?: (g: Genome) => Sound;
  aroma?: (g: Genome) => Aroma;
  colour?: (g: Genome) => number;
  /**
   * (H2a) Its motion, sound, smell and colour catch the eye only within this many steps: a small thing whose moving and
   * noise don't carry across the room (the fountain's splashing). Without it, from anywhere, as before. (Its light has
   * its own range.)
   */
  within?: (g: Genome) => number;
  /**
   * `heat` (H1, TE5): it gives off heat, warming the air around it by `strength` (a negative strength would be cold: the
   * fan and the ice box, H3), less the further away, along the room and in height, to nothing at `range` steps. Its body
   * drifts toward that air (heat.ts). Heat catches no eye by itself: what shows is the thing's trait (steam, a flame).
   */
  heat?: (g: Genome) => Heat;
}

/** A thing's aroma (HT slice 2): see `Senses`. */
export interface Aroma {
  pull: number;
  reach?: number;
  perSec?: DriveChanges;
  /**
   * HT slice 3 (the open datulip): within its reach it lulls a critter to sleep as the fountain's sound does (core/sleep.ts
   * `lulledAt`: it goes to sleep more easily, sleeps faster and calmer, by the fountain's own numbers).
   */
  lulls?: boolean;
}

/** A thing's heat: see `Senses`. */
export interface Heat {
  strength: number;
  range: number;
}

/** A thing's light: see `Senses`. */
export interface Light {
  glow: number;
  range: number;
  lights: number;
  restShare: number;
  /** (SL) It keeps it awake and spoils rest only within this many steps; farther in its light, it soothes. Missing: all its light. */
  wakes?: number;
  /**
   * (11/22, Rob: lights make the room more visible.) While it is on, every critter sees further from the floor: this
   * share of the lived span more each way (`brain.sightShare` is the dark room's), up to the whole room.
   */
  widens: number;
}

/** A thing's sound: see `Senses`. */
export interface Sound {
  pull: number;
  keepsAwake: number;
  /**
   * (H3, Rob 11/22: near the fountain it sleeps more easily.) Within this many steps it can go to sleep a little less tired
   * than elsewhere, and sleeps its tiredness off faster (`body.lullSleepShare`, `body.lullSleepTimes`). 0 or missing: no.
   */
  lulls?: number;
}

/** The senses of a thing in the state it is in now (its class). */
export function sensesOf(cls: number): Senses {
  const base = CLASS_DEFS[CLASSES[cls] as ClassName]?.senses ?? {};
  return !anyOverrides() ? base : withSenseOverrides(cls, base);
}

// Rob's numbers on a thing's light and sound (overrides.ts): the same senses, with his range, rest share or keep-awake
// distance swapped in, for every critter. Built once per class until the numbers change.
let wrapped = new Map<number, Senses>();
let wrappedFor = -1;
function kindOfClass(cls: number): KindName | null {
  for (const kind of Object.keys(KIND_DEFS) as KindName[]) {
    const d = KIND_DEFS[kind];
    for (const st of d.states.length ? d.states : ['']) if (d.classFor(st) === CLASSES[cls] && kind !== 'bread') return kind;
  }
  return null;
}
function withSenseOverrides(cls: number, base: Senses): Senses {
  if (wrappedFor !== overridesVersion()) {
    wrapped = new Map();
    wrappedFor = overridesVersion();
  }
  const have = wrapped.get(cls);
  if (have) return have;
  let out = base;
  const kind = base.light || base.sound || base.heat ? kindOfClass(cls) : null;
  if (kind) {
    const range = senseOverride(kind, 'light', 'range');
    const rest = senseOverride(kind, 'light', 'restShare');
    const keeps = senseOverride(kind, 'sound', 'keepsAwake');
    const light = base.light;
    const sound = base.sound;
    if (light && (range !== undefined || rest !== undefined)) {
      out = { ...out, light: (g) => ({ ...light(g), ...(range !== undefined ? { range } : {}), ...(rest !== undefined ? { restShare: rest } : {}) }) };
    }
    if (sound && keeps !== undefined) out = { ...out, sound: (g) => ({ ...sound(g), keepsAwake: keeps }) };
    // (The dashboard's Temperature tab: how much it warms or cools the air, and how far.)
    const heat = base.heat;
    const strength = senseOverride(kind, 'heat', 'strength');
    const reach = senseOverride(kind, 'heat', 'range');
    if (heat && (strength !== undefined || reach !== undefined)) {
      out = { ...out, heat: (g) => ({ ...heat(g), ...(strength !== undefined ? { strength } : {}), ...(reach !== undefined ? { range: reach } : {}) }) };
    }
  }
  wrapped.set(cls, out);
  return out;
}

/**
 * How much a thing catches the eye by what it gives off, in this state: its own light, sound, smell and colour. (Moving
 * is counted with anything moving, in `visibility`; the light it casts on other things, in `lightPull`.)
 */
export function givesOffPull(g: Genome, senses: Senses): number {
  return (senses.light?.(g).glow ?? 0) + (senses.sound?.(g).pull ?? 0) + (senses.aroma?.(g).pull ?? 0) + (senses.colour?.(g) ?? 0);
}

/** Its senses in plain words, for its info card. */
export function sensesLines(g: Genome, senses: Senses): string[] {
  const lines: string[] = [];
  const quiet = g.body.sleepNeedsQuiet > 0;
  if (senses.moves) lines.push(`moves by itself (${senses.moves}): catches its eye like anything moving (+${g.brain.movementPull})`);
  const within = senses.within?.(g);
  const light = senses.light?.(g);
  if (light) {
    lines.push(
      `gives off light: catches its eye (+${light.glow}); things within ${light.range} steps catch its eye up to +${light.lights} more, the nearer the more; ` +
        `resting or sleeping ${light.wakes !== undefined ? `within ${light.wakes} steps` : 'there'}, tiredness eases at ${Math.round(light.restShare * 100)}% of the rate` +
        (quiet ? `, and it won't go to sleep there by itself (told "sleep", it will)` : '') +
        (light.wakes !== undefined ? `; farther out in its light a sleep eases tiredness ${g.body.lullSleepTimes} times as fast` : '') +
        (light.widens > 0 ? `; while it is on, every critter sees ${Math.round(light.widens * 100)}% of the room further each way from the floor (all the lights on: the whole room)` : ''),
    );
  }
  const sound = senses.sound?.(g);
  if (sound) {
    lines.push(
      `makes a sound: catches its eye (+${sound.pull})` +
        (quiet && sound.keepsAwake > 0 ? `; it won't go to sleep by itself within ${sound.keepsAwake} steps (told "sleep", it will)` : '') +
        (sound.lulls && sound.lulls > 0
          ? `; within ${sound.lulls} steps it sleeps more easily: it can go to sleep at ${Math.round(g.body.lullSleepShare * 100)}% of the tiredness it needs elsewhere, and sleep there eases tiredness ${g.body.lullSleepTimes} times as fast and upset −${g.world.lullCalmPerSec} a second`
          : ''),
    );
  }
  const aroma = senses.aroma?.(g);
  if (aroma) {
    const eases = Object.entries(aroma.perSec ?? {}).map(([d, v]) => `${d} ${v! < 0 ? '−' : '+'}${Math.abs(v!)} a second`);
    lines.push(`smells: catches its eye (+${aroma.pull})${eases.length ? `; within ${aroma.reach ?? 25} steps, ${eases.join(', ')}` : ''}`);
  }
  const colour = senses.colour?.(g);
  if (colour) lines.push(`its colour catches its eye (+${colour})`);
  const heat = senses.heat?.(g);
  if (heat) {
    lines.push(
      `gives off ${heat.strength >= 0 ? 'heat' : 'cold'}: the air ${heat.strength >= 0 ? '+' : '−'}${Math.abs(heat.strength)} right by it, less further away (along the room and in height), nothing past ${heat.range} steps; its body drifts toward the air where it stands` +
        (heat.strength > 0 ? `, and a cold body in its heat warms up to ${Math.round((g.heat.warmPerSec / g.heat.bodyPerSec) * 10) / 10 + 1} times as fast, up to the middle` : ''),
    );
  }
  if (within !== undefined) lines.push(`its moving and its sound catch its eye only within ${within} steps`);
  return lines;
}

// (Exercise used to be a rule here, `isExercise`: every jump, throw and climb, and the ball pushed or hit. Since 11/21
// what an action costs is the body's, by its effort row; "exercise" is a label worked out from the effort: see body.ts.)

/**
 * The ways it can touch a thing (thirteenth pass). A touch that hurts teaches all of them at once, on what it knows
 * about that thing (see `painSpreads` in the genome).
 */
export const TOUCH_VERBS: readonly VerbName[] = ['push', 'hit', 'eat', 'grab', 'carry', 'throw'];

export const CLASS_DEFS: Record<ClassName, ClassDef> = {
  // (H2a: the loaf of bread is 'food' to it too, so a word for the apple carries over. A loaf has a state, its bites left,
  // and the apple none: `isLoaf` tells them apart, and the loaf's own numbers are `loafAffordance` below.)
  food: {
    returnsAfterSec: 6,
    affordances: {
      eat: (g, state) => isLoaf(state) ? loafAffordance(g, 'eat') : ({
        // (Thirteenth pass: a bite eases upset a little too.)
        drives: { hunger: -APPLE_FILL, distress: -g.world.appleCalm },
        // Eating when it is barely hungry gives it a tummy ache, so it learns to wait until it needs to.
        ifNoRelief: { distress: g.world.tummyAche },
        worthwhileAbove: 0.2,
        physical: 'consume',
        note: 'ate the food',
      }),
      push: (g, state) => isLoaf(state) ? loafAffordance(g, 'push') : { physical: 'nudge', note: 'nudged the food' },
      hit: (g, state) => isLoaf(state) ? loafAffordance(g, 'hit') : { physical: 'nudge', note: 'knocked the food' },
      throw: (g, state) => isLoaf(state) ? loafAffordance(g, 'throw') : ({ drives: { boredom: -g.world.appleThrowFun }, physical: 'throw', note: 'threw the apple' }),
      // (Picking it up is what it is anywhere; the loaf only says so in its own words, so the two are counted apart.)
      grab: (_g, state) => isLoaf(state) ? { physical: 'grab', note: 'picked up the bread' } : (VERB_DEFS.grab.anywhere as Affordance),
      carry: (_g, state) => isLoaf(state) ? { physical: 'grab', note: 'carried the bread about' } : (VERB_DEFS.carry.anywhere as Affordance),
    },
  },
  ball: {
    returnsAfterSec: 0,
    affordances: {
      // (Thirteenth pass: playing with it eases upset a little.)
      // (Rolling or kicking it about is a game of ball: harder than a nudge, `ballPlayEffort`.)
      // (Played with when it isn't bored, it used to be tired for nothing, 0.03 and 0.04. Since 11/21 a go that pays nothing
      // when it paid before is a disappointment, the mind's: see `mind` in the genome.)
      push: (g) => ({ drives: { boredom: -0.25, distress: -g.world.ballCalm }, effortTimes: g.world.ballPlayEffort, physical: 'roll', note: 'rolled the ball' }),
      hit: (g) => ({ drives: { boredom: -0.2, distress: -g.world.ballCalm }, effortTimes: g.world.ballPlayEffort, physical: 'kick', note: 'whacked the ball' }),
      eat: (g) => ({ drives: { distress: g.world.ballBite }, yuck: true, note: 'bit the ball (yuck)' }),
      // Throwing it is the most fun of all (twelfth pass). (Its tiring is the throw's, the body's: 11/21.)
      throw: (g) => ({ drives: { boredom: -g.world.ballThrowFun, distress: -g.world.ballCalm }, physical: 'throw', note: 'threw the ball' }),
    },
    extras: (g) => [`holding or carrying it: boredom −${g.world.ballHoldFunPerSec} a second`],
  },
  bed: {
    returnsAfterSec: 0,
    affordances: {
      // A short lie-down: it eases tiredness only once it is tired enough (`restPaysAbove`), and soreness slowly; it is a
      // little boring, and the bed makes it a little hungrier (twelfth pass).
      rest: (g) => ({
        drivesPerSec: { tiredness: -g.world.bedRestPerSec, boredom: g.world.restBoredPerSec, pain: -g.world.bedRestSorePerSec, distress: -g.world.bedCalmPerSec },
        floors: { tiredness: g.world.restPaysAbove },
        drifts: { hunger: g.world.bedHungryPerSec },
        note: 'rested on the bed',
      }),
      // A proper sleep: the best way to ease tiredness, a second as well as in all (Rob, 11/20). It lasts (see `sleep`
      // in the genome's body numbers), calms its fears, and leaves it a little bored and hungry.
      sleep: (g) => ({
        drivesPerSec: { tiredness: -g.world.sleepBedPerSec, fear: -g.world.sleepCalmsFearPerSec, distress: -g.world.bedCalmPerSec },
        drifts: { boredom: g.world.bedBoredPerSec, hunger: g.world.bedHungryPerSec },
        note: 'slept on the bed',
      }),
      // Bouncing on the bed: fun, and it catches the eye, briefly. Tiring as any jump is (the body's, 11/21: it used to be
      // charged twice, the bed's own 0.03 and the jump's).
      jump: (g) => ({ drives: { boredom: -g.world.bedJumpFun, distress: -g.world.bedJumpCalm }, effortTimes: g.world.bedJumpEffort, onIt: true, catches: g.world.bounceCatch, note: 'bounced on the bed' }),
      eat: (g) => ({ drives: { distress: g.world.bedChew }, yuck: true, note: 'chewed the bed (yuck)' }),
      hit: (g) => ({ drives: { distress: g.world.bedHit }, yuck: true, note: 'hit the bed (ow)' }),
      // (Heavy: straining at it, `heavyPushEffort` times a push. It used to cost 0.03 tiredness of its own, punished.)
      push: (g) => ({ effortTimes: g.world.heavyPushEffort, note: 'pushed the bed (it did not move)' }),
    },
    // (H1, TE16: some heat, close by. It still eases tired and sore.)
    senses: { heat: (g) => ({ strength: g.heat.bedHeat, range: g.heat.bedRange }) },
    // (Rob, 11/20: by itself it only goes to sleep somewhere dark and quiet. See `quietForSleep` in sim.ts.)
    extras: (g) =>
      g.body.sleepNeedsQuiet > 0
        ? [`by itself it goes to sleep only somewhere dark and quiet: not close to a lit candle (${g.world.candleWakesWithin} steps) or in the lit lamp's or torch's light, near the jambox while it plays, or within ${g.body.sleepWindowNear} steps of a window; told "sleep", it sleeps anywhere`]
        : [],
  },
  // An unlit candle is harmless: it can be nudged about, and biting it is waxy like biting anything that isn't food.
  candle: {
    returnsAfterSec: 0,
    affordances: {
      push: { physical: 'nudge', note: 'nudged the candle' },
      hit: { physical: 'nudge', note: 'knocked the candle' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'bit the candle (waxy, yuck)' }),
    },
  },
  // A lit candle hurts to touch. Nothing special happens in the brain: the flame raises pain, the rise in pain
  // releases punishment, and punishment is what teaches it, as with everything else.
  'lit candle': {
    returnsAfterSec: 0,
    affordances: {
      push: (g) => ({ drives: { pain: g.world.candleBurn }, note: 'touched the lit candle (ow, hot!)' }),
      hit: (g) => ({ drives: { pain: g.world.candleBurn }, note: 'swatted the lit candle (ow, hot!)' }),
      eat: (g) => ({ drives: { pain: g.world.candleBurn }, note: 'bit the lit candle (ow, hot!)' }),
      // It can't be held lit: it burns and it lets go.
      grab: (g) => ({ drives: { pain: g.world.candleBurn }, note: 'grabbed the lit candle (ow, hot!)' }),
      carry: (g) => ({ drives: { pain: g.world.candleBurn }, note: 'grabbed the lit candle (ow, hot!)' }),
      throw: (g) => ({ drives: { pain: g.world.candleBurn }, note: 'grabbed the lit candle (ow, hot!)' }),
    },
    // The flame's light (its flicker is in its glow: say if it should count as moving too).
    senses: {
      light: (g) => candleLight(g),
      // (H1, TE15: a little heat.)
      heat: (g) => ({ strength: g.heat.candleHeat, range: g.heat.candleRange }),
    },
    extras: (g) => [
      `its glow: from ${g.world.candleWakesWithin} to ${g.world.candleLightRange} steps it soothes (a second, quietly: tiredness −${g.world.candleRestPerSec}, fear −${g.world.candleGlowBravePerSec}, upset −${g.world.candleGlowCalmPerSec}); close to the flame (within ${g.world.candleWakesWithin} steps) it keeps it awake and perks it up (tiredness −${g.world.candlePerkPerSec} a second)`,
    ],
  },
  // Turning the handle (push) or whacking it (hit) makes it pop: a fright that follows what it did. Since the twelfth
  // pass the pop upsets it too.
  jack: {
    returnsAfterSec: 0,
    affordances: {
      push: (g) => ({ drives: { fear: g.world.jackFright, distress: g.world.jackUpset, boredom: -g.world.jackFun, loneliness: -g.world.jackCompany }, physical: 'pop', source: JACK_POP, note: 'turned the handle and the jack-in-the-box popped out (eek!)' }),
      hit: (g) => ({ drives: { fear: g.world.jackFright, distress: g.world.jackUpset, boredom: -g.world.jackFun, loneliness: -g.world.jackCompany }, physical: 'pop', source: JACK_POP, note: 'whacked the jack-in-the-box and it popped out (eek!)' }),
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'bit the jack-in-the-box (yuck)' }),
      // (Thirteenth pass, Rob: the pop is scary and fun, and a little company. It gets used to the fright and the fun, the
      // way it gets used to anything: mind.ts. Every way of popping it is the one pop.)
      // Picking it up (or trying to throw it) jolts the handle: it pops (and it is not picked up). Rob, 11/20: keep popping.
      grab: (g) => ({ drives: { fear: g.world.jackFright, distress: g.world.jackUpset, boredom: -g.world.jackFun, loneliness: -g.world.jackCompany }, physical: 'pop', source: JACK_POP, note: 'picked up the jack-in-the-box and it popped out (eek!)' }),
      carry: (g) => ({ drives: { fear: g.world.jackFright, distress: g.world.jackUpset, boredom: -g.world.jackFun, loneliness: -g.world.jackCompany }, physical: 'pop', source: JACK_POP, note: 'picked up the jack-in-the-box and it popped out (eek!)' }),
      throw: (g) => ({ drives: { fear: g.world.jackFright, distress: g.world.jackUpset, boredom: -g.world.jackFun, loneliness: -g.world.jackCompany }, physical: 'pop', source: JACK_POP, note: 'picked up the jack-in-the-box and it popped out (eek!)' }),
    },
    extras: (g) => [`it gets used to the pop: ${usedLine(g)}`],
  },
  // Once it has popped it is just a toy on a spring until the player shuts it again.
  'open jack': {
    returnsAfterSec: 0,
    affordances: {
      // Fun, and a little company (thirteenth pass, Rob: it's a doll of sorts).
      push: (g) => ({ drives: { boredom: -g.world.jackBoingFun, loneliness: -g.world.jackBoingCompany }, physical: 'none', note: 'boinged the open jack-in-the-box' }),
      hit: (g) => ({ drives: { boredom: -g.world.jackBoingFun, loneliness: -g.world.jackBoingCompany }, physical: 'none', note: 'boinged the open jack-in-the-box' }),
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'bit the jack-in-the-box (yuck)' }),
    },
  },
  // The doll: a cuddle (lying down with it) calms it; its squeak is company; holding it passes the time.
  doll: {
    returnsAfterSec: 0,
    affordances: {
      // A cuddle calms it, eases its fears and passes the time. It no longer makes it sleepy (Rob, 11/20).
      rest: (g) => ({
        drivesPerSec: { distress: -g.world.dollCuddleCalmPerSec, boredom: -g.world.dollCuddleFunPerSec, fear: -g.world.dollCuddleFearPerSec, loneliness: -g.world.dollCuddleCompanyPerSec },
        sleepy: g.world.dollCuddleSleepy,
        note: 'cuddled the doll',
      }),
      // Asleep with the doll it sleeps better than on the floor, not as well as on the bed (Rob, 11/20).
      sleep: (g) => ({
        drivesPerSec: { tiredness: -g.world.sleepDollPerSec, loneliness: -g.world.dollSleepPerSec, fear: -g.world.dollSleepBravePerSec, distress: -g.world.dollSleepCalmPerSec },
        note: 'slept with the doll',
      }),
      grab: { physical: 'grab', note: 'picked up the doll for a hug' },
      // Pushing or hitting it makes it squeak (see `squeak` in sim.ts for what a squeak does).
      push: { physical: 'squeak', note: 'squeezed the doll and it squeaked' },
      hit: { physical: 'squeak', note: 'bopped the doll and it squeaked' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'chewed the doll (yuck)' }),
    },
    extras: (g) => [
      `holding or carrying it: boredom −${g.world.dollHoldFunPerSec} a second, and tiring (tiredness +${g.world.dollHoldTirePerSec} a second, not unpleasant)`,
      'sleeping with it, or a cuddle, is company only once it has heard the doll squeak',
      `a squeak (you press its button, or it pushes or hits it): scared +${g.world.squeakFright} the first time; loneliness −${g.world.squeakComfort}; upset −${g.world.squeakCalm}; tiredness −${g.world.squeakWakes}; catches its eye (+${g.world.squeakDrawsEye}, fading); it gets used to the squeak: ${usedLine(g)}`,
    ],
  },
  // The lava lamp, switched off (thirteenth pass, Rob: it turns on and off). Off, it does nothing: looking at it is an
  // ordinary look. Pushing or hitting it switches it on, as the jambox's music comes on, with no fun of its own.
  lamp: {
    returnsAfterSec: 0,
    affordances: {
      push: { physical: 'switch', note: 'bumped the lava lamp and it came on' },
      hit: { physical: 'switch', note: 'knocked the lava lamp and it came on' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'licked the lava lamp (yuck)' }),
    },
    extras: (g) => [
      `switched on (you press its button, or it pushes or hits it): catches its eye (+${g.world.lampOnCatch}, fading)`,
      'off: no blobs, no light, and watching it is an ordinary look',
    ],
  },
  // The lava lamp switched on: slow blobs rising and falling. Watching it (the look action) eases boredom while it lasts,
  // and upset a little. Its light spoils rest and sleep near it.
  'glowing lamp': {
    returnsAfterSec: 0,
    affordances: {
      look: (g) => ({ drivesPerSec: { boredom: -g.world.lampLookPerSec, distress: -g.world.lampCalmPerSec }, note: 'watched the lava lamp' }),
      push: { physical: 'switch', note: 'bumped the lava lamp and it went off' },
      hit: { physical: 'switch', note: 'knocked the lava lamp and it went off' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'licked the lava lamp (yuck)' }),
    },
    // (Its light isn't drowsy-making, unlike the candle's glow. Its blobs count as moving: Rob, 11/21.)
    senses: {
      moves: 'its blobs rise and fall',
      light: (g) => ({ glow: g.world.lampDrawsEye, range: g.world.lampLightRange, lights: g.world.lampLightPull, restShare: g.world.lampSleepShare, widens: g.world.lampSight }),
    },
  },
  // The trampoline (tenth pass, in place of the ninth pass's platform): bouncing on it is fun and shakes off a bad
  // mood, and it is a bit rough on the body and a bit scary. The two raised drives release a little punishment.
  trampoline: {
    returnsAfterSec: 0,
    affordances: {
      // (It goes higher: `trampolineJumpEffort` times a jump.)
      jump: (g) => ({
        drives: { boredom: -g.world.trampolineFun, distress: -g.world.trampolineCalm, pain: g.world.trampolineSore, fear: g.world.trampolineScare },
        effortTimes: g.world.trampolineJumpEffort,
        onIt: true,
        // (NP: what paid well sticks. Its fun wears thin half as fast as other things'.)
        wears: g.world.trampolineWears,
        note: 'bounced on the trampoline (whee!)',
      }),
      push: (g) => ({ effortTimes: g.world.heavyPushEffort, note: 'pushed the trampoline (it did not move)' }),
      hit: { physical: 'none', note: 'boinged the trampoline' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'chewed the trampoline (yuck)' }),
    },
  },
  // The player's hand. Seeing it is a little company (see `tickHand` in sim.ts); touching it, a bit more. Only while
  // the pet is lonely: below `handComfortAbove` the hand eases nothing, so it earns no pull on a pet that isn't.
  hand: {
    returnsAfterSec: 0,
    affordances: {
      // (Twelfth pass: your hand calms its fears too, at any level.)
      come: (g) => ({ drives: { loneliness: -g.world.handNearRelief, fear: -g.world.handNearRelief }, floors: { loneliness: g.world.handComfortAbove }, note: 'came to your hand' }),
      // (Thirteenth pass: touching it eases upset a little, at any level.)
      push: (g) => ({ drives: { loneliness: -g.world.handTouchRelief, fear: -g.world.handTouchRelief, distress: -g.world.handCalm }, floors: { loneliness: g.world.handComfortAbove }, note: 'nuzzled your hand' }),
      hit: (g) => ({ drives: { loneliness: -g.world.handTouchRelief, fear: -g.world.handTouchRelief, distress: -g.world.handCalm }, floors: { loneliness: g.world.handComfortAbove }, note: 'pawed at your hand' }),
      eat: { note: 'nibbled your fingers' },
    },
    extras: (g) => [
      `seeing it: loneliness −${g.world.handSeePerSec} a second while it looks at it; only while loneliness is above ${g.world.handComfortAbove}`,
      'it calms its fears too, the same amounts as loneliness, at any level (twelfth pass)',
    ],
  },
  // The floating platform (eleventh pass; the ninth pass had a low one). Climbing up is fun and calming, and a little
  // scary. Up there it sees the whole room (see `visibility` in sim.ts), and it may fall off (see `tickPerch`).
  platform: {
    returnsAfterSec: 0,
    affordances: {
      climb: (g) => ({
        drives: { boredom: -g.world.climbFun, distress: -g.world.climbCalm, fear: g.world.climbScare },
        physical: 'climb',
        note: 'climbed up onto the floating platform',
      }),
      push: (g) => ({ effortTimes: g.world.heavyPushEffort, note: 'pushed the platform (it did not budge)' }),
      hit: { physical: 'none', note: 'thumped the platform' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'chewed the platform (yuck)' }),
      // (HT, Rob 11/29: the leaf, soft. Up on it, and only there (canDo), it rests like the stool's sit and bounces gently
      // like the bed. It is up there already, so not `onIt`.)
      rest: (g) => sitOn(g, SOFTS.platform!.rest!, 'rested on the leaf'),
      jump: (g) => bounceOn(g, SOFTS.platform!.bounce!, false, 'bounced on the leaf'),
    },
    extras: (g) => [
      'HT: it is the leaf now, and soft: a fall onto it doesn\'t hurt, and bouncing on it never makes it sore',
      `up there: it can rest (tiredness −${SOFTS.platform!.rest!.perSec(g)} a second above ${g.world.restPaysAbove}, a little boring) and bounce gently, as on the bed; it can't sleep up there`,
      'up there: it sees the whole room, far things as well as near ones',
      `up there: boredom −${g.world.platformFunPerSec} a second, for as long as it stays`,
      'you can put things on it (drag them onto it); it can only reach them from up there',
      `within ${g.world.edgeNear} steps of an end, and only there, it may fall (the high shelf too): about ${Math.round(g.world.fallChancePerSec * 60 * 10) / 10} times a minute keeping still, ${g.world.fallBusyTimes} times as often bouncing, pushing or hitting; a fall: soreness +${g.world.fallHurt}, fear +${g.world.fallScare}, upset +${g.world.fallUpset}`,
    ],
  },
  // A bowl of soup (eleventh pass): less filling than the apple, but a comfort. It empties when eaten (or knocked
  // over). Since H1 the cauldron fills it, hot or cold, when it stands beside it (the refill button is debug only), and
  // what eating it does depends on how hot it is (TE17: `soupByWarmth` in things/affordance.ts).
  soup: {
    returnsAfterSec: 0,
    affordances: {
      // Twelfth pass: medicine too. The best thing for soreness, it calms fear, and it speeds recovery from a low state.
      // (H1, TE17: this is the hot soup, the soup it always was, and since H1 it eases boredom too. Tepid and cold soup
      // are worked out from it, by the bowl's temperature: `soupByWarmth` in things/affordance.ts.)
      eat: (g) => ({
        drives: { hunger: -g.world.soupFill, distress: -g.world.soupCalm, pain: -g.world.soupHeal, fear: -g.world.soupSoothe, boredom: -g.heat.soupHotFun },
        sleepy: g.world.soupSleepy,
        mends: g.world.soupMends,
        ifNoRelief: { distress: g.world.soupAche },
        worthwhileAbove: g.world.soupWorthAbove,
        physical: 'empty',
        note: 'ate the hot soup (warm and cosy)',
      }),
      push: { physical: 'nudge', note: 'nudged the bowl' },
      hit: (g) => ({ drives: { distress: g.world.soupSpill }, physical: 'empty', note: 'knocked the bowl over (soup everywhere)' }),
    },
    // Its smell stands in for a sense of smell for now: a full bowl catches the eye a little (and a lot just after you fill it).
    senses: { aroma: (g) => ({ pull: g.world.soupSmellDrawsEye }) },
    extras: (g) => [
      `how hot it is: hot (steam rises from it) as above; the only one that heals; tepid (it shows nothing), it fills and upset −${g.heat.soupPlainCalm}; cold (frost on it), as tepid, and boredom +${g.heat.soupColdBored}, tiredness −${g.heat.soupColdRefresh}`,
      `eaten hot, it warms its body by ${g.heat.foodWarms} of how far past the middle the soup is (cold soup cools it as much, tepid does neither); in the room it drifts toward the air where it stands, the gap halving every ${g.heat.foodHalfLifeSec} s (hot to tepid in about 2 minutes, unless it stands by a fire)`,
      `the cauldron fills it, when it stands empty within ${g.heat.fillRange} steps of it, or while you hold it there (${g.heat.heldFillSec} s, and a full bowl is swapped for fresh): hot from a hot pot, tepid from one left alone, cold from one the fan has chilled`,
    ],
  },
  'empty bowl': {
    returnsAfterSec: 0,
    affordances: {
      eat: { note: 'licked the empty bowl' },
      push: { physical: 'nudge', note: 'nudged the empty bowl' },
      hit: { physical: 'nudge', note: 'knocked the empty bowl' },
    },
  },
  // The jambox (twelfth pass): a music speaker. Pushing or hitting it presses it, and it plays for a minute (see
  // `tickMusic` in sim.ts for what the music does, by how far away it is). Pressing it is a little fun at once.
  jambox: {
    returnsAfterSec: 0,
    affordances: {
      push: (g) => ({ drives: { boredom: -g.world.jamStartFun }, physical: 'play', note: 'pressed the jambox and music came on' }),
      hit: (g) => ({ drives: { boredom: -g.world.jamStartFun }, physical: 'play', note: 'bopped the jambox and music came on' }),
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'chewed the jambox (yuck)' }),
    },
    extras: jamboxExtras,
  },
  'playing jambox': {
    returnsAfterSec: 0,
    affordances: {
      // Turning it off earns no fun, so it isn't rewarded for it (default, 11/20).
      push: { physical: 'play', note: 'pressed the jambox and turned it off' },
      hit: { physical: 'play', note: 'bopped the jambox and turned it off' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'chewed the jambox (yuck)' }),
    },
    // The music: what it does to its feelings, by how far away it is, is `tickMusic` in sim.ts.
    senses: { sound: (g) => ({ pull: g.world.musicDrawsEye, keepsAwake: g.world.jamNearRange }) },
  },
  // The plant (thirteenth pass, Rob): mostly something to look at. It grows (see `tickPlant` in sim.ts), and the bigger it
  // is, the more looking at it calms it and keeps it company. A pot is heavy: it can't pick it up; pushing nudges it.
  plant: {
    returnsAfterSec: 0,
    affordances: {
      look: (g, state) => ({
        drivesPerSec: { distress: -g.world.plantLookCalmPerSec * plantShare(g, state ?? 'bud'), loneliness: -g.world.plantLookCompanyPerSec * plantShare(g, state ?? 'bud') },
        note: 'looked at the plant',
      }),
      push: { physical: 'nudge', note: 'nudged the plant pot' },
      hit: { physical: 'nudge', note: 'knocked the plant pot' },
      // Bitten before it flowers: leafy and bitter, like biting a toy. The plant isn't harmed.
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'bit the plant (leafy and bitter, yuck)' }),
    },
    extras: plantExtras,
  },
  // In flower (a different sight to the brain, so it can learn to eat the flower and not bite the sprout).
  'plant in flower': {
    returnsAfterSec: 0,
    affordances: {
      look: (g) => ({
        drivesPerSec: { distress: -g.world.plantLookCalmPerSec, loneliness: -g.world.plantLookCompanyPerSec },
        note: 'looked at the flower',
      }),
      push: { physical: 'nudge', note: 'nudged the plant pot' },
      hit: { physical: 'nudge', note: 'knocked the plant pot' },
      // Eating the flower: medicine while it is low, bitter while it is well (see `flowerBite` in sim.ts).
      eat: { physical: 'flower', note: 'ate the flower' },
    },
    senses: { colour: (g) => g.world.flowerDrawsEye },
    extras: (g) => [
      `eat the flower while it is in a low state: each feeling it is low in −${g.world.flowerBite} at once, then −${g.world.flowerCurePerSec} a second for ${g.world.flowerCureSec} s, no lower than ${g.world.flowerCureFloor} (quietly)`,
      `eat it while it is well: bitter, upset +${g.world.flowerBitter}`,
      slowCureLine(g),
      'either way the plant is cut back to a sprout and grows again (any fruit still on it goes too)',
    ],
  },
  // The glass urn of water (thirteenth pass, Rob): drinking is eating it. It holds a few drinks; the fountain fills it
  // (H2a). H2b (TE18): this is tepid water, which only fills (and calms a little); cold water also eases tiredness and
  // warm water tires it a little, by the urn's warmth (`waterByWarmth` in things/affordance.ts). It eased tiredness
  // `waterRefresh` at any warmth until H2b: cold water keeps that.
  water: {
    returnsAfterSec: 0,
    affordances: {
      eat: (g) => waterDrink(g),
      push: { physical: 'nudge', note: 'nudged the urn' },
      // Knocked over, it spills it all, with no upset: it's only water.
      hit: { physical: 'spill', note: 'knocked the urn over (water everywhere)' },
    },
    extras: (g) => [
      `it holds ${g.world.urnDrinks} drinks; a drink or watering the plant uses one; empty, it stays empty until you put it beside the fountain, or hold it there (${g.heat.heldFillSec} s, and a full one gone warm is swapped for fresh)`,
      'thrown, it spills where it lands',
      `put down within reach of the plant (${g.body.reach} steps), by it or by you, it waters the plant: it grows ${g.world.plantWaterTimes} times as fast for ${g.world.plantWaterSec / 60} minutes`,
      `how warm it is: tepid (it shows nothing), as above; cold (frost on it), tiredness −${g.world.waterRefresh} too; warm (steam rises from it), tiredness +${g.heat.waterWarmTires}`,
      `the fountain's water is cold; in the urn it drifts toward the air where it stands, the gap halving every ${g.heat.foodHalfLifeSec} s, so by the lit torch or the lit cauldron it warms (and in the ice box it cools)`,
    ],
  },
  'empty urn': {
    returnsAfterSec: 0,
    affordances: {
      eat: { note: 'licked the empty urn' },
      push: { physical: 'nudge', note: 'nudged the empty urn' },
      hit: { physical: 'nudge', note: 'knocked the empty urn' },
    },
  },
  // The other critter (C1a, MC2): one thing it can look at, come to, nuzzle or swat, and follow (coming to it while it
  // moves). Meeting it is company, like your hand, only while lonely, for both of them; it also raises each one's affinity
  // for the other (see `social` in sim.ts). A swat or a nip shoves it and hurts and frightens it, and it likes the one
  // that did it less. It can't be picked up.
  critter: {
    returnsAfterSec: 0,
    affordances: {
      come: (g) => ({ drives: { loneliness: -g.social.comeRelief }, floors: { loneliness: g.social.comfortAbove }, physical: 'meet', note: 'came to the other critter' }),
      push: (g) => ({ drives: { loneliness: -g.social.nuzzleRelief }, floors: { loneliness: g.social.comfortAbove }, physical: 'nuzzle', note: 'nuzzled the other critter' }),
      hit: { physical: 'swat', note: 'swatted the other critter' },
      eat: { physical: 'swat', note: 'nipped the other critter' },
    },
    extras: (g) => [
      `close by (within ${g.social.closeRange} steps) its affinity for the other rises only ${g.social.closePerSec} a second, of what is left to 1; coming to it adds ${g.social.comeRise} of what is left, a nuzzle ${g.social.meetRise}, and playing or resting side by side ${g.social.sideBySidePerSec} a second; the other taking what it was going for takes ${g.social.takenDrop} off, a push ${g.social.pushDrop}, a swat or nip ${g.social.hitDrop}`,
      `company wears thin: after ${g.social.companyLastsSec / 60} minutes close by (times 1 + ${g.social.likedLasts} × its liking) its loneliness builds up again and the other draws its eye less, until it goes off on its own; the other's moving catches its eye less each time it sees it set off`,
      `one it likes less than a stranger (under ${g.social.avoidBelow}) it walks away from when it comes close, pushes away only while upset (${Math.round(g.social.pushUpsetAbove * 100)}%), and never nuzzles; liked or not, it swats or nips only while very upset (${Math.round(g.social.swatUpsetAbove * 100)}%); jealous when the other takes what it was going for (upset ${g.social.jealousUpset} times how little it likes it)`,
      `standing nearer than ${g.social.spaceApart} steps, it eases away ${g.social.spacePerSec} steps a second`,
      `apart, a high affinity fades back to ${g.social.affinityStart} by half every ${g.social.apartHalfLifeSec / 60} minutes`,
      `a stranger (affinity under ${g.social.strangerBelow}) close by scares it, up to ${g.social.strangerFearPerSec} a second, to no more than ${g.social.strangerFearMax}`,
      // (EM: no longer a share by how much it likes the other: close by, none of the build-up lands, liked or not.)
      companyOf('buildUpCancelled', COMPANY_GIVEN.buildUpCancelled) >= 1
        ? `close by (within ${g.social.closeRange} steps), its loneliness does not build up at all, liked or not; a pat, a voice, a visit or a nuzzle still ease it`
        : `close by, ${Math.round(companyOf('buildUpCancelled', COMPANY_GIVEN.buildUpCancelled) * 100)}% of its loneliness's build-up is cancelled, liked or not (Rob's setting)`,
      g.social.swatHurt || g.social.swatScare
        ? `a swat or a nip shoves the other ${g.social.swatShove} steps, and makes it sore ${g.social.swatHurt} and scared ${g.social.swatScare}`
        : `a swat or a nip shoves the other ${g.social.swatShove} steps and wakes it, but doesn't hurt or scare it (for now)`,
    ],
  },
  // The torch (H1, TE7): a flaming stick, on a wall spot to start with. Rob lights it with its button; nothing else does.
  // Unlit, it is a stick: it can be nudged where it stands on the floor or a shelf. It can never be picked up (a critter
  // never carries it), and on a wall spot it is out of reach.
  torch: {
    returnsAfterSec: 0,
    affordances: {
      push: { physical: 'nudge', note: 'nudged the torch' },
      hit: { physical: 'nudge', note: 'knocked the torch' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'bit the torch (sooty, yuck)' }),
    },
    extras: (g) => [
      'Rob lights it with its button (and puts it out); it can go on either wall spot, the floor or a shelf: only Rob moves it',
      `lit, it lights a candle or the cauldron's fire that comes within ${g.heat.lightsWithin} steps of it along the room, and keeps the cauldron's fire at full while it is that close`,
    ],
  },
  // Lit: light and heat in a small area, more than the candle (less light than the lava lamp). It burns more than the
  // candle when touched, so within reach it is a harder lesson; up on a wall spot it can't be touched at all.
  'lit torch': {
    returnsAfterSec: 0,
    affordances: {
      push: (g) => ({ drives: { pain: g.heat.torchBurn }, note: 'touched the lit torch (ow, hot!)' }),
      hit: (g) => ({ drives: { pain: g.heat.torchBurn }, note: 'swatted the lit torch (ow, hot!)' }),
      eat: (g) => ({ drives: { pain: g.heat.torchBurn }, note: 'bit the lit torch (ow, hot!)' }),
    },
    senses: {
      light: (g) => ({ glow: g.heat.torchGlow, range: g.heat.torchLightRange, lights: g.heat.torchLightPull, restShare: g.heat.torchSleepShare, widens: g.heat.torchSight }),
      heat: (g) => ({ strength: g.heat.torchHeat, range: g.heat.torchRange }),
    },
  },
  // The cauldron (H1, TE8): a big pot over a fire, on the floor. It can't be eaten from directly: it fills a soup bowl
  // standing beside it (it never runs out), with cold soup while it is unlit. It is heavy (Rob can drag it).
  cauldron: {
    returnsAfterSec: 0,
    affordances: {
      push: (g) => ({ effortTimes: g.world.heavyPushEffort, note: 'pushed the cauldron (it did not move)' }),
      hit: { physical: 'none', note: 'thumped the cauldron (bong)' },
      eat: { note: 'licked the rim of the cauldron (it can\'t reach the soup)' },
    },
    extras: (g) => [
      `it fills an empty soup bowl within ${g.heat.fillRange} steps of it ${g.heat.fillSec} s after the bowl gets there, and never runs out: the soup is as warm as the pot (hot from a hot pot, tepid from one left alone, cold from one the fan has chilled)`,
      `hold the bowl over it and it fills in ${g.heat.heldFillSec} s; a full bowl is swapped for fresh`,
      `its fire is lit by the lit torch coming within ${g.heat.lightsWithin} steps of it along the room, and burns ${g.heat.cauldronBurnSec / 60} minutes on its own, then goes out; the lit torch kept that close keeps it at full; where there is a fire ring, lifted off it the fire goes out, and off it the torch can't light it`,
      `a pour from the watering can puts its fire out, and so does the turning fan's wind within ${rangeOf('fan', 'wind', g.world.fanBlowRange)} steps`,
      `the pot heats to full in ${g.heat.cauldronHeatSec} s while lit, and the turning fan within ${g.heat.fanChillsWithin} steps chills it to its coldest as fast; left alone it goes back to tepid, the gap halving every ${g.heat.cauldronCoolHalfSec} s (hot for about ${Math.round(Math.log2((g.heat.hotSoup - g.heat.roomAir) / Math.max(1e-6, g.heat.bandHigh - g.heat.roomAir)) * g.heat.cauldronCoolHalfSec / 60)} minutes, then tepid for good)`,
      `the fire under it warms the air (up to +${g.heat.cauldronHeat} within ${g.heat.cauldronRange} steps) by how much fire is left: all of it fresh, ${Math.round(g.heat.fireEmbers * 100)}% as embers; a critter by it warms faster than the air alone would warm it, so one at the ring's edge goes hot within a minute`,
      `once the fire is out, only the pot's leftover warmth warms the air, at ${Math.round(g.heat.potWarmShare * 100)}% of the fire's; a pot the fan has chilled cools it by all of its cold; a cooling pot shows glowing embers under it and less steam`,
    ],
  },
  // Lit: less heat than the torch, and it burns more than the candle or the torch.
  'lit cauldron': {
    returnsAfterSec: 0,
    affordances: {
      push: (g) => ({ drives: { pain: g.heat.cauldronBurn }, note: 'touched the hot cauldron (ow, hot!)' }),
      hit: (g) => ({ drives: { pain: g.heat.cauldronBurn }, note: 'swatted the hot cauldron (ow, hot!)' }),
      eat: (g) => ({ drives: { pain: g.heat.cauldronBurn }, note: 'tried to drink from the hot cauldron (ow, hot!)' }),
    },
    senses: { heat: (g) => ({ strength: g.heat.cauldronHeat, range: g.heat.cauldronRange }) },
  },
  // H2a (11/21, Rob: things come from somewhere). The bread box: pressed (pushed or hit) while no loaf is out, a loaf
  // comes out beside it, and the press is a little fun; pressed while one is out, even half eaten, it clunks and gives
  // nothing, and a press that paid before and pays nothing now is a let-down (the mind's disappointment). It looks the
  // same either way: it can't see inside, only whether a loaf is out. See things/bread.ts.
  'bread box': {
    returnsAfterSec: 0,
    affordances: {
      push: (g, state) => (state === 'given' ? { physical: 'clunk', note: 'pressed the bread box (clunk: nothing came out)' } : { drives: { boredom: -g.world.breadboxFun }, physical: 'dispense', note: 'pressed the bread box and a loaf came out' }),
      hit: (g, state) => (state === 'given' ? { physical: 'clunk', note: 'whacked the bread box (clunk: nothing came out)' } : { drives: { boredom: -g.world.breadboxFun }, physical: 'dispense', note: 'whacked the bread box and a loaf came out' }),
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'bit the bread box (yuck)' }),
    },
    extras: (g) => [
      `a press (you press its button, or it pushes or hits it) while no loaf is out: a loaf comes out ${g.world.breadOutSide} steps beside it and catches its eye (+${g.world.fillCatch}, fading)`,
      'only one loaf out at a time, even a half-eaten one (one kept in the ice box doesn\'t count): pressed while a loaf is out, it clunks and gives nothing',
      'a loaf is three bites; the last bite finishes it, and the box is ready again',
    ],
  },
  // The fountain (H2a, Rob's W3): water that spills and splashes, always on. It fills the urn put by it. Watching it eases
  // boredom, like the lava lamp; its sound makes it a little sleepy, like the candle's glow (things/fountain.ts). It is
  // heavy: pushing it does nothing, and it can't drink from it (the urn is for that).
  fountain: {
    returnsAfterSec: 0,
    affordances: {
      look: (g) => ({ drivesPerSec: { boredom: -g.world.fountainLookPerSec }, note: 'watched the fountain' }),
      push: (g) => ({ effortTimes: g.world.heavyPushEffort, note: 'pushed the fountain (it did not move)' }),
      hit: { physical: 'none', note: 'splashed the fountain' },
      // (GF, Rob 11/29: "critter can drink from it"; "the fountain never loses liquid"; "drinking from the fountain cools
      // the critter down a little". A drink of its own cold water, always: the urn's water numbers, and its cold
      // cools it, effects.ts. It never runs dry.)
      // (Rob, 11/29, after playing GF: "halve the fountain number". Its drink eases hunger half as much as the urn's.)
      // (FW, Rob 11/30: "Yes, take it off". It no longer eases tiredness: in his room a critter drank about once a minute
      // from it, never ran dry, and never slept in two hours. The urn's cold water still refreshes.)
      eat: (g) => {
        const d = waterDrink(g);
        return { ...d, drives: { ...d.drives, hunger: -g.world.waterFill * FOUNTAIN_FILL_TIMES }, note: FOUNTAIN_DRINK };
      },
    },
    senses: {
      moves: 'its water spills and splashes',
      // (Its sound keeps it awake nowhere: Rob's default, it doesn't stop sleep. H3, Rob 11/22: near it, it sleeps more
      // easily.)
      sound: (g) => ({ pull: g.world.fountainSoundPull, keepsAwake: 0, lulls: rangeOf('fountain', 'lull', g.world.fountainLullRange) }),
      // (Its splashing and its sound are small: they catch the eye as far as its sound reaches. From anywhere, an always
      // moving thing pulled its eyes across the whole room, and teaching took 13.3 s, 45 of 330 lessons failing.)
      within: (g) => g.world.fountainSoundRange,
    },
    extras: (g) => [
      `put the water urn within ${g.world.fountainFillRange} steps of it (you, or it puts it down there): it fills with cold water, from empty to full in about ${g.world.fountainFillSec} s; the water is tepid about 2 minutes later`,
      `within ${g.world.fountainSoundRange} steps, awake, its sound makes it a little sleepy: tiredness +${g.world.fountainDrowsyPerSec} a second (not unpleasant), less as it gets used to it (one more go every ${g.world.fountainUsedEverySec} s it hears it)`,
      'it can\'t be switched off (for now)',
    ],
  },
  // GF step B (Rob, 11/28: "a loud thing that draws critters' attention, like any other loud thing"). Hit, it rings: a
  // loud sound (core/loud.ts) every critter in reach hears, the one hitting it very close; a little fun for it, worn thin
  // like any toy's. Heavy: a push does nothing. Nothing makes a critter come to it.
  gong: {
    returnsAfterSec: 0,
    affordances: {
      hit: { drives: { boredom: -GONG_FUN }, physical: 'ring', note: 'banged the gong (bong!)' },
      push: (g) => ({ effortTimes: g.world.heavyPushEffort, note: 'pushed the gong (it did not move)' }),
    },
    extras: () => [
      `hit (by it) or rung (its button), it rings: heard ${GONG_LOUD.reach} steps off; within ${GONG_LOUD.close} scared +${GONG_LOUD.fright} and a sleeper wakes; nearer, tiredness eases up to ${GONG_LOUD.perk} and it catches the eye; less each time, as it gets used to it`,
      `a second ring within ${GONG_LOUD.againSec} s adds nothing`,
    ],
  },
  // HT (Rob, 11/29; research/ht-hearth-toys.md): the mushroom stool, soft (core/soft.ts). A small bed that can't be slept
  // on: a sit (rest) when tired, a little boring, and a bounce, fun and calming, the bed's effort, never sore. Light: you
  // drag it, a push nudges it.
  stool: {
    returnsAfterSec: 0,
    affordances: {
      rest: (g) => sitOn(g, SOFTS.stool!.rest!, 'sat on the stool'),
      jump: (g) => bounceOn(g, SOFTS.stool!.bounce!, true, 'bounced on the stool (boing)'),
      push: { physical: 'nudge', note: 'nudged the stool' },
      hit: { physical: 'none', note: 'thumped the stool' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'nibbled the stool (spongy, yuck)' }),
    },
    extras: (g) => [
      `sitting on it: tiredness −${SOFTS.stool!.rest!.perSec(g)} a second above ${g.world.restPaysAbove}, boredom +${g.world.restBoredPerSec} a second; it can't fall asleep on it: to sleep, it gets down`,
      `bouncing on it: boredom −${SOFTS.stool!.bounce!.fun(g)}, upset −${SOFTS.stool!.bounce!.calm(g)}, as tiring as a bounce on the bed; soft: never sore, and a fall onto it doesn't hurt`,
    ],
  },
  // HT: the potting bench in the Garden, a seat: a critter rests on its free end like the stool's sit; wood, so no bounce
  // and not soft. The pots stay on it. Heavy: a push does nothing, and it stays where it is.
  bench: {
    returnsAfterSec: 0,
    affordances: {
      rest: (g) => sitOn(g, SEATS.bench!, 'sat on the bench'),
      push: (g) => ({ effortTimes: g.world.heavyPushEffort, note: 'pushed the bench (it did not move)' }),
      hit: { physical: 'none', note: 'thumped the bench' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'chewed the bench (woody, yuck)' }),
    },
    extras: (g) => [`sitting on its free end: tiredness −${SEATS.bench!.perSec(g)} a second above ${g.world.restPaysAbove}, boredom +${g.world.restBoredPerSec} a second; no sleeping on it, and no bounce (it's wood)`],
  },
  // HT: a candle lantern, out: a squat jar with a candle in it. Harmless: nudged, carried, set down or hung on a hook.
  lantern: {
    returnsAfterSec: 0,
    affordances: {
      push: { physical: 'nudge', note: 'nudged the lantern' },
      hit: { physical: 'nudge', note: 'knocked the lantern' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'bit the lantern (glass, yuck)' }),
    },
    extras: (g) => [
      `it lights when a lit torch, a lit candle or another lit candle lantern comes within ${g.heat.lightsWithin} steps; in a paw or your hand too, behind its glass`,
      'it hangs on any free lantern hook (by your hand; a critter, at a hook it reaches)',
    ],
  },
  // HT: a candle lantern, lit: the lit candle's light (its waking close by, its soothing glow farther off, a wider view),
  // but the flame is behind glass, so touching it never burns, and it can be carried lit. Hit, it goes out.
  'lit lantern': {
    returnsAfterSec: 0,
    affordances: {
      push: { physical: 'nudge', note: 'nudged the lit lantern (warm glass)' },
      hit: { physical: 'snuff', note: 'knocked the lit lantern (the flame went out)' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'bit the lit lantern (glass, yuck)' }),
    },
    senses: { light: (g) => candleLight(g) },
    extras: (g) => [
      `its glow is the lit candle's: from ${g.world.candleWakesWithin} to ${g.world.candleLightRange} steps it soothes (a second, quietly: tiredness −${g.world.candleRestPerSec}, fear −${g.world.candleGlowBravePerSec}, upset −${g.world.candleGlowCalmPerSec}); within ${g.world.candleWakesWithin} it keeps it awake and perks it up (tiredness −${g.world.candlePerkPerSec} a second)`,
      'the flame is behind glass: touching it never burns',
      `it lights an unlit candle or candle lantern within ${g.heat.lightsWithin} steps; hit, the fan's wind or a pour puts it out`,
    ],
  },
  // HT: a starfly jar, empty: a tall corked jar, carried and hung like a lantern. No light of its own.
  jar: {
    returnsAfterSec: 0,
    affordances: {
      push: { physical: 'nudge', note: 'nudged the jar' },
      hit: { physical: 'nudge', note: 'knocked the jar' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'bit the jar (glass, yuck)' }),
    },
    extras: () => ['empty, it is a plain corked jar; it hangs on any free lantern hook', 'at night (pass HT, slice 5) a starfly can be put in it, and it glows until day'],
  },
  // HT: a starfly jar with a starfly in it (slice 5 puts one in, only at night): a soft light that eases fear close by and
  // widens the view a little. It never keeps a critter awake and never burns.
  'glowing jar': {
    returnsAfterSec: 0,
    affordances: {
      push: { physical: 'nudge', note: 'nudged the glowing jar' },
      hit: { physical: 'nudge', note: 'knocked the glowing jar' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'bit the glowing jar (glass, yuck)' }),
    },
    senses: { light: (g) => jarLight(g) },
    extras: () => [`within ${JAR_LIGHT.range} steps its glow eases fear −${JAR_LIGHT.fearPerSec} a second; it never keeps it awake, and never burns`],
  },
  // The ice box (H3, Rob 11/22: the basket of H2a and the ice box are one thing). A box that keeps things, switched on
  // or off. What is in it can't be seen or smelled, and the critter can't open it (Rob, 11/22: his alone): only you put
  // things in and take them out (things/icebox.ts). On, it cools what is in it; off, it only keeps things.
  'ice box': {
    returnsAfterSec: 0,
    affordances: {
      push: { physical: 'nudge', note: 'nudged the ice box' },
      hit: { physical: 'nudge', note: 'knocked the ice box' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, yuck: true, note: 'chewed the ice box (yuck)' }),
    },
    // (HC, Rob 11/23: on, it gives off a little cold. Off, none: `heatOf` in heat.ts.)
    senses: { heat: (g) => ({ strength: -g.heat.iceboxChill, range: g.heat.iceboxChillRange }) },
    extras: (g) => [
      `it holds ${g.world.iceboxHolds} things: drag a small thing (or the soup bowl) onto it to put it in; each thing in it has its own button that takes it out`,
      `switched on, it cools what is in it: soup and water in it are cold in about ${Math.round(g.heat.iceboxHalfLifeSec * 1.8)} s, and a kept fruit neither ripens nor spoils; it cools the air a little too (−${g.heat.iceboxChill} within ${g.heat.iceboxChillRange} steps)`,
      'a loaf kept in it isn\'t out in the room, so the bread box can make another',
      'switched off, it only keeps things: what is in it goes to the warmth of the room, and kept fruit ripens as on the floor',
      'what is in it is out of its sight and out of reach, and can\'t be smelled; it can\'t open it',
    ],
  },
  // The fan bot (H3, Rob's TE11): an orb with two propellers, in the air and out of every critter's reach. Still, it is
  // something to look at and no more. Its button cycles it off, on (turning where it hangs) and flying (things/fan.ts).
  'fan bot': {
    returnsAfterSec: 0,
    affordances: {},
    extras: () => ['it hangs in the air, out of its reach: you press its button (off, on, flying) and drag it where you like', 'off, its propellers are still, and it does nothing'],
  },
  // The fan bot turning (H3): on where it hangs, or flying slowly to the end of the room and back. It cools the air below
  // it, and blows out a lit candle, the lit torch or the cauldron's fire it comes over (the cauldron's since GF, Rob 11/29:
  // "the fire can be doused by water or air").
  'turning fan bot': {
    returnsAfterSec: 0,
    affordances: {},
    senses: {
      moves: 'its propellers turn',
      heat: (g) => ({ strength: -g.heat.fanCold, range: g.heat.fanRange }),
    },
    extras: (g) => [
      `on, it cools the air below it; flying, it goes ${g.world.fanSpeed} steps a second to the end of the room and back`,
      `it blows out a lit candle, the lit torch or the cauldron's fire within ${rangeOf('fan', 'wind', g.world.fanBlowRange)} steps along the room`,
      'a feverish critter under it cools down faster',
    ],
  },
  // The plant's fruit (H2b, Rob's TE14): it falls from the plant ripe, and eaten fills more than a whole loaf. It can be
  // carried, thrown and put in the ice box. Left on the floor it goes overripe, then is gone.
  fruit: {
    returnsAfterSec: 0,
    affordances: {
      eat: (g) => ({
        drives: { hunger: -g.world.fruitFill, distress: -g.world.fruitCalm },
        ifNoRelief: { distress: g.world.tummyAche },
        worthwhileAbove: 0.2,
        physical: 'finish',
        note: 'ate the fruit',
      }),
      push: { physical: 'nudge', note: 'nudged the fruit' },
      hit: { physical: 'nudge', note: 'knocked the fruit' },
      throw: (g) => ({ drives: { boredom: -g.world.appleThrowFun }, physical: 'throw', note: 'threw the fruit' }),
    },
    // (X1: it shows. Round and smooth, with a leaf on its stalk: its colour catches the eye, as the flower's does.)
    senses: { colour: (g) => g.world.fruitDrawsEye },
    extras: (g) => [
      slowCureLine(g),
      `it grows on the plant after the flower and falls beside the pot (${g.world.fruitFallSide} steps); there are two, one after the other`,
      `on the floor it is ripe for ${g.world.fruitRipeSec / 60} minutes, then overripe for ${g.world.fruitRotSec / 60} minutes, then rotten for ${g.world.fruitRottenSec / 60}, then gone; nothing brings it back but the plant`,
    ],
  },
  // A leaf pulled off the plant (TE): for tea. Raw it is a nibble.
  leaf: {
    returnsAfterSec: 0,
    affordances: {
      eat: (g) => ({ drives: { hunger: -g.world.leafFill }, physical: 'finish', note: 'nibbled the leaf' }),
      push: { physical: 'nudge', note: 'nudged the leaf' },
      hit: { physical: 'nudge', note: 'knocked the leaf' },
    },
    extras: (g) => [
      `you pull it off the plant, once it is leafy (tap the plant, then the leaf's button): up to ${ROOMS.full.things.filter((t) => t.kind === 'leaf').length} at a time; one used up grows back in ${g.world.leafGrowsSec / 60} minutes; it doesn't go bad`,
      teaLine(g),
    ],
  },
  // The flower picked off the plant (TE): eaten, it is what it was on the plant.
  'picked flower': {
    returnsAfterSec: 0,
    affordances: {
      eat: { physical: 'flower', note: 'ate the picked flower' },
      push: { physical: 'nudge', note: 'nudged the flower' },
      hit: { physical: 'nudge', note: 'knocked the flower' },
    },
    senses: { colour: (g) => g.world.flowerDrawsEye },
    extras: (g) => [
      'you pick it off the plant in flower (tap the plant, then the flower\'s button): the plant is spent, and buds again; any fruit on it falls',
      `eaten, as on the plant: while low, each feeling it is low in −${g.world.flowerBite} at once and its own cure; while well, bitter, upset +${g.world.flowerBitter}`,
      slowCureLine(g),
      teaLine(g),
    ],
  },
  // The urn with tea in it (TE). Hot or tepid this; cold, `waterByWarmth` in things/affordance.ts.
  tea: {
    returnsAfterSec: 0,
    affordances: {
      eat: (g) => ({
        drives: { hunger: -g.world.waterFill, distress: -g.world.teaCalm, pain: -g.world.teaSore, fear: -g.world.waterSoothe, boredom: -g.world.teaFun },
        ifNoRelief: { distress: g.world.soupAche },
        worthwhileAbove: g.world.soupWorthAbove,
        mends: g.world.teaMends,
        physical: 'drink',
        note: 'drank the tea (soothing)',
      }),
      push: { physical: 'nudge', note: 'nudged the urn' },
      hit: { physical: 'spill', note: 'knocked the urn over (tea everywhere)' },
    },
    extras: (g) => [
      `cold (frost on it: the ice box, or the fan): soreness −${g.world.teaColdSore}, upset −${g.world.teaColdCalm}, boredom −${g.world.teaColdFun}; hot (steam) or tepid, as above; hot and cold move its body as soup does`,
      slowCureLine(g),
      'it stays tea until it is drunk or spilled: the fountain adds nothing to it, and it doesn\'t water the plant',
    ],
  },
  // Overripe (H2b): wrinkled and dark, with flies over it and a stink line (by shape, X2), and it smells, so it catches the
  // eye. A different sight from the ripe fruit, so it can learn "no" for this one and still eat the other. Eaten, it fills
  // less and brings on a fever (SK3: core/fever.ts), which shows only later: nothing tells it at the time.
  'overripe fruit': {
    returnsAfterSec: 0,
    affordances: {
      eat: (g) => ({
        drives: { hunger: -g.world.overripeFill },
        ifNoRelief: { distress: g.world.tummyAche },
        worthwhileAbove: 0.2,
        physical: 'finish',
        sickens: 'fever',
        note: 'ate the overripe fruit',
      }),
      push: { physical: 'nudge', note: 'nudged the overripe fruit' },
      hit: { physical: 'nudge', note: 'knocked the overripe fruit' },
      throw: (g) => ({ drives: { boredom: -g.world.appleThrowFun }, physical: 'throw', note: 'threw the overripe fruit' }),
    },
    senses: { aroma: (g) => ({ pull: g.world.overripeSmell }) },
    extras: (g) => [
      `eaten, it brings on a fever: for about ${Math.round(g.sick.fever.lastsSec / 60)} minutes its body warms, sore and tired climb ${g.sick.fever.climbs.pain} times as fast and it aches a little; rest helps, a fire makes it last longer`,
      `left alone, it rots after ${g.world.fruitRotSec / 60} minutes and is gone ${g.world.fruitRottenSec / 60} minutes later`,
    ],
  },
  ...GARDEN_CLASS_DEFS,
};

/** The loaf's states, whole to its last bite (H2a). The apple has none. */
export const LOAF_STATES = ['whole', 'bitten', 'last bite'] as const;

/** Is this food a loaf of bread (H2a)? The loaf has its bites left as its state; the apple has no state. */
export function isLoaf(state: string | undefined): boolean {
  return !!state && (LOAF_STATES as readonly string[]).includes(state);
}

/**
 * What a verb does to the loaf (H2a, Rob's TE13): a bite is a third of the apple (hunger, and the apple's small calm), and
 * eases tiredness too; eaten when it isn't hungry, the apple's tummy ache. Its notes are its own, so the dashboard can
 * count the bread and the apple apart.
 */
function loafAffordance(g: Genome, verb: 'eat' | 'push' | 'hit' | 'throw'): Affordance {
  if (verb === 'eat') {
    return {
      drives: { hunger: -g.world.breadBiteFill, tiredness: -g.world.breadBiteRest, distress: -g.world.appleCalm / 3 },
      ifNoRelief: { distress: g.world.tummyAche },
      // (The apple's "really hungry" line, a third of it for a third of the meal.)
      worthwhileAbove: 0.2 / 3,
      physical: 'bite',
      note: 'ate a bite of the bread',
    };
  }
  if (verb === 'throw') return { drives: { boredom: -g.world.appleThrowFun }, physical: 'throw', note: 'threw the bread' };
  return { physical: 'nudge', note: verb === 'push' ? 'nudged the bread' : 'knocked the bread' };
}

/** Every way of popping the jack is the one pop, to get used to. */
export const JACK_POP = 'the jack popping';
/** The squeak is one sound however it comes, to get used to. */
export const DOLL_SQUEAK = 'the doll squeaking';

/** "the fright 75% as much each time, forgotten by half every 90 s" (the mind's one rule, for a card). */
function usedLine(g: Genome): string {
  return `${Math.round(g.mind.getsUsed * 100)}% as much each time (the fright and the fun; not the company), forgotten by half every ${g.mind.forgetHalfLifeSec} s`;
}

/** How tea is made (TE), for a card. */
function teaLine(g: Genome): string {
  return `put down within ${g.world.teaRange} steps of the urn while its water is hot (by you, or it), it is used up and the water is tea`;
}

/** The plant's slow cure (FD), for a card. */
function slowCureLine(g: Genome): string {
  const w = g.world;
  return `eaten, at any temperature, it heals every ailment a little for ${w.plantCureSec} s: each feeling −${w.plantCurePerSec} a second, no lower than ${w.plantCureFloor} (quietly), each low state ${Math.round(w.plantCureMends * w.plantCureSec * 100)}% nearer its end, and a fever passes ${w.plantCureFeverTimes} times as fast`;
}

function plantExtras(g: Genome): string[] {
  const w = g.world;
  const steps = PLANT_STAGES.slice(1).map((st, i) => `${st} after ${Math.round((plantStageSec(g, i) / 60) * 100) / 100} min more`).join(', ');
  return [
    `it grows while the game is open: from a sprout, ${steps} (about ${Math.round(plantFlowerMin(g))} minutes in all)`,
    `under a window it grows ${w.plantWindowTimes} times as fast; watered, ${w.plantWaterTimes} times as fast for ${w.plantWaterSec / 60} minutes; both, ${w.plantWindowTimes * w.plantWaterTimes} times`,
    `looking at it, by stage (${PLANT_STAGES.join(', ')}): upset ${PLANT_STAGES.map((st) => `−${Math.round(w.plantLookCalmPerSec * plantShare(g, st) * 1000) / 1000}`).join(', ')} a second; loneliness ${PLANT_STAGES.map((st) => `−${Math.round(w.plantLookCompanyPerSec * plantShare(g, st) * 1000) / 1000}`).join(', ')}`,
    'a pot is heavy: it can\'t pick it up, but you can drag it',
    `after the flower (H2b): a fruit after ${(w.fruitStageSec[0] / 60).toFixed(1)} min, a second ${(w.fruitStageSec[1] / 60).toFixed(1)} min later, one falls after ${(w.fruitStageSec[2] / 60).toFixed(1)} min more and the other ${(w.fruitStageSec[3] / 60).toFixed(1)} min after that, and the flower goes; ${(w.fruitStageSec[4] / 60).toFixed(1)} min later it is a bud again. It grows only by day (always day, until day and night)`,
  ];
}

function jamboxExtras(g: Genome): string[] {
  const w = g.world;
  return [
    `a press (by you, or it pushes or hits it) turns it on, and it plays for ${w.jamSec} s; a press while it plays turns it off (no fun for the pet from that); starting catches its eye (+${w.musicCatch}, fading)`,
    `while it plays, ${g.body.reach} to ${w.jamNearRange} steps away: tiredness −${w.jamTiredPerSec}, boredom −${w.jamBoredPerSec}, upset −${w.jamUpsetPerSec} a second; farther away less, and nothing out of sight`,
    `closer than ${g.body.reach} steps it is too loud: fear +${w.jamLoudFearPerSec} a second, and none of the good`,
    `played more than ${w.jamTooMuchSec} s of the last ten minutes, music bores and upsets it instead, until it has had a rest from it`,
  ];
}

/** What a thing in a given state looks like to the pet. */
export interface KindDef {
  /** The state it starts in, and the states it can be in. Empty for things with no state. */
  states: string[];
  classFor: (state: string) => ClassName;
  /** Not in the room until something brings it in (the player's hand). */
  away?: boolean;
}

export const KIND_DEFS: Record<KindName, KindDef> = {
  food: { states: [], classFor: () => 'food' },
  ball: { states: [], classFor: () => 'ball' },
  bed: { states: [], classFor: () => 'bed' },
  candle: { states: ['out', 'lit'], classFor: (state) => (state === 'lit' ? 'lit candle' : 'candle') },
  jack: { states: ['shut', 'open'], classFor: (state) => (state === 'open' ? 'open jack' : 'jack') },
  doll: { states: [], classFor: () => 'doll' },
  lamp: { states: ['off', 'on'], classFor: (state) => (state === 'on' ? 'glowing lamp' : 'lamp') },
  trampoline: { states: [], classFor: () => 'trampoline' },
  hand: { states: [], classFor: () => 'hand', away: true },
  platform: { states: [], classFor: () => 'platform' },
  soup: { states: ['full', 'empty'], classFor: (state) => (state === 'empty' ? 'empty bowl' : 'soup') },
  jambox: { states: ['off', 'playing'], classFor: (state) => (state === 'playing' ? 'playing jambox' : 'jambox') },
  // (H2b: and after the flower, its fruit stages; in flower while the flower is out.)
  plant: { states: [...PLANT_STAGES, ...FRUIT_STAGES], classFor: (state) => (inFlower(state) ? 'plant in flower' : 'plant') },
  // (TE: and tea.)
  urn: { states: ['full', 'empty', 'tea'], classFor: (state) => (state === 'empty' ? 'empty urn' : state === 'tea' ? 'tea' : 'water') },
  leaf: { states: [], classFor: () => 'leaf', away: true },
  flower: { states: [], classFor: () => 'picked flower', away: true },
  // (C1a: the other critter, as each critter sees it. Never one of the room's things: see others.ts.)
  critter: { states: [], classFor: () => 'critter', away: true },
  // (H1.)
  torch: { states: ['out', 'lit'], classFor: (state) => (state === 'lit' ? 'lit torch' : 'torch') },
  cauldron: { states: ['out', 'lit'], classFor: (state) => (state === 'lit' ? 'lit cauldron' : 'cauldron') },
  // H2a. The loaf, by its bites left ('food' to the critter in every state); the bread box, 'ready' with no loaf out and
  // 'given' while one is (it looks the same both ways; 'given' first, since a new room has a loaf out, and 'ready' last, so
  // its card shows a press that pays); the fountain; the ice box.
  bread: { states: [...LOAF_STATES], classFor: () => 'food' },
  breadbox: { states: ['given', 'ready'], classFor: () => 'bread box' },
  fountain: { states: [], classFor: () => 'fountain' },
  // (H3: the ice box, off or on. It looks the same to the critter either way: it can't see inside or feel it cool.)
  icebox: { states: ['off', 'on'], classFor: () => 'ice box' },
  // (H3: the fan bot, off, on where it hangs, or flying.)
  fan: { states: ['off', 'on', 'flying'], classFor: (state) => (state === 'off' ? 'fan bot' : 'turning fan bot') },
  // H2b: the plant's fruit, away until the plant drops it; ripe, then overripe (a different sight to it).
  // (GF step C: rotten is overripe to a critter: the same sight, the same fever.)
  fruit: { states: ['ripe', 'overripe', 'rotten'], classFor: (state) => (state === 'overripe' || state === 'rotten' ? 'overripe fruit' : 'fruit'), away: true },
  // GA (core/living/): the plants, by their phases (the tomato plant looks one way to it; the dayflower in flower another);
  // a tomato by its ripeness; the dayflower's picked flower and seed head; a seed. Each pool starts away, in the Hearth only.
  tomatoplant: { states: ['sprout', 'bush', 'flowering', 'fruiting'], classFor: () => 'tomato plant', away: true },
  tomato: { states: ['unripe', 'ripe', 'overripe', 'rotten'], classFor: (state) => (state === 'ripe' ? 'tomato' : state === 'overripe' || state === 'rotten' ? 'overripe tomato' : 'unripe tomato'), away: true },
  dayflower: { states: ['sprout', 'stalk', 'bud', 'flower', 'seed head', 'withers', 'spent'], classFor: (state) => (state === 'flower' ? 'dayflower in flower' : 'dayflower'), away: true },
  bloom: { states: [], classFor: () => 'dayflower bloom', away: true },
  seedhead: { states: [], classFor: () => 'seed head', away: true },
  seed: { states: [], classFor: () => 'seed', away: true },
  // (The watering can, empty or full; the basket; a pot, empty or with a dayflower in it.)
  can: { states: ['empty', 'full'], classFor: () => 'watering can' },
  basket: { states: [], classFor: () => 'garden basket' },
  // (HT slice 2: or a rose.)
  pot: { states: ['empty', 'flower', 'rose'], classFor: (state) => (state === 'flower' ? 'potted dayflower' : state === 'rose' ? 'potted rose' : 'flower pot') },
  // GB: the goldfish and the shuffle bug, young or grown ('pair': a grown fish with another in the bowl; 'dead': lying still
  // before it fades, LF5); an egg (a fish's or a bug's); the mound, whole or flattened (RP8).
  goldfish: { states: ['young', 'adult', 'pair', 'dead'], classFor: () => 'goldfish', away: true },
  // (GF: 'rock', playing rock: curled up, still, hard to bite. Its phase, young or grown, is its life's.)
  shufflebug: { states: ['young', 'adult', 'dead', 'rock'], classFor: () => 'shuffle bug', away: true },
  egg: { states: [], classFor: () => 'egg', away: true },
  mound: { states: ['whole', 'flat'], classFor: () => 'mound' },
  // GF: the fence's gate, open, shut or locked (a locked gate looks shut to it: the latch is up out of sight).
  gate: { states: ['open', 'shut', 'locked'], classFor: (state) => (state === 'open' ? 'gate' : 'shut gate') },
  // GF step B: the gong, one look (it rings, but doesn't look different to it: the ring is a sound, core/loud.ts).
  gong: { states: [], classFor: () => 'gong' },
  // HT: the stool and the bench (seats), the candle lanterns (out or lit) and the starfly jars (empty, or with a starfly
  // in it: slice 5).
  stool: { states: [], classFor: () => 'stool' },
  bench: { states: [], classFor: () => 'bench' },
  lantern: { states: ['out', 'lit'], classFor: (state) => (state === 'lit' ? 'lit lantern' : 'lantern') },
  jar: { states: ['empty', 'starfly'], classFor: (state) => (state === 'starfly' ? 'glowing jar' : 'jar') },
  // HT slice 2 (core/living/): the sweet melon's vine and its melon (small, whole, cracked open, overripe and rotten alike);
  // the apple tree and its apples by ripeness; the rose bush, in bud or in bloom; a picked rose, fresh or wilted.
  melonvine: { states: ['sprout', 'vine', 'fruiting'], classFor: () => 'melon vine', away: true },
  melon: { states: ['unripe', 'ripe', 'cracked', 'overripe', 'rotten'], classFor: (state) => (state === 'unripe' ? 'small melon' : state === 'ripe' ? 'melon' : state === 'cracked' ? 'cracked melon' : 'overripe melon'), away: true },
  appletree: { states: ['tree'], classFor: () => 'apple tree', away: true },
  apple: { states: ['unripe', 'ripe', 'overripe', 'rotten'], classFor: (state) => (state === 'ripe' ? 'apple' : state === 'overripe' || state === 'rotten' ? 'overripe apple' : 'unripe apple'), away: true },
  rosebush: { states: ['buds', 'bloom'], classFor: (state) => (state === 'bloom' ? 'rose bush in bloom' : 'rose bush'), away: true },
  rose: { states: ['', 'wilted'], classFor: (state) => (state === 'wilted' ? 'wilted rose' : 'rose'), away: true },
  // HT slice 3 (core/living/): the corn stalk and its cob; the brassica (in leaf or with a head and leaves on it, bare of
  // leaves, in flower) and its head; the datulip (sprout and bud, then a closed tulip by day and an open trumpet at night).
  cornstalk: { states: ['sprout', 'stalk', 'tall'], classFor: () => 'corn stalk', away: true },
  cob: { states: ['ripe'], classFor: () => 'corn cob', away: true },
  brassica: { states: ['sprout', 'leaves', 'head', 'bare', 'flowering'], classFor: (state) => (state === 'flowering' ? 'brassica in flower' : state === 'leaves' || state === 'head' ? 'brassica' : 'bare brassica'), away: true },
  brassicahead: { states: [], classFor: () => 'brassica head', away: true },
  datulip: { states: ['sprout', 'bud', 'grown', 'closed', 'open'], classFor: (state) => (state === 'open' ? 'open datulip' : state === 'grown' || state === 'closed' ? 'datulip' : 'datulip bud'), away: true },
  // HT slice 4 (core/living/fliers.ts): the hive; the spotted bee and the humming warb (in their home by day, asleep there
  // at night, hovering to sip, flying, dead); the honey jar (with honey in it, or empty); the warb feeder (empty, food in
  // it turning, nectar).
  hive: { states: [], classFor: () => 'beehive' },
  bee: { states: ['home', 'flying', 'sipping', 'asleep', 'young', 'adult', 'dead'], classFor: () => 'spotted bee', away: true },
  warb: { states: ['home', 'flying', 'sipping', 'asleep', 'young', 'adult', 'dead'], classFor: () => 'humming warb', away: true },
  honeyjar: { states: ['empty', 'honey'], classFor: (state) => (state === 'honey' ? 'honey jar' : 'empty honey jar') },
  feeder: { states: ['empty', 'food', 'nectar'], classFor: () => 'warb feeder' },
  // HT slice 5 (core/living/starflies.ts): the starfly, resting still in the apple tree or flying (held too), lit at night;
  // dead (it can't be hurt yet, but the frame has it).
  starfly: { states: ['resting', 'flying', 'resting lit', 'flying lit', 'young', 'adult', 'dead'], classFor: () => 'starfly', away: true },
};

export function classIndexFor(kind: KindName, state: string): number {
  return (CLASSES as readonly string[]).indexOf(KIND_DEFS[kind].classFor(state));
}

export interface RoomDef {
  /** How wide it is, in room units. Walls at ROOM_MARGIN from each end. */
  width: number;
  /** Where a newborn starts. */
  petX: number;
  /** The play mat the ball stays on (its raised edges bounce a rolling thing back). `NO_MAT` in a room with none. */
  mat: [number, number];
  /**
   * The windows, from where to where along the wall (thirteenth pass: part of the room, so the plant can grow under
   * one). Before, the page drew them where it liked; they are at the places it drew them.
   */
  windows: [number, number][];
  /**
   * `on`: the level it starts on, when it isn't the floor (H1: the torch on the first wall spot; H2a: the basket, now the
   * ice box, on the low shelf; H3: the lamp and the jambox on the high shelf, the fan bot in the air). `away`: it starts
   * out of the room (H3: the spare loaves), as a kind that is always away does (the fruit). `lit`: it starts lit (GF: the
   * Hearth's cauldron, its fire full, things/fire.ts).
   */
  things: { kind: KindName; x: number; z?: number; on?: number; away?: boolean; lit?: boolean }[];
  /**
   * The stretch of the room it lives in: its width before R1. What was reckoned as a share of the room's width still is
   * a share of this, so the full room getting wider changed none of it: how far it sees from the floor (`sightShare` of
   * it each side), how far off it still hears the music, and which side of the first a newcomer arrives on (its middle).
   */
  livedSpan: number;
  /** The room's structure (R1): where the stoop, the ladder and the shelves start out. None in the classic room. */
  structure?: Structure;
  /** The wall spots (R1), along the wall, at `WALL_SPOT_HEIGHT`: empty for now; H1's torch goes on one. */
  wallSpots?: number[];
  /**
   * How deep the floor is, in room units (RR, the roaming room): 0 at the back wall, this at the front, walls at
   * `ROOM_MARGIN` from each. Missing in a room with no depth (the classic and the full room): there nothing has a depth,
   * and how far apart two things are is how far apart they are along the room, as it always was.
   *
   * In a room with depth: a thing's `z` and the newborn's `petZ` say how deep each starts; `matZ` is the play mat's
   * stretch into the room; `structureZ` is how deep each piece of the structure is (a shelf runs along the room at that
   * depth; the wall spots are on the back wall, at depth 0); `windows` are on the back wall and `sideWindows` on an end
   * wall, from where to where into the room.
   */
  depth?: number;
  petZ?: number;
  matZ?: [number, number];
  structureZ?: Structure;
  sideWindows?: { wall: 'left' | 'right'; z: [number, number] }[];
  /**
   * HH: where each wall spot is, in a room that says so: its depth and how high it holds a thing (the Hearth's torch on its
   * standing stone: its iron post at the fire ring from HH to GF step C, on the front-right stone again since GF). Missing, a wall spot is on the back wall, at depth 0 and `WALL_SPOT_HEIGHT`, as before.
   */
  wallSpotsAt?: { z: number; height: number }[];
  /**
   * HH: the room's up-high level as a floor with an area, in place of a high shelf (the Hearth's bedroom deck): a ring
   * piece round (cx, cz), angles `from` to `to` (degrees, core/hearth.ts), radii `r0` to `r1`, its top `y0` high. A thing
   * or a critter on it has `on` (`perch`) `HIGH_SHELF`, and its own `x` and `z` on the area. Missing in every other room.
   */
  highFloor?: { cx: number; cz: number } & Arc;
  /**
   * HH: the ramp between the ground and the high floor (`highFloor`), in place of the ladder: walked, not climbed
   * (core/ramp.ts). The structure's `ladder` is its foot. Missing in every other room.
   */
  ramp?: RampDef;
  /**
   * HH: solid ground pieces a critter on the ground walks round and a dropped thing never lands inside (core/solids.ts):
   * part of the room, not things. Missing, there are none.
   */
  solids?: readonly Solid[];
  /** HH6: which place the room is, its zones, its roof and its exits (core/zones.ts). Missing, it is no place. */
  place?: PlaceDef;
  /**
   * HH: a slide, one way down from the high floor to the ground (core/hearth.ts `SlideDef`): its top on the high floor's
   * edge, its foot on open floor. Missing in every other room.
   */
  slide?: SlideDef;
  /**
   * GA: low fences a critter can't step over, only go through by a gap in them (the Hearth's fence, its gate open since the
   * Garden: core/fences.ts). GF: a gap with a gate (`gate` the thing's kind) is open only while the gate is: fences.ts
   * `fencesOf`. Shuffle bugs keep to them too since GF (no more climbing); fliers will fly over. Missing, there are none.
   */
  fences?: readonly Fence[];
  /**
   * GF: this room's own size for a kind's footprint, where it differs from `FOOTPRINTS` (the Hearth's fountain is three
   * times as wide as the Room's). Missing: `FOOTPRINTS` for every kind.
   */
  footprints?: Partial<Record<KindName, { along: number; deep: number; top?: number; box?: boolean }>>;
  /**
   * HT: the lantern hooks (core/hearth.ts `HOOKS`): where a candle lantern or a starfly jar hangs, each its own level
   * (`HOOK - i`), at its spot and its hang point's height. Missing, there are none.
   */
  hooks?: readonly { id: string; x: number; z: number; y: number }[];
}

/**
 * The room's structure (R1, Rob's "platforms, stoops, ladders, shelving"): where the middle of each piece is along the
 * room. Rob can drag each one. They are part of the room, not things: the critter doesn't see them as anything, it only
 * walks up, climbs and reaches through them, so the brain has no new inputs.
 */
export interface Structure {
  stoop: number;
  ladder: number;
  lowShelf: number;
  highShelf: number;
}
export type PieceName = keyof Structure;
export const PIECES: readonly PieceName[] = ['stoop', 'ladder', 'lowShelf', 'highShelf'];

/** How wide each piece is on each side of its middle, and how high its top is above the floor (room units). */
export const PIECE_DEFS: Record<PieceName, { half: number; height: number; name: string }> = {
  // A low step: it walks up it without climbing. What stands on it stands a little higher; nothing else changes.
  stoop: { half: 10, height: 2.5, name: 'stoop' },
  // Up to the high shelf, when it stands at the shelf (under it, or within `LADDER_LEAN` of either end).
  ladder: { half: 2, height: 22, name: 'ladder' },
  // Things put on it can be reached from the floor. The critter can't stand on it.
  lowShelf: { half: 9, height: 9, name: 'low shelf' },
  // Out of reach from the floor, unless the ladder stands at it. The critter can climb up to it and walk along it.
  // (FL: 26 wide, was 20: room to stand clear of both ends. It is as long as the wall beside it and the platform allow.)
  highShelf: { half: 13, height: 22, name: 'high shelf' },
};

/**
 * Where a thing or a critter is: a spot along the room (`x`) and a level, the surface it is on (R1). A thing's `on`
 * and a critter's `perch` are one of these, or the id of the floating platform it is on (the platform is one kind of
 * high surface, and a thing in the room). The stoop is part of the floor: on it, a thing or a critter stands a little
 * higher, and that is all.
 */
export const FLOOR = -1;
export const HIGH_SHELF = -2;
export const LOW_SHELF = -3;
/** Only a critter: on the ladder, between the floor and the high shelf (`pet.ladder` says which way it is going). */
export const LADDER = -4;
/** The ladder reaches the high shelf when it stands under it, or this far beyond either end. */
export const LADDER_LEAN = 4;
/**
 * HH: sliding down a room's slide (`RoomDef.slide`). The critter is on the ladder's level (`LADDER`) with `pet.ladder`
 * this, its `x` and `z` on the slide's middle line and `up` the slide's height there (the 3D page poses it by these).
 */
export const SLIDING = -2;
/**
 * HH: how bored a critter up on the high floor has to be to go down by the slide, not the ramp, when it goes down (to get
 * down, or to a thing on the ground). Boredom is 0 to 1.
 */
export const SLIDE_FROM_BOREDOM = 0.25;
/** HH: how many times its walking speed it slides down. */
export const SLIDE_SPEED_TIMES = 2.5;
/** How high the wall spots are (R1, room units). */
export const WALL_SPOT_HEIGHT = 30;
/**
 * The wall spots as levels (H1): a thing's `on` is `WALL_SPOT - i` for the room's wall spot i (-5 the first, -6 the
 * second). Only the torch goes on one, and there it is out of every critter's reach.
 */
export const WALL_SPOT = -5;
/** How far a wall spot's bracket holds a thing each side of its middle. */
export const WALL_SPOT_HALF = 2;
/**
 * The air (H3): the fan bot's level, and only the fan bot's. It hangs at `AIR_HEIGHT`, anywhere along the room, out of
 * every critter's reach. (Below the wall spots' ids, which run from -5 to -12.)
 */
export const AIR = -13;
export const AIR_HEIGHT = 24;
/**
 * HT: the lantern hooks as levels: a thing's `on` is `HOOK - i` for the room's hook i (`RoomDef.hooks`: -14 the first, up
 * to eight). Only a candle lantern or a starfly jar hangs on one (`canHang`), one to a hook.
 */
export const HOOK = -14;
/** Which of the room's hooks a level is (0, 1, ...), or -1 if it isn't one. */
export function hookIndex(on: number): number {
  return on <= HOOK && on > HOOK - 8 ? HOOK - on : -1;
}
/** HT: can this kind hang on a lantern hook? The candle lantern and the starfly jar. */
export function canHang(kind: KindName): boolean {
  return kind === 'lantern' || kind === 'jar';
}
/** Which of the room's wall spots a level is (0, 1), or -1 if it isn't one. */
export function wallSpotIndex(on: number): number {
  return on <= WALL_SPOT && on > WALL_SPOT - 8 ? WALL_SPOT - on : -1;
}
/** Can this kind go on a wall spot? Only the torch (H1). */
export function canGoOnWall(kind: KindName): boolean {
  return kind === 'torch';
}
/** How high the floating platform's top is, in room units: where the page has always drawn it (165 pixels). */
export const PLATFORM_HEIGHT = 165 / 8.6;

/**
 * What is in each room, and where. The classic room is the first three things, at the places they always had.
 * The full room is the page's. In the tenth pass it became 1.7 times as wide (Rob: "cluttered"), with things spread
 * out about twice as far apart:
 * the sleeping corner (bed, doll) at the left, the lamp, the food, the play mat with the ball in the middle, then the
 * candle, the jack-in-the-box and the trampoline. The candle stands well away from the doll (the ninth pass found a doll
 * beside the candle drew burned pets back to the flame).
 */
/** HH: how far round past the ramp's foot (degrees) its band starts being solid: the foot is where a critter steps on. */
export const RAMP_FOOT_CLEAR = 4;

/** A room's `mat` when it has none (HH, the Hearth since Rob's second play): ends the wrong way round, so no spot is on it. */
export const NO_MAT: [number, number] = [0, -1];

/**
 * GF step C: the Hearth's platform is the 10th thing in its list, so its id is 9 (ids are places in the list, sim.ts
 * `createSim`): the lamp and the jambox stand on it (`on`, a platform's surface id is its own). gfc.test.ts checks it.
 */
export const HEARTH_PLATFORM = 9;

export const ROOMS: Record<RoomName, RoomDef> = {
  classic: {
    width: 100,
    petX: 36,
    mat: [32, 60],
    windows: [[42, 58]],
    livedSpan: 100,
    things: [
      { kind: 'food', x: 14 },
      { kind: 'ball', x: 50 },
      { kind: 'bed', x: 86 },
    ],
  },
  // (Eleventh pass: 190 wide, with the soup beside the apple and the floating platform between the mat and the candle.
  // Twelfth: 205, with the jambox in a music corner at the right end, past the trampoline. Thirteenth: 230, with the
  // water urn beside the soup and the plant between it and the mat; everything from the mat on moved 25 to the right.
  // The windows stay where they were drawn, so the middle one is over the mat now and the plant a short drag from it.)
  // R1: 340, one wider room (Rob's RL1, on its default). Everything stays where it was. The new stretch past the jambox
  // has the stoop, the low shelf, the ladder and the high shelf, with floor between them for H1 and H2's things (the
  // cauldron under the second wall spot, the bread box on the stoop, the fountain, the ice box on a shelf). The first wall
  // spot is between the candle and the jack, where H1's torch can light the candle.
  // H3 (Rob, 11/22): the room laid out like a house, in areas, left to right in the order Rob picked: the bedroom (the
  // bed, the candle), the lounge (the fountain, the plant under the first window, the torch on its wall spot), the hearth
  // (the urn, the soup, the cauldron under the second wall spot, the bread box on the stoop, the ice box on the low shelf)
  // and the play area (the trampoline, the jack-in-the-box, the mat with the ball, the doll, the floating platform with
  // nothing on it, and the high shelf with the lava lamp and the jambox, the ladder against it). The fan bot hangs in the
  // air between the hearth and the play area. The lamp and the jambox, which keep it awake, are furthest from the bed;
  // the fountain, which helps it sleep, is by it. The windows stay where they were drawn. (Before H3 the full room ran
  // bed, doll, lamp, urn, plant, mat, platform, candle, jack, trampoline, jambox, soup, cauldron, bread box, ice box,
  // fountain: see git, R1 to H2b.)
  full: {
    width: 340,
    petX: 255,
    mat: [240, 270],
    windows: [[42, 58], [116, 133], [191, 205]],
    livedSpan: 230,
    structure: { stoop: 155, lowShelf: 180, ladder: 309, highShelf: 322 },
    wallSpots: [85, 130],
    things: [
      // (The first loaf starts out beside the bread box; the other three are away, for when Rob keeps loaves in the ice
      // box: H3. A loaf kept there isn't out, so the box can make another.)
      { kind: 'bread', x: 168 },
      { kind: 'ball', x: 255 },
      { kind: 'bed', x: 20 },
      { kind: 'candle', x: 6 },
      { kind: 'jack', x: 228 },
      { kind: 'doll', x: 285 },
      { kind: 'lamp', x: 315, on: HIGH_SHELF },
      { kind: 'trampoline', x: 210 },
      // The player's hand: away until the pointer is over the room.
      { kind: 'hand', x: 255 },
      { kind: 'platform', x: 292 },
      // (Beside the cauldron, which fills it.)
      { kind: 'soup', x: 116 },
      { kind: 'jambox', x: 329, on: HIGH_SHELF },
      { kind: 'plant', x: 54 },
      { kind: 'urn', x: 98 },
      // The torch on the lounge's wall spot, unlit; the cauldron under the hearth's.
      { kind: 'torch', x: 85, on: -5 },
      { kind: 'cauldron', x: 130 },
      { kind: 'breadbox', x: 155 },
      { kind: 'fountain', x: 38 },
      { kind: 'icebox', x: 180, on: LOW_SHELF },
      // The plant's fruit, away until it drops them beside its pot: two on the plant and three more, so it fruits on
      // while Rob keeps some in the ice box (H3).
      { kind: 'fruit', x: 54 },
      { kind: 'fruit', x: 54 },
      { kind: 'fruit', x: 54 },
      { kind: 'fruit', x: 54 },
      { kind: 'fruit', x: 54 },
      // (TE: three leaves and the flower, away on the plant until pulled.)
      { kind: 'leaf', x: 54 },
      { kind: 'leaf', x: 54 },
      { kind: 'leaf', x: 54 },
      { kind: 'flower', x: 54 },
      { kind: 'bread', x: 155, away: true },
      { kind: 'bread', x: 155, away: true },
      { kind: 'bread', x: 155, away: true },
      { kind: 'fan', x: 200, on: AIR },
    ],
  },
  // RR, the roaming room (Rob, 11/27: "everything feels like it's on a conveyor belt, a straight line"): the full room's
  // things over a floor nearer square, 180 along by 120 deep, from the floor plan he agreed ("floor plan is great. move
  // the jambox to the lounge area"). Four areas with open floor between them, where the pair starts:
  //   back left, the bed area: the bed and the candle (18 steps off: beyond where it keeps the bed awake, inside its glow);
  //   back right, the kitchen: the torch on the first wall spot, the cauldron under the second (8 deep: a lit torch on the second wall
  //     spot, at depth 0, is inside `lightsWithin` of it), the soup by the cauldron (inside `fillRange`), the urn, the bread box on the stoop, the ice box on the low shelf on the back wall;
  //   front left, the lounge: the fountain at its back edge (inside `fountainLullRange` of the bed, as in the full room),
  //     the plant under the end wall's window, the floating platform, and the jambox at the front edge (Rob's change:
  //     far beyond `jamNearRange` of the bed, so the bed can be slept in while it plays);
  //   front right, the play area: the mat and the ball, the trampoline, the jack-in-the-box, the doll (as far from the
  //     candle as the room allows: the ninth pass), the fan bot in the air, and the high shelf with its ladder and the
  //     lava lamp, corner to corner from the bed.
  // It sees as far as in the full room (`livedSpan` 230: about 115 steps), which from the middle is nearly all of it.
  // Not measured: how fast feelings build was tuned to the full room's walking times, and this room is quicker to cross.
  roam: {
    width: 180,
    depth: 120,
    petX: 88,
    petZ: 54,
    mat: [108, 146],
    matZ: [62, 90],
    windows: [[72, 90]],
    sideWindows: [{ wall: 'left', z: [75, 93] }],
    livedSpan: 230,
    structure: { stoop: 166, lowShelf: 166, ladder: 147, highShelf: 160 },
    structureZ: { stoop: 34, lowShelf: 4, ladder: 108, highShelf: 104 },
    wallSpots: [112, 148],
    things: [
      { kind: 'bread', x: 153, z: 34 },
      { kind: 'ball', x: 127, z: 76 },
      { kind: 'bed', x: 26, z: 26 },
      { kind: 'candle', x: 10, z: 18 },
      { kind: 'jack', x: 96, z: 100 },
      { kind: 'doll', x: 122, z: 106 },
      { kind: 'lamp', x: 166, z: 104, on: HIGH_SHELF },
      { kind: 'trampoline', x: 162, z: 72 },
      { kind: 'hand', x: 88, z: 54 },
      { kind: 'platform', x: 56, z: 86 },
      { kind: 'soup', x: 137, z: 13 },
      { kind: 'jambox', x: 36, z: 108 },
      { kind: 'plant', x: 14, z: 84 },
      { kind: 'urn', x: 120, z: 24 },
      { kind: 'torch', x: 112, z: 0, on: -5 },
      { kind: 'cauldron', x: 148, z: 8 },
      { kind: 'breadbox', x: 166, z: 34 },
      { kind: 'fountain', x: 28, z: 50 },
      { kind: 'icebox', x: 166, z: 4, on: LOW_SHELF },
      { kind: 'fruit', x: 14, z: 84 },
      { kind: 'fruit', x: 14, z: 84 },
      { kind: 'fruit', x: 14, z: 84 },
      { kind: 'fruit', x: 14, z: 84 },
      { kind: 'fruit', x: 14, z: 84 },
      { kind: 'leaf', x: 14, z: 84 },
      { kind: 'leaf', x: 14, z: 84 },
      { kind: 'leaf', x: 14, z: 84 },
      { kind: 'flower', x: 14, z: 84 },
      { kind: 'bread', x: 166, z: 34, away: true },
      { kind: 'bread', x: 166, z: 34, away: true },
      { kind: 'bread', x: 166, z: 34, away: true },
      { kind: 'fan', x: 130, z: 96, on: AIR },
    ],
  },
  // HH, the Hearth (Rob, 11/28: the fire-ring courtyard, "the hollow back", "a fence and gate"): the roaming room's
  // successor, 252 along by 168 deep (1.4 times the roaming room each way: Rob, 11/28, "cramped"), laid out round the fire as core/hearth.ts says (the mock-up draws today's
  // things where this list puts them). The fire ring and the cauldron at the middle, its fire lit (GF), the torch on
  // the front-right standing stone (GF, Rob 11/29: carried to the cauldron lit, it lights its fire) and the soup beside it (within `fillRange`); the pantry on the ground at
  // the right (the urn, the bread box on the stoop, the ice box on the low shelf, and the fountain, the kitchen's water);
  // the playroom on the ground under the bedroom deck (the ball, the trampoline, the jack-in-the-box, the doll, and the
  // jambox and the lava lamp at its right end, far from the bed so it can sleep); the bedroom deck at 40 (28 until Rob's second play)
  // round the tree, the up-high level, with the bed by the top of the ramp and the candle near enough to glow on it, not
  // to keep it awake. The pair starts on the open courtyard floor in front of the fire. No windows: a plant grows under
  // open sky. The ramp (`ramp`) climbs the left side; the structure's `ladder` is its foot and its `highShelf` the deck's
  // middle (the Hearth has no ladder and no high shelf: the deck takes the shelf's place, `highFloor`).
  // Moved from the mock-up's first spots (HH steps 2 and 3): the torch (on the 40 degree stone there, 64 from the
  // cauldron), the soup (30 from it there), the fountain (in the Garden there, out of reach); and the bed with the candle,
  // the jambox and the lava lamp (step 3): with the bed at the deck's far end and the fountain under it, a hungry critter
  // went to and fro between the two by the long ramp, and starved (left alone 8 of 30 died, roam 1). By the ramp's top,
  // with the fountain out in the pantry, the deck is a short trip. The fountain no longer lulls the bed.
  // GA (11/28): the Hearth takes in the Garden behind its fence: 319 deep (was 168), the gate open (`fences`), the Garden's
  // zones open to the sky and its beds soil (core/garden.ts), and its living things and things, each pool away until
  // needed (core/living/). Nothing the critters had before moved.
  hearth: {
    width: 252,
    depth: PLACE.depth,
    petX: COURT.cx,
    petZ: COURT.cz + 20,
    // (No play mat: Rob, 11/28, "remove the play rug. no longer needed". The ball rolls free, off the walls and solids.)
    mat: NO_MAT,
    windows: [],
    // (It sees as far across the Hearth as it does across the roaming room: 230 there, 1.4 times that here.)
    livedSpan: 320,
    structure: { stoop: 189, lowShelf: 199, ladder: rampFoot(DECKS.ramp1).x, highShelf: COURT.cx },
    structureZ: { stoop: 113, lowShelf: 80, ladder: rampFoot(DECKS.ramp1).z, highShelf: polar(270, (DECKS.bed.r0 + DECKS.bed.r1) / 2).z },
    // (GF, Rob 11/29: the torch's wall spot is the top of the front-right standing stone, hearth.ts `TORCH_STONE`.)
    wallSpots: [torchSpot().x],
    wallSpotsAt: [{ z: torchSpot().z, height: TORCH_STONE.high }],
    highFloor: { cx: COURT.cx, cz: COURT.cz, ...DECKS.bed },
    ramp: { cx: COURT.cx, cz: COURT.cz, arcs: [DECKS.ramp1, DECKS.landing, DECKS.ramp2] },
    slide: SLIDE,
    solids: [
      // The fire ring round the cauldron (the cauldron's own footprint is inside it). (GF: the torch's iron post is gone.)
      { shape: 'round', x: COURT.cx, z: COURT.cz, r: COURT.fire, holds: ['cauldron'] },
      // The tree's trunk, on the ground and up through the deck.
      { shape: 'round', x: TREE.x, z: TREE.z, r: TREE.trunk, high: true },
      // The standing stones in the courtyard's corners (the one at the back stands beyond the back wall).
      ...STONES.map((st) => ({ shape: 'round' as const, ...stoneSpot(st), r: STONE_HALF })).filter((st) => st.z >= 0),
      // The ramp's band, too low to walk under: from just past its foot, where a critter steps on, to the deck.
      { shape: 'band', cx: COURT.cx, cz: COURT.cz, from: DECKS.ramp1.from + RAMP_FOOT_CLEAR, to: DECKS.ramp1.to, r0: DECKS.ramp1.r0, r1: DECKS.ramp1.r1 },
      { shape: 'band', cx: COURT.cx, cz: COURT.cz, from: DECKS.landing.from, to: DECKS.landing.to, r0: DECKS.landing.r0, r1: DECKS.landing.r1 },
      { shape: 'band', cx: COURT.cx, cz: COURT.cz, from: DECKS.ramp2.from, to: DECKS.ramp2.to, r0: DECKS.ramp2.r0, r1: DECKS.ramp2.r1 },
      // The whimsy that stands up on the ground, where it is drawn: the stool, the gong, the fishbowl's stump, the rain
      // barrel and the pulley's post (the cellar hatch is flush with the paving: walked over).
      ...whimsySolids().map((w) => ({ shape: 'round' as const, ...w })),
      // The slide's low end, too low to walk under (higher up the chute, critters walk under it).
      ...slideSolids(SLIDE).map((w) => ({ shape: 'round' as const, ...w })),
    ],
    place: {
      id: 'hearth',
      name: 'the Hearth',
      // (In order: the first that has a spot, at its level. The courtyard is the rest of the ground.)
      zones: [
        { id: 'fire', name: 'the fire ring', level: 'ground', area: { shape: 'round', x: COURT.cx, z: COURT.cz, r: COURT.fire }, sky: 'roofed' },
        { id: 'pantry', name: 'the pantry', level: 'ground', area: { shape: 'band', cx: COURT.cx, cz: COURT.cz, ...GROUND.pantry }, sky: 'roofed' },
        { id: 'playroom', name: 'the playroom', level: 'ground', area: { shape: 'band', cx: COURT.cx, cz: COURT.cz, ...GROUND.playroom }, sky: 'roofed' },
        // (GA: the Garden, behind the fence, all of it open to the sky: its beds, then the rest of it.)
        ...BEDS.map((b) => ({ id: b.id, name: b.name, level: 'ground' as const, area: { shape: 'rect' as const, ...b.rect }, sky: 'open' as const })),
        { id: 'garden', name: 'the Garden', level: 'ground', area: { shape: 'rect', x0: 0, x1: PLACE.width, z0: GARDEN.z0, z1: GARDEN.z1 }, sky: 'open' },
        { id: 'courtyard', name: 'the courtyard', level: 'ground', sky: 'open' },
        { id: 'deck', name: 'the bedroom deck', level: 'high', area: { shape: 'band', cx: COURT.cx, cz: COURT.cz, ...DECKS.bed }, sky: 'roofed' },
        { id: 'ramp', name: 'the ramp', level: 'ramp', sky: 'open' },
      ],
      roofs: [{ x: TREE.crownX, z: TREE.crownZ, r: TREE.crownR }],
      // (GA: the fence's gate is open, so the Garden is part of the Hearth now; the front hedge's gate, the way out to the rest
      // of Hearthstead, is shut.)
      exits: [{ to: 'hearthstead', at: { x: FENCE.gate.x, z: PLACE.depth }, open: false }],
    },
    // (GF: the gap is the gate's: open, shut or locked, `fencesOf`.)
    fences: [{ z: FENCE.z, x0: FENCE.x0, x1: FENCE.x1, gaps: [{ x0: FENCE.gate.x - FENCE.gate.wide / 2, x1: FENCE.gate.x + FENCE.gate.wide / 2, gate: 'gate' }] }],
    footprints: { fountain: { along: FOUNTAIN_SPOT.half, deep: FOUNTAIN_SPOT.half } },
    things: [
      { kind: 'bread', x: 176, z: 112 },
      // (GF step C, Rob 11/29, note 16: new spots, hearth.ts `PLATFORM_SPOT` and the rest. The lamp and the jambox stand on
      // the platform, the thing at `HEARTH_PLATFORM` in this list: its id.)
      { kind: 'ball', x: BALL_SPOT.x, z: BALL_SPOT.z },
      { kind: 'bed', x: 76, z: 36, on: HIGH_SHELF },
      { kind: 'candle', x: CANDLE_SPOT.x, z: CANDLE_SPOT.z, on: HIGH_SHELF },
      { kind: 'jack', x: JACK_SPOT.x, z: JACK_SPOT.z },
      { kind: 'doll', x: DOLL_SPOT.x, z: DOLL_SPOT.z, on: HIGH_SHELF },
      { kind: 'lamp', x: PLATFORM_SPOT.x + ON_PLATFORM.lamp, z: PLATFORM_SPOT.z, on: HEARTH_PLATFORM },
      { kind: 'trampoline', x: TRAMPOLINE_SPOT.x, z: TRAMPOLINE_SPOT.z },
      { kind: 'hand', x: COURT.cx, z: COURT.cz + 20 },
      { kind: 'platform', x: PLATFORM_SPOT.x, z: PLATFORM_SPOT.z },
      { kind: 'soup', x: COURT.cx + 13, z: COURT.cz },
      { kind: 'jambox', x: PLATFORM_SPOT.x + ON_PLATFORM.jambox, z: PLATFORM_SPOT.z, on: HEARTH_PLATFORM },
      { kind: 'plant', x: PLANT_SPOT.x, z: PLANT_SPOT.z },
      // (GF: the urn stands beside the fountain, by the gate: their working pair.)
      { kind: 'urn', x: URN_SPOT.x, z: URN_SPOT.z },
      // (GF, Rob 11/29: the torch on the front-right standing stone; the cauldron's fire lit and full, burning on its own.)
      { kind: 'torch', ...torchSpot(), on: WALL_SPOT },
      { kind: 'cauldron', x: COURT.cx, z: COURT.cz, lit: true },
      { kind: 'breadbox', x: 189, z: 113 },
      // (GF: out of the pantry, three times as wide: `footprints` below, hearth.ts `FOUNTAIN_SPOT`.)
      { kind: 'fountain', x: FOUNTAIN_SPOT.x, z: FOUNTAIN_SPOT.z },
      { kind: 'icebox', x: 199, z: 80, on: LOW_SHELF },
      { kind: 'fruit', x: PLANT_SPOT.x, z: PLANT_SPOT.z },
      { kind: 'fruit', x: PLANT_SPOT.x, z: PLANT_SPOT.z },
      { kind: 'fruit', x: PLANT_SPOT.x, z: PLANT_SPOT.z },
      { kind: 'fruit', x: PLANT_SPOT.x, z: PLANT_SPOT.z },
      { kind: 'fruit', x: PLANT_SPOT.x, z: PLANT_SPOT.z },
      { kind: 'leaf', x: PLANT_SPOT.x, z: PLANT_SPOT.z },
      { kind: 'leaf', x: PLANT_SPOT.x, z: PLANT_SPOT.z },
      { kind: 'leaf', x: PLANT_SPOT.x, z: PLANT_SPOT.z },
      { kind: 'flower', x: PLANT_SPOT.x, z: PLANT_SPOT.z },
      { kind: 'bread', x: 189, z: 113, away: true },
      { kind: 'bread', x: 189, z: 113, away: true },
      { kind: 'bread', x: 189, z: 113, away: true },
      { kind: 'fan', x: 90, z: 106, on: AIR },
      // GA, GB: the Garden's things where they start, and the pools its living things come from (away until needed).
      { kind: 'can', x: WATERING_CAN.x, z: WATERING_CAN.z },
      { kind: 'basket', x: BASKET.x, z: BASKET.z },
      ...POTS.map((p) => ({ kind: 'pot' as const, x: p.x, z: p.z })),
      { kind: 'mound', x: MOUND_DEF.points[0].x, z: MOUND_DEF.points[0].z ?? 0 },
      ...gardenPool('tomatoplant', 4),
      ...gardenPool('tomato', 12),
      ...gardenPool('dayflower', 6),
      ...gardenPool('bloom', 6),
      ...gardenPool('seedhead', 6),
      ...gardenPool('seed', 16),
      ...gardenPool('goldfish', 2),
      ...gardenPool('shufflebug', 5),
      ...gardenPool('egg', 6),
      // GF: the gate in the fence, on the path, open to start with.
      { kind: 'gate', x: FENCE.gate.x, z: FENCE.z },
      // GF step B: the gong, a thing now, at the courtyard's front right.
      { kind: 'gong', x: GONG_SPOT.x, z: GONG_SPOT.z },
      // HT: the mushroom stool by the fire; the potting bench (its middle); the two candle lanterns on the hooks under the
      // deck and the two starfly jars on the crown's hook and the fountain's (hearth.ts `HOOKS`).
      { kind: 'stool', x: STOOL_SPOT.x, z: STOOL_SPOT.z },
      { kind: 'bench', x: (BENCH.x0 + BENCH.x1) / 2, z: (BENCH.z0 + BENCH.z1) / 2 },
      ...HOOKS.map((h, i) => ({ kind: (i < 2 ? 'lantern' : 'jar') as KindName, x: h.x, z: h.z, on: HOOK - i })),
      // HT slice 2: the pools of the sweet melon's vines and melons, the apple tree and its apples, the rose bushes and roses.
      ...gardenPool('melonvine', 4),
      ...gardenPool('melon', 6),
      ...gardenPool('appletree', 1),
      ...gardenPool('apple', 16),
      ...gardenPool('rosebush', 2),
      ...gardenPool('rose', 4),
      // HT slice 3: the corn stalks and their cobs, the brassicas and their heads, the datulip.
      ...gardenPool('cornstalk', 8),
      ...gardenPool('cob', 12),
      ...gardenPool('brassica', 6),
      ...gardenPool('brassicahead', 4),
      ...gardenPool('datulip', 1),
      // HT slice 4: the hive and the honey jar beside it, the warb feeder on the fence, the bees' and the warbs' pools.
      { kind: 'hive', x: HIVE.x, z: HIVE.z },
      { kind: 'honeyjar', x: HONEY_JAR_SPOT.x, z: HONEY_JAR_SPOT.z },
      { kind: 'feeder', x: FEEDER_SPOT.x, z: FEEDER_SPOT.z },
      ...gardenPool('bee', 4),
      ...gardenPool('warb', 3),
      // HT slice 5: the starflies' pool.
      ...gardenPool('starfly', STARFLY_DEF.count),
    ],
    hooks: HOOKS,
  },
};

/** GA, GB: a pool of a living thing's kind, away until needed (core/living/state.ts), at the Garden's middle. */
function gardenPool(kind: KindName, n: number): { kind: KindName; x: number; z: number; away: true }[] {
  return Array.from({ length: n }, () => ({ kind, x: PLACE.width / 2, z: (GARDEN.z0 + GARDEN.z1) / 2, away: true as const }));
}

/**
 * What the pet doing `verb` to `obj` gives off, with any genome numbers filled in. Null if nothing. `dollWoken`: has
 * this pet heard the doll squeak yet? Until it has, the doll is no company: sleeping with it eases no loneliness
 * (Rob, eleventh pass: "the doll doesn't decrease loneliness until tapped"). Holding it: see tickHolding in sim.ts.
 */
export function affordanceFor(g: Genome, verb: VerbName, obj: WorldObject | null, dollWoken = true): Affordance | null {
  const own = obj ? CLASS_DEFS[CLASSES[obj.cls] as ClassName].affordances[verb] : undefined;
  const found = own ?? VERB_DEFS[verb].anywhere ?? null;
  let a = typeof found === 'function' ? found(g, obj?.state) : found;
  // (HT slice 2: touching a prickly thing hurts, as a fall does: core/prickly.ts.)
  const prickly = obj ? PRICKLY[obj.kind] : undefined;
  if (a && prickly && TOUCH_VERBS.includes(verb)) a = { ...a, drives: { ...a.drives, pain: (a.drives?.pain ?? 0) + prickly.hurt(g) } };
  // (HT: bouncing on a soft thing never makes it sore: core/soft.ts.)
  if (a && verb === 'jump' && obj && SOFTS[obj.kind] && (a.drives?.pain ?? 0) > 0) {
    const { pain: _, ...rest } = a.drives!;
    a = { ...a, drives: rest };
  }
  if (a && !dollWoken && obj?.kind === 'doll' && a.drivesPerSec?.loneliness) {
    const { loneliness: _, ...rest } = a.drivesPerSec;
    return { ...a, drivesPerSec: rest };
  }
  return a;
}

export interface VerbDef {
  /** The pet has to be next to the thing first, so it walks over before acting. */
  needsContact: boolean;
  /** It can only do this to something it can pick up (and, for drop, only while it holds something). */
  needsGrabbable?: boolean;
  /** What the action does when the object has nothing special to say about it. */
  anywhere?: AffordanceSource;
}

export const VERB_DEFS: Record<VerbName, VerbDef> = {
  wait: { needsContact: false, anywhere: { drives: { boredom: 0.03 }, note: 'stood about' } },
  come: { needsContact: false },
  leave: { needsContact: false },
  push: { needsContact: true },
  hit: { needsContact: true },
  eat: { needsContact: true },
  // (Twelfth pass: a lie-down eases tiredness only once it is tired enough, and more slowly than sleep: Rob, 11/20.)
  rest: {
    needsContact: true,
    anywhere: (g) => ({
      drivesPerSec: { tiredness: -g.world.floorRestPerSec, boredom: g.world.restBoredPerSec },
      floors: { tiredness: g.world.restPaysAbove },
      note: 'lay on the floor',
    }),
  },
  // (Not bored, a jump used to tire it for nothing, 0.03: a disappointment since 11/21, the mind's.)
  // (HC, Rob 11/23: a plain jump is a little fun and tires it a tiny bit; bouncing on a thing is the real play. Was 0.08.)
  jump: { needsContact: false, anywhere: { drives: { boredom: -0.02 }, note: 'jumped' } },
  look: { needsContact: false, anywhere: { drives: { boredom: -0.04 }, note: 'had a good look' } },
  grab: { needsContact: true, needsGrabbable: true, anywhere: { physical: 'grab', note: 'picked up the {thing}' } },
  carry: { needsContact: true, needsGrabbable: true, anywhere: { physical: 'grab', note: 'carried the {thing} about' } },
  drop: { needsContact: false, anywhere: { physical: 'drop', note: 'put it down' } },
  // A proper sleep, only when tired enough, and long (see `sleepAbove` and the rest in the genome's body numbers).
  // Best on the bed; anywhere else it curls up on the floor.
  sleep: { needsContact: true, anywhere: (g) => ({ drivesPerSec: { tiredness: -g.world.sleepFloorPerSec, fear: -g.world.sleepCalmsFearPerSec }, note: 'slept on the floor' }) },
  'wake up': { needsContact: false, anywhere: { note: 'woke up' } },
  // Up onto the floating platform (it walks underneath first), and down again from wherever it is up.
  climb: { needsContact: true },
  descend: { needsContact: false, anywhere: { physical: 'descend', note: 'climbed down' } },
  // Throwing (twelfth pass): anything it can pick up. It picks it up if it has to, and throws it the way it faces.
  // (Its tiring is the body's throw row since 11/21: the throw's old +0.02 when there was nothing to be got from it is
  // part of the row now.)
  throw: { needsContact: true, needsGrabbable: true, anywhere: (g) => ({ drives: { boredom: -g.world.throwFun }, physical: 'throw', note: 'threw the {thing}' }) },
};

/**
 * The floating platform is this wide on each side of its middle (room units). Since the eleventh pass's second round
 * it is big enough to walk along, and to put things on: anything but the furniture (and the player's hand).
 */
export const PLATFORM_HALF_WIDTH = 14;
/** HH: anything but the platform, the fan bot, the player's hand and a critter can go on a floor with an area (the deck). */
export function canGoOnHighFloor(kind: KindName): boolean {
  // (HT: nor the stool, stood on only on the ground, nor the bench.)
  return kind !== 'platform' && kind !== 'hand' && kind !== 'critter' && kind !== 'fan' && kind !== 'stool' && kind !== 'bench';
}
export function canGoOnPlatform(kind: KindName): boolean {
  return kind !== 'bed' && kind !== 'trampoline' && kind !== 'platform' && kind !== 'hand' && kind !== 'critter' && kind !== 'cauldron' && kind !== 'fan' && kind !== 'stool' && kind !== 'bench';
}

/** Things small enough to pick up and carry. (Not the bed, the lava lamp or the plant pot.) The urn since the thirteenth pass. */
export const GRABBABLE: readonly KindName[] = ['food', 'ball', 'candle', 'jack', 'doll', 'urn', 'bread', 'fruit', 'leaf', 'flower',
  // (GA, GB: what a living thing gives, and the Garden's small things: L3, "the small ones (seeds, eggs, picked fruit)".)
  // (GF step C, note 13: no longer the pot: it moves by the Move button, `MOVE_BUTTON`.)
  'tomato', 'bloom', 'seedhead', 'seed', 'egg', 'can', 'basket',
  // (GF: a shuffle bug too, which curls up into a rock while it is carried.)
  'shufflebug',
  // (HT: the candle lantern, lit or not, behind its glass, and the starfly jar.)
  'lantern', 'jar',
  // (HT slice 2: the sweet melon (heavy, but carried as anything: let go, it cracks), an apple, a picked rose.)
  'melon', 'apple', 'rose',
  // (HT slice 3: a corn cob, a brassica's head.)
  'cob', 'brassicahead',
  // (HT slice 4: the honey jar.)
  'honeyjar',
  // (HT slice 5: a starfly, by your hand anywhere; by a critter only when it flies low enough to reach.)
  'starfly'];

/** GF: things you can't pick up or move: the goldfish (it never leaves its bowl, Rob 11/29) and the gate (it hangs in the fence). */
export const UNMOVABLE: readonly KindName[] = ['goldfish', 'gate',
  // (GF step B: the gong is heavy: the Move button moves it, `moveGong`, not your hand.)
  'gong',
  // (HT: the potting bench stays where the Garden has it, its pots on it.)
  'bench',
  // (HT slice 4: the hive on its stool, the feeder on the fence, and the fliers, out of reach in the air.)
  'hive', 'feeder', 'bee', 'warb'];

/**
 * GF step C (Rob, 11/29, note 13: "moving a plant or bug mound should require the move button, like moving furniture"):
 * the things that move only by the `move` command (the page's Move button), onto open floor this far round, never picked
 * up by your hand (`hold`) or carried by a critter: the flower pot, the Hearth's fruit plant and the mound (its bugs' home
 * goes with it). The tomato plants and the dayflowers in the beds stay rooted. (In a room with depth: in a flat room the
 * plant is still dragged along it, commands.ts `byMoveButton`.)
 */
export const MOVE_BUTTON: Partial<Record<KindName, number>> = { pot: 3, plant: 3, mound: 6 };

/** GF: what a critter's drink from the fountain says (its own note, so getting used to it is counted apart from the urn's). */
export const FOUNTAIN_DRINK = 'drank from the fountain (cold and refreshing)';

/** GF: how much of a drink of water's fill a drink from the fountain gives (Rob, 11/29: "halve the fountain number"). */
export const FOUNTAIN_FILL_TIMES = 0.5;

/** A drink of water (the urn's, and since GF the fountain's): its fill, calm and soothing, before its warmth (things/affordance.ts `waterByWarmth`). */
function waterDrink(g: Genome): Affordance {
  return {
    drives: { hunger: -g.world.waterFill, distress: -g.world.waterCalm, fear: -g.world.waterSoothe },
    ifNoRelief: { distress: g.world.soupAche },
    worthwhileAbove: g.world.soupWorthAbove,
    physical: 'drink',
    note: 'drank the water',
  };
}

/** How far a window's light falls into a room with depth (RR): from its wall, in room units. */
export const WINDOW_REACH = 30;
/** How deep the stoop is each side of its middle, in a room with depth (RR). Along the room it is `PIECE_DEFS.stoop.half`. */
export const STOOP_DEPTH_HALF = 9;

/**
 * Is this spot by one of the room's windows, give or take `margin`? Which one: the back wall's first, then the end
 * walls' (RR); -1 if none. In a room with no depth a window reaches the whole floor under it, as it always did. In a room
 * with depth its light falls `WINDOW_REACH` in from its wall.
 */
export function windowAt(room: RoomName, x: number, z = 0, margin = 0): number {
  const r = ROOMS[room];
  const deep = (r.depth ?? 0) > 0;
  const back = r.windows.findIndex(([lo, hi]) => x >= lo - margin && x <= hi + margin && (!deep || z <= WINDOW_REACH + margin));
  if (back >= 0 || !deep) return back;
  const side = (r.sideWindows ?? []).findIndex((w) => z >= w.z[0] - margin && z <= w.z[1] + margin && (w.wall === 'left' ? x : r.width - x) <= WINDOW_REACH + margin);
  return side >= 0 ? r.windows.length + side : -1;
}

/** Is this spot under one of the room's windows? */
export function underWindow(room: RoomName, x: number, z = 0): number {
  // (HH: in a place open to the sky, a plant under open sky grows as one under a window does: "window" one past the
  // room's own windows, the sky.)
  const place = ROOMS[room].place;
  if (place) return underOpenSky(place, x, z) ? ROOMS[room].windows.length + (ROOMS[room].sideWindows?.length ?? 0) : -1;
  return windowAt(room, x, z);
}

/** Speeds the ball gets, in room units per second. */
export const BALL_ROLL_SPEED = 20;
export const BALL_KICK_SPEED = 45;
/** Fraction of its speed the ball keeps each second. */
export const BALL_FRICTION_PER_SEC = 0.35;
export const ROOM_MARGIN = 5;
/** Share of its speed a rolling thing keeps when it bounces off the mat's edge. */
export const BOUNCE_KEEP = 0.7;
/** Below this speed a rolling thing stops. */
export const STOP_SPEED = 1;

/**
 * What stands solid on the floor of a room with depth (RR, the rules lane; Rob, 11/27: "critter can fully walk through
 * the trampoline", "... through bed"): half its size along the room and into it, in room units, from the 3D shapes'
 * own sizes (scene units / 0.172). A critter walks round it. The two with a `top` are stand-ons: a critter steps up onto
 * one to use it, and a thing put down on one sits on it. The tops are where the 3D page has always drawn a critter on
 * them (`ON_BED`, `ON_TRAMPOLINE`). A thing is solid only while it is in the room, on the floor and in nobody's hands.
 * In a room with no depth nothing is solid: the flat game walks through everything, as it always did.
 */
export const FOOTPRINTS: Partial<Record<KindName, { along: number; deep: number; top?: number; /** Its top is a rectangle, corners and all (the bed); walked round, it is still an oval. */ box?: boolean }>> = {
  bed: { along: 7.6, deep: 4.4, top: 4.3, box: true },
  trampoline: { along: 6.4, deep: 6.4, top: 4.4 },
  cauldron: { along: 4.7, deep: 4.7 },
  // (GF step B: the gong's A-frame, solid as the whimsy gong was.)
  gong: { along: WHIMSY_HALF.gong, deep: WHIMSY_HALF.gong },
  // (HT: the stool, stood on like the bed, its cap about 6 high; the potting bench, its whole top, the pots on it.)
  stool: { along: WHIMSY_HALF.stool, deep: WHIMSY_HALF.stool, top: 6 },
  bench: { along: (BENCH.x1 - BENCH.x0) / 2, deep: (BENCH.z1 - BENCH.z0) / 2, top: BENCH.y, box: true },
  fountain: { along: 4, deep: 4 },
  // (HT slice 5, the page check: the hive on its stool, the stool's seat 5.5 round, so no critter stands inside it.)
  hive: { along: 5.5, deep: 5.5 },
  jambox: { along: 3.3, deep: 2.4 },
  plant: { along: 2.6, deep: 2.6 },
  urn: { along: 2.2, deep: 2.2 },
  breadbox: { along: 3.6, deep: 3.6 },
  jack: { along: 4.2, deep: 4.2 },
  icebox: { along: 3.6, deep: 3.6 },
  lamp: { along: 2.3, deep: 2.3 },
};
/** How far a critter's body reaches out from its middle, for walking round things (RR): what a solid thing is grown by. */
export const BODY_HALF = 4;
/** How big round another critter is to one walking round it (RR): about a body. */
export const CRITTER_FOOTPRINT = 6;
/** How far off a solid thing's edge a critter stands to act on it (RR), within its reach. */
export const STAND_GAP = 1;
/** The things a flick of the finger sets rolling over the floor (RR). */
export const ROLLS: readonly KindName[] = ['ball'];
/** The fastest a flick sends a thing, room units a second (RR). With friction 0.35 a second it rolls about this far. */
export const FLICK_MAX = 90;
/** `movedBy` for a thing the player flicked (RR): no critter set it rolling, so its landing pays nobody. */
export const BY_YOU = -1;
/** A nudged thing shifts this far, and never strays further than this from where it belongs. */
export const NUDGE_STEP = 2;
export const NUDGE_LIMIT = 4;
/** Relief at least this big, from something nobody told it to do, counts as looking after itself. */
export const SELF_CARE_RELIEF = 0.2;
/** A heard word or a pointing fainter than this is no longer what is driving it. */
export const HEARD_QUIET = 0.05;

/** Things two critters can use at once without being in each other's way (TP): light, warmth, music, water, company. */
export const SHARED: readonly KindName[] = ['fountain', 'lamp', 'jambox', 'hand', 'critter', 'torch', 'cauldron', 'platform', 'fan', 'plant'];
/** Relief smaller than this counts as "nothing was relieved". */
export const NO_RELIEF_BELOW = 0.01;
/**
 * The classic room's play mat, which was the full room's too until the tenth pass (each room has its own now: see
 * ROOMS). Still used to bring an eighth-pass save into the room it was saved in. (68 until the ninth pass.)
 */
export const MAT_LEFT = 32;
export const MAT_RIGHT = 60;

/** The sound each cry makes before it has a word for it. Shown in the speech bubble, in a different colour from words. */
export const YELP_SOUNDS: Record<YelpName, string> = {
  hurt: 'yelp!',
  delighted: 'wheee!',
};
