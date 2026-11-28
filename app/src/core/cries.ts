// Crying out, and words for how it feels (pass 15 and after): its praise and scold words, "no candle" landing a moment later,
// fixing a word it got wrong, a yelp, saying how it feels, and the punishment a hurt spreads over every way of touching a thing.

import { DEC, decisionInputs } from './brain.ts';
import { fadePerTick, injectPunishment, injectReward } from './chemistry.ts';
import { lowMods } from './low.ts';
import { actionInFocus, bodyWordFor, confirmPending, cryWordsIn, denyPending, doubtWord, feelStrength, guessAfterScold, pendingLive, meaningOf, sameScoldedAct, shownOf, thingNamedIn, wordFor } from './language.ts';
import { nextRandom } from './rng.ts';
import type { Critter, HeardWord, SimEvent, SimState, VerbName, WordEntry } from './types.ts';
import { BODY_FEELS, CLASSES, DRIVES, TICK_HZ, VERBS, YELPS } from './types.ts';
import { bodyFeelStrength } from './fever.ts';
import { HEARD_QUIET, TOUCH_VERBS, YELP_SOUNDS } from './world.ts';
import { DELIGHTED, HURT, SELF, secToTicks } from './base.ts';
import { say, scheduleRedecide } from './critters.ts';

/**
 * Fixing a wrong word (pass 15, Rob: let it play out, and let the player fix it with pat and scold). A scolding within
 * `wrongWordSec` of starting an action that carried out a word it knows ("eat", and it jumped) weakens that word's link to
 * what it did and puts the word in doubt (`doubtWord` in language.ts). A word it is still unsure of gets the usual "no,
 * not that" instead (`denyPending`), so it isn't punished twice. One scolding, one correction.
 */
export function correctWord(s: SimState, me: Critter, ev: SimEvent[]): void {
  const a = me.lang.actedOn;
  if (a.texts.length === 0 || a.tick < 0 || s.tick - a.tick > secToTicks(me.genome.lang.wrongWordSec)) return;
  const unsure = pendingLive(s, me) ? me.lang.pending.texts : [];
  let opened = false;
  for (const text of a.texts) {
    if (unsure.includes(text) || !doubtWord(s, me, text, a.action, a.cls, ev) || opened) continue;
    // (BT, the 11/22 plan, change 3: the scolding starts it guessing at once, and not back at what it was scolded for, so
    // "scold, then pat the right thing" is the whole fix.)
    guessAfterScold(s, me, text);
    me.brain.tried[a.action] += me.genome.lang.triedStep;
    opened = true;
  }
  a.texts = [];
}

/**
 * Note the words it knew that the action it is starting carries out: told "jump", it jumps. Only a word still ringing
 * (the call it made hasn't faded) whose meaning is this action or this thing. The note stays until another word-led
 * action replaces it; `wrongWordSec` decides how long a scolding can still be about it.
 */
export function noteActedOn(s: SimState, me: Critter): void {
  const pet = me.pet;
  const heard = me.lang.lastKnown;
  if (heard.texts.length === 0 || heard.tick < 0 || s.tick - heard.tick > secToTicks(me.genome.lang.confirmWindowSec)) return;
  const texts: string[] = [];
  for (const text of heard.texts) {
    const w = me.lang.words.find((x) => x.text === text);
    const m = w ? meaningOf(w) : null;
    if (!m) continue;
    if (m.kind === 'verb' && m.index === pet.action && me.brain.heardVerb[pet.action] >= HEARD_QUIET) texts.push(text);
    else if (m.kind === 'noun' && m.index === pet.attention && pet.attention >= 0 && me.brain.heardNoun[pet.attention] >= HEARD_QUIET) texts.push(text);
  }
  if (texts.length > 0) me.lang.actedOn = { texts, tick: s.tick, action: pet.action, cls: pet.attention };
}

/**
 * Its words for its two cries (Rob, 11/21: "good" and "no", or any word the player likes). Heard, one brings back a little
 * of that cry's feeling: its praise word a share of a pat's reward, its scold word a share of a scolding's punishment, at
 * its pull (which wears off if you never back it). No feeling changes: company, calm and rest still come from your hand.
 * It answers a word already on its mind like the Pat or Scold button, and its scold word corrects a word it just carried
 * out, as a scolding does. "no" with a thing ("no candle") lands a moment later, once it has looked, and spreads over every
 * touching action on that thing. Returns the words a "yes" settled, for the echo.
 */
export function cryWordsSaid(s: SimState, me: Critter, text: string, ev: SimEvent[]): HeardWord[] {
  const g = me.genome;
  const said = cryWordsIn(me, text);
  if (said.length === 0) return [];
  const { word, cry } = said[0];
  const answers = lowMods(me).answers;
  // Only a word already on its mind: one from something said before, not from this sentence.
  const answering = pendingLive(s, me) && me.lang.pending.since < s.tick;
  let settled: HeardWord[] = [];
  // Heard again before the last one was backed: that one went unbacked.
  if (typeof word.cryHeardAt === 'number' && word.cryHeardAt >= 0) wearCryWord(word, g.lang.cryWears);
  const pull = word.pull ?? 1;
  // (Spoken, an answer comes later than a click: it is about what it was doing when you started saying it.)
  const note = me.lang.listening;
  const from = note.tick >= 0 && s.tick - note.tick <= secToTicks(g.lang.listenWindowSec) ? note.tick : -1;
  if (cry === DELIGHTED) {
    if (answering) {
      settled = confirmPending(s, me, ev, from);
      quietYelps(s, me);
    }
    const amount = g.lang.praiseWordReward * pull * answers;
    injectReward(me, amount);
    if (amount > 0) ev.push({ type: 'reward', tick: s.tick, amount, source: `"${shownOf(word)}"` });
  } else {
    if (answering && !sameScoldedAct(me)) {
      quietYelps(s, me);
      denyPending(s, me);
      me.brain.tried[actionInFocus(s, me, from)] += g.lang.triedStep;
    }
    correctWord(s, me, ev);
    const amount = Math.min(1, g.lang.scoldWordPunishment * pull * answers);
    const thing = thingNamedIn(me, text);
    if (thing >= 0 && g.lang.scoldAimSec > 0) me.lang.aim = { at: s.tick + Math.max(1, secToTicks(g.lang.scoldAimSec)), cls: thing, amount };
    else {
      injectPunishment(me, amount);
      if (amount > 0) ev.push({ type: 'punishment', tick: s.tick, amount, source: `"${shownOf(word)}"` });
    }
    // It stops in its tracks, as for a scolding.
    scheduleRedecide(s, me, g.brain.reactionSec);
  }
  // Backed already: you patted or scolded it (or it cried out) a moment before you said it.
  const window = secToTicks(g.lang.cryBackedSec);
  const backedAt = cry === DELIGHTED ? me.pet.lastPattedAt : me.pet.lastScoldedAt;
  const cried = me.pet.lastYelp.kind === cry && me.pet.lastYelp.tick >= 0 && s.tick - me.pet.lastYelp.tick <= window;
  if ((backedAt >= 0 && s.tick - backedAt <= window) || cried) backCryWord(me, word);
  else word.cryHeardAt = s.tick;
  ev.push({ type: 'cryword', tick: s.tick, word: word.text, shown: shownOf(word), kind: YELPS[cry], pull: word.pull ?? 1, answered: answering });
  return settled;
}

/** Its word for a cry, backed by a real pat or scolding (or that cry): it gets back part of the pull it had lost. */
function backCryWord(me: Critter, w: WordEntry): void {
  const p = w.pull ?? 1;
  w.pull = p + me.genome.lang.cryRecovers * (1 - p);
  w.cryHeardAt = -1;
}

/** A pat backs a praise word said a moment ago; a scolding, a scold word; a cry, its own. */
export function backCryWords(s: SimState, me: Critter, cry: number): void {
  const window = secToTicks(me.genome.lang.cryBackedSec);
  for (const w of me.lang.words) {
    if (typeof w.cryHeardAt !== 'number' || w.cryHeardAt < 0 || s.tick - w.cryHeardAt > window) continue;
    const m = meaningOf(w);
    if (m && m.kind === 'yelp' && m.index === cry) backCryWord(me, w);
  }
}

function wearCryWord(w: WordEntry, by: number): void {
  w.pull = (w.pull ?? 1) * (1 - by);
  w.cryHeardAt = -1;
}

/** A cry word said and never backed within `cryBackedSec` wears a little thinner. */
export function tickCryWords(s: SimState, me: Critter): void {
  const window = secToTicks(me.genome.lang.cryBackedSec);
  for (const w of me.lang.words) {
    if (typeof w.cryHeardAt === 'number' && w.cryHeardAt >= 0 && s.tick - w.cryHeardAt > window) wearCryWord(w, me.genome.lang.cryWears);
  }
}

/**
 * "no candle" lands (pass 15): the scold word's punishment, a moment after the sentence, and this share of it spread over
 * every touching action on that thing, as a burn's is (section 6), without raising soreness, as if it were looking at the
 * thing. So "no candle" teaches "leave the candle alone" without a burn. (The plan had the thing's name call it over first,
 * so the punishment would find it looking; measured, that drew it back to the candle, so the name doesn't call it now.)
 */
export function tickAim(s: SimState, me: Critter, ev: SimEvent[]): void {
  const aim = me.lang.aim;
  if (aim.at < 0 || s.tick < aim.at) return;
  injectPunishment(me, aim.amount);
  if (aim.amount > 0) ev.push({ type: 'punishment', tick: s.tick, amount: aim.amount, source: `"no" and the ${CLASSES[aim.cls]}` });
  const verb = VERBS[me.pet.action] as VerbName;
  const touching = me.pet.attention === aim.cls && TOUCH_VERBS.includes(verb) ? verb : null;
  spreadPunishment(s, me, aim.cls, touching, aim.amount * me.genome.lang.scoldAimSpreads, true);
  me.lang.aim = { at: -1, cls: -1, amount: 0 };
}

/**
 * A touch that hurts teaches every way of touching that thing at once (thirteenth pass). Burned for pushing the lit
 * candle, it learned only "don't push it", and still bit, grabbed and swatted it: six ways to touch it, six lessons.
 * Now the burn's punishment also reaches each other touching action, on the connections about that thing only (seeing
 * it, and each feeling paired with seeing it), so it learns "don't touch the lit candle" without "don't grab anything".
 * The punishment fades over a second or so and teaches all the while, so it is applied here at once for its whole life,
 * the way it reaches the action it was doing. Only the fast weights move; repeats make it last, as with any lesson.
 */
export function spreadPain(s: SimState, me: Critter, cls: number, verb: VerbName, rise: number): void {
  const share = me.genome.brain.painSpreads;
  if (!(share > 0) || !(rise > 0) || cls < 0) return;
  spreadPunishment(s, me, cls, verb, Math.min(1, rise * me.genome.chem.punishmentPerDriveRise) * share, false);
}

/**
 * Punishment spread over every touching action on one thing (but `except`, which the punishment itself reaches), on the
 * connections about that thing only. `asIfSeen`: as if it were looking at it (for "no candle", which is about the candle
 * whether or not it has turned to it yet).
 */
function spreadPunishment(s: SimState, me: Critter, cls: number, except: VerbName | null, punish: number, asIfSeen: boolean): void {
  if (!(punish > 0) || cls < 0) return;
  const lasts = 1 / (1 - fadePerTick(me.genome.chem.punishmentHalfLifeSec));
  const t = me.brain.decision;
  const x = decisionInputs(s, me);
  const about = [DEC.see + cls, ...DRIVES.map((_, d) => DEC.pair + d * CLASSES.length + cls)];
  if (asIfSeen) {
    const feel = lowMods(me).feelInputs;
    x[DEC.see + cls] = me.genome.brain.seeActivity;
    DRIVES.forEach((_, d) => (x[DEC.pair + d * CLASSES.length + cls] = me.chem.drives[d] * feel));
  }
  for (const other of TOUCH_VERBS) {
    if (other === except) continue;
    const o = VERBS.indexOf(other);
    for (const i of about) {
      const a = Math.min(1, x[i] ?? 0);
      if (!(a > 0)) continue;
      const k = i * t.nOut + o;
      t.inhFast[k] = 1 - (1 - t.inhFast[k]) * Math.exp(-me.genome.brain.learnRate * punish * lasts * a);
    }
  }
}

/** A pat or a scolding that answers a word is an answer, not a reaction: no cry for a moment. */
export function quietYelps(s: SimState, me: Critter): void {
  const until = s.tick + secToTicks(me.genome.lang.yelpAnswerQuietSec);
  if (until > me.pet.yelpReadyAt) me.pet.yelpReadyAt = until;
}

/**
 * Hurt (a strong punishment) or delighted (a strong reward): it cries out. The cry is innate and not a word.
 * If the player has taught it a word for that cry, it says the word instead.
 * Either way the cry stays on its mind for a few seconds, so a word said straight after is about the cry.
 */
export function tickYelp(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome.lang;
  if (s.tick < me.pet.yelpReadyAt) return;
  let kind = -1;
  // (A level of 0 or less switches that cry off, rather than making it cry forever.)
  // (FL: a fall's punishment is its own lesson, and hurts as much.)
  if (g.yelpHurtAbove > 0 && Math.max(me.chem.punishment, me.chem.fallLesson) >= g.yelpHurtAbove) kind = HURT;
  else if (g.yelpDelightAbove > 0 && me.chem.reward >= g.yelpDelightAbove) kind = DELIGHTED;
  if (kind < 0) return;

  me.pet.yelpReadyAt = s.tick + secToTicks(g.yelpCooldownSec);
  me.pet.lastYelp = { kind, tick: s.tick };
  me.lang.yelpTrace[kind] = 1;
  // (The cry itself backs its word, if it was said a moment ago: pass 15.)
  backCryWords(s, me, kind);
  const word = wordFor(me, 'yelp', kind);
  if (word) {
    say(s, me, `${shownOf(word)}!`, ev);
    word.yelp[kind] += g.rehearsal * (1 - word.yelp[kind]);
  } else {
    // A sound, not a word: it opens its mouth but this is not speech.
    me.pet.said = { text: YELP_SOUNDS[YELPS[kind]], tick: s.tick };
    me.pet.lastSpokeAt = s.tick;
  }
  ev.push({ type: 'yelped', tick: s.tick, kind: YELPS[kind], word: word ? shownOf(word) : null });
}

/**
 * Once it has a word for a feeling, it says it by itself while it plainly feels that way:
 * "spot hungry", with its name first if it has one. Rarely, so it doesn't nag, and never while it is
 * busy working out what a new word means.
 */
export function maybeSayFeeling(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome.lang;
  const pet = me.pet;
  if (pendingLive(s, me) || pet.asleep) return;
  if (pet.lastSpokeAt >= 0 && s.tick - pet.lastSpokeAt < g.speakCooldownSec * TICK_HZ) return;
  if (pet.lastFeltAt >= 0 && s.tick - pet.lastFeltAt < g.feelSpeakCooldownSec * TICK_HZ) return;
  let drive = -1;
  let strongest = 0;
  for (let d = 0; d < DRIVES.length; d++) {
    const strength = feelStrength(s, me, d);
    if (strength > strongest && wordFor(me, 'feel', d)) {
      drive = d;
      strongest = strength;
    }
  }
  // (H1, TR4: feeling hot or cold is said the same way, with its word for its body hot: "spot hot". H2b, SK4: and
  // feeling sick, "spot sick".)
  let trait = -1;
  for (let t = 0; t < BODY_FEELS.length; t++) {
    const strength = bodyFeelStrength(me, t);
    if (strength > strongest && bodyWordFor(me, t)) {
      trait = t;
      drive = -1;
      strongest = strength;
    }
  }
  if (drive < 0 && trait < 0) return;
  if (nextRandom(s) >= (g.feelTalkPerSec * strongest) / TICK_HZ) return;
  if (trait >= 0) {
    const hotWord = bodyWordFor(me, trait)!;
    const name = wordFor(me, 'who', SELF);
    say(s, me, name ? `${shownOf(name)} ${shownOf(hotWord)}` : shownOf(hotWord), ev);
    pet.lastFeltAt = s.tick;
    hotWord.body[trait] += g.rehearsal * (1 - hotWord.body[trait]);
    if (name) name.who[SELF] += g.rehearsal * (1 - name.who[SELF]);
    return;
  }
  const feelWord = wordFor(me, 'feel', drive);
  if (!feelWord) return;
  const nameWord = wordFor(me, 'who', SELF);
  say(s, me, nameWord ? `${shownOf(nameWord)} ${shownOf(feelWord)}` : shownOf(feelWord), ev);
  pet.lastFeltAt = s.tick;
  // Practice, as with every word it uses.
  feelWord.feel[drive] += g.rehearsal * (1 - feelWord.feel[drive]);
  if (nameWord) nameWord.who[SELF] += g.rehearsal * (1 - nameWord.who[SELF]);
}
