// Remembering and learning: what fades each tick, what is in its mind for a word to be pinned on, and the brain learning
// from each reward and punishment.

import { attentionInputs, decisionInputs, fadeFraction, fadeResponsible, markResponsible, reinforce, punishOnly, aboutTheThing, aboutTheHighPlace, settle } from './brain.ts';
import { fadePerTick } from './chemistry.ts';
import { isGuessing, pendingLive } from './language.ts';
import type { Critter, SimState, VerbName } from './types.ts';
import { TICK_HZ, VERBS } from './types.ts';
import { inSight } from './sight.ts';
import { forgetUsed } from './used.ts';
import { selectedCritter } from './critters.ts';
import { tickJudged } from './unpaid.ts';

function scale(values: number[], factor: number): void {
  for (let i = 0; i < values.length; i++) {
    const v = values[i] * factor;
    values[i] = v < 1e-4 ? 0 : v;
  }
}

export function tickFading(s: SimState, me: Critter): void {
  const g = me.genome.brain;
  scale(me.brain.actionFatigue, fadePerTick(g.actionFatigueHalfLifeSec));
  scale(me.brain.attentionFatigue, fadePerTick(g.attentionFatigueHalfLifeSec));
  // While it is working out a new word, it keeps the thing you named in mind. And while it gets up after you woke it,
  // it keeps what you said in mind: "eat apple" said to a sleeping pet is still "eat apple" once it has stretched.
  const gettingUp = VERBS[me.pet.action] === 'wake up' && me.pet.phase === 'act';
  if (!isGuessing(s, me) && !gettingUp) scale(me.brain.heardNoun, fadePerTick(g.heardHalfLifeSec));
  if (!gettingUp) scale(me.brain.heardVerb, fadePerTick(g.heardHalfLifeSec));
  scale(me.brain.tried, fadePerTick(me.genome.lang.triedHalfLifeSec));
  // What it got used to is forgotten, by half every so often, whatever it does meanwhile (Rob, 11/21: one rule).
  forgetUsed(me);
  // A thing you hold up in its sight stays shown for as long as you hold it there.
  const held = s.youHold >= 0 ? s.objects.find((o) => o.id === s.youHold && o.present) : undefined;
  // (TU: shown to the critter you are tuned to, as a tap is.)
  const heldInSight = !!held && selectedCritter(s) === me && inSight(s, me, held);
  if (held && heldInSight) me.brain.shown[held.cls] = 1;
  // While it waits to hear whether it got a name right, it keeps hold of what you singled out.
  if (pendingLive(s, me) && !me.lang.pending.guessing) return;
  scale(me.brain.pointed, fadePerTick(g.pointHalfLifeSec));
  // (Held out of sight, it fades like anything else: a word said then must not name it.)
  if (!heldInSight) scale(me.brain.shown, fadePerTick(g.showHalfLifeSec));
  const called = me.brain.called * fadePerTick(g.pointHalfLifeSec);
  me.brain.called = called < 1e-4 ? 0 : called;
  const selected = me.brain.selected * fadePerTick(g.pointHalfLifeSec);
  me.brain.selected = selected < 1e-4 ? 0 : selected;
}

/** Keep track of what is in the pet's mind right now, so a word heard a moment later can still be pinned on it. */
export function tickTraces(s: SimState, me: Critter): void {
  const g = me.genome.lang;
  const fade = fadePerTick(g.traceHalfLifeSec);
  scale(me.lang.nounTrace, fade);
  scale(me.lang.verbTrace, fade);
  // A cry stays on its mind while a word said after it waits to be confirmed ("ouch", then a pat).
  const sinceCry = me.lang.pending.since - me.pet.lastYelp.tick;
  const holdingCry = pendingLive(s, me) && sinceCry >= 0 && sinceCry <= g.yelpWordWindowSec * TICK_HZ;
  if (!holdingCry) scale(me.lang.yelpTrace, fadePerTick(g.yelpTraceHalfLifeSec));
  const pet = me.pet;
  if (pet.attention < 0) return;

  const verb = VERBS[pet.action] as VerbName;
  // How much the action stands out depends on how busy it looks.
  let verbSalience: number;
  // Asleep, it isn't visibly doing anything: a word said over it barely sticks to "sleep". (Otherwise "wake up", said
  // to a sleeping pet, was learned as sleep.) Dropping off, before it is asleep, counts as doing it.
  if (verb === 'wait' || pet.asleep) verbSalience = g.verbSalienceWaiting;
  else if (pet.phase === 'approach') verbSalience = g.verbSalienceApproaching;
  else if (verb === 'come' || verb === 'leave') verbSalience = g.verbSalienceMoving;
  else verbSalience = g.verbSalienceActing;
  // (BT, the 11/22 plan: asleep, its eyes are shut, so a word said over it isn't about the bed it lies on.)
  if (!pet.asleep) me.lang.nounTrace[pet.attention] = 1;
  if (verbSalience > me.lang.verbTrace[pet.action]) me.lang.verbTrace[pet.action] = verbSalience;
}

export function tickLearning(s: SimState, me: Critter): void {
  const g = me.genome.brain;
  const { attention, decision } = me.brain;
  // (NP: a try that paid nothing gets no credit for what pays after it.)
  tickJudged(s, me);
  if (me.pet.attention >= 0) {
    markResponsible(attention, attentionInputs(s, me), me.pet.attention);
    markResponsible(decision, decisionInputs(s, me), me.pet.action);
  }
  reinforce(attention, me.chem.reward, me.chem.punishment, g.learnRate);
  reinforce(decision, me.chem.reward, me.chem.punishment, g.learnRate);
  // A yuck's lesson reaches only what is about the thing: looking at it, and seeing it (alone and with each feeling).
  // It wears off like punishment. (Faded here, after it teaches, rather than in tickChemistry: the same thing a tick.)
  if (me.chem.yuck > 0) {
    punishOnly(attention, me.chem.yuck, g.learnRate, () => true);
    punishOnly(decision, me.chem.yuck, g.learnRate, aboutTheThing);
    me.chem.yuck *= fadePerTick(me.genome.chem.punishmentHalfLifeSec);
    if (me.chem.yuck < 1e-6) me.chem.yuck = 0;
  }

  // A fall's lesson reaches only what is about the high place it fell from (FL): not every height, nor the floor.
  if (me.chem.fallLesson > 0) {
    punishOnly(decision, me.chem.fallLesson, g.learnRate, aboutTheHighPlace);
    me.chem.fallLesson *= fadePerTick(me.genome.chem.punishmentHalfLifeSec);
    if (me.chem.fallLesson < 1e-6) me.chem.fallLesson = 0;
  }

  const fade = fadeFraction(g.fastWeightFadeHalfLifeSec);
  settle(attention, fade, g.slowWeightKeep);
  settle(decision, fade, g.slowWeightKeep);

  const markFade = fadePerTick(g.responsibleHalfLifeSec);
  fadeResponsible(attention, markFade);
  fadeResponsible(decision, markFade);
}
