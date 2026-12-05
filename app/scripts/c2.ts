// C2's measured checks (11/22): learning by hearing the other, "no candle" from one critter to the other, calling the other
// over, and the player's teaching time with a second critter. Run: node scripts/c2.ts
import { defaultGenome, type Genome } from '../src/core/genome.ts';
import { meaningName, meaningOf } from '../src/core/language.ts';
import { closeTo, rememberHurt } from '../src/core/others.ts';
import { addCritter, createSim, run, step } from '../src/core/sim.ts';
import { candleOf, noDeath, teachNoun, teachVerb, ticks } from '../src/core/testkit.ts';
import type { Critter, SimEvent, SimState, WordEntry } from '../src/core/types.ts';
import { CLASSES, DRIVES, WHO } from '../src/core/types.ts';

const N = 30;
/** `node scripts/c2.ts calls`: only the calling check, at three loneliness thresholds. */
const ARG = (globalThis as { process?: { argv: string[] } }).process?.argv[2];
const CRITTER = CLASSES.indexOf('critter');
const LONELY = DRIVES.indexOf('loneliness');
const med = (a: number[]): string => (a.length ? a.sort((x, y) => x - y)[Math.floor(a.length / 2)].toFixed(1) : '-');
const genome = (f?: (g: Genome) => void): Genome => {
  const g = noDeath(defaultGenome());
  f?.(g);
  return g;
};
const fresh = (seed: number, g: Genome): SimState => {
  const s = createSim(seed, g, 'full');
  run(s, ticks(5));
  return s;
};
/** Copy a word it knows to the other, as if it had been taught it too. */
const copyWord = (from: Critter, to: Critter, text: string, as?: { kind: 'noun' | 'who'; index: number }): void => {
  const w = JSON.parse(JSON.stringify(from.lang.words.find((x) => x.text === text))) as WordEntry;
  if (as) {
    for (const k of ['noun', 'who'] as const) w[k].fill(0);
    w[as.kind][as.index] = 1;
  }
  to.lang.words = to.lang.words.filter((x) => x.text !== text).concat(w);
};

if (ARG !== 'calls') {
// ---- 1. The player's teaching time, alone and with a second critter -----------------------------------------------------------
{
  const alone: number[] = [];
  const two: number[] = [];
  for (let seed = 1; seed <= N; seed++) {
    const a = fresh(seed, genome());
    const r = teachNoun(a, 'ball', 'ball');
    if (r.learned) alone.push(r.seconds);
    const b = fresh(seed, genome());
    addCritter(b);
    run(b, ticks(2));
    const r2 = teachNoun(b, 'ball', 'ball');
    if (r2.learned) two.push(r2.seconds);
  }
  console.log(`1. The player teaches "ball": alone ${alone.length}/${N} median ${med(alone)} s; with a second critter ${two.length}/${N} median ${med(two)} s`);
}

// ---- 2. Learning by hearing: the first knows "ball" and "push"; the newcomer hears it, 20 minutes, no commands ----------
{
  let learned = 0;
  let wrong = 0;
  let heardAny = 0;
  const mins: number[] = [];
  const goes: number[] = [];
  const learnedWords: Record<string, number> = {};
  for (let seed = 1; seed <= N; seed++) {
    const s = fresh(seed, genome());
    teachNoun(s, 'ball', 'ball');
    teachVerb(s, 'push', 'push');
    const b = addCritter(s)!;
    const start = s.tick;
    let fromOther = false;
    for (let t = 0; t < ticks(20 * 60); t++) {
      for (const e of step(s)) if (e.type === 'heard' && e.from !== undefined && e.who === b.id) fromOther = true;
    }
    if (fromOther) heardAny++;
    const ball = b.lang.words.find((w) => w.text === 'ball');
    const m = ball ? meaningOf(ball) : null;
    if (ball?.known && m?.kind === 'noun' && m.index === CLASSES.indexOf('ball')) {
      learned++;
      if (ball.learnedIn) {
        mins.push(ball.learnedIn.sec / 60 + (ball.heardAt! - start) / 600);
        goes.push(ball.learnedIn.goes);
      }
    }
    for (const w of b.lang.words) {
      if (!w.known || w.from === undefined) continue;
      const mm = meaningOf(w)!;
      const name = `${w.text}=${mm.kind}:${meaningName(mm)}`;
      learnedWords[name] = (learnedWords[name] ?? 0) + 1;
      const theirs = s.critters[0].lang.words.find((x) => x.text === w.text);
      const tm = theirs ? meaningOf(theirs) : null;
      if (!tm || tm.kind !== mm.kind || tm.index !== mm.index) wrong++;
    }
  }
  console.log(`2. Hearing only: heard the other ${heardAny}/${N}; knows "ball" ${learned}/${N}, median ${med(mins)} min after arriving, ${med(goes)} hearings`);
  console.log(`   words it knows from the other: ${JSON.stringify(learnedWords)}; meaning something else than the speaker's: ${wrong}`);
}

// ---- 3. "no candle": the first was burned by the lit candle and knows "no" and "candle"; so does the newcomer -----------
function warnRun(warn: boolean): { touches: number; warned: number; followed: number } {
  let touches = 0;
  let warned = 0;
  let followed = 0;
  for (let seed = 1; seed <= N; seed++) {
    const s = fresh(seed, genome((g) => (g.social.warnEverySec = warn ? g.social.warnEverySec : 0)));
    teachNoun(s, 'candle', 'candle');
    const a = s.critters[0];
    // ("no" as its scold word, as if taught: a word mostly about its hurt cry.)
    a.lang.words.push({ ...JSON.parse(JSON.stringify(a.lang.words[0])), text: 'no' });
    const no = a.lang.words.at(-1)!;
    for (const k of ['noun', 'verb', 'who', 'feel', 'yelp', 'trait', 'body'] as const) no[k].fill(0);
    no.yelp[0] = 1;
    no.known = true;
    const candle = candleOf(s);
    candle.state = 'lit';
    rememberHurt(a, candle);
    const b = addCritter(s)!;
    copyWord(a, b, 'candle');
    copyWord(a, b, 'no');
    const ev: SimEvent[] = [];
    for (let t = 0; t < ticks(10 * 60); t++) {
      if (candle.state !== 'lit') candle.state = 'lit';
      for (const e of step(s)) ev.push(e);
    }
    touches += ev.filter((e) => e.type === 'effect' && e.who === b.id && e.target === 'candle' && ['push', 'hit', 'eat', 'grab', 'carry', 'throw'].includes(e.verb)).length;
    warned += ev.filter((e) => e.type === 'said' && e.to === b.id).length;
    followed += ev.filter((e) => e.type === 'followed' && e.who === b.id && e.how === 'warn').length;
  }
  return { touches, warned, followed };
}
{
  const on = warnRun(true);
  const off = warnRun(false);
  console.log(`3. "no candle", 10 min x ${N}: the newcomer touched the lit candle ${on.touches} times with warnings (${on.warned} warnings, ${on.followed} followed), ${off.touches} without`);
}

}
// ---- 4. Calling the other over: the first knows the newcomer's name, the newcomer knows it as its own --------------------
function callRun(call: boolean, above = defaultGenome().social.callAbove): { calls: number; followed: number; closeShare: number; lonely: number } {
  let calls = 0;
  let followed = 0;
  let close = 0;
  let total = 0;
  let lonelySum = 0;
  for (let seed = 1; seed <= N; seed++) {
    const s = fresh(
      seed,
      genome((g) => {
        g.social.callEverySec = call ? g.social.callEverySec : 0;
        g.social.callAbove = above;
      }),
    );
    teachNoun(s, 'ball', 'bo');
    const a = s.critters[0];
    const b = addCritter(s)!;
    copyWord(a, b, 'bo', { kind: 'who', index: WHO.indexOf('self') });
    a.lang.words.find((w) => w.text === 'bo')!.noun.fill(0);
    a.lang.words.find((w) => w.text === 'bo')!.noun[CRITTER] = 1;
    for (let t = 0; t < ticks(20 * 60); t++) {
      for (const e of step(s)) {
        if (e.type === 'said' && e.to === b.id) calls++;
        if (e.type === 'followed' && e.how === 'call') followed++;
      }
      if (t % 10 === 0) {
        total++;
        if (closeTo(a, b)) close++;
        lonelySum += a.chem.drives[LONELY];
      }
    }
  }
  return { calls, followed, closeShare: close / total, lonely: lonelySum / total };
}
{
  const off = callRun(false);
  const only = ARG === 'calls';
  for (const above of only ? [0.5, 0.25, 0.1] : [defaultGenome().social.callAbove]) {
    const on = callRun(true, above);
    console.log(`4. Calling (callAbove ${above}), 20 min x ${N}: ${on.calls} calls, ${on.followed} came over; close ${(on.closeShare * 100).toFixed(0)}% of the time with calls, ${(off.closeShare * 100).toFixed(0)}% without; the caller's mean loneliness ${on.lonely.toFixed(2)}, ${off.lonely.toFixed(2)} without`);
  }
}
