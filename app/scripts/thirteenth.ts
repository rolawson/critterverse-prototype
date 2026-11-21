// Measurements for the thirteenth pass (NEXT-PASS.md, 11/20). Run with: node scripts/thirteenth.ts [part]
// Kept apart from measure.ts (another session was changing that one during this pass). Needs Node 23.6 or newer.
//
// Parts: alone (deaths and lying down), candle (the burn lesson), plant, urn, glimmer, lamp, letdown, jack, corners,
// teach. With no part, all of them.
//
// Everything uses the scripted player in src/core/testkit.ts, which only does what a person could do.

import { createSim, step, run, inSight } from '../src/core/sim.ts';
import { defaultGenome } from '../src/core/genome.ts';
import type { Genome } from '../src/core/genome.ts';
import { teachNoun, teachVerbByPat, ticks } from '../src/core/testkit.ts';
import type { Command, SimEvent, SimState, VerbName } from '../src/core/types.ts';
import { CLASSES, DRIVES, FEELINGS, TICK_HZ, VERBS } from '../src/core/types.ts';

const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);
const D = (n: string): number => DRIVES.indexOf(n as (typeof DRIVES)[number]);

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
const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind);

/** How a player looks after it (all optional): the twelfth pass's light touch is pat 30, feed 0.6, refill 10. */
export interface Care {
  patEverySec?: number;
  feedAbove?: number;
  refillAfterSec?: number;
  /** Refill the urn too, this long after it empties (thirteenth pass). */
  urnAfterSec?: number;
  /** Fed by hand whenever it is a little hungry (0.5) for this long first, then left alone. */
  fedFirstSec?: number;
}

export interface Life {
  died: boolean;
  diedAtSec: number;
  diedOf: string;
  lowSec: number[];
  restTicks: number;
  sleepTicks: number;
  sleeps: number;
  lastSec: number;
  events: SimEvent[];
  /** Seconds spent at each place (a 10-step bucket of the room). */
  where: number[];
  final: SimState;
}

/** A newborn in the full room for `sec` seconds, with whatever care is given, watching what it does. */
export function life(seed: number, sec: number, care: Care = {}, genome?: Genome, keepEvents = false, each?: (s: SimState, ev: SimEvent[]) => void): Life {
  const s = createSim(seed, genome, 'full');
  if (care.fedFirstSec) {
    for (let t = 0; t < ticks(care.fedFirstSec); t++) {
      const feed = t % ticks(5) === 0 && s.chem.drives[D('hunger')] >= 0.5 && s.objects.some((o) => o.kind === 'food' && o.present) && !(VERBS[s.pet.action] === 'eat' && s.pet.phase === 'act');
      step(s, feed ? [{ type: 'feed' }] : t % ticks(30) === 0 ? [{ type: 'pat' }] : []);
    }
  }
  const r: Life = { died: false, diedAtSec: -1, diedOf: '', lowSec: DRIVES.map(() => 0), restTicks: 0, sleepTicks: 0, sleeps: 0, lastSec: sec, events: [], where: [], final: s };
  const bowl = thing(s, 'soup');
  const urn = thing(s, 'urn');
  let bowlEmptySince = -1;
  let urnEmptySince = -1;
  const REST = VERBS.indexOf('rest');
  const SLEEP = VERBS.indexOf('sleep');
  for (let t = 0; t < ticks(sec) && !s.pet.dead; t++) {
    const commands: Command[] = [];
    if (care.patEverySec && t > 0 && t % ticks(care.patEverySec) === 0) commands.push({ type: 'pat' });
    if (care.feedAbove !== undefined && t % ticks(5) === 0 && s.chem.drives[D('hunger')] >= care.feedAbove && !(VERBS[s.pet.action] === 'eat' && s.pet.phase === 'act') && s.objects.some((o) => o.kind === 'food' && o.present)) commands.push({ type: 'feed' });
    if (care.refillAfterSec !== undefined && bowl && bowl.state === 'empty') {
      if (bowlEmptySince < 0) bowlEmptySince = t;
      if (t - bowlEmptySince >= ticks(care.refillAfterSec)) {
        commands.push({ type: 'toggle', id: bowl.id });
        bowlEmptySince = -1;
      }
    }
    if (care.urnAfterSec !== undefined && urn && urn.state === 'empty') {
      if (urnEmptySince < 0) urnEmptySince = t;
      if (t - urnEmptySince >= ticks(care.urnAfterSec)) {
        commands.push({ type: 'toggle', id: urn.id });
        urnEmptySince = -1;
      }
    }
    const ev = step(s, commands);
    for (const e of ev) {
      if (keepEvents) r.events.push(e);
      if (e.type === 'died') {
        r.died = true;
        r.diedAtSec = s.tick / TICK_HZ;
        r.diedOf = e.drive;
        r.lastSec = s.tick / TICK_HZ;
      }
      if (e.type === 'sleep' && e.asleep) r.sleeps++;
    }
    each?.(s, ev);
    for (let d = 0; d < DRIVES.length; d++) if (s.pet.low[d] > 0) r.lowSec[d] += 1 / TICK_HZ;
    if (s.pet.phase === 'act' && s.pet.action === REST) r.restTicks++;
    if (s.pet.phase === 'act' && s.pet.action === SLEEP) r.sleepTicks++;
    const bucket = Math.floor(s.pet.x / 10);
    r.where[bucket] = (r.where[bucket] ?? 0) + 1 / TICK_HZ;
  }
  r.final = s;
  return r;
}

export const LIGHT_TOUCH: Care = { patEverySec: 30, feedAbove: 0.6, refillAfterSec: 10 };

function deaths(title: string, rs: Life[]): void {
  const died = rs.filter((r) => r.died);
  const of: Record<string, number> = {};
  for (const r of died) of[r.diedOf] = (of[r.diedOf] ?? 0) + 1;
  const minutes = rs.map((r) => r.lastSec / 60);
  const perMin = (f: (r: Life) => number): string => fmt(mean(rs.map((r, i) => f(r) / minutes[i])), 2);
  console.log(
    `${title}: died ${died.length}/30` +
      (died.length ? ` (median at ${fmt(median(died.map((r) => r.diedAtSec)) / 60)} min; of ${Object.entries(of).map(([k, v]) => `${FEELINGS[k as (typeof DRIVES)[number]]} ${v}`).join(', ')})` : ''),
  );
  console.log(`  lying down ${perMin((r) => (r.restTicks + r.sleepTicks) / TICK_HZ)} s a minute (rests ${perMin((r) => r.restTicks / TICK_HZ)} s, asleep ${perMin((r) => r.sleepTicks / TICK_HZ)} s); sleeps ${perMin((r) => r.sleeps)} a minute`);
  console.log(`  time in each low state, mean s a pet (pets ever in it): ${DRIVES.map((d, i) => `${FEELINGS[d]} ${fmt(mean(rs.map((r) => r.lowSec[i])), 0)} (${rs.filter((r) => r.lowSec[i] > 0).length})`).join(', ')}`);
}

function alone(): void {
  console.log('\n== Section 1: how harsh (full room, 30 newborns, 20 minutes) ==');
  deaths('left alone', SEEDS.map((seed) => life(seed, 1200)));
  deaths('a light touch (a pat every 30 s, the apple held out at 0.6, soup refilled)', SEEDS.map((seed) => life(seed, 1200, LIGHT_TOUCH)));
  deaths('fed by hand for 5 minutes, then alone 20', SEEDS.map((seed) => life(seed, 1200, { fedFirstSec: 300 })));
}

/**
 * Section 6: the burn lesson. Touches of the candle (push, hit, bite, grab, carry, throw) a minute, a newborn alone with
 * the jack taken out, the candle lit from the start or never lit; and its touches of other things. With the spread on
 * (today) and off (painSpreads 0, as before this pass).
 */
function candle(): void {
  console.log('\n== Section 6: learning to leave the lit candle alone (full room, jack taken out, death off, 30 pets, 10 minutes) ==');
  const TOUCH = new Set(['push', 'hit', 'eat', 'grab', 'carry', 'throw']);
  const MIN = 10;
  const trial = (seed: number, lit: boolean, spread: boolean) => {
    // (Death switched off, as there was none in the ninth pass: a dead pet touches nothing.)
    const g = defaultGenome();
    g.low.deathAfterSec = 0;
    if (!spread) g.brain.painSpreads = 0;
    const s = createSim(seed, g, 'full');
    const c = thing(s, 'candle')!;
    const jack = thing(s, 'jack')!;
    jack.present = false;
    jack.returnsAt = -1;
    if (lit) step(s, [{ type: 'toggle', id: c.id }]);
    const touches = new Array(MIN).fill(0);
    const others: Record<string, number> = {};
    const byVerb: Record<string, number> = {};
    let burns = 0;
    let glowSec = 0;
    for (let t = 0; t < ticks(60 * MIN); t++) {
      for (const e of step(s)) {
        if (e.type !== 'effect' || !TOUCH.has(e.verb)) continue;
        const m = Math.floor(t / ticks(60));
        if (e.target === 'candle' || e.target === 'lit candle') {
          touches[m]++;
          if (m >= 7) byVerb[e.verb] = (byVerb[e.verb] ?? 0) + 1;
          if (e.target === 'lit candle') burns++;
        } else if (m >= 5) others[e.target] = (others[e.target] ?? 0) + 1;
      }
      const d = Math.abs(c.x - s.pet.x);
      if (lit && d > s.genome.body.reach && d <= s.genome.world.candleLightRange && s.pet.perch < 0) glowSec += 1 / TICK_HZ;
    }
    return { touches, others, byVerb, burns, glowSec };
  };
  const report = (title: string, rs: ReturnType<typeof trial>[]) => {
    const per = (from: number, to: number) => mean(rs.map((r) => r.touches.slice(from, to).reduce((a, b) => a + b, 0) / (to - from)));
    const other = (cls: string) => mean(rs.map((r) => (r.others[cls] ?? 0) / 5));
    const verbs: Record<string, number> = {};
    for (const r of rs) for (const [k, v] of Object.entries(r.byVerb)) verbs[k] = (verbs[k] ?? 0) + v;
    console.log(`${title}: ${fmt(per(0, 2), 2)}/min in minutes 1-2, ${fmt(per(7, 10), 2)}/min in minutes 8-10 (by way, minutes 8-10, all pets: ${Object.entries(verbs).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}); burns a pet ${fmt(mean(rs.map((r) => r.burns)), 1)}; in the glow ${fmt(mean(rs.map((r) => r.glowSec)), 0)} s`);
    console.log(`  by minute: ${Array.from({ length: MIN }, (_, m) => fmt(mean(rs.map((r) => r.touches[m])), 2)).join(' ')}`);
    console.log(`  touches of other things a minute, minutes 6-10: ${['ball', 'bed', 'food', 'doll', 'soup', 'plant', 'water'].map((k) => `${k} ${fmt(other(k), 2)}`).join(', ')}`);
    return [per(7, 10), per(2, 10)];
  };
  const unlit = report('never lit', SEEDS.map((seed) => trial(seed, false, true)));
  const before = report('lit, the lesson one action at a time (painSpreads 0)', SEEDS.map((seed) => trial(seed, true, false)));
  const after = report('lit, the lesson spreads (today)', SEEDS.map((seed) => trial(seed, true, true)));
  console.log(`target: lit, minutes 8-10, under a third of never lit (${fmt(unlit[0] / 3, 2)}): one at a time ${fmt(before[0], 2)}, spreading ${fmt(after[0], 2)}`);
  console.log(`  minutes 3-10 (never lit ${fmt(unlit[1], 2)}, a third of it ${fmt(unlit[1] / 3, 2)}): one at a time ${fmt(before[1], 2)}, spreading ${fmt(after[1], 2)}`);
}

/** Section 15's numbers as they were before this pass: walking 0.0001 a step, exercise 0.005, nothing for grabbing or carrying. */
export function untired(g: Genome = defaultGenome()): Genome {
  g.body.walkTirePerUnit = 0.0001;
  g.body.exerciseTire = 0.005;
  g.body.grabTire = 0;
  g.body.carryTirePerUnit = 0;
  return g;
}

/** Section 15: how often it sleeps, and what that does, with getting about tiring it (today) and not (before). */
function tiring(): void {
  console.log('\n== Section 15: getting about tires it (full room, 30 newborns, 20 minutes) ==');
  for (const [name, g] of [['before (walk 0.0001, exercise 0.005)', () => untired()], ['today (walk 0.0002, exercise 0.03, grab 0.01, carry 0.0001)', () => defaultGenome()]] as const) {
    deaths(`left alone, ${name}`, SEEDS.map((seed) => life(seed, 1200, {}, g())));
    deaths(`a light touch, ${name}`, SEEDS.map((seed) => life(seed, 1200, { ...LIGHT_TOUCH, urnAfterSec: 10 }, g())));
  }
}

const parts: Record<string, () => void> = { alone, candle, tiring };
const only = (globalThis as { process?: { argv?: string[] } }).process?.argv?.[2];
for (const [name, f] of Object.entries(parts)) if (!only || only === name) f();
// (Unused helpers kept for the parts still to come.)
void run;
void inSight;
void teachNoun;
void teachVerbByPat;
void CLASSES;
void defaultGenome;
export type { VerbName };
