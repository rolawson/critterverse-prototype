// Deciding: what to look at and what to do to it, from what it has learned, what catches its eye and a little chance;
// and speaking as it starts.

import { attentionInputs, decisionInputs, tractScore } from './brain.ts';
import { lowMods } from './low.ts';
import { isGuessing, missPending, recallPending, shownOf, shownText, wordFor } from './language.ts';
import { nextNoise, nextRandom } from './rng.ts';
import type { Critter, SimEvent, SimState } from './types.ts';
import { CLASSES, TICK_HZ, VERBS } from './types.ts';
import { beginAction, canDo } from './action.ts';
import { COME, HIDDEN_SCORE, HUNGER, LEAVE, LOOK, SELF, TIREDNESS, WAIT } from './base.ts';
import { CRITTER } from './others.ts';
import { VERB_DEFS } from './world.ts';
import { leavesTaken } from './crowd.ts';
import { waryDo, waryLook } from './caution.ts';
import { drawnEye, justLooking, spokenTo, unnoticedInHand } from './gesture.ts';
import { say } from './critters.ts';
import { objectOfClass } from './room.ts';
import { visibility } from './sight.ts';

export function maybeSpeak(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome.lang;
  const pet = me.pet;
  // (No talking in its sleep.)
  if (pet.asleep) return;
  if (pet.lastSpokeAt >= 0 && s.tick - pet.lastSpokeAt < g.speakCooldownSec * TICK_HZ) return;
  // Still working out a new word: it asks again as it tries something else.
  if (isGuessing(s, me)) {
    say(s, me, `${shownText(me, me.lang.pending.texts[0])}?`, ev);
    return;
  }
  const verbWord = wordFor(me, 'verb', pet.action);
  const nounWord = wordFor(me, 'noun', pet.attention);
  if (!verbWord && !nounWord) return;
  if (nextRandom(s) > g.talkativeness) return;
  // Once it has a name, it often talks about itself by name: "spot eat ball".
  const nameWord = wordFor(me, 'who', SELF);
  const parts: string[] = [];
  const byName = !!nameWord && nextRandom(s) < g.selfTalk;
  if (nameWord && byName) parts.push(shownOf(nameWord));
  if (verbWord) parts.push(shownOf(verbWord));
  if (nounWord && nounWord !== verbWord) parts.push(shownOf(nounWord));
  say(s, me, parts.join(' '), ev);
  // Practice: using a word for the thing in front of it makes the link a little firmer.
  if (verbWord) verbWord.verb[pet.action] += g.rehearsal * (1 - verbWord.verb[pet.action]);
  if (nounWord) nounWord.noun[pet.attention] += g.rehearsal * (1 - nounWord.noun[pet.attention]);
  if (nameWord && byName) nameWord.who[SELF] += g.rehearsal * (1 - nameWord.who[SELF]);
}

/**
 * Tired, it stays on track (NP; Rob, 11/25): how much what catches its eye (near, moving, giving off, just happening, a
 * tap) and where its eye wanders by chance still count, 1 − `brain.tiredFocus` × its tiredness. Your words aren't
 * damped: being asked beats it. Nothing here pulls it to the bed (Rob, 11/23): what it keeps to is what it learned.
 * Real hunger loosens it (HH, 11/28): from hunger `TIRED_FOCUS_HUNGRY_FROM` it fades, and by `TIRED_FOCUS_HUNGRY_GONE`
 * it is gone, so a tired critter that is also very hungry still notices food near it. In the Hearth, where food is far
 * and the bed up a ramp, the focus alone took deaths left alone from 8 to 23 of 90.
 */
export function tiredCalm(me: Critter): number {
  const focus = me.genome.brain.tiredFocus;
  if (!(focus > 0) || me.pet.asleep) return 1;
  const hunger = me.chem.drives[HUNGER];
  const loosened = Math.min(1, Math.max(0, (hunger - TIRED_FOCUS_HUNGRY_FROM) / (TIRED_FOCUS_HUNGRY_GONE - TIRED_FOCUS_HUNGRY_FROM)));
  return Math.max(0, 1 - focus * me.chem.drives[TIREDNESS] * (1 - loosened));
}
/** Hunger from which a tired critter's focus starts to loosen, and where it is gone (`tiredCalm`). */
export const TIRED_FOCUS_HUNGRY_FROM = 0.6;
export const TIRED_FOCUS_HUNGRY_GONE = 0.9;

/** The two questions the brain answers: what am I attending to, and what do I do to it? */
export function decide(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome.brain;
  const pet = me.pet;

  // Still working out a new word? Then keep its best guesses in mind, be more adventurous,
  // and don't just stand there.
  const guessing = isGuessing(s, me);
  if (guessing) {
    // The guess it just finished went unpatted: probably not that, then.
    // (A pat in its first moments was a late pat for the thing before, so it doesn't count.
    // A bite from the player's hand was the player's doing, not a guess.)
    const wasAGuess = pet.attention >= 0 && pet.actionStartedAt > me.lang.pending.since && !pet.handFed && !pet.startled;
    const patCountsFrom = pet.actionStartedAt + Math.round(me.genome.lang.patLagSec * TICK_HZ);
    if (wasAGuess && pet.lastPattedAt < patCountsFrom) missPending(me, pet.action);
    recallPending(s, me);
    const waitPenalty = me.genome.lang.guessWaitPenalty;
    if (me.brain.tried[WAIT] < waitPenalty) me.brain.tried[WAIT] = waitPenalty;
  }
  const noiseGain = guessing ? me.genome.lang.guessNoiseGain : 1;
  // Being low changes how it looks about and chooses (see low.ts).
  const mods = lowMods(me);

  // 1. Attention: one cell per class. Learned pulls plus what catches the eye. Strongest wins.
  //    (Asleep, its eyes are shut: stirred, it only decides whether to sleep on or get up.)
  const xa = attentionInputs(s, me);
  // (NP: tired, what catches its eye counts for less, so where it has learned to look when tired counts for more.)
  const calm = tiredCalm(me);
  let seen = -1;
  let seenScore = -Infinity;
  for (let c = 0; c < CLASSES.length && !pet.asleep; c++) {
    const obj = objectOfClass(s, me, c);
    // (TP: nor does what you carry about draw its eye, unless you speak of it.)
    if (!obj || unnoticedInHand(s, me, obj)) {
      me.brain.attentionScores[c] = HIDDEN_SCORE;
      continue;
    }
    const score =
      tractScore(me.brain.attention, xa, c) +
      visibility(s, me, obj) * calm +
      ((c === CRITTER ? 0 : g.pointPull * drawnEye(s, me, c) * calm) + (me.brain.shown[c] > 0 && spokenTo(s, me, c) ? g.showPull * me.brain.shown[c] : 0)) * mods.answers -
      leavesTaken(s, me, obj) * me.genome.social.takenEye -
      // (CN: wary of it, it looks at it less.)
      waryLook(s, me, obj) +
      (c === pet.attention ? g.attentionStickiness : 0) -
      me.brain.attentionFatigue[c] +
      g.attentionNoise * mods.attentionNoise * calm * nextNoise(s);
    me.brain.attentionScores[c] = score;
    if (score > seenScore) {
      seenScore = score;
      seen = c;
    }
  }
  if (pet.asleep) seen = pet.attention;
  if (seen < 0) return; // nothing in the room to look at
  if (!pet.asleep) {
    pet.attention = seen;
    me.brain.attentionFatigue[seen] += g.attentionFatigueStep;
  }

  // 2. Decision: one cell per action. Experience for this situation, minus boredom with
  //    repeating itself, plus a little randomness. Strongest wins.
  const xd = decisionInputs(s, me);
  // (TU, TP, Rob: "a tap shouldn't force" it over. A tap it noticed, with nothing said, is "look at this"; Snap is "come".)
  const looking = guessing || !justLooking(s, me) ? 0 : g.lookAtTap;
  // (TP: what the other critter has got is less worth touching.)
  const eyed = objectOfClass(s, me, pet.attention);
  const taken = !pet.asleep && eyed ? leavesTaken(s, me, eyed) * me.genome.social.takenDo : 0;
  let chosen = 0;
  let chosenScore = -Infinity;
  for (let v = 0; v < VERBS.length; v++) {
    const score =
      tractScore(me.brain.decision, xd, v) -
      me.brain.actionFatigue[v] -
      (guessing ? me.brain.tried[v] : 0) +
      (v === WAIT ? mods.doesLess : v === LEAVE ? mods.avoids : v === LOOK ? looking : 0) -
      (taken > 0 && (v === COME || VERB_DEFS[VERBS[v]].needsContact) ? taken : 0) +
      // (CN: away from what hurt or scared it, and less to do with it.)
      waryDo(s, me, eyed, v) +
      g.decisionNoise * noiseGain * mods.decisionNoise * nextNoise(s);
    // (The noise is drawn either way, so what it can do doesn't change the random sequence.)
    if (!canDo(s, me, v)) {
      me.brain.actionScores[v] = HIDDEN_SCORE;
      continue;
    }
    me.brain.actionScores[v] = score;
    if (score > chosenScore) {
      chosenScore = score;
      chosen = v;
    }
  }
  pet.previousAction = pet.action;
  pet.action = chosen;
  me.brain.actionFatigue[chosen] += g.actionFatigueStep;
  if (guessing) me.brain.tried[chosen] += me.genome.lang.triedStep;

  beginAction(s, me, ev);
}
