// Deciding: what to look at and what to do to it, from what it has learned, what catches its eye and a little chance;
// and speaking as it starts.

import { ATT, attentionInputs, decisionInputs, tractScore } from './brain.ts';
import { inLow, lowMods } from './low.ts';
import { isGuessing, missPending, recallPending, shownOf, shownText, wordFor } from './language.ts';
import { nextNoise, nextRandom } from './rng.ts';
import type { ClassName, Critter, SimEvent, SimState, VerbName, WorldObject } from './types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS } from './types.ts';
import { beginAction, canDo } from './action.ts';
import { BOREDOM, COME, DISTRESS, FEAR, HIDDEN_SCORE, HUNGER, LEAVE, LONELINESS, LOOK, PAIN, SELF, TIREDNESS, WAIT } from './base.ts';
import { CRITTER } from './others.ts';
import { CLASS_DEFS, VERB_DEFS } from './world.ts';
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

/** The needs that keep a critter on track (TF): strong, each makes it less distractible. Not boredom, not upset. */
export const FOCUS_NEEDS = [HUNGER, TIREDNESS, FEAR, PAIN, LONELINESS];

/**
 * What drives its eye right now (TF; Rob, 11/28, widening NP's "tired, it stays on track"): the strongest of its feelings
 * that bear on attention. `need` is the strongest need (`FOCUS_NEEDS`), or -1 when boredom is stronger than every need
 * (then `level` is the boredom), or when it feels nothing. Upset is neither (Rob's "Reduced States": anger is reduced
 * discernment, handled by its low state). Two lines of that note change the rule in a low state: scared that has become
 * trauma is "reduced habit", so fear no longer keeps it on track; bored that has become depression is "reduced looking,
 * increased habit", so boredom no longer widens its eye but keeps it on track like a need.
 */
export function strongestFeeling(me: Critter): { need: number; bored: boolean; level: number } {
  const d = me.chem.drives;
  let need = -1;
  let level = 0;
  for (const n of FOCUS_NEEDS) {
    if (n === FEAR && inLow(me, FEAR)) continue;
    if (d[n] > level) {
      level = d[n];
      need = n;
    }
  }
  if (d[BOREDOM] > level) {
    if (inLow(me, BOREDOM)) return { need: BOREDOM, bored: false, level: d[BOREDOM] };
    return { need: -1, bored: true, level: d[BOREDOM] };
  }
  return { need, bored: false, level };
}

/**
 * A strong need keeps it on track (TF; NP for tiredness, Rob 11/25 and 11/28): awake, what catches its eye (near,
 * moving, giving off, just happening, a tap) and where its eye wanders by chance count for 1 − `brain.needFocus` × how
 * strong its strongest need is (`strength`: from `brain.strongFrom` up). Bored more than it needs anything, they count for
 * 1 + `brain.boredWiden` × how strong its boredom is: it looks
 * about for the new. Your words aren't damped: being asked beats it. Nothing pulls it to a thing (Rob, 11/23): what it
 * keeps to is what it learned (see `focusedInputs`).
 */
export function needCalm(me: Critter): number {
  if (me.pet.asleep) return 1;
  const g = me.genome.brain;
  const f = strongestFeeling(me);
  const strong = strength(me, f.level);
  if (f.bored) return g.boredWiden > 0 ? 1 + g.boredWiden * strong : 1;
  if (f.need < 0 || !(g.needFocus > 0)) return 1;
  return Math.max(0, 1 - g.needFocus * strong);
}

/**
 * The needs a thing can ease that draw the eye to it (GF step C, Rob 11/29: "'A strong need makes critters notice things
 * less' doesn't make any sense to me if the critter is hungry and not noticing food"). Hungry, what it can eat that
 * fills it; tired, what it can sleep or lie down on that rests it (a bed, not a refreshing drink). Each need with the
 * actions that serve it. (Not fear, pain or loneliness: what eases those it keeps to by what it learned, as before.)
 */
export const PULL_NEEDS: ReadonlyMap<number, readonly VerbName[]> = new Map([
  [HUNGER, ['eat']],
  [TIREDNESS, ['sleep', 'rest']],
]);

/**
 * Does doing what serves this need (`PULL_NEEDS`) to this thing, as it is now, ease it by itself (GF step C)? Read off
 * the thing's own affordances (world.ts `CLASS_DEFS`), never what an action does anywhere (lying on the floor eases
 * tiredness, but the floor isn't a thing): a food's `eat`, a bed's `sleep`. What it does for this critter alone (warm or
 * cold) doesn't count.
 */
export function easesNeed(me: Critter, obj: WorldObject, need: number): boolean {
  const own = CLASS_DEFS[CLASSES[obj.cls] as ClassName]?.affordances;
  const verbs = PULL_NEEDS.get(need);
  if (!own || !verbs) return false;
  const name = DRIVES[need];
  for (const verb of verbs) {
    const src = own[verb];
    const a = typeof src === 'function' ? src(me.genome, obj.state) : src;
    if (a && ((a.drives?.[name] ?? 0) < 0 || (a.drivesPerSec?.[name] ?? 0) < 0)) return true;
  }
  return false;
}

/**
 * How much what catches its eye about this thing counts (GF step C, Rob 11/29, changing TF): a strong need damps only
 * what doesn't ease it (`needCalm`); a thing that eases its strongest need (`PULL_NEEDS`, `easesNeed`) pulls harder, its
 * eye-catches (smell, colour, near, moving) times 1 + `brain.needPull` × how strong the need is: up to twice at its
 * fullest. `eye` is for the eye-catches, `noise` for where its eye wanders by chance (undamped on such a thing).
 */
export function needCalmFor(me: Critter, obj: WorldObject, calm: number): { eye: number; noise: number } {
  // (Startled, it holds back: `brain.frightHolds`.)
  if (calm >= 1 || me.pet.asleep || me.chem.punishment > me.genome.brain.frightHolds) return { eye: calm, noise: calm };
  const f = strongestFeeling(me);
  if (f.bored || f.need < 0 || !easesNeed(me, obj, f.need)) return { eye: calm, noise: calm };
  return { eye: 1 + Math.max(0, me.genome.brain.needPull) * strength(me, f.level), noise: 1 };
}

/** How strong a feeling is for keeping on track (TF): 0 up to `brain.strongFrom`, 1 at its fullest, a straight line between. */
export function strength(me: Critter, level: number): number {
  const from = me.genome.brain.strongFrom;
  if (!(level > from)) return 0;
  return from >= 1 ? 0 : Math.min(1, (level - from) / (1 - from));
}

/**
 * Keeps to what helped that need (TF): for scoring where it looks, the strongest need's learned pulls count in full and
 * every other feeling's (but upset's) for the same 1 − `needFocus` × how strong that need is, so a critter hungrier than it is tired
 * keeps to where it learned food is, not the bed. Learning still sees every feeling as it is (`attentionInputs`).
 */
export function focusedInputs(me: Critter, xa: number[]): number[] {
  if (me.pet.asleep) return xa;
  const f = strongestFeeling(me);
  if (f.bored || f.need < 0 || !(me.genome.brain.needFocus > 0)) return xa;
  const keep = Math.max(0, 1 - me.genome.brain.needFocus * strength(me, f.level));
  if (keep >= 1) return xa;
  const x = xa.slice();
  for (let d = 0; d < DRIVES.length; d++) if (d !== f.need && d !== DISTRESS) x[ATT.feel + d] *= keep;
  return x;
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
  // (TF: its strongest need keeps it on track, boredom widens its eye; see needCalm and focusedInputs.)
  const calm = needCalm(me);
  const xf = focusedInputs(me, xa);
  let seen = -1;
  let seenScore = -Infinity;
  for (let c = 0; c < CLASSES.length && !pet.asleep; c++) {
    const obj = objectOfClass(s, me, c);
    // (TP: nor does what you carry about draw its eye, unless you speak of it.)
    if (!obj || unnoticedInHand(s, me, obj)) {
      me.brain.attentionScores[c] = HIDDEN_SCORE;
      continue;
    }
    // (GF step C: what eases its strongest need isn't damped by it, but pulls harder: needCalmFor.)
    const eye = needCalmFor(me, obj, calm);
    const score =
      tractScore(me.brain.attention, xf, c) +
      visibility(s, me, obj) * eye.eye +
      ((c === CRITTER ? 0 : g.pointPull * drawnEye(s, me, c) * eye.eye) + (me.brain.shown[c] > 0 && spokenTo(s, me, c) ? g.showPull * me.brain.shown[c] : 0)) * mods.answers -
      leavesTaken(s, me, obj) * me.genome.social.takenEye -
      // (CN: wary of it, it looks at it less.)
      waryLook(s, me, obj) +
      (c === pet.attention ? g.attentionStickiness : 0) -
      me.brain.attentionFatigue[c] +
      g.attentionNoise * mods.attentionNoise * eye.noise * nextNoise(s);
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
