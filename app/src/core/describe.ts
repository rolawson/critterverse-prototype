// Info cards: what each thing in the room does to the pet, in plain words, read straight from the world data and the
// genome. Behind the page's "show the numbers" switch. A read-only view: it changes nothing.
//
//   Apple · eat: hunger −0.45; if it wasn't hungry: upset +0.04 (a tummy ache)

import type { Genome } from './genome.ts';
import type { ClassName, DriveName, KindName, VerbName } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';
import type { Affordance, AffordanceSource, DriveChanges } from './world.ts';
import { CLASS_DEFS, GRABBABLE, KIND_DEFS, NO_RELIEF_BELOW, VERB_DEFS, sensesLines } from './world.ts';
import { effortOf, effortWord, exertion, isExercise, walkEffort } from './body.ts';

/** What each drive is called on a card. */
const DRIVE_WORD: Record<DriveName, string> = {
  hunger: 'hunger',
  tiredness: 'tiredness',
  boredom: 'boredom',
  loneliness: 'loneliness',
  distress: 'upset',
  pain: 'soreness',
  fear: 'fear',
};

/** "if it wasn't hungry": what having nothing to relieve means, by the drive the action eases. */
const NOT_FEELING: Record<DriveName, string> = {
  hunger: "if it wasn't hungry",
  tiredness: "if it wasn't tired",
  boredom: "if it wasn't bored",
  loneliness: "if it wasn't lonely",
  distress: "if it wasn't upset",
  pain: "if it wasn't sore",
  fear: "if it wasn't scared",
};

/** The name of each thing on its card. */
export const THING_NAMES: Record<KindName, string> = {
  food: 'Apple',
  ball: 'Ball',
  bed: 'Bed',
  candle: 'Candle',
  jack: 'Jack-in-the-box',
  doll: 'Doll',
  lamp: 'Lava lamp',
  trampoline: 'Trampoline',
  hand: 'Your hand',
  platform: 'Floating platform',
  soup: 'Bowl of soup',
  jambox: 'Jambox',
  plant: 'Plant',
  urn: 'Glass urn of water',
  critter: 'The other critter',
  // (H1.)
  torch: 'Torch',
  cauldron: 'Cauldron',
  // H2a.
  bread: 'Loaf of bread',
  breadbox: 'Bread box',
  fountain: 'Fountain',
  // (H2a's basket; the ice box since H3.)
  icebox: 'Ice box',
  // H2b.
  fruit: 'Fruit',
  // H3.
  fan: 'Fan bot',
  // TE.
  leaf: 'Leaf',
  flower: 'Flower',
  // GA: the Garden's plants, what they give, and its things.
  tomatoplant: 'Tomato plant',
  tomato: 'Tomato',
  dayflower: 'Dayflower',
  bloom: 'Dayflower bloom',
  seedhead: 'Seed head',
  seed: 'Seed',
  can: 'Watering can',
  basket: 'Basket',
  pot: 'Flower pot',
  // GB: the first animals.
  goldfish: 'Goldfish',
  shufflebug: 'Shuffle bug',
  egg: 'Egg',
  mound: 'Mound',
  // GF: the fence's gate.
  gate: 'Gate',
  // GF step B: the gong.
  gong: 'Gong',
  // HT: the stool, the bench, the candle lantern and the starfly jar.
  stool: 'Stool',
  bench: 'Bench',
  lantern: 'Candle lantern',
  jar: 'Starfly jar',
  // HT slice 2: the melon vine and its melon, the apple tree and its apples, the rose bush and its rose.
  melonvine: 'Melon vine',
  melon: 'Sweet melon',
  appletree: 'Apple tree',
  apple: 'Garden apple',
  rosebush: 'Rose bush',
  rose: 'Rose',
  // HT slice 3: the corn stalk and its cob, the brassica and its head, the datulip.
  cornstalk: 'Corn stalk',
  cob: 'Corn cob',
  brassica: 'Brassica',
  brassicahead: 'Brassica head',
  datulip: 'Datulip',
  // HT slice 4: the hive, the spotted bee, the humming warb, the honey jar, the warb feeder.
  hive: 'Beehive',
  bee: 'Spotted bee',
  warb: 'Humming warb',
  honeyjar: 'Honey jar',
  feeder: 'Warb feeder',
  // HT slice 5: the starfly.
  starfly: 'Starfly',
};

/** The name of each look of a thing, when it has more than one. */
const STATE_NAMES: Partial<Record<ClassName, string>> = {
  candle: 'unlit',
  'lit candle': 'lit',
  jack: 'shut',
  'open jack': 'popped open',
  soup: 'full',
  'empty bowl': 'empty',
  jambox: 'off',
  'playing jambox': 'playing',
  plant: 'growing (as it is in bud)',
  'plant in flower': 'in flower',
  water: 'with water',
  'empty urn': 'empty',
  tea: 'with tea',
  lamp: 'off',
  'glowing lamp': 'on',
  // (H1.)
  torch: 'unlit',
  'lit torch': 'lit',
  cauldron: 'unlit (its soup as warm as the pot: tepid left alone, hot a while after the torch, cold under the fan)',
  'lit cauldron': 'lit (heating: hot soup in it once hot)',
  // (HT.)
  lantern: 'out',
  'lit lantern': 'lit (behind glass)',
  jar: 'empty',
  'glowing jar': 'with a starfly in it, glowing (at night)',
  // (HT slice 2.)
  'small melon': 'small, on its vine',
  melon: 'big and whole',
  'cracked melon': 'cracked open (three eats)',
  'overripe melon': 'cracked and overripe',
  'unripe apple': 'unripe',
  apple: 'ripe',
  'overripe apple': 'overripe',
  'rose bush': 'in bud',
  'rose bush in bloom': 'in bloom',
  rose: 'fresh',
  'wilted rose': 'wilted',
  // (HT slice 3.)
  brassica: 'in leaf',
  'bare brassica': 'bare (a sprout, or every leaf eaten)',
  'brassica in flower': 'in flower',
  'datulip bud': 'in bud',
  datulip: 'a closed tulip (by day)',
  'open datulip': 'an open trumpet (at night)',
  // (HT slice 4.)
  'honey jar': 'with honey in it',
  'empty honey jar': 'empty',
  // (GF.)
  gate: 'open',
  'shut gate': 'shut (or locked)',
  // (H2b.)
  fruit: 'ripe',
  'overripe fruit': 'overripe (wrinkled, with flies over it)',
};
// (H2a: the loaf and the bread box each look the same to it in every state, so their cards have one look.)

/**
 * Lines a kind adds to its card that its class can't say (11/22): the loaf is 'food' to the critter, like the classic
 * room's apple, but only the loaf has a temperature.
 */
const KIND_EXTRAS: Partial<Record<KindName, (g: Genome) => string[]>> = {
  bread: (g) => [
    `how warm it is: a fresh loaf is as warm as the room; by the lit torch or the cauldron it warms (a wisp of steam over it), and away from them it cools again, the gap to the air halving every ${g.heat.foodHalfLifeSec} s`,
    `a bite of warm bread: upset −${g.heat.hotBreadCalm} and boredom −${g.heat.hotBreadFun} more (warm and cosy), and it warms its body by ${g.heat.foodWarms} of how far past the middle the loaf is; tepid, it just fills`,
    `it goes stale (cracked, with crumbs round it) after ${g.world.breadStaleSec / 60} minutes; a cold loaf ages ${g.world.breadColdAges} times as fast, and one in the ice box, switched on, not at all; a bite of stale bread fills ${Math.round(g.world.breadStaleShare * 100)}% as much as a fresh one and eases nothing else, at any warmth`,
    'a warm loaf is hot to it: "hot" said at it counts as one more hot thing',
  ],
};

/** What each verb is called on the body's own card. */
const BODY_VERB: Partial<Record<VerbName, string>> = { rest: 'lie down', grab: 'pick up' };

/** What each verb is called on a card (the way a player would say it). */
const VERB_WORD: Partial<Record<VerbName, string>> = { rest: 'lie down', grab: 'pick up', jump: 'jump on it' };

function num(n: number): string {
  // (Tiny numbers keep a fourth place, so walking's hunger a second doesn't read +0.)
  const places = Math.abs(n) > 0 && Math.abs(n) < 0.001 ? 10000 : 1000;
  const r = Math.round(n * places) / places;
  return `${r < 0 ? '−' : '+'}${Math.abs(r)}`;
}

function changes(c: DriveChanges | undefined, suffix = ''): string[] {
  if (!c) return [];
  return (Object.entries(c) as [DriveName, number][]).filter(([, v]) => v).map(([d, v]) => `${DRIVE_WORD[d]} ${num(v)}${suffix}`);
}

function resolve(g: Genome, a: AffordanceSource | undefined, state?: string): Affordance | null {
  if (!a) return null;
  return typeof a === 'function' ? a(g, state) : a;
}

/** One action on one thing, in plain words: "hunger −0.45; if it wasn't hungry: upset +0.04". Empty if it does nothing. */
export function describeAffordance(a: Affordance, returnsAfterSec = 0, verb: VerbName | null = null): string {
  const parts: string[] = [];
  const once = changes(a.drives);
  const perSec = changes(a.drivesPerSec, ' a second');
  if (once.length) parts.push(once.join(', '));
  if (perSec.length) parts.push(`${perSec.join(', ')} while it lasts`);
  if (a.sleepy) parts.push(`tiredness ${num(a.sleepy)} (it makes it sleepy; not unpleasant)`);
  const drifts = changes(a.drifts, ' a second');
  if (drifts.length) parts.push(`${drifts.join(', ')} while it lasts (not unpleasant)`);
  if (a.sickens) parts.push(`it brings on a ${a.sickens}, which comes on later`);
  if (a.mends) parts.push(`it gets over a low state faster (${Math.round(a.mends * 100)}% nearer the end of each)`);
  if (a.catches) parts.push(`catches its eye (+${a.catches}, fading)`);
  if (a.floors) for (const [d, v] of Object.entries(a.floors) as [DriveName, number][]) parts.push(`only while ${DRIVE_WORD[d]} is above ${v}`);
  if (a.ifNoRelief) {
    const eased = (Object.entries(a.drives ?? {}) as [DriveName, number][]).find(([, v]) => v < 0)?.[0];
    const when = eased ? NOT_FEELING[eased] : 'if it eased nothing';
    const below = a.worthwhileAbove ?? NO_RELIEF_BELOW;
    const ache = a.ifNoRelief.distress && eased === 'hunger' ? ' (a tummy ache)' : '';
    // (A meal has to ease a fair bit of hunger to count: "really hungry".)
    const really = below > NO_RELIEF_BELOW ? when.replace("wasn't ", "wasn't really ") : when;
    parts.push(`${really}: ${changes(a.ifNoRelief).join(', ')}${ache}`);
  }
  switch (a.physical) {
    case 'consume':
      parts.push(returnsAfterSec > 0 ? `it's gone; another comes in ${returnsAfterSec} s` : "it's gone");
      break;
    case 'roll':
      parts.push('it rolls');
      break;
    case 'kick':
      parts.push('it flies');
      break;
    case 'nudge':
      parts.push('it shifts a little');
      break;
    case 'pop':
      parts.push('it pops open');
      break;
    case 'grab':
      parts.push(verb === 'carry' ? 'it picks it up and walks about with it' : 'it picks it up');
      break;
    case 'climb':
      parts.push('it climbs up');
      break;
    case 'squeak':
      parts.push('it squeaks (see below)');
      break;
    case 'empty':
      parts.push('the bowl is empty until the cauldron beside it fills it again, or you hold it there');
      break;
    case 'throw':
      parts.push('it picks it up and throws it: it flies and rolls, and catches its eye');
      break;
    case 'play':
      parts.push('music (see below)');
      break;
    case 'drink':
      parts.push('one drink used');
      break;
    case 'spill':
      parts.push('it spills it all (no upset: it is only water)');
      break;
    case 'flower':
      parts.push('see below');
      break;
    // H2a.
    case 'bite':
      parts.push('one of the loaf\'s three bites; the last finishes it');
      break;
    case 'dispense':
      parts.push('a loaf comes out beside it');
      break;
    case 'clunk':
      parts.push('clunk: a loaf is out already, so nothing comes out');
      break;
  }
  return parts.join('; ');
}

export interface ThingCard {
  title: string;
  lines: string[];
}

/**
 * The card for one thing: for each way it can look (a candle lit or not), what each action on it does.
 * Actions that do the same as anywhere else are left out, so the card is about the thing.
 */
export function thingCard(g: Genome, kind: KindName): ThingCard {
  const lines: string[] = [];
  const kd = KIND_DEFS[kind];
  // Each way it looks once (the plant's four growing stages look alike to it: the card shows it at its biggest, in bud,
  // and its extras give the stages).
  const looks = new Map<ClassName, string>();
  for (const st of kd.states.length ? kd.states : ['']) looks.set(kd.classFor(st), st);
  const several = looks.size > 1;
  for (const [cls, state] of looks) {
    const def = CLASS_DEFS[cls];
    const prefix = several ? `${STATE_NAMES[cls] ?? cls}, ` : '';
    for (const verb of VERBS) {
      let a = resolve(g, def.affordances[verb], state);
      // Picking up and carrying: the same for everything small enough, unless the thing says otherwise.
      if (!a && VERB_DEFS[verb].needsGrabbable && GRABBABLE.includes(kind)) a = resolve(g, VERB_DEFS[verb].anywhere);
      if (!a) continue;
      let said = describeAffordance(a, def.returnsAfterSec, verb);
      // (Thirteenth pass, section 7: a yuck teaches a lesson of its own, about this thing only.)
      if (a.yuck && g.world.yuckLesson > 0) said = `${said ? `${said}; ` : ''}it learns to leave this thing alone (a lesson ${g.world.yuckLesson}× the upset's, about this thing only)`;
      // What it takes out of it, where this thing changes that or it is exercise (the body's, 11/21: see its own card).
      const effort = effortOf(g, verb, a.effortTimes);
      if (effort > 0 && (isExercise(g, effort) || (a.effortTimes ?? 1) !== 1)) said = `${said ? `${said}; ` : ''}${effortLine(g, effort, a.effortTimes)}`;
      lines.push(`${prefix}${VERB_WORD[verb] ?? verb}: ${said || 'nothing happens to it'}`);
    }
    for (const extra of def.extras?.(g) ?? []) lines.push(`${prefix}${extra}`);
    for (const extra of KIND_EXTRAS[kind]?.(g) ?? []) lines.push(`${prefix}${extra}`);
    // What it gives off to its senses (light, sound, smell, colour, moving by itself): one rule for every thing.
    for (const line of def.senses ? sensesLines(g, def.senses) : []) lines.push(`${prefix}${line}`);
  }
  return { title: THING_NAMES[kind], lines };
}

/** "exercise, ×5 a push here: tiredness +0.03, hunger +0.005 (not unpleasant)". */
function effortLine(g: Genome, effort: number, times = 1): string {
  const cost = exertion(g, effort);
  const by = times !== 1 ? `, ×${Math.round(times * 100) / 100} here` : '';
  return `${effortWord(g, effort)}${by}: ${changes(cost).join(', ')} (not unpleasant)`;
}

/**
 * The critter's own card (Rob, 11/21): what each action takes out of it, by its effort, and the one converter that
 * turns effort into tiredness and hunger. Things that make an action harder say so on their own cards.
 */
export function bodyCard(g: Genome): ThingCard {
  const lines: string[] = [];
  const b = g.body;
  lines.push(`effort turns into tiredness ${num(b.tirePerEffort)} and hunger ${num(b.hungerPerEffort)} a unit, unpunished (1 is a jump); ${b.exerciseAt} or more a go is exercise`);
  for (const verb of VERBS) {
    const e = effortOf(g, verb);
    if (e > 0) lines.push(`${BODY_VERB[verb] ?? verb}: effort ${Math.round(e * 100) / 100} a go, ${effortLine(g, e)}`);
  }
  const step = (carrying: boolean) => changes(exertion(g, walkEffort(g, carrying) * b.walkSpeed * (carrying ? b.carrySpeed : 1)), ' a second').join(', ');
  lines.push(`walking: ${step(false)}; carrying something: ${step(true)}`);
  const none = VERBS.filter((v) => !(effortOf(g, v) > 0)).map((v) => BODY_VERB[v] ?? v);
  if (none.length) lines.push(`no effort: ${none.join(', ')}`);
  if (b.hungerWakesAbove > 0) lines.push(`hungrier than ${b.hungerWakesAbove}, it wakes up, and won't go to sleep by itself (told "sleep", it does)`);
  // The mind's rules (Rob, 11/21).
  const m = g.mind;
  const thin = (sign: number) => DRIVES.filter((d) => Math.sign(m.wearsThin[d]) === sign).map((d) => DRIVE_WORD[d]);
  const eases = thin(-1);
  const rises = thin(1);
  const never = DRIVES.filter((d) => !m.wearsThin[d]).map((d) => DRIVE_WORD[d]);
  const what = [eases.length ? `${eases.join(' and ')} eased (fun)` : '', rises.length ? `${rises.join(' and ')} raised (frights)` : ''].filter(Boolean).join(', ');
  if (what) lines.push(`it gets used to things: doing the same thing to the same thing again, ${what} count ${Math.round(m.getsUsed * 100)}% as much as the time before; it forgets half of that every ${m.forgetHalfLifeSec} s, whatever it does meanwhile; never: ${never.join(', ')}`);
  if (m.disappointment > 0) {
    const as = m.disappointUpset > 0 ? 'upset rises by that much' : 'a lesson that changes no feeling, like a yuck\'s';
    lines.push(`it gets disappointed: doing something that paid before and pays nothing now is a dip of ${m.disappointment}× what it expected (worn thin as the fun is; once it expects at least ${m.disappointAbove}): ${as}; it frowns for ${m.disappointShowSec} s, and expects ${Math.round(m.expectLearns * 100)}% less of it next time; a thing with its own let-down (a tummy ache) has that instead`);
  }
  // (NP: what didn't work drops; tired, it stays on track.)
  if (m.unpaidLesson > 0) lines.push(`it learns from what didn't work: a try at a thing that eases nothing and makes nothing happen, while a feeling is at ${m.unpaidNeedAbove} or more, holds that try back for that feeling (and ${Math.round(m.unpaidSpread * 100)}% as much for that thing whatever it feels), more each time up to ${m.unpaidMost}×; it forgets half those tries every ${m.unpaidForgetSec} s; and what pays after such a try is no reward for it`);
  // (LK: upset comes with sore and scared.)
  if (g.chem.upsetWithHurt > 0) lines.push(`upset comes with a hurt or a fright: whatever raises sore or scared raises upset ${Math.round(g.chem.upsetWithHurt * 100)}% as much`);
  // (FR: upset from wanting.)
  if (g.chem.wantUpsetPerSec > 0) lines.push(`wanting makes it cranky: awake, hungry or tired past where it shows, upset rises up to ${g.chem.wantUpsetPerSec} a second by how far past, unless what it does eases that need, and wanting alone takes it no higher than ${g.chem.wantUpsetUpTo}`);
  if (g.chem.thwartUpset > 0) lines.push(`a try that fails upsets it ${g.chem.thwartUpset}: the thing it went for gone, out of reach, a climb it can't make, or giving up getting there; and, hungry, eating something that eases no hunger (the lamp, the empty bowl), by how hungry`);
  if (g.chem.wokenUpset > 0) lines.push(`woken by you, the other critter or a sound, it wakes cranky: upset rises ${g.chem.wokenUpset}× how tired it still is`);
  // (TF: any strong need keeps it on track; boredom the other way.)
  if (g.brain.needFocus > 0) lines.push(`a strong need keeps it on track: hungry, tired, scared, sore or lonely, what catches its eye, where its eye wanders and what it learned for its other feelings count up to ${Math.round(g.brain.needFocus * 100)}% less, by its strongest need`);
  if (g.brain.boredWiden > 0) lines.push(`bored more than it needs anything, what catches its eye counts up to ${Math.round(g.brain.boredWiden * 100)}% more: it looks about for the new`);
  return { title: 'Its body and mind', lines };
}

/**
 * How it learns words (pass 15): fixing a word it got wrong, and its words for its two cries. Folded under the thing's
 * card, like the body's. Every number here is the genome's.
 */
export function wordsCard(g: Genome): ThingCard {
  const l = g.lang;
  const lines: string[] = [];
  const pct = (x: number): string => `${Math.round(x * 100)}%`;
  lines.push(`a word it is still learning: a pat straight after means yes (its link to what is going on jumps ${pct(l.confirmUp)} of the way), a scolding means no (it drops ${pct(l.denyDown)})`);
  if (l.wrongWordDown > 0) {
    lines.push(`a word it knows but got wrong: a scolding within ${l.wrongWordSec} s of doing what the word meant to it weakens that meaning by ${pct(l.wrongWordDown)} (less than for a new word: old habits stick)`);
    lines.push(`then it is in doubt about the word for ${l.doubtSec} s: hearing it, it asks ("eat?"), acts on it at ${pct(l.doubtStrength)} strength, and a pat when it does the right thing moves the meaning over`);
  }
  if (l.tiltSec > 0) lines.push(`torn between two meanings (the second at least ${pct(l.tornAt)} of the first) or in doubt, it holds still and tilts its head for ${l.tiltSec} s`);
  // Praise and scold words: its words for its two cries.
  if (l.cryPairShare > 0) lines.push(`a word said within ${l.yelpWordWindowSec} s of one of its cries, with no pat, counts as ${pct(l.cryPairShare)} of a pat's yes toward that cry: about three times and it is its word for it (a pat straight after still does it in one or two)`);
  lines.push(`hearing its word for being delighted ("good") brings back reward ${num(l.praiseWordReward)}; its word for being hurt ("no"), punishment ${num(l.scoldWordPunishment)} (no feeling changes); each answers a word on its mind like Pat or Scold`);
  lines.push(`it wears off: heard with no pat or scolding within ${l.cryBackedSec} s, the word brings back ${pct(l.cryWears)} less each time; backed, it gets back ${pct(l.cryRecovers)} of what it lost`);
  if (l.scoldAimSpreads > 0) lines.push(`"no" with a thing ("no candle"): it lands ${l.scoldAimSec} s later and ${pct(l.scoldAimSpreads)} of it reaches every way of touching that thing, as a burn's does`);
  return { title: 'How it learns words', lines };
}

/** The card for whatever a class index is (the thing the pet is looking at, say). */
export function cardForClass(g: Genome, cls: number): ThingCard | null {
  const name = CLASSES[cls] as ClassName | undefined;
  if (!name) return null;
  for (const kind of Object.keys(KIND_DEFS) as KindName[]) {
    const kd = KIND_DEFS[kind];
    const own = kd.states.length ? kd.states.map((st) => kd.classFor(st)) : [kd.classFor('')];
    if (own.includes(name)) return thingCard(g, kind);
  }
  return null;
}
