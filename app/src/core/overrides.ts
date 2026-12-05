// The tuned numbers for what things do to the critter's feelings (the dashboard's edit mode).
//
// An effect is one number of one affordance: "Apple / ate the food / hunger / drives". `effectKey` names it, the same way
// for balance.ts's rows (so the page matches the dashboard's "By thing") and for the game, which swaps the number in at
// the end of `affordanceFor` (things/affordance.ts), after the warmth variants. Only the game's entry (view/main.ts) and
// `npm run measure` call `setEffectOverrides`; the tests never do, so they run on the game's own numbers.
// Light on purpose: no imports of the sim, so things/affordance.ts can use it.

import { KIND_NAMES } from './kindnames.ts';
import { DRIVES, type DriveName, type KindName, type VerbName } from './types.ts';
import type { Affordance, DriveChanges } from './world.ts';

/** Which number of the affordance: a go, per second while it lasts, only when it eased nothing, sleepiness, build-ups. */
export type EffectField = 'drives' | 'drivesPerSec' | 'ifNoRelief' | 'sleepy' | 'drifts' | 'nearby';

/** The numbers the dashboard's edit mode accepts (a feeling runs 0 to 1, so a go bigger than this is nonsense). */
export const EFFECT_MIN = -2;
export const EFFECT_MAX = 2;

export const BODY_SOURCE = 'Its own body';
const NOTHING_EASED = ', when it eases nothing';

export function effectKey(source: string, how: string, feeling: DriveName, field: EffectField): string {
  return `${source}|${how}|${feeling}|${field}`;
}

/** What balance.ts calls a thing's action: the note in plain words (the plant's look says which state). */
export function howOf(kind: KindName, state: string, verb: VerbName, note: string): string {
  return note.replace('{thing}', KIND_NAMES[kind].toLowerCase()) + (kind === 'plant' && state !== 'flower' && verb === 'look' ? ` (${state})` : '');
}

/**
 * The nearby effects edit mode can change: what a thing does to the feelings by being near (its sound, glow, music, squeak),
 * under the same source and words balance.ts lists them by. `nearbyChanges` is the one hook the game's code calls
 * with its own numbers: a feeling he set takes his number (0 takes it away), one the effect doesn't touch yet is added.
 * The caller applies its own wear and distance fall-off afterwards, so an added feeling fades like the main one.
 */
export const NEARBY = {
  squeak: ['Doll', 'a squeak (you press it, or it squeezes the doll)'],
  glow: ['Candle', 'in the lit candle’s glow'],
  flame: ['Candle', 'right by the lit flame'],
  musicFar: ['Jambox', 'its music, a little way off'],
  musicClose: ['Jambox', 'its music, too close'],
  musicMuch: ['Jambox', 'too much music'],
  fountain: ['Fountain', 'hearing the fountain'],
  // (GH: "pouring water on critter should decrease scared and upset": a pour of the watering can on it.)
  pouredOn: ['Watering can', 'poured on it'],
} as const;
export type NearbyName = keyof typeof NEARBY;
export function isNearby(source: string, how: string): boolean {
  return Object.values(NEARBY).some(([s, h]) => s === source && h === how);
}
export function nearbyChanges(which: NearbyName, base: DriveChanges): DriveChanges {
  const [source, how] = NEARBY[which];
  return changesFor(source, how, 'nearby', base);
}
/** The feelings set on one effect of one source (a feeling set takes the tuned number, 0 takes it away, one it doesn't touch is added). */
function changesFor(source: string, how: string, field: EffectField, base: DriveChanges): DriveChanges {
  if (!any) return base;
  let out: DriveChanges | null = null;
  for (const d of DRIVES) {
    const v = overrides[effectKey(source, how, d, field)];
    if (typeof v !== 'number') continue;
    out = out ?? { ...base };
    if (v === 0) delete out[d];
    else out[d] = v;
  }
  return out ?? base;
}

/**
 * What you do that isn't an action of the hand (EM): a pat, a scold and each thing you say, under the source `You`
 * beside "came to your hand". Keys `You|a pat|loneliness|drives`, a minus easing and a plus raising, as for any action. The
 * game's own numbers are the genome's (`chem.patLonelinessRelief` and so on); commands.ts reads them through `youChanges`.
 */
export const YOU = { pat: 'a pat', scold: 'a scolding', voice: 'your voice (anything you say)' } as const;
export type YouName = keyof typeof YOU;
export const YOU_SOURCE = 'You';
export function isYouAction(source: string, how: string): boolean {
  return source === YOU_SOURCE && Object.values(YOU).some((h) => h === how);
}
export function youChanges(which: YouName, base: DriveChanges): DriveChanges {
  return changesFor(YOU_SOURCE, YOU[which], 'drives', base);
}

/**
 * The other critter's company (EM). Its two actions (coming to it, nuzzling it) are the class's own, so they take the tuned
 * numbers like any action's; the nuzzled one's relief and the stranger's fear are the same kind of key under the same source.
 */
export const COMPANY_SOURCE = KIND_NAMES.critter;
export const NUZZLED_HOW = 'nuzzled by the other critter';
export const STRANGER_HOW = 'a stranger close by';
export const nuzzledChanges = (base: DriveChanges): DriveChanges => changesFor(COMPANY_SOURCE, NUZZLED_HOW, 'drives', base);
/** How fast a stranger close by frightens it, a second (the genome's `strangerFearPerSec`), from the tuned number if one is set. */
export function strangerFearPerSec(given: number): number {
  return any ? overrides[effectKey(COMPANY_SOURCE, STRANGER_HOW, 'fear', 'drivesPerSec')] ?? given : given;
}
/** Is this one of the company effects that has no action behind it (so the page lists it by its own rows)? */
export function isCompanyEffect(source: string, how: string): boolean {
  return source === COMPANY_SOURCE && (how === NUZZLED_HOW || how === STRANGER_HOW);
}
/** Numbers of the company with no feeling in them: key `Company|buildUpCancelled`. */
export const COMPANY_NAMES = ['strangerFearMax', 'buildUpCancelled'] as const;
export type CompanyName = (typeof COMPANY_NAMES)[number];
/** The game's own: close by, loneliness doesn't build up at all (the whole of it is cancelled). */
export const COMPANY_GIVEN: Record<CompanyName, number> = { strangerFearMax: 0.25, buildUpCancelled: 1 };
export const COMPANY_LIMITS = { min: 0, max: 1 };
export const companyKey = (name: CompanyName): string => `Company|${name}`;
export const companyKeyName = (key: string): CompanyName | null => COMPANY_NAMES.find((n) => companyKey(n) === key) ?? null;
/** The tuned number for the company if one is set, else the game's (`given`). */
export function companyOf(name: CompanyName, given: number): number {
  if (!any) return given;
  const v = overrides[companyKey(name)];
  return typeof v === 'number' ? v : given;
}

/**
 * How fast each feeling builds up by itself, a second (`chem.drives.<feeling>.driftPerSec`): key `Build-up|hunger`. Read
 * wherever the game reads the gene (chemistry, pair, balance), so it reaches critters already alive.
 */
export const BUILD_LIMITS = { min: 0, max: 0.05 };
export const buildUpKey = (d: DriveName): string => `Build-up|${d}`;
export function buildUpKeyFeeling(key: string): DriveName | null {
  return DRIVES.find((d) => buildUpKey(d) === key) ?? null;
}
/** The tuned build-up for a feeling if one is set, else the game's (`given`, the gene's `driftPerSec`). */
export function driftOf(d: DriveName, given: number): number {
  if (!any) return given;
  const v = overrides[buildUpKey(d)];
  return typeof v === 'number' ? v : given;
}

/**
 * The death clock (`low.deathAt`, `low.deathAfterSec`): keys `Death clock|deathAt` (the level, 0.5 to 1) and
 * `Death clock|deathAfterSec` (how long it must stay there, 30 to 1800 s).
 */
export const DEATH_NAMES = ['deathAt', 'deathAfterSec'] as const;
export type DeathName = (typeof DEATH_NAMES)[number];
export const DEATH_LIMITS: Record<DeathName, { min: number; max: number }> = { deathAt: { min: 0.5, max: 1 }, deathAfterSec: { min: 30, max: 1800 } };
export const deathKey = (name: DeathName): string => `Death clock|${name}`;
export const deathKeyName = (key: string): DeathName | null => DEATH_NAMES.find((n) => deathKey(n) === key) ?? null;
export function deathOf(name: DeathName, given: number): number {
  if (!any) return given;
  const v = overrides[deathKey(name)];
  return typeof v === 'number' ? v : given;
}
/**
 * How far a reach goes: the tuned number if set, else the game's (`given`). Keys `<Thing>|<what>|range`: `nearby` (Fountain,
 * Jambox: where their sound does something), `wind` (Fan bot: where it blows out a flame), `lull` (Fountain: where it
 * lulls to sleep), `smell` (Soup, Fruit: how far the smell is drawn; the sim has no smell range).
 */
export type ReachWhat = 'nearby' | 'wind' | 'lull' | 'smell';
export const rangeKey = (kind: KindName, what: ReachWhat): string => `${KIND_NAMES[kind]}|${what}|range`;
export function rangeOf(kind: KindName, what: ReachWhat, given: number): number {
  if (!any) return given;
  const v = overrides[rangeKey(kind, what)];
  return typeof v === 'number' ? v : given;
}
/** How near a thing's nearby effect reaches: the tuned number if set. (Key `Fountain|nearby|range`.) */
export function nearRangeOf(kind: 'fountain' | 'jambox', given: number): number {
  return rangeOf(kind, 'nearby', given);
}

let overrides: Readonly<Record<string, number>> = {};
let any = false;

/** Use the tuned numbers (a map of effect key to number). Pass `{}` to go back to the game's own. */
export function setEffectOverrides(map: Readonly<Record<string, number>>): void {
  overrides = map;
  any = Object.keys(map).length > 0;
  version++;
}

/** What edit mode can set on what a thing gives off (its `senses`): key `Lava lamp|light|range`. The same map and file as the feelings. */
export type SenseField = 'range' | 'restShare' | 'keepsAwake' | 'strength';
export const SENSE_LIMITS: Record<SenseField, { min: number; max: number }> = {
  range: { min: 0, max: 230 },
  restShare: { min: 0, max: 1 },
  keepsAwake: { min: 0, max: 230 },
  // (A heat's: what it adds to the air right by it, 1 the whole bar; below 0 it cools.)
  strength: { min: -1, max: 1 },
};
export function senseKey(kind: KindName, sense: 'light' | 'sound' | 'heat', field: SenseField): string {
  return `${KIND_NAMES[kind]}|${sense}|${field}`;
}
/** Is this key a sense number (three parts), and a number in its limits? */
export function senseKeyField(key: string): SenseField | null {
  const f = key.split('|');
  return f.length === 3 && f[2] in SENSE_LIMITS ? (f[2] as SenseField) : null;
}
/** The tuned number for a sense of a thing, if one is set. */
export function senseOverride(kind: KindName, sense: 'light' | 'sound' | 'heat', field: SenseField): number | undefined {
  if (!any) return undefined;
  const v = overrides[senseKey(kind, sense, field)];
  return typeof v === 'number' ? v : undefined;
}
/** How far a thing's light reaches (the tuned number if set, else the game's): for the glow drawn and the candle's soothing glow. */
export function lightRangeOf(kind: KindName, given: number): number {
  return senseOverride(kind, 'light', 'range') ?? given;
}
/**
 * How hot things are (the temperatures should be editable), 0 coldest to 1 hottest: key `Temperature|hotSoup`.
 * The game's own numbers are the genome's (`heat`, and `sick.fever` for a fever); these are swapped in where they're read,
 * so they reach saved critters too.
 */
export const TEMP_NAMES = ['hotSoup', 'coldSoup', 'roomAir', 'fountainWater', 'iceboxCold', 'fever'] as const;
export type TempName = (typeof TEMP_NAMES)[number];
export const TEMP_LIMITS = { min: 0, max: 1 };
/** (A fever only warms: its lowest is the middle of the bar, no fever heat at all.) */
export const tempLimits = (name: TempName): { min: number; max: number } => (name === 'fever' ? { min: 0.5, max: 1 } : TEMP_LIMITS);
export const tempKey = (name: TempName): string => `Temperature|${name}`;
/** Is this key a temperature, and which? */
export function tempKeyName(key: string): TempName | null {
  return TEMP_NAMES.find((n) => tempKey(n) === key) ?? null;
}
/** The tuned temperature if one is set, else the game's. */
export function tempOf(name: TempName, given: number): number {
  if (!any) return given;
  const v = overrides[tempKey(name)];
  return typeof v === 'number' ? v : given;
}
/** How far from the middle to hot a fever warms the body (`warmShare`), from the tuned temperature if one is set. */
export function feverShare(given: number): number {
  return (tempOf('fever', 0.5 + given * 0.5) - 0.5) / 0.5;
}
/** Bumped whenever the numbers change, so world.ts's wrapped senses are rebuilt. */
let version = 0;
export const overridesVersion = (): number => version;
export const anyOverrides = (): boolean => any;

export function effectOverrides(): Readonly<Record<string, number>> {
  return overrides;
}

/**
 * Which number a feeling the action doesn't affect yet goes in: the go (`drives`), unless the action only has something
 * that lasts (`drivesPerSec`). An action with neither gets `drives`. Shared with the page's rows (effect-rows.ts, looks.mjs).
 */
export function newFeelingField(a: Affordance): 'drives' | 'drivesPerSec' {
  return a.drivesPerSec && !a.drives ? 'drivesPerSec' : 'drives';
}

/**
 * The affordance with the tuned numbers in, for this thing doing this verb. Same object back when there are none.
 * Any of the seven feelings can be set on an action, not only the ones it has (in its `newFeelingField`). A 0 means none:
 * the feeling is taken out, so nothing else reads a "change of 0" (and an action whose only easing was zeroed isn't
 * judged as having eased nothing, unless he set its own "when it eases nothing" numbers).
 */
export function withOverrides(a: Affordance | null, kind: KindName | null, state: string, verb: VerbName): Affordance | null {
  if (!a || !any) return a;
  const sources = [kind === 'hand' ? 'You' : kind ? KIND_NAMES[kind] : BODY_SOURCE, BODY_SOURCE];
  const lookup = (field: EffectField, feeling: DriveName): number | undefined => {
    for (const source of sources) {
      const how = source === BODY_SOURCE ? a.note : howOf(kind as KindName, state, verb, a.note);
      const v = overrides[effectKey(source, field === 'ifNoRelief' ? how + NOTHING_EASED : how, feeling, field)];
      if (typeof v === 'number') return v;
    }
    return undefined;
  };
  let out: Affordance | null = null;
  const addField = newFeelingField(a);
  const change = (field: 'drives' | 'drivesPerSec' | 'ifNoRelief' | 'drifts'): void => {
    const was = a[field];
    const adds = field === addField;
    if (!was && !adds) return;
    let next: DriveChanges | null = null;
    for (const d of DRIVES) {
      if (!(was && d in was) && !adds) continue;
      const v = lookup(field, d);
      if (v === undefined) continue;
      next = next ?? { ...was };
      if (v === 0) delete next[d];
      else next[d] = v;
    }
    if (next) out = { ...(out ?? a), [field]: Object.keys(next).length ? next : undefined };
  };
  change('drives');
  change('drivesPerSec');
  change('ifNoRelief');
  change('drifts');
  if (a.sleepy) {
    const v = lookup('sleepy', 'tiredness');
    if (v !== undefined) out = { ...(out ?? a), sleepy: v };
  }
  // The tuned numbers took away the only thing that eased: that is "no easing", not "it ate and it didn't help".
  const now = out as Affordance | null;
  if (now && a.ifNoRelief && now.ifNoRelief === a.ifNoRelief) {
    const eased = (x: Affordance): boolean => Object.values(x.drives ?? {}).some((v) => v < 0);
    if (eased(a) && !eased(now) && !DRIVES.some((d) => lookup('ifNoRelief', d) !== undefined)) out = { ...now, ifNoRelief: undefined };
  }
  return out ?? a;
}
