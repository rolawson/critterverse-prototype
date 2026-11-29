// Critters talking to each other (C2, 11/22: MC4 and MC5; Rob: "the big bet").
//
// What one critter says, the other hears, if it is awake and within `social.hearRange`. Two kinds of saying:
//
// - Chatter: what it says anyway as it starts something ("spot push ball"), its echoes and its feelings. The other learns
//   from it only what both are attending to (MC4: "while both look at the same thing"): the word for the thing both look
//   at, the word for the action if both are doing it, and, looking at the speaker, the speaker's name for itself. Each
//   word only as that kind of word (the shared look singles the thing out, as your tap does), at `social.hearShare` of
//   the rate your words teach, and nothing to answer, since nobody pats.
// - Telling (MC5): it says something to the other, with its own words, the way Rob does. "no candle" when the other heads
//   for a thing that hurt it (the lit candle), and the other's name when it is lonely and they are apart. If the other knows
//   every word, it takes it as it would from you: "no candle" lands as your "no candle" does, and its name calls it over to
//   the one who said it. If not, it learns from it as chatter about what it is looking at.
//
// Following what it was told within `social.followSec` raises its affinity for the teller (MC3, `followedOther`); a "no"
// from the other lowers it, as a swat does (`scoldedByOther`).
//
// Teaching (C3c, MC6; Rob, 11/28): the urge to teach is a number of its own (`social.urge`), 0 to `social.urgeCap` (the
// middle), not one of the seven feelings: it never kills, has no low state and moves no feeling. It builds while both are
// awake and close, and when it is up and the other is looking at a thing it has a word for, it says that word to the other
// (a third kind of telling, after the two above). The other learns it as above. If the other then says the word, or heads
// for or touches the thing, within `followSec`, that is the teacher's "yes" (DESIGN.md: "something from the teacher has to
// say yes, that"): close, it nuzzles the other, which counts as `social.yesShare` of a pat for that word in the other's
// learning (`yesFromOther`); either way its urge eases and each likes the other more. It can't see what the other knows
// (MC7): it names whatever the other looks at, words the other already has too.
//
// No random numbers are drawn here, and with one critter nothing here runs, so a one-critter run is what it was.

import { apart } from './place.ts';
import { cryWordsSaid } from './cries.ts';
import { critterById, forCritter, living, say, scheduleRedecide } from './critters.ts';
import { feelStrength, hear, meaningOf, pendingLive, shownOf, unitsOfCased, wordFor, yesFromOther } from './language.ts';
import { CRITTER, closeTo, followedOther, otherOf, scoldedByOther, thingOfClass } from './others.ts';
import { touchOther } from './pair.ts';
import { inSight } from './sight.ts';
import type { Command, Critter, MeaningKind, SimEvent, SimState, VerbName } from './types.ts';
import { TICK_HZ, VERBS } from './types.ts';
import { HURT, LONELINESS, SELF, WAIT, secToTicks } from './base.ts';
import { TOUCH_VERBS } from './world.ts';

const COME = VERBS.indexOf('come');

function touching(me: Critter): boolean {
  return TOUCH_VERBS.includes(VERBS[me.pet.action] as VerbName);
}

/** Is it heading for, or touching, a thing of this class? */
function headingFor(me: Critter, cls: number): boolean {
  const p = me.pet;
  return p.attention === cls && touching(me) && (p.phase === 'approach' || p.phase === 'act');
}

/** Its words (known, as it spells them) in `text` that mean one of these, in order, with what kind of word each is. */
function wordsMeaning(me: Critter, text: string, keep: (kind: MeaningKind, index: number) => boolean): { shown: string; kind: MeaningKind }[] {
  const out: { shown: string; kind: MeaningKind }[] = [];
  for (const { unit, shown } of unitsOfCased(me, text)) {
    const w = me.lang.words.find((x) => x.text === unit);
    const m = w && w.known ? meaningOf(w) : null;
    if (m && keep(m.kind, m.index)) out.push({ shown, kind: m.kind === 'who' ? 'noun' : m.kind });
  }
  return out;
}

/** Does the listener know every word in this? */
function knowsAll(listener: Critter, text: string): boolean {
  const units = unitsOfCased(listener, text);
  return units.length > 0 && units.every(({ unit }) => listener.lang.words.some((w) => w.text === unit && w.known));
}

/**
 * The part of what `from` said that `me` can learn from, given what each is attending to (MC4). Told something with words
 * it doesn't all know, it learns the word for what it is looking at ("candle", heading for the candle).
 */
function learnable(from: Critter, me: Critter, text: string, toMe: boolean): { shown: string; kind: MeaningKind }[] {
  const a = from.pet;
  const b = me.pet;
  if (toMe && b.attention >= 0 && b.attention !== CRITTER) return wordsMeaning(from, text, (k, i) => k === 'noun' && i === b.attention);
  if (b.attention === CRITTER) return wordsMeaning(from, text, (k, i) => k === 'who' && i === SELF);
  if (a.attention < 0 || a.attention === CRITTER || b.attention !== a.attention) return [];
  return wordsMeaning(from, text, (k, i) => (k === 'noun' && i === a.attention) || (k === 'verb' && i === a.action && b.action === a.action));
}

/** It hears the other tell it something it has every word for: as from you (commands.ts, `heardSaid`), at the other's pull. */
function toldByOther(s: SimState, me: Critter, from: Critter, text: string, ev: SimEvent[]): void {
  const g = me.genome;
  cryWordsSaid(s, me, text, ev);
  // ("no candle" doesn't call it to the candle, as from you.)
  const notThat = me.lang.aim.at > s.tick ? me.lang.aim.cls : -1;
  const calledBefore = notThat >= 0 ? me.brain.heardNoun[notThat] : 0;
  const hand = s.objects.find((o) => o.kind === 'hand' && o.present);
  const handBefore = hand ? me.brain.heardNoun[hand.cls] : 0;
  const waitBefore = me.brain.heardVerb[WAIT];
  const comeBefore = me.brain.heardVerb[COME];
  const loudest = hear(s, me, text, ev, false, g.social.hearShare, from.id);
  if (notThat >= 0) {
    me.brain.heardNoun[notThat] = calledBefore;
    scoldedByOther(me);
    me.social.told = { how: 'warn', cls: notThat, at: s.tick };
  }
  // Its name from the other: come over to the one who called, not to your hand, and not "wait and look at you".
  if (me.pet.calledAt === s.tick) {
    if (hand) me.brain.heardNoun[hand.cls] = handBefore;
    me.brain.heardVerb[WAIT] = waitBefore;
    const call = wordFor(me, 'who', SELF)?.who[SELF] ?? 0;
    me.brain.heardNoun[CRITTER] = Math.max(me.brain.heardNoun[CRITTER], call);
    me.brain.heardVerb[COME] = Math.max(comeBefore, call);
    me.social.told = { how: 'call', cls: CRITTER, at: s.tick };
  }
  if (loudest >= g.lang.reactAbove || me.social.told?.at === s.tick) scheduleRedecide(s, me, g.brain.reactionSec);
}

/** It warns the other off a thing that hurt it, or calls it over when lonely (MC5). */
function tellOther(s: SimState, me: Critter, other: Critter, ev: SimEvent[]): void {
  const g = me.genome.social;
  const p = me.pet;
  if (p.asleep || other.pet.asleep) return;
  if (p.lastSpokeAt >= 0 && s.tick - p.lastSpokeAt < me.genome.lang.speakCooldownSec * TICK_HZ) return;
  // "no candle": the other heads for a thing that hurt it, as that thing is now (lit), and it can see the other.
  const scold = wordFor(me, 'yelp', HURT);
  const lastWarn = me.social.warnedAt ?? -1;
  if (g.warnEverySec > 0 && scold && (lastWarn < 0 || s.tick - lastWarn >= secToTicks(g.warnEverySec))) {
    for (const h of me.social.hurtBy ?? []) {
      if (!headingFor(other, h.cls)) continue;
      const thing = thingOfClass(s, other, h.cls);
      const name = wordFor(me, 'noun', h.cls);
      if (!thing || thing.state !== h.state || !name || !inSight(s, me, other.pet)) continue;
      say(s, me, `${shownOf(scold)} ${shownOf(name)}`, ev, other.id);
      me.social.warnedAt = s.tick;
      return;
    }
  }
  // Lonely, and apart: it calls the other by name.
  const otherName = wordFor(me, 'noun', CRITTER);
  if (g.callEverySec > 0 && otherName && !closeTo(me, other) && !pendingLive(s, me)) {
    const last = me.social.calledOtherAt ?? -1;
    if ((last < 0 || s.tick - last >= secToTicks(g.callEverySec)) && feelStrength(s, me, LONELINESS) >= g.callAbove) {
      say(s, me, shownOf(otherName), ev, other.id);
      me.social.calledOtherAt = s.tick;
      return;
    }
  }
  teachOther(s, me, other, ev);
}

/**
 * C3c: the urge up, and the other awake, in sight, within hearing and looking at a thing (not at it, not at nothing) it has
 * a word for: it says that word to the other, at most every `teachEverySec`, and remembers what it taught.
 */
function teachOther(s: SimState, me: Critter, other: Critter, ev: SimEvent[]): void {
  const g = me.genome.social;
  if (!(g.teachEverySec > 0) || (me.social.urge ?? 0) < g.teachAbove) return;
  const last = me.social.taughtAt ?? -1;
  if (last >= 0 && s.tick - last < secToTicks(g.teachEverySec)) return;
  const cls = other.pet.attention;
  if (cls < 0 || cls === CRITTER) return;
  if (apart(me.pet, other.pet) > g.hearRange || !inSight(s, me, other.pet)) return;
  const word = wordFor(me, 'noun', cls);
  if (!word) return;
  say(s, me, shownOf(word), ev, other.id);
  const said = ev[ev.length - 1];
  if (said.type === 'said') said.taught = cls;
  me.social.taughtAt = s.tick;
  me.social.taught = { cls, text: word.text, at: s.tick };
}

/** C3c: one tick of the urge to teach: it builds while both are awake and close, never past `urgeCap`. */
function tickUrge(me: Critter, other: Critter): void {
  const g = me.genome.social;
  if (me.pet.asleep || other.pet.asleep || !closeTo(me, other)) return;
  me.social.urge = Math.min(g.urgeCap, (me.social.urge ?? 0) + g.urgePerSec / TICK_HZ);
}

/**
 * C3c: did the other follow the word it taught, within `followSec`? It said the word, or it is heading for or touching the
 * thing, in the teacher's sight. Then the teacher's "yes": close, a nuzzle (company, as any nuzzle, and `yesShare` of a pat
 * for that word in the other's learning); either way, its urge eases `urgeEase` and each likes the other more.
 */
function checkTaught(s: SimState, me: Critter, ev: SimEvent[]): void {
  const t = me.social.taught;
  if (!t || t.at === s.tick) return;
  const pupil = otherOf(s, me);
  const g = me.genome.social;
  if (!pupil || s.tick - t.at > secToTicks(g.followSec)) {
    me.social.taught = undefined;
    return;
  }
  // (Asleep, it sees and hears nothing to answer.)
  if (me.pet.asleep) return;
  const saidIt = ev.some((e) => e.type === 'said' && e.who === pupil.id && e.tick === s.tick && unitsOfCased(me, e.text).some((u) => u.unit === t.text));
  const wentTo = headingFor(pupil, t.cls) && inSight(s, me, pupil.pet);
  if (!saidIt && !wentTo) return;
  me.social.taught = undefined;
  me.social.urge = Math.max(0, (me.social.urge ?? 0) - g.urgeEase);
  followedOther(me);
  followedOther(pupil);
  const nuzzled = closeTo(me, pupil) && !pupil.pet.asleep;
  const shown = shownOf(me.lang.words.find((w) => w.text === t.text) ?? { text: t.text });
  if (nuzzled) {
    touchOther(s, me, pupil, 'nuzzle', 0, ev);
    // (Half a pat for the word as the pupil hears it: its own word for what the teacher said.)
    forCritter(pupil, ev, () => {
      for (const { unit } of unitsOfCased(pupil, shown)) yesFromOther(s, pupil, unit, t.cls, g.yesShare, ev);
    });
  }
  ev.push({ type: 'yes', tick: s.tick, to: pupil.id, word: shown, cls: t.cls, nuzzled });
}

/** Did it do what the other told it? Left the thing alone, or came over, within `followSec`. */
function checkFollowed(s: SimState, me: Critter, ev: SimEvent[]): void {
  const t = me.social.told;
  if (!t || t.at === s.tick) return;
  const other = otherOf(s, me);
  if (!other || s.tick - t.at > secToTicks(me.genome.social.followSec)) {
    me.social.told = undefined;
    return;
  }
  let followed = false;
  if (t.how === 'warn') {
    if (me.pet.attention === t.cls && me.pet.phase === 'act' && touching(me)) {
      me.social.told = undefined;
      return;
    }
    followed = me.pet.attention !== t.cls;
  } else followed = closeTo(me, other);
  if (!followed) return;
  followedOther(me);
  ev.push({ type: 'followed', tick: s.tick, by: other.id, how: t.how });
  me.social.told = undefined;
}

/**
 * The end of a tick, with two critters (C2): each may tell the other something, then each hears what the other said
 * this tick. On a tick you spoke, what they say is their echo of your words, which the other heard from you already.
 */
export function tickTalk(s: SimState, commands: readonly Command[], ev: SimEvent[]): void {
  const alive = living(s);
  if (alive.length < 2) return;
  for (const me of alive) {
    const other = otherOf(s, me);
    if (other) tickUrge(me, other);
  }
  for (const me of alive) {
    const other = otherOf(s, me);
    if (other) forCritter(me, ev, () => tellOther(s, me, other, ev));
  }
  const youSpoke = commands.some((c) => c.type === 'say');
  const said = ev.filter((e) => e.type === 'said' && e.who !== undefined && e.tick === s.tick);
  for (const e of said) {
    if (e.type !== 'said') continue;
    const from = critterById(s, e.who!);
    const me = from ? otherOf(s, from) : null;
    if (!from || !me || me.pet.asleep || apart(me.pet, from.pet) > me.genome.social.hearRange) continue;
    const toMe = e.to === me.id;
    if (youSpoke && !toMe) continue;
    forCritter(me, ev, () => {
      if (toMe && knowsAll(me, e.text) && !pendingLive(s, me)) toldByOther(s, me, from, e.text, ev);
      else {
        for (const w of learnable(from, me, e.text, toMe)) hear(s, me, w.shown, ev, true, me.genome.social.hearShare, from.id, w.kind);
      }
    });
  }
  for (const me of alive) forCritter(me, ev, () => checkFollowed(s, me, ev));
  for (const me of alive) forCritter(me, ev, () => checkTaught(s, me, ev));
}

/** C3c: its urge to teach, 0 to `social.urgeCap` (for the card). */
export function urgeOf(me: Critter): number {
  return me.social.urge ?? 0;
}
