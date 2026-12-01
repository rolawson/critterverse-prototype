// How balanced each feeling is (Rob, 11/20, for the dashboard). A read of the numbers in the code, not of play:
// how a critter actually fares is measured by `npm run measure`.
//
// For each feeling this lists everything that can raise it and everything that can ease it, with the size of each,
// read from the same places the game reads them: the things in world.ts, the genome, and the effects sim.ts applies
// itself (holding, the squeak, the music, falls, being low). Then it weighs the two sides:
//
//   raised = what it builds by itself in a minute + one go of each source that raises it
//   eased  = one go of each source that eases it
//
// A source is a thing in the room (in all its states: the candle lit or not), or one situation of the critter's own
// (sleeping on the floor, being in stupor). A source that acts on a feeling in several ways counts once, at its
// strongest, so the lit candle's six ways to burn count as one burn.
//
// One go: a one-off counts once. Something that works by the second counts for the length of the action
// (`actSeconds`: 3 s for a lie-down, 30 for a sleep), the length of the music for the jambox's music, and 10 seconds
// for anything else that lasts (holding the doll, being up on the platform, being low).
//
// You (pats, scolds, your voice, your hand) are listed but not counted: the score is for a critter on its own.
//
// How often it comes round (Rob, 11/20: Lonely read "easy" but died alone). The build-up never stops, so each source
// counts for as often as it can happen in a minute on its own, at most once:
//   - a sleep comes round once it is tired enough again: from waking to sleepy at its own build-up, plus the sleep
//     (about 10 minutes), and it sleeps in one place at a time, so only its best sleep counts for each feeling;
//   - the urn stays empty until you refill it, so like your pats it isn't counted (the soup did too until H1; the cauldron
//     fills it now, so it counts like anything else);
//   - everything else, once a minute.
// It still assumes it picks the right thing, and does each raiser once a minute even when it learns to keep away
// (the candle). The measure in play shows where that's wrong.
//
// The score is the smaller side as a share of the bigger, 0 to 100: 100 is even, 50 is one side twice the other.
// From 80 it reads "about even"; from 50 "a little" easy or hard; below 50, "too" easy or hard.
//
// Each feeling that isn't even gets one suggested fix (Rob, 11/20): the one number that evens it with the smallest
// change, raised or lowered, aiming for a score of 85. A fix is kept to 3× or a third; when no single number gets
// there within that, it says so and gives the nearest.

import { defaultGenome, type Genome } from './genome.ts';
import { harmDial } from './harm.ts';
import { KIND_NAMES } from './kindnames.ts';
import { SONG, STING } from './living/kinds.ts';
import { LOUDS } from './louds.ts';
import { JAR_LIGHT } from './lanterns.ts';
import { deathOf, driftOf, effectKey, howOf, isNearby, isYouAction, rangeOf, type EffectField } from './overrides.ts';
import { DRIVES, FEELINGS, KINDS, VERBS, type DriveName, type KindName, type VerbName } from './types.ts';
import { CLASS_DEFS, GRABBABLE, KIND_DEFS, ROOMS, VERB_DEFS, fruitCycleMin, plantFlowerMin, type Affordance, type DriveChanges } from './world.ts';
import { effortOf, exertion } from './body.ts';
import { wears, wornAtPace } from './mind.ts';

/** How long something that lasts counts for, when nothing else says (seconds). */
export const LASTS_SEC = 10;
/** A score at least this high reads as "about even". */
export const EVEN_FROM = 80;
/** Below even, a score at least this high reads as "a little" easy or hard; lower, "too". */
export const A_LITTLE_FROM = 50;
/** The score a suggested fix aims for: comfortably about even. */
export const FIX_AIM = 85;
/** The most a suggested fix changes one number: this many times as much, or this share of it. */
export const FIX_MOST = 3;

export type Lean = 'about even' | 'a little easy' | 'a little hard' | 'too easy' | 'too hard';

// (KIND_NAMES lives in kindnames.ts, so the overrides layer can use it without importing this file.)
export { KIND_NAMES };

/**
 * HT's new kinds (stool and bench to starfly), which only the Hearth has. They are counted too, so the notes they report
 * in the Hearth have a source in `uses.ts`; in the full room they are never met, so their ways come round never.
 */
const HT_KINDS: readonly KindName[] = [
  'stool', 'bench', 'lantern', 'jar', 'melonvine', 'melon', 'appletree', 'apple', 'rosebush', 'rose',
  'cornstalk', 'cob', 'brassica', 'brassicahead', 'datulip', 'hive', 'bee', 'warb', 'honeyjar', 'feeder', 'starfly',
];

const HT_SOURCES = new Set(HT_KINDS.map((k) => KIND_NAMES[k]));

/**
 * The kinds the score counts: every thing in the room, and your hand. Not the other critter (C1a): it is there only once
 * Rob brings in a second, and the score is of one critter's room until a pass measures two together (`npm run measure --
 * c1` has the pair's numbers). (H2a: the full room's things, so not the apple: the loaf took its place there, and the
 * apple is only in the classic room the tests use.)
 */
export const SCORED_KINDS = KINDS.filter((k) => k !== 'critter' && (ROOMS.full.things.some((t) => t.kind === k) || HT_KINDS.includes(k)));

/** 'itself': what a feeling does on its own. 'body': a situation of the critter's own. 'you': the player. */
export type Who = 'itself' | 'thing' | 'body' | 'you';

export interface FeelingEffect {
  feeling: DriveName;
  who: Who;
  /** The thing ("Lit candle" is "Candle"), or "By itself", "Its own body", "You". */
  source: string;
  /** What happens, in plain words. */
  how: string;
  /** The size as the game has it: positive raises the feeling, negative eases it. */
  amount: number;
  per: 'go' | 'second' | 'minute';
  /** One go of it (see the top of this file), with the same sign. */
  dose: number;
  /** Seconds a per-second effect counts for. */
  lastsSec: number;
  /** No reward or punishment comes of it (it builds up like a drift, or eases without teaching). */
  quiet: boolean;
  /** Only in some situations, in plain words. Empty when always. */
  when: string;
  /** Counted in the score: the strongest of its source in its direction, not the player's, and it comes round. */
  counted: boolean;
  /** Goes a minute it can come round on its own, 0 to 1 (see the top of this file). */
  often: number;
  /** Why it comes round less than once a minute, or isn't counted. Empty when it's once a minute. */
  oftenWhy: string;
  /** The effect page's key for this row, when it is an affordance number Rob can change (overrides.ts). */
  key?: string;
  /** The number as the affordance gives it, before the getting-used-to wear, in the unit of `field`. */
  given?: number;
  /** For an action's variant by warmth: the note the game does it by, which its key is under. */
  noteKey?: string;
  field?: EffectField;
}

export interface FeelingBalance {
  feeling: DriveName;
  /** "Hungry", "Upset". */
  label: string;
  /** Builds by itself in a minute. */
  natural: number;
  raised: number;
  eased: number;
  score: number;
  lean: Lean;
  /** Sources counted on each side (the build-up by itself not included). */
  raisers: number;
  easers: number;
  topRaiser: string;
  topEaser: string;
  /** The most one of your own actions eases it (a pat, your hand), not counted. Zero if nothing of yours does. */
  youEase: number;
  youEaseHow: string;
  /** One change that would bring it to about even, in plain words. Empty when it already is. */
  fix: string;
  /** The score after that change. */
  fixScore: number;
  /** How it builds by itself over 20 minutes, a point every 30 seconds (0 to 1), from where it starts (see `buildFrom`). */
  curve: number[];
  /** Where the curve starts: where the feeling starts, or just above where it begins to climb by itself. */
  buildFrom: number;
  /** Minutes from `buildFrom` to low by itself. -1 if it never gets there in 20 minutes. */
  lowInMin: number;
  /** Where a feeling counts as low (g.low.above). */
  lowAt: number;
  /** It only builds once something sets it off (upset, sore): the curve starts just above where it starts to climb. */
  climbs: boolean;
  /**
   * Boredom only (thirteenth pass): the same build-up in a bare view, seeing nothing, `bareTimes` as fast; it builds at
   * its own rate once it sees `bareBusyAt` things, and between the two in a straight line.
   */
  curveBare?: number[];
  lowInMinBare?: number;
  bareTimes?: number;
  bareBusyAt?: number;
}

interface Extra {
  who: 'thing' | 'body' | 'you';
  kind?: KindName;
  how: string | ((g: Genome) => string);
  per: 'go' | 'second';
  lastsSec?: (g: Genome) => number;
  changes: (g: Genome) => DriveChanges;
  quiet?: DriveName[];
  when?: (g: Genome) => string;
  floors?: (g: Genome) => DriveChanges;
  /** A sleep: it comes round once a sleep cycle, and counts with the other sleeps as one source (thirteenth pass). */
  sleep?: boolean;
  /**
   * It changes how well something else works (a light that spoils sleep), rather than doing anything itself: listed, not
   * counted (thirteenth pass).
   */
  modifier?: boolean;
  /** It comes round less than once a minute on its own: once every this many minutes, and why (the flower regrowing). */
  every?: (g: Genome) => { min: number; why: string };
  /** It gets used to it, by the mind's one rule (the squeak, a glimmer): counted worn, as it would be once a minute. */
  worn?: boolean;
  /**
   * The most it can ease a feeling in all, where a floor stops it before it has run its length (the flower's cure: from
   * the death line, after the bite, down to its floor). Without it a relief that stops at a floor counts in full.
   */
  atMost?: (g: Genome) => DriveChanges;
  /** It empties and needs you to refill it, as the urn's own row does (H2b: the water's cold and warm rows). */
  empties?: boolean;
  /**
   * It is an action's own variant by warmth (things/affordance.ts), under this note: Rob can change its numbers as he can
   * an action's. `sleepy` is the feeling that is its sleepiness.
   */
  variant?: { note: string; sleepy?: DriveName };
}

/** The flower comes round once it has grown again: by itself, sprout to flower (thirteenth pass). */
const flowerEvery = (g: Genome): { min: number; why: string } => {
  const plain = plantFlowerMin(g);
  const best = plain / (g.world.plantWindowTimes * g.world.plantWaterTimes);
  return { min: plain, why: `once a flowering, about every ${Math.round(plain)} min by itself (under a window and watered, about ${Math.round(best)}; it is watered for ${g.world.plantWaterSec / 60} min at a time)` };
};
/** A fruit comes round twice a fruiting (H2b): the plant's two, about every half of its cycle by itself. */
/** The picked flower (TE): only when you pick it, and it is the plant's own flower, counted there. */
const PICKED = (): { min: number; why: string } => ({ min: 0, why: 'only when you pick it; counted as the plant\u2019s own flower' });
const fruitEvery = (g: Genome): { min: number; why: string } => {
  const cycle = fruitCycleMin(g);
  return { min: cycle / 2, why: `two fruit a fruiting, about every ${Math.round(cycle)} min by itself once it has flowered (the first flower takes about ${Math.round(plantFlowerMin(g))})` };
};
const ALL = (v: number): DriveChanges => Object.fromEntries(DRIVES.map((d) => [d, v])) as DriveChanges;

/**
 * What sim.ts does to the feelings itself, outside the things' actions in world.ts. When a pass adds one there, add it
 * here too: `balance.test.ts` fails on any genome number that changes a feeling and isn't read here or in world.ts.
 */
const EXTRAS: Extra[] = [
  { who: 'thing', kind: 'doll', how: 'holding or carrying it', per: 'second', changes: (g) => ({ boredom: -g.world.dollHoldFunPerSec, tiredness: g.world.dollHoldTirePerSec }), quiet: ['tiredness'] },
  {
    who: 'thing', kind: 'doll', how: 'a squeak (you press it, or it squeezes the doll)', per: 'go',
    changes: (g) => ({ fear: g.world.squeakFright, loneliness: -g.world.squeakComfort, distress: -g.world.squeakCalm, tiredness: -g.world.squeakWakes }),
    when: () => 'the fright is less each time it hears it', worn: true,
  },
  // GF step B: loud (loud.ts). The jack's pop heard by the others (the popper has the jack's own rows), and the gong's
  // ring. The fright only very close; the perk, and the doll's comfort, scale by nearness; both wear thin.
  {
    who: 'thing', kind: 'jack', how: 'heard it pop', per: 'go',
    changes: (g) => ({ fear: g.world.jackFright, tiredness: -g.world.squeakWakes }),
    when: () => `another critter popped it: scared only within ${LOUDS.pop.close}, the perk less farther off, heard to ${LOUDS.pop.reach}`, worn: true,
  },
  {
    who: 'thing', kind: 'gong', how: 'its ring (your button, or a critter hits it)', per: 'go',
    changes: () => ({ fear: LOUDS.gong.fright, tiredness: -LOUDS.gong.perk }),
    when: () => `scared only within ${LOUDS.gong.close}, the perk less farther off, heard to ${LOUDS.gong.reach}; a ring within ${LOUDS.gong.againSec} s adds nothing`, worn: true,
  },
  // HT slice 2 (prickly.ts): a touch of the rose bush hurts as a fall does; world.ts adds it to the three actions' own
  // numbers, so the actions' rows (which have none) get it here.
  ...(['brushed', 'swatted', 'bit'] as const).map((did): Extra => ({
    who: 'thing', kind: 'rosebush', how: `${did} the rose bush (thorns)`, per: 'go', changes: (g) => ({ pain: g.world.fallHurt }),
    when: () => 'a push, a swat or a bite of the rose bush: sore as a fall, and it keeps away a while (a Caution)',
  })),
  // HT slice 4 (fliers.ts `sting`): the hot cauldron's pain and a fall's fright, only by the hive, not twice within 20 s.
  {
    who: 'thing', kind: 'bee', how: 'stung by a bee (ow!)', per: 'go', changes: (g) => ({ pain: g.heat.cauldronBurn, fear: g.world.fallScare }),
    when: () => `a bee near the hive stings it, not twice within ${STING.againSec} s; it keeps away from the hive a while (a Caution)`,
  },
  // HT slice 4 (fliers.ts `tickSong`): the humming warb's song, to the critters awake within its reach, less the farther off.
  {
    who: 'thing', kind: 'warb', how: 'heard the warb sing', per: 'go', changes: () => ({ loneliness: SONG.eases.loneliness, boredom: SONG.eases.boredom }),
    when: () => `a warb sings about every ${SONG.everySec} s: heard within ${SONG.reach}, the less the farther off`, worn: true,
  },
  // GH (Rob, 11/29): a pour of the watering can on it eases its fear and upset, as a pat does (living/can.ts `pourCalm`).
  {
    who: 'thing', kind: 'can', how: 'poured on it', per: 'go', changes: (g) => ({ fear: -g.chem.patFearRelief, distress: -g.chem.patUpsetRelief }),
    when: () => 'a pour of the full can on it, by you or another critter; it cools it too',
    every: () => ({ min: 10, why: 'only when the can is poured on it' }),
  },
  { who: 'thing', kind: 'ball', how: 'holding or carrying it', per: 'second', changes: (g) => ({ boredom: -g.world.ballHoldFunPerSec }) },
  // H1, TE17: the soup by how hot it is. The hot bowl is the soup's own row in world.ts; these are the other two.
  {
    who: 'thing', kind: 'soup', how: 'ate the tepid soup', per: 'go', variant: { note: 'ate the tepid soup' },
    changes: (g) => ({ hunger: -g.world.soupFill, distress: -g.heat.soupPlainCalm }),
    when: (g) => `a bowl between ${Math.round(g.heat.bandLow * 100)}% and ${Math.round(g.heat.bandHigh * 100)}% hot (from a cauldron left alone): it only fills`,
  },
  {
    who: 'thing', kind: 'soup', how: 'ate the cold soup', per: 'go', variant: { note: 'ate the cold soup (refreshing)' },
    changes: (g) => ({ hunger: -g.world.soupFill, distress: -g.heat.soupPlainCalm, boredom: g.heat.soupColdBored, tiredness: -g.heat.soupColdRefresh }),
    when: () => 'from a cauldron the fan has chilled, or the ice box, until it warms in the room',
  },
  // H2b, TE18: water by how warm it is. Tepid is the urn's own row in world.ts; these are the other two. (Since H3 it is
  // cold from the fountain, and the ice box makes it cold again; warm water comes of an urn by the lit torch or cauldron.)
  {
    who: 'thing', kind: 'urn', how: 'drank the cold water (refreshing)', per: 'go', empties: true, variant: { note: 'drank the cold water (refreshing)' },
    changes: (g) => ({ hunger: -g.world.waterFill, distress: -g.world.waterCalm, fear: -g.world.waterSoothe, tiredness: -g.world.waterRefresh }),
    when: (g) => `water under ${Math.round(g.heat.bandLow * 100)}% hot: frost on the urn (fresh from the fountain, or the ice box)`,
  },
  {
    who: 'thing', kind: 'urn', how: 'drank the warm water', per: 'go', empties: true, variant: { note: 'drank the warm water', sleepy: 'tiredness' },
    changes: (g) => ({ hunger: -g.world.waterFill, distress: -g.world.waterCalm, fear: -g.world.waterSoothe, tiredness: g.heat.waterWarmTires }),
    quiet: ['tiredness'],
    when: (g) => `water over ${Math.round(g.heat.bandHigh * 100)}% hot: steam over the urn, by the lit torch or the lit cauldron (it makes it sleepy; not unpleasant)`,
  },
  // 11/22, warm bread: a bite of the loaf while it is warm (by the lit torch or the cauldron). The plain bite is the loaf's
  // own row in world.ts. It comes round only when you warm the loaf, so it is counted as rare.
  {
    who: 'thing', kind: 'bread', how: 'ate a bite of the warm bread (warm and cosy)', per: 'go', variant: { note: 'ate a bite of the warm bread (warm and cosy)' },
    changes: (g) => ({ hunger: -g.world.breadBiteFill, tiredness: -g.world.breadBiteRest, distress: -g.world.appleCalm / 3 - g.heat.hotBreadCalm, boredom: -g.heat.hotBreadFun }),
    when: (g) => `a loaf over ${Math.round(g.heat.bandHigh * 100)}% hot: a wisp of steam over it, by the lit torch or the cauldron`,
    every: () => ({ min: 10, why: 'only when you warm the loaf by the lit torch or the cauldron' }),
  },
  // FD: stale bread, a bite at any warmth; and the plant's slow cure, after a ripe fruit or a flower.
  {
    who: 'thing', kind: 'bread', how: 'ate a bite of the stale bread', per: 'go', variant: { note: 'ate a bite of the stale bread' },
    changes: (g) => ({ hunger: -g.world.breadBiteFill * g.world.breadStaleShare }),
    when: (g) => `a loaf ${Math.round(g.world.breadStaleSec / 60)} minutes old (a cold one ages ${g.world.breadColdAges} times as fast, one in the ice box switched on not at all): cracked, with crumbs round it`,
    every: () => ({ min: 10, why: 'only when a loaf is left uneaten that long' }),
  },
  {
    who: 'thing', kind: 'fruit', how: 'ate the fruit: the slow cure that follows', per: 'second', lastsSec: (g) => g.world.plantCureSec, quiet: [...DRIVES],
    changes: (g) => ALL(-g.world.plantCurePerSec), floors: (g) => ALL(g.world.plantCureFloor), every: fruitEvery,
  },
  {
    who: 'thing', kind: 'plant', how: 'ate the flower: the slow cure that follows', per: 'second', lastsSec: (g) => g.world.plantCureSec, quiet: [...DRIVES],
    changes: (g) => ALL(-g.world.plantCurePerSec), floors: (g) => ALL(g.world.plantCureFloor), every: flowerEvery,
  },
  // TE: cold tea, tea's slow cure, and the flower once picked (the plant's own flower is what counts: it is one flower).
  {
    who: 'thing', kind: 'urn', how: 'drank the cold tea (soothing)', per: 'go', empties: true, variant: { note: 'drank the cold tea (soothing)' },
    changes: (g) => ({ hunger: -g.world.waterFill, distress: -g.world.teaColdCalm, pain: -g.world.teaColdSore, fear: -g.world.waterSoothe, boredom: -g.world.teaColdFun }),
    when: (g) => `tea under ${Math.round(g.heat.bandLow * 100)}% hot: frost on the urn (the ice box, or the fan)`,
  },
  {
    who: 'thing', kind: 'urn', how: 'drank the tea: the slow cure that follows', per: 'second', lastsSec: (g) => g.world.plantCureSec, quiet: [...DRIVES], empties: true,
    changes: (g) => ALL(-g.world.plantCurePerSec), floors: (g) => ALL(g.world.plantCureFloor),
  },
  { who: 'thing', kind: 'flower', how: 'ate the picked flower while low: a bite', per: 'go', changes: (g) => ALL(-g.world.flowerBite), when: () => 'each feeling it is low in; its own cure follows, as on the plant', every: PICKED },
  {
    who: 'thing', kind: 'flower', how: 'ate the picked flower: the slow cure that follows', per: 'second', lastsSec: (g) => g.world.plantCureSec, quiet: [...DRIVES],
    changes: (g) => ALL(-g.world.plantCurePerSec), floors: (g) => ALL(g.world.plantCureFloor), every: PICKED,
  },
  { who: 'thing', kind: 'flower', how: 'ate the picked flower while well: bitter', per: 'go', changes: (g) => ({ distress: g.world.flowerBitter }), when: () => 'only while it is in no low state', every: PICKED },
  // H2b, SK3: a fever (from eating overripe fruit). It aches a little, quietly, for as long as it lasts; and sore and
  // tired climb faster by themselves, which changes how fast they build rather than doing anything itself: listed, not
  // counted. It comes round only when it eats an overripe fruit.
  {
    who: 'body', how: 'a fever: it aches', per: 'second', lastsSec: (g) => g.sick.fever.lastsSec, changes: (g) => ({ pain: g.sick.fever.aches }), quiet: ['pain'],
    every: (g) => ({ min: fruitEvery(g).min, why: `only when it eats an overripe fruit (${fruitEvery(g).why})` }),
  },
  {
    who: 'body', how: 'a fever: how much faster sore and tired climb by themselves', per: 'second', modifier: true, lastsSec: (g) => g.sick.fever.lastsSec,
    changes: (g) => Object.fromEntries(DRIVES.map((d) => [d, (g.sick.fever.climbs[d] - 1) * driftOf(d, g.chem.drives[d].driftPerSec)])) as DriveChanges,
    when: (g) => `for about ${Math.round(g.sick.fever.lastsSec / 60)} min (${g.sick.fever.restTimes} times as fast while it rests); its body warms ${g.sick.fever.warmShare} of the way to hot too`,
  },
  // H1, TE3: how hot or cold it is speeds or slows how fast each feeling climbs by itself (Rob's table). It changes how
  // fast the feelings build up, rather than doing anything itself: listed, not counted. At the hot end; the cold end is
  // the other way round.
  {
    who: 'body', how: 'at the hot end: how much faster (or slower) each feeling climbs by itself', per: 'second', modifier: true,
    changes: (g) => Object.fromEntries(DRIVES.map((d) => [d, g.heat.endTimes * g.heat.climbs[d] * driftOf(d, g.chem.drives[d].driftPerSec)])) as DriveChanges,
    when: (g) => `past ${Math.round(g.heat.bandHigh * 100)}% hot, up to ×${1 + g.heat.endTimes} or ×${1 - g.heat.endTimes} at the end (upset and soreness: their own climb too, once set off); at the cold end the other way round`,
  },
  {
    who: 'thing', kind: 'candle', how: 'in the lit candle’s glow', per: 'second', changes: (g) => ({ tiredness: -g.world.candleRestPerSec, fear: -g.world.candleGlowBravePerSec, distress: -g.world.candleGlowCalmPerSec }),
    quiet: ['tiredness', 'fear', 'distress'], when: (g) => `from ${g.world.candleWakesWithin} to ${g.world.candleLightRange} steps`,
  },
  { who: 'thing', kind: 'candle', how: 'right by the lit flame', per: 'second', changes: (g) => ({ tiredness: -g.world.candlePerkPerSec }), quiet: ['tiredness'], when: (g) => `within ${g.world.candleWakesWithin} steps` },
  // (HT: a lit candle lantern's glow is the lit candle's; a glowing starfly jar's calm, once slice 5 puts a starfly in it.)
  {
    who: 'thing', kind: 'lantern', how: 'in the lit candle lantern’s glow', per: 'second', changes: (g) => ({ tiredness: -g.world.candleRestPerSec, fear: -g.world.candleGlowBravePerSec, distress: -g.world.candleGlowCalmPerSec }),
    quiet: ['tiredness', 'fear', 'distress'], when: (g) => `from ${g.world.candleWakesWithin} to ${g.world.candleLightRange} steps`,
  },
  { who: 'thing', kind: 'lantern', how: 'right by the lit lantern', per: 'second', changes: (g) => ({ tiredness: -g.world.candlePerkPerSec }), quiet: ['tiredness'], when: (g) => `within ${g.world.candleWakesWithin} steps` },
  { who: 'thing', kind: 'jar', how: 'by a glowing starfly jar (a starfly in it, at night)', per: 'second', changes: () => ({ fear: -JAR_LIGHT.fearPerSec }), quiet: ['fear'], when: () => `within ${JAR_LIGHT.range} steps` },
  { who: 'thing', kind: 'platform', how: 'being up there', per: 'second', changes: (g) => ({ boredom: -g.world.platformFunPerSec }) },
  { who: 'thing', kind: 'platform', how: 'falling off', per: 'go', changes: (g) => ({ pain: g.world.fallHurt, fear: g.world.fallScare, distress: g.world.fallUpset }) },
  // A fright wakes it up (thirteenth pass): tiredness falls by as much as fear rises, quietly.
  { who: 'thing', kind: 'platform', how: 'falling off: the fright wakes it up', per: 'go', changes: (g) => ({ tiredness: -g.world.fallScare * g.world.frightWakes }), quiet: ['tiredness'] },
  // R1: a small knock, off the ladder or the high shelf (or a hop down from the shelf with no ladder there). Counted as the
  // platform's fall is: once a minute.
  { who: 'body', how: 'a knock: fell off the ladder or the high shelf, or hopped down from it', per: 'go', changes: (g) => ({ pain: g.world.knockHurt, fear: g.world.knockScare }) },
  { who: 'body', how: 'a knock: the fright wakes it up', per: 'go', changes: (g) => ({ tiredness: -g.world.knockScare * g.world.frightWakes }), quiet: ['tiredness'] },
  // FL (11/24): by an edge up high, a small capped scare that is given back as it steps away, so it comes to nothing over a
  // stay; and the bed, which lets only a share of a fall land.
  { who: 'thing', kind: 'platform', how: 'by its edge, or the high shelf’s', per: 'second', modifier: true, quiet: ['fear'], changes: (g) => ({ fear: g.world.edgeScarePerSec }), when: (g) => `within ${g.world.edgeNear} steps of an end, to no more than ${g.world.edgeFearMax}; eases ${g.world.edgeEasePerSec} a second once away` },
  // (HT: the bed is soft, core/soft.ts: nothing of a fall onto it lands, and the stool is the same; `bedFallShare` is unused.)
  { who: 'thing', kind: 'jack', how: 'the pop’s fright wakes it up', per: 'go', changes: (g) => ({ tiredness: -g.world.jackFright * g.world.frightWakes }), quiet: ['tiredness'], when: () => 'less as it gets used to the pop' },
  { who: 'thing', kind: 'doll', how: 'a squeak’s fright wakes it up', per: 'go', changes: (g) => ({ tiredness: -g.world.squeakFright * g.world.frightWakes }), quiet: ['tiredness'], when: () => 'less each time it hears it' },
  // Asleep on the bed with the doll beside it: the best sleep (thirteenth pass).
  {
    who: 'thing', kind: 'bed', how: 'slept on the bed with the doll beside it', per: 'second', lastsSec: (g) => g.body.actSeconds.sleep, sleep: true,
    changes: (g) => ({ tiredness: -g.world.sleepBedDollPerSec, loneliness: -g.world.dollSleepPerSec, fear: -Math.max(g.world.sleepCalmsFearPerSec, g.world.dollSleepBravePerSec), distress: -g.world.bedCalmPerSec - g.world.dollSleepCalmPerSec }), when: (g) => `the doll within its reach (${g.body.reach} steps); lonely only once it has heard the doll squeak${g.body.hungerWakesAbove > 0 ? `; it wakes if hunger passes ${g.body.hungerWakesAbove}` : ''}`,
  },
  // A light spoils rest and sleep (thirteenth pass): what it loses, on the bed.
  {
    who: 'thing', kind: 'candle', how: 'resting or sleeping in the lit candle’s light: tiredness eases more slowly', per: 'second', modifier: true,
    lastsSec: (g) => g.body.actSeconds.sleep, changes: (g) => ({ tiredness: g.world.sleepBedPerSec * (1 - g.world.candleSleepShare) }),
    when: (g) => `within ${g.world.candleWakesWithin} steps: ${Math.round(g.world.candleSleepShare * 100)}% of the rate (here, a sleep on the bed); farther in its light, ${g.body.lullSleepTimes} times the rate`,
  },
  // Disappointment (Rob, 11/21; it took over the let-down): an action that paid before pays nothing now. Sized by what
  // it expected; shown with a bounce on the bed that pays nothing. As upset only if the genome says so: by default it is a
  // lesson that changes no feeling (like a yuck's), so it counts for nothing here.
  {
    who: 'body', how: 'disappointed: an action that paid before pays nothing now (a bounce on the bed, say)', per: 'go',
    changes: (g) => {
      const dip = g.mind.disappointment * g.world.bedJumpFun;
      return g.mind.disappointUpset > 0 ? { distress: dip } : {};
    },
    when: (g) => `only once it has come to expect something of it (at least ${g.mind.disappointAbove}); ${g.mind.disappointUpset > 0 ? 'as upset' : 'a lesson only, no feeling'}`,
  },
  // LK (Rob, 11/25): upset comes with sore and scared. Every rise in either raises upset by a share of it, quietly. It
  // changes how much each hurt and fright upsets it rather than coming round by itself: listed, not counted.
  {
    who: 'body', how: 'a rise in sore or scared: upset rises with it', per: 'go', modifier: true, quiet: ['distress'],
    changes: (g) => ({ distress: g.chem.upsetWithHurt }),
    when: (g) => `upset rises ${Math.round(g.chem.upsetWithHurt * 100)}% of whatever sore or scared rose (a hurt, a fright, sore climbing by itself, a stranger close by)`,
  },
  // FR (Rob, 11/29): upset from wanting (wanting.ts), quietly. A need that shows comes round by itself, so it counts, like
  // a low state's drift, at the top of its rate; a try that fails and being woken hang on what happens: listed, not counted.
  {
    who: 'body', how: 'hungry or tired for a while: a need that shows makes it cranky', per: 'second', quiet: ['distress'],
    changes: (g) => ({ distress: g.chem.wantUpsetPerSec }),
    when: (g) => `awake, while hungry (past ${g.lang.feelAbove.hunger}) or tired (past ${g.lang.feelAbove.tiredness}): none at that line, all of it at the top, for each need; not while what it does eases that need; never past ${g.chem.wantUpsetUpTo} by wanting alone`,
  },
  {
    who: 'body', how: 'a try that fails: the thing it went for gone, out of reach, a climb it can’t make, or giving up getting there', per: 'go', modifier: true, quiet: ['distress'],
    changes: (g) => ({ distress: g.chem.thwartUpset }),
    when: () => 'only when a go ends before it gets there',
  },
  {
    who: 'body', how: 'hungry, it ate something that eases no hunger (the lamp, the empty bowl or urn)', per: 'go', modifier: true, quiet: ['distress'],
    changes: (g) => ({ distress: g.chem.thwartUpset }),
    when: (g) => `hungry past ${g.lang.feelAbove.hunger}: all of it from ${Math.round((g.lang.feelAbove.hunger + g.lang.feelRamp) * 100) / 100}, less just past the line; not a drink`,
  },
  {
    who: 'body', how: 'woken up by you, the other critter or a sound', per: 'go', modifier: true, quiet: ['distress'],
    changes: (g) => ({ distress: g.chem.wokenUpset }),
    when: (g) => `${g.chem.wokenUpset} times how tired it still is; not when it wakes by itself`,
  },
  // The fountain's sound lulls it (H3, Rob 11/22): a sleep near it eases tiredness faster, and is that much shorter.
  {
    who: 'thing', kind: 'fountain', how: 'sleeping near the fountain: tiredness eases faster', per: 'second', modifier: true,
    lastsSec: (g) => g.body.actSeconds.sleep, changes: (g) => ({ tiredness: -g.world.sleepBedPerSec * (g.body.lullSleepTimes - 1) }),
    when: (g) => `within ${rangeOf('fountain', 'lull', g.world.fountainLullRange)} steps: ${g.body.lullSleepTimes} times the rate, and it can go to sleep there at ${Math.round(g.body.lullSleepShare * 100)}% of the tiredness it needs elsewhere (here, a sleep on the bed, which is 18 steps from the fountain)`,
  },
  // (SL, Rob 11/23: and upset.)
  {
    who: 'thing', kind: 'fountain', how: 'slept by the fountain', per: 'second', lastsSec: (g) => g.body.actSeconds.sleep, sleep: true,
    changes: (g) => ({ distress: -g.world.lullCalmPerSec }), when: (g) => `within ${rangeOf('fountain', 'lull', g.world.fountainLullRange)} steps, on top of what the sleep itself eases`,
  },
  {
    who: 'thing', kind: 'lamp', how: 'resting or sleeping in the lava lamp’s light: tiredness eases more slowly', per: 'second', modifier: true,
    lastsSec: (g) => g.body.actSeconds.sleep, changes: (g) => ({ tiredness: g.world.sleepBedPerSec * (1 - g.world.lampSleepShare) }),
    when: (g) => `while it is on; within ${g.world.lampLightRange} steps: ${Math.round(g.world.lampSleepShare * 100)}% of the rate (a sleep on the bed, were it near the lamp: since H3 the lamp is on the high shelf, at the far end of the room)`,
  },
  {
    who: 'thing', kind: 'jambox', how: 'its music, a little way off', per: 'second', lastsSec: (g) => g.world.jamSec,
    changes: (g) => ({ tiredness: -g.world.jamTiredPerSec, boredom: -g.world.jamBoredPerSec, distress: -g.world.jamUpsetPerSec }),
    when: (g) => `${g.body.reach} to ${g.world.jamNearRange} steps away; less farther off`,
  },
  { who: 'thing', kind: 'jambox', how: 'its music, too close', per: 'second', changes: (g) => ({ fear: g.world.jamLoudFearPerSec }), when: (g) => `closer than ${g.body.reach} steps` },
  { who: 'thing', kind: 'jambox', how: 'its music, too close: the fright wakes it up', per: 'second', changes: (g) => ({ tiredness: -g.world.jamLoudFearPerSec * g.world.frightWakes }), quiet: ['tiredness'], when: (g) => `closer than ${g.body.reach} steps` },
  {
    who: 'thing', kind: 'jambox', how: 'too much music', per: 'second', changes: (g) => ({ boredom: g.world.jamBoredPerSec, distress: g.world.jamUpsetPerSec }),
    when: (g) => `after more than ${g.world.jamTooMuchSec} s of music in ten minutes`,
  },
  // The flower (thirteenth pass): medicine while it is low, once a flowering.
  { who: 'thing', kind: 'plant', how: 'ate the flower while low: a bite', per: 'go', changes: (g) => ALL(-g.world.flowerBite), when: () => 'each feeling it is low in', every: flowerEvery },
  {
    who: 'thing', kind: 'plant', how: 'ate the flower while low: the cure that follows', per: 'second', lastsSec: (g) => g.world.flowerCureSec, quiet: [...DRIVES],
    changes: (g) => ALL(-g.world.flowerCurePerSec), floors: (g) => ALL(g.world.flowerCureFloor), every: flowerEvery,
    // (A minute of it would be 0.6, but it stops at the floor: at most from the death line, after the bite, down to it.)
    atMost: (g) => ALL(Math.max(0, deathOf('deathAt', g.low.deathAt) - g.world.flowerBite - g.world.flowerCureFloor)),
  },
  { who: 'thing', kind: 'plant', how: 'ate the flower while well: bitter', per: 'go', changes: (g) => ({ distress: g.world.flowerBitter }), when: () => 'only while it is in no low state', every: flowerEvery },
  // Glimmers (thirteenth pass): put down by a thing it goes with, the critter's own doing.
  {
    who: 'thing', kind: 'doll', how: 'put down by the bed: a glimmer', per: 'go', changes: (g) => ({ boredom: -g.world.glimmerPay }),
    when: (g) => `only when it put it there; once, then not until the two have been apart ${g.world.glimmerApartSec / 60} min`, worn: true,
  },
  {
    who: 'thing', kind: 'urn', how: 'put down by the plant: a glimmer (it waters it)', per: 'go', changes: (g) => ({ boredom: -g.world.glimmerPay }),
    when: () => 'only when it put it there, with water in it, and the plant wasn’t already watered', worn: true,
  },
  // (Getting about is effort, through the body's one converter: Rob, 11/21. Each action's own effort is in part 3 below.)
  { who: 'body', how: 'walking', per: 'second', changes: (g) => exertion(g, g.body.walkEffortPerUnit * g.body.walkSpeed), quiet: ['tiredness', 'hunger'] },
  {
    who: 'body', how: 'carrying something about', per: 'second', changes: (g) => exertion(g, g.body.carryEffortPerUnit * g.body.walkSpeed * g.body.carrySpeed),
    quiet: ['tiredness', 'hunger'], when: () => 'on top of walking',
  },
  // H2a: the fountain's sound makes it a little sleepy, like the candle's glow (things/fountain.ts). It gets used to it, but
  // tiredness never wears thin by the mind's switch, so it is counted in full.
  {
    who: 'thing', kind: 'fountain', how: 'hearing the fountain', per: 'second', changes: (g) => ({ tiredness: g.world.fountainDrowsyPerSec }), quiet: ['tiredness'],
    when: (g) => `within ${g.world.fountainSoundRange} steps, awake; less as it gets used to it (one more go every ${g.world.fountainUsedEverySec} s it hears it)`,
  },
  { who: 'you', how: 'seeing your hand', per: 'second', changes: (g) => ({ loneliness: -g.world.handSeePerSec, fear: -g.world.handSeePerSec }), floors: (g) => ({ loneliness: g.world.handComfortAbove }) },
  // (BT, Rob 11/23: a pat soothes sore, lonely, bored, scared and upset, no longer tired; your voice, said to it, lonely,
  // bored, tired, scared and upset, never sore; a scolding eases tired. Each no lower than the teaching floor but
  // loneliness.)
  {
    who: 'you', how: 'a pat', per: 'go',
    changes: (g) => ({ loneliness: -g.chem.patLonelinessRelief, tiredness: -g.chem.patTirednessRelief, fear: -g.chem.patFearRelief, distress: -g.chem.patUpsetRelief, pain: -g.chem.patSoreRelief, boredom: -g.chem.patBoredomRelief }),
    quiet: ['tiredness', 'fear', 'distress', 'pain', 'boredom'], floors: (g) => soothedFloors(g),
  },
  // (C3b, Rob 11/28: catching a feeling from the other's face, comforting and giving. Only with two critters in the room,
  // which the score doesn't count yet, so these are listed, not counted.)
  ...c3bExtras(),
  { who: 'you', how: 'a scolding', per: 'go', changes: (g) => ({ distress: g.chem.scoldDistress, tiredness: -g.chem.scoldTirednessRelief }), quiet: ['tiredness'], floors: (g) => soothedFloors(g) },
  {
    who: 'you', how: 'your voice (anything you say)', per: 'go',
    changes: (g) => ({ loneliness: -g.chem.voiceLonelinessRelief, boredom: -g.chem.voiceBoredomRelief, tiredness: -g.chem.voiceTirednessRelief, fear: -g.chem.voiceFearRelief, distress: -g.chem.voiceUpsetRelief }),
    quiet: ['boredom', 'tiredness', 'fear', 'distress'], floors: (g) => soothedFloors(g),
  },
];

/** BT's teaching floor: what a pat, your voice or a scolding soothes goes no lower than this, loneliness aside. */
function soothedFloors(g: Genome): DriveChanges {
  const f = g.chem.soothedFloor;
  return { tiredness: f, boredom: f, fear: f, distress: f, pain: f };
}

const round = (x: number): number => Math.round(x * 10000) / 10000;
const cap = (t: string): string => t[0].toUpperCase() + t.slice(1);
const label = (d: DriveName): string => cap(FEELINGS[d]);

/** Everything that changes a feeling, one row per feeling per way, with `counted` set. */
export function feelingEffects(g: Genome = defaultGenome()): FeelingEffect[] {
  type Row = Omit<FeelingEffect, 'counted' | 'often' | 'oftenWhy'> & { sleep?: boolean; needsYou?: boolean; modifier?: boolean; every?: { min: number; why: string }; group?: string; field?: EffectField; given?: number };
  const out: Row[] = [];
  /** How worn a thing it gets used to is, coming round once a minute (mind.ts). */
  const WORN = wornAtPace(g, 60);
  // `floors`: a relief that only counts while the feeling is above this (the hand, a rest), noted on that feeling only.
  // `how often`: a sleep comes round once a sleep cycle; a thing that empties for good waits for you (see the top).
  const add = (who: Who, source: string, how: string, changes: DriveChanges | undefined, per: 'go' | 'second', lastsSec: number, quiet: readonly DriveName[] = [], when = '', floors?: DriveChanges, often: { field?: EffectField; verb?: VerbName; empties?: boolean; modifier?: boolean; every?: { min: number; why: string }; atMost?: DriveChanges; group?: string; worn?: boolean; wears?: number } = {}): void => {
    if (!changes) return;
    for (const d of DRIVES) {
      const given = changes[d];
      if (typeof given !== 'number' || given === 0) continue;
      // (Fun and frights wear thin with repeats, Rob 11/21: counted as worn as they'd be coming round once a minute.)
      const worn = often.worn && wears(g, d, given);
      // (NP: a thing that wears thin more slowly, the trampoline, says so.)
      const wornTo = often.wears !== undefined && often.wears !== 1 ? wornAtPace(g, 60, often.wears) : WORN;
      const amount = worn ? given * wornTo : given;
      const whenHere = worn ? `${when ? `${when}; ` : ''}worn thin to ${Math.round(wornTo * 100)}% (once a minute, it gets used to it)` : when;
      const length = per === 'second' ? lastsSec : 0;
      const floor = floors?.[d];
      const cap = often.atMost?.[d];
      const full = per === 'second' ? amount * length : amount;
      const capped = typeof cap === 'number' && Math.abs(full) > cap;
      const dose = capped ? Math.sign(full) * cap : full;
      const note = (typeof floor === 'number' ? `only while above ${floor}` : whenHere) + (capped ? `${typeof floor === 'number' || whenHere ? ', so ' : ''}at most ${round(cap)} in all (it stops there before its ${length} s are up)` : '');
      out.push({ feeling: d, who, source, how, amount: round(amount), per, dose: round(dose), lastsSec: length, quiet: quiet.includes(d), when: note, sleep: often.verb === 'sleep', needsYou: !!often.empties, modifier: !!often.modifier, every: often.every, group: often.group, field: often.field, given: often.field ? given : undefined });
    }
  };

  // 1. What each feeling does by itself.
  for (const d of DRIVES) {
    const gene = g.chem.drives[d];
    const drift = driftOf(d, gene.driftPerSec);
    if (drift) out.push({ feeling: d, who: 'itself', source: 'By itself', how: 'builds up over a minute', amount: round(drift * 60), per: 'minute', dose: round(drift * 60), lastsSec: 60, quiet: true, when: '' });
    if (gene.climbShare) {
      const at = g.low.above;
      const perMin = gene.climbShare * at * 60;
      out.push({ feeling: d, who: 'itself', source: 'By itself', how: `keeps climbing once above ${gene.climbsAbove} (a minute of it at ${at})`, amount: round(perMin), per: 'minute', dose: round(perMin), lastsSec: 60, quiet: true, when: `only above ${gene.climbsAbove}` });
    }
    if (gene.halfLifeSec) {
      const at = g.low.above;
      const perMin = -at * (1 - Math.pow(0.5, 60 / gene.halfLifeSec));
      out.push({ feeling: d, who: 'itself', source: 'By itself', how: `fades, by half every ${gene.halfLifeSec} s (a minute of it from ${at})`, amount: round(perMin), per: 'minute', dose: round(perMin), lastsSec: 60, quiet: true, when: '' });
    }
  }

  // 2. The things, every state and every action, as world.ts has them.
  for (const kind of SCORED_KINDS) {
    const who: Who = kind === 'hand' ? 'you' : 'thing';
    const source = who === 'you' ? 'You' : KIND_NAMES[kind];
    const states = KIND_DEFS[kind].states.length ? KIND_DEFS[kind].states : [''];
    for (const state of states) {
      const cls = KIND_DEFS[kind].classFor(state);
      const def = CLASS_DEFS[cls];
      for (const verb of VERBS) {
        const own = def.affordances[verb];
        // A thing it can pick up and has nothing special for (throwing the doll) does what the action does anywhere.
        const fallback = !own && VERB_DEFS[verb].needsGrabbable && GRABBABLE.includes(kind) ? VERB_DEFS[verb].anywhere : undefined;
        const found = own ?? fallback;
        if (!found) continue;
        const a: Affordance = typeof found === 'function' ? found(g, state) : found;
        const how = howOf(kind, state, verb, a.note);
        const length = g.body.actSeconds[verb as VerbName];
        // (A thing that empties until you fill it: the urn once its few drinks are gone. Not the soup since H1: the cauldron.)
        // (H2b: the fruit only comes when the plant drops it.)
        const often = { verb, empties: (a.physical === 'empty' || a.physical === 'drink') && def.returnsAfterSec === 0 && kind !== 'soup', every: kind === 'fruit' ? fruitEvery(g) : kind === 'leaf' ? { min: 0, why: 'only when you pull one off the plant' } : undefined };
        add(who, source, how, a.drives, 'go', 0, [], '', a.floors, { ...often, field: 'drives', worn: true, wears: a.wears });
        add(who, source, how, a.drivesPerSec, 'second', length, [], '', a.floors, { ...often, field: 'drivesPerSec', worn: true });
        // Having it in its eyes without stopping to look (11/21: `tickSeen` in sim.ts), a glance as long as a look.
        if (verb === 'look' && a.drivesPerSec && g.brain.seenShare > 0) {
          const seen = Object.fromEntries(Object.entries(a.drivesPerSec).map(([d, v]) => [d, (v as number) * g.brain.seenShare])) as DriveChanges;
          const seenHow = `had the ${KIND_NAMES[kind].toLowerCase()} in sight` + (kind === 'plant' && state !== 'flower' ? ` (${state})` : '');
          add(who, source, seenHow, seen, 'second', length, [], `while its eyes are on it and it isn't looking: ${Math.round(g.brain.seenShare * 100)}% of a look's`, a.floors, { ...often, worn: true });
        }
        add(who, source, `${how}, when it eases nothing`, a.ifNoRelief, 'go', 0, [], 'only when there was nothing to ease', undefined, { ...often, field: 'ifNoRelief' });
        if (a.sleepy) add(who, source, how, { tiredness: a.sleepy }, 'go', 0, ['tiredness'], '', undefined, { ...often, field: 'sleepy' });
        add(who, source, how, a.drifts, 'second', length, DRIVES, '', undefined, { ...often, field: 'drifts' });
        // (A thing that makes the action harder: only the part that is the thing's, on top of the body's own row.)
        const times = a.effortTimes ?? 1;
        if (times !== 1) add(who, source, `${how}: harder on it (×${times} the effort)`, exertion(g, effortOf(g, verb) * (times - 1)), 'go', 0, ['tiredness', 'hunger'], '', undefined, often);
      }
    }
  }

  // 3. What the critter's own actions do anywhere (lying on the floor, a jump on the spot).
  for (const verb of VERBS) {
    const v = VERB_DEFS[verb];
    if (!v.anywhere || v.needsGrabbable) continue;
    const a: Affordance = typeof v.anywhere === 'function' ? v.anywhere(g) : v.anywhere;
    const length = g.body.actSeconds[verb];
    const often = { verb };
    add('body', 'Its own body', a.note, a.drives, 'go', 0, [], '', a.floors, { ...often, field: 'drives', worn: true });
    add('body', 'Its own body', a.note, a.drivesPerSec, 'second', length, [], '', a.floors, { ...often, field: 'drivesPerSec', worn: true });
    add('body', 'Its own body', `${a.note}, when it eases nothing`, a.ifNoRelief, 'go', 0, [], 'only when there was nothing to ease', undefined, { ...often, field: 'ifNoRelief' });
    if (a.sleepy) add('body', 'Its own body', a.note, { tiredness: a.sleepy }, 'go', 0, ['tiredness'], '', undefined, { ...often, field: 'sleepy' });
    add('body', 'Its own body', a.note, a.drifts, 'second', length, DRIVES, '', undefined, { ...often, field: 'drifts' });
  }
  // What each action takes out of it, by its effort row (Rob, 11/21). One source between them, the way exercise was: it
  // does one thing at a time, so the strongest counts.
  for (const verb of VERBS) {
    const effort = effortOf(g, verb);
    if (effort > 0) add('body', 'Its own body', `effort of a ${verb} (${Math.round(effort * 100) / 100})`, exertion(g, effort), 'go', 0, ['tiredness', 'hunger'], '', undefined, { verb, group: 'effort' });
  }

  // 4. What sim.ts does itself.
  for (const x of EXTRAS) {
    const before = out.length;
    const source = x.who === 'you' ? 'You' : x.who === 'body' ? 'Its own body' : KIND_NAMES[x.kind as KindName];
    const how = typeof x.how === 'function' ? x.how(g) : x.how;
    add(x.who, source, how, x.changes(g), x.per, x.lastsSec ? x.lastsSec(g) : LASTS_SEC, x.quiet, x.when ? x.when(g) : '', x.floors?.(g), { verb: x.sleep ? 'sleep' : undefined, modifier: x.modifier, every: x.every?.(g), atMost: x.atMost?.(g), worn: x.worn, empties: x.empties });
    // (EM: what you do, a pat, a scolding and your voice, are an action's numbers under `You`.)
    if (isYouAction(source, how)) {
      const raw = x.changes(g);
      for (const r of out.slice(before)) if (typeof raw[r.feeling] === 'number') Object.assign(r, { field: 'drives', given: raw[r.feeling] });
    }
    // What Rob can change under a key (overrides.ts's NEARBY): the game's number as its genome gives it, before any wear.
    if (isNearby(source, how)) {
      const raw = x.changes(g);
      for (const r of out.slice(before)) if (typeof raw[r.feeling] === 'number') Object.assign(r, { field: 'nearby', given: raw[r.feeling] });
    }
    // (And an action's variant by warmth, under the note the game does it by.)
    if (x.variant) {
      const raw = x.changes(g);
      for (const r of out.slice(before)) if (typeof raw[r.feeling] === 'number') Object.assign(r, { field: r.feeling === x.variant.sleepy ? 'sleepy' : 'drives', given: raw[r.feeling], noteKey: x.variant.note });
    }
  }

  // 5. Being low: each low state makes some other feelings build up (unpunished).
  for (const d of DRIVES) {
    const st = g.low.states[d];
    add('body', 'Its own body', `being in ${st.name} (low when ${FEELINGS[d]})`, st.drives, 'second', LASTS_SEC, DRIVES, `only while ${FEELINGS[d]} is low`);
  }

  // How often each can come round on its own (see the top of this file).
  const cycle = sleepCycleMin(g);
  const cycleWhy = `once a sleep, about every ${Math.round(cycle)} min (it has to get tired again: by itself, walking half the time and a jump a minute)`;
  const oftenOf = (e: Row): { often: number; oftenWhy: string } =>
    e.who === 'itself' ? { often: 1, oftenWhy: '' }
      : e.modifier ? { often: 0, oftenWhy: 'it changes how well another thing works, so it isn’t counted' }
      : e.every ? { often: e.every.min > 0 ? Math.min(1, 1 / e.every.min) : 0, oftenWhy: e.every.why }
      : e.needsYou ? { often: 0, oftenWhy: 'needs you to refill it' }
        : e.sleep ? { often: Number.isFinite(cycle) ? 1 / cycle : 0, oftenWhy: cycleWhy }
          : { often: 1, oftenWhy: '' };

  // Count each source once a side: its strongest. A thing is one source; each situation of its own body is one; and
  // since it sleeps in one place at a time, all the sleeps are one source too.
  const key = (e: Row): string => `${e.feeling}|${e.sleep ? 'sleep' : e.group ? e.group : e.who === 'body' ? e.how : e.source}|${e.dose > 0 ? '+' : '-'}`;
  const best = new Map<string, number>();
  out.forEach((e, i) => {
    if (e.who === 'you' || e.who === 'itself' || e.needsYou || e.modifier) return;
    const k = key(e);
    const j = best.get(k);
    if (j === undefined || Math.abs(e.dose) > Math.abs(out[j].dose)) best.set(k, i);
  });
  const counted = new Set(best.values());
  return out.map(({ sleep, needsYou, modifier, every, group: _, ...e }, i) => {
    const o = oftenOf({ ...e, sleep, needsYou, modifier, every });
    const sleepsElsewhere = sleep && !counted.has(i) && e.who !== 'you' && !modifier;
    // (HT's kinds are met only in the Hearth, which the score doesn't count yet: listed, so uses.ts can name their notes, not counted.)
    if (e.who === 'thing' && HT_SOURCES.has(e.source)) return { ...e, ...(e.field ? { key: effectKey(e.source, e.noteKey ?? e.how, e.feeling, e.field) } : {}), counted: false, often: 0, oftenWhy: 'only in the Hearth, which the score doesn\u2019t count yet' };
    return { ...e, ...(e.field ? { key: effectKey(e.source, e.noteKey ?? e.how, e.feeling, e.field) } : {}), counted: e.who === 'itself' || counted.has(i), often: o.often, oftenWhy: sleepsElsewhere ? `${o.oftenWhy}; it sleeps one place at a time` : o.oftenWhy };
  });
}

/**
 * Minutes between sleeps: from waking to sleepy, plus a sleep of middling length. Since the thirteenth pass it gets
 * tired as a busy critter does (Rob: getting about tires it): by itself, plus walking half the time and a jump a minute.
 */
export function sleepCycleMin(g: Genome = defaultGenome()): number {
  const t = g.chem.drives.tiredness;
  const perMin = (driftOf('tiredness', t.driftPerSec) * 60 + (exertion(g, g.body.walkEffortPerUnit * g.body.walkSpeed * 30 + effortOf(g, 'jump')).tiredness ?? 0)) * harmDial();
  if (perMin <= 0) return Infinity;
  return (g.body.sleepAbove - g.body.sleepWakeBelow) / perMin + (g.body.sleepMinSec + g.body.sleepMaxSec) / 2 / 60;
}

/**
 * How a feeling builds by itself, second by second as chemistry.ts has it, over 20 minutes. Boredom has a second line:
 * in a bare view it builds faster (thirteenth pass), up to `boredomBareTimes` as fast seeing nothing.
 */
function buildUp(
  g: Genome,
  d: DriveName,
): Pick<FeelingBalance, 'curve' | 'buildFrom' | 'lowInMin' | 'lowAt' | 'climbs' | 'curveBare' | 'lowInMinBare' | 'bareTimes' | 'bareBusyAt'> {
  const own = buildLine(g, d, 1);
  if (d !== 'boredom' || g.chem.boredomBareTimes === 1 || g.chem.boredomBusyAt <= 0) return own;
  const bare = buildLine(g, d, g.chem.boredomBareTimes);
  return { ...own, curveBare: bare.curve, lowInMinBare: bare.lowInMin, bareTimes: g.chem.boredomBareTimes, bareBusyAt: g.chem.boredomBusyAt };
}

function buildLine(g: Genome, d: DriveName, pace: number): { curve: number[]; buildFrom: number; lowInMin: number; lowAt: number; climbs: boolean } {
  const gene = g.chem.drives[d];
  const drift = driftOf(d, gene.driftPerSec);
  const climbs = gene.climbShare > 0 && drift <= 0;
  const from = climbs ? Math.min(1, gene.climbsAbove + 0.01) : gene.start;
  const fade = gene.halfLifeSec > 0 ? Math.pow(0.5, 1 / gene.halfLifeSec) : 1;
  let x = from;
  let low = -1;
  const curve = [round(x)];
  for (let sec = 1; sec <= 20 * 60; sec++) {
    let next = x + drift * pace * (drift > 0 ? harmDial() : 1);
    if (gene.climbShare > 0 && x > gene.climbsAbove) next += gene.climbShare * x * harmDial();
    x = Math.min(1, Math.max(0, next * fade));
    if (low < 0 && x >= g.low.above) low = sec / 60;
    if (sec % 30 === 0) curve.push(Math.round(x * 1000) / 1000);
  }
  return { curve, buildFrom: round(from), lowInMin: low < 0 ? -1 : Math.round(low * 10) / 10, lowAt: g.low.above, climbs };
}

/** One row per feeling: the two sides, the score, and the strongest of each. */
export function feelingBalance(g: Genome = defaultGenome(), given: FeelingEffect[] = feelingEffects(g)): FeelingBalance[] {
  // The harm dial (harm.ts) scales every rise, so the score, the totals and the build-up are what lands. The rows of
  // `feelingEffects`, and the one number a card names, stay the game's own: the ones Rob edits.
  const dial = harmDial();
  const effects = dial === 1 ? given : given.map((e) => (e.dose > 0 ? { ...e, dose: round(e.dose * dial), amount: round(e.amount * dial) } : e));
  return DRIVES.map((d) => {
    const mine = effects.filter((e) => e.feeling === d);
    const natural = mine.filter((e) => e.who === 'itself').reduce((s, e) => s + e.dose, 0);
    const up = mine.filter((e) => e.counted && e.who !== 'itself' && e.dose > 0 && e.often > 0);
    const down = mine.filter((e) => e.counted && e.who !== 'itself' && e.dose < 0 && e.often > 0);
    const raised = round(Math.max(0, natural) + up.reduce((s, e) => s + e.dose * e.often, 0));
    const eased = round(-Math.min(0, natural) - down.reduce((s, e) => s + e.dose * e.often, 0));
    const hi = Math.max(raised, eased);
    const score = hi > 0 ? Math.round((100 * Math.min(raised, eased)) / hi) : 100;
    const lean: Lean = score >= EVEN_FROM ? 'about even' : `${score >= A_LITTLE_FROM ? 'a little' : 'too'} ${eased > raised ? 'easy' : 'hard'}`;
    const name = (e: FeelingEffect | undefined): string => (e ? `${what(e)} (${e.dose > 0 ? '+' : '−'}${round(Math.abs(e.dose) / (e.dose > 0 ? dial : 1))})` : 'nothing');
    const strongest = (list: FeelingEffect[]): FeelingEffect | undefined => list.slice().sort((a, b) => Math.abs(b.dose) - Math.abs(a.dose))[0];
    const yours = strongest(mine.filter((e) => e.who === 'you' && e.dose < 0));
    return {
      feeling: d,
      label: label(d),
      natural: round(natural),
      raised,
      eased,
      score,
      lean,
      raisers: up.length,
      easers: down.length,
      topRaiser: name(strongest(up)),
      topEaser: name(strongest(down)),
      youEase: yours ? round(-yours.dose) : 0,
      youEaseHow: yours ? yours.how : '',
      ...(score >= EVEN_FROM ? { fix: '', fixScore: score } : fixFor(natural, up, down, raised, eased)),
      ...buildUp(g, d),
    };
  });
}

const what = (e: FeelingEffect): string => (e.who === 'body' ? e.how : `${e.source}: ${e.how}`);
const scoreOf = (raised: number, eased: number): number => {
  const hi = Math.max(raised, eased);
  return hi > 0 ? Math.round((100 * Math.min(raised, eased)) / hi) : 100;
};

/**
 * The one number to change to bring a feeling to about even. Every counted source is a lever, and so is its build-up
 * by itself: weaken one on the heavy side or strengthen one on the light side. Of the levers that reach FIX_AIM within
 * FIX_MOST, the one that changes least (by ratio, either way) wins; if none does, the one that gets nearest at FIX_MOST.
 * (Weakening a source that acts in more than one way assumes the others weaken with it, as the candle's burns do.)
 */
function fixFor(natural: number, up: FeelingEffect[], down: FeelingEffect[], raised: number, eased: number): { fix: string; fixScore: number } {
  // `size`: what it counts for in a minute; `shown`: one go, as the dashboard lists it (the same change in ×).
  type Lever = { label: string; size: number; shown: number; raises: boolean; natural: boolean };
  const levers: Lever[] = [
    // (A raise is shown as the game's own number, the one Rob edits, not what the dial lets land.)
    ...up.map((e) => ({ label: what(e), size: e.dose * e.often, shown: e.dose / harmDial(), raises: true, natural: false })),
    ...down.map((e) => ({ label: what(e), size: -e.dose * e.often, shown: -e.dose, raises: false, natural: false })),
  ];
  if (natural !== 0) levers.push({ label: 'its build-up by itself', size: Math.abs(natural), shown: Math.abs(natural) / (natural > 0 ? harmDial() : 1), raises: natural > 0, natural: true });
  const heavyIsRaised = raised > eased;
  const heavy = Math.max(raised, eased);
  const light = Math.min(raised, eased);
  const aim = FIX_AIM / 100;
  type Pick = { lever: Lever; factor: number; score: number; reaches: boolean };
  const picks: Pick[] = levers.filter((l) => l.size > 0).map((lever) => {
    const onHeavy = lever.raises === heavyIsRaised;
    // Weaken a heavy-side lever until heavy = light / aim, or strengthen a light-side one until light = aim × heavy.
    const want = onHeavy ? lever.size - (heavy - light / aim) : lever.size + (aim * heavy - light);
    const factor = want / lever.size;
    const reaches = onHeavy ? factor >= 1 / FIX_MOST : factor <= FIX_MOST;
    const f = reaches ? factor : onHeavy ? 1 / FIX_MOST : FIX_MOST;
    const change = lever.size * (f - 1);
    const r = raised + (lever.raises ? change : 0);
    const e = eased + (lever.raises ? 0 : change);
    return { lever, factor: f, score: scoreOf(r, e), reaches };
  });
  const reach = picks.filter((p) => p.reaches).sort((a, b) => Math.abs(Math.log(a.factor)) - Math.abs(Math.log(b.factor)));
  const best = reach[0] ?? picks.sort((a, b) => b.score - a.score)[0];
  if (!best) return { fix: '', fixScore: scoreOf(raised, eased) };
  const { lever, factor } = best;
  const more = factor > 1;
  const sign = lever.raises ? '+' : '−';
  const num = (x: number): string => `${sign}${Math.round(x * 100) / 100}`;
  const times = factor >= 1 ? Math.round(factor * 10) / 10 : Math.round(factor * 100) / 100;
  const change = lever.natural
    ? `let it build up by itself ${more ? 'faster' : 'slower'}, ${num(lever.shown)} → ${num(lever.shown * factor)} a minute (×${times})`
    : `${lever.label}: ${lever.raises ? 'raise' : 'ease'} it ${more ? 'more' : 'less'}, ${num(lever.shown)} → ${num(lever.shown * factor)} a go (×${times})`;
  const fix = best.reaches
    ? change[0].toUpperCase() + change.slice(1) + '.'
    : `No one number evens it within ${FIX_MOST}×. Nearest: ${change}.`;
  return { fix, fixScore: best.score };
}

// --- What catches its eye (Rob, 11/20: the dashboard should show visibility too) --------------------------------
//
// Where it looks is chosen from what it feels and hears, plus how much each thing catches its eye right now
// (`visibility` in sim.ts): nearness, moving, what a thing gives off (its `senses` in world.ts: light, sound, smell,
// colour, moving by itself), the light of other things on it, and something that just happened to it (dropped, popped,
// filled). These are those numbers, read from the same places. Each says which sense it is about.

/** Which sense a way of catching the eye is about (Rob, 11/21). 'near' is nearness and how far it sees; 'you', what you do. */
export type EyeSense = 'near' | 'motion' | 'light' | 'sound' | 'smell' | 'colour' | 'you';

export interface EyeEffect {
  who: Who;
  /** The thing, or "Any thing", "Its own eyes", "You". */
  source: string;
  how: string;
  /** How much more it catches the eye (attention's pull, the same scale as a word or a pointing). */
  pull: number;
  /** 'always': while it's there (in that state). 'event': when it happens, fading. 'light': on things near it. */
  kind: 'always' | 'event' | 'light' | 'sight';
  /** Which sense it is about. */
  sense: EyeSense;
  when: string;
}

interface EyeExtra {
  who: Who;
  kind?: KindName;
  source?: string;
  how: string;
  pull: (g: Genome) => number;
  type: EyeEffect['kind'];
  sense: EyeSense;
  when?: (g: Genome) => string;
}

/** C3b's rows (helping.ts): each comes round only with two critters, so none is counted. */
function c3bExtras(): Extra[] {
  const twoOnly = { every: () => ({ min: 0, why: 'only with two critters in the room' }) };
  const share = (g: Genome): string => `${g.faces.catchShare} of the other's, never past ${g.faces.catchCap}`;
  return [
    { who: 'thing', kind: 'critter', how: 'its scared face, read: catching the fright', per: 'go', changes: (g) => ({ fear: g.faces.catchCap * g.faces.catchShare }), when: share, ...twoOnly },
    { who: 'thing', kind: 'critter', how: 'its upset, sore, lonely or hungry face, read: catching the upset', per: 'go', changes: (g) => ({ distress: g.faces.catchCap * g.faces.catchShare }), when: share, ...twoOnly },
    { who: 'thing', kind: 'critter', how: 'its content face, read', per: 'go', changes: (g) => ({ distress: -g.faces.contentEase }), ...twoOnly },
    {
      who: 'thing', kind: 'critter', how: 'comforted by it (a nuzzle while its face showed it needed one)', per: 'go',
      changes: (g) => ({ loneliness: -g.chem.patLonelinessRelief * g.faces.comfortShare, fear: -g.chem.patFearRelief * g.faces.comfortShare, distress: -g.chem.patUpsetRelief * g.faces.comfortShare, pain: -g.chem.patSoreRelief * g.faces.comfortShare, boredom: -g.chem.patBoredomRelief * g.faces.comfortShare }),
      quiet: ['fear', 'distress', 'pain', 'boredom'], floors: (g) => soothedFloors(g), when: (g) => `${g.faces.comfortShare} of a pat`, ...twoOnly,
    },
    { who: 'thing', kind: 'critter', how: 'comforting it: what it caught eases', per: 'go', changes: (g) => ({ fear: -g.faces.catchCap, distress: -g.faces.catchCap }), when: () => 'by what it caught, at most the middle', ...twoOnly },
    { who: 'thing', kind: 'critter', how: 'bringing it food: what it caught eases', per: 'go', changes: (g) => ({ fear: -g.faces.catchCap, distress: -g.faces.catchCap }), when: (g) => `by what it caught, at most the middle; only while its own hunger is under ${g.faces.giveBelow}`, ...twoOnly },
  ];
}

/** The eye-catches sim.ts applies itself. Like EXTRAS: add one here when a pass adds one there. */
const EYE_EXTRAS: EyeExtra[] = [
  { who: 'thing', source: 'Any thing', how: 'put down in front of it (by you, or it drops it)', pull: (g) => g.world.dropCatch, type: 'event', sense: 'motion', when: (g) => `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  { who: 'thing', source: 'Any thing', how: 'thrown', pull: (g) => g.world.throwCatch, type: 'event', sense: 'motion', when: (g) => `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  { who: 'thing', source: 'Any thing', how: 'moving (rolling, flying, nudged, carried by you)', pull: (g) => g.brain.movementPull, type: 'event', sense: 'motion', when: () => 'while it moves' },
  { who: 'thing', kind: 'jack', how: 'pops open', pull: (g) => g.world.popCatch, type: 'event', sense: 'sound', when: (g) => `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  { who: 'thing', kind: 'soup', how: 'you fill it', pull: (g) => g.world.fillCatch, type: 'event', sense: 'smell', when: (g) => `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  { who: 'thing', kind: 'jambox', how: 'its music starts', pull: (g) => g.world.musicCatch, type: 'event', sense: 'sound', when: (g) => `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  { who: 'thing', kind: 'doll', how: 'a squeak', pull: (g) => g.world.squeakDrawsEye, type: 'event', sense: 'sound', when: (g) => `fades by half every ${g.world.squeakHalfLifeSec} s` },
  { who: 'thing', source: 'Any thing', how: 'a glimmer: next to a thing it goes with (doll and bed, water and plant, plant under a window)', pull: (g) => g.world.glimmerCatch, type: 'event', sense: 'light', when: (g) => `the sparkle lasts ${g.world.glimmerSec} s; fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  { who: 'thing', kind: 'lamp', how: 'switched on: the blobs start', pull: (g) => g.world.lampOnCatch, type: 'event', sense: 'light', when: (g) => `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  // H2a: a loaf coming out of the bread box, and the fountain filling the urn.
  { who: 'thing', kind: 'bread', how: 'comes out of the bread box', pull: (g) => g.world.fillCatch, type: 'event', sense: 'motion', when: (g) => `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  { who: 'thing', kind: 'urn', how: 'the fountain fills it', pull: (g) => g.world.fillCatch, type: 'event', sense: 'motion', when: (g) => `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  { who: 'thing', kind: 'platform', how: 'up there, everything counts as near', pull: (g) => g.brain.proximityPull * g.world.platformSight, type: 'sight', sense: 'near', when: () => 'while it is up there; it sees the whole room' },
  { who: 'body', source: 'Its own eyes', how: 'nearness', pull: (g) => g.brain.proximityPull, type: 'sight', sense: 'near', when: (g) => `right beside it; nothing at ${g.brain.proximityRange} steps` },
  { who: 'body', source: 'Its own eyes', how: 'sight', pull: () => 0, type: 'sight', sense: 'near', when: (g) => `it sees ${Math.round(g.brain.sightShare * 100)}% of the room's width each way; up on the platform, all of it` },
  { who: 'you', source: 'You', how: 'you tap a thing (pointing)', pull: (g) => g.brain.pointPull, type: 'event', sense: 'you', when: (g) => `only within its sight; it looks ${Math.round(g.brain.tapSeeNear * 100)}% of the time close by, ${Math.round(g.brain.tapSeeFar * 100)}% at the edge of its sight, for about 3 s; it goes there ${Math.round(g.brain.tapGoNear * 100)}% to ${Math.round(g.brain.tapGoFar * 100)}%` },
  { who: 'you', source: 'You', how: 'you snap for a thing', pull: (g) => g.brain.pointPull, type: 'event', sense: 'you', when: (g) => `only within its sight; it comes ${Math.round(g.brain.snapComeNear * 100)}% of the time close by, ${Math.round(g.brain.snapComeFar * 100)}% at the edge of its sight; fades by half every ${g.brain.pointHalfLifeSec} s` },
  { who: 'you', source: 'You', how: 'you hold a thing up and speak of it', pull: (g) => g.brain.showPull, type: 'event', sense: 'you', when: (g) => `nothing while you only carry it; fades by half every ${g.brain.showHalfLifeSec} s` },
  { who: 'you', source: 'You', how: 'you say a word it knows for a thing', pull: (g) => g.brain.wordPull, type: 'event', sense: 'you', when: (g) => `fades by half every ${g.brain.heardHalfLifeSec} s` },
];

/** Everything that makes a thing catch its eye, with how much. */
export function eyeEffects(g: Genome = defaultGenome()): EyeEffect[] {
  const out: EyeEffect[] = [];
  for (const kind of SCORED_KINDS.filter((k) => !HT_KINDS.includes(k))) {
    const who: Who = kind === 'hand' ? 'you' : 'thing';
    const source = who === 'you' ? 'You' : KIND_NAMES[kind];
    const states = KIND_DEFS[kind].states.length ? KIND_DEFS[kind].states : [''];
    for (const state of states) {
      const def = CLASS_DEFS[KIND_DEFS[kind].classFor(state)];
      const now = state ? `while ${state === 'flower' ? 'in flower' : state}` : '';
      // What it gives off (its `senses`): every thing's the same way.
      const sn = def.senses ?? {};
      if (sn.moves) out.push({ who, source, how: `moving by itself (${sn.moves})`, pull: round(g.brain.movementPull), kind: 'always', sense: 'motion', when: now });
      const light = sn.light?.(g);
      if (light) {
        out.push({ who, source, how: 'its light', pull: round(light.glow), kind: 'always', sense: 'light', when: now });
        out.push({ who, source, how: 'its light, on things near it', pull: round(light.lights), kind: 'light', sense: 'light', when: `${now ? `${now}; ` : ''}within ${light.range} steps, the nearer the more (where two lights overlap, the stronger)` });
      }
      const sound = sn.sound?.(g);
      if (sound) out.push({ who, source, how: 'its sound', pull: round(sound.pull), kind: 'always', sense: 'sound', when: now });
      const smell = sn.aroma?.(g).pull;
      if (smell) out.push({ who, source, how: 'its smell', pull: round(smell), kind: 'always', sense: 'smell', when: now });
      const colour = sn.colour?.(g);
      if (colour) out.push({ who, source, how: 'its colour', pull: round(colour), kind: 'always', sense: 'colour', when: now });
      for (const verb of VERBS) {
        const found = def.affordances[verb];
        if (!found) continue;
        const a: Affordance = typeof found === 'function' ? found(g) : found;
        if (a.catches) out.push({ who, source, how: a.note.replace('{thing}', KIND_NAMES[kind].toLowerCase()), pull: a.catches, kind: 'event', sense: 'motion', when: `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` });
      }
    }
  }
  for (const x of EYE_EXTRAS) {
    const source = x.source ?? KIND_NAMES[x.kind as KindName];
    out.push({ who: x.who, source, how: x.how, pull: round(x.pull(g)), kind: x.type, sense: x.sense, when: x.when ? x.when(g) : '' });
  }
  return out;
}

// --- The grid: each source against each feeling, at a glance ------------------------------------------------------

export interface GridCell {
  /** The strongest way it eases the feeling, one go, as a positive number. 0 if it doesn't. */
  ease: number;
  /** The strongest way it raises the feeling, one go. 0 if it doesn't. */
  raise: number;
  /** How many ways it changes the feeling. */
  ways: number;
}

export interface GridRow {
  source: string;
  who: Who;
  cells: Record<DriveName, GridCell>;
  /** The most it catches the eye in any one way, and how. */
  eye: number;
  eyeHow: string;
}

/** One row per source (each thing, then its own body, the feelings by themselves, and you), one cell per feeling. */
export function effectGrid(effects: FeelingEffect[] = feelingEffects(), eyes: EyeEffect[] = eyeEffects()): GridRow[] {
  const things = SCORED_KINDS.filter((k) => k !== 'hand').map((k) => KIND_NAMES[k]);
  // Its own body gets a row per thing it does (Rob, 11/20: walking and exercise were lost in one row).
  const bodyRow = (e: FeelingEffect): string => (/^being in /.test(e.how) ? 'Being low' : /^exercise/.test(e.how) ? 'Exercise (jump, throw, climb)' : cap(e.how.replace(/, when it eases nothing$/, '')));
  const bodyRows = [...new Set(effects.filter((e) => e.source === 'Its own body').map(bodyRow))];
  const sources: { source: string; who: Who; pick: (e: FeelingEffect) => boolean }[] = [
    ...things.map((source) => ({ source, who: 'thing' as Who, pick: (e: FeelingEffect) => e.source === source })),
    { source: 'Any thing', who: 'thing', pick: (e) => e.source === 'Any thing' },
    ...bodyRows.map((r) => ({ source: `Body: ${r.toLowerCase()}`, who: 'body' as Who, pick: (e: FeelingEffect) => e.source === 'Its own body' && bodyRow(e) === r })),
    { source: 'Its own eyes', who: 'body', pick: () => false },
    { source: 'By itself', who: 'itself', pick: (e) => e.source === 'By itself' },
    { source: 'You', who: 'you', pick: (e) => e.source === 'You' },
  ];
  return sources
    .map(({ source, who, pick }) => {
      const mine = effects.filter(pick);
      const cells = Object.fromEntries(
        DRIVES.map((d) => {
          const f = mine.filter((e) => e.feeling === d);
          const ease = Math.max(0, ...f.filter((e) => e.dose < 0).map((e) => -e.dose));
          const raise = Math.max(0, ...f.filter((e) => e.dose > 0).map((e) => e.dose));
          return [d, { ease: round(ease), raise: round(raise), ways: f.length }];
        }),
      ) as Record<DriveName, GridCell>;
      const seen = eyes.filter((e) => e.source === source).sort((a, b) => b.pull - a.pull)[0];
      return { source, who, cells, eye: seen ? seen.pull : 0, eyeHow: seen ? seen.how : '' };
    })
    .filter((r) => r.eye > 0 || DRIVES.some((d) => r.cells[d].ways > 0));
}
