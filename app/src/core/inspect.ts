// The "what it's thinking" readout.
// A read-only summary of the pet's state in plain terms. It changes nothing.
// This is the first "kit": a view on numbers the simulation already holds.

import { cautionNow } from './caution.ts';
import { DEC, decisionInputLabels, decisionInputs } from './brain.ts';
import { feelStrength, inDoubt, isGuessing, meaningName, meaningOf, shownOf, shownText } from './language.ts';
import { HIDDEN_SCORE, musicPlayedSec, tooMuchMusic, whyNoSleep } from './sim.ts';
import { lowName } from './low.ts';
import type { Critter, ActionPhase, ClassName, DriveName, KindName, MeaningKind, SimState, TraitName, VerbName, YelpName } from './types.ts';
import { BODY_FEELS, CLASSES, DRIVES, FEELINGS, TICK_HZ, TRAITS, VERBS, YELPS } from './types.ts';
import { airFor, bodyTrait, climbTimesFor, onBed, warmedBy } from './heat.ts';
import type { TeachingReport } from './teaching.ts';
import { teachingReport } from './teaching.ts';
import { sightShareNow } from './sight.ts';
import { feverClimbTimes, feverPace, feverish } from './fever.ts';
import { deathOf } from './overrides.ts';

export interface ThinkingWord {
  /** The word as the pet stores it (lowercase): what "forget" takes. */
  text: string;
  /** As the player spelled it ("Mochi"): what the page shows. */
  shown: string;
  known: boolean;
  strength: number;
  timesHeard: number;
  meaning: { kind: MeaningKind; name: string } | null;
  /** The second-best guess, when the pet is torn between two meanings. */
  otherGuess: { kind: MeaningKind; name: string; strength: number } | null;
  /** Scolded right after it acted on it, and not settled since (pass 15): it isn't sure of this word. */
  inDoubt: boolean;
  /** Where it learned the word (C1b, UI8): the id of the critter it heard it from, or null for the player. */
  from: number | null;
  /** The other critter in the room knows this word too (UI8). */
  both: boolean;
  /**
   * Its other sense (H1, TR4: one word, two senses): a word mostly about a trait in things that it has also learned for
   * its own body ("hot": hot things, and itself hot), or the other way round. Null when it has only the one.
   */
  alsoSense: { kind: MeaningKind; name: string; strength: number } | null;
}

export interface Thinking {
  seconds: number;
  /** This critter's own age in seconds (SC): from its birth tick, not the room's start. */
  age: number;
  drives: { name: DriveName; level: number }[];
  reward: number;
  punishment: number;
  /** How much life it has left, 0 to 1: 1 until a feeling sits at its worst. */
  health: number;
  /** Caution (CN): what is left of it, whether it is moving away or only wary, and which bars it shows on. Null when none. */
  caution: ReturnType<typeof cautionNow>;
  /** In any low state. */
  ill: boolean;
  /** The low states it is in, strongest cause first: the feeling, the state's name, and how deep (1 while the feeling is still high). */
  lows: { drive: DriveName; feeling: string; state: string; depth: number }[];
  /** A feeling at its worst, and how many seconds it has left before it dies of it (in view). Null when none is. */
  dying: { drive: DriveName; feeling: string; secondsLeft: number } | null;
  /** The death clock is still above zero, but the feeling is back under the death line: it is getting better. */
  recovering: { drive: DriveName; feeling: string } | null;
  /** It has died, and of what. */
  dead: { drive: DriveName; feeling: string } | null;
  /**
   * What keeps it from going to sleep on the bed by itself (Rob, 11/20: only somewhere dark and quiet): the lava lamp's
   * or the candle's light, the music, a window. Null when the bed is fine (or there is none).
   */
  /** A thing whose light or sound reaches the bed (its kind), or a window. */
  bedKeptAwakeBy: KindName | 'window' | null;
  /** The jambox: seconds of music left (null when it isn't playing), how much it played in the last ten minutes, and whether that is too much. */
  music: { secondsLeft: number | null; playedSec: number; tooMuch: boolean } | null;
  lookingAt: ClassName | null;
  doing: VerbName;
  phase: ActionPhase;
  attention: { name: ClassName; score: number; visible: boolean; chosen: boolean }[];
  actions: { name: VerbName; score: number; chosen: boolean }[];
  /** The inputs that pushed hardest for (or against) the chosen action. */
  why: { label: string; /** The input's own name ('feel:hunger+see:ball'), for the page to draw as pictures. */ raw: string; amount: number }[];
  /** What a pat or a scolding would land on if it came right now. */
  credit: { label: string; /** Which action and which class of thing (indexes into VERBS and CLASSES), for the page's icons. */ verb: VerbName; cls: ClassName; share: number }[];
  words: ThinkingWord[];
  /** The word it is trying things to work out, if any. */
  guessing: string | null;
  /** The word a pat right now would confirm, if any. */
  unsureOf: string | null;
  /** The player has tapped the pet: the next word is about its inside. */
  selected: boolean;
  /** Asleep, and how many seconds until it wakes by itself. Null when awake. */
  asleepFor: number | null;
  /** The feeling it plainly has right now (the strongest one), and whether it has a word for it. */
  feeling: { drive: DriveName; adjective: string; strength: number; /** Strong enough that a word said now, and a pat, would be taken as being about it. */ plain: boolean; wordKnown: boolean } | null;
  /** The cry it made a moment ago, while a word said now would still be about it. */
  yelp: { name: YelpName; strength: number; /** Fresh enough that a word said now would be taken as being about it. */ recent: boolean; wordKnown: boolean } | null;
  /**
   * Its body temperature (H1, TE1): 0 the cold end, 1 the hot end; the comfortable band; the air where it stands; whether
   * it is hot or cold (past the band) or neither; and how many times as fast each feeling climbs by itself now (1 in the
   * band: Rob's table).
   */
  temperature: { value: number; air: number; bandLow: number; bandHigh: number; trait: TraitName | null; climbs: { drive: DriveName; times: number }[]; fever: { secLeft: number; pace: number } | null; /** (11/22) How much a warm thing (or the bed) is warming it, 0 to 1; and whether it lies on the bed. */ warming: number; onBed: boolean };
  /** How well it is taught (11/22): its words against the test critters, and how often lately it did what it was told. */
  teaching: TeachingReport;
  /** How far it sees from the floor now, as a share of the lived span each way (11/22: wider with the lights on). */
  sight: number;
}

const FEELING = FEELINGS;

/** Turn an input cell's name into plain words. */
export function describeInput(label: string): string {
  if (label === 'bias') return 'habit';
  return label
    .split('+')
    .map((part) => {
      const [kind, name] = part.split(':');
      if (kind === 'feel') return FEELING[name as DriveName] ?? name;
      if (kind === 'see') return name === 'hand' ? 'sees your hand' : `sees ${name}`;
      if (kind === 'hear') return `heard a word for "${name}"`;
      if (kind === 'is') return name === 'holding' ? 'holding something' : name === 'asleep' ? 'asleep' : name;
      if (kind === 'holding') return `holding the ${name}`;
      return part;
    })
    .join(' + ');
}

/**
 * The feeling it plainly has right now (the strongest, 0 to 1), or null for none: the one the card over a critter shows
 * and the face it wears (C1b). The same reading as the thinking panel's `feeling`, without building the rest of it.
 */
export function strongestFeeling(s: SimState, me: Critter): { drive: DriveName; strength: number } | null {
  let best: { drive: DriveName; strength: number; level: number } | null = null;
  for (let d = 0; d < DRIVES.length; d++) {
    const strength = feelStrength(s, me, d);
    const level = me.chem.drives[d];
    // (Two at full strength: the one that is higher.)
    if (strength > 0 && (!best || strength > best.strength || (strength === best.strength && level > best.level))) best = { drive: DRIVES[d], strength, level };
  }
  return best ? { drive: best.drive, strength: best.strength } : null;
}

export function inspect(s: SimState, me: Critter): Thinking {
  const pet = me.pet;
  const V = VERBS.length;
  const decision = me.brain.decision;

  const why: Thinking['why'] = [];
  if (pet.attention >= 0) {
    const x = decisionInputs(s, me);
    const labels = decisionInputLabels();
    for (let i = 0; i < DEC.size; i++) {
      if (x[i] === 0) continue;
      const k = i * V + pet.action;
      const amount = x[i] * (decision.excFast[k] - decision.inhFast[k]);
      if (Math.abs(amount) >= 0.05) why.push({ label: describeInput(labels[i]), raw: labels[i], amount });
    }
    why.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
    why.length = Math.min(why.length, 3);
  }

  const credit: Thinking['credit'] = [];
  for (let c = 0; c < CLASSES.length; c++) {
    for (let v = 0; v < V; v++) {
      const share = decision.responsible[(DEC.see + c) * V + v];
      if (share >= 0.08) credit.push({ label: `${VERBS[v]} ${CLASSES[c]}`, verb: VERBS[v], cls: CLASSES[c], share });
    }
  }
  credit.sort((a, b) => b.share - a.share);
  credit.length = Math.min(credit.length, 3);

  // (The other critters alive, to say which words both know.)
  const sharers = s.critters.filter((c) => c !== me && !c.pet.dead);
  const words: ThinkingWord[] = me.lang.words.map((w) => {
    const m = meaningOf(w);
    let other: { kind: MeaningKind; name: string; strength: number } | null = null;
    const consider = (kind: MeaningKind, name: string, strength: number, isMain: boolean): void => {
      if (isMain || strength < 0.1) return;
      if (!other || strength > other.strength) other = { kind, name, strength };
    };
    w.noun.forEach((a, c) => consider('noun', CLASSES[c], a, m?.kind === 'noun' && m.index === c));
    w.verb.forEach((a, v) => consider('verb', VERBS[v], a, m?.kind === 'verb' && m.index === v));
    w.who.forEach((a, p) => consider('who', 'itself', a, m?.kind === 'who' && m.index === p));
    w.feel.forEach((a, d) => consider('feel', FEELINGS[DRIVES[d]], a, m?.kind === 'feel' && m.index === d));
    w.yelp.forEach((a, y) => consider('yelp', YELPS[y], a, m?.kind === 'yelp' && m.index === y));
    // (H1: a trait things show, and its body hot or cold. Taught "hot" only at the soup, the main meaning is the soup and
    // the trait is the other guess: the panel shows it thinks "hot" means soup.)
    const twin = (kind: MeaningKind, i: number): boolean => !!m && m.index === i && ((m.kind === 'trait' && kind === 'body') || (m.kind === 'body' && kind === 'trait'));
    (w.trait ?? []).forEach((a, t) => !twin('trait', t) && consider('trait', TRAITS[t], a, m?.kind === 'trait' && m.index === t));
    // (H2b: and feeling sick, the body's third feeling, with no trait beside it.)
    (w.body ?? []).forEach((a, t) => !twin('body', t) && consider('body', `feeling ${BODY_FEELS[t]}`, a, m?.kind === 'body' && m.index === t));
    const twinOf = m && (m.kind === 'trait' || m.kind === 'body') ? (m.kind === 'trait' ? 'body' : 'trait') : null;
    const twinStrength = twinOf ? ((twinOf === 'trait' ? w.trait : w.body)?.[m!.index] ?? 0) : 0;
    const alsoSense = twinOf && m!.index < TRAITS.length && twinStrength >= me.genome.lang.knownThreshold ? { kind: twinOf as MeaningKind, name: twinOf === 'trait' ? TRAITS[m!.index] : `feeling ${TRAITS[m!.index]}`, strength: twinStrength } : null;
    return {
      alsoSense,
      text: w.text,
      shown: shownOf(w),
      known: w.known,
      strength: m?.strength ?? 0,
      timesHeard: w.timesHeard,
      meaning: m ? { kind: m.kind, name: meaningName(m) } : null,
      otherGuess: other,
      inDoubt: inDoubt(s, w),
      from: typeof w.from === 'number' ? w.from : null,
      both: w.known && sharers.some((c) => c.lang.words.some((x) => x.known && x.text === w.text)),
    };
  });
  words.sort((a, b) => b.strength - a.strength);

  const knownMeaning = (kind: MeaningKind, index: number): boolean =>
    me.lang.words.some((w) => {
      const m = w.known ? meaningOf(w) : null;
      return !!m && m.kind === kind && m.index === index;
    });
  let feeling: Thinking['feeling'] = null;
  for (let d = 0; d < DRIVES.length; d++) {
    const strength = feelStrength(s, me, d);
    if (strength > 0 && (!feeling || strength > feeling.strength)) {
      feeling = { drive: DRIVES[d], adjective: FEELINGS[DRIVES[d]], strength, plain: strength >= me.genome.lang.feelHoldAbove, wordKnown: knownMeaning('feel', d) };
    }
  }
  let yelp: Thinking['yelp'] = null;
  const cry = me.pet.lastYelp.kind;
  if (cry >= 0 && me.lang.yelpTrace[cry] >= me.genome.lang.yelpFreshAbove) {
    yelp = { name: YELPS[cry], strength: me.lang.yelpTrace[cry], recent: me.lang.yelpTrace[cry] >= me.genome.lang.yelpHoldAbove, wordKnown: knownMeaning('yelp', cry) };
  }

  const lows: Thinking['lows'] = [];
  for (let d = 0; d < DRIVES.length; d++) {
    if (me.pet.low[d] > 0) lows.push({ drive: DRIVES[d], feeling: FEELINGS[DRIVES[d]], state: lowName(me, d), depth: me.pet.low[d] });
  }
  lows.sort((a, b) => me.chem.drives[DRIVES.indexOf(b.drive)] - me.chem.drives[DRIVES.indexOf(a.drive)]);
  // Dying only while a feeling is at or above the death line. Once it is back under the line the clock still runs back
  // down (at several times the speed), but that is recovering, not danger: no warning, no countdown.
  let dying: Thinking['dying'] = null;
  let recovering: (NonNullable<Thinking['recovering']> & { clock: number }) | null = null;
  for (let d = 0; d < DRIVES.length; d++) {
    const clock = me.pet.deathClock[d];
    if (clock <= 0) continue;
    if (me.chem.drives[d] >= deathOf('deathAt', me.genome.low.deathAt)) {
      const left = Math.max(0, deathOf('deathAfterSec', me.genome.low.deathAfterSec) - clock);
      if (!dying || left < dying.secondsLeft) dying = { drive: DRIVES[d], feeling: FEELINGS[DRIVES[d]], secondsLeft: left };
    } else if (!recovering || clock > recovering.clock) {
      recovering = { drive: DRIVES[d], feeling: FEELINGS[DRIVES[d]], clock };
    }
  }
  const box = s.objects.find((o) => o.kind === 'jambox');
  const bed = s.objects.find((o) => o.kind === 'bed');
  const music: Thinking['music'] = box
    ? { secondsLeft: box.state === 'playing' && s.jam.until >= 0 ? Math.max(0, (s.jam.until - s.tick) / TICK_HZ) : null, playedSec: musicPlayedSec(s), tooMuch: tooMuchMusic(s) }
    : null;

  return {
    seconds: s.tick / TICK_HZ,
    age: Math.max(0, s.tick - me.born) / TICK_HZ,
    drives: DRIVES.map((name, d) => ({ name, level: me.chem.drives[d] })),
    reward: me.chem.reward,
    punishment: me.chem.punishment,
    health: me.chem.health,
    caution: cautionNow(me),
    ill: me.pet.ill,
    lows,
    dying,
    recovering: dying ? null : recovering ? { drive: recovering.drive, feeling: recovering.feeling } : null,
    dead: me.pet.dead && me.pet.diedOf >= 0 ? { drive: DRIVES[me.pet.diedOf], feeling: FEELINGS[DRIVES[me.pet.diedOf]] } : null,
    bedKeptAwakeBy: bed ? whyNoSleep(s, me, bed.x) : null,
    music,
    lookingAt: pet.attention >= 0 ? (CLASSES[pet.attention] as ClassName) : null,
    doing: VERBS[pet.action] as VerbName,
    phase: pet.phase,
    attention: CLASSES.map((name, c) => ({
      name,
      score: me.brain.attentionScores[c],
      visible: me.brain.attentionScores[c] > HIDDEN_SCORE,
      chosen: c === pet.attention,
    })),
    actions: VERBS.map((name, v) => ({ name, score: me.brain.actionScores[v], chosen: v === pet.action })),
    why,
    credit,
    words,
    guessing: isGuessing(s, me) ? shownText(me, me.lang.pending.texts[0]) : null,
    unsureOf: me.lang.pending.texts.length > 0 && s.tick <= me.lang.pending.until ? shownText(me, me.lang.pending.texts[0]) : null,
    selected: me.brain.selected > 0.05,
    asleepFor: me.pet.asleep ? Math.max(0, (me.pet.wakeAt - s.tick) / TICK_HZ) : null,
    feeling,
    yelp,
    temperature: {
      value: me.pet.temp,
      air: airFor(s, me),
      bandLow: me.genome.heat.bandLow,
      bandHigh: me.genome.heat.bandHigh,
      trait: bodyTrait(me) >= 0 ? TRAITS[bodyTrait(me)] : null,
      // (H2b: a fever's own climbs too.)
      climbs: DRIVES.map((drive, d) => ({ drive, times: climbTimesFor(me, d) * feverClimbTimes(me, d) })),
      // (H2b: a fever, how long it has left at today's pace, and how fast its clock runs now: rest, a fire.)
      fever: feverish(me) ? { secLeft: me.pet.fever, pace: feverPace(s, me) } : null,
      warming: warmedBy(s, me),
      onBed: onBed(s, me),
    },
    teaching: teachingReport(s, me),
    sight: sightShareNow(s, me),
  };
}
