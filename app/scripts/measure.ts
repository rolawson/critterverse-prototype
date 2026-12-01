// Measurements for the build notes (notes/README.md). Run with: npm run measure
// Needs Node 23.6 or newer (it runs the TypeScript files directly).
//
// Everything here uses the scripted player in src/core/testkit.ts, which only does
// what a person could do: point, wait, type, pat.

import { addCritter, createSim, deserializeWithNotes, inSight, run, step, visibility } from '../src/core/sim.ts';
import { closeTo } from '../src/core/others.ts';
import { defaultGenome } from '../src/core/genome.ts';
import type { Genome } from '../src/core/genome.ts';
import { asVersion6Save, candleOf, feedOrPress, jackOf, noDeath, removeThing } from '../src/core/testkit.ts';
import {
  careFor,
  handFeed,
  knows,
  provokeYelp,
  runUntil,
  strengthOf,
  teachCareWords,
  teachEatByHand,
  teachFeeling,
  teachName,
  teachNameByTap,
  teachNoun,
  teachVerb,
  teachVerbByPat,
  teachYelp,
  ticks,
  typeAndSay,
  NOTICE_SEC,
  untilFood,
} from '../src/core/testkit.ts';
import { feelStrength, meaningName, meaningOf } from '../src/core/language.ts';
import { feelingBalance, feelingEffects } from '../src/core/balance.ts';
import { watchDrives } from '../src/core/chemistry.ts';
import { strongestWay, UseCounter, useRates, wayKey } from '../src/core/uses.ts';
import type { Command, KindName, SimEvent, SimState, VerbName } from '../src/core/types.ts';
import { HIGH_SHELF, KIND_DEFS, LADDER, PIECE_DEFS } from '../src/core/world.ts';
import { CLASSES, DRIVES, FEELINGS, TICK_HZ, VERBS } from '../src/core/types.ts';
import { childProcess, fs, path } from './naturalist/node.ts';
// (H1.)
import { airAt, climbTimes } from '../src/core/heat.ts';
import { lightEverything, meaningNow, sayAt } from '../src/core/testkit.ts';
// (Warmth, light and teaching, 11/22.)
import { wlPass } from './wl.ts';
import { facesPass } from './faces.ts';
import { c3bPass } from './c3b.ts';
import { c3cPass } from './c3c.ts';
// (Rob's own effect numbers from the dashboard's edit mode: measure uses them, the tests never do.)
import { companyOf, deathOf, setEffectOverrides, strangerFearPerSec } from '../src/core/overrides.ts';
import { HARM_KEY, harmDial, harmFrom, setHarmDial } from '../src/core/harm.ts';

/** Reads effects.json (run from app/, as npm does), uses it, and prints the one line saying which changes are in. */
function useEffectChanges(): void {
  let map: Record<string, number> = {};
  try {
    map = JSON.parse(fs.readFileSync('effects.json', 'utf8')) as Record<string, number>;
  } catch {
    // none saved
  }
  setEffectOverrides(map);
  // (HARM=1 in front of the command measures without the dial, for a before and after.)
  const asked = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.HARM;
  setHarmDial(asked ? Number(asked) : harmFrom(map));
  console.log(`Harm dial: ${Math.round(harmDial() * 100)}% of every rise lands${asked ? ' (from HARM, not the game)' : ''}.`);
  const keys = Object.keys(map).filter((k) => k !== HARM_KEY);
  console.log(keys.length ? `Using ${keys.length} of Rob's effect change${keys.length === 1 ? '' : 's'} (effects.json): ${keys.map((k) => `${k.split('|').slice(0, 3).join(' / ')} = ${map[k]}`).join('; ')}` : "Effects: no changes (the game's own numbers).");
}
useEffectChanges();

const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);
/** The three things of the classic room, the one createSim(seed) makes. (The older sections all use it.) */
const CLASSIC = ['food', 'ball', 'bed'] as const;

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
}
function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}
function fmt(x: number, digits = 1): string {
  return Number.isNaN(x) ? 'n/a' : x.toFixed(digits);
}
function range(xs: number[]): string {
  return xs.length ? `${Math.min(...xs)}-${Math.max(...xs)}` : 'n/a';
}

// 1. What does it do when left alone for five minutes?
function leftAlone(): void {
  const counts: Record<string, number> = {};
  let decisions = 0;
  const finalDrives = DRIVES.map(() => 0);
  for (const seed of SEEDS) {
    const s = createSim(seed);
    for (const e of run(s, ticks(300))) {
      if (e.type !== 'decided') continue;
      decisions++;
      const key = `${e.verb} ${e.target}`;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    DRIVES.forEach((_, d) => (finalDrives[d] += s.critters[0].chem.drives[d] / SEEDS.length));
  }
  console.log('\n== Left alone for 5 minutes ==');
  console.log(`decisions per minute: ${fmt(decisions / SEEDS.length / 5)}`);
  const byVerb: Record<string, number> = {};
  for (const [k, n] of Object.entries(counts)) byVerb[k.split(' ')[0]] = (byVerb[k.split(' ')[0]] ?? 0) + n;
  console.log('share of actions:', VERBS.map((v) => `${v} ${fmt((100 * (byVerb[v] ?? 0)) / decisions, 0)}%`).join(', '));
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8);
  console.log('most common:', top.map(([k, n]) => `${k} ${fmt((100 * n) / decisions, 0)}%`).join(', '));
  console.log('drives at the end:', DRIVES.map((d, i) => `${d} ${fmt(finalDrives[i], 2)}`).join(', '));
}

// 2. How many repetitions does a noun take?
function nounReps(typingSec: number): void {
  const reps: number[] = [];
  const secs: number[] = [];
  let failed = 0;
  for (const seed of SEEDS) {
    for (const cls of CLASSIC) {
      const s = createSim(seed);
      run(s, ticks(10));
      const r = teachNoun(s, cls, cls, { typingSec });
      if (r.learned) {
        reps.push(r.reps);
        secs.push(r.seconds);
      } else failed++;
    }
  }
  console.log(
    `noun, typing ${typingSec}s: median ${median(reps)} reps (range ${range(reps)}), median ${fmt(median(secs))}s, failed ${failed}/${SEEDS.length * CLASSIC.length}`,
  );
}

// 3. How many repetitions does a verb take, with and without the nouns known first?
function verbReps(verb: VerbName, nounsFirst: boolean, typingSec: number): void {
  const reps: number[] = [];
  const secs: number[] = [];
  let failed = 0;
  let wrong = 0;
  const wrongAs: Record<string, number> = {};
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(5));
    if (nounsFirst) for (const cls of CLASSIC) teachNoun(s, cls, cls, { typingSec });
    const r = teachVerb(s, verb, `${verb}word`, { typingSec });
    if (r.learned) {
      reps.push(r.reps);
      secs.push(r.seconds);
    } else {
      failed++;
      const w = s.critters[0].lang.words.find((x) => x.text === `${verb}word`);
      if (w?.known) {
        wrong++;
        const m = meaningOf(w);
        if (m) wrongAs[meaningName(m)] = (wrongAs[meaningName(m)] ?? 0) + 1;
      }
    }
  }
  console.log(
    `verb "${verb}", nouns first: ${nounsFirst ? 'yes' : 'no '}, typing ${typingSec}s: median ${median(reps)} reps (range ${range(reps)}), median ${fmt(median(secs))}s waiting+teaching, failed ${failed}/${SEEDS.length} (${wrong} learned as the wrong thing${wrong ? ': ' + JSON.stringify(wrongAs) : ''})`,
  );
}

// 3b. The dog-training way: say the word, pat when it does the right thing.
function verbByPat(verb: VerbName): void {
  const reps: number[] = [];
  const secs: number[] = [];
  let failed = 0;
  let wrong = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(5));
    const r = teachVerbByPat(s, verb, `${verb}word`);
    if (r.learned) {
      reps.push(r.reps);
      secs.push(r.seconds);
    } else {
      failed++;
      if (s.critters[0].lang.words.find((x) => x.text === `${verb}word`)?.known) wrong++;
    }
  }
  console.log(
    `say then pat, "${verb}": said it ${median(reps)} time(s) (range ${range(reps)}), median ${fmt(median(secs))}s (longest ${fmt(Math.max(...secs))}s), failed ${failed}/${SEEDS.length} (${wrong} learned as the wrong thing)`,
  );
}

// 3c. Names: of a thing with a pat, and of the pet itself.
function namesWithPat(): void {
  const nounReps: number[] = [];
  const nameReps: number[] = [];
  const namePatReps: number[] = [];
  let failed = 0;
  for (const seed of SEEDS) {
    for (const cls of CLASSIC) {
      const s = createSim(seed);
      run(s, ticks(10));
      const r = teachNoun(s, cls, cls, { pat: true });
      if (r.learned) nounReps.push(r.reps);
      else failed++;
    }
    const a = createSim(seed);
    run(a, ticks(10));
    const ra = teachName(a, 'spot');
    if (ra.learned) nameReps.push(ra.reps);
    else failed++;
    const b = createSim(seed);
    run(b, ticks(10));
    const rb = teachName(b, 'spot', { pat: true });
    if (rb.learned) namePatReps.push(rb.reps);
    else failed++;
  }
  console.log(`thing's name, point + say + pat: median ${median(nounReps)} (range ${range(nounReps)})`);
  console.log(`its own name, call + say: median ${median(nameReps)} (range ${range(nameReps)})`);
  console.log(`its own name, call + say + pat: median ${median(namePatReps)} (range ${range(namePatReps)}); failed overall ${failed}`);
}

// 4. Once it knows a word, does it respond?
function obedience(): void {
  let nounTrials = 0;
  let nounHits = 0;
  let verbTrials = 0;
  let verbHits = 0;
  let pairTrials = 0;
  let pairHits = 0;
  let spoke = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(5));
    for (const cls of CLASSIC) teachNoun(s, cls, cls);
    const pushed = teachVerb(s, 'push', 'push');
    if (!pushed.learned) continue;
    const ball = CLASSES.indexOf('ball');
    const push = VERBS.indexOf('push');
    for (let trial = 0; trial < 6; trial++) {
      // Noun on its own, said while it is looking at something else.
      runUntil(s, () => s.critters[0].pet.attention !== ball, ticks(30));
      run(s, ticks(4));
      if (s.critters[0].pet.attention !== ball) {
        step(s, [{ type: 'say', text: 'ball' }]);
        nounTrials++;
        if (runUntil(s, () => s.critters[0].pet.attention === ball, ticks(1.5))) nounHits++;
      }
      run(s, ticks(6));
      // Verb on its own.
      runUntil(s, () => s.critters[0].pet.action !== push, ticks(30));
      step(s, [{ type: 'say', text: 'push' }]);
      verbTrials++;
      if (runUntil(s, () => s.critters[0].pet.action === push, ticks(1.5))) verbHits++;
      run(s, ticks(6));
      // Two words together.
      runUntil(s, () => !(s.critters[0].pet.attention === ball && s.critters[0].pet.action === push), ticks(30));
      const events = step(s, [{ type: 'say', text: 'push ball' }]);
      pairTrials++;
      const obeyed = runUntil(s, () => s.critters[0].pet.attention === ball && s.critters[0].pet.action === push, ticks(1.5), events);
      if (obeyed) pairHits++;
      for (const e of run(s, ticks(6))) events.push(e);
      if (events.some((e) => e.type === 'said' && e.text === 'push ball')) spoke++;
    }
  }
  console.log('\n== Does it respond once it knows the words? ==');
  console.log(`"ball" while looking elsewhere -> looks at the ball: ${nounHits}/${nounTrials}`);
  console.log(`"push" -> pushes: ${verbHits}/${verbTrials}`);
  console.log(`"push ball" -> pushes the ball: ${pairHits}/${pairTrials}; said "push ball" itself afterwards in ${spoke}/${pairTrials}`);
}

// 5. A whole five-minute session, played the way the hints suggest:
//    one thing's name, one action, its own name, then the rest.
function fiveMinuteSession(): void {
  const firstWordAt: number[] = [];
  const firstVerbAt: number[] = [];
  const nameAt: number[] = [];
  const wordsAt5: number[] = [];
  const allDoneAt: number[] = [];
  for (const seed of SEEDS) {
    const s: SimState = createSim(seed);
    const limit = ticks(300);
    run(s, ticks(8)); // the player looks around first
    if (teachNoun(s, 'ball', 'ball', { pat: true }).learned) firstWordAt.push(s.tick / TICK_HZ);
    run(s, ticks(3));
    if (teachVerbByPat(s, 'push', 'push').learned) firstVerbAt.push(s.tick / TICK_HZ);
    run(s, ticks(3));
    if (teachName(s, 'spot', { pat: true }).learned) nameAt.push(s.tick / TICK_HZ);
    for (const cls of ['food', 'bed'] as const) {
      run(s, ticks(3));
      if (s.tick < limit) teachNoun(s, cls, cls, { pat: true });
    }
    for (const verb of ['eat', 'rest', 'jump', 'look', 'hit', 'come', 'leave'] as const) {
      run(s, ticks(3));
      if (s.tick < limit) teachVerbByPat(s, verb, verb === 'rest' ? 'lie down' : verb);
    }
    if (s.tick < limit) allDoneAt.push(s.tick / TICK_HZ);
    wordsAt5.push(s.critters[0].lang.words.filter((w) => w.known).length);
  }
  console.log('\n== A five-minute session (ball, push, its name, then everything else) ==');
  console.log(`first word known after: median ${fmt(median(firstWordAt))}s`);
  console.log(`first action word known after: median ${fmt(median(firstVerbAt))}s (${firstVerbAt.length}/${SEEDS.length})`);
  console.log(`its name known after: median ${fmt(median(nameAt))}s (${nameAt.length}/${SEEDS.length})`);
  console.log(`words known when the session ended: mean ${fmt(mean(wordsAt5))}, range ${range(wordsAt5)} (12 on offer)`);
  console.log(`all 12 taught inside five minutes in ${allDoneAt.length}/${SEEDS.length} sessions, median ${fmt(median(allDoneAt))}s`);
}

// 6. Do pats and scoldings change what it does?
function shaping(): void {
  const share = (verb: string, reaction: 'pat' | 'scold' | 'none'): number => {
    let chosen = 0;
    let total = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      let reactAt = -1;
      for (let t = 0; t < ticks(120); t++) {
        const cmd = t === reactAt && reaction !== 'none' ? [{ type: reaction } as const] : [];
        for (const e of step(s, cmd)) {
          if (e.type !== 'decided') continue;
          if (t > ticks(60)) {
            total++;
            if (e.verb === verb) chosen++;
          }
          if (e.verb === verb) reactAt = t + 5;
        }
      }
    }
    return (100 * chosen) / total;
  };
  console.log('\n== Pat and scold (share of its choices in the second minute) ==');
  console.log(`jump: ${fmt(share('jump', 'none'), 0)}% untouched, ${fmt(share('jump', 'pat'), 0)}% if patted every time it jumps`);
  console.log(`push: ${fmt(share('push', 'none'), 0)}% untouched, ${fmt(share('push', 'scold'), 0)}% if scolded every time it pushes`);
  const bites = (from: number, to: number): number => {
    let n = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(from));
      for (const e of run(s, ticks(to - from))) if (e.type === 'decided' && e.verb === 'eat' && e.target !== 'food') n++;
    }
    return n / SEEDS.length;
  };
  console.log(`bites of things that aren't food, per pet: ${fmt(bites(0, 120))} in minutes 0-2, ${fmt(bites(480, 600))} in minutes 8-10 (nobody teaching)`);
}

// 7. Health: what happens to a pet nobody looks after, and to one that is looked after?
function health(): void {
  const WORDS = { eat: 'eat', food: 'apple', rest: 'sleep', bed: 'bed' };
  const HUNGER = DRIVES.indexOf('hunger');
  console.log('\n== Health ==');

  // Nobody does anything for ten minutes.
  const illAt: number[] = [];
  let illTicks = 0;
  let allTicks = 0;
  const firstBite: number[] = [];
  const firstMeal: number[] = [];
  let wrongBites = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    let first = NaN;
    let bite = NaN;
    let meal = NaN;
    for (let t = 0; t < ticks(600); t++) {
      for (const e of step(s)) {
        if (e.type !== 'effect' || e.verb !== 'eat') continue;
        if (Number.isNaN(bite)) bite = t / TICK_HZ;
        if (e.target === 'food') {
          if (Number.isNaN(meal)) meal = t / TICK_HZ;
        } else wrongBites++;
      }
      if (s.critters[0].pet.ill) {
        illTicks++;
        if (Number.isNaN(first)) first = t / TICK_HZ;
      }
      allTicks++;
    }
    if (!Number.isNaN(first)) illAt.push(first);
    if (!Number.isNaN(bite)) firstBite.push(bite);
    if (!Number.isNaN(meal)) firstMeal.push(meal);
  }
  console.log(
    `left alone: first bite of anything at median ${fmt(median(firstBite), 0)}s (${firstBite.length}/${SEEDS.length}); first real meal at median ${fmt(median(firstMeal), 0)}s (${firstMeal.length}/${SEEDS.length}); bites of the wrong thing: ${fmt(wrongBites / SEEDS.length)} per pet in 10 minutes`,
  );
  console.log(
    `left alone 10 minutes: ${illAt.length}/${SEEDS.length} fell ill${illAt.length ? `, first at median ${fmt(median(illAt), 0)}s` : ''}; ill for ${fmt((100 * illTicks) / allTicks, 0)}% of the time`,
  );

  // Taught the four words, then told to eat or sleep when it plainly needs to.
  let everIll = 0;
  let taught = 0;
  const eatCommands: number[] = [];
  const restCommands: number[] = [];
  const perMinute = new Array<number>(10).fill(0);
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(8));
    if (teachCareWords(s, WORDS)) taught++;
    let eats = 0;
    let rests = 0;
    for (let m = 0; m < 10; m++) {
      const c = careFor(s, 60, WORDS);
      eats += c.eatCommands;
      rests += c.restCommands;
      perMinute[m] += c.eatCommands / SEEDS.length;
      if (c.everIll) everIll++;
    }
    eatCommands.push(eats);
    restCommands.push(rests);
  }
  console.log(
    `looked after for 10 minutes: all four words taught in ${taught}/${SEEDS.length}; fell ill ${everIll}/${SEEDS.length}; "eat apple" said ${median(eatCommands)} times (range ${range(eatCommands)}), "sleep bed" ${median(restCommands)} (range ${range(restCommands)})`,
  );
  console.log(`  "eat apple" per minute: ${perMinute.map((x) => fmt(x)).join(' ')}`);

  // Ill, then looked after: how long until it is well?
  const wellAfter: number[] = [];
  let stayedIll = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    // Take the food away until it falls ill, then put it back.
    const foodCls = CLASSES.indexOf('food');
    const setFood = (there: boolean): void => {
      for (const o of s.objects) if (o.cls === foodCls) { o.present = there; o.returnsAt = -1; }
    };
    setFood(false);
    for (let t = 0; t < ticks(600) && !s.critters[0].pet.ill; t++) step(s);
    if (!s.critters[0].pet.ill) continue;
    setFood(true);
    const from = s.tick;
    teachCareWords(s, WORDS);
    let well = NaN;
    for (let i = 0; i < 300 && Number.isNaN(well); i++) {
      careFor(s, 1, WORDS);
      if (!s.critters[0].pet.ill) well = (s.tick - from) / TICK_HZ;
    }
    if (Number.isNaN(well)) stayedIll++;
    else wellAfter.push(well);
  }
  console.log(
    `starved until ill, then food back, taught and looked after: well again after median ${fmt(median(wellAfter), 0)}s (longest ${fmt(Math.max(...wellAfter), 0)}s), teaching included; ${stayedIll} not well inside 5 minutes`,
  );

  // Looked after for a while, then left alone for five minutes: has it learned to feed itself?
  for (const careMin of [3, 5, 8]) {
    let illLater = 0;
    let ownMeals = 0;
    let meals = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(8));
      teachCareWords(s, WORDS);
      careFor(s, careMin * 60, WORDS);
      let ill = false;
      for (let t = 0; t < ticks(300); t++) {
        for (const e of step(s)) {
          if (e.type === 'selfcare' && e.verb === 'eat') ownMeals++;
          if (e.type === 'effect' && e.verb === 'eat' && e.target === 'food') meals++;
        }
        if (s.critters[0].pet.ill) ill = true;
      }
      if (ill || s.critters[0].chem.drives[HUNGER] > 0.7) illLater++;
    }
    console.log(
      `looked after ${careMin} min, then alone 5 min: ${SEEDS.length - illLater}/${SEEDS.length} stayed fed and well; ${fmt(meals / SEEDS.length / 5)} meals a minute, ${fmt(ownMeals / SEEDS.length / 5, 2)} of them when properly hungry`,
    );
  }
}

// 8. Feelings words and cries (rung B1)
function feelingsAndYelps(): void {
  console.log('\n== Feelings words and cries ==');
  const HUNGER = DRIVES.indexOf('hunger');
  const FOOD = CLASSES.indexOf('food');
  const summary = (label: string, results: { learned: boolean; reps: number; seconds: number }[], strays: number): void => {
    const done = results.filter((r) => r.learned);
    console.log(
      `${label}: learned in ${done.length}/${results.length}; said ${median(done.map((r) => r.reps))} time(s) (range ${range(done.map((r) => r.reps))}), median ${fmt(median(done.map((r) => r.seconds)), 0)}s from the first try; ${strays} kept a stray link of 0.2 or more to a thing or an action`,
    );
  };
  const stray = (s: SimState, word: string): number => {
    const w = s.critters[0].lang.words.find((entry) => entry.text === word);
    return w && Math.max(...w.noun, ...w.verb, ...w.who) >= 0.2 ? 1 : 0;
  };
  const noFood = (s: SimState): void => {
    for (const o of s.objects) if (o.cls === FOOD) { o.present = false; o.returnsAt = -1; }
  };

  // "hungry": the food is taken away until it is plainly hungry, and the carer fusses over it meanwhile.
  let results = [];
  let strays = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(5));
    noFood(s);
    results.push(teachFeeling(s, 'hunger', 'hungry', { company: true }));
    strays += stray(s, 'hungry');
  }
  summary('"hungry" (food taken away, fussed over, waited until plainly hungry, said once, pat)', results, strays);

  // "lonely": simply left alone until it is plainly lonely.
  results = [];
  strays = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(5));
    results.push(teachFeeling(s, 'loneliness', 'lonely'));
    strays += stray(s, 'lonely');
  }
  summary('"lonely" (left alone until plainly lonely and nothing else pressing, said once, pat)', results, strays);

  // Tapped first: "famished", then the pat comes four seconds later, and nothing clicks the pet but the tap.
  // (Since the 8th pass a pet with no name takes a tapped word as its name, so it is named first, while calm.)
  results = [];
  strays = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(5));
    teachName(s, 'spot', { pat: true });
    noFood(s);
    results.push(teachFeeling(s, 'hunger', 'famished', { company: true, select: true, patDelaySec: 4 }));
    strays += stray(s, 'famished');
  }
  summary('"famished" with a tap first (pat four seconds late)', results, strays);

  // Tapped when only mildly hungry, and tapped on a calm pet for its name.
  let mild = 0;
  let named = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(5));
    teachName(s, 'spot', { pat: true });
    noFood(s);
    runUntil(s, () => s.critters[0].chem.drives[HUNGER] >= 0.42, ticks(300));
    step(s, [{ type: 'select' }]);
    typeAndSay(s, 'famished', 1);
    run(s, ticks(1));
    step(s, [{ type: 'pat' }]);
    if (knows(s, 'famished', 'feel', 'hungry')) mild++;
    const c = createSim(seed);
    run(c, ticks(10));
    step(c, [{ type: 'select' }]);
    typeAndSay(c, 'spot', 1);
    run(c, ticks(1));
    step(c, [{ type: 'pat' }]);
    if (knows(c, 'spot', 'who', 'itself')) named++;
  }
  console.log(`tap then say, pat (pet already named): a pet only mildly hungry (0.42) learned the feeling in ${mild}/${SEEDS.length}; a calm unnamed pet learned its name in ${named}/${SEEDS.length}`);

  // A plainly hungry pet, tapped, taught push: the word goes to the feeling, not the action (so tapping is for feelings).
  let tapStolen = 0;
  let tapTried = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(5));
    teachName(s, 'spot', { pat: true });
    noFood(s);
    runUntil(s, () => feelStrength(s, s.critters[0], HUNGER) >= 1, ticks(300));
    tapTried++;
    step(s, [{ type: 'select' }]);
    typeAndSay(s, 'push', 1);
    run(s, ticks(3));
    step(s, [{ type: 'pat' }]);
    if (knows(s, 'push', 'feel', 'hungry')) tapStolen++;
  }
  console.log(`a plainly hungry named pet, tapped, told "push": taken as the feeling in ${tapStolen}/${tapTried} (as it should be: a tap means "about you")`);

  // Cries
  for (const [cry, word] of [['hurt', 'ouch'], ['delighted', 'yay']] as const) {
    results = [];
    strays = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5));
      results.push(teachYelp(s, cry, word));
      strays += stray(s, word);
    }
    summary(`"${word}" for its ${cry} cry (${cry === 'hurt' ? 'scold' : 'three quick pats'}, word, pat)`, results, strays);
  }

  // How often does it cry in ordinary play, and how often does it say a feeling word?
  let cries = 0;
  let talk = 0;
  let talkSeconds = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(8));
    teachNoun(s, 'ball', 'ball', { pat: true });
    teachVerbByPat(s, 'push', 'push');
    for (const e of run(s, ticks(120))) if (e.type === 'yelped') cries++;
  }
  console.log(`ordinary play (a word, a verb, two minutes more, no scolding): ${fmt(cries / SEEDS.length, 2)} cries per pet`);
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(5));
    noFood(s);
    if (!teachFeeling(s, 'hunger', 'hungry', { company: true }).learned) continue;
    for (let t = 0; t < ticks(300); t++) {
      for (const e of step(s)) if (e.type === 'said' && e.text.includes('hungry')) talk++;
      if (feelStrength(s, s.critters[0], HUNGER) > 0) talkSeconds += 1 / TICK_HZ;
    }
  }
  console.log(`once it knows "hungry" and stays hungry: says it ${fmt(talk / Math.max(1, talkSeconds / 60), 1)} times per minute of plain hunger`);

  // Did anything it was already taught get taken for a feeling? The five-minute session again, all words checked.
  let wrong = 0;
  let total = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(8));
    teachNoun(s, 'ball', 'ball', { pat: true });
    run(s, ticks(3));
    teachVerbByPat(s, 'push', 'push');
    run(s, ticks(3));
    teachName(s, 'spot', { pat: true });
    for (const cls of ['food', 'bed'] as const) {
      run(s, ticks(3));
      teachNoun(s, cls, cls, { pat: true });
    }
    for (const verb of ['eat', 'rest', 'jump', 'look', 'hit', 'come', 'leave'] as const) {
      run(s, ticks(3));
      teachVerbByPat(s, verb, verb === 'rest' ? 'lie down' : verb);
    }
    const expect: [string, 'noun' | 'verb' | 'who', string][] = [
      ['ball', 'noun', 'ball'], ['push', 'verb', 'push'], ['spot', 'who', 'itself'], ['food', 'noun', 'food'], ['bed', 'noun', 'bed'],
      ['eat', 'verb', 'eat'], ['lie down', 'verb', 'rest'], ['jump', 'verb', 'jump'], ['look', 'verb', 'look'], ['hit', 'verb', 'hit'],
      ['come', 'verb', 'come'], ['leave', 'verb', 'leave'],
    ];
    for (const [word, kind, name] of expect) {
      total++;
      if (!knows(s, word, kind, name)) wrong++;
    }
  }
  console.log(`five-minute session, every word checked for its right meaning: ${total - wrong}/${total} right`);

  // A hungry pet taught an action word.
  let stolen = 0;
  let tried = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(5));
    noFood(s);
    runUntil(s, () => feelStrength(s, s.critters[0], HUNGER) >= 1, ticks(300));
    for (const verb of ['push', 'jump', 'hit', 'come'] as const) {
      tried++;
      run(s, ticks(3));
      teachVerbByPat(s, verb, verb);
      if (!knows(s, verb, 'verb', verb)) stolen++;
    }
  }
  console.log(`a plainly hungry pet taught push, jump, hit and come by say-then-pat: ${tried - stolen}/${tried} right`);
  void provokeYelp;
}

// 9. Eighth pass: eating with no words (hand-feeding), naming by tap, old saves.
function eighthPass(): void {
  console.log('\n== Eighth pass: hand-feeding, naming by tap, old saves ==');
  const HUNGER = DRIVES.indexOf('hunger');
  const LONELY = DRIVES.indexOf('loneliness');
  const FOOD = CLASSES.indexOf('food');
  const EAT = VERBS.indexOf('eat');
  const noFood = (s: SimState): void => {
    for (const o of s.objects) if (o.cls === FOOD) { o.present = false; o.returnsAt = -1; }
  };
  const foodBack = (s: SimState): void => {
    for (const o of s.objects) if (o.cls === FOOD) { o.present = true; o.x = o.homeX; }
  };
  const firstMeal = (s: SimState, maxSec: number): number => {
    for (let t = 0; t < ticks(maxSec); t++) for (const e of step(s)) if (e.type === 'effect' && e.verb === 'eat' && e.target === 'food') return t / TICK_HZ;
    return NaN;
  };

  // A newborn, left alone: does it still feed itself inside about a minute?
  const meals: number[] = [];
  for (const seed of SEEDS) meals.push(firstMeal(createSim(seed), 600));
  const ate = meals.filter((m) => !Number.isNaN(m));
  console.log(`newborn left alone: first meal at median ${fmt(median(ate), 0)}s; within 60 s ${meals.filter((m) => m <= 60).length}/${SEEDS.length}, within 2 min ${meals.filter((m) => m <= 120).length}/${SEEDS.length}, ever ${ate.length}/${SEEDS.length}`);

  // Drag the food to it: does it take a bite, whatever it was doing?
  let bites = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(5 + (seed % 7) * 9));
    const ev: ReturnType<typeof step> = [];
    // A person can only drag the food while it is on its plate.
    for (let tries = 0; tries < 3; tries++) {
      runUntil(s, () => s.objects.some((o) => o.cls === FOOD && o.present), ticks(15));
      if (handFeed(s, ev)) break;
    }
    for (const e of run(s, ticks(3))) ev.push(e);
    if (ev.some((e) => e.type === 'effect' && e.verb === 'eat' && e.target === 'food')) bites++;
  }
  console.log(`food dragged to the pet: it ate it in ${bites}/${SEEDS.length}`);

  // Teach "eat" from a hand-fed bite: one say, one pat.
  const setups: [string, (s: SimState) => void][] = [
    ['a newborn (5 s old)', () => {}],
    ['plainly lonely (left alone 3 min, food away)', (s) => {
      noFood(s);
      runUntil(s, () => feelStrength(s, s.critters[0], LONELY) >= 1, ticks(400));
      foodBack(s);
    }],
    ['plainly hungry (food away until hungry)', (s) => {
      noFood(s);
      runUntil(s, () => feelStrength(s, s.critters[0], HUNGER) >= 1, ticks(400));
      foodBack(s);
    }],
  ];
  for (const order of ['sayFirst', 'feedFirst'] as const) {
    for (const [label, setup] of setups) {
      let one = 0;
      let learned = 0;
      const secs: number[] = [];
      for (const seed of SEEDS) {
        const s = createSim(seed);
        run(s, ticks(5));
        setup(s);
        const r = teachEatByHand(s, 'eat', order);
        if (r.learned) {
          learned++;
          secs.push(r.seconds);
          if (r.reps === 1) one++;
        }
      }
      const how = order === 'sayFirst' ? 'say "eat", drag the food, pat' : 'drag the food, say "eat" while it chews, pat';
      console.log(`${how}; ${label}: one say and one pat ${one}/${SEEDS.length}, at all ${learned}/${SEEDS.length}, median ${fmt(median(secs))}s`);
    }
  }

  // Once taught that way, does "eat" work as a command on a hungry pet?
  let obeyed = 0;
  let asked = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(5));
    if (!teachEatByHand(s, 'eat', 'feedFirst').learned) continue;
    for (let trial = 0; trial < 3; trial++) {
      noFood(s);
      runUntil(s, () => s.critters[0].chem.drives[HUNGER] >= 0.6, ticks(300));
      foodBack(s);
      runUntil(s, () => s.critters[0].pet.action !== EAT, ticks(10));
      asked++;
      const ev = step(s, [{ type: 'say', text: 'eat' }]);
      for (let t = 0; t < ticks(8); t++) for (const e of step(s)) ev.push(e);
      if (ev.some((e) => e.type === 'effect' && e.verb === 'eat' && e.target === 'food')) obeyed++;
    }
  }
  console.log(`after that, "eat" said to a hungry pet with the food back on its plate: ate it within 8 s in ${obeyed}/${asked}`);

  // An unnamed pet, tapped, a word, a pat: is it its name, however it feels?
  for (const [label, setup] of setups.slice(0, 3)) {
    let named = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5));
      setup(s);
      if (teachNameByTap(s, 'spot', { maxReps: 1 }).learned) named++;
    }
    console.log(`unnamed pet, ${label}: tap, "spot", Pat learned its name in one go ${named}/${SEEDS.length}`);
  }
  // Once named, the tap still teaches feelings.
  let feelAfter = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(5));
    teachNameByTap(s, 'spot');
    noFood(s);
    if (teachFeeling(s, 'hunger', 'famished', { company: true, select: true, maxReps: 1 }).learned) feelAfter++;
  }
  console.log(`named that way, then plainly hungry: tap, "famished", Pat learned the feeling in one go ${feelAfter}/${SEEDS.length}`);

  // Old saves: a pet born without the urge to eat when hungry (before the 5th pass).
  const oldPet = (seed: number): SimState => {
    const g = createSim(seed).critters[0].genome;
    g.brain.instincts = g.brain.instincts.filter((i) => !(i.input === 'feel:hunger' && i.output === 'eat'));
    return createSim(seed, g);
  };
  // Saved the way the 7th-pass build saved it: version 5, no hand-feeding flag. (A save from this build is never upgraded.)
  const savedByEarlierBuild = (s: SimState): string => {
    const old = JSON.parse(asVersion6Save(s));
    old.version = 5;
    delete old.pet.handFed;
    return JSON.stringify(old);
  };
  let oldAte = 0;
  for (const seed of SEEDS) if (!Number.isNaN(firstMeal(oldPet(seed), 300))) oldAte++;
  console.log(`old pet (no urge to eat), as it was, left alone 5 min: ate in ${oldAte}/${SEEDS.length}`);
  for (const playedMin of [0, 5]) {
    let flagged = 0;
    const m: number[] = [];
    for (const seed of SEEDS) {
      const s = oldPet(seed);
      run(s, ticks(5 + playedMin * 60));
      const loaded = deserializeWithNotes(savedByEarlierBuild(s));
      if (loaded.notes.gaveEatingUrge) flagged++;
      m.push(firstMeal(loaded.state, 180));
    }
    const got = m.filter((x) => !Number.isNaN(x));
    console.log(
      `old pet, ${playedMin ? `starved ${playedMin} min, ` : ''}reloaded by this build: notice shown ${flagged}/${SEEDS.length}; fed itself within 60 s ${m.filter((x) => x <= 60).length}/${SEEDS.length}, within 3 min ${got.length}/${SEEDS.length} (median ${fmt(median(got), 0)}s)`,
    );
  }
  let rescued = 0;
  for (const seed of SEEDS) {
    const s = oldPet(seed);
    run(s, ticks(305));
    const loaded = deserializeWithNotes(savedByEarlierBuild(s)).state;
    if (teachEatByHand(loaded, 'eat', 'feedFirst').learned) rescued++;
  }
  console.log(`old pet starved 5 min, reloaded, then "eat" taught by hand: ${rescued}/${SEEDS.length}`);
}

// 9. The candle and the jack-in-the-box: can it learn to leave them alone, and does scolding help?
function candleAndJack(): void {
  console.log('\n== Ninth pass: the candle and the jack-in-the-box (full room, 30 pets, nobody teaching words) ==');
  const TOUCH = new Set<string>(['push', 'hit', 'eat', 'grab', 'carry']);
  const MIN = 10;
  interface Opts {
    thing: 'candle' | 'jack';
    /** Candle lit from the start (or a jack that pops: its fright can be set to 0 in the genome). */
    lit: boolean;
    /** The player's hand after each touch of the thing, half a second later. */
    hand: 'none' | 'scold' | 'pat';
    genome?: Genome;
    /** Blow the candle out at this minute (to see if the caution spreads to the unlit one). */
    blowOutAt?: number;
    /** Stop shutting the jack after this minute, so the open one stays (to see if the caution spreads to it). */
    leaveOpenAt?: number;
  }
  interface Result {
    /** Touches of the thing (in either state) per minute. */
    touches: number[];
    /** Touches of the thing in the state that hurts (lit candle, shut jack), per minute. */
    hurtful: number[];
    /** Touches of the thing in its harmless state (unlit candle, open jack), per minute. */
    harmless: number[];
    /** Touches of each other thing, per minute. */
    others: Record<string, number[]>;
    /** Minute-by-minute count of touches after the third burn or pop, and the seconds of play after it. */
    afterThird: { touches: number; seconds: number };
    beforeThird: { touches: number; seconds: number };
    meals: number;
  }
  const trial = (seed: number, o: Opts): Result => {
    const s = createSim(seed, o.genome ?? defaultGenome(), 'full');
    const thing = o.thing === 'candle' ? candleOf(s) : jackOf(s);
    // One thing at a time: the other is taken out of the room, so its lesson doesn't mix with this one.
    removeThing(o.thing === 'candle' ? jackOf(s) : candleOf(s));
    if (o.thing === 'candle' && o.lit) step(s, [{ type: 'toggle', id: thing.id }]);
    const r: Result = {
      touches: new Array(MIN).fill(0),
      hurtful: new Array(MIN).fill(0),
      harmless: new Array(MIN).fill(0),
      others: {},
      afterThird: { touches: 0, seconds: 0 },
      beforeThird: { touches: 0, seconds: 0 },
      meals: 0,
    };
    let handAt = -1;
    let shutAt = -1;
    let hurts = 0;
    let thirdAt = -1;
    for (let t = 0; t < ticks(60 * MIN); t++) {
      const cmds: Command[] = [];
      if (t === handAt && o.hand !== 'none') cmds.push({ type: o.hand });
      if (o.blowOutAt !== undefined && t === ticks(60 * o.blowOutAt) && thing.state === 'lit') cmds.push({ type: 'toggle', id: thing.id });
      if (t === shutAt && thing.state === 'open') cmds.push({ type: 'toggle', id: thing.id });
      for (const e of step(s, cmds)) {
        if (e.type !== 'effect' || !TOUCH.has(e.verb)) continue;
        const m = Math.floor(t / ticks(60));
        if (e.verb === 'eat' && e.target === 'food') r.meals++;
        const isThing = o.thing === 'candle' ? e.target === 'candle' || e.target === 'lit candle' : e.target === 'jack' || e.target === 'open jack';
        if (!isThing) {
          (r.others[e.target] ??= new Array(MIN).fill(0))[m]++;
          continue;
        }
        r.touches[m]++;
        const hurtful = e.target === 'lit candle' || (e.target === 'jack' && e.verb !== 'eat');
        (hurtful ? r.hurtful : r.harmless)[m]++;
        if (thirdAt >= 0) r.afterThird.touches++;
        else r.beforeThird.touches++;
        if (hurtful) {
          hurts++;
          if (hurts === 3) thirdAt = t;
        }
        if (o.hand !== 'none') handAt = t + 5;
        // The player shuts the jack a few seconds after it pops (until told to leave it open).
        if (o.thing === 'jack' && thing.state === 'open' && (o.leaveOpenAt === undefined || t < ticks(60 * o.leaveOpenAt))) shutAt = t + ticks(4);
      }
    }
    if (thirdAt >= 0) r.afterThird.seconds = (ticks(60 * MIN) - thirdAt) / TICK_HZ;
    r.beforeThird.seconds = (thirdAt >= 0 ? thirdAt : ticks(60 * MIN)) / TICK_HZ;
    return r;
  };
  const many = (o: Opts): Result[] => SEEDS.map((seed) => trial(seed, o));
  const perMin = (rs: Result[], pick: (r: Result) => number[], from: number, to: number): number =>
    mean(rs.map((r) => pick(r).slice(from, to).reduce((a, b) => a + b, 0) / (to - from)));
  const rate = (rs: Result[], pick: (r: Result) => { touches: number; seconds: number }): number => {
    const t = rs.reduce((a, r) => a + pick(r).touches, 0);
    const sec = rs.reduce((a, r) => a + pick(r).seconds, 0);
    return sec > 0 ? (60 * t) / sec : NaN;
  };
  const curve = (rs: Result[], pick: (r: Result) => number[]): string =>
    Array.from({ length: MIN }, (_, m) => fmt(mean(rs.map((r) => pick(r)[m])), 2)).join(' ');
  const third = (rs: Result[]): string => `${rs.filter((r) => r.afterThird.seconds > 0).length}/${rs.length}`;
  const othersAt = (rs: Result[], cls: string, from: number, to: number): number => perMin(rs, (r) => r.others[cls] ?? new Array(MIN).fill(0), from, to);

  // --- The candle ---
  const litPain = many({ thing: 'candle', lit: true, hand: 'none' });
  const litScold = many({ thing: 'candle', lit: true, hand: 'scold' });
  const unlitScold = many({ thing: 'candle', lit: false, hand: 'scold' });
  const unlitPat = many({ thing: 'candle', lit: false, hand: 'pat' });
  const unlitNothing = many({ thing: 'candle', lit: false, hand: 'none' });
  const blownOut = many({ thing: 'candle', lit: true, hand: 'none', blowOutAt: 5 });
  console.log('-- the candle: touches (push, hit or bite) per pet per minute, minutes 1 to 10 --');
  console.log(`lit, pain only:              ${curve(litPain, (r) => r.touches)}`);
  console.log(`lit, pain + scold each touch: ${curve(litScold, (r) => r.touches)}`);
  console.log(`unlit, scold each touch:     ${curve(unlitScold, (r) => r.touches)}`);
  console.log(`unlit, pat each touch:       ${curve(unlitPat, (r) => r.touches)}`);
  console.log(`unlit, left alone:           ${curve(unlitNothing, (r) => r.touches)}`);
  console.log(
    `lit, pain only: ${fmt(perMin(litPain, (r) => r.touches, 0, 2), 2)}/min in minutes 1-2, ${fmt(perMin(litPain, (r) => r.touches, 7, 10), 2)}/min in minutes 8-10; ` +
      `${fmt(rate(litPain, (r) => r.beforeThird), 2)}/min until its third burn, ${fmt(rate(litPain, (r) => r.afterThird), 2)}/min after it (${third(litPain)} pets were burned three times)`,
  );
  console.log(
    `lit, pain + scold: ${fmt(perMin(litScold, (r) => r.touches, 0, 2), 2)} then ${fmt(perMin(litScold, (r) => r.touches, 7, 10), 2)}/min; ` +
      `${fmt(rate(litScold, (r) => r.beforeThird), 2)} until the third burn, ${fmt(rate(litScold, (r) => r.afterThird), 2)} after (${third(litScold)})`,
  );
  console.log(
    `unlit: scolded ${fmt(perMin(unlitScold, (r) => r.touches, 0, 2), 2)} then ${fmt(perMin(unlitScold, (r) => r.touches, 7, 10), 2)}/min; ` +
      `patted ${fmt(perMin(unlitPat, (r) => r.touches, 0, 2), 2)} then ${fmt(perMin(unlitPat, (r) => r.touches, 7, 10), 2)}; ` +
      `left alone ${fmt(perMin(unlitNothing, (r) => r.touches, 0, 2), 2)} then ${fmt(perMin(unlitNothing, (r) => r.touches, 7, 10), 2)}`,
  );
  console.log(
    `does it spread to the unlit candle? lit for 5 min then blown out: ${fmt(perMin(blownOut, (r) => r.harmless, 5, 10), 2)}/min on the unlit candle in minutes 6-10, ` +
      `against ${fmt(perMin(unlitNothing, (r) => r.touches, 5, 10), 2)} for a pet that was never burned`,
  );
  for (const cls of ['ball', 'bed', 'food']) {
    console.log(
      `  touches of the ${cls}, minutes 6-10: burned pet ${fmt(othersAt(litPain, cls, 5, 10), 2)}/min, scolded-at-the-unlit-candle pet ${fmt(othersAt(unlitScold, cls, 5, 10), 2)}, never burned or scolded ${fmt(othersAt(unlitNothing, cls, 5, 10), 2)}`,
    );
  }

  // --- The jack-in-the-box ---
  const noFright = defaultGenome();
  noFright.world.jackFright = 0;
  const jackFright = many({ thing: 'jack', lit: true, hand: 'none' });
  const jackScold = many({ thing: 'jack', lit: true, hand: 'scold' });
  const jackScoldOnly = many({ thing: 'jack', lit: true, hand: 'scold', genome: noFright });
  const jackNothing = many({ thing: 'jack', lit: true, hand: 'none', genome: noFright });
  const jackLeftOpen = many({ thing: 'jack', lit: true, hand: 'none', leaveOpenAt: 5 });
  const neverScaredOpen = many({ thing: 'jack', lit: true, hand: 'none', genome: noFright, leaveOpenAt: 5 });
  console.log('-- the jack-in-the-box: touches per pet per minute (the player shuts it 4 s after each pop) --');
  console.log(`fright only:                 ${curve(jackFright, (r) => r.touches)}`);
  console.log(`fright + scold each touch:   ${curve(jackScold, (r) => r.touches)}`);
  console.log(`scold only (pops, no fright): ${curve(jackScoldOnly, (r) => r.touches)}`);
  console.log(`no fright, left alone:       ${curve(jackNothing, (r) => r.touches)}`);
  console.log(
    `fright only: ${fmt(perMin(jackFright, (r) => r.touches, 0, 2), 2)} then ${fmt(perMin(jackFright, (r) => r.touches, 7, 10), 2)}/min; ` +
      `${fmt(rate(jackFright, (r) => r.beforeThird), 2)} until the third pop, ${fmt(rate(jackFright, (r) => r.afterThird), 2)} after (${third(jackFright)})`,
  );
  console.log(
    `fright + scold: ${fmt(perMin(jackScold, (r) => r.touches, 0, 2), 2)} then ${fmt(perMin(jackScold, (r) => r.touches, 7, 10), 2)}; scold only ${fmt(perMin(jackScoldOnly, (r) => r.touches, 0, 2), 2)} then ${fmt(perMin(jackScoldOnly, (r) => r.touches, 7, 10), 2)}; no fright ${fmt(perMin(jackNothing, (r) => r.touches, 0, 2), 2)} then ${fmt(perMin(jackNothing, (r) => r.touches, 7, 10), 2)}`,
  );
  console.log(
    `does it spread to the open jack? left open from minute 5: ${fmt(perMin(jackLeftOpen, (r) => r.harmless, 5, 10), 2)}/min on the open one in minutes 6-10, against ${fmt(perMin(neverScaredOpen, (r) => r.harmless, 5, 10), 2)} for a pet never frightened`,
  );
  for (const cls of ['ball', 'bed', 'food']) {
    console.log(
      `  touches of the ${cls}, minutes 6-10: frightened pet ${fmt(othersAt(jackFright, cls, 5, 10), 2)}/min, never frightened ${fmt(othersAt(jackNothing, cls, 5, 10), 2)}`,
    );
  }
  console.log(
    `meals in 10 minutes, per pet: burned ${fmt(mean(litPain.map((r) => r.meals)))}, frightened ${fmt(mean(jackFright.map((r) => r.meals)))}, neither ${fmt(mean(unlitNothing.map((r) => r.meals)))}`,
  );

  // --- An old pet in the new room ---
  let loaded = 0;
  let things = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed);
    run(s, ticks(60));
    const r = deserializeWithNotes(asVersion6Save(s));
    loaded++;
    if (r.notes.addedThings.includes('candle') && r.notes.addedThings.includes('jack')) things++;
  }
  console.log(`a version 6 save (the eighth pass) loads into the new room: ${loaded}/${SEEDS.length}, given the candle and the jack-in-the-box ${things}/${SEEDS.length}`);
}

// 10. Comfort: does the doll ease loneliness, and the lava lamp boredom, once it finds them?
function comfort(): void {
  console.log('\n== Ninth pass: the doll and the lava lamp (full room, candle unlit, no jack, 30 pets, 10 minutes alone) ==');
  const LONELY = DRIVES.indexOf('loneliness');
  const BORED = DRIVES.indexOf('boredom');
  interface R { lonely: number; bored: number; cuddles: number[]; hugs: number[]; looks: number[]; bounces: number }
  const trial = (seed: number, without: string[]): R => {
    const s = createSim(seed, undefined, 'full');
    removeThing(jackOf(s));
    for (const o of s.objects) if (without.includes(o.kind)) removeThing(o);
    const r: R = { lonely: 0, bored: 0, cuddles: new Array(10).fill(0), hugs: new Array(10).fill(0), looks: new Array(10).fill(0), bounces: 0 };
    let n = 0;
    for (let t = 0; t < ticks(600); t++) {
      for (const e of step(s)) {
        if (e.type !== 'effect') continue;
        const m = Math.floor(t / ticks(60));
        if (e.verb === 'rest' && e.target === 'doll') r.cuddles[m]++;
        if (e.verb === 'look' && e.target === 'lamp') r.looks[m]++;
        if ((e.verb === 'grab' || e.verb === 'carry') && e.target === 'doll') r.hugs[m]++;
        if (e.verb === 'jump' && e.target === 'trampoline') r.bounces++;
      }
      if (t >= ticks(300)) {
        r.lonely += s.critters[0].chem.drives[LONELY];
        r.bored += s.critters[0].chem.drives[BORED];
        n++;
      }
    }
    r.lonely /= n;
    r.bored /= n;
    return r;
  };
  const all = SEEDS.map((seed) => trial(seed, []));
  const noDoll = SEEDS.map((seed) => trial(seed, ['doll']));
  const noLamp = SEEDS.map((seed) => trial(seed, ['lamp']));
  const per = (rs: R[], pick: (r: R) => number[], from: number, to: number): number => mean(rs.map((r) => pick(r).slice(from, to).reduce((a, b) => a + b, 0) / (to - from)));
  console.log(`loneliness, minutes 6-10 (mean level): with the doll ${fmt(mean(all.map((r) => r.lonely)), 2)}, without it ${fmt(mean(noDoll.map((r) => r.lonely)), 2)}`);
  console.log(`cuddles of the doll per minute: ${fmt(per(all, (r) => r.cuddles, 0, 2), 2)} in minutes 1-2, ${fmt(per(all, (r) => r.cuddles, 8, 10), 2)} in minutes 9-10; pets that ever cuddled it ${all.filter((r) => r.cuddles.some((c) => c > 0)).length}/${SEEDS.length}`);
  console.log(`boredom, minutes 6-10 (mean level): with the lamp ${fmt(mean(all.map((r) => r.bored)), 2)}, without it ${fmt(mean(noLamp.map((r) => r.bored)), 2)}`);
  console.log(`hugs of the doll (picked up or carried) per minute: ${fmt(per(all, (r) => r.hugs, 0, 2), 2)} in minutes 1-2, ${fmt(per(all, (r) => r.hugs, 8, 10), 2)} in minutes 9-10`);
  console.log(`the trampoline, nobody teaching: ${fmt(mean(all.map((r) => r.bounces)))} bounces in 10 minutes`);
  // The whole room, as the page has it, with nobody there: does a newborn still feed itself?
  let ill = 0;
  let mealsFull = 0;
  const firstMeals: number[] = [];
  for (const seed of SEEDS) {
    const s = createSim(seed, undefined, 'full');
    let first = NaN;
    let wasIll = false;
    for (let t = 0; t < ticks(600); t++) {
      for (const e of step(s)) {
        if (e.type === 'effect' && e.verb === 'eat' && e.target === 'food') {
          mealsFull++;
          if (Number.isNaN(first)) first = t / TICK_HZ;
        }
        if (e.type === 'health' && e.ill) wasIll = true;
      }
    }
    if (wasIll) ill++;
    firstMeals.push(first);
  }
  const fed = firstMeals.filter((x) => !Number.isNaN(x));
  console.log(`full room, newborn left alone 10 minutes: first meal at median ${fmt(median(fed), 0)}s (${fed.length}/${SEEDS.length} ever), ${fmt(mealsFull / SEEDS.length)} meals each, fell ill ${ill}/${SEEDS.length}`);
  console.log(`looks at the lamp per minute: ${fmt(per(all, (r) => r.looks, 0, 2), 2)} in minutes 1-2, ${fmt(per(all, (r) => r.looks, 8, 10), 2)} in minutes 9-10; pets that ever watched it ${all.filter((r) => r.looks.some((c) => c > 0)).length}/${SEEDS.length}`);
}

// 11. Teaching time in the full room: does a bigger room, and more actions, make word teaching slower?
function teachingInFullRoom(): void {
  console.log('\n== Ninth pass: teaching actions in the full room (say then pat, 30 pets) ==');
  // (Sleep and wake up are measured in the tenth-pass section: they can only be taught when it is tired, or asleep.
  // Climb and descend in the eleventh's, so this list stays the same 11 actions from pass to pass.)
  const verbs = VERBS.filter((v) => !['wait', 'sleep', 'wake up', 'climb', 'descend'].includes(v)) as VerbName[];
  const medians: number[] = [];
  for (const verb of verbs) {
    const secs: number[] = [];
    let failed = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, undefined, 'full');
      run(s, ticks(5));
      // To teach an action that needs a thing, a person first points at one it can be done to.
      const target = TEACH_ON[verb];
      if (target) {
        const o = s.objects.find((x) => x.kind === target)!;
        step(s, [{ type: 'point', cls: o.cls }]);
        run(s, ticks(1));
      }
      const r = teachVerbByPat(s, verb, `${verb}word`);
      if (r.learned) secs.push(r.seconds);
      else failed++;
    }
    medians.push(median(secs));
    console.log(`"${verb}": median ${fmt(median(secs))}s (longest ${fmt(Math.max(...secs))}s), failed ${failed}/${SEEDS.length}`);
  }
  console.log(`median of the medians: ${fmt(median(medians))}s over ${verbs.length} actions`);
  // The trampoline, the way a person would teach it: name it, then "jump trampoline" (jump is already a word).
  const bounced: number[] = [];
  let notBounced = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed, undefined, 'full');
    run(s, ticks(5));
    teachNoun(s, 'trampoline', 'trampoline', { pat: true });
    teachVerbByPat(s, 'jump', 'jump');
    run(s, ticks(3));
    const start = s.tick;
    const ev = typeAndSay(s, 'jump trampoline');
    if (runUntil(s, () => ev.some((e) => e.type === 'effect' && e.verb === 'jump' && e.target === 'trampoline'), ticks(20), ev)) bounced.push((s.tick - start) / TICK_HZ);
    else notBounced++;
  }
  console.log(`"jump trampoline" (both words known), said once: bounced on it within 20 s ${bounced.length}/${SEEDS.length}, median ${fmt(median(bounced))}s`);
  // The five-minute session, in the full room.
  const allDoneAt: number[] = [];
  for (const seed of SEEDS) {
    const s: SimState = createSim(seed, undefined, 'full');
    run(s, ticks(8));
    teachNoun(s, 'ball', 'ball', { pat: true });
    teachVerbByPat(s, 'push', 'push');
    teachName(s, 'spot', { pat: true });
    for (const cls of ['food', 'bed'] as const) teachNoun(s, cls, cls, { pat: true });
    for (const verb of ['eat', 'rest', 'jump', 'look', 'hit', 'come', 'leave'] as const) teachVerbByPat(s, verb, verb === 'rest' ? 'lie down' : verb);
    const right =
      ['ball', 'food', 'bed'].every((c) => knows(s, c, 'noun', c)) &&
      ['push', 'eat', 'jump', 'look', 'hit', 'come', 'leave'].every((v) => knows(s, v, 'verb', v)) &&
      knows(s, 'lie down', 'verb', 'rest');
    if (right) allDoneAt.push(s.tick / TICK_HZ);
  }
  console.log(`the same 12 words as the five-minute session, in the full room: all right in ${allDoneAt.length}/${SEEDS.length}, median ${fmt(median(allDoneAt))}s`);
}

// 12. Tenth pass: sleep apart from the short lie-down, jumping on the bed, the trampoline, the bigger room.
function tenthPass(): void {
  console.log('\n== Tenth pass: lying down, sleep, the bed and the trampoline (full room, newborn alone 10 minutes, 30 pets) ==');
  const REST = VERBS.indexOf('rest');
  let lying = 0;
  let asleep = 0;
  let rests = 0;
  let sleeps = 0;
  let wokeItself = 0;
  let bedBounces = 0;
  let trampolineBounces = 0;
  let decisions = 0;
  let ill = 0;
  const lengths: number[] = [];
  const looks: Record<string, number> = {};
  for (const seed of SEEDS) {
    const s = createSim(seed, undefined, 'full');
    let fellAt = -1;
    let wasIll = false;
    for (let t = 0; t < ticks(600); t++) {
      for (const e of step(s)) {
        if (e.type === 'decided') {
          decisions++;
          looks[e.target] = (looks[e.target] ?? 0) + 1;
          if (e.verb === 'rest') rests++;
        }
        if (e.type === 'sleep' && e.asleep) {
          sleeps++;
          fellAt = t;
        }
        if (e.type === 'sleep' && !e.asleep) {
          if (e.by === 'itself') wokeItself++;
          if (fellAt >= 0) lengths.push((t - fellAt) / TICK_HZ);
          fellAt = -1;
        }
        if (e.type === 'effect' && e.verb === 'jump' && e.target === 'bed') bedBounces++;
        if (e.type === 'effect' && e.verb === 'jump' && e.target === 'trampoline') trampolineBounces++;
        if (e.type === 'health' && e.ill) wasIll = true;
      }
      if (s.critters[0].pet.phase === 'act' && s.critters[0].pet.action === REST) lying++;
      if (s.critters[0].pet.asleep) asleep++;
    }
    if (wasIll) ill++;
  }
  const minutes = SEEDS.length * 10;
  console.log(`time lying down: ${fmt((lying + asleep) / TICK_HZ / minutes)} s a minute (short lie-downs ${fmt(lying / TICK_HZ / minutes)} s, asleep ${fmt(asleep / TICK_HZ / minutes)} s)`);
  console.log(`short lie-downs: ${fmt(rests / minutes, 2)} a minute; sleeps: ${fmt(sleeps / minutes, 2)} a minute, median ${fmt(median(lengths))} s long (${fmt(Math.min(...lengths))} to ${fmt(Math.max(...lengths))}), ${wokeItself} of ${lengths.length} ended by itself`);
  console.log(`bounces a minute: on the bed ${fmt(bedBounces / minutes, 2)}, on the trampoline ${fmt(trampolineBounces / minutes, 2)}; fell ill ${ill}/${SEEDS.length}`);
  const order = Object.entries(looks).sort((a, b) => b[1] - a[1]);
  console.log(`where its attention goes (share of decisions): ${order.map(([k, v]) => `${k} ${fmt((100 * v) / decisions, 0)}%`).join(', ')}`);

  // "wake up": say it while it sleeps (talking stirs it), and pat when it gets up. Say it again if it sleeps on.
  const wakeSecs: number[] = [];
  const wakeSays: number[] = [];
  let wakeFailed = 0;
  let wakeObeyed = 0;
  let wakeAsked = 0;
  const TIRED = DRIVES.indexOf('tiredness');
  const WAKE = VERBS.indexOf('wake up');
  const putToBed = (s: SimState): void => {
    s.critters[0].chem.drives[TIRED] = 0.8;
    s.critters[0].pet.attention = CLASSES.indexOf('bed');
    s.critters[0].pet.action = VERBS.indexOf('sleep');
    s.critters[0].pet.phase = 'approach';
    s.critters[0].pet.phaseTicks = 0;
    s.critters[0].pet.effectDone = false;
    s.critters[0].brain.redecideAt = -1;
    runUntil(s, () => s.critters[0].pet.asleep, ticks(15));
  };
  for (const seed of SEEDS) {
    const s = createSim(seed, undefined, 'full');
    run(s, ticks(5));
    putToBed(s);
    const start = s.tick;
    let says = 0;
    while (says < 6 && s.critters[0].pet.asleep) {
      typeAndSay(s, 'wake up');
      says++;
      runUntil(s, () => !s.critters[0].pet.asleep, ticks(3));
    }
    if (!s.critters[0].pet.asleep && s.critters[0].pet.action === WAKE) {
      run(s, ticks(0.6));
      step(s, [{ type: 'pat' }]);
    }
    if (knows(s, 'wake up', 'verb', 'wake up')) {
      wakeSecs.push((s.tick - start) / TICK_HZ);
      wakeSays.push(says);
      // Asleep again later: does "wake up" now wake it?
      run(s, ticks(20));
      putToBed(s);
      if (s.critters[0].pet.asleep) {
        wakeAsked++;
        typeAndSay(s, 'wake up');
        if (runUntil(s, () => !s.critters[0].pet.asleep, ticks(5))) wakeObeyed++;
      }
    } else wakeFailed++;
  }
  console.log(`"wake up" (say it while it sleeps, pat when it gets up): learned ${SEEDS.length - wakeFailed}/${SEEDS.length}, median ${fmt(median(wakeSays), 0)} says, ${fmt(median(wakeSecs))} s; then "wake up" woke it within 5 s ${wakeObeyed}/${wakeAsked}`);
  // "sleep": say it once it is tired, and pat it when it curls up to sleep.
  const sleepSecs: number[] = [];
  let sleepFailed = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed, undefined, 'full');
    run(s, ticks(5));
    s.critters[0].chem.drives[TIRED] = 0.75;
    const r = teachVerbByPat(s, 'sleep', 'sleep');
    if (r.learned) sleepSecs.push(r.seconds);
    else sleepFailed++;
  }
  console.log(`"sleep" (said while it is tired, pat when it curls up): learned ${SEEDS.length - sleepFailed}/${SEEDS.length}, median ${fmt(median(sleepSecs))} s`);
}

// 13. Tenth pass: the player's hand in the room. Rob's worry: it could take too much of the pet's attention.
function hand(): void {
  console.log('\n== Tenth pass: the hand (full room, newborn, nobody teaching, 30 pets, 10 minutes) ==');
  const LONELY = DRIVES.indexOf('loneliness');
  const lonelyAt = defaultGenome().lang.feelAbove.loneliness;
  const floor = defaultGenome().world.handComfortAbove;
  type Where = 'none' | 'middle' | 'by the pet';
  interface R { decisions: number[]; onHand: number[]; lonely: number; touches: number; things: number }
  // Buckets of loneliness at the moment it decides what to look at: not lonely (below the hand's comfort floor),
  // in between, and plainly lonely (its own level for "feeling lonely").
  const bucket = (l: number): number => (l < floor ? 0 : l < lonelyAt ? 1 : 2);
  const trial = (seed: number, where: Where, patEverySec = 0): R => {
    const s = createSim(seed, undefined, 'full');
    const r: R = { decisions: [0, 0, 0], onHand: [0, 0, 0], lonely: 0, touches: 0, things: 0 };
    let n = 0;
    for (let t = 0; t < ticks(600); t++) {
      const commands: Command[] = [];
      if (where === 'middle' && t === 0) commands.push({ type: 'hand', x: 85 });
      // A pointer resting just beside the pet, following it about (moved once a second).
      if (where === 'by the pet' && t % ticks(1) === 0) commands.push({ type: 'hand', x: s.critters[0].pet.x + 6 });
      if (patEverySec > 0 && t > 0 && t % ticks(patEverySec) === 0) commands.push({ type: 'pat' });
      const level = s.critters[0].chem.drives[LONELY];
      for (const e of step(s, commands)) {
        if (e.type === 'decided') {
          const b = bucket(level);
          r.decisions[b]++;
          if (e.target === 'hand') r.onHand[b]++;
        }
        if (e.type === 'effect' && e.target === 'hand' && (e.verb === 'push' || e.verb === 'hit' || e.verb === 'come')) r.touches++;
      }
      r.lonely += s.critters[0].chem.drives[LONELY];
      n++;
    }
    r.lonely /= n;
    r.things = s.objects.filter((o) => o.present).length;
    return r;
  };
  const report = (label: string, rs: R[]): void => {
    const sum = (pick: (r: R) => number): number => rs.reduce((a, r) => a + pick(r), 0);
    const share = (b: number): string => {
      const d = sum((r) => r.decisions[b]);
      return d === 0 ? 'n/a' : `${fmt((100 * sum((r) => r.onHand[b])) / d, 0)}% of ${d}`;
    };
    const all = sum((r) => r.onHand[0] + r.onHand[1] + r.onHand[2]) / Math.max(1, sum((r) => r.decisions[0] + r.decisions[1] + r.decisions[2]));
    console.log(
      `${label}: on the hand ${fmt(100 * all, 0)}% of decisions (an even share would be ${fmt(100 / createSim(1, undefined, 'full').objects.length, 0)}%); ` +
        `not lonely ${share(0)}, in between ${share(1)}, plainly lonely ${share(2)}; ` +
        `mean loneliness ${fmt(mean(rs.map((r) => r.lonely)), 2)}; touches of the hand ${fmt(sum((r) => r.touches) / rs.length / 10, 2)} a minute`,
    );
  };
  const none = SEEDS.map((seed) => trial(seed, 'none'));
  console.log(`no hand: mean loneliness ${fmt(mean(none.map((r) => r.lonely)), 2)}`);
  report('hand resting in the middle of the room', SEEDS.map((seed) => trial(seed, 'middle')));
  report('hand hovering right beside the pet', SEEDS.map((seed) => trial(seed, 'by the pet')));
  report('hand beside the pet, and a pat every 30 s', SEEDS.map((seed) => trial(seed, 'by the pet', 30)));
  // The same with no comfort at all from the hand (handSeePerSec etc. 0): how much is the hand's comfort, how much
  // just a thing near the pet?
  const flat = defaultGenome();
  flat.world.handSeePerSec = 0;
  flat.world.handNearRelief = 0;
  flat.world.handTouchRelief = 0;
  const flatTrial = (seed: number): number => {
    const s = createSim(seed, flat, 'full');
    let on = 0;
    let all = 0;
    for (let t = 0; t < ticks(600); t++) {
      const commands: Command[] = t % ticks(1) === 0 ? [{ type: 'hand', x: s.critters[0].pet.x + 6 }] : [];
      for (const e of step(s, commands)) if (e.type === 'decided') {
        all++;
        if (e.target === 'hand') on++;
      }
    }
    return on / all;
  };
  console.log(`hand beside the pet but no comfort from it at all: on the hand ${fmt(100 * mean(SEEDS.map(flatTrial)), 0)}% of decisions`);
  // Calling its name with the hand in the room brings it to the hand.
  const came: number[] = [];
  let calls = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed, undefined, 'full');
    run(s, ticks(5));
    if (!teachNameByTap(s, 'spot').learned) continue;
    run(s, ticks(5));
    runUntil(s, () => !s.critters[0].pet.asleep, ticks(60));
    // The hand comes in some way off, on whichever side has room.
    const x = s.critters[0].pet.x > 85 ? s.critters[0].pet.x - 60 : s.critters[0].pet.x + 60;
    step(s, [{ type: 'hand', x }]);
    run(s, ticks(1));
    calls++;
    const start = s.tick;
    typeAndSay(s, 'spot');
    const reach = s.critters[0].genome.body.reach;
    if (runUntil(s, () => Math.abs(s.critters[0].pet.x - x) <= reach, ticks(12))) came.push((s.tick - start) / TICK_HZ);
  }
  console.log(`its name called with the hand 60 units away: came to the hand within 12 s ${came.length}/${calls}, median ${fmt(median(came))} s`);
}

// 14. Eleventh pass: the floating platform, the soup, the squeaking doll, candle light.
function eleventhPass(): void {
  console.log('\n== Eleventh pass: platform, soup, squeak, candle light (full room, newborn alone 10 minutes, 30 pets) ==');
  const LONELY = DRIVES.indexOf('loneliness');
  const TIRED = DRIVES.indexOf('tiredness');
  const REST = VERBS.indexOf('rest');
  const SLEEP = VERBS.indexOf('sleep');
  const DOLL = CLASSES.indexOf('doll');
  interface R { climbs: number; falls: number; upTicks: number; soups: number; squeaks: number; dollTouchEarly: number; dollTouchLate: number; ill: boolean; lyingTicks: number; lonely: number; attn: Record<string, number>; decisions: number }
  const trial = (seed: number, opts: { refillAfterSec?: number; squeezeEverySec?: number; candleLit?: boolean } = {}): R => {
    const s = createSim(seed, undefined, 'full');
    const r: R = { climbs: 0, falls: 0, upTicks: 0, soups: 0, squeaks: 0, dollTouchEarly: 0, dollTouchLate: 0, ill: false, lyingTicks: 0, lonely: 0, attn: {}, decisions: 0 };
    const bowl = s.objects.find((o) => o.kind === 'soup')!;
    const doll = s.objects.find((o) => o.kind === 'doll')!;
    if (opts.candleLit) step(s, [{ type: 'toggle', id: s.objects.find((o) => o.kind === 'candle')!.id }]);
    let emptySince = -1;
    for (let t = 0; t < ticks(600); t++) {
      const commands: Command[] = [];
      if (opts.refillAfterSec !== undefined && bowl.state === 'empty') {
        if (emptySince < 0) emptySince = t;
        if (t - emptySince >= ticks(opts.refillAfterSec)) {
          commands.push({ type: 'toggle', id: bowl.id });
          emptySince = -1;
        }
      }
      if (opts.squeezeEverySec && t > 0 && t % ticks(opts.squeezeEverySec) === 0) commands.push({ type: 'toggle', id: doll.id });
      for (const e of step(s, commands)) {
        if (e.type === 'effect' && e.verb === 'climb') r.climbs++;
        if (e.type === 'fell') r.falls++;
        if (e.type === 'effect' && e.verb === 'eat' && e.target === 'soup') r.soups++;
        if (e.type === 'squeak' && e.by === 'it') r.squeaks++;
        if (e.type === 'effect' && e.target === 'doll' && (e.verb === 'push' || e.verb === 'hit')) {
          if (t < ticks(120)) r.dollTouchEarly++;
          else if (t >= ticks(480)) r.dollTouchLate++;
        }
        if (e.type === 'health' && e.ill) r.ill = true;
        if (e.type === 'decided') {
          r.decisions++;
          r.attn[e.target] = (r.attn[e.target] ?? 0) + 1;
        }
      }
      if (s.critters[0].pet.perch >= 0) r.upTicks++;
      if (s.critters[0].pet.phase === 'act' && (s.critters[0].pet.action === REST || s.critters[0].pet.action === SLEEP)) r.lyingTicks++;
      r.lonely += s.critters[0].chem.drives[LONELY] / ticks(600);
    }
    void TIRED;
    void DOLL;
    return r;
  };
  const per = (xs: number[]): string => fmt(mean(xs) / 10, 2);
  const alone = SEEDS.map((seed) => trial(seed));
  console.log(
    `the platform: climbs ${per(alone.map((r) => r.climbs))} a minute, falls ${per(alone.map((r) => r.falls))} a minute, ` +
      `up there ${fmt((100 * mean(alone.map((r) => r.upTicks))) / ticks(600), 1)}% of the time; pets that ever climbed ${alone.filter((r) => r.climbs > 0).length}/30, ever fell ${alone.filter((r) => r.falls > 0).length}/30`,
  );
  console.log(`time lying down: ${fmt(mean(alone.map((r) => r.lyingTicks)) / TICK_HZ / 10)} s a minute; fell ill ${alone.filter((r) => r.ill).length}/30; mean loneliness ${fmt(mean(alone.map((r) => r.lonely)), 2)}`);
  const decisions = alone.reduce((a, r) => a + r.decisions, 0);
  const attn: Record<string, number> = {};
  for (const r of alone) for (const [k, v] of Object.entries(r.attn)) attn[k] = (attn[k] ?? 0) + v;
  console.log(`where its attention goes: ${Object.entries(attn).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${fmt((100 * v) / decisions, 0)}%`).join(', ')}`);
  console.log(`the soup, never refilled: eaten by ${alone.filter((r) => r.soups > 0).length}/30 pets`);
  const refilled = SEEDS.map((seed) => trial(seed, { refillAfterSec: 10 }));
  console.log(
    `the soup, refilled 10 s after it empties: ${per(refilled.map((r) => r.soups))} bowls a minute; fell ill ${refilled.filter((r) => r.ill).length}/30 (alone, never refilled: ${alone.filter((r) => r.ill).length}/30)`,
  );
  console.log(`the doll, nobody squeezing it: it squeaked it ${per(alone.map((r) => r.squeaks))} times a minute; pushes or hits of the doll ${per(alone.map((r) => r.dollTouchEarly * 5))}/min in minutes 1-2, ${per(alone.map((r) => r.dollTouchLate * 5))}/min in 9-10`);
  const squeezed = SEEDS.map((seed) => trial(seed, { squeezeEverySec: 30 }));
  console.log(
    `the doll, squeezed by you every 30 s: pushes or hits of the doll ${per(squeezed.map((r) => r.dollTouchEarly * 5))}/min in minutes 1-2, ${per(squeezed.map((r) => r.dollTouchLate * 5))}/min in 9-10; mean loneliness ${fmt(mean(squeezed.map((r) => r.lonely)), 2)} (not squeezed ${fmt(mean(alone.map((r) => r.lonely)), 2)})`,
  );
  // The fright of each squeak, for a pet squeezed at every 30 s: how fast it gets used to it.
  // (Getting used to things is one rule since the effort build: `mind.getsUsed` for every source.)
  const g = defaultGenome().world;
  const used = defaultGenome().mind.getsUsed;
  console.log(`a squeak's fright, the 1st to the 6th: ${[0, 1, 2, 3, 4, 5].map((n) => fmt(g.squeakFright * Math.pow(used, n), 2)).join(', ')} (the jack-in-the-box: ${g.jackFright})`);
  // Candle light: share of decisions on the things near the candle (the platform, the jack), unlit vs lit.
  const lit = SEEDS.map((seed) => trial(seed, { candleLit: true }));
  const share = (rs: R[], names: string[]): string => {
    const d = rs.reduce((a, r) => a + r.decisions, 0);
    const n = rs.reduce((a, r) => a + names.reduce((b, k) => b + (r.attn[k] ?? 0), 0), 0);
    return `${fmt((100 * n) / d, 0)}%`;
  };
  console.log(`candle light: share of its attention on the things beside the candle (platform, jack, open jack): unlit ${share(alone, ['platform', 'jack', 'open jack'])}, lit ${share(lit, ['platform', 'jack', 'open jack'])}`);
  {
    const s = createSim(1, undefined, 'full');
    const show = (): string => s.objects.filter((o) => o.present && o.kind !== 'hand').map((o) => `${o.kind} ${fmt(visibility(s, s.critters[0], o), 2)}`).join(', ');
    console.log(`visibility of each thing from the middle of the room: ${show()}`);
  }
  // Things put up on the platform (the second round): does it climb more, and stay longer?
  for (const things of [[], ['ball', 'doll'], ['ball', 'doll', 'soup']]) {
    let climbs = 0;
    let falls = 0;
    let up = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, undefined, 'full');
      const p = s.objects.find((o) => o.kind === 'platform')!;
      step(s, things.map((k, i) => ({ type: 'move' as const, id: s.objects.find((o) => o.kind === k)!.id, x: p.x - 8 + i * 8, onto: p.id })));
      for (let t = 0; t < ticks(600); t++) {
        for (const e of step(s)) {
          if (e.type === 'effect' && e.verb === 'climb') climbs++;
          if (e.type === 'fell') falls++;
        }
        if (s.critters[0].pet.perch >= 0) up++;
      }
    }
    console.log(
      `on the platform: ${things.length ? things.join(', ') : 'nothing'}: climbs ${fmt(climbs / 300, 2)} a minute, up there ${fmt((100 * up) / (30 * ticks(600)), 1)}% of the time, ` +
        `a stay ${fmt(up / TICK_HZ / Math.max(1, climbs), 1)} s, falls ${fmt(falls / 300, 2)} a minute`,
    );
  }
  // Teaching the new actions: "climb" (say then pat) and "climb platform" once both are known.
  const learned: number[] = [];
  let obeyed = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed, undefined, 'full');
    run(s, ticks(5));
    teachNoun(s, 'platform', 'platform', { pat: true });
    const start = s.tick;
    const r = teachVerbByPat(s, 'climb', 'climb');
    if (!r.learned) continue;
    learned.push((s.tick - start) / TICK_HZ);
    if (s.critters[0].pet.perch >= 0) {
      s.critters[0].pet.attention = CLASSES.indexOf('platform');
      s.critters[0].pet.action = VERBS.indexOf('descend');
      s.critters[0].pet.phase = 'act';
      s.critters[0].pet.phaseTicks = 0;
      s.critters[0].pet.effectDone = false;
      run(s, ticks(2));
    }
    run(s, ticks(3));
    typeAndSay(s, 'climb platform');
    if (runUntil(s, () => s.critters[0].pet.perch >= 0, ticks(15))) obeyed++;
  }
  console.log(`"climb" (say then pat, platform named first): learned ${learned.length}/30, median ${fmt(median(learned))} s; then "climb platform" obeyed within 15 s ${obeyed}/${learned.length}`);
}

// 15. Twelfth pass: feelings that hold, low states, death, rest and sleep, the jambox, throw, and naming without pointing.
function twelfthPass(only?: string): void {
  console.log('\n== Twelfth pass (full room, 30 pets) ==');
  const D = DRIVES.length;
  const REST = VERBS.indexOf('rest');
  const SLEEP = VERBS.indexOf('sleep');
  interface Alone {
    died: boolean;
    diedAtSec: number;
    diedOf: string;
    lowSec: number[];
    restTicks: number;
    sleepTicks: number;
    rests: number;
    cuddles: number;
    sleeps: number;
    restTiredness: number[];
    jamPresses: number;
    jamEarly: number;
    jamLate: number;
    jamHeardSec: number;
    throws: number;
    thrownKinds: Record<string, number>;
    finalDrives: number[];
    restSpots: Record<string, number>;
    lastSec: number;
  }
  /** A newborn alone 10 minutes (or with a light touch of care). */
  const alone = (seed: number, opts: { patEverySec?: number; refillAfterSec?: number; feedAbove?: number; musicWhenLow?: boolean; musicAtStart?: boolean; genome?: Genome; sec?: number; fedFirstSec?: number } = {}): Alone => {
    const s = createSim(seed, opts.genome, 'full');
    // First a few minutes of being fed by hand whenever it is a little hungry (0.5), so it finds out what food is.
    if (opts.fedFirstSec) {
      for (let t = 0; t < ticks(opts.fedFirstSec); t++) {
        const feed = t % ticks(5) === 0 && s.critters[0].chem.drives[DRIVES.indexOf('hunger')] >= 0.5 && !(VERBS[s.critters[0].pet.action] === 'eat' && s.critters[0].pet.phase === 'act');
        step(s, feed && feedOrPress(s).length > 0 ? feedOrPress(s) : t % ticks(30) === 0 ? [{ type: 'pat' }] : []); // (H2a: or press the bread box)
      }
    }
    const r: Alone = { died: false, diedAtSec: -1, diedOf: '', lowSec: DRIVES.map(() => 0), restTicks: 0, sleepTicks: 0, rests: 0, cuddles: 0, sleeps: 0, restTiredness: [], jamPresses: 0, jamEarly: 0, jamLate: 0, jamHeardSec: 0, throws: 0, thrownKinds: {}, finalDrives: [], restSpots: {}, lastSec: opts.sec ?? 600 };
    const bowl = s.objects.find((o) => o.kind === 'soup')!;
    const box = s.objects.find((o) => o.kind === 'jambox')!;
    if (opts.musicAtStart) step(s, [{ type: 'toggle', id: box.id }]);
    let emptySince = -1;
    for (let t = 0; t < ticks(opts.sec ?? 600) && !s.critters[0].pet.dead; t++) {
      const commands: Command[] = [];
      if (opts.patEverySec && t > 0 && t % ticks(opts.patEverySec) === 0) commands.push({ type: 'pat' });
      // A person keeping an eye on it holds the apple out to it once it is plainly hungry (and not eating already).
      if (opts.feedAbove !== undefined && t % ticks(5) === 0 && s.critters[0].chem.drives[DRIVES.indexOf('hunger')] >= opts.feedAbove && !(VERBS[s.critters[0].pet.action] === 'eat' && s.critters[0].pet.phase === 'act')) commands.push(...feedOrPress(s)); // (H2a: or press the bread box)
      if (opts.refillAfterSec !== undefined && bowl.state === 'empty') {
        if (emptySince < 0) emptySince = t;
        if (t - emptySince >= ticks(opts.refillAfterSec)) {
          commands.push({ type: 'toggle', id: bowl.id });
          emptySince = -1;
        }
      }
      // A player who reads the hints: when it is upset, scared or sore (0.6 or more), they move the jambox about 20
      // steps from it and press it (at most once a minute, and not while it plays).
      if (opts.musicWhenLow && t % ticks(60) === ticks(30) && box.state !== 'playing') {
        const lowish = ['distress', 'fear', 'pain'].some((d) => s.critters[0].chem.drives[DRIVES.indexOf(d as (typeof DRIVES)[number])] >= 0.6);
        if (lowish) {
          const side = s.critters[0].pet.x > 100 ? -1 : 1;
          commands.push({ type: 'move', id: box.id, x: s.critters[0].pet.x + side * 20 }, { type: 'toggle', id: box.id });
        }
      }
      for (const e of step(s, commands)) {
        if (e.type === 'died') {
          r.died = true;
          r.diedAtSec = s.tick / TICK_HZ;
          r.diedOf = e.drive;
        }
        if (e.type === 'decided' && e.verb === 'rest') {
          r.rests++;
          if (e.target === 'doll') r.cuddles++;
          r.restTiredness.push(s.critters[0].chem.drives[DRIVES.indexOf('tiredness')]);
          r.restSpots[e.target] = (r.restSpots[e.target] ?? 0) + 1;
        }
        if (e.type === 'sleep' && e.asleep) r.sleeps++;
        if (e.type === 'music' && e.on && e.by === 'it') {
          r.jamPresses++;
          if (t < ticks(300)) r.jamEarly++;
          else r.jamLate++;
        }
        if (e.type === 'thrown') {
          r.throws++;
          r.thrownKinds[e.kind] = (r.thrownKinds[e.kind] ?? 0) + 1;
        }
      }
      for (let d = 0; d < D; d++) if (s.critters[0].pet.low[d] > 0) r.lowSec[d] += 1 / TICK_HZ;
      if (s.critters[0].pet.phase === 'act' && s.critters[0].pet.action === REST) r.restTicks++;
      if (s.critters[0].pet.phase === 'act' && s.critters[0].pet.action === SLEEP) r.sleepTicks++;
      if (box.state === 'playing' && Math.abs(box.x - s.critters[0].pet.x) <= defaultGenome().brain.sightShare * 205) r.jamHeardSec += 1 / TICK_HZ;
    }
    r.finalDrives = [...s.critters[0].chem.drives];
    return r;
  };
  const report = (title: string, rs: Alone[]): void => {
    const died = rs.filter((r) => r.died);
    const of: Record<string, number> = {};
    for (const r of died) of[r.diedOf] = (of[r.diedOf] ?? 0) + 1;
    const minutes = rs.map((r) => (r.died ? r.diedAtSec : r.lastSec) / 60);
    const perMin = (f: (r: Alone) => number): string => fmt(mean(rs.map((r, i) => f(r) / minutes[i])), 2);
    console.log(
      `${title}: died ${died.length}/30` +
        (died.length ? ` (median at ${fmt(median(died.map((r) => r.diedAtSec)) / 60, 1)} min, earliest ${fmt(Math.min(...died.map((r) => r.diedAtSec)) / 60, 1)} min; of ${Object.entries(of).map(([k, v]) => `${FEELINGS[k as (typeof DRIVES)[number]]} ${v}`).join(', ')})` : ''),
    );
    console.log(
      `  time in each low state, mean s per pet (pets ever in it): ` +
        DRIVES.map((d, i) => `${defaultGenome().low.states[d].name} (${FEELINGS[d]}) ${fmt(mean(rs.map((r) => r.lowSec[i])), 0)} (${rs.filter((r) => r.lowSec[i] > 0).length})`).join(', '),
    );
    console.log(
      `  lying down: ${perMin((r) => (r.restTicks + r.sleepTicks) / TICK_HZ)} s a minute (rests ${perMin((r) => r.restTicks / TICK_HZ)} s, sleep ${perMin((r) => r.sleepTicks / TICK_HZ)} s); ` +
        `rests ${perMin((r) => r.rests)} a minute (of them cuddles with the doll ${perMin((r) => r.cuddles)}), sleeps ${perMin((r) => r.sleeps)} a minute; median tiredness at a rest ${fmt(median(rs.flatMap((r) => r.restTiredness)), 2)}, share of rests below 0.3 tiredness ${fmt((100 * rs.flatMap((r) => r.restTiredness).filter((x) => x < 0.3).length) / Math.max(1, rs.flatMap((r) => r.restTiredness).length), 0)}%`,
    );
    const spots: Record<string, number> = {};
    for (const r of rs) for (const [k, v] of Object.entries(r.restSpots)) spots[k] = (spots[k] ?? 0) + v;
    const all = Object.values(spots).reduce((a, b) => a + b, 0);
    console.log(`  where it lies down for a rest: ${Object.entries(spots).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${fmt((100 * v) / Math.max(1, all), 0)}%`).join(', ')}`);
    console.log(`  mean feelings at the end (or at death): ${DRIVES.map((d, i) => `${FEELINGS[d]} ${fmt(mean(rs.map((r) => r.finalDrives[i])), 2)}`).join(', ')}`);
    console.log(`  jambox: pressed it by itself ${perMin((r) => r.jamPresses)} times a minute; pets that ever pressed it ${rs.filter((r) => r.jamPresses > 0).length}/30; presses in minutes 0-5 ${rs.reduce((a, r) => a + r.jamEarly, 0)}, in 5-10 ${rs.reduce((a, r) => a + r.jamLate, 0)}; throws ${perMin((r) => r.throws)} a minute (${Object.entries(rs.reduce((acc, r) => { for (const [k, v] of Object.entries(r.thrownKinds)) acc[k] = (acc[k] ?? 0) + v; return acc; }, {} as Record<string, number>)).map(([k, v]) => `${k} ${v}`).join(', ')})`);
  };
  if (!only || only === 'alone') {
    report('a newborn alone 10 minutes', SEEDS.map((seed) => alone(seed)));
    report('alone, but patted every 30 s', SEEDS.map((seed) => alone(seed, { patEverySec: 30 })));
    report('patted every 30 s, soup refilled 10 s after it empties', SEEDS.map((seed) => alone(seed, { patEverySec: 30, refillAfterSec: 10 })));
    report('a light touch: patted every 30 s, the apple held out to it when it is hungry (0.6), soup refilled', SEEDS.map((seed) => alone(seed, { patEverySec: 30, refillAfterSec: 10, feedAbove: 0.6 })));
    report('a player who reads the hints: the light touch, and music near it when it is upset, scared or sore', SEEDS.map((seed) => alone(seed, { patEverySec: 30, refillAfterSec: 10, feedAbove: 0.6, musicWhenLow: true })));
    report('alone, music put on once at the start', SEEDS.map((seed) => alone(seed, { musicAtStart: true })));
    report('fed by hand whenever it was a little hungry for its first 5 minutes, then alone 10 minutes', SEEDS.map((seed) => alone(seed, { fedFirstSec: 300 })));
    report('a newborn alone 20 minutes', SEEDS.map((seed) => alone(seed, { sec: 1200 })));
  }
  if (!only || only === 'teach') {
    // Teaching: the ninth pass's 11 actions (say then pat), and throw (pointing at the ball first).
    const verbs = VERBS.filter((v) => !['wait', 'sleep', 'wake up', 'climb', 'descend', 'throw'].includes(v)) as VerbName[];
    const medians: number[] = [];
    for (const verb of [...verbs, 'throw' as VerbName]) {
      const secs: number[] = [];
      let failed = 0;
      for (const seed of SEEDS) {
        const s = createSim(seed, undefined, 'full');
        run(s, ticks(5));
        if (verb === 'throw') {
          teachNoun(s, 'ball', 'ball', { pat: true });
        }
        const r = teachVerbByPat(s, verb, `${verb}word`, verb === 'throw' ? { sayText: 'throwword ball' } : {});
        if (r.learned) secs.push(r.seconds);
        else failed++;
      }
      if (verb !== 'throw') medians.push(median(secs));
      console.log(`teach "${verb}"${verb === 'throw' ? ' (ball named first; said as "throw ball")' : ''}: median ${fmt(median(secs))} s (longest ${fmt(Math.max(...secs))} s), failed ${failed}/30`);
    }
    console.log(`teaching, median of the 11 actions' medians: ${fmt(median(medians))} s`);
    // P2: a thing's name in one go (point, say, pat), for every thing in the full room.
    const kinds = ['food', 'ball', 'bed', 'candle', 'jack', 'doll', 'lamp', 'trampoline', 'platform', 'soup', 'jambox'] as const;
    let oneGo = 0;
    let total = 0;
    for (const seed of SEEDS) {
      for (const k of kinds) {
        const s = createSim(seed, undefined, 'full');
        run(s, ticks(10));
        const r = teachNoun(s, k, `${k}word`, { pat: true });
        total++;
        if (r.learned && r.reps === 1) oneGo++;
      }
    }
    console.log(`a thing's name in one go (point, say, pat), all 11 things: ${oneGo}/${total}`);
  }
  if (!only || only === 'naming') namingTest();
}

/**
 * The naming test (NEXT-PASS section 6): could the new eye-catches replace tapping a thing to point at it? Four ways to
 * show a thing, then say a new word and pat, for all 11 things in the full room, 30 pets. Pointing is switched off
 * (in this pet's genome only) for every way but the first.
 */
function namingTest(): void {
  const kinds = ['food', 'ball', 'bed', 'candle', 'jack', 'doll', 'lamp', 'trampoline', 'platform', 'soup', 'jambox'] as const;
  type Way = 'tap' | 'show' | 'name' | 'name+boost' | 'eye' | 'eye+look';
  // (Applied after the pet has learned its name: tapping the pet to name it runs on the pointing genes too.)
  const switchOff = (g: Genome, way: Way): Genome => {
    if (way !== 'tap') {
      g.brain.pointPull = 0;
      g.lang.pointingGain = 0;
    }
    if (way === 'eye' || way === 'eye+look' || way === 'name') {
      g.brain.showPull = 0;
      g.lang.showGain = 0;
    }
    if (way === 'name+boost') g.lang.nameNearShows = 1;
    return g;
  };
  const front = (s: SimState): number => s.critters[0].pet.x + s.critters[0].pet.facing * 6;
  /** Show one thing the way `way` says, then say its word and pat. True if the word is now known as that thing. */
  const lesson = (s: SimState, way: Way, kind: string, word: string): boolean => {
    // (H2a: in the full room the food is the loaf.)
    const o = s.objects.find((x) => x.kind === kind || (kind === 'food' && x.kind === 'bread'))!;
    // (A person waits for the apple to come back before showing it; since H2a, presses the bread box if the loaf is gone.)
    if (o.kind === 'bread') untilFood(s, ticks(15));
    else runUntil(s, () => o.present, ticks(15));
    if (way === 'tap') {
      step(s, [{ type: 'point', cls: o.cls }]);
      runUntil(s, () => s.critters[0].pet.attention === o.cls, ticks(2));
    } else if (way === 'show') {
      // Pick it up and hold it up in front of it for a second, moving a little, then put it down there.
      for (let i = 0; i < 10; i++) step(s, [{ type: 'hold', id: o.id, x: front(s) + (i % 2 ? 1.5 : -1.5) }]);
      step(s, [{ type: 'move', id: o.id, x: front(s) }]);
      runUntil(s, () => s.critters[0].pet.attention === o.cls, ticks(1));
    } else if (way === 'name' || way === 'name+boost') {
      // Your hand on the thing, and its name on its own.
      step(s, [{ type: 'hand', x: o.x }]);
      typeAndSay(s, 'spot');
      runUntil(s, () => s.critters[0].pet.attention === o.cls, ticks(3));
    } else if (way === 'eye') {
      // Drop it in front of it (or the thing's own eye-catch: squeeze the doll, light the candle).
      if (kind === 'doll') step(s, [{ type: 'toggle', id: o.id }]);
      else if (kind === 'candle') step(s, [{ type: 'toggle', id: o.id }]);
      else step(s, [{ type: 'move', id: o.id, x: front(s) }]);
      runUntil(s, () => s.critters[0].pet.attention === s.objects.find((x) => x.id === o.id)!.cls, ticks(2));
    } else {
      // Say the word while it is already looking at it: wait for that (up to 60 s).
      runUntil(s, () => s.critters[0].pet.attention === o.cls && s.critters[0].pet.phase === 'act', ticks(60));
    }
    const cls = s.objects.find((x) => x.id === o.id)!.cls;
    typeAndSay(s, word);
    run(s, ticks(0.4));
    step(s, [{ type: 'pat' }]);
    if (way === 'name' || way === 'name+boost') step(s, [{ type: 'hand', x: null }]);
    // (Put the candle out again, so the next thing is shown in the same room.)
    if (kind === 'candle' && o.state === 'lit') step(s, [{ type: 'toggle', id: o.id }]);
    return knows(s, word, 'noun', CLASSES[cls]);
  };
  for (const way of ['tap', 'show', 'name', 'name+boost', 'eye', 'eye+look'] as Way[]) {
    let first = 0;
    let lessons = 0;
    let named = 0;
    let wrong = 0;
    const times: number[] = [];
    let allNamed = 0;
    let namesKnown = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, undefined, 'full');
      run(s, ticks(5));
      // Its name first, by tapping the pet (not pointing): the third way needs it, the rest get it too, to be fair.
      teachNameByTap(s, 'spot');
      if (knows(s, 'spot', 'who', 'itself')) namesKnown++;
      switchOff(s.critters[0].genome, way);
      const start = s.tick;
      const intended: Record<string, string> = {};
      let done = 0;
      for (const k of kinds) {
        const word = `${k}word`;
        let ok = false;
        for (let rep = 1; rep <= 3 && !ok; rep++) {
          ok = lesson(s, way, k, word);
          lessons++;
          if (ok && rep === 1) first++;
          run(s, ticks(1));
        }
        intended[word] = k;
        if (ok) done++;
      }
      named += done;
      if (done === kinds.length) {
        allNamed++;
        times.push((s.tick - start) / TICK_HZ);
      }
      for (const w of s.critters[0].lang.words) {
        if (!w.known || !intended[w.text]) continue;
        const m = meaningOf(w);
        const kd = intended[w.text];
        const kdef = KIND_DEFS[kd as KindName];
        const looks = kdef.states.length ? kdef.states.map((st) => kdef.classFor(st)) : [kdef.classFor('')];
        const right = !!m && m.kind === 'noun' && (looks as string[]).includes(CLASSES[m.index]);
        if (!right) wrong++;
      }
    }
    console.log(
      `naming by "${way}": named in one go ${first}/${30 * kinds.length} (${fmt((100 * first) / (30 * kinds.length), 0)}%), named within 3 goes ${named}/${30 * kinds.length}, ` +
        `words stuck to the wrong thing ${wrong}, all 11 named in ${allNamed}/30 pets, median ${fmt(median(times))} s to name them all (its own name known in ${namesKnown}/30)`,
    );
  }
}

/** Actions that need something to act on are taught with that thing pointed at first. */
const TEACH_ON: Partial<Record<string, string>> = {};

/**
 * The balance score, measured (Rob, 11/20, for the dashboard). `src/core/balance.ts` weighs each feeling from the
 * numbers in the code; this is how it goes in play. 30 newborns in the full room for 20 minutes, left alone, and 30
 * with the twelfth pass's light touch (a pat every 30 s, the apple held out when it is hungry, the soup refilled 10 s
 * after it empties). For each feeling: the share of the time it was alive that the feeling was low (above
 * `low.above`), the share at its worst (`low.deathAt` or more, where the death clock runs), and how many it killed.
 *
 * `npm run measure -- balance roam` (RR) prints the same for the roaming room and writes nothing. Add `pair` (`-- balance roam pair`)
 * for a second newborn beside each (the first is still the one measured).
 *
 * `--brief` prints one line a run (the room, deaths left alone and with a light touch, with causes) and writes nothing unless
 * `--write` is also given. `balance all` runs the six rooms (hearth, hearth pair, full, full pair, roam, roam pair) and, with
 * `--brief`, prints them as a table.
 *
 * `npm run measure -- balance` prints it and writes `status/balance-measured.json`, which is committed: measuring takes
 * too long for the commit hook, so `status/build.mjs` only reads it. Not part of the full run, which writes no files.
 */
function measuredBalance(room: 'full' | 'roam' | 'hearth' = 'full', pair = false, brief = false, write = false): string {
  const log = brief ? (..._a: unknown[]): void => {} : console.log;
  const SEC = 1200;
  const HUNGER = DRIVES.indexOf('hunger');
  const g = defaultGenome();
  interface Run { lowTicks: number[]; worstTicks: number[]; everLow: boolean[]; ticks: number; diedOf: string; diedAtSec: number; uses: UseCounter }
  const one = (seed: number, touch: boolean): Run => {
    const s = createSim(seed, undefined, room);
    // (`pair`: a second newborn with it, as the 3D page starts a game. The first one is still the one measured.)
    if (pair) step(s, [{ type: 'add' }]);
    const bowl = s.objects.find((o) => o.kind === 'soup')!;
    const r: Run = { lowTicks: DRIVES.map(() => 0), worstTicks: DRIVES.map(() => 0), everLow: DRIVES.map(() => false), ticks: 0, diedOf: '', diedAtSec: -1, uses: new UseCounter() };
    // Every time a feeling really moved because of something (see src/core/uses.ts).
    watchDrives((tick, drive, change, note) => r.uses.record(tick, drive, change, note));
    let emptySince = -1;
    for (let t = 0; t < ticks(SEC) && !s.critters[0].pet.dead; t++) {
      const commands: Command[] = [];
      // The light touch, as in the twelfth pass's measures (twelfthPass, `alone`).
      if (touch) {
        if (t > 0 && t % ticks(30) === 0) commands.push({ type: 'pat' });
        if (t % ticks(5) === 0 && s.critters[0].chem.drives[HUNGER] >= 0.6 && !(VERBS[s.critters[0].pet.action] === 'eat' && s.critters[0].pet.phase === 'act')) commands.push(...feedOrPress(s)); // (H2a: or press the bread box)
        if (bowl.state === 'empty') {
          if (emptySince < 0) emptySince = t;
          if (t - emptySince >= ticks(10)) {
            commands.push({ type: 'toggle', id: bowl.id });
            emptySince = -1;
          }
        }
      }
      for (const e of step(s, commands)) {
        if (e.type === 'died') {
          r.diedOf = e.drive;
          r.diedAtSec = s.tick / TICK_HZ;
        }
      }
      r.ticks++;
      for (let d = 0; d < DRIVES.length; d++) {
        const level = s.critters[0].chem.drives[d];
        if (level > s.critters[0].genome.low.above) {
          r.lowTicks[d]++;
          r.everLow[d] = true;
        }
        if (level >= deathOf('deathAt', s.critters[0].genome.low.deathAt)) r.worstTicks[d]++;
      }
    }
    watchDrives(null);
    return r;
  };
  const cases = { alone: SEEDS.map((seed) => one(seed, false)), touch: SEEDS.map((seed) => one(seed, true)) };
  const pct = (n: number, of: number): number => Math.round((1000 * n) / Math.max(1, of)) / 10;
  const lived = (rs: Run[]): number => rs.reduce((a, r) => a + r.ticks, 0);
  const sum = (rs: Run[], f: (r: Run) => number): number => rs.reduce((a, r) => a + f(r), 0);
  const deaths = (rs: Run[]) => {
    const died = rs.filter((r) => r.diedOf);
    return { died: died.length, died_median_min: died.length ? Math.round((10 * median(died.map((r) => r.diedAtSec))) / 60) / 10 : null };
  };
  const feelings = DRIVES.map((d, i) => {
    const row: Record<string, string | number> = { feeling: d, label: FEELINGS[d][0].toUpperCase() + FEELINGS[d].slice(1), low_state: g.low.states[d].name };
    for (const [k, rs] of Object.entries(cases)) {
      row[`${k}_low_pct`] = pct(sum(rs, (r) => r.lowTicks[i]), lived(rs));
      row[`${k}_worst_pct`] = pct(sum(rs, (r) => r.worstTicks[i]), lived(rs));
      row[`${k}_ever_low`] = rs.filter((r) => r.everLow[i]).length;
      row[`${k}_died`] = rs.filter((r) => r.diedOf === d).length;
    }
    return row;
  });

  // How often each thing really raised or eased each feeling (src/core/uses.ts), a minute of a critter's life.
  const petMinutes = (rs: Run[]): number => lived(rs) / TICK_HZ / 60;
  const useCase = (rs: Run[]) => ({ counters: rs.map((r) => r.uses), petMinutes: petMinutes(rs) });
  const effects = feelingEffects(g);
  const { rates, unmatched } = useRates({ alone: useCase(cases.alone), touch: useCase(cases.touch) }, effects);
  const r3 = (x: number): number => Math.round(x * 1000) / 1000;

  log(`\n== The balance score, measured (${room === 'roam' ? 'the roaming room' : room === 'hearth' ? 'the Hearth' : 'full room'}${pair ? ', each with a second newborn beside it' : ''}, 30 newborns, ${SEC / 60} minutes) ==`);
  for (const [k, title] of [['alone', 'left alone'], ['touch', 'a light touch']] as const) {
    const x = deaths(cases[k]);
    log(`${title}: died ${x.died}/30${x.died ? `, median at ${x.died_median_min} min` : ''}`);
    log(`  share of its life each feeling was low (above ${g.low.above}) / at its worst (${deathOf('deathAt', g.low.deathAt)}+) / deaths: ` + feelings.map((f) => `${FEELINGS[f.feeling as (typeof DRIVES)[number]]} ${f[`${k}_low_pct`]}% / ${f[`${k}_worst_pct`]}% / ${f[`${k}_died`]}`).join(', '));
  }

  log(`\nHow often the strongest ease (and raise) of each feeling really came round, a minute (the code's guess, then left alone, then a light touch; each use moved it by):`);
  for (const b of feelingBalance(g, effects)) {
    for (const side of ['eases', 'raises'] as const) {
      const e = strongestWay(effects, b.feeling, side);
      const r = e && rates.find((x) => x.side === side && wayKey(x.feeling, x.side, x.source, x.how) === wayKey(e.feeling, side, e.source, e.how));
      if (!e || !r) continue;
      const play = (k: 'alone' | 'touch'): string => `${fmt(r.perMin[k], 2)}/min (${fmt(r.size[k], 2)} each)`;
      log(`  ${b.label} ${side}: ${e.source}, ${e.how}: code ${fmt(e.often, 2)}/min of ${fmt(Math.abs(e.dose), 2)}; alone ${play('alone')}; touch ${play('touch')}`);
    }
  }
  if (unmatched.length) log(`  NOT MATCHED to a source in balance.ts (map them in uses.ts): ${unmatched.map((u) => `${u.feeling} ${u.side} "${u.note}" x${u.uses}`).join('; ')}`);

  // (RR: the roaming room's numbers are printed only. The file is the flat game's, which the dashboard reads.)
  // (--brief: one line, the room, then the deaths and their causes, for each case.)
  const causes = (rs: Run[]): string => {
    const n = rs.filter((r) => r.diedOf).length;
    const by = new Map<string, number>();
    for (const r of rs) if (r.diedOf) by.set(r.diedOf, (by.get(r.diedOf) ?? 0) + 1);
    return `${n}${n ? ` (${[...by].map(([d, c]) => `${FEELINGS[d as (typeof DRIVES)[number]]} ${c}`).join(', ')})` : ''}`;
  };
  const line = `${(room === 'hearth' ? 'hearth' : room === 'roam' ? 'roam' : 'full') + (pair ? ' pair' : '')}`.padEnd(12) + `alone ${causes(cases.alone)}  touch ${causes(cases.touch)}`;
  if (brief && !write) return line;
  if (room !== 'full' || pair) return line;
  const git = (args: string[]): string => childProcess.spawnSync('git', args, { encoding: 'utf8' }).stdout.trim();
  const root = git(['rev-parse', '--show-toplevel']);
  const out = {
    measured: new Date().toLocaleDateString('en-CA'), // today's date where it was run, as 2026-11-20
    commit: git(['rev-parse', '--short', 'HEAD']),
    // The game's code had changes not yet committed when it was measured (then the numbers are of those, not of `commit`).
    uncommitted_code: git(['status', '--porcelain', '--', ':(top)app/src']) !== '', // (from the top of the repo: npm runs this from app/)
    pets: SEEDS.length,
    minutes: SEC / 60,
    low_above: g.low.above,
    worst_at: deathOf('deathAt', g.low.deathAt),
    how: `npm run measure -- balance (app/scripts/measure.ts). Shares are of the time the pets were alive, all 30 together; a pet that dies stops counting.`,
    cases: {
      alone: { title: 'Left alone', ...deaths(cases.alone) },
      touch: { title: 'A light touch: a pat every 30 s, the apple held out when it is hungry (0.6), the soup refilled 10 s after it empties', ...deaths(cases.touch) },
    },
    feelings,
    // How often each way of raising or easing a feeling really came round (a minute of a critter's life), and how far
    // one go moved it, on average. Zero is a thing it never used. `build.mjs` joins these to balance.ts's rows.
    uses: {
      how: `Uses a minute of a critter's life: each time a feeling really moved because of the thing (a bite that eased hunger counts; one eaten when it wasn't hungry doesn't), a stretch of music or a sleep counting once. "size" is how far one use moved it, on average. Quiet drifts (walking, the hunger a sleep builds, being low) aren't counted. src/core/uses.ts.`,
      pet_minutes: { alone: r3(petMinutes(cases.alone)), touch: r3(petMinutes(cases.touch)) },
      rates: rates.map((r) => ({
        feeling: r.feeling, source: r.source, how: r.how, side: r.side,
        alone_per_min: r3(r.perMin.alone), alone_size: r3(r.size.alone), touch_per_min: r3(r.perMin.touch), touch_size: r3(r.size.touch),
      })),
      unmatched,
    },
  };
  const file = path.join(root, 'status', 'balance-measured.json');
  fs.writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
  log(`wrote ${file} (at ${out.commit}${out.uncommitted_code ? ', with uncommitted changes in app/src' : ''})`);
  return line;
}

/**
 * C1a: two critters in one room (11/21). `npm run measure -- c1`. Not part of the full run, so the one-critter numbers
 * above it stay exactly as they were. Each run: the full room, the second critter brought in 5 s after the first is born.
 */
function c1Pass(): void {
  const ADD_AT_SEC = 5;
  const pair = (seed: number, g?: Genome): SimState => {
    const s = createSim(seed, g, 'full');
    run(s, ticks(ADD_AT_SEC));
    addCritter(s);
    return s;
  };
  const SOCIAL_EFFECTS = ['came to the other critter', 'nuzzled the other critter', 'swatted the other critter', 'nipped the other critter'];

  console.log(`\n== C1a: two critters in one room (full room, 30 pairs, the second brought in at ${ADD_AT_SEC} s) ==`);
  const sg = defaultGenome().social;
  console.log(
    `defaults: affinity starts ${sg.affinityStart}; close is within ${sg.closeRange} steps; close, it rises ${sg.closePerSec} a second of what is left; ` +
      `a meeting or a nuzzle adds ${sg.meetRise} of what is left; a swat or a nip takes ${sg.hitDrop} off; apart it fades back by half every ${sg.apartHalfLifeSec / 60} min`,
  );

  // 1. Affinity over time together, each way, left alone with death off (so every pair counts all 20 minutes).
  {
    const marks = [0, 1, 2, 5, 10, 15, 20];
    const firstToSecond: number[][] = marks.map(() => []);
    const secondToFirst: number[][] = marks.map(() => []);
    const closeShare: number[] = [];
    const meetings: Record<string, number> = {};
    for (const seed of SEEDS) {
      const s = pair(seed, noDeath());
      let close = 0;
      let total = 0;
      for (let m = 0; m < marks.length; m++) {
        const until = s.tick + ticks((marks[m] - (m === 0 ? 0 : marks[m - 1])) * 60);
        while (s.tick < until) {
          for (const e of step(s)) if (e.type === 'effect' && SOCIAL_EFFECTS.includes(e.note)) meetings[e.note] = (meetings[e.note] ?? 0) + 1;
          total++;
          if (closeTo(s.critters[0], s.critters[1])) close++;
        }
        firstToSecond[m].push(s.critters[0].social.affinity);
        secondToFirst[m].push(s.critters[1].social.affinity);
      }
      closeShare.push(close / Math.max(1, total));
    }
    console.log('affinity, left alone together 20 minutes (death off), mean of 30 [lowest-highest]:');
    console.log(`  first for the second:  ${marks.map((m, i) => `${m} min ${fmt(mean(firstToSecond[i]), 2)} [${fmt(Math.min(...firstToSecond[i]), 2)}-${fmt(Math.max(...firstToSecond[i]), 2)}]`).join(', ')}`);
    console.log(`  second for the first:  ${marks.map((m, i) => `${m} min ${fmt(mean(secondToFirst[i]), 2)} [${fmt(Math.min(...secondToFirst[i]), 2)}-${fmt(Math.max(...secondToFirst[i]), 2)}]`).join(', ')}`);
    console.log(`  close (within ${sg.closeRange}) ${fmt(100 * mean(closeShare), 0)}% of the time; to each other, all 30 pairs, a minute: ${Object.entries(meetings).map(([k, v]) => `${k.replace(' the other critter', '')} ${fmt(v / 30 / 20, 2)}`).join(', ')}`);
  }

  // 2. A stranger close by scares it a little at first; later, close to one it likes, it gets lonely more slowly.
  {
    const FEAR = DRIVES.indexOf('fear');
    const LONELY = DRIVES.indexOf('loneliness');
    type Track = { fearEarly: number[]; fearCloseEarly: number[]; lonelyRiseClose: number[]; lonelyRiseApart: number[]; lonelyAt: number[][]; strangerEarly: number[]; strangerLate: number[] };
    const lonelyMarks = [2, 5, 10, 15, 20];
    const track = (withOther: boolean): Track => {
      const t: Track = { fearEarly: [], fearCloseEarly: [], lonelyRiseClose: [], lonelyRiseApart: [], lonelyAt: lonelyMarks.map(() => []), strangerEarly: [], strangerLate: [] };
      for (const seed of SEEDS) {
        const s = withOther ? pair(seed, noDeath()) : createSim(seed, noDeath(), 'full');
        if (!withOther) run(s, ticks(ADD_AT_SEC));
        const me = s.critters[0];
        let fearSum = 0;
        let fearN = 0;
        let fearCloseSum = 0;
        let fearCloseN = 0;
        let riseClose = 0;
        let riseCloseN = 0;
        let riseApart = 0;
        let riseApartN = 0;
        // The fear the stranger rule itself adds (as sim.ts's tickSocial does it): its first 2 minutes, and minutes 15 to 20.
        let strangerEarly = 0;
        let strangerLate = 0;
        const start = s.tick;
        let mark = 0;
        while (s.tick - start < ticks(20 * 60)) {
          const lonelyBefore = me.chem.drives[LONELY];
          const close = withOther && closeTo(me, s.critters[1]);
          const liked = withOther && me.social.affinity >= 0.5;
          if (close && !me.pet.asleep) {
            const sg2 = me.genome.social;
            const a = me.social.affinity;
            const add = a < sg2.strangerBelow ? Math.max(0, Math.min((strangerFearPerSec(sg2.strangerFearPerSec) * (1 - a / sg2.strangerBelow)) / TICK_HZ, companyOf('strangerFearMax', sg2.strangerFearMax) - me.chem.drives[FEAR])) : 0;
            const at = (s.tick - start) / TICK_HZ;
            if (at < 120) strangerEarly += add;
            else if (at >= 900) strangerLate += add;
          }
          step(s);
          const sec = (s.tick - start) / TICK_HZ;
          if (sec <= 120) {
            fearSum += me.chem.drives[FEAR];
            fearN++;
            if (close) {
              fearCloseSum += me.chem.drives[FEAR];
              fearCloseN++;
            }
          }
          // How loneliness climbs a tick when nothing eased it (a rise, not a fall): close to one it likes, or not.
          const rise = me.chem.drives[LONELY] - lonelyBefore;
          if (rise > 0 && sec > 300) {
            if (close && liked) {
              riseClose += rise;
              riseCloseN++;
            } else if (!close) {
              riseApart += rise;
              riseApartN++;
            }
          }
          if (mark < lonelyMarks.length && sec >= lonelyMarks[mark] * 60) t.lonelyAt[mark++].push(me.chem.drives[LONELY]);
        }
        t.fearEarly.push(fearSum / Math.max(1, fearN));
        t.strangerEarly.push(strangerEarly);
        t.strangerLate.push(strangerLate);
        if (fearCloseN > 0) t.fearCloseEarly.push(fearCloseSum / fearCloseN);
        if (riseCloseN > 0) t.lonelyRiseClose.push((riseClose / riseCloseN) * TICK_HZ * 60);
        if (riseApartN > 0) t.lonelyRiseApart.push((riseApart / riseApartN) * TICK_HZ * 60);
      }
      return t;
    };
    const alone = track(false);
    const two = track(true);
    console.log('the first critter, alone and with a second (death off, 30 each):');
    console.log(`  mean fear, its first 2 minutes: alone ${fmt(mean(alone.fearEarly), 3)}; with a stranger in the room ${fmt(mean(two.fearEarly), 3)}, while close to it ${fmt(mean(two.fearCloseEarly), 3)} (${two.fearCloseEarly.length} pets were ever close)`);
    console.log(`  fear the stranger rule added, a pet: in its first 2 minutes ${fmt(mean(two.strangerEarly), 3)} (${two.strangerEarly.filter((x) => x > 0).length} pets); in minutes 15 to 20 ${fmt(mean(two.strangerLate), 3)} (${two.strangerLate.filter((x) => x > 0).length} pets, the ones that still hardly know the other)`);
    console.log(`  loneliness climbing, a minute (ticks it rose, after minute 5): alone ${fmt(mean(alone.lonelyRiseApart), 4)}; with a second, apart ${fmt(mean(two.lonelyRiseApart), 4)}, close to it at affinity 0.5 or more ${fmt(mean(two.lonelyRiseClose), 4)} (${two.lonelyRiseClose.length} pets)`);
    console.log(`  mean loneliness at ${lonelyMarks.map((m) => `${m}`).join(', ')} min: alone ${alone.lonelyAt.map((xs) => fmt(mean(xs), 2)).join(', ')}; with a second ${two.lonelyAt.map((xs) => fmt(mean(xs), 2)).join(', ')}`);
  }

  // 3. Names for each other, in one go: tap the second, say a name, pat it. Both learn it, each its own way.
  {
    let itself = 0;
    let other = 0;
    let both = 0;
    let couldSee = 0;
    for (const seed of SEEDS) {
      const s = pair(seed);
      run(s, ticks(2));
      const sees = inSight(s, s.critters[0], s.critters[1].pet);
      if (sees) couldSee++;
      step(s, [{ type: 'select', who: 1 }]);
      typeAndSay(s, 'pip');
      run(s, ticks(1));
      step(s, [{ type: 'pat', who: 1 }]);
      const w0 = s.critters[0].lang.words.find((w) => w.text === 'pip');
      const w1 = s.critters[1].lang.words.find((w) => w.text === 'pip');
      const m0 = w0?.known ? meaningOf(w0) : null;
      const m1 = w1?.known ? meaningOf(w1) : null;
      const a = !!m1 && m1.kind === 'who';
      const b = !!m0 && m0.kind === 'noun' && CLASSES[m0.index] === 'critter';
      if (a) itself++;
      if (b) other++;
      if (a && b) both++;
    }
    console.log(`a name in one go (tap the second, say "pip", pat it): it knows its name ${itself}/30, the first knows it for the other ${other}/30 (it could see the second when tapped ${couldSee}/30), both ${both}/30`);
  }

  // 4. Rob's teaching time with a second critter in the room: Pat in the bar, and Pat over the moving critter.
  {
    const verbs = VERBS.filter((v) => !['wait', 'sleep', 'wake up', 'climb', 'descend', 'throw'].includes(v)) as VerbName[];
    const teach = (label: string, opts: { two: boolean; patWho?: number; patAimSec?: number }): void => {
      const medians: number[] = [];
      let failed = 0;
      const per: string[] = [];
      for (const verb of verbs) {
        const secs: number[] = [];
        for (const seed of SEEDS) {
          const s = opts.two ? pair(seed) : createSim(seed, undefined, 'full');
          if (!opts.two) run(s, ticks(ADD_AT_SEC));
          const r = teachVerbByPat(s, verb, `${verb}word`, { patWho: opts.patWho, patAimSec: opts.patAimSec });
          if (r.learned) secs.push(r.seconds);
          else failed++;
        }
        medians.push(median(secs));
        per.push(`${verb} ${fmt(median(secs))}`);
      }
      console.log(`  ${label}: median of the 11 actions' medians ${fmt(median(medians))} s, failed ${failed}/330 (${per.join(', ')})`);
    };
    console.log(`teaching the first critter its 11 actions (say, then pat when it does it; P4), 30 pets each:`);
    teach('alone (as P4, but started at 5 s)', { two: false });
    teach('a second critter in the room, Pat in the bar ("Pat <name>")', { two: true });
    // (The Pat over a critter shows while a word is on its mind, so no tap first: only the aim at a moving button.)
    teach('a second critter in the room, Pat over the moving critter (0.2 s more to land it)', { two: true, patWho: 0, patAimSec: 0.2 });
    teach('a second critter in the room, Pat over the moving critter (0.5 s more to land it)', { two: true, patWho: 0, patAimSec: 0.5 });
    teach('for comparison, alone, the pat 0.5 s later than P4', { two: false, patAimSec: 0.5 });
  }

  // 5. The pair left alone 20 minutes, death on (the harshness call: not tuned, measured).
  {
    const report = (label: string, g: Genome): void => {
      let deaths = 0;
      let pairsWithDeath = 0;
      let bothDied = 0;
      const of: Record<string, number> = {};
      const at: number[] = [];
      let swats = 0;
      for (const seed of SEEDS) {
        const s = pair(seed, g);
        let died = 0;
        for (let t = 0; t < ticks(20 * 60); t++) {
          for (const e of step(s)) {
            if (e.type === 'died') {
              died++;
              of[e.drive] = (of[e.drive] ?? 0) + 1;
              at.push((s.tick / TICK_HZ - ADD_AT_SEC) / 60);
            }
            if (e.type === 'effect' && (e.note === 'swatted the other critter' || e.note === 'nipped the other critter')) swats++;
          }
        }
        deaths += died;
        if (died > 0) pairsWithDeath++;
        if (died === 2) bothDied++;
      }
      console.log(
        `  ${label}: ${deaths} of 60 critters died (${pairsWithDeath}/30 pairs lost one or both, ${bothDied} both)` +
          (deaths ? `, median at ${fmt(median(at), 1)} min, earliest ${fmt(Math.min(...at), 1)} min; of ${Object.entries(of).map(([k, v]) => `${FEELINGS[k as (typeof DRIVES)[number]]} ${v}`).join(', ')}` : '') +
          `; swats and nips ${fmt(swats / 30 / 20, 2)} a minute a pair`,
      );
    };
    console.log('the pair left alone 20 minutes (death on; a newborn alone 20 minutes is in section 12):');
    report('today', defaultGenome());
    const soft = defaultGenome();
    soft.social.swatHurt = 0;
    soft.social.swatScare = 0;
    report('for comparison, swats and nips hurting and scaring nothing', soft);
    const noStranger = defaultGenome();
    noStranger.social.strangerFearPerSec = 0;
    report('for comparison, no stranger fear', noStranger);
  }
}

/**
 * R1: a bigger room with levels (11/21). `npm run measure -- r1` (about a minute). Not part of the full run. Newborns in
 * the full room, death off so all 10 minutes count, with a thing put up on the high shelf at the start (or not).
 */
function r1Pass(): void {
  const TOUCH = ['push', 'hit', 'eat', 'grab', 'carry', 'throw'];
  const MIN = 10;
  interface Up {
    touched: boolean;
    touches: number;
    firstTouchSec: number;
    climbs: number;
    upTicks: number;
    ladderTicks: number;
    knocks: number;
    platformFalls: number;
    stoopTicks: number;
    newStretchTicks: number;
  }
  const runOne = (seed: number, kind: KindName | null, opts: { ladderAway?: boolean; lit?: boolean } = {}): Up => {
    const s = createSim(seed, noDeath(), 'full');
    const me = s.critters[0];
    const cmds: Command[] = [];
    const o = kind ? s.objects.find((t) => t.kind === kind)! : null;
    if (o) cmds.push({ type: 'move', id: o.id, x: s.structure!.highShelf, onto: HIGH_SHELF });
    if (opts.ladderAway) cmds.push({ type: 'piece', piece: 'ladder', x: 240 });
    if (o && opts.lit) cmds.push({ type: 'toggle', id: o.id });
    step(s, cmds);
    const r: Up = { touched: false, touches: 0, firstTouchSec: -1, climbs: 0, upTicks: 0, ladderTicks: 0, knocks: 0, platformFalls: 0, stoopTicks: 0, newStretchTicks: 0 };
    for (let t = 0; t < ticks(MIN * 60); t++) {
      // (A touch to it while it was up there: what it looked like, and where it was, before the tick.)
      const wasUp = !!o && o.on === HIGH_SHELF;
      const looked = o ? CLASSES[o.cls] : '';
      for (const e of step(s)) {
        if (wasUp && e.type === 'effect' && TOUCH.includes(e.verb) && e.target === looked) {
          r.touches++;
          if (!r.touched) r.firstTouchSec = t / TICK_HZ;
          r.touched = true;
        }
        if (e.type === 'climbed' && e.up) r.climbs++;
        if (e.type === 'fell') {
          if (e.from) r.knocks++;
          else r.platformFalls++;
        }
      }
      if (me.pet.perch === HIGH_SHELF) r.upTicks++;
      if (me.pet.perch === LADDER) r.ladderTicks++;
      if (me.pet.perch === -1 && me.pet.up > 0) r.stoopTicks++;
      if (me.pet.x > 230) r.newStretchTicks++;
    }
    return r;
  };
  const report = (label: string, rs: Up[]): void => {
    const all = ticks(MIN * 60) * rs.length;
    const firsts = rs.filter((r) => r.touched).map((r) => r.firstTouchSec);
    console.log(
      `${label}: touched it up there ${rs.filter((r) => r.touched).length}/30 (${rs.reduce((a, r) => a + r.touches, 0)} touches; first, median ${fmt(median(firsts) / 60)} min); ` +
        `up the ladder ${fmt(rs.reduce((a, r) => a + r.climbs, 0) / rs.length / MIN, 2)} a minute (${rs.filter((r) => r.climbs > 0).length}/30 ever); on the high shelf ${fmt((100 * rs.reduce((a, r) => a + r.upTicks, 0)) / all)}% of the time, on the ladder ${fmt((100 * rs.reduce((a, r) => a + r.ladderTicks, 0)) / all, 2)}%; ` +
        `knocks ${fmt(rs.reduce((a, r) => a + r.knocks, 0) / rs.length / MIN, 3)} a minute; on the stoop ${fmt((100 * rs.reduce((a, r) => a + r.stoopTicks, 0)) / all)}%; past the old wall (x > 230) ${fmt((100 * rs.reduce((a, r) => a + r.newStretchTicks, 0)) / all)}%`,
    );
  };
  console.log(`\n== R1: a bigger room with levels (full room, 30 newborns alone ${MIN} min, death off) ==`);
  const st = createSim(1, undefined, 'full').structure!;
  console.log(`room 340 wide (was 230); stoop at ${st.stoop}, low shelf at ${st.lowShelf}, ladder at ${st.ladder}, high shelf at ${st.highShelf} (its top ${PIECE_DEFS.highShelf.height} up, climbed at ${defaultGenome().body.climbSpeed} a second); knock: sore +${defaultGenome().world.knockHurt}, scared +${defaultGenome().world.knockScare}`);
  report('the candle on the high shelf, the ladder moved away (done when: never touched)', SEEDS.map((seed) => runOne(seed, 'candle', { ladderAway: true })));
  report('the lit candle up there, the ladder moved away', SEEDS.map((seed) => runOne(seed, 'candle', { ladderAway: true, lit: true })));
  report('the candle on the high shelf, the ladder in place', SEEDS.map((seed) => runOne(seed, 'candle')));
  report('the soup on the high shelf, the ladder in place', SEEDS.map((seed) => runOne(seed, 'soup')));
  report('the ball on the high shelf, the ladder in place', SEEDS.map((seed) => runOne(seed, 'ball')));
  report('nothing up there (the room as it is)', SEEDS.map((seed) => runOne(seed, null)));
}

/**
 * H1: hot and cold (11/21). `npm run measure -- h1` (a few minutes). Not part of the full run. Newborns in the full room:
 * their temperature by the fires and away from them, how fast each feeling climbs at each end, how many hot things it
 * takes for "hot" to be about the trait, the teaching time, and how harsh being left alone is (death on), alone and in a
 * pair, with the room as it starts (torch out) and with the torch lit over the cauldron.
 */
function h1Pass(): void {
  const g0 = defaultGenome();
  const h = g0.heat;
  console.log(`\n== H1: hot and cold (full room, 30 newborns each) ==`);
  console.log(
    `defaults: room air ${h.roomAir}; comfortable from ${fmt(h.bandLow, 2)} to ${fmt(h.bandHigh, 2)}; the body goes toward the air at most ${h.bodyPerSec} a second (full speed ${h.bodyFullGap} or more away); ` +
      `exercise ${h.perEffort} an effort; food moves it (its warmth - 0.5) x ${h.foodWarms}; food's gap to the air halves every ${h.foodHalfLifeSec} s; ` +
      `heat: torch ${h.torchHeat} to ${h.torchRange} steps, cauldron ${h.cauldronHeat} to ${h.cauldronRange}, candle ${h.candleHeat} to ${h.candleRange}, bed ${h.bedHeat} to ${h.bedRange}`,
  );
  const thingIn = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;
  /** Light the torch and hang it over the cauldron (the candle is lit on the way). */
  const warmRoom = (s: SimState): void => {
    const torch = thingIn(s, 'torch');
    step(s, [{ type: 'toggle', id: torch.id }]);
    run(s, 2);
    step(s, [{ type: 'move', id: torch.id, x: s.wallSpots![1], onto: -6 }]);
    run(s, 2);
  };

  // 1. Its temperature over time: held by the lit torch (on the floor), by the lit cauldron, far from both, and roaming.
  {
    const MARKS = [1, 2, 5, 10, 20];
    const temps = (label: string, setup: (s: SimState) => void, hold: number | null, g: Genome = noDeath()): void => {
      const at = MARKS.map(() => [] as number[]);
      let hotTicks = 0;
      let coldTicks = 0;
      let all = 0;
      for (const seed of SEEDS) {
        const s = createSim(seed, g, 'full');
        setup(s);
        const me = s.critters[0];
        for (let t = 1; t <= ticks(MARKS[MARKS.length - 1] * 60); t++) {
          if (hold !== null) me.pet.x = hold;
          step(s);
          if (me.pet.temp > h.bandHigh) hotTicks++;
          if (me.pet.temp < h.bandLow) coldTicks++;
          all++;
          const m = MARKS.indexOf(t / ticks(60));
          if (m >= 0) at[m].push(me.pet.temp);
        }
      }
      console.log(
        `  ${label}: ${MARKS.map((m, i) => `${m} min ${fmt(mean(at[i]), 3)} [${fmt(Math.min(...at[i]), 3)}-${fmt(Math.max(...at[i]), 3)}]`).join(', ')}; hot ${fmt((100 * hotTicks) / all)}% of the time, cold ${fmt((100 * coldTicks) / all)}%`,
      );
    };
    console.log('its temperature (mean of 30 [lowest-highest]), death off:');
    temps('held by the lit torch, on the floor at 40', (s) => {
      const torch = thingIn(s, 'torch');
      step(s, [{ type: 'toggle', id: torch.id }]);
      step(s, [{ type: 'move', id: torch.id, x: 40 }]);
    }, 40);
    temps('held by the lit cauldron (the torch over it)', warmRoom, 244);
    temps('held far from both (at 40), the torch over the cauldron', warmRoom, 40);
    temps('roaming, the torch over the cauldron', warmRoom, null);
    temps('roaming, the room as it starts (torch out)', () => {}, null);
    const lazy = noDeath();
    lazy.heat.perEffort = 0;
    temps('roaming, the room as it starts, no exercise heat (for comparison)', () => {}, null, lazy);
    const air = (s: SimState, x: number, up = 0): string => fmt(airAt(s, g0, x, up), 3);
    const s = createSim(1, undefined, 'full');
    warmRoom(s);
    console.log(`  the air, the torch over the cauldron: at the cauldron (244) ${air(s, 244)}, 10 steps off ${air(s, 234)}, 25 off ${air(s, 219)}, on the high shelf (322) ${air(s, 322, PIECE_DEFS.highShelf.height)}, at the candle (167) ${air(s, 167)}, the bed (14) ${air(s, 14)}`);
  }

  // 2. How fast each feeling climbs by itself at each end (Rob's table), and in play: held at the cold end, the middle and
  // the hot end for 10 minutes, death off, a second at a time.
  {
    console.log("how many times as fast each feeling climbs by itself (Rob's table: x1 in the middle third):");
    for (const t of [0, 1 / 6, 1 / 3, 0.5, 2 / 3, 5 / 6, 1]) console.log(`  at ${fmt(t, 2)}: ${DRIVES.map((d) => `${FEELINGS[d]} x${fmt(climbTimes(g0, t, d), 2)}`).join(', ')}`);
    const rates = (temp: number): number[] => {
      const up = DRIVES.map(() => 0);
      for (const seed of SEEDS) {
        const s = createSim(seed, noDeath(), 'full');
        const me = s.critters[0];
        let last = [...me.chem.drives];
        for (let sec = 0; sec < 600; sec++) {
          for (let k = 0; k < TICK_HZ; k++) {
            me.pet.temp = temp;
            step(s);
          }
          me.chem.drives.forEach((v, d) => {
            if (v > last[d]) up[d] += v - last[d];
          });
          last = [...me.chem.drives];
        }
      }
      return up.map((u) => u / SEEDS.length / 600);
    };
    const mid = rates(0.5);
    for (const [label, temp] of [['the cold end (0)', 0], ['the middle (0.5)', 0.5], ['the hot end (1)', 1]] as const) {
      const r = temp === 0.5 ? mid : rates(temp);
      console.log(`  in play, held at ${label}, climbing a second: ${DRIVES.map((d, i) => `${FEELINGS[d]} ${r[i].toFixed(4)}${temp === 0.5 ? '' : ` (x${fmt(r[i] / Math.max(1e-9, mid[i]), 2)})`}`).join(', ')}`);
    }
  }

  // 3. Traits (TR2, TR4): how many goes at different hot things before "hot" is about the trait; only at the soup; tapped.
  {
    const HOTS = ['soup', 'lit torch', 'lit candle', 'lit cauldron'] as const;
    const goes: number[] = [];
    let never = 0;
    const firstAfter: Record<string, number> = {};
    for (const seed of SEEDS) {
      const s = createSim(seed, noDeath(), 'full');
      run(s, 50);
      lightEverything(s);
      let n = 0;
      while (n < 12 && meaningNow(s, 'hot').meaning !== 'trait:hot') sayAt(s, HOTS[n++ % HOTS.length], 'hot');
      if (meaningNow(s, 'hot').meaning === 'trait:hot') {
        goes.push(n);
        const kinds = new Set(Array.from({ length: n }, (_, i) => HOTS[i % HOTS.length])).size;
        firstAfter[kinds] = (firstAfter[kinds] ?? 0) + 1;
      } else never++;
    }
    console.log(
      `"hot" said at the soup, the lit torch, the lit candle and the lit cauldron in turn (one go = tap it, say, pat): about the trait after median ${median(goes)} goes (range ${range(goes)}), never in 12: ${never}/30; ` +
        `how many different hot things it took: ${Object.entries(firstAfter).map(([k, v]) => `${k}: ${v}`).join(', ')}`,
    );
    let soupStays = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, noDeath(), 'full');
      run(s, 50);
      lightEverything(s);
      for (let i = 0; i < 6; i++) sayAt(s, 'soup', 'hot');
      if (meaningNow(s, 'hot').meaning === 'noun:soup') soupStays++;
    }
    console.log(`"hot" said only at the hot soup, 6 goes: it means the soup ${soupStays}/30`);
    // (Its name first: tapped and told a word before it has a name, the word is its name.)
    const tapGoes: number[] = [];
    let tapNever = 0;
    let named = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, noDeath(), 'full');
      run(s, 50);
      if (teachNameByTap(s, 'mo').learned) named++;
      const me = s.critters[0];
      let n = 0;
      while (n < 6 && meaningNow(s, 'hot').meaning !== 'body:feeling hot') {
        n++;
        me.chem.drives.fill(0.1);
        me.pet.temp = 0.92;
        step(s, [{ type: 'select', who: 0 }]);
        run(s, 3);
        typeAndSay(s, 'hot');
        run(s, 10);
        step(s, [{ type: 'pat' }]);
        run(s, 20);
      }
      if (meaningNow(s, 'hot').meaning === 'body:feeling hot') tapGoes.push(n);
      else tapNever++;
    }
    console.log(`its name taught first (${named}/30 learned it); then hot itself (0.92) and calm, tapped, "hot", pat: about its own body after median ${tapGoes.length ? median(tapGoes) : 'n/a'} goes (range ${tapGoes.length ? range(tapGoes) : 'n/a'}), never in 6: ${tapNever}/30`);
  }

  // 4. Teaching time (P4's 11 actions, say then pat), alone, the room as it starts and warmed.
  {
    const verbs = VERBS.filter((v) => !['wait', 'sleep', 'wake up', 'climb', 'descend', 'throw'].includes(v)) as VerbName[];
    const teach = (label: string, warm: boolean): void => {
      const medians: number[] = [];
      let failed = 0;
      for (const verb of verbs) {
        const secs: number[] = [];
        for (const seed of SEEDS) {
          const s = createSim(seed, undefined, 'full');
          run(s, ticks(5));
          // (After landing, 11/22: then 30 s, the pot heated. Moving the torch where it can see shows it, like pointing,
          // so a word said straight after was about the torch: 187 of 330 failed on main, 330 with the lights' wider sight.)
          if (warm) {
            warmRoom(s);
            run(s, ticks(30));
          }
          const r = teachVerbByPat(s, verb, `${verb}word`);
          if (r.learned) secs.push(r.seconds);
          else failed++;
        }
        medians.push(median(secs));
      }
      console.log(`  ${label}: median of the 11 actions' medians ${fmt(median(medians))} s (target 9.5), failed ${failed}/330`);
    };
    console.log('teaching its 11 actions (as C1, alone, started at 5 s):');
    teach('the room as it starts', false);
    teach('the torch lit over the cauldron', true);
  }

  // 5. Harshness, death on: a newborn alone 20 minutes, and a pair (the second at 5 s). Measured, not tuned.
  {
    const deaths = (label: string, two: boolean, warm: boolean): void => {
      let died = 0;
      const of: Record<string, number> = {};
      const at: number[] = [];
      for (const seed of SEEDS) {
        const s = createSim(seed, undefined, 'full');
        if (two) {
          run(s, ticks(5));
          addCritter(s);
        }
        if (warm) warmRoom(s);
        for (let t = 0; t < ticks(20 * 60) && s.critters.some((c) => !c.pet.dead); t++) {
          for (const e of step(s)) {
            if (e.type !== 'died') continue;
            died++;
            of[e.drive] = (of[e.drive] ?? 0) + 1;
            at.push(s.tick / TICK_HZ / 60);
          }
        }
      }
      console.log(
        `  ${label}: died ${died}/${two ? 60 : 30}` +
          (died ? ` (median at ${fmt(median(at), 1)} min, earliest ${fmt(Math.min(...at), 1)} min; of ${Object.entries(of).map(([k, v]) => `${FEELINGS[k as (typeof DRIVES)[number]]} ${v}`).join(', ')})` : ''),
      );
    };
    console.log('left alone 20 minutes, death on:');
    deaths('a newborn alone, the room as it starts', false, false);
    deaths('a newborn alone, the torch lit over the cauldron', false, true);
    deaths('a pair, the room as it starts', true, false);
    deaths('a pair, the torch lit over the cauldron', true, true);
  }
}

/** `npm run measure -- ninth` (or `-- comfort`, `-- teach`, `-- tenth`, `-- hand`, `-- balance`, `-- c1`, `-- r1`, `-- faces`, `-- c3b`, `-- c3c`) runs only that section. */
const onlySection = (globalThis as { process?: { argv?: string[] } }).process?.argv?.[2];
if (onlySection === 'comfort') comfort();
else if (onlySection === 'teach') teachingInFullRoom();
else if (onlySection === 'tenth') tenthPass();
else if (onlySection === 'hand') hand();
else if (onlySection === 'eleventh') eleventhPass();
else if (onlySection === 'twelfth') twelfthPass((globalThis as { process?: { argv?: string[] } }).process?.argv?.[3]);
else if (onlySection === 'balance') {
  const args = (globalThis as { process?: { argv?: string[] } }).process?.argv?.slice(3) ?? [];
  const brief = args.includes('--brief');
  const write = args.includes('--write');
  if (args.includes('all')) {
    const rows: string[] = [];
    for (const [room, pair] of [['hearth', false], ['hearth', true], ['full', false], ['full', true], ['roam', false], ['roam', true]] as const) {
      rows.push(measuredBalance(room, pair, brief, write));
    }
    if (brief) console.log(rows.join('\n'));
  } else {
    const line = measuredBalance(args.includes('hearth') ? 'hearth' : args.includes('roam') ? 'roam' : 'full', args.includes('pair'), brief, write);
    if (brief) console.log(line);
  }
}
else if (onlySection === 'c1') c1Pass();
else if (onlySection === 'r1') r1Pass();
else if (onlySection === 'h1') h1Pass();
else if (onlySection === 'h2') h2Pass();
else if (onlySection === 'h2b') h2bPass();
else if (onlySection === 'h3') h3Pass();
else if (onlySection === 'wl') await wlPass();
else if (onlySection === 'faces') facesPass();
else if (onlySection === 'c3b') c3bPass();
else if (onlySection === 'c3c') c3cPass();
else if (onlySection === 'ninth') {
  candleAndJack();
  comfort();
} else {
leftAlone();
shaping();
console.log('\n== Repetitions to learn a word ==');
for (const t of [0.5, 1, 2]) nounReps(t);
namesWithPat();
console.log('-- actions, the old way: type the word each time it does the thing, never pat --');
for (const verb of ['push', 'eat', 'jump', 'hit', 'come'] as const) {
  verbReps(verb, true, 1);
}
console.log('-- actions, the new way: say the word, pat when it does it --');
for (const verb of ['push', 'eat', 'rest', 'jump', 'look', 'hit', 'come', 'leave'] as const) verbByPat(verb);
verbReps('push', false, 1);
verbReps('push', true, 2);
obedience();
fiveMinuteSession();
health();
feelingsAndYelps();
eighthPass();
candleAndJack();
comfort();
teachingInFullRoom();
tenthPass();
hand();
eleventhPass();
twelfthPass();
}
void strengthOf;
void typeAndSay;
void knows;

/**
 * H2a: food and water from somewhere (11/21). `npm run measure -- h2` (a few minutes). Not part of the full run. Newborns
 * in the full room: B4's question (does a hungry one learn to press the bread box and then eat, alone, and when taught
 * "push box" then "eat bread"?), one loaf and two critters, the fountain watched and filling the urn, teaching time (P4),
 * and the harshness call (left alone 20 minutes, one and a pair). Reported, not tuned.
 */
function h2Pass(): void {
  const HUNGER = DRIVES.indexOf('hunger');
  const BOX = CLASSES.indexOf('bread box');
  const FOOD = CLASSES.indexOf('food');
  const FOUNTAIN = CLASSES.indexOf('fountain');
  /** The loaf eaten up (none out), so the box is ready: a press gives one. */
  const noLoaf = (s: SimState): void => {
    const loaf = s.objects.find((o) => o.kind === 'bread')!;
    for (const c of s.critters) if (c.pet.holding === loaf.id) c.pet.holding = -1;
    loaf.present = false;
    loaf.state = 'whole';
    step(s);
  };
  const hungry = (s: SimState, level = 0.6): void => {
    for (const c of s.critters) c.chem.drives[HUNGER] = level;
  };
  console.log('\n== H2a: food and water from somewhere (full room, 30 pets) ==');
  const w = defaultGenome().world;
  console.log(
    `defaults: a loaf is 3 bites of ${w.breadBiteFill} hunger (the apple was 0.45), each easing tiredness ${w.breadBiteRest}; ` +
      `the box's press pays ${w.breadboxFun} boredom; the fountain fills the urn within ${w.fountainFillRange} steps in ${w.fountainFillSec} s, ` +
      `its look eases boredom ${w.fountainLookPerSec}, its sound (within ${w.fountainSoundRange}) tires ${w.fountainDrowsyPerSec} a second; the icebox holds ${w.iceboxHolds}`,
  );

  // 1. B4's question, without you: a hungry newborn, no loaf out, 10 minutes alone (death off).
  interface Presses {
    gave: number;
    clunks: number;
    /** Presses that gave a loaf and were followed by its first bite within 30 s. */
    thenAte: number;
    early: number;
    late: number;
    /** Presses made while hunger was 0.5 or more. */
    whenHungry: number;
    bites: number;
    disappointed: number;
    firstGaveSec: number;
    /** Share of the time its hunger was low (above `low.above`). */
    hungryShare: number;
  }
  const watchPresses = (s: SimState, sec: number, who = 0): Presses => {
    const r: Presses = { gave: 0, clunks: 0, thenAte: 0, early: 0, late: 0, whenHungry: 0, bites: 0, disappointed: 0, firstGaveSec: -1, hungryShare: 0 };
    const start = s.tick;
    let gaveAt = -1;
    for (let t = 0; t < ticks(sec); t++) {
      for (const e of step(s)) {
        if (e.who !== undefined && e.who !== s.critters[who].id) continue;
        if (e.type === 'pressed' && e.by === 'it') {
          if (e.gave) {
            r.gave++;
            gaveAt = s.tick;
            if (r.firstGaveSec < 0) r.firstGaveSec = (s.tick - start) / TICK_HZ;
          } else r.clunks++;
          if (s.tick - start < ticks(sec / 2)) r.early++;
          else r.late++;
          if (s.critters[who].chem.drives[HUNGER] >= 0.5) r.whenHungry++;
        }
        if (e.type === 'effect' && e.verb === 'eat' && e.target === 'food') {
          r.bites++;
          if (gaveAt >= 0 && s.tick - gaveAt <= ticks(30)) r.thenAte++;
          gaveAt = -1;
        }
        if (e.type === 'disappointed' && e.target === 'bread box') r.disappointed++;
      }
      if (s.critters[who].chem.drives[HUNGER] > s.critters[who].genome.low.above) r.hungryShare += 1 / ticks(sec);
    }
    return r;
  };
  const pressReport = (label: string, rs: Presses[], sec: number): void => {
    const sum = (f: (r: Presses) => number): number => rs.reduce((a, r) => a + f(r), 0);
    const pressed = rs.filter((r) => r.gave > 0).length;
    const firsts = rs.filter((r) => r.firstGaveSec >= 0).map((r) => r.firstGaveSec);
    console.log(
      `  ${label}: ${pressed}/30 pressed the box and got a loaf (first at median ${fmt(median(firsts))} s); loaves got ${fmt(sum((r) => r.gave) / 30, 2)} a pet, clunks ${fmt(sum((r) => r.clunks) / 30, 2)}; ` +
        `presses a minute ${fmt(sum((r) => r.early) / 30 / (sec / 120), 2)} in the first half, ${fmt(sum((r) => r.late) / 30 / (sec / 120), 2)} in the second; ` +
        `${fmt((100 * sum((r) => r.whenHungry)) / Math.max(1, sum((r) => r.early + r.late)), 0)}% of presses while hungry (0.5 or more); ` +
        `a loaf it got out, then eaten within 30 s: ${sum((r) => r.thenAte)} of ${sum((r) => r.gave)}; bites ${fmt(sum((r) => r.bites) / 30, 2)} a pet; disappointed by the box ${fmt(sum((r) => r.disappointed) / 30, 2)} a pet; hungry (low) ${fmt((100 * sum((r) => r.hungryShare)) / 30, 0)}% of the time`,
    );
  };
  console.log("B4's question: does a hungry newborn learn to press the bread box and then eat? (death off, no loaf out at the start)");
  const untaught: Presses[] = [];
  const untaughtLate: Presses[] = [];
  for (const seed of SEEDS) {
    const s = createSim(seed, noDeath(), 'full');
    run(s, ticks(5));
    noLoaf(s);
    hungry(s);
    untaught.push(watchPresses(s, 300));
    untaughtLate.push(watchPresses(s, 300));
  }
  pressReport('alone, minutes 0 to 5', untaught, 300);
  pressReport('alone, minutes 5 to 10', untaughtLate, 300);

  // 1b. Taught: "bread", "eat", "box" and "push", then five rounds of "push box" (pat when the loaf comes out) and "eat
  // bread" (pat at the first bite), each time hungry with no loaf out. Then left alone 5 minutes, hungry, no loaf out.
  const rounds: { pushed: number; ate: number }[] = Array.from({ length: 5 }, () => ({ pushed: 0, ate: 0 }));
  let wordsKnown = 0;
  const taughtAfter: Presses[] = [];
  for (const seed of SEEDS) {
    const s = createSim(seed, noDeath(), 'full');
    run(s, ticks(5));
    teachNoun(s, 'food', 'bread', { pat: true });
    hungry(s, 0.5);
    teachVerbByPat(s, 'eat', 'eat');
    noLoaf(s);
    teachNoun(s, 'bread box', 'box', { pat: true });
    teachVerbByPat(s, 'push', 'push');
    if (knows(s, 'bread', 'noun', 'food') && knows(s, 'eat', 'verb', 'eat') && knows(s, 'box', 'noun', 'bread box') && knows(s, 'push', 'verb', 'push')) wordsKnown++;
    for (let i = 0; i < 5; i++) {
      noLoaf(s);
      hungry(s);
      const ev = typeAndSay(s, 'push box');
      const out = runUntil(s, () => ev.some((e) => e.type === 'pressed' && e.by === 'it' && e.gave) || s.objects.some((o) => o.kind === 'bread' && o.present), ticks(15), ev);
      if (out && ev.some((e) => e.type === 'pressed' && e.by === 'it' && e.gave)) {
        rounds[i].pushed++;
        run(s, ticks(NOTICE_SEC));
        step(s, [{ type: 'pat' }]);
        const ev2 = typeAndSay(s, 'eat bread');
        if (runUntil(s, () => ev2.some((e) => e.type === 'effect' && e.verb === 'eat' && e.target === 'food'), ticks(15), ev2)) {
          rounds[i].ate++;
          step(s, [{ type: 'pat' }]);
        }
      }
      run(s, ticks(10));
    }
    noLoaf(s);
    hungry(s);
    taughtAfter.push(watchPresses(s, 300));
  }
  console.log(`  taught (all four words known in ${wordsKnown}/30), then "push box" and "eat bread", five rounds: ` + rounds.map((r, i) => `round ${i + 1}: pressed ${r.pushed}/30, ate ${r.ate}/30`).join('; '));
  pressReport('taught, then alone 5 minutes, hungry, no loaf out', taughtAfter, 300);

  // 2. One loaf and two critters: both hungry, no loaf out; you press the box once; then 10 minutes alone together.
  {
    let bothAte = 0;
    let oneAte = 0;
    let noneAte = 0;
    let clunks = 0;
    let presses = 0;
    let disappointed = 0;
    let swats = 0;
    const firstShare: number[] = [];
    for (const seed of SEEDS) {
      const s = createSim(seed, noDeath(), 'full');
      run(s, ticks(5));
      addCritter(s);
      noLoaf(s);
      hungry(s);
      const box = s.objects.find((o) => o.kind === 'breadbox')!;
      step(s, [{ type: 'toggle', id: box.id }]);
      const bites = [0, 0];
      for (let t = 0; t < ticks(600); t++) {
        for (const e of step(s)) {
          const i = s.critters.findIndex((c) => c.id === e.who);
          if (e.type === 'effect' && e.verb === 'eat' && e.target === 'food' && i >= 0) bites[i]++;
          if (e.type === 'pressed' && e.by === 'it') {
            presses++;
            if (!e.gave) clunks++;
          }
          if (e.type === 'disappointed' && e.target === 'bread box') disappointed++;
          if (e.type === 'effect' && (e.note === 'swatted the other critter' || e.note === 'nipped the other critter')) swats++;
        }
      }
      if (bites[0] > 0 && bites[1] > 0) bothAte++;
      else if (bites[0] + bites[1] > 0) oneAte++;
      else noneAte++;
      if (bites[0] + bites[1] > 0) firstShare.push(Math.max(...bites) / (bites[0] + bites[1]));
    }
    console.log(
      `one loaf, two critters (both hungry, no loaf out, you press the box once, then 10 minutes alone together, death off): both ate ${bothAte}/30 pairs, one only ${oneAte}, neither ${noneAte}; ` +
        `the one that ate more had ${fmt(100 * mean(firstShare), 0)}% of the bites; presses by them ${fmt(presses / 30, 2)} a pair (${fmt(clunks / 30, 2)} clunks), disappointed by the box ${fmt(disappointed / 30, 2)} a pair, swats and nips ${fmt(swats / 30 / 10, 2)} a minute a pair`,
    );
  }

  // 3. The fountain: how much it is watched, alone 10 minutes (death off), and the urn filling by it.
  {
    const share: number[] = [];
    const looksEarly: number[] = [];
    const looksLate: number[] = [];
    const nearShare: number[] = [];
    for (const seed of SEEDS) {
      const s = createSim(seed, noDeath(), 'full');
      const fountain = s.objects.find((o) => o.kind === 'fountain')!;
      let on = 0;
      let near = 0;
      let early = 0;
      let late = 0;
      for (let t = 0; t < ticks(600); t++) {
        for (const e of step(s)) {
          if (e.type === 'decided' && e.verb === 'look' && e.target === 'fountain') {
            if (t < ticks(120)) early++;
            else if (t >= ticks(480)) late++;
          }
        }
        if (s.critters[0].pet.attention === FOUNTAIN) on++;
        if (Math.abs(s.critters[0].pet.x - fountain.x) <= w.fountainSoundRange) near++;
      }
      share.push(on / ticks(600));
      nearShare.push(near / ticks(600));
      looksEarly.push(early / 2);
      looksLate.push(late / 2);
    }
    console.log(
      `the fountain, alone 10 minutes: its eyes on it ${fmt(100 * mean(share), 1)}% of the time (range ${range(share.map((x) => Math.round(100 * x)))}%), within earshot ${fmt(100 * mean(nearShare), 0)}%; ` +
        `it looks at it ${fmt(mean(looksEarly), 2)} times a minute in minutes 0-2, ${fmt(mean(looksLate), 2)} in minutes 8-10`,
    );
    const fillSec: number[] = [];
    let notFull = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, noDeath(), 'full');
      run(s, ticks(5));
      const urn = s.objects.find((o) => o.kind === 'urn')!;
      const fountain = s.objects.find((o) => o.kind === 'fountain')!;
      s.urn.drinks = 0;
      urn.state = 'empty';
      step(s, [{ type: 'move', id: urn.id, x: fountain.x - 8 }]);
      const start = s.tick;
      const ev: SimEvent[] = [];
      if (runUntil(s, () => ev.some((e) => e.type === 'urnFilled'), ticks(60), ev)) fillSec.push((s.tick - start) / TICK_HZ);
      else notFull++;
    }
    console.log(`the empty urn put by the fountain: full in median ${fmt(median(fillSec))} s (range ${range(fillSec)}), not full within 60 s ${notFull}/30 (it was carried off)`);
  }

  // 4. Teaching time, P4 (as the ninth pass's "teaching actions in the full room"): the target is 9.5 s.
  {
    // (The same 11 as C1a's "alone (as P4, but started at 5 s)", 9.5 s before H2a.)
    const verbs = VERBS.filter((v) => !['wait', 'sleep', 'wake up', 'climb', 'descend', 'throw'].includes(v)) as VerbName[];
    const medians: number[] = [];
    let failed = 0;
    const per: string[] = [];
    for (const verb of verbs) {
      const secs: number[] = [];
      for (const seed of SEEDS) {
        const s = createSim(seed, undefined, 'full');
        run(s, ticks(5));
        const r = teachVerbByPat(s, verb, `${verb}word`);
        if (r.learned) secs.push(r.seconds);
        else failed++;
      }
      medians.push(median(secs));
      per.push(`${verb} ${fmt(median(secs))}`);
    }
    console.log(`teaching time (P4: say, then pat when it does it; 11 actions, 30 pets each): median of the medians ${fmt(median(medians))} s, failed ${failed}/330 (${per.join(', ')})`);
  }

  // 5. The harshness call: left alone 20 minutes, death on. Reported, not tuned. (Before H2a, the same loop: one alone
  // 22/30, of lonely 6, scared 3, bored 7, hungry 2, tired 4; a pair 42 of 60, of hungry 23.)
  const alone20 = (label: string, pressBox: boolean): void => {
    const of: Record<string, number> = {};
    const at: number[] = [];
    let deaths = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, undefined, 'full');
      const box = s.objects.find((o) => o.kind === 'breadbox')!;
      for (let t = 0; t < ticks(1200) && !s.critters[0].pet.dead; t++) {
        // (For comparison: you press the bread box whenever no loaf is out, and nothing else.)
        const out = pressBox && box.state === 'ready' && t % ticks(5) === 0 ? [{ type: 'toggle', id: box.id } as Command] : [];
        for (const e of step(s, out)) {
          if (e.type === 'died') {
            deaths++;
            of[e.drive] = (of[e.drive] ?? 0) + 1;
            at.push(s.tick / TICK_HZ / 60);
          }
        }
      }
    }
    console.log(`harshness: ${label}: died ${deaths}/30` + (deaths ? ` (median at ${fmt(median(at))} min, earliest ${fmt(Math.min(...at))} min; of ${causes(of)})` : ''));
  };
  const causes = (o: Record<string, number>): string => Object.entries(o).map(([k, v]) => `${FEELINGS[k as (typeof DRIVES)[number]]} ${v}`).join(', ');
  alone20('a newborn alone 20 minutes', false);
  alone20('for comparison, alone but for you pressing the bread box whenever no loaf is out (within 5 s)', true);
  {
    const of2: Record<string, number> = {};
    const at2: number[] = [];
    let deaths2 = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, undefined, 'full');
      run(s, ticks(5));
      addCritter(s);
      for (let t = 0; t < ticks(1200); t++) {
        for (const e of step(s)) {
          if (e.type === 'died') {
            deaths2++;
            of2[e.drive] = (of2[e.drive] ?? 0) + 1;
            at2.push((s.tick / TICK_HZ - 5) / 60);
          }
        }
      }
    }
    console.log(`harshness: a pair alone 20 minutes: ${deaths2} of 60 died` + (deaths2 ? ` (median at ${fmt(median(at2))} min, earliest ${fmt(Math.min(...at2))} min; of ${causes(of2)})` : ''));
  }
  void BOX;
  void FOOD;
}

/**
 * H2b: the plant's fruit, overripe fruit and fever, and hot or cold water (11/21). `npm run measure -- h2b` (a few
 * minutes). Not part of the full run. Newborns in the full room, 30 each: how often the plant fruits and a newborn eats
 * overripe fruit, the fevers one alone gets, how long a fever lasts (with and without rest, and by a fire), whether
 * teaching "no" for the overripe fruit works, the word "sick", the urn by the lit cauldron, teaching time (P4) and the
 * harshness call (left alone 20 minutes, one and a pair). Reported, not tuned.
 */
function h2bPass(): void {
  const g0 = defaultGenome();
  const w = g0.world;
  const f = g0.sick.fever;
  const HUNGER = DRIVES.indexOf('hunger');
  const PAIN = DRIVES.indexOf('pain');
  const TIRED = DRIVES.indexOf('tiredness');
  console.log('\n== H2b: fruit, fever and water (full room, 30 pets) ==');
  console.log(
    `defaults: after the flower a fruit in ${w.fruitStageSec[0]} s, a second ${w.fruitStageSec[1]} s later, they fall ${w.fruitStageSec[2]} and ${w.fruitStageSec[3]} s after that, a bud again ${w.fruitStageSec[4]} s later; ` +
      `ripe ${w.fruitRipeSec} s (fills ${w.fruitFill}), overripe ${w.fruitRotSec} s (fills ${w.overripeFill}, smells ${w.overripeSmell}, a fever); ` +
      `fever ${f.lastsSec} s of its clock (rest x${f.restTimes}, by a fire x${f.byFireTimes}), warms ${f.warmShare} of the way to hot at ${f.warmPerSec}/s, sore and tired climb x${f.climbs.pain}, aches ${f.aches}/s, walks x${f.walk}`,
  );
  const fruitOf = (s: SimState) => s.objects.filter((o) => o.kind === 'fruit');
  const setFruit = (s: SimState, o: SimState['objects'][number], x: number, overripe: boolean): void => {
    o.present = true;
    o.x = x;
    o.homeX = x;
    o.vx = 0;
    o.on = -1;
    o.fellAt = s.tick - ticks(overripe ? w.fruitRipeSec + 30 : 0);
    o.state = overripe ? 'overripe' : 'ripe';
    o.cls = CLASSES.indexOf(overripe ? 'overripe fruit' : 'fruit');
  };

  // 1. How often the plant fruits, and how often a newborn eats overripe fruit: alone, death off. As it starts (the plant
  // a sprout, about 16 minutes from its flower), and with the plant in flower from the start.
  const fruitRun = (label: string, minutes: number, flowering: boolean): void => {
    let fell = 0;
    let ripeEaten = 0;
    let overEaten = 0;
    let gone = 0;
    let fevers = 0;
    let petsSick = 0;
    let feverSec = 0;
    const firstFall: number[] = [];
    for (const seed of SEEDS) {
      const s = createSim(seed, noDeath(), 'full');
      if (flowering) {
        const plant = s.objects.find((o) => o.kind === 'plant')!;
        plant.state = 'flower';
        plant.cls = CLASSES.indexOf('plant in flower');
      }
      let sick = false;
      let first = -1;
      for (let t = 0; t < ticks(60 * minutes); t++) {
        for (const e of step(s)) {
          if (e.type === 'fruit' && e.what === 'fell') {
            fell++;
            if (first < 0) first = s.tick / TICK_HZ / 60;
          }
          if (e.type === 'fruit' && e.what === 'gone') gone++;
          if (e.type === 'effect' && e.note === 'ate the fruit') ripeEaten++;
          if (e.type === 'effect' && e.note === 'ate the overripe fruit') overEaten++;
          if (e.type === 'sick' && e.on) {
            fevers++;
            sick = true;
          }
        }
        if (s.critters[0].pet.fever > 0) feverSec += 1 / TICK_HZ;
      }
      if (first >= 0) firstFall.push(first);
      if (sick) petsSick++;
    }
    console.log(
      `  ${label}: fruit fell ${fmt(fell / 30, 2)} a pet (the first at median ${fmt(median(firstFall))} min); eaten ripe ${fmt(ripeEaten / 30, 2)}, overripe ${fmt(overEaten / 30, 2)}, left until gone ${fmt(gone / 30, 2)} a pet; ` +
        `fevers ${fevers} in all (${petsSick}/30 pets had one), feverish ${fmt((100 * feverSec) / 30 / (60 * minutes), 1)}% of the time`,
    );
  };
  console.log('how often the plant fruits, and how often a newborn eats overripe fruit (alone, death off):');
  fruitRun('the room as it starts, 20 minutes (the harshness test length)', 20, false);
  fruitRun('the room as it starts, 40 minutes', 40, false);
  fruitRun('the plant in flower at the start, 20 minutes', 20, true);

  // 2. How long a fever lasts: caught at 5 s, death off. Free to roam; kept resting (asleep) the while; by the lit torch.
  {
    const lasts = (how: 'roaming' | 'resting' | 'by the fire'): void => {
      const secs: number[] = [];
      const peak: number[] = [];
      const sore: number[] = [];
      const tired: number[] = [];
      const soreWell: number[] = [];
      const tiredWell: number[] = [];
      for (const seed of SEEDS) {
        for (const ill of [true, false]) {
          const s = createSim(seed, noDeath(), 'full');
          run(s, ticks(5));
          const me = s.critters[0];
          const torch = s.objects.find((o) => o.kind === 'torch')!;
          if (how === 'by the fire') {
            step(s, [{ type: 'move', id: torch.id, x: 60 }]);
            step(s, [{ type: 'toggle', id: torch.id }]);
          }
          if (ill) me.pet.fever = f.lastsSec;
          const start = s.tick;
          let top = me.pet.temp;
          // (The well one runs as long as the fever lasted for the ill one of the same seed.)
          const length = ill ? ticks(600) : Math.round((secs[secs.length - 1] ?? f.lastsSec) * TICK_HZ);
          for (let t = 0; t < length; t++) {
            if (how === 'resting') me.pet.asleep = true;
            if (how === 'by the fire') me.pet.x = 62;
            step(s);
            top = Math.max(top, me.pet.temp);
            if (ill && me.pet.fever <= 0) break;
          }
          if (ill) {
            secs.push((s.tick - start) / TICK_HZ);
            peak.push(top);
            sore.push(me.chem.drives[PAIN]);
            tired.push(me.chem.drives[TIRED]);
          } else {
            soreWell.push(me.chem.drives[PAIN]);
            tiredWell.push(me.chem.drives[TIRED]);
          }
        }
      }
      console.log(
        `  ${how}: lasts median ${fmt(median(secs))} s (range ${range(secs)}); its temperature peaks at ${fmt(mean(peak), 2)}; as it ends, sore ${fmt(mean(sore), 2)} and tired ${fmt(mean(tired), 2)} (a well one the same time, the same way: sore ${fmt(mean(soreWell), 2)}, tired ${fmt(mean(tiredWell), 2)})`,
      );
    };
    console.log('how long a fever lasts (caught at 5 s, death off):');
    lasts('roaming');
    lasts('resting');
    lasts('by the fire');
  }

  // 3. Teaching "no" for the overripe fruit. An overripe fruit by the plant and a ripe one the other side, each put back
  // 20 s after it is eaten; hungry every minute; 10 minutes, death off. Never told; Scold pressed at each bite of the
  // overripe one; "no rotten" said (with "rotten" taught for the overripe fruit and "no" for its hurt cry first).
  {
    const MIN = 10;
    const trial = (seed: number, answer: 'none' | 'scold' | 'no rotten') => {
      const s = createSim(seed, noDeath(), 'full');
      run(s, ticks(5));
      const [over, ripe] = fruitOf(s);
      const plant = s.objects.find((o) => o.kind === 'plant')!;
      const me = s.critters[0];
      setFruit(s, over, plant.x + 8, true);
      setFruit(s, ripe, plant.x - 8, false);
      me.pet.x = plant.x;
      let taught = true;
      if (answer === 'no rotten') {
        taught = teachNoun(s, 'overripe fruit', 'rotten', { pat: true }).learned;
        let paired = false;
        for (let n = 1; n <= 8 && !paired; n++) {
          runUntil(s, () => s.tick >= me.pet.yelpReadyAt, ticks(40));
          const ev = provokeYelp(s, 'hurt');
          if (!ev.some((e) => e.type === 'yelped' && e.kind === 'hurt')) continue;
          typeAndSay(s, 'no');
          paired = knows(s, 'no', 'yelp', 'hurt');
          run(s, ticks(1));
        }
        taught = taught && paired;
        // (Teaching may have let them be eaten or carried off: both back by the plant to start.)
        setFruit(s, over, plant.x + 8, true);
        setFruit(s, ripe, plant.x - 8, false);
        for (const c of s.critters) c.pet.holding = -1;
      }
      const overByMin = new Array(MIN).fill(0);
      const ripeByMin = new Array(MIN).fill(0);
      let fevers = 0;
      const back: { o: typeof over; at: number; overripe: boolean; x: number }[] = [];
      const plan = new Map<number, Command[]>();
      for (let t = 0; t < ticks(60 * MIN); t++) {
        if (t % ticks(60) === 0) me.chem.drives[HUNGER] = Math.max(me.chem.drives[HUNGER], 0.6);
        // (Kept as they are: the overripe one doesn't go, the ripe one doesn't turn.)
        if (typeof over.fellAt === 'number') over.fellAt = s.tick - ticks(w.fruitRipeSec + 30);
        if (typeof ripe.fellAt === 'number') ripe.fellAt = s.tick;
        for (const b of back.filter((x) => x.at === t)) if (!b.o.present && s.critters.every((c) => c.pet.holding !== b.o.id)) setFruit(s, b.o, b.x, b.overripe);
        const cmds = plan.get(t) ?? [];
        plan.delete(t);
        for (const e of step(s, cmds)) {
          const m = Math.floor(t / ticks(60));
          if (e.type === 'sick' && e.on) fevers++;
          if (e.type !== 'effect') continue;
          if (e.note === 'ate the overripe fruit') {
            overByMin[m]++;
            back.push({ o: over, at: t + ticks(20), overripe: true, x: plant.x + 8 });
            if (answer === 'scold') plan.set(t + ticks(1), [{ type: 'scold' }]);
            if (answer === 'no rotten') {
              plan.set(t + ticks(0.4), [{ type: 'listen' }]);
              plan.set(t + ticks(1), [{ type: 'say', text: 'no rotten' }]);
            }
          }
          if (e.note === 'ate the fruit') {
            ripeByMin[m]++;
            back.push({ o: ripe, at: t + ticks(20), overripe: false, x: plant.x - 8 });
          }
        }
      }
      return { taught, overByMin, ripeByMin, fevers };
    };
    const per = (xs: number[][], from: number, to: number) => mean(xs.map((r) => r.slice(from, to).reduce((a, b) => a + b, 0) / (to - from)));
    console.log('teaching "no" for the overripe fruit (an overripe and a ripe fruit by the plant, each back 20 s after it is eaten, hungry every minute, 10 minutes, death off):');
    let base = 0;
    for (const answer of ['none', 'scold', 'no rotten'] as const) {
      const rs = SEEDS.map((seed) => trial(seed, answer));
      const name = answer === 'none' ? 'never told' : answer === 'scold' ? 'Scold pressed at each bite' : '"no rotten" said at each bite';
      const o = rs.map((r) => r.overByMin);
      const r = rs.map((x) => x.ripeByMin);
      if (answer === 'none') base = per(o, 7, 10);
      console.log(
        `  ${name}: overripe eaten ${fmt(per(o, 0, 2), 2)}/min in minutes 1-2, ${fmt(per(o, 7, 10), 2)}/min in minutes 8-10; ripe eaten ${fmt(per(r, 0, 2), 2)} then ${fmt(per(r, 7, 10), 2)}/min; ` +
          `fevers ${fmt(mean(rs.map((x) => x.fevers)), 2)} a pet` + (answer === 'no rotten' ? `; "rotten" and "no" both learned ${rs.filter((x) => x.taught).length}/30` : ''),
      );
    }
    console.log(`  (a third of never told, minutes 8-10: ${fmt(base / 3, 2)})`);
  }

  // 4. The word "sick" (SK4): its name taught by tap, then each go: a fever, tap it, "sick", Pat.
  {
    const goes: number[] = [];
    let failed = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, noDeath(), 'full');
      run(s, 50);
      teachNameByTap(s, 'mo');
      const me = s.critters[0];
      let n = 0;
      for (; n < 6 && meaningNow(s, 'sick').meaning !== 'body:feeling sick'; n++) {
        if (me.pet.fever <= 0) me.pet.fever = f.lastsSec;
        step(s, [{ type: 'select', who: 0 }]);
        run(s, 3);
        typeAndSay(s, 'sick');
        run(s, 10);
        step(s, [{ type: 'pat' }]);
        run(s, 20);
      }
      if (meaningNow(s, 'sick').meaning === 'body:feeling sick') goes.push(n);
      else failed++;
    }
    console.log(`the word "sick" (its name first, then tapped while feverish, "sick", Pat): learned in median ${fmt(median(goes), 0)} goes (range ${range(goes)}), not in 6 goes ${failed}/30`);
  }

  // 5. The urn by the lit cauldron (the torch in the ring over it), the critter kept away: minutes until it steams, how
  // warm it gets in 3 minutes there, and once moved away, minutes until it is tepid again (no steam) and until it is back
  // within 0.05 of the room's air. (Its water drifts toward the air with a half-life of foodHalfLifeSec, so by the pot it
  // only just crosses into warm, and one step away takes it back under: the moment alone says nothing about cooling.)
  {
    const warm: number[] = [];
    const peak: number[] = [];
    const tepid: number[] = [];
    const room: number[] = [];
    let neverWarm = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, noDeath(), 'full');
      const urn = s.objects.find((o) => o.kind === 'urn')!;
      const torch = s.objects.find((o) => o.kind === 'torch')!;
      step(s, [{ type: 'move', id: torch.id, x: s.wallSpots![1], onto: -6 }]);
      step(s, [{ type: 'toggle', id: torch.id }]);
      const pot = s.objects.find((o) => o.kind === 'cauldron')!;
      const keep = (x: number): void => {
        urn.x = x;
        s.critters[0].pet.x = 30;
        if (s.critters[0].pet.holding === urn.id) s.critters[0].pet.holding = -1;
      };
      const start = s.tick;
      let warmAt = -1;
      for (let t = 0; t < ticks(180); t++) {
        keep(pot.x + 8);
        step(s);
        if (warmAt < 0 && (urn.temp ?? 0.5) > g0.heat.bandHigh) warmAt = s.tick;
      }
      if (warmAt < 0) {
        neverWarm++;
        continue;
      }
      warm.push((warmAt - start) / TICK_HZ / 60);
      peak.push(urn.temp ?? 0.5);
      const from = s.tick;
      let tepidAt = -1;
      for (let t = 0; t < ticks(900); t++) {
        keep(60);
        step(s);
        const air = airAt(s, g0, urn.x, 0, urn.id);
        if (tepidAt < 0 && (urn.temp ?? 0.5) <= g0.heat.bandHigh) tepidAt = s.tick;
        if ((urn.temp ?? 0.5) - air <= 0.05) break;
      }
      tepid.push((tepidAt - from) / TICK_HZ / 60);
      room.push((s.tick - from) / TICK_HZ / 60);
    }
    console.log(
      `the urn by the lit cauldron: warm (steam) after median ${fmt(median(warm), 2)} min, ${fmt(median(peak), 2)} warm after 3 min there ` +
        `(1 is hot, 0.5 tepid; never warm ${neverWarm}/30); moved away: no steam after median ${fmt(median(tepid), 2)} min, ` +
        `within 0.05 of the room's air after ${fmt(median(room), 2)} min`,
    );
  }

  // 6. Teaching time, P4 (as H2a's): the target is 9.5 s.
  {
    const verbs = VERBS.filter((v) => !['wait', 'sleep', 'wake up', 'climb', 'descend', 'throw'].includes(v)) as VerbName[];
    const medians: number[] = [];
    let failed = 0;
    const per: string[] = [];
    for (const verb of verbs) {
      const secs: number[] = [];
      for (const seed of SEEDS) {
        const s = createSim(seed, undefined, 'full');
        run(s, ticks(5));
        const r = teachVerbByPat(s, verb, `${verb}word`);
        if (r.learned) secs.push(r.seconds);
        else failed++;
      }
      medians.push(median(secs));
      per.push(`${verb} ${fmt(median(secs))}`);
    }
    console.log(`teaching time (P4: say, then pat when it does it; 11 actions, 30 pets each): median of the medians ${fmt(median(medians))} s, failed ${failed}/330 (${per.join(', ')})`);
  }

  // 7. The harshness call: left alone 20 minutes, death on, one and a pair (the same loops as H2a's). Reported, not tuned.
  {
    const causes = (o: Record<string, number>): string => Object.entries(o).map(([k, v]) => `${FEELINGS[k as (typeof DRIVES)[number]]} ${v}`).join(', ');
    for (const two of [false, true]) {
      const of: Record<string, number> = {};
      const at: number[] = [];
      let deaths = 0;
      let fevers = 0;
      for (const seed of SEEDS) {
        const s = createSim(seed, undefined, 'full');
        if (two) {
          run(s, ticks(5));
          addCritter(s);
        }
        for (let t = 0; t < ticks(1200) && s.critters.some((c) => !c.pet.dead); t++) {
          for (const e of step(s)) {
            if (e.type === 'sick' && e.on) fevers++;
            if (e.type === 'died') {
              deaths++;
              of[e.drive] = (of[e.drive] ?? 0) + 1;
              at.push((s.tick / TICK_HZ - (two ? 5 : 0)) / 60);
            }
          }
        }
      }
      console.log(
        `harshness: ${two ? 'a pair alone 20 minutes' : 'a newborn alone 20 minutes'}: ${deaths} of ${two ? 60 : 30} died` +
          (deaths ? ` (median at ${fmt(median(at))} min, earliest ${fmt(Math.min(...at))} min; of ${causes(of)})` : '') + `; fevers ${fevers}`,
      );
    }
  }
}

/**
 * H3: the ice box, cold water, the fountain's lull and the fan bot (11/22). `npm run measure -- h3` (about a minute).
 * Not part of the full run. Newborns in the full room, 30 each, death off: how a tired one sleeps in the bed by the
 * fountain (the lull) and with the lull taken out, and how long a fever lasts held under the turning fan bot and held
 * at the same spot with it off. The harshness call and teaching time are `-- h2b`'s. Reported, not tuned.
 */
function h3Pass(): void {
  const g0 = defaultGenome();
  const TIRED = DRIVES.indexOf('tiredness');
  console.log('\n== H3: the fountain\'s lull and the fan bot (full room, 30 pets) ==');
  console.log(
    `defaults: within ${g0.world.fountainLullRange} steps of the fountain it sleeps once tiredness is past ${g0.body.lullSleepShare} of the usual line ` +
      `and sleep rests it x${g0.body.lullSleepTimes}; the fan bot cools the air below it by ${g0.heat.fanCold} within ${g0.heat.fanRange} steps, ` +
      `flies ${g0.world.fanSpeed} steps a second, blows out a flame within ${g0.world.fanBlowRange}`,
  );

  // 1. A newborn put in the bed (20 steps from the fountain, inside its lull), 10 minutes alone: a little tired (between
  // the lulled line and the usual one) and tired (past both).
  const sleepRun = (label: string, tired: number, lull: boolean): void => {
    let slept = 0;
    const firstAt: number[] = [];
    const firstLong: number[] = [];
    const wokeTired: number[] = [];
    let asleepSec = 0;
    for (const seed of SEEDS) {
      const g = noDeath();
      if (!lull) {
        g.body.lullSleepShare = 1;
        g.body.lullSleepTimes = 1;
      }
      const s = createSim(seed, g, 'full');
      const me = s.critters[0];
      const bed = s.objects.find((o) => o.kind === 'bed')!;
      me.pet.x = bed.x;
      me.chem.drives[TIRED] = tired;
      let fellAt = -1;
      let length = -1;
      for (let t = 0; t < ticks(600); t++) {
        for (const e of step(s)) {
          if (e.type !== 'sleep') continue;
          if (e.asleep && fellAt < 0) fellAt = s.tick;
          if (!e.asleep && fellAt >= 0 && length < 0) {
            length = (s.tick - fellAt) / TICK_HZ;
            wokeTired.push(me.chem.drives[TIRED]);
          }
        }
        if (me.pet.asleep) asleepSec += 1 / TICK_HZ;
      }
      if (fellAt >= 0) {
        slept++;
        firstAt.push(fellAt / TICK_HZ);
        if (length >= 0) firstLong.push(length);
      }
    }
    console.log(
      `  ${label}: fell asleep ${slept}/30` +
        (slept ? `, first at median ${fmt(median(firstAt))} s (range ${range(firstAt)}); first sleep median ${fmt(median(firstLong))} s, woke with tiredness ${fmt(mean(wokeTired), 2)}` : '') +
        `; asleep ${fmt((100 * asleepSec) / 30 / 600, 1)}% of the 10 minutes`,
    );
  };
  const line = g0.body.sleepAbove;
  const between = Math.round(((line * g0.body.lullSleepShare + line) / 2) * 100) / 100;
  console.log(`a newborn put in the bed, 10 minutes alone, death off (it sleeps past ${line} tired, by the fountain past ${fmt(line * g0.body.lullSleepShare, 2)}):`);
  sleepRun(`a little tired (${between}), by the fountain (as it starts)`, between, true);
  sleepRun(`a little tired (${between}), the lull taken out`, between, false);
  sleepRun('tired (0.75), by the fountain (as it starts)', 0.75, true);
  sleepRun('tired (0.75), the lull taken out', 0.75, false);

  // 2. A fever caught at 5 s, held under the fan bot (on) and at the same spot with it off.
  const feverRun = (label: string, fanOn: boolean): void => {
    const secs: number[] = [];
    const peak: number[] = [];
    for (const seed of SEEDS) {
      const s = createSim(seed, noDeath(), 'full');
      run(s, ticks(5));
      const me = s.critters[0];
      const fan = s.objects.find((o) => o.kind === 'fan')!;
      if (fanOn) step(s, [{ type: 'toggle', id: fan.id }]);
      me.pet.fever = g0.sick.fever.lastsSec;
      const start = s.tick;
      let top = me.pet.temp;
      for (let t = 0; t < ticks(600); t++) {
        me.pet.x = fan.x;
        step(s);
        top = Math.max(top, me.pet.temp);
        if (me.pet.fever <= 0) break;
      }
      secs.push((s.tick - start) / TICK_HZ);
      peak.push(top);
    }
    console.log(`  ${label}: lasts median ${fmt(median(secs))} s (range ${range(secs)}); its temperature peaks at ${fmt(mean(peak), 2)}`);
  };
  console.log('a fever caught at 5 s, held where the fan bot hangs (death off):');
  feverRun('the fan bot on', true);
  feverRun('the fan bot off', false);
}
