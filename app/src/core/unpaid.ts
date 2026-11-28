// What didn't work drops (NP; Rob, 11/26: "a habit is learned for the feeling it had at the time").
//
// The trace (NOTES.md, NP): a nip at the other critter changes no feeling of the one that nips, and a let-down only comes
// once a try has paid before, so a try that never paid taught nothing at the time. What it did teach came after: the
// marks it left on what led to it last a few seconds, and whatever paid next (the fountain in its eyes, a look, a jump,
// the soup) strengthened them. So a nip was rewarded by what came after it.
//
// Two rules here. A try at a thing that eases nothing and makes nothing happen, while it needed something, is a small
// lesson against that try for that feeling ("hungry, I nipped, I got nothing: nip less when hungry"), bigger each time it
// repeats, the repeats forgotten over a few minutes. And once it moves on from such a try, nothing that pays later counts
// for it: its marks are wiped.

import { fadePerTick } from './chemistry.ts';
import { DEC } from './brain.ts';
import type { Critter, SimState, VerbName, WorldObject } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';
import type { Affordance } from './world.ts';
import { NO_RELIEF_BELOW, VERB_DEFS } from './world.ts';
import { USED_MAX } from './base.ts';

/** What a try did to the world that is worth something by itself: these make nothing happen (or nothing for it). */
const NOTHING_HAPPENS: readonly (Affordance['physical'] | undefined)[] = [undefined, 'none', 'nudge', 'swat', 'shove', 'clunk'];

/** The try's name, as its repeats are counted: what it did, to what class. */
export const unpaidKey = (verb: VerbName, cls: number): string => `${verb} ${CLASSES[cls]}`;

/**
 * Was this a try that paid nothing? A try at the thing itself (an action that has to touch it, or a bounce on it: not
 * waiting, looking, waking or a jump on the spot near it), with no part that pays while it lasts (a rest) or its own
 * when-nothing-to-ease effect (a tummy ache), that eased no feeling and made nothing happen. Your hand is yours (a pat is
 * its own lesson), and a try you asked for is yours too.
 */
export function paidNothing(me: Critter, verb: VerbName, obj: WorldObject | null, aff: Affordance, got: readonly number[]): obj is WorldObject {
  if (!obj || obj.kind === 'hand' || me.pet.prompted) return false;
  if (!VERB_DEFS[verb].needsContact && !aff.onIt) return false;
  if (aff.drivesPerSec || aff.ifNoRelief || aff.sleepy || aff.mends || aff.sickens) return false;
  if (!NOTHING_HAPPENS.includes(aff.physical)) return false;
  return got.reduce((a, b) => a + b, 0) < (aff.worthwhileAbove ?? NO_RELIEF_BELOW);
}

/**
 * A try landed (effects.ts). If it paid nothing, it is judged: its marks are wiped once it moves on (`tickJudged`), and if
 * a feeling was high enough at the time, it learns against that try for that feeling. `before` is how it felt as it
 * landed. Returns the lesson's size before the learning rate (0 for none), for the tests.
 */
export function judgeTry(s: SimState, me: Critter, verb: VerbName, obj: WorldObject | null, aff: Affordance, before: readonly number[], got: readonly number[]): number {
  if (!paidNothing(me, verb, obj, aff, got)) return 0;
  const v = VERBS.indexOf(verb);
  me.pet.judged = { verb: v, cls: obj.cls, at: s.tick };
  const m = me.genome.mind;
  if (!(m.unpaidLesson > 0)) return 0;
  if (!before.some((level) => level >= m.unpaidNeedAbove)) return 0;
  const key = unpaidKey(verb, obj.cls);
  const times = Math.min(m.unpaidMost, 1 + m.unpaidGrows * (me.pet.unpaid[key] ?? 0));
  const t = me.brain.decision;
  const rate = me.genome.brain.learnRate;
  let total = 0;
  const hold = (i: number, amount: number): void => {
    const k = i * t.nOut + v;
    t.inhFast[k] += Math.min(1, rate * amount) * (1 - t.inhFast[k]);
  };
  for (let d = 0; d < DRIVES.length; d++) {
    if (before[d] < m.unpaidNeedAbove) continue;
    const amount = m.unpaidLesson * times;
    // (That feeling, seeing that thing; and a share of it to the feeling alone: that action doesn't always pay for it.)
    hold(DEC.pair + d * CLASSES.length + obj.cls, amount);
    if (m.unpaidSpread > 0) hold(DEC.see + obj.cls, amount * m.unpaidSpread);
    total += amount;
  }
  me.pet.unpaid[key] = (me.pet.unpaid[key] ?? 0) + 1;
  const keys = Object.keys(me.pet.unpaid);
  if (keys.length > USED_MAX) delete me.pet.unpaid[keys.reduce((a, b) => (me.pet.unpaid[a] <= me.pet.unpaid[b] ? a : b))];
  return total;
}

/**
 * Each tick (learning.ts, before it learns): the tries that didn't work are forgotten by half every `unpaidForgetSec`;
 * and once it has moved on from the last try judged (another action, or the same one begun again), that try's marks are
 * wiped, so what pays next counts for what it does next, not for it. (Wiped, not only kept from reward: marks kept for
 * punishment alone would teach it against the action by whatever stung later. The try's own let-down or yuck has taught
 * by then, while it was still at it.)
 */
export function tickJudged(_s: SimState, me: Critter): void {
  const f = fadePerTick(me.genome.mind.unpaidForgetSec);
  const u = me.pet.unpaid;
  for (const k in u) {
    const v = u[k] * f;
    if (v < 1e-3) delete u[k];
    else u[k] = v;
  }
  const j = me.pet.judged;
  if (j.verb < 0) return;
  if (me.pet.action === j.verb && me.pet.actionStartedAt <= j.at) return;
  const dec = me.brain.decision;
  for (let i = 0; i < dec.nIn; i++) dec.responsible[i * dec.nOut + j.verb] = 0;
  const att = me.brain.attention;
  if (j.cls >= 0 && j.cls < att.nOut) for (let i = 0; i < att.nIn; i++) att.responsible[i * att.nOut + j.cls] = 0;
  me.pet.judged = { verb: -1, cls: -1, at: -1 };
}
