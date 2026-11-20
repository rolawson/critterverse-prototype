// Measurements for NOTES.md. Run with: npm run measure
// Needs Node 23.6 or newer (it runs the TypeScript files directly).
//
// Everything here uses the scripted player in src/core/testkit.ts, which only does
// what a person could do: point, wait, type, pat.

import { createSim, run, step } from '../src/core/sim.ts';
import {
  careFor,
  knows,
  runUntil,
  strengthOf,
  teachCareWords,
  teachName,
  teachNoun,
  teachVerb,
  teachVerbByPat,
  ticks,
  typeAndSay,
} from '../src/core/testkit.ts';
import { meaningName, meaningOf } from '../src/core/language.ts';
import type { SimState, VerbName } from '../src/core/types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS } from '../src/core/types.ts';

const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);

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
    DRIVES.forEach((_, d) => (finalDrives[d] += s.chem.drives[d] / SEEDS.length));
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
    for (const cls of CLASSES) {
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
    `noun, typing ${typingSec}s: median ${median(reps)} reps (range ${range(reps)}), median ${fmt(median(secs))}s, failed ${failed}/${SEEDS.length * CLASSES.length}`,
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
    if (nounsFirst) for (const cls of CLASSES) teachNoun(s, cls, cls, { typingSec });
    const r = teachVerb(s, verb, `${verb}word`, { typingSec });
    if (r.learned) {
      reps.push(r.reps);
      secs.push(r.seconds);
    } else {
      failed++;
      const w = s.lang.words.find((x) => x.text === `${verb}word`);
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
      if (s.lang.words.find((x) => x.text === `${verb}word`)?.known) wrong++;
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
    for (const cls of CLASSES) {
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
    for (const cls of CLASSES) teachNoun(s, cls, cls);
    const pushed = teachVerb(s, 'push', 'push');
    if (!pushed.learned) continue;
    const ball = CLASSES.indexOf('ball');
    const push = VERBS.indexOf('push');
    for (let trial = 0; trial < 6; trial++) {
      // Noun on its own, said while it is looking at something else.
      runUntil(s, () => s.pet.attention !== ball, ticks(30));
      run(s, ticks(4));
      if (s.pet.attention !== ball) {
        step(s, [{ type: 'say', text: 'ball' }]);
        nounTrials++;
        if (runUntil(s, () => s.pet.attention === ball, ticks(1.5))) nounHits++;
      }
      run(s, ticks(6));
      // Verb on its own.
      runUntil(s, () => s.pet.action !== push, ticks(30));
      step(s, [{ type: 'say', text: 'push' }]);
      verbTrials++;
      if (runUntil(s, () => s.pet.action === push, ticks(1.5))) verbHits++;
      run(s, ticks(6));
      // Two words together.
      runUntil(s, () => !(s.pet.attention === ball && s.pet.action === push), ticks(30));
      const events = step(s, [{ type: 'say', text: 'push ball' }]);
      pairTrials++;
      const obeyed = runUntil(s, () => s.pet.attention === ball && s.pet.action === push, ticks(1.5), events);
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
    wordsAt5.push(s.lang.words.filter((w) => w.known).length);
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
      if (s.pet.ill) {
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
    for (let t = 0; t < ticks(600) && !s.pet.ill; t++) step(s);
    if (!s.pet.ill) continue;
    setFood(true);
    const from = s.tick;
    teachCareWords(s, WORDS);
    let well = NaN;
    for (let i = 0; i < 300 && Number.isNaN(well); i++) {
      careFor(s, 1, WORDS);
      if (!s.pet.ill) well = (s.tick - from) / TICK_HZ;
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
        if (s.pet.ill) ill = true;
      }
      if (ill || s.chem.drives[HUNGER] > 0.7) illLater++;
    }
    console.log(
      `looked after ${careMin} min, then alone 5 min: ${SEEDS.length - illLater}/${SEEDS.length} stayed fed and well; ${fmt(meals / SEEDS.length / 5)} meals a minute, ${fmt(ownMeals / SEEDS.length / 5, 2)} of them when properly hungry`,
    );
  }
}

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
void strengthOf;
void typeAndSay;
void knows;
