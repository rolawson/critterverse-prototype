// The body: a handful of chemicals with levels from 0 to 1.
//
// The one rule that matters: nothing rewards the pet directly.
// Things that happen raise or reduce drives. The change in the drive is what releases
// reward or punishment:
//   - a drive pushed UP by something that happened releases punishment;
//   - a drive that actually goes DOWN releases reward;
//   - reducing a drive that isn't there does nothing, so food only pays when hungry.

import type { Critter, DriveName, SimEvent, SimState } from './types.ts';
import { DRIVES, TICK_HZ } from './types.ts';
import type { DriveChanges } from './world.ts';
import { climbTimesFor } from './heat.ts';
import { feverClimbTimes } from './fever.ts';
import { harmDial } from './harm.ts';
import { driftOf } from './overrides.ts';

/** Per-tick multiplier for something that halves every `halfLifeSec` seconds. */
export function fadePerTick(halfLifeSec: number): number {
  if (halfLifeSec <= 0) return 1;
  return Math.pow(0.5, 1 / (halfLifeSec * TICK_HZ));
}

function clamp01(v: number): number {
  // `!(v > 0)` also catches NaN, so one bad number can never spread through the body.
  return !(v > 0) ? 0 : v > 1 ? 1 : v;
}

/** Events smaller than this are too small to be worth telling the view about. */
const EVENT_FLOOR = 0.02;

/**
 * For measuring only (`uses.ts`): told of every change that really raised or eased a feeling, and what did it. Off in the
 * game. `change` is how far the feeling moved, up positive. (Quiet drifts, like walking, don't pass through here.)
 */
export type DriveWatcher = (tick: number, drive: number, change: number, source: string) => void;
let watcher: DriveWatcher | null = null;
export function watchDrives(f: DriveWatcher | null): void {
  watcher = f;
}

const SCARED = DRIVES.indexOf('fear');
const SORE = DRIVES.indexOf('pain');
const UPSET = DRIVES.indexOf('distress');

/**
 * LK (Rob, 11/25: "upset should often come with scared and sore"): sore or scared rose by `rise` (after the harm dial), so
 * upset rises by `chem.upsetWithHurt` of it, quietly: the hurt or the fright has taught already.
 */
function upsetFollows(me: Critter, rise: number): void {
  const share = me.genome.chem.upsetWithHurt;
  if (!(share > 0) || !(rise > 0)) return;
  me.chem.drives[UPSET] = clamp01(me.chem.drives[UPSET] + share * rise);
}

/** Something raised scared or sore (CN): added up for Caution (caution.ts), which looks for a sudden rise. A drift isn't. */
function jolt(me: Critter, i: number, from: number, to: number): void {
  me.pet.jolt[i] += to - from;
  me.pet.rose |= 1 << i;
  if (from < me.genome.low.above && to >= me.genome.low.above) me.pet.rose |= 4 << i;
}

/**
 * Push a drive up, by as much of `amount` as the harm dial lets land (harm.ts). Returns the punishment released, which
 * is what it would be with the dial at 1: a softer hurt still teaches as much.
 */
export function raiseDrive(s: SimState, me: Critter, drive: number, amount: number, source: string, ev?: SimEvent[]): number {
  const level = me.chem.drives[drive];
  const full = Math.min(1 - level, Math.max(0, amount));
  if (full <= 0) return 0;
  const actual = Math.min(1 - level, full * harmDial());
  me.chem.drives[drive] = level + actual;
  watcher?.(s.tick, drive, actual, source);
  if (drive === SCARED || drive === SORE) {
    jolt(me, drive === SCARED ? 0 : 1, level, level + actual);
    upsetFollows(me, actual);
  }
  const released = full * me.genome.chem.punishmentPerDriveRise;
  me.chem.punishment = clamp01(me.chem.punishment + released);
  if (ev && released >= EVENT_FLOOR) ev.push({ type: 'punishment', tick: s.tick, amount: released, source });
  return released;
}

/** Bring a drive down. Returns the reward released, which is zero if the drive wasn't there. */
export function reduceDrive(s: SimState, me: Critter, drive: number, amount: number, source: string, ev?: SimEvent[]): number {
  const level = me.chem.drives[drive];
  const actual = Math.min(level, Math.max(0, amount));
  if (actual <= 0) return 0;
  me.chem.drives[drive] = level - actual;
  watcher?.(s.tick, drive, -actual, source);
  const released = actual * me.genome.chem.rewardPerDriveDrop;
  me.chem.reward = clamp01(me.chem.reward + released);
  if (ev && released >= EVENT_FLOOR) ev.push({ type: 'reward', tick: s.tick, amount: released, source });
  return released;
}

/**
 * Apply a set of drive raisers and reducers given off by an object or an action.
 * Returns how far the drives actually fell in total, so the caller can tell whether anything
 * was relieved. (Not the reward: that depends on the pet's genes, and "was it hungry?" shouldn't.)
 */
export function applyDriveChanges(
  s: SimState, me: Critter,
  changes: DriveChanges | undefined,
  scale: number,
  source: string,
  ev?: SimEvent[],
  /** A reduction brings the drive no lower than this (and does nothing at all below it). */
  floors?: DriveChanges,
): number {
  if (!changes) return 0;
  let relief = 0;
  for (let d = 0; d < DRIVES.length; d++) {
    const delta = changes[DRIVES[d] as DriveName];
    if (!delta) continue;
    if (delta > 0) raiseDrive(s, me, d, delta * scale, source, ev);
    else {
      const before = me.chem.drives[d];
      const floor = floors?.[DRIVES[d] as DriveName] ?? 0;
      const room = before - floor;
      if (!(room > 0)) continue;
      reduceDrive(s, me, d, Math.min(room, -delta * scale), source, ev);
      relief += before - me.chem.drives[d];
    }
  }
  return relief;
}

/**
 * A drive that changes by itself, the way the drift does: no reward or punishment comes of it (walking tires it; a candle's
 * glow makes it drowsy). Negative amounts bring it down. The harm dial scales a rise, never an easing.
 */
export function driftDrive(me: Critter, drive: number, amount: number): void {
  const before = me.chem.drives[drive];
  me.chem.drives[drive] = clamp01(before + (amount > 0 ? amount * harmDial() : amount));
  // (LK: a quiet rise in sore or scared, a stranger close by or a low state's drift, upsets it too.)
  if (drive === SCARED || drive === SORE) upsetFollows(me, me.chem.drives[drive] - before);
}

/**
 * FR: upset from wanting (wanting.ts): a rise that teaches nothing, like a drift (so, like LK's upset with a hurt, the
 * measure's watcher isn't told). The harm dial scales it like any rise.
 */
export function frustrate(me: Critter, amount: number): void {
  if (amount > 0) me.chem.drives[UPSET] = clamp01(me.chem.drives[UPSET] + amount * harmDial());
}

/** `driftDrive` for a set of changes (feeling name to amount), each times `scale`. */
export function driftChanges(me: Critter, changes: DriveChanges, scale: number): void {
  for (let d = 0; d < DRIVES.length; d++) {
    const v = changes[DRIVES[d] as DriveName];
    if (v) driftDrive(me, d, v * scale);
  }
}

/** Reward given straight to the bloodstream. Only the player's hand does this. */
export function injectReward(me: Critter, amount: number): void {
  me.chem.reward = clamp01(me.chem.reward + amount);
}

export function injectPunishment(me: Critter, amount: number): void {
  me.chem.punishment = clamp01(me.chem.punishment + amount);
}

const LONELY = DRIVES.indexOf('loneliness');

/**
 * One tick of the body's own clockwork: drives build up or fade, reward and punishment wear off. `loneBuilds` (EM): how much of
 * its loneliness's own build-up lands this tick, 1 normally and less (0 at the game's own setting) while the other critter is
 * close by (pair.ts's `buildUpShare`). Cutting the build-up itself, rather than easing the feeling after it, is what keeps it
 * exactly flat, at any harm dial and at any level.
 */
export function tickChemistry(me: Critter, loneBuilds = 1): void {
  const g = me.genome.chem;
  const dial = harmDial();
  for (let d = 0; d < DRIVES.length; d++) {
    const gene = g.drives[DRIVES[d] as DriveName];
    // How hot or cold it is speeds or slows how fast each feeling climbs by itself (H1, Rob's table: heat.ts). Only the
    // climb: a fade, and what things add or take away, are as they were. 1 inside the comfortable band.
    // (A fever, H2b: sore and tired climb faster by themselves too, on top of what its heat does.)
    const times = climbTimesFor(me, d) * feverClimbTimes(me, d);
    // (EM: Rob's own build-up for the feeling, if he set one, over the gene's.)
    const drift = driftOf(DRIVES[d] as DriveName, gene.driftPerSec);
    let level = me.chem.drives[d] + (drift > 0 ? drift * times * dial * (d === LONELY ? loneBuilds : 1) : drift) / TICK_HZ;
    // Once set off, upset and sore keep rising by themselves until something eases them (twelfth pass).
    if (gene.climbShare > 0 && me.chem.drives[d] > gene.climbsAbove) level += (gene.climbShare * times * dial * me.chem.drives[d]) / TICK_HZ;
    level *= fadePerTick(gene.halfLifeSec);
    const was = me.chem.drives[d];
    me.chem.drives[d] = clamp01(level);
    // (LK: sore climbing by itself upsets it too. Upset has had its own tick already, so this lands as it is.)
    if (d === SCARED || d === SORE) upsetFollows(me, me.chem.drives[d] - was);
  }
  me.chem.reward *= fadePerTick(g.rewardHalfLifeSec);
  me.chem.punishment *= fadePerTick(g.punishmentHalfLifeSec);
  if (me.chem.reward < 1e-6) me.chem.reward = 0;
  if (me.chem.punishment < 1e-6) me.chem.punishment = 0;
}
