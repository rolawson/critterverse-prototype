// BT: teaching. Run from app/ (the tuned effect numbers and the harm dial, as `npm run measure` does):
//   node scripts/bt.ts name [seeds]      a new name over an old one: rounds of tap, word, Pat; then 10 minutes, does it keep it
//   node scripts/bt.ts unname [seeds]    the old name said, then Scold: rounds until it is no longer its name
//   node scripts/bt.ts no [seeds]        "no" then Scold: rounds until "no" is its scold word; where else "no" lands
//   node scripts/bt.ts sleep [seeds]     "sleep" said while it sleeps, then Pat (S1); a word twice asleep (S2); "jupi" it knows (S2b)
//   node scripts/bt.ts synonym [seeds]   "eat" by hand with a Pat, beside "nibble" it knows (Y1)
//   node scripts/bt.ts fix [seeds]       "eat" learned for jumping: scold the jump, then Pat when it eats by itself (C1)
//   node scripts/bt.ts firm [seeds]      BT fixes: "no" then Scold, 10 goes: goes until its scold word, and its strength after 10
//   node scripts/bt.ts move [seeds]      BT fixes: "no" known first for an action (jump) or a feeling (hungry), then "no", Scold
//   node scripts/bt.ts praise [seeds]    BT fixes: Pat, then "good", 10 rounds 2 to 4 s apart: goes until its praise word
//   node scripts/bt.ts jump [seeds]      BT fixes: "jump" (it jumps), Pat, then silence: rounds until "jump" is known
//   node scripts/bt.ts noeat [seeds]     BT fixes: "no eat fountain" with all three known: does it start eating within 5 s
//   node scripts/bt.ts all [seeds]       all of these
// The taught-nonstop row is `node scripts/fl.ts taught 120`. To compare, run it in a copy of the code from before (git
// archive) with the same counts. BT_SET="lang.renameShare=0.5" tries other numbers.
import { fs } from './naturalist/node.ts';
import { harmFrom, setHarmDial } from '../src/core/harm.ts';
import { defaultGenome, type Genome } from '../src/core/genome.ts';
import { createSim, run, step } from '../src/core/sim.ts';
import { setEffectOverrides } from '../src/core/overrides.ts';
import { cryOf, meaningName, meaningOf, wordFor } from '../src/core/language.ts';
import { NOTICE_SEC, knows, noDeath, runUntil, teachEatByHand, teachNameByTap, teachVerbByPat, ticks, typeAndSay, preH3Layout } from '../src/core/testkit.ts';
import type { SimState, VerbName } from '../src/core/types.ts';
import { BODY_FEELS, CLASSES, DRIVES, TRAITS, VERBS, WHO, YELPS } from '../src/core/types.ts';
import type { MeaningKind, WordEntry } from '../src/core/types.ts';

const map = JSON.parse(fs.readFileSync('effects.json', 'utf8')) as Record<string, number>;
setEffectOverrides(map);
setHarmDial(harmFrom(map));

const ARGV = (globalThis as { process?: { argv: string[] } }).process?.argv ?? [];
const MODE = ARGV[2] ?? 'all';
const SEEDS = Number(ARGV[3] ?? 30);
const HURT = YELPS.indexOf('hurt');
const DELIGHTED = YELPS.indexOf('delighted');
const TIRED = DRIVES.indexOf('tiredness');
const V = (v: VerbName): number => VERBS.indexOf(v);

function genome(): Genome {
  const g = noDeath(defaultGenome());
  const set = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.BT_SET;
  for (const pair of set ? set.split(',') : []) {
    const [path, value] = pair.split('=');
    const keys = path.split('.');
    const at = keys.slice(0, -1).reduce<Record<string, unknown>>((o, k) => o[k] as Record<string, unknown>, g as unknown as Record<string, unknown>);
    at[keys[keys.length - 1]] = Number(value);
  }
  return g;
}
const median = (xs: number[]): number => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)] : NaN);
const f = (x: number, d = 1): string => (Number.isFinite(x) ? x.toFixed(d) : 'n/a');
const me = (s: SimState): SimState['critters'][0] => s.critters[0];
const nameOf = (s: SimState): string => wordFor(me(s), 'who', 0)?.text ?? '';
const word = (s: SimState, text: string) => me(s).lang.words.find((w) => w.text === text);
const means = (s: SimState, text: string): string => {
  const w = word(s, text);
  const m = w ? meaningOf(w) : null;
  return m ? `${m.kind}:${meaningName(m)}${w!.known ? '' : '?'}` : 'nothing';
};
const tally = (xs: string[]): string => {
  const c: Record<string, number> = {};
  for (const x of xs) c[x] = (c[x] ?? 0) + 1;
  return Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ');
};

/** A newborn in the full room, named "mochi" by tapping, 20 s later. Null if the first name didn't take. */
function named(seed: number): SimState | null {
  const s = createSim(seed, genome(), 'full');
  run(s, ticks(5));
  if (!teachNameByTap(s, 'mochi').learned) return null;
  // A name in use: said to it ten times over the next few minutes, as a player calls it.
  for (let i = 0; i < 10; i++) {
    typeAndSay(s, 'mochi');
    run(s, ticks(15));
  }
  return s;
}

function nameRows(): void {
  const rounds: number[] = [];
  let ok = 0;
  let tried = 0;
  let kept = 0;
  let wentBack = 0;
  const at5: string[] = [];
  const oldAfter: number[] = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const s = named(seed);
    if (!s) continue;
    tried++;
    let got = -1;
    for (let r = 1; r <= 40; r++) {
      step(s, [{ type: 'select' }]);
      typeAndSay(s, 'pip');
      run(s, ticks(1));
      step(s, [{ type: 'pat' }]);
      run(s, ticks(2));
      if (r === 5) at5.push(means(s, 'pip'));
      if (nameOf(s) === 'pip') {
        got = r;
        break;
      }
    }
    if (got < 0) continue;
    ok++;
    rounds.push(got);
    let back = false;
    for (let m = 0; m < 10; m++) {
      run(s, ticks(60));
      if (nameOf(s) !== 'pip') back = true;
    }
    if (back) wentBack++;
    if (nameOf(s) === 'pip') kept++;
    oldAfter.push(word(s, 'mochi')?.who[0] ?? 0);
  }
  console.log(`name: ${tried} named "mochi"; "pip" (tap, say, Pat) became its name in ${ok} within 40 rounds, median ${f(median(rounds), 0)} rounds (most ${Math.max(0, ...rounds)})`);
  console.log(`  "pip" after 5 rounds: ${tally(at5)}`);
  console.log(`  over the next 10 minutes: still "pip" at the end ${kept} of ${ok}; ever back to "mochi" ${wentBack}; "mochi" left at a median ${f(median(oldAfter), 2)}`);
}

function unnameRows(): void {
  const rounds: number[] = [];
  let tried = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const s = named(seed);
    if (!s) continue;
    tried++;
    for (let r = 1; r <= 12; r++) {
      typeAndSay(s, 'mochi');
      run(s, ticks(NOTICE_SEC + 0.6));
      step(s, [{ type: 'scold' }]);
      run(s, ticks(4));
      if (nameOf(s) !== 'mochi') {
        rounds.push(r);
        break;
      }
    }
  }
  console.log(`unname: "mochi" then Scold, of ${tried}: no longer its name in ${rounds.length} within 12 rounds, median ${f(median(rounds), 0)}`);
}

function noRows(): void {
  const rounds: number[] = [];
  const elsewhere: string[] = [];
  let tried = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const s = createSim(seed, genome(), 'full');
    run(s, ticks(8));
    tried++;
    for (let r = 1; r <= 15; r++) {
      runUntil(s, () => s.tick >= me(s).pet.yelpReadyAt, ticks(20));
      typeAndSay(s, 'no');
      run(s, ticks(NOTICE_SEC + 0.6));
      step(s, [{ type: 'scold' }]);
      run(s, ticks(3));
      const w = word(s, 'no');
      const m = w ? meaningOf(w) : null;
      if (w && cryOf(w) === HURT) {
        rounds.push(r);
        break;
      }
      if (m && m.strength > 0.3 && !(m.kind === 'yelp' && m.index === HURT)) elsewhere.push(`${m.kind}:${meaningName(m)}`);
    }
  }
  console.log(`no: "no" then Scold, of ${tried}: its scold word in ${rounds.length} within 15 rounds, median ${f(median(rounds), 0)}`);
  console.log(`  "no" leaning somewhere else (over 0.3) after a round: ${elsewhere.length ? tally(elsewhere) : 'never'}`);
}

/** Wait for it to fall asleep (tired), up to 4 minutes. */
function untilAsleep(s: SimState): boolean {
  if (!me(s).pet.asleep && me(s).chem.drives[TIRED] < 0.8) me(s).chem.drives[TIRED] = 0.8;
  return runUntil(s, () => me(s).pet.asleep, ticks(240));
}

function sleepRows(): void {
  let learned = 0;
  let firstWakes = 0;
  let firstWords = 0;
  const secs: number[] = [];
  let s2asleep = 0;
  let s2wake = 0;
  let s2b = 0;
  let tried = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    // S1: "sleep" said while it sleeps, Pat a second later, up to 4 goes (each while asleep).
    const s = createSim(seed, genome(), 'full');
    run(s, ticks(5));
    tried++;
    const t0 = s.tick;
    for (let go = 0; go < 4; go++) {
      if (!untilAsleep(s)) break;
      run(s, ticks(3));
      typeAndSay(s, 'sleep');
      firstWords++;
      run(s, ticks(0.2));
      if (!me(s).pet.asleep || me(s).pet.action === V('wake up')) firstWakes++;
      run(s, ticks(0.8));
      step(s, [{ type: 'pat' }]);
      if (knows(s, 'sleep', 'verb', 'sleep')) {
        learned++;
        secs.push((s.tick - t0) / 20);
        break;
      }
      run(s, ticks(5));
    }
    // S2: "zap" twice asleep, 5 s apart.
    const z = createSim(seed, genome(), 'full');
    run(z, ticks(5));
    if (untilAsleep(z)) {
      run(z, ticks(3));
      typeAndSay(z, 'zap');
      run(z, ticks(1));
      if (me(z).pet.asleep && me(z).pet.action !== V('wake up')) s2asleep++;
      run(z, ticks(4));
      typeAndSay(z, 'zap');
      if (runUntil(z, () => !me(z).pet.asleep || me(z).pet.action === V('wake up'), ticks(3))) s2wake++;
    }
    // S2b: a word it knows for another action ("jupi", jump), said asleep: it wakes on the first.
    const j = createSim(seed, genome(), 'full');
    run(j, ticks(5));
    if (teachVerbByPat(j, 'jump', 'jupi').learned && untilAsleep(j)) {
      run(j, ticks(3));
      typeAndSay(j, 'jupi');
      if (runUntil(j, () => !me(j).pet.asleep || me(j).pet.action === V('wake up'), ticks(3))) s2b++;
    }
  }
  console.log(`sleep S1: "sleep" said asleep then Pat, up to 4 goes: learned ${learned} of ${tried}, median ${f(median(secs), 0)} s; woke on the word ${firstWakes} of ${firstWords} words`);
  console.log(`  S2: a new word asleep: still asleep after the first ${s2asleep}, woke on the second (5 s later) ${s2wake}, of ${tried}`);
  console.log(`  S2b: "jupi" it knows for jump, said asleep: woke on the first ${s2b} of ${tried}`);
}

function synonymRows(): void {
  let learned = 0;
  let keptOld = 0;
  let tried = 0;
  const reps: number[] = [];
  const landed: string[] = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const s = createSim(seed, genome(), 'full');
    run(s, ticks(5));
    if (!teachEatByHand(s, 'nibble', 'feedFirst', { maxReps: 6 }).learned) continue;
    tried++;
    const r = teachEatByHand(s, 'eat', 'feedFirst', { maxReps: 10 });
    if (r.learned) {
      learned++;
      reps.push(r.reps);
      if (knows(s, 'nibble', 'verb', 'eat')) keptOld++;
    } else landed.push(means(s, 'eat'));
  }
  console.log(`synonym Y1: knew "nibble" for eating, ${tried}; "eat" fed by hand and patted, 10 rounds: learned ${learned}, median ${f(median(reps), 0)} rounds, "nibble" still known in ${keptOld}`);
  if (landed.length) console.log(`  where "eat" went when it didn't: ${tally(landed)}`);
}

/** "eat" learned for jumping, firmly (as wrongword.test.ts does). */
function wrongEat(seed: number): SimState | null {
  const s = preH3Layout(createSim(seed, genome(), 'full'));
  run(s, ticks(5));
  if (!teachVerbByPat(s, 'jump', 'eat').learned) return null;
  for (let i = 0; i < 5; i++) {
    typeAndSay(s, 'eat');
    if (runUntil(s, () => me(s).pet.action === V('jump') && me(s).pet.phase === 'act', ticks(10))) {
      run(s, ticks(NOTICE_SEC));
      step(s, [{ type: 'pat' }]);
    }
    run(s, ticks(3));
  }
  return knows(s, 'eat', 'verb', 'jump') ? s : null;
}

function fixRows(): void {
  let tried = 0;
  let one = 0;
  let three = 0;
  const secs: number[] = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const s = wrongEat(seed);
    if (!s) continue;
    tried++;
    let fixed = -1;
    for (let round = 1; round <= 3 && fixed < 0; round++) {
      typeAndSay(s, 'eat');
      if (!runUntil(s, () => me(s).pet.action === V('jump') && me(s).pet.phase === 'act', ticks(10))) continue;
      run(s, ticks(NOTICE_SEC));
      step(s, [{ type: 'scold' }]);
      const at = s.tick;
      // Hungry, it will eat by itself: the player pats when it does (no feeding, no word said again).
      me(s).chem.drives[DRIVES.indexOf('hunger')] = Math.max(me(s).chem.drives[DRIVES.indexOf('hunger')], 0.55);
      if (runUntil(s, () => me(s).pet.action === V('eat') && me(s).pet.phase === 'act', ticks(20))) {
        run(s, ticks(NOTICE_SEC));
        step(s, [{ type: 'pat' }]);
        if (knows(s, 'eat', 'verb', 'eat')) {
          fixed = round;
          secs.push((s.tick - at) / 20);
        }
      }
      run(s, ticks(3));
    }
    if (fixed === 1) one++;
    if (fixed >= 1) three++;
  }
  console.log(`fix C1: "eat" meant jump, ${tried}; scold the jump, Pat when it next eats by itself: fixed in 1 round ${one}, within 3 ${three}; median ${f(median(secs), 1)} s scold to pat`);
}


/** "no", Scold, as the "no" row does: one go. */
function noGo(s: SimState): void {
  runUntil(s, () => s.tick >= me(s).pet.yelpReadyAt, ticks(20));
  typeAndSay(s, 'no');
  run(s, ticks(NOTICE_SEC + 0.6));
  step(s, [{ type: 'scold' }]);
  run(s, ticks(3));
}

function firmRows(): void {
  const goes: number[] = [];
  const after10: number[] = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const s = createSim(seed, genome(), 'full');
    run(s, ticks(8));
    let got = -1;
    for (let r = 1; r <= 10; r++) {
      noGo(s);
      if (got < 0 && word(s, 'no') && cryOf(word(s, 'no')!) === HURT) got = r;
    }
    if (got > 0) goes.push(got);
    after10.push(word(s, 'no')?.yelp[HURT] ?? 0);
  }
  console.log(`firm: "no" then Scold, 10 goes, of ${SEEDS}: its scold word in ${goes.length}, median go ${f(median(goes), 0)}; its strength (hurt cry) after 10 goes median ${f(median(after10), 3)}, lowest ${f(Math.min(...after10), 3)}, highest ${f(Math.max(...after10), 3)}`);
}

function moveRows(): void {
  for (const first of ['jump', 'hungry'] as const) {
    const goes: number[] = [];
    let tried = 0;
    const left: string[] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const s = createSim(seed, genome(), 'full');
      run(s, ticks(5));
      if (first === 'jump') {
        if (!teachVerbByPat(s, 'jump', 'no').learned) continue;
      } else {
        if (!teachNameByTap(s, 'mochi').learned) continue;
        run(s, ticks(5));
        me(s).chem.drives[DRIVES.indexOf('hunger')] = 0.9;
        step(s, [{ type: 'select' }]);
        typeAndSay(s, 'no');
        run(s, ticks(1));
        step(s, [{ type: 'pat' }]);
        run(s, ticks(2));
        if (!knows(s, 'no', 'feel', 'hungry')) continue;
      }
      tried++;
      run(s, ticks(5));
      let got = -1;
      for (let r = 1; r <= 15 && got < 0; r++) {
        noGo(s);
        if (cryOf(word(s, 'no')!) === HURT) got = r;
      }
      if (got > 0) goes.push(got);
      else left.push(means(s, 'no'));
    }
    console.log(`move: "no" known first for ${first}, ${tried} of ${SEEDS}; then "no", Scold: its scold word in ${goes.length} within 15 goes, median ${f(median(goes), 0)} (most ${Math.max(0, ...goes)})${left.length ? `; the rest: ${tally(left)}` : ''}`);
  }
}

function praiseRows(): void {
  const goes: number[] = [];
  const after10: number[] = [];
  let elsewhere = 0;
  const where: string[] = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const s = createSim(seed, genome(), 'full');
    run(s, ticks(8));
    let got = -1;
    let off = false;
    for (let r = 1; r <= 10; r++) {
      step(s, [{ type: 'pat' }]);
      run(s, ticks(0.5));
      typeAndSay(s, 'good');
      // (The next Pat 2 to 4 s after the word.)
      run(s, ticks(2 + (r % 3)));
      const w = word(s, 'good');
      const m = w ? meaningOf(w) : null;
      if (got < 0 && w && cryOf(w) === DELIGHTED) got = r;
      if (w && m && (m.kind === 'verb' || m.kind === 'noun') && (w.known || m.strength > 0.3)) {
        off = true;
        where.push(`${m.kind}:${meaningName(m)}`);
      }
    }
    if (got > 0) goes.push(got);
    if (off) elsewhere++;
    after10.push(word(s, 'good')?.yelp[DELIGHTED] ?? 0);
  }
  console.log(`praise: Pat, then "good", 10 rounds, of ${SEEDS}: its praise word in ${goes.length}, median round ${f(median(goes), 0)}; strength (delighted cry) after 10 median ${f(median(after10), 3)}, lowest ${f(Math.min(...after10), 3)}`);
  console.log(`  "good" ever leaning to an action or a thing (known, or over 0.3): ${elsewhere} of ${SEEDS}${where.length ? ` (${tally(where)})` : ''}`);
}

function jumpRows(): void {
  const reps: number[] = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const s = createSim(seed, genome(), 'full');
    run(s, ticks(5));
    const r = teachVerbByPat(s, 'jump', 'jump');
    if (r.learned) reps.push(r.reps);
  }
  console.log(`jump: "jump", Pat when it jumps, then silence (teachVerbByPat): learned in ${reps.length} of ${SEEDS}, median ${f(median(reps), 0)} rounds (most ${Math.max(0, ...reps)})`);
}

/** A word it knows, planted (for the "no eat fountain" row). */
function plant(s: SimState, text: string, kind: MeaningKind, index: number): void {
  const z = (n: number): number[] => new Array<number>(n).fill(0);
  const w: WordEntry = { text, noun: z(CLASSES.length), verb: z(VERBS.length), who: z(WHO.length), feel: z(DRIVES.length), yelp: z(YELPS.length), trait: z(TRAITS.length), body: z(BODY_FEELS.length), timesHeard: 10, known: true };
  (w[kind as 'noun'] as number[])[index] = 0.9;
  me(s).lang.words.push(w);
}

function noEatRows(): void {
  const share = (text: string): number => {
    let ate = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const s = createSim(seed, genome(), 'full');
      run(s, ticks(8));
      plant(s, 'no', 'yelp', HURT);
      plant(s, 'eat', 'verb', V('eat'));
      plant(s, 'fountain', 'noun', CLASSES.indexOf('fountain'));
      me(s).chem.drives[DRIVES.indexOf('hunger')] = 0.15;
      runUntil(s, () => me(s).pet.action !== V('eat'), ticks(20));
      if (text) typeAndSay(s, text);
      else run(s, ticks(1.4));
      if (runUntil(s, () => me(s).pet.action === V('eat'), ticks(5))) ate++;
    }
    return ate;
  };
  console.log(`noeat: all words known, hunger 0.15, of ${SEEDS}: started eating within 5 s after "no eat fountain" ${share('no eat fountain')}; "no fountain" ${share('no fountain')}; "no" ${share('no')}; "eat" alone ${share('eat')}; "eat fountain" ${share('eat fountain')}; nothing said ${share('')}`);
}

const rows: Record<string, () => void> = { name: nameRows, unname: unnameRows, no: noRows, sleep: sleepRows, synonym: synonymRows, fix: fixRows, firm: firmRows, move: moveRows, praise: praiseRows, jump: jumpRows, noeat: noEatRows };
for (const [k, row] of Object.entries(rows)) if (MODE === 'all' || MODE === k) row();
