// Fever (H2b, 11/21; Rob's SK3, on HQ's defaults): the first external sickness, wired. Eating overripe fruit brings it
// on (the fruit's `sickens` in world.ts). While it lasts, its body warms toward the hot end, sore and tired climb faster
// by themselves and it aches a little, it walks slower and does a little less. Rest helps it pass sooner; a fire makes it
// last longer, and (H3) a cold spot will help. When it ends, the warmth it brought goes again: the fever breaks. It hurts
// only through its feelings (TE4: temperature never kills by itself), and it never spreads (SK5).
//
// What it is, in words, is `FEVER` in sickness.ts, read from the same genome numbers (`sick.fever`), so the two can't
// drift apart. How it shows: the puppet's feverish face, ahead of hot or cold (view/render/critter.ts). It can learn a
// word for it ("sick", SK4) as it learns a feeling word: the body's third feeling (BODY_FEELS), `sickStrength` below.

import type { Critter, SimEvent, SimState } from './types.ts';
import { DRIVES, TICK_HZ, VERBS } from './types.ts';
import { BODY_FEELS, TRAITS } from './types.ts';
import { airFor, bodyStrength, clampTemp, tempTrait, HOT, COLD } from './heat.ts';
import { feverShare } from './overrides.ts';

/** Has it a fever now? */
export function feverish(me: Critter): boolean {
  return (me.pet.fever ?? 0) > 0;
}

/** How plainly it feels sick right now, 0 to 1 (for a word, SK4): all of it while the fever lasts. */
export function sickStrength(me: Critter): number {
  return feverish(me) && !me.pet.dead ? 1 : 0;
}

/** The sick feeling's place among its body's feelings (BODY_FEELS): after hot and cold. */
export const SICK = BODY_FEELS.indexOf('sick');

/**
 * How plainly its body feels each of BODY_FEELS right now, 0 to 1 (for a word): hot and cold by its temperature (H1),
 * sick while it has a fever (H2b).
 */
export function bodyFeelStrength(me: Critter, i: number): number {
  return i < TRAITS.length ? bodyStrength(me, i) : i === SICK ? sickStrength(me) : 0;
}

/** It falls sick: a fever (from overripe fruit). A second one while it has one starts the clock again. */
export function catchFever(s: SimState, me: Critter, ev: SimEvent[]): void {
  const was = feverish(me);
  me.pet.fever = me.genome.sick.fever.lastsSec;
  if (!was) ev.push({ type: 'sick', tick: s.tick, sickness: 'fever', on: true });
}

/** It falls sick with the sickness this name says (the affordance's `sickens`). Only fever, so far. */
export function catchSickness(s: SimState, me: Critter, name: string, ev: SimEvent[]): void {
  if (name === 'fever') catchFever(s, me, ev);
}

/** Is it resting or asleep right now (rest helps a fever pass)? */
function resting(me: Critter): boolean {
  const verb = VERBS[me.pet.action];
  return me.pet.asleep || ((verb === 'rest' || verb === 'sleep') && me.pet.phase === 'act');
}

/**
 * How fast the fever's clock runs right now: `restTimes` while it rests or sleeps, times `byFireTimes` where the air is
 * hot (past the comfortable band: by a fire) or `coolTimes` where it is cold.
 */
export function feverPace(s: SimState, me: Critter): number {
  const f = me.genome.sick.fever;
  const air = tempTrait(me.genome, airFor(s, me));
  // (FD: and the plant's slow cure hurries it along.)
  return (me.pet.plantCureUntil > s.tick ? me.genome.world.plantCureFeverTimes : 1) * (resting(me) ? f.restTimes : 1) * (air === HOT ? f.byFireTimes : air === COLD ? f.coolTimes : 1);
}

/**
 * One tick of a fever (before its feelings' own clockwork, after its body's drift toward the air): the clock runs at its
 * pace; while it lasts the body warms toward `warmShare` of the way to the hot end above where it would be; once it is
 * over, that warmth goes again at the same pace, no lower than the air where it stands.
 */
export function tickFever(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  if (typeof pet.fever !== 'number' || !Number.isFinite(pet.fever)) pet.fever = 0;
  if (typeof pet.feverWarmth !== 'number' || !Number.isFinite(pet.feverWarmth)) pet.feverWarmth = 0;
  if (pet.fever <= 0 && pet.feverWarmth <= 0) return;
  const f = me.genome.sick.fever;
  const step = f.warmPerSec / TICK_HZ;
  if (pet.fever > 0) {
    pet.fever = Math.max(0, pet.fever - feverPace(s, me) / TICK_HZ);
    const add = Math.max(0, Math.min(step, feverShare(f.warmShare) * 0.5 - pet.feverWarmth, 1 - pet.temp));
    pet.temp = clampTemp(pet.temp + add);
    pet.feverWarmth += add;
    if (pet.fever <= 0) ev.push({ type: 'sick', tick: s.tick, sickness: 'fever', on: false });
    return;
  }
  const back = Math.min(step, pet.feverWarmth);
  pet.feverWarmth = Math.max(0, pet.feverWarmth - back);
  pet.temp = clampTemp(pet.temp - Math.min(back, Math.max(0, pet.temp - airFor(s, me))));
}

/** How many times as fast this feeling climbs by itself while it has a fever (1 without one). */
export function feverClimbTimes(me: Critter, drive: number): number {
  if (!feverish(me)) return 1;
  return me.genome.sick.fever.climbs[DRIVES[drive]] ?? 1;
}
