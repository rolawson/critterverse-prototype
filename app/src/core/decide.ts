// Deciding: what to look at and what to do to it, from what it has learned, what catches its eye and a little chance;
// and speaking as it starts.

import { attentionInputs, decisionInputs, tractScore } from './brain.ts';
import { lowMods } from './low.ts';
import { isGuessing, missPending, recallPending, shownOf, shownText, wordFor } from './language.ts';
import { nextNoise, nextRandom } from './rng.ts';
import type { Critter, SimEvent, SimState } from './types.ts';
import { CLASSES, TICK_HZ, VERBS } from './types.ts';
import { beginAction, canDo } from './action.ts';
import { HIDDEN_SCORE, LEAVE, LOOK, SELF, WAIT } from './base.ts';
import { CRITTER, otherOf } from './others.ts';
import { HEARD_QUIET } from './world.ts';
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
  let seen = -1;
  let seenScore = -Infinity;
  for (let c = 0; c < CLASSES.length && !pet.asleep; c++) {
    const obj = objectOfClass(s, me, c);
    if (!obj) {
      me.brain.attentionScores[c] = HIDDEN_SCORE;
      continue;
    }
    const score =
      tractScore(me.brain.attention, xa, c) +
      visibility(s, me, obj) +
      ((c === CRITTER ? 0 : g.pointPull * me.brain.pointed[c]) + g.showPull * me.brain.shown[c]) * mods.answers +
      (c === pet.attention ? g.attentionStickiness : 0) -
      me.brain.attentionFatigue[c] +
      g.attentionNoise * mods.attentionNoise * nextNoise(s);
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
  // (TU, Rob: "a tap shouldn't force" it over. A tap with no word for an action is "look at this"; Snap is "come". Only
  // with another critter in the room: alone, a tap does what it always did, so a lone critter's numbers don't move.)
  const tapped = !otherOf(s, me) || guessing || me.brain.heardVerb.some((h) => h >= HEARD_QUIET) ? 0 : g.tapLook * (me.brain.pointed[pet.attention] ?? 0);
  let chosen = 0;
  let chosenScore = -Infinity;
  for (let v = 0; v < VERBS.length; v++) {
    const score =
      tractScore(me.brain.decision, xd, v) -
      me.brain.actionFatigue[v] -
      (guessing ? me.brain.tried[v] : 0) +
      (v === WAIT ? mods.doesLess : v === LEAVE ? mods.avoids : v === LOOK ? tapped : 0) +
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
