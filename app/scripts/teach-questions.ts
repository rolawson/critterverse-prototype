// Scratch experiments for Rob's teaching questions (11/22). Run: node scripts/teach-questions.ts
import { defaultGenome } from '../src/core/genome.ts';
import { meaningOf } from '../src/core/language.ts';
import { createSim, run, step } from '../src/core/sim.ts';
import { NOTICE_SEC, handFeed, knows, noDeath, runUntil, teachEatByHand, teachFeeling, teachVerbByPat, ticks, typeAndSay } from '../src/core/testkit.ts';
import type { SimState } from '../src/core/types.ts';
import { DRIVES, VERBS } from '../src/core/types.ts';

const N = 30;
const V = (v: string): number => VERBS.indexOf(v as never);
const D = (d: string): number => DRIVES.indexOf(d as never);
const fresh = (seed: number): SimState => {
  const s = createSim(seed, noDeath(defaultGenome()), 'full');
  run(s, ticks(5));
  return s;
};
const med = (a: number[]): number => (a.length ? a.sort((x, y) => x - y)[Math.floor(a.length / 2)] : NaN);
const row = (label: string, ok: number, secs: number[]): void =>
  console.log(`${label.padEnd(70)} learned ${String(ok).padStart(2)}/${N}  median ${med(secs).toFixed(1)} s`);
const setDrive = (s: SimState, d: string, v: number): void => {
  s.critters[0].chem.drives[D(d)] = v;
};
const meansWhat = (s: SimState, w: string): string => {
  const word = s.critters[0].lang.words.find((x) => x.text === w);
  const m = word ? meaningOf(word) : null;
  return m ? `${m.kind}` : 'none';
};

// ---- Q2/3: sleep -------------------------------------------------------------------------------------------------
console.log('--- SLEEP');
for (const [label, tired] of [['teach "sleep" (pat), rested (tiredness 0.2)', 0.2], ['teach "sleep" (pat), tired (tiredness 0.75)', 0.75]] as const) {
  let ok = 0;
  const secs: number[] = [];
  for (let seed = 1; seed <= N; seed++) {
    const s = fresh(seed);
    setDrive(s, 'tiredness', tired);
    const r = teachVerbByPat(s, 'sleep', 'sleep');
    if (r.learned) {
      ok++;
      secs.push(r.seconds);
    }
  }
  row(label, ok, secs);
}
{
  // Say "sleep" while it is asleep (it stirs: does the word take?), then pat.
  let asleepSeen = 0;
  let ok = 0;
  let woke = 0;
  for (let seed = 1; seed <= N; seed++) {
    const s = fresh(seed);
    setDrive(s, 'tiredness', 0.9);
    const slept = runUntil(s, () => s.critters[0].pet.asleep, ticks(120));
    if (!slept) continue;
    asleepSeen++;
    run(s, ticks(5));
    for (let rep = 0; rep < 4 && !knows(s, 'sleep', 'verb', 'sleep'); rep++) {
      typeAndSay(s, 'sleep');
      if (!s.critters[0].pet.asleep) woke++;
      run(s, ticks(1));
      step(s, [{ type: 'pat' }]);
      run(s, ticks(3));
      // let it drift back to sleep for the next try
      runUntil(s, () => s.critters[0].pet.asleep, ticks(30));
    }
    if (knows(s, 'sleep', 'verb', 'sleep')) ok++;
  }
  console.log(`say "sleep" while already asleep (up to 4 goes): fell asleep ${asleepSeen}/${N}, woke when spoken to ${woke} times, learned ${ok}/${asleepSeen}`);
}

// ---- Q6/5: eat -----------------------------------------------------------------------------------------------------
console.log('--- EAT (newborn, no words)');
const eatCases: [string, (s: SimState) => { learned: boolean; seconds: number }][] = [
  ['pat method, hungry 0.55 (plainly hungry)', (s) => { setDrive(s, 'hunger', 0.55); return teachVerbByPat(s, 'eat', 'eat'); }],
  ['pat method, hungry 0.35 (below "plain")', (s) => { setDrive(s, 'hunger', 0.35); return teachVerbByPat(s, 'eat', 'eat'); }],
  ['by hand: say first, feed, pat, hungry 0.55', (s) => { setDrive(s, 'hunger', 0.55); return teachEatByHand(s, 'eat', 'sayFirst'); }],
  ['by hand: feed, say while chewing, pat, hungry 0.55', (s) => { setDrive(s, 'hunger', 0.55); return teachEatByHand(s, 'eat', 'feedFirst'); }],
  ['by hand: feed, say while chewing, pat, hungry 0.35', (s) => { setDrive(s, 'hunger', 0.35); return teachEatByHand(s, 'eat', 'feedFirst'); }],
];
for (const [label, fn] of eatCases) {
  let ok = 0;
  const secs: number[] = [];
  for (let seed = 1; seed <= N; seed++) {
    const r = fn(fresh(seed));
    if (r.learned) {
      ok++;
      secs.push(r.seconds);
    }
  }
  row(label, ok, secs);
}

// ---- Q6: does knowing "hungry" first help? --------------------------------------------------------------------------
console.log('--- DOES KNOWING "hungry" FIRST HELP "eat"? (pat method, hungry 0.55)');
for (const withFeeling of [false, true]) {
  let ok = 0;
  let asFeeling = 0;
  let noFeelingTaught = 0;
  const secs: number[] = [];
  for (let seed = 1; seed <= N; seed++) {
    const s = fresh(seed);
    if (withFeeling) {
      if (!teachFeeling(s, 'hunger', 'hungry', { select: true }).learned) {
        noFeelingTaught++;
        continue;
      }
      // feed it back to a clean state, then let hunger rebuild
      runUntil(s, () => s.critters[0].chem.drives[D('hunger')] >= 0.55, ticks(300));
    }
    setDrive(s, 'hunger', 0.55);
    const r = teachVerbByPat(s, 'eat', 'eat');
    if (r.learned) {
      ok++;
      secs.push(r.seconds);
    } else if (meansWhat(s, 'eat') === 'feel') asFeeling++;
  }
  row(`${withFeeling ? 'knew "hungry" first' : 'no feeling word'} (eat taken as the feeling when it failed: ${asFeeling}; feeling not taught: ${noFeelingTaught})`, ok, secs);
}

// ---- Q4/5: fixing a wrong action word -------------------------------------------------------------------------------
console.log('--- FIXING A FIRMLY WRONG "eat" (it means jump). Rounds until "eat" means eat; max 10');
function wrongEat(seed: number): SimState | null {
  const s = fresh(seed);
  if (!teachVerbByPat(s, 'jump', 'eat').learned) return null;
  for (let i = 0; i < 5; i++) {
    typeAndSay(s, 'eat');
    if (runUntil(s, () => s.critters[0].pet.action === V('jump') && s.critters[0].pet.phase === 'act', ticks(10))) {
      run(s, ticks(NOTICE_SEC));
      step(s, [{ type: 'pat' }]);
    }
    run(s, ticks(3));
  }
  return knows(s, 'eat', 'verb', 'jump') ? s : null;
}
const fixed = (s: SimState): boolean => knows(s, 'eat', 'verb', 'eat');
const fixes: [string, (s: SimState) => void][] = [
  ['A. say "eat" each time it eats, no pat, no scold (your question 4)', (s) => {
    handFeed(s);
    run(s, ticks(NOTICE_SEC));
    typeAndSay(s, 'eat');
    run(s, ticks(4));
  }],
  ['B. same, with a pat while it eats', (s) => {
    handFeed(s);
    run(s, ticks(NOTICE_SEC));
    typeAndSay(s, 'eat');
    run(s, ticks(0.5));
    step(s, [{ type: 'pat' }]);
    run(s, ticks(4));
  }],
  ['C. say "eat", scold when it jumps, then hand-feed and pat', (s) => {
    typeAndSay(s, 'eat');
    if (runUntil(s, () => s.critters[0].pet.action === V('jump') && s.critters[0].pet.phase === 'act', ticks(10))) {
      run(s, ticks(NOTICE_SEC));
      step(s, [{ type: 'scold' }]);
    }
    run(s, ticks(3));
    typeAndSay(s, 'eat');
    handFeed(s);
    run(s, ticks(0.5));
    step(s, [{ type: 'pat' }]);
    run(s, ticks(4));
  }],
  ['D. scold only when it jumps (no re-teach)', (s) => {
    typeAndSay(s, 'eat');
    if (runUntil(s, () => s.critters[0].pet.action === V('jump') && s.critters[0].pet.phase === 'act', ticks(10))) {
      run(s, ticks(NOTICE_SEC));
      step(s, [{ type: 'scold' }]);
    }
    run(s, ticks(8));
  }],
];
for (const [label, round] of fixes) {
  let ok = 0;
  const rounds: number[] = [];
  let used = 0;
  for (let seed = 1; seed <= N; seed++) {
    const s = wrongEat(seed);
    if (!s) continue;
    used++;
    for (let r = 1; r <= 10; r++) {
      s.critters[0].chem.drives[D('hunger')] = Math.max(s.critters[0].chem.drives[D('hunger')], 0.5);
      round(s);
      if (fixed(s)) {
        ok++;
        rounds.push(r);
        break;
      }
    }
  }
  console.log(`${label.padEnd(70)} fixed ${String(ok).padStart(2)}/${used}  median rounds ${med(rounds)}`);
}

// ---- Q4 synonym: it already has "nibble" for eating; say "eat" -------------------------------------------------------
console.log('--- A SECOND WORD FOR EATING: it knows "nibble" = eat, you say "eat" at each meal (with pat, by hand), max 10 rounds');
{
  let ok = 0;
  let used = 0;
  const rounds: number[] = [];
  for (let seed = 1; seed <= N; seed++) {
    const s = fresh(seed);
    setDrive(s, 'hunger', 0.55);
    if (!teachEatByHand(s, 'nibble', 'feedFirst').learned) continue;
    used++;
    for (let r = 1; r <= 10; r++) {
      setDrive(s, 'hunger', 0.55);
      runUntil(s, () => true, 1);
      handFeed(s);
      run(s, ticks(NOTICE_SEC));
      typeAndSay(s, 'eat');
      run(s, ticks(0.5));
      step(s, [{ type: 'pat' }]);
      run(s, ticks(4));
      if (knows(s, 'eat', 'verb', 'eat')) {
        ok++;
        rounds.push(r);
        break;
      }
    }
  }
  console.log(`${'"eat" learned alongside "nibble"'.padEnd(70)} learned ${String(ok).padStart(2)}/${used}  median rounds ${med(rounds)}`);
}
