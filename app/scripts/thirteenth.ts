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

const parts: Record<string, () => void> = { alone };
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
