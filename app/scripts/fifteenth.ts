// Measurements for pass 15, the words pass (NEXT-PASS.md, "when a critter learns the wrong word" and "praise and scold
// words", 11/21). Run with: node scripts/fifteenth.ts [part]. Needs Node 23.6 or newer.
//
// Parts: fix (a firmly wrong word fixed with scold and pat), starve (a wrong "eat" never kills it by itself). With no
// part, all of them.
//
// Everything uses the scripted player in src/core/testkit.ts, which only does what a person could do.

import { createSim, step, run } from '../src/core/sim.ts';
import { defaultGenome } from '../src/core/genome.ts';
import type { Genome } from '../src/core/genome.ts';
import { meaningName, meaningOf } from '../src/core/language.ts';
import { NOTICE_SEC, handFeed, knows, runUntil, teachVerbByPat, ticks, typeAndSay } from '../src/core/testkit.ts';
import type { SimEvent, SimState, VerbName } from '../src/core/types.ts';
import { DRIVES, TICK_HZ, VERBS } from '../src/core/types.ts';

const N = Number((globalThis as { process?: { env?: Record<string, string> } }).process?.env?.N ?? 30);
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
const word = (s: SimState, text: string) => s.lang.words.find((w) => w.text === text);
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
    if (runUntil(s, () => s.pet.action === V('jump') && s.pet.phase === 'act', ticks(10))) {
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
        if (s.pet.action === V('eat')) {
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
    const giveUp = Math.max(s.lang.pending.until, s.tick + ticks(10));
    let answered = false;
    while (s.tick < giveUp && !answered) {
      const doing = runUntil(s, () => (s.pet.action === V('jump') || s.pet.action === V('eat')) && s.pet.phase === 'act', giveUp - s.tick, events);
      if (!doing) break;
      const what = s.pet.action;
      run(s, ticks(NOTICE_SEC));
      if (s.pet.action !== what) continue;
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
      const s = createSim(seed, defaultGenome(), 'full');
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
      const s = createSim(seed, defaultGenome(), 'full');
      run(s, ticks(5));
      if (wrongEat(s) < 0) continue;
      for (let t = 0; t < ticks(600) && !s.pet.dead; t++) {
        const say = told && t % ticks(10) === 0 && s.chem.drives[H] >= 0.6;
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

const parts: Record<string, () => void> = { fix: fixPart, starve: starvePart };
const only = (globalThis as { process?: { argv?: string[] } }).process?.argv?.[2];
for (const [name, f] of Object.entries(parts)) if (!only || only === name) f();
export type { Genome };
