// Measurements for pass 15, the words pass (NEXT-PASS.md, "when a critter learns the wrong word" and "praise and scold
// words", 11/21). Run with: node scripts/fifteenth.ts [part]. Needs Node 23.6 or newer.
//
// Parts: fix (a firmly wrong word fixed with scold and pat), starve (a wrong "eat" never kills it by itself), pair (a
// praise or scold word learned by saying it after the cry, no pat), wear (its pull after 20 unbacked uses), voice
// (teaching by "good" instead of Pat), nocandle ("no candle" at each touch of the candle), near (misspelling a word a
// third of the time). With no part, all of them.
//
// Everything uses the scripted player in src/core/testkit.ts, which only does what a person could do.

import { createSim, deserialize, serialize, step, run } from '../src/core/sim.ts';
import { defaultGenome } from '../src/core/genome.ts';
import type { Genome } from '../src/core/genome.ts';
import { meaningName, meaningOf } from '../src/core/language.ts';
import { NOTICE_SEC, handFeed, knows, provokeYelp, runUntil, teachNoun, teachVerbByPat, ticks, typeAndSay } from '../src/core/testkit.ts';
import type { ClassName, Command, SimEvent, SimState, VerbName, YelpName } from '../src/core/types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS } from '../src/core/types.ts';

const ENV = (globalThis as { process?: { env?: Record<string, string> } }).process?.env ?? {};
const N = Number(ENV.N ?? 30);
/** The default genome, with PATCH (JavaScript run on `g`, e.g. "g.lang.cryPairShare=0.5") applied, for trying numbers. */
function defaultGenomePatched(): Genome {
  const g = defaultGenome();
  if (ENV.PATCH) new Function('g', ENV.PATCH)(g);
  return g;
}
const SEEDS = Array.from({ length: N }, (_, i) => i + 1);

function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}
function fmt(x: number, digits = 1): string {
  return Number.isNaN(x) ? 'n/a' : x.toFixed(digits);
}
function counts(xs: number[]): string {
  const c: Record<number, number> = {};
  for (const x of xs) c[x] = (c[x] ?? 0) + 1;
  return Object.entries(c)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');
}
const V = (v: VerbName): number => VERBS.indexOf(v);
const word = (s: SimState, text: string) => s.critters[0].lang.words.find((w) => w.text === text);
const means = (s: SimState, text: string): string => {
  const w = word(s, text);
  const m = w ? meaningOf(w) : null;
  return m ? `${meaningName(m)}${w!.known ? '' : '?'} ${m.strength.toFixed(2)}` : 'none';
};

/**
 * A word learned wrong, and used: "eat" taught by say-then-pat while it jumped, then said and patted each time it jumps,
 * `uses` times. Returns the strength of "eat" = jump, or -1 if it didn't take.
 */
function wrongEat(s: SimState, uses = 5): number {
  const r = teachVerbByPat(s, 'jump', 'eat');
  if (!r.learned) return -1;
  for (let i = 0; i < uses; i++) {
    typeAndSay(s, 'eat');
    if (runUntil(s, () => s.critters[0].pet.action === V('jump') && s.critters[0].pet.phase === 'act', ticks(10))) {
      run(s, ticks(NOTICE_SEC));
      step(s, [{ type: 'pat' }]);
    }
    run(s, ticks(3));
  }
  const w = word(s, 'eat');
  const m = w ? meaningOf(w) : null;
  return m && m.kind === 'verb' && m.index === V('jump') && w!.known ? m.strength : -1;
}

interface Fix {
  fixed: boolean;
  corrections: number;
  scolds: number;
  pats: number;
  says: number;
  seconds: number;
  tilts: number;
}

/**
 * The player fixes it with pat and scold: say "eat"; scold when it jumps; pat when it eats; say it again when it gives up
 * or after an answer. A correction is one scold or one pat. `show`: after a scold, the player also shows it, saying "eat"
 * with the apple held to its mouth, then pats while it chews.
 */
function fixEat(s: SimState, show: boolean, maxCorrections = 8): Fix {
  const r: Fix = { fixed: false, corrections: 0, scolds: 0, pats: 0, says: 0, seconds: 0, tilts: 0 };
  const start = s.tick;
  const events: SimEvent[] = [];
  const done = (): boolean => knows(s, 'eat', 'verb', 'eat');
  let scoldedLast = false;
  while (r.corrections < maxCorrections && !done() && s.tick - start < ticks(300)) {
    if (show && scoldedLast) {
      // Show it: the apple to its mouth, "eat" while it chews, pat.
      runUntil(s, () => s.objects.some((o) => o.kind === 'food' && o.present), ticks(15), events);
      if (handFeed(s, events)) {
        for (const e of typeAndSay(s, 'eat')) events.push(e);
        r.says++;
        run(s, ticks(NOTICE_SEC));
        if (s.critters[0].pet.action === V('eat')) {
          for (const e of step(s, [{ type: 'pat' }])) events.push(e);
          r.pats++;
          r.corrections++;
        }
      }
      scoldedLast = false;
      run(s, ticks(2));
      continue;
    }
    for (const e of typeAndSay(s, 'eat')) events.push(e);
    r.says++;
    const giveUp = Math.max(s.critters[0].lang.pending.until, s.tick + ticks(10));
    let answered = false;
    while (s.tick < giveUp && !answered) {
      const doing = runUntil(s, () => (s.critters[0].pet.action === V('jump') || s.critters[0].pet.action === V('eat')) && s.critters[0].pet.phase === 'act', giveUp - s.tick, events);
      if (!doing) break;
      const what = s.critters[0].pet.action;
      run(s, ticks(NOTICE_SEC));
      if (s.critters[0].pet.action !== what) continue;
      for (const e of step(s, [{ type: what === V('jump') ? 'scold' : 'pat' }])) events.push(e);
      r.corrections++;
      if (what === V('jump')) r.scolds++;
      else r.pats++;
      scoldedLast = what === V('jump');
      answered = true;
    }
    run(s, ticks(2));
  }
  r.fixed = done();
  r.seconds = (s.tick - start) / TICK_HZ;
  r.tilts = events.filter((e) => e.type === 'tilt').length;
  return r;
}

/** Afterwards: told "eat" three times (a while apart, the apple there), how many times it eats within 8 s. */
function obeysEat(s: SimState): number {
  let ate = 0;
  for (let i = 0; i < 3; i++) {
    run(s, ticks(20));
    runUntil(s, () => s.objects.some((o) => o.kind === 'food' && o.present), ticks(15));
    typeAndSay(s, 'eat');
    const ev: SimEvent[] = [];
    runUntil(s, () => ev.some((e) => e.type === 'decided' && e.verb === 'eat'), ticks(8), ev);
    if (ev.some((e) => e.type === 'decided' && e.verb === 'eat')) ate++;
  }
  return ate;
}

function fixPart(): void {
  console.log(`\n== A firmly wrong word, fixed with scold and pat (full room, ${SEEDS.length} pets) ==`);
  console.log('"eat" taught for jumping (say, pat when it jumps), then used 5 times (said, patted when it jumped). The player wants it to mean eat.');
  for (const show of [false, true]) {
    const all: Fix[] = [];
    const strengths: number[] = [];
    let notWrong = 0;
    const left: Record<string, number> = {};
    const obeyed: number[] = [];
    for (const seed of SEEDS) {
      const s = createSim(seed, defaultGenomePatched(), 'full');
      run(s, ticks(5));
      const strength = wrongEat(s);
      if (strength < 0) {
        notWrong++;
        continue;
      }
      strengths.push(strength);
      const r = fixEat(s, show);
      all.push(r);
      if (!r.fixed) left[means(s, 'eat')] = (left[means(s, 'eat')] ?? 0) + 1;
      else obeyed.push(obeysEat(s));
    }
    const fixed = all.filter((r) => r.fixed);
    const how = show ? 'scold when it jumps, then show it (the apple to its mouth, "eat", pat)' : 'say "eat"; scold when it jumps, pat when it eats';
    console.log(`${how}:`);
    console.log(`  wrong to start with: ${all.length}/${SEEDS.length} (median strength of "eat" = jump ${fmt(median(strengths), 2)}; ${notWrong} didn't take)`);
    console.log(`  fixed: ${fixed.length}/${all.length}; corrections (scolds + pats) median ${fmt(median(fixed.map((r) => r.corrections)), 0)} [${counts(fixed.map((r) => r.corrections))}]`);
    console.log(`  of them scolds median ${fmt(median(fixed.map((r) => r.scolds)), 0)}, pats ${fmt(median(fixed.map((r) => r.pats)), 0)}; times said ${fmt(median(fixed.map((r) => r.says)), 0)}; median ${fmt(median(fixed.map((r) => r.seconds)), 0)} s; head tilts ${fmt(median(all.map((r) => r.tilts)), 0)} a pet`);
    if (Object.keys(left).length) console.log(`  not fixed, "eat" means: ${JSON.stringify(left)}`);
    if (obeyed.length) console.log(`  afterwards, told "eat" 3 times: chose to eat within 8 s ${obeyed.reduce((a, b) => a + b, 0)}/${obeyed.length * 3}`);
  }
}

/**
 * A wrong word never kills it by itself: "eat" means jump, and the player says "eat" whenever it is hungry (0.6), every
 * 10 s, and does nothing else for 10 minutes. Against a pet never told anything.
 */
function starvePart(): void {
  console.log(`\n== A wrong "eat" doesn't starve it (full room, ${SEEDS.length} pets, 10 minutes) ==`);
  const H = DRIVES.indexOf('hunger');
  for (const told of [false, true]) {
    let died = 0;
    let diedHungry = 0;
    let meals = 0;
    const of: Record<string, number> = {};
    for (const seed of SEEDS) {
      const s = createSim(seed, defaultGenomePatched(), 'full');
      run(s, ticks(5));
      if (wrongEat(s) < 0) continue;
      for (let t = 0; t < ticks(600) && !s.critters[0].pet.dead; t++) {
        const say = told && t % ticks(10) === 0 && s.critters[0].chem.drives[H] >= 0.6;
        for (const e of step(s, say ? [{ type: 'say', text: 'eat' }] : [])) {
          if (e.type === 'effect' && e.verb === 'eat' && e.target === 'food') meals++;
          if (e.type === 'died') {
            died++;
            of[e.drive] = (of[e.drive] ?? 0) + 1;
            if (e.drive === 'hunger') diedHungry++;
          }
        }
      }
    }
    console.log(`${told ? 'told "eat" (meaning jump) whenever hungry' : 'never told'}: died ${died}/${SEEDS.length} (${diedHungry} hungry; all: ${JSON.stringify(of)}), apples eaten ${meals}`);
  }
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
}
const fork = (s: SimState): SimState => deserialize(serialize(s));

/**
 * A word for a cry by pairing alone: make it cry (a scolding for hurt, three quick pats for delighted), say the word
 * straight after, no pat; wait until it can cry again; repeat. Returns the pairings it took, or -1.
 */
function teachCryByPairing(s: SimState, cry: YelpName, text: string, max = 8): number {
  let tries = 0;
  for (let n = 1; n <= max; n++) {
    if (++tries > 3 * max) return -1;
    runUntil(s, () => s.tick >= s.critters[0].pet.yelpReadyAt, ticks(40));
    const ev = provokeYelp(s, cry);
    if (!ev.some((e) => e.type === 'yelped' && e.kind === cry)) {
      // (It didn't cry: a word still on its mind made that an answer, or it was asleep. Wait and try again.)
      n--;
      run(s, ticks(3));
      continue;
    }
    typeAndSay(s, text);
    if (knows(s, text, 'yelp', cry)) return n;
    run(s, ticks(1));
  }
  return -1;
}

function pairPart(): void {
  console.log(`\n== A praise or scold word by pairing alone: the cry, the word straight after, no pat (full room, ${SEEDS.length} pets) ==`);
  for (const [cry, text] of [['hurt', 'no'], ['delighted', 'good']] as const) {
    const took: number[] = [];
    let failed = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, defaultGenomePatched(), 'full');
      run(s, ticks(5));
      const n = teachCryByPairing(s, cry, text);
      if (n < 0) failed++;
      else took.push(n);
    }
    console.log(`"${text}" for its ${cry} cry: learned ${took.length}/${SEEDS.length}; pairings median ${fmt(median(took), 0)} [${counts(took)}]; not in 8: ${failed}`);
  }
}

function wearPart(): void {
  console.log(`\n== Its praise word, said 20 times and never backed with a pat (full room, ${SEEDS.length} pets) ==`);
  const first: number[] = [];
  const last: number[] = [];
  const back: number[] = [];
  for (const seed of SEEDS) {
    const s = createSim(seed, defaultGenomePatched(), 'full');
    run(s, ticks(5));
    if (teachCryByPairing(s, 'delighted', 'good') < 0) continue;
    run(s, ticks(10));
    const reward = (): number => {
      const ev = typeAndSay(s, 'good');
      run(s, ticks(5));
      return ev.filter((e) => e.type === 'reward' && e.source === '"good"').reduce((a, e) => a + (e.type === 'reward' ? e.amount : 0), 0);
    };
    first.push(reward());
    for (let i = 0; i < 19; i++) reward();
    last.push(reward());
    // Then backed three times (said, and a pat straight after): it comes back.
    for (let i = 0; i < 3; i++) {
      typeAndSay(s, 'good');
      run(s, ticks(0.5));
      step(s, [{ type: 'pat' }]);
      run(s, ticks(5));
    }
    back.push(reward());
  }
  console.log(`reward from "good": first ${fmt(mean(first), 3)}; the 21st, after 20 unbacked ${fmt(mean(last), 3)} (${fmt((100 * mean(last)) / mean(first), 0)}% of the first; target under 50%); then backed 3 times with a pat ${fmt(mean(back), 3)}`);
}

/** Teach an action the dog-training way, but say the praise word instead of pressing Pat. */
function teachVerbByVoice(s: SimState, verb: VerbName, text: string, praise: string, maxReps = 8): { learned: boolean; seconds: number } {
  const v = V(verb);
  const start = s.tick;
  for (let rep = 1; rep <= maxReps; rep++) {
    typeAndSay(s, text);
    if (knows(s, text, 'verb', verb)) return { learned: true, seconds: (s.tick - start) / TICK_HZ };
    const giveUpAt = s.critters[0].lang.pending.until;
    while (s.tick <= giveUpAt) {
      if (!runUntil(s, () => s.critters[0].pet.action === v && s.critters[0].pet.phase === 'act', giveUpAt - s.tick)) break;
      // Notice, as for Pat, and only if it is still at it, say the word (a short word, spoken: a moment more than a click).
      run(s, ticks(NOTICE_SEC));
      if (s.critters[0].pet.action !== v) continue;
      step(s, [{ type: 'listen' }]);
      run(s, ticks(Number(ENV.SPEAK ?? 0.3)));
      step(s, [{ type: 'say', text: praise }]);
      if (knows(s, text, 'verb', verb)) return { learned: true, seconds: (s.tick - start) / TICK_HZ };
      run(s, ticks(0.5));
    }
  }
  return { learned: false, seconds: (s.tick - start) / TICK_HZ };
}

function voicePart(): void {
  console.log(`\n== Teaching by voice: "good" instead of Pat (full room, ${SEEDS.length} pets that learned "good" by pairing) ==`);
  const verbs: VerbName[] = ['push', 'jump', 'look', 'hit', 'come'];
  const pat: Record<string, number[]> = {};
  const voice: Record<string, number[]> = {};
  const failed: Record<string, [number, number]> = {};
  const nounPat: number[] = [];
  const nounVoice: number[] = [];
  let ready = 0;
  for (const seed of SEEDS) {
    const s = createSim(seed, defaultGenomePatched(), 'full');
    run(s, ticks(5));
    if (teachCryByPairing(s, 'delighted', 'good') < 0) continue;
    ready++;
    run(s, ticks(20));
    for (const verb of verbs) {
      const a = teachVerbByPat(fork(s), verb, verb);
      const b = teachVerbByVoice(fork(s), verb, verb, 'good');
      (pat[verb] ??= []).push(a.learned ? a.seconds : NaN);
      (voice[verb] ??= []).push(b.learned ? b.seconds : NaN);
      failed[verb] ??= [0, 0];
      if (!a.learned) failed[verb][0]++;
      if (!b.learned) failed[verb][1]++;
    }
    // A thing: point at the ball, say "ball", then Pat, or "good".
    const n1 = fork(s);
    nounPat.push(teachNoun(n1, 'ball', 'ball', { pat: true }).reps);
    const n2 = fork(s);
    let reps = 0;
    for (let rep = 1; rep <= 6 && !knows(n2, 'ball', 'noun', 'ball'); rep++) {
      reps = rep;
      runUntil(n2, () => n2.objects.some((o) => o.kind === 'ball' && o.present), ticks(15));
      step(n2, [{ type: 'point', cls: CLASSES.indexOf('ball') }]);
      runUntil(n2, () => n2.critters[0].pet.attention === CLASSES.indexOf('ball'), ticks(2));
      typeAndSay(n2, 'ball');
      if (!knows(n2, 'ball', 'noun', 'ball')) typeAndSay(n2, 'good', 0.3);
      run(n2, ticks(2));
    }
    nounVoice.push(knows(n2, 'ball', 'noun', 'ball') ? reps : 99);
  }
  const ok = (xs: number[]) => xs.filter((x) => !Number.isNaN(x));
  const pm: number[] = [];
  const vm: number[] = [];
  for (const verb of verbs) {
    const a = median(ok(pat[verb]));
    const b = median(ok(voice[verb]));
    pm.push(a);
    vm.push(b);
    console.log(`"${verb}": with Pat median ${fmt(a)} s (failed ${failed[verb][0]}), with "good" ${fmt(b)} s (failed ${failed[verb][1]})`);
    if (ENV.V) console.log(`  Pat ${pat[verb].map((x) => fmt(x, 0)).join(' ')}\n  good ${voice[verb].map((x) => fmt(x, 0)).join(' ')}`);
  }
  const P = median(pm);
  const Q = median(vm);
  console.log(`median of the medians: Pat ${fmt(P)} s, "good" ${fmt(Q)} s; pets ready: ${ready}/${SEEDS.length}`);
  // (The times bunch at 2 to 3 s and again past 8 s, so a median can jump between the bunches: the mean over the lessons
  // both ways learned, pet by pet, is the fairer comparison.)
  let sumP = 0;
  let sumQ = 0;
  let pairs = 0;
  for (const verb of verbs) {
    pat[verb].forEach((a, i) => {
      const b = voice[verb][i];
      if (Number.isNaN(a) || Number.isNaN(b)) return;
      sumP += a;
      sumQ += b;
      pairs++;
    });
  }
  const fails = verbs.reduce((n, v) => n + failed[v][1], 0);
  console.log(`mean over the ${pairs} lessons learned both ways: Pat ${fmt(sumP / pairs)} s, "good" ${fmt(sumQ / pairs)} s (${fmt((100 * (sumQ - sumP)) / sumP, 0)}% ${sumQ >= sumP ? 'slower' : 'faster'}; target within 20%); lessons failed by voice ${fails}, with Pat ${verbs.reduce((n, v) => n + failed[v][0], 0)}`);
  console.log(`"ball" (point, say, then Pat or "good"): goes with Pat median ${fmt(median(nounPat), 0)} (in one go ${nounPat.filter((r) => r === 1).length}/${nounPat.length}); with "good" ${fmt(median(nounVoice), 0)} (in one go ${nounVoice.filter((r) => r === 1).length}/${nounVoice.length})`);
}

/**
 * "no candle" (Rob: "no" and a thing aims at the thing). Full room, jack taken out, death off, the candle unlit, as in
 * section 6's burn measure. The pet first learns "candle" (point, say, pat) and "no" (by pairing). Then 10 minutes in
 * which, each time it touches the candle, the player says "no candle" (or presses Scold, or says plain "no") a second
 * later. Against a pet taught the same and never told.
 */
function noCandlePart(): void {
  console.log(`\n== "no candle" at each touch of the unlit candle (full room, jack out, death off, ${SEEDS.length} pets, 10 minutes) ==`);
  const TOUCH = new Set(['push', 'hit', 'eat', 'grab', 'carry', 'throw']);
  const MIN = 10;
  const trial = (seed: number, answer: 'none' | 'no candle' | 'no' | 'scold') => {
    const g = defaultGenomePatched();
    g.low.deathAfterSec = 0;
    const s = createSim(seed, g, 'full');
    const jack = s.objects.find((o) => o.kind === 'jack')!;
    jack.present = false;
    jack.returnsAt = -1;
    run(s, ticks(5));
    const taught = teachNoun(s, 'candle' as ClassName, 'candle', { pat: true }).learned && teachCryByPairing(s, 'hurt', 'no') > 0;
    const touches = new Array(MIN).fill(0);
    const others: number[] = [];
    let told = 0;
    const plan = new Map<number, Command[]>();
    for (let t = 0; t < ticks(60 * MIN); t++) {
      const cmds = plan.get(t) ?? [];
      plan.delete(t);
      for (const e of step(s, cmds)) {
        if (e.type !== 'effect' || !TOUCH.has(e.verb)) continue;
        const m = Math.floor(t / ticks(60));
        if (e.target === 'candle') {
          touches[m]++;
          if (answer === 'none') continue;
          told++;
          if (answer === 'scold') plan.set(t + ticks(1), [{ type: 'scold' }]);
          else {
            plan.set(t + ticks(0.4), [{ type: 'listen' }]);
            plan.set(t + ticks(1), [{ type: 'say', text: answer }]);
          }
        } else if (m >= 5) others.push(1);
      }
    }
    return { taught, touches, others: others.length / 5, told, pull: s.critters[0].lang.words.find((w) => w.text === 'no')?.pull ?? 1 };
  };
  const per = (rs: ReturnType<typeof trial>[], from: number, to: number) => mean(rs.map((r) => r.touches.slice(from, to).reduce((a, b) => a + b, 0) / (to - from)));
  const rows: [string, ReturnType<typeof trial>[]][] = [];
  for (const answer of ['none', 'no candle', 'no', 'scold'] as const) {
    const rs = SEEDS.map((seed) => trial(seed, answer));
    rows.push([answer, rs]);
    const name = answer === 'none' ? 'never told' : answer === 'scold' ? 'Scold pressed' : `"${answer}" said`;
    console.log(`${name}: ${fmt(per(rs, 0, 2), 2)}/min in minutes 1-2, ${fmt(per(rs, 7, 10), 2)}/min in minutes 8-10; by minute ${Array.from({ length: MIN }, (_, m) => fmt(mean(rs.map((r) => r.touches[m])), 2)).join(' ')}; other touches a minute (6-10) ${fmt(mean(rs.map((r) => r.others)), 2)}; told ${fmt(mean(rs.map((r) => r.told)), 1)} times a pet; "no" pull at the end ${fmt(mean(rs.map((r) => r.pull)), 2)}; both words learned ${rs.filter((r) => r.taught).length}/${rs.length}`);
  }
  const base = per(rows[0][1], 7, 10);
  console.log(`target: "no candle", minutes 8-10, under a third of never told (${fmt(base / 3, 2)}): ${fmt(per(rows[1][1], 7, 10), 2)}`);
}

/**
 * Near-words (11/21): teaching time for "beddy" (the bed: point, say, pat) and "sleepa" (lie down: say, pat when it lies
 * down), with a player who misspells them a third of the time ("baddie", "sleepah"), against one who never does. Then
 * ten uses each: how often it is heard as the word (plainly, or asked about and patted).
 */
function nearPart(): void {
  console.log(`\n== Near-words: a player who misspells a third of the time (full room, ${SEEDS.length} pets) ==`);
  for (const misspell of [false, true]) {
    const bed: number[] = [];
    const rest: number[] = [];
    let bedFail = 0;
    let restFail = 0;
    let asked = 0;
    let plain = 0;
    let uses = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, defaultGenomePatched(), 'full');
      run(s, ticks(5));
      let said = 0;
      const spell = (right: string, wrong: string): string => (misspell && said++ % 3 === 2 ? wrong : right);
      // "beddy": point at the bed, say it, pat. Repeat up to 6 times.
      const start = s.tick;
      let ok = false;
      for (let rep = 0; rep < 6 && !ok; rep++) {
        runUntil(s, () => s.objects.some((o) => o.kind === 'bed' && o.present), ticks(15));
        const p = step(s, [{ type: 'point', cls: CLASSES.indexOf('bed') }]);
        if (p.some((e) => e.type === 'unseen')) {
          run(s, ticks(2));
          continue;
        }
        runUntil(s, () => s.critters[0].pet.attention === CLASSES.indexOf('bed'), ticks(2));
        typeAndSay(s, spell('beddy', 'baddie'));
        run(s, ticks(1));
        step(s, [{ type: 'pat' }]);
        ok = knows(s, 'beddy', 'noun', 'bed') || knows(s, 'baddie', 'noun', 'bed');
        run(s, ticks(2));
      }
      if (ok) bed.push((s.tick - start) / TICK_HZ);
      else bedFail++;
      // "sleepa" for lying down, the dog-training way.
      const r = teachVerbByPat(s, 'rest', 'sleepa', { sayText: spell('sleepa', 'sleepah') });
      if (r.learned) rest.push(r.seconds);
      else restFail++;
      // Ten uses each, misspelled a third of the time: is it heard as the word?
      for (let i = 0; i < 10; i++) {
        for (const [right, wrong] of [['beddy', 'baddie'], ['sleepa', 'sleepah']] as const) {
          const text = spell(right, wrong);
          const ev = typeAndSay(s, text);
          uses++;
          const h = ev.find((e) => e.type === 'heard');
          if (h && h.type === 'heard' && h.words.some((w) => (w.text === right || w.text === wrong) && w.known)) plain++;
          else if (s.critters[0].lang.pending.near) {
            asked++;
            run(s, ticks(NOTICE_SEC));
            step(s, [{ type: 'pat' }]);
          }
          run(s, ticks(3));
        }
      }
    }
    console.log(`${misspell ? 'misspells a third of the time' : 'never misspells'}: "beddy" median ${fmt(median(bed))} s (failed ${bedFail}); "sleepa" median ${fmt(median(rest))} s (failed ${restFail}); of ${uses} uses heard plainly ${plain}, asked about ("beddy?") ${asked}`);
  }
}

const parts: Record<string, () => void> = { fix: fixPart, starve: starvePart, pair: pairPart, wear: wearPart, voice: voicePart, nocandle: noCandlePart, near: nearPart };
const only = (globalThis as { process?: { argv?: string[] } }).process?.argv?.[2];
for (const [name, f] of Object.entries(parts)) if (!only || only === name) f();
export type { Genome };
