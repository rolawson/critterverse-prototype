// FR (Rob, 11/29: "critters rarely seem to get upset. and a lot of things relieve upset"; of three ways offered, "Go on #1
// only"): upset from wanting. Before this, nearly everything that upset a critter was something it chose to do (a bite,
// the jack-in-the-box, the soup knocked over), so it learnt to stop, and left alone it never got upset enough to show.
// Now upset also comes from wanting something and not getting it:
//   - hunger that shows (past the line where its face shows it) makes it cranky, slowly, while it is awake: the further
//     past the line, the faster, and not while what it is doing eases it. Not lonely or tired (see `WANTS`): lonely
//     makes it sad, not cranky (measured, 11/29: a lonely critter alone in the Hearth that got upset as well went for
//     what calms upset rather than what eases loneliness, and 4 in 20 died of loneliness, none before);
//   - a try that fails: the thing it went for is gone, out of reach, a climb it can't make, or it gives up getting there;
//   - being woken by anything but itself, by how tired it still is.
// None of it teaches (no punishment): it isn't the thing it was doing that upset it. The harm dial scales it like any rise.
// The numbers are the genome's `chem.wantUpsetPerSec`, `chem.thwartUpset` and `chem.wokenUpset`.

import { frustrate } from './chemistry.ts';
import { easedByWhatItDoes } from './language.ts';
import type { Critter, DriveName, SimState } from './types.ts';
import { DRIVES, TICK_HZ } from './types.ts';

/**
 * The needs that make it cranky when they go unmet: hunger alone. Not lonely, not tired (measured, 11/29 and 11/30: cranky and
 * lonely it went for what calms upset rather than company; cranky and tired, once FW's fountain stopped easing tiredness,
 * rather than sleep, and with a light touch in the roaming room 3 died tired and 2 of upset).
 */
export const WANTS: readonly DriveName[] = ['hunger'];

const UPSET = DRIVES.indexOf('distress');

/**
 * One tick of wanting: each need past the line where it shows raises upset by how far past, awake only, and never past
 * `chem.wantUpsetUpTo`: wanting alone makes it plainly upset, not angry. (Measured, 11/29: without the cap a lonely
 * critter alone in the Hearth got angry, chose worse, stayed lonely and died of it.)
 */
export function tickWanting(s: SimState, me: Critter): void {
  const g = me.genome.chem;
  if (!(g.wantUpsetPerSec > 0) || me.pet.asleep || me.pet.dead) return;
  const shows = me.genome.lang.feelAbove;
  for (const name of WANTS) {
    const room = g.wantUpsetUpTo - me.chem.drives[UPSET];
    if (!(room > 0)) return;
    const d = DRIVES.indexOf(name);
    const line = shows[name];
    const level = me.chem.drives[d];
    if (!(level > line) || !(line < 1)) continue;
    if (easedByWhatItDoes(s, me, d)) continue;
    frustrate(me, Math.min(room, (g.wantUpsetPerSec * (level - line)) / (1 - line) / TICK_HZ));
  }
}

/** A try that failed: the thing it went for gone, out of reach, a climb it couldn't make, or it gave up getting there. */
export function thwarted(me: Critter): void {
  frustrate(me, me.genome.chem.thwartUpset);
}

/**
 * FR (Rob, 11/30: "If a critter is hungry and tries to eat a lamp, does that make it upset?", then "Yes, add it"): hungry
 * past the line where it shows, it ate something that eased no hunger (the lamp, the empty bowl or urn, the cauldron's rim
 * it can't reach over): a try that failed, by how plainly it feels hungry (full at `lang.feelRamp` past the line). Not a
 * drink: water isn't food. `hungerBefore` is its hunger as it began to eat, `eased` how much hunger the go eased.
 */
export function ateForNothing(me: Critter, hungerBefore: number, eased: number): void {
  const line = me.genome.lang.feelAbove.hunger;
  const ramp = me.genome.lang.feelRamp;
  if (!(hungerBefore > line) || eased > 1e-6 || !(ramp > 0)) return;
  // (Like wanting, never past `wantUpsetUpTo` by this alone: a hungry critter with no food about tries one thing after
  // another, and uncapped it was soon more upset than hungry, so "hungry" taught then was learnt as upset. 11/30.)
  const room = me.genome.chem.wantUpsetUpTo - me.chem.drives[UPSET];
  if (room > 0) frustrate(me, Math.min(room, me.genome.chem.thwartUpset * Math.min(1, (hungerBefore - line) / ramp)));
}

/** Woken by something other than itself: upset by how tired it still is. */
export function wokenCranky(me: Critter): void {
  frustrate(me, me.genome.chem.wokenUpset * me.chem.drives[DRIVES.indexOf('tiredness')]);
}
