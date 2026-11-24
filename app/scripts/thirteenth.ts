// Measurements for the thirteenth pass (NEXT-PASS.md, 11/20). Run with: node scripts/thirteenth.ts [part]
// Kept apart from measure.ts (another session was changing that one during this pass). Needs Node 23.6 or newer.
//
// Parts: alone (deaths and lying down), candle (the burn lesson), plant, urn, glimmer, lamp, letdown, jack, corners,
// teach. With no part, all of them.
//
// Everything uses the scripted player in src/core/testkit.ts, which only does what a person could do.

import { createSim, step, run, inSight, letDownBy } from '../src/core/sim.ts';
import { defaultGenome } from '../src/core/genome.ts';
import type { Genome } from '../src/core/genome.ts';
import { feedOrPress, teachNoun, teachVerbByPat, ticks } from '../src/core/testkit.ts';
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
  /** Shut the jack-in-the-box again this long after it pops (thirteenth pass: left alone, it pops once and stays open). */
  jackShutAfterSec?: number;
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
      const feed = t % ticks(5) === 0 && s.critters[0].chem.drives[D('hunger')] >= 0.5 && !(VERBS[s.critters[0].pet.action] === 'eat' && s.critters[0].pet.phase === 'act');
      step(s, feed && feedOrPress(s).length > 0 ? feedOrPress(s) : t % ticks(30) === 0 ? [{ type: 'pat' }] : []); // (H2a: or press the bread box)
    }
  }
  const r: Life = { died: false, diedAtSec: -1, diedOf: '', lowSec: DRIVES.map(() => 0), restTicks: 0, sleepTicks: 0, sleeps: 0, lastSec: sec, events: [], where: [], final: s };
  const bowl = thing(s, 'soup');
  const urn = thing(s, 'urn');
  let bowlEmptySince = -1;
  let urnEmptySince = -1;
  const jack = thing(s, 'jack');
  let jackOpenSince = -1;
  const REST = VERBS.indexOf('rest');
  const SLEEP = VERBS.indexOf('sleep');
  for (let t = 0; t < ticks(sec) && !s.critters[0].pet.dead; t++) {
    const commands: Command[] = [];
    if (care.patEverySec && t > 0 && t % ticks(care.patEverySec) === 0) commands.push({ type: 'pat' });
    if (care.feedAbove !== undefined && t % ticks(5) === 0 && s.critters[0].chem.drives[D('hunger')] >= care.feedAbove && !(VERBS[s.critters[0].pet.action] === 'eat' && s.critters[0].pet.phase === 'act')) commands.push(...feedOrPress(s)); // (H2a: or press the bread box)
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
    if (care.jackShutAfterSec !== undefined && jack && jack.state === 'open') {
      if (jackOpenSince < 0) jackOpenSince = t;
      if (t - jackOpenSince >= ticks(care.jackShutAfterSec)) {
        commands.push({ type: 'toggle', id: jack.id });
        jackOpenSince = -1;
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
    for (let d = 0; d < DRIVES.length; d++) if (s.critters[0].pet.low[d] > 0) r.lowSec[d] += 1 / TICK_HZ;
    if (s.critters[0].pet.phase === 'act' && s.critters[0].pet.action === REST) r.restTicks++;
    if (s.critters[0].pet.phase === 'act' && s.critters[0].pet.action === SLEEP) r.sleepTicks++;
    const bucket = Math.floor(s.critters[0].pet.x / 10);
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
      const d = Math.abs(c.x - s.critters[0].pet.x);
      if (lit && d > s.critters[0].genome.world.candleWakesWithin && d <= s.critters[0].genome.world.candleLightRange && s.critters[0].pet.perch < 0) glowSec += 1 / TICK_HZ;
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

/**
 * Section 15's numbers as they were before this pass: walking 0.0001 a step, exercise 0.005, nothing for grabbing or
 * carrying. (Since 11/21 through the body's effort rows: the converter at 0.005 tiredness a unit, so a jump is 0.005, and
 * walking 0.02 effort a unit, 0.0001. Not exactly as it was: walking now costs hunger too, and the bed's own 0.03 is gone.)
 */
export function untired(g: Genome = defaultGenome()): Genome {
  g.body.tirePerEffort = 0.005;
  g.body.walkEffortPerUnit = 0.0001 / g.body.tirePerEffort;
  g.body.effort.grab = 0;
  g.body.effort.carry = 0;
  g.body.carryEffortPerUnit = 0;
  return g;
}

/** Section 15: how often it sleeps, and what that does, with getting about tiring it (today) and not (before). */
function tiring(): void {
  console.log('\n== Section 15: getting about tires it (full room, 30 newborns, 20 minutes) ==');
  for (const [name, g] of [['before (walk 0.0001, exercise 0.005)', () => untired()], ['today (the body\'s effort rows: walk 0.0002, a jump 0.03, grab 0.01, carry 0.0001)', () => defaultGenome()]] as const) {
    deaths(`left alone, ${name}`, SEEDS.map((seed) => life(seed, 1200, {}, g())));
    deaths(`a light touch, ${name}`, SEEDS.map((seed) => life(seed, 1200, { ...LIGHT_TOUCH, urnAfterSec: 10 }, g())));
  }
}

/** Everything the later sections ask to measure, watched in one 20-minute life alone (or with care). */
interface Watch {
  died: boolean;
  plantStageSec: Record<string, number>;
  plantLooks: Record<string, number>;
  flowersLow: number;
  flowersWell: number;
  dollToBed: [number, number];
  watered: [number, number];
  drops: number;
  grabs: number;
  lampOn: [number, number];
  lampOnSec: number;
  lampLooks: [number, number];
  letDownSec: Record<string, number>;
  emptyBowlHungrySec: number;
  pops: [number, number];
  boings: [number, number];
  cornerSec: [number, number];
  lyingSec: number;
  sleeps: number;
  minutes: number;
}

function watch(seed: number, g: Genome = defaultGenome(), care: Care = {}, setup?: (s: SimState) => void): Watch {
  const w: Watch = {
    died: false, plantStageSec: {}, plantLooks: {}, flowersLow: 0, flowersWell: 0, dollToBed: [0, 0], watered: [0, 0], drops: 0, grabs: 0,
    lampOn: [0, 0], lampOnSec: 0, lampLooks: [0, 0], letDownSec: {}, emptyBowlHungrySec: 0, pops: [0, 0], boings: [0, 0], cornerSec: [0, 0], lyingSec: 0, sleeps: 0, minutes: 20,
  };
  let first = true;
  const r = life(seed, 1200, care, g, false, (s, ev) => {
    if (first) {
      setup?.(s);
      first = false;
    }
    const half = s.tick < ticks(600) ? 0 : 1;
    const plant = thing(s, 'plant');
    const stage = plant?.state ?? '';
    if (plant?.present) w.plantStageSec[stage] = (w.plantStageSec[stage] ?? 0) + 1 / TICK_HZ;
    for (const e of ev) {
      if (e.type === 'effect') {
        if (e.verb === 'look' && (e.target === 'plant' || e.target === 'plant in flower')) w.plantLooks[stage] = (w.plantLooks[stage] ?? 0) + 1;
        if (e.note.startsWith('ate the flower (it feels')) w.flowersLow++;
        if (e.note.startsWith('ate the flower (bitter')) w.flowersWell++;
        if (e.verb === 'look' && e.target === 'glowing lamp') w.lampLooks[half]++;
        if (e.note.includes('popped out')) w.pops[half]++;
        if (e.note.includes('boinged')) w.boings[half]++;
        if (e.verb === 'grab' || e.verb === 'carry') w.grabs++;
      }
      if (e.type === 'glimmer' && e.by === 'it' && e.pair === 'doll and bed') w.dollToBed[half]++;
      if (e.type === 'watered' && e.by === 'it') w.watered[half]++;
      if (e.type === 'holding' && !e.held) w.drops++;
      if (e.type === 'toggled' && e.kind === 'lamp' && e.by === 'it' && e.state === 'on') w.lampOn[half]++;
    }
    if (thing(s, 'lamp')?.state === 'on') w.lampOnSec += 1 / TICK_HZ;
    const by = letDownBy(s, s.critters[0]);
    if (by) w.letDownSec[by.kind ?? 'nothing'] = (w.letDownSec[by.kind ?? 'nothing'] ?? 0) + 1 / TICK_HZ;
    if (!s.critters[0].pet.asleep && s.critters[0].pet.attention === CLASSES.indexOf('empty bowl') && s.critters[0].chem.drives[D('hunger')] > s.critters[0].genome.lang.feelAbove.hunger) w.emptyBowlHungrySec += 1 / TICK_HZ;
    if (s.critters[0].pet.x < 30) w.cornerSec[0] += 1 / TICK_HZ;
    if (s.critters[0].pet.x > 200) w.cornerSec[1] += 1 / TICK_HZ;
  });
  w.died = r.died;
  w.lyingSec = (r.restTicks + r.sleepTicks) / TICK_HZ;
  w.sleeps = r.sleeps;
  w.minutes = r.lastSec / 60;
  return w;
}

const watchAll = (g: () => Genome = defaultGenome, care: Care = {}, setup?: (s: SimState) => void): Watch[] => SEEDS.map((seed) => watch(seed, g(), care, setup));
const avg = (ws: Watch[], f: (w: Watch) => number, digits = 2): string => fmt(mean(ws.map(f)), digits);
const perMin = (ws: Watch[], f: (w: Watch) => number, digits = 2): string => fmt(mean(ws.map((w) => f(w) / w.minutes)), digits);
const count = (ws: Watch[], f: (w: Watch) => boolean): number => ws.filter(f).length;

/** Section 8: looks at the plant a minute, by stage; flowers eaten while low and while well. */
function plantPart(): void {
  console.log('\n== Section 8: the plant (full room, 30 newborns alone 20 min; then a light touch) ==');
  for (const [title, care] of [['left alone', {}], ['a light touch', { ...LIGHT_TOUCH, urnAfterSec: 10 }]] as const) {
    const ws = watchAll(defaultGenome, care);
    const stages = ['sprout', 'seedling', 'leafy', 'bud', 'flower'];
    const looks = stages.map((st) => {
      const sec = ws.reduce((a, w) => a + (w.plantStageSec[st] ?? 0), 0);
      const n = ws.reduce((a, w) => a + (w.plantLooks[st] ?? 0), 0);
      return `${st} ${sec > 0 ? fmt((n / sec) * 60, 2) : 'n/a'} (${fmt(sec / 60 / 30, 1)} min a pet)`;
    });
    console.log(`${title}: looks at the plant a minute, by stage: ${looks.join(', ')}`);
    console.log(`  reached flower: ${count(ws, (w) => (w.plantStageSec.flower ?? 0) > 0)}/30; flowers eaten while low ${ws.reduce((a, w) => a + w.flowersLow, 0)}, while well ${ws.reduce((a, w) => a + w.flowersWell, 0)}; died ${count(ws, (w) => w.died)}/30`);
  }
  // Under a window from the start (you put it there), alone: it flowers in about 8 minutes.
  const ws = watchAll(defaultGenome, {}, (s) => {
    const p = thing(s, 'plant');
    if (p) p.x = 124;
  });
  console.log(`under a window from the start, alone: reached flower ${count(ws, (w) => (w.plantStageSec.flower ?? 0) > 0)}/30; flowers eaten while low ${ws.reduce((a, w) => a + w.flowersLow, 0)}, while well ${ws.reduce((a, w) => a + w.flowersWell, 0)}; died ${count(ws, (w) => w.died)}/30`);
}

/** Sections 9 and 11: glimmers, the doll to the bed, watering; with the glimmer's pay and without; drops a minute. */
function glimmerPart(): void {
  console.log('\n== Sections 9 and 11: glimmers (full room, 30 untaught newborns, 20 min, death off so all 20 minutes count) ==');
  const live = (pay: boolean) => () => {
    const g = defaultGenome();
    g.low.deathAfterSec = 0;
    if (!pay) g.world.glimmerPay = 0;
    return g;
  };
  for (const [title, pay, care] of [
    ['glimmer pays (today)', true, {}],
    ['glimmer pay 0', false, {}],
    ['glimmer pays, the urn refilled 10 s after it empties', true, { urnAfterSec: 10 }],
    ['glimmer pay 0, the urn refilled', false, { urnAfterSec: 10 }],
  ] as const) {
    const ws = watchAll(live(pay), care);
    console.log(
      `${title}: doll to the bed by itself: ${count(ws, (w) => w.dollToBed[0] + w.dollToBed[1] > 0)}/30 pets (${ws.reduce((a, w) => a + w.dollToBed[0], 0)} times in minutes 1-10, ${ws.reduce((a, w) => a + w.dollToBed[1], 0)} in 11-20); ` +
        `watered the plant: ${count(ws, (w) => w.watered[0] + w.watered[1] > 0)}/30 (${ws.reduce((a, w) => a + w.watered[0], 0)} then ${ws.reduce((a, w) => a + w.watered[1], 0)}); ` +
        `drops ${perMin(ws, (w) => w.drops)} a minute, picks up ${perMin(ws, (w) => w.grabs)} a minute`,
    );
  }
}

/** Section 12: does a bored critter learn to switch the lamp on and watch it? */
function lampPart(): void {
  console.log('\n== Section 12: the lava lamp (full room, 30 newborns alone 20 min, death off) ==');
  const g = () => {
    const x = defaultGenome();
    x.low.deathAfterSec = 0;
    return x;
  };
  const ws = watchAll(g);
  console.log(
    `switched it on by itself: ${count(ws, (w) => w.lampOn[0] + w.lampOn[1] > 0)}/30 pets (${ws.reduce((a, w) => a + w.lampOn[0], 0)} times in minutes 1-10, ${ws.reduce((a, w) => a + w.lampOn[1], 0)} in 11-20); ` +
      `on ${avg(ws, (w) => (100 * w.lampOnSec) / (w.minutes * 60), 0)}% of the time; looks at it while on: ${ws.reduce((a, w) => a + w.lampLooks[0], 0)} in minutes 1-10, ${ws.reduce((a, w) => a + w.lampLooks[1], 0)} in 11-20`,
  );
}

/** The ways disappointment can be (Rob, 11/21): none, a lesson with no feeling (today), or a rise in upset. */
const DISAPPOINT: [string, (g: Genome) => void][] = [
  ['no disappointment', (g) => { g.mind.disappointment = 0; }],
  ['disappointment as a lesson, no feeling (today)', (g) => { g.mind.disappointUpset = 0; }],
  ['disappointment as upset', (g) => { g.mind.disappointUpset = 1; }],
];

/**
 * Section 13: time looking at the empty bowl while hungry. Since 11/21 the let-down is a disappointment: by way of it,
 * and the frown's time by what let it down (bowl, urn, plant, anything else).
 */
function letdownPart(): void {
  console.log('\n== Section 13: let down, a disappointment since 11/21 (full room, 30 newborns alone 20 min) ==');
  for (const [title, change] of DISAPPOINT) {
    const ws = watchAll(() => {
      const g = defaultGenome();
      change(g);
      return g;
    });
    const others = (w: Watch) => Object.entries(w.letDownSec).filter(([k]) => !['soup', 'urn', 'plant'].includes(k)).reduce((a, [, v]) => a + v, 0);
    console.log(
      `${title}: looking at the empty bowl while hungry ${perMin(ws, (w) => w.emptyBowlHungrySec, 2)} s a minute; frowning (by bowl, urn, plant, anything else) ${['soup', 'urn', 'plant'].map((k) => perMin(ws, (w) => w.letDownSec[k] ?? 0, 2)).join(', ')}, ${perMin(ws, others, 2)} s a minute; died ${count(ws, (w) => w.died)}/30`,
    );
  }
}

/**
 * Disappointment as a lesson or as upset (Rob, 11/21: measure both, pick one). Newborns 20 minutes, death off: jumps a
 * minute by 5-minute block, disappointments a minute, mean upset, time angry (upset low), and deaths alone and with a
 * light touch (death on).
 */
function disappointPart(): void {
  console.log('\n== Disappointment: a lesson, or upset? (full room, 30 newborns, 20 minutes) ==');
  for (const [title, change] of DISAPPOINT) {
    const g = (): Genome => {
      const x = defaultGenome();
      change(x);
      return x;
    };
    const quiet = (): Genome => {
      const x = g();
      x.low.deathAfterSec = 0;
      return x;
    };
    const jumps = [0, 0, 0, 0];
    let dips = 0;
    let upset = 0;
    let angry = 0;
    const byWhat: Record<string, number> = {};
    for (const seed of SEEDS) {
      life(seed, 1200, {}, quiet(), false, (s, ev) => {
        for (const e of ev) {
          if (e.type === 'effect' && e.verb === 'jump') jumps[Math.min(3, Math.floor(s.tick / ticks(300)))]++;
          if (e.type === 'disappointed') {
            dips++;
            const k = `${e.verb} ${e.target ?? 'nothing'}`;
            byWhat[k] = (byWhat[k] ?? 0) + 1;
          }
        }
        upset += s.critters[0].chem.drives[D('distress')];
        if (s.critters[0].pet.low[D('distress')] > 0) angry++;
      });
    }
    const n = SEEDS.length;
    console.log(`${title}: jumps a minute by 5 minutes ${jumps.map((v) => fmt(v / (5 * n), 2)).join(', ')}; disappointments a minute ${fmt(dips / (20 * n), 2)}; mean upset ${fmt(upset / (n * ticks(1200)), 3)}; angry ${fmt(angry / TICK_HZ / n, 0)} s a pet`);
    console.log(`  most often: ${Object.entries(byWhat).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${fmt(v / (20 * n), 2)}`).join(', ')} a minute`);
    deaths(`  left alone (${title})`, SEEDS.map((seed) => life(seed, 1200, {}, g())));
    deaths(`  a light touch (${title})`, SEEDS.map((seed) => life(seed, 1200, LIGHT_TOUCH, g())));
  }
}

/** Section 14: pops per 10 minutes, before (no fun, no company, never used to it) and today. */
function jackPart(): void {
  console.log('\n== Section 14: the jack (full room, 30 newborns, 20 min, death off; you shut the jack 10 s after each pop) ==');
  for (const [title, today] of [['before (pop only scary)', false], ['today (fun, company, gets used to it)', true]] as const) {
    const ws = watchAll(() => {
      const g = defaultGenome();
      g.low.deathAfterSec = 0;
      if (!today) {
        g.world.jackFun = 0;
        g.world.jackCompany = 0;
        g.world.jackBoingFun = 0;
        g.world.jackBoingCompany = 0;
        // (Never used to it: since 11/21 that is the mind's switch for frights, off, for every fright.)
        g.mind.wearsThin.fear = 0;
      }
      return g;
    }, { jackShutAfterSec: 10 });
    console.log(
      `${title}: pops a pet, minutes 1-10 ${avg(ws, (w) => w.pops[0])}, minutes 11-20 ${avg(ws, (w) => w.pops[1])}; pets that popped it in both halves ${count(ws, (w) => w.pops[0] > 0 && w.pops[1] > 0)}/30; ` +
        `boings of the open jack ${avg(ws, (w) => w.boings[0])} then ${avg(ws, (w) => w.boings[1])}`,
    );
  }
}

/** Section 10: time in each corner (the bed's, x under 30; the jambox's, over 200), before and after the bare-view rule. */
function cornersPart(): void {
  console.log('\n== Section 10: corners (full room, 30 newborns alone 20 min, death off) ==');
  for (const [title, times] of [['before (boredom the same everywhere)', 1], ['today (faster in a bare view)', 2]] as const) {
    const ws = watchAll(() => {
      const g = defaultGenome();
      g.low.deathAfterSec = 0;
      g.chem.boredomBareTimes = times;
      return g;
    });
    console.log(`${title}: s a minute by the bed (x < 30) ${perMin(ws, (w) => w.cornerSec[0], 1)}, by the jambox (x > 200) ${perMin(ws, (w) => w.cornerSec[1], 1)}`);
  }
}

/** Watch for: the urn eases tiredness a lot, so it may lie down less. Lying down with and without the urn. */
function urnPart(): void {
  console.log('\n== Section 9: lying down with and without the urn (full room, 30 newborns alone 20 min, death off) ==');
  for (const [title, urn] of [['without the urn', false], ['with it (today)', true]] as const) {
    const ws = watchAll(
      () => {
        const g = defaultGenome();
        g.low.deathAfterSec = 0;
        return g;
      },
      {},
      (s) => {
        const u = thing(s, 'urn');
        if (u && !urn) {
          u.present = false;
          u.returnsAt = -1;
        }
      },
    );
    console.log(`${title}: lying down ${perMin(ws, (w) => w.lyingSec, 1)} s a minute; sleeps ${perMin(ws, (w) => w.sleeps)} a minute`);
  }
}

/**
 * Section 1 isn't met (left alone, all 30 die, of loneliness and hunger). Not changed without Rob: what single change
 * would it take? Each line is one change on its own, left alone 20 minutes.
 */
function harsh(): void {
  console.log('\n== Section 1: what single change would bring left-alone deaths to 2 to 6 of 30? (not applied) ==');
  const variants: [string, (g: Genome) => void][] = [
    ['today', () => {}],
    ['loneliness builds at 0.001 a second (0.0015)', (g) => { g.chem.drives.loneliness.driftPerSec = 0.001; }],
    ['loneliness builds at 0.0007 a second', (g) => { g.chem.drives.loneliness.driftPerSec = 0.0007; }],
    ['death after 6 minutes at its worst (3)', (g) => { g.low.deathAfterSec = 360; }],
    ['getting about tires as before (section 15 off)', (g) => { untired(g); }],
    ['loneliness 0.001 and section 15 off', (g) => { g.chem.drives.loneliness.driftPerSec = 0.001; untired(g); }],
  ];
  for (const [title, change] of variants) {
    deaths(title, SEEDS.map((seed) => {
      const g = defaultGenome();
      change(g);
      return life(seed, 1200, {}, g);
    }));
  }
}

/**
 * Rob's rule (11/20): by itself it doesn't go to sleep within a light (the lit candle's, the lava lamp's while on), near
 * the jambox while it plays, or near a window. Before (anywhere, once tired) and today; where it fell asleep.
 */
function quietSleepPart(): void {
  console.log('\n== Sleeping only somewhere dark and quiet (full room, 30 newborns, 20 minutes) ==');
  const anywhere = (): Genome => {
    const g = defaultGenome();
    g.body.sleepNeedsQuiet = 0;
    return g;
  };
  for (const [name, g] of [['before (anywhere)', anywhere], ['today (dark and quiet)', () => defaultGenome()]] as const) {
    for (const [who, care] of [['left alone', {}], ['a light touch', { ...LIGHT_TOUCH, urnAfterSec: 10 }]] as const) {
      const where: Record<string, number> = {};
      const rs = SEEDS.map((seed) =>
        life(seed, 1200, care, g(), false, (s, ev) => {
          for (const e of ev) if (e.type === 'sleep' && e.asleep) where[CLASSES[s.critters[0].pet.attention]] = (where[CLASSES[s.critters[0].pet.attention]] ?? 0) + 1;
        }),
      );
      deaths(`${who}, ${name}`, rs);
      const all = Object.values(where).reduce((a, b) => a + b, 0) || 1;
      console.log(`  fell asleep by: ${Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${Math.round((100 * v) / all)}%`).join(', ')}`);
    }
  }
}

/**
 * Jumping and scolding (Rob, 11/20: "it's constantly tired then sleeping then jumping"). A newborn alone 20 minutes,
 * death off: jumps a minute by 5-minute block, never scolded, and scolded a little after each bounce.
 */
function jumpsPart(): void {
  console.log('\n== Jumping, and scolding it (full room, 30 newborns, 20 minutes, death off) ==');
  // (`sayNo`: instead of pressing Scold, the word "no" is said, the way a player might into the microphone.)
  // (Tiredness gained, all of it and on the ticks it bounced: the share of its tiredness that comes from bouncing.)
  const tired = { all: 0, bounce: 0 };
  const trial = (seed: number, lagSec: number, fromSec: number, sayNo = false): number[] => {
    const g = defaultGenome();
    g.low.deathAfterSec = 0;
    const s = createSim(seed, g, 'full');
    const jumps = [0, 0, 0, 0];
    let scoldAt = -1;
    for (let t = 0; t < ticks(1200); t++) {
      const answer: Command[] = sayNo ? [{ type: 'listen' }, { type: 'say', text: 'no' }] : [{ type: 'scold' }];
      const was = s.critters[0].chem.drives[D('tiredness')];
      const ev = step(s, scoldAt === t ? answer : []);
      const gained = Math.max(0, s.critters[0].chem.drives[D('tiredness')] - was);
      if (lagSec < 0) tired.all += gained;
      for (const e of ev) {
        if (e.type !== 'effect' || e.verb !== 'jump') continue;
        jumps[Math.floor(t / ticks(300))]++;
        if (lagSec < 0) tired.bounce += gained;
        if (lagSec >= 0 && t >= ticks(fromSec)) scoldAt = t + Math.max(1, Math.round(lagSec * TICK_HZ));
      }
    }
    return jumps;
  };
  for (const [name, lag, from, sayNo] of [['never scolded', -1, 0, false], ['scolded 0.3 s after each bounce', 0.3, 0, false], ['scolded 1 s after', 1, 0, false], ['scolded 2 s after', 2, 0, false], ['scolded 3 s after', 3, 0, false], ['scolded 0.3 s after, only from minute 10', 0.3, 600, false], ['scolded 1.5 s after, only from minute 10', 1.5, 600, false], ['"no" said 1.5 s after, only from minute 10', 1.5, 600, true]] as const) {
    const sum = [0, 0, 0, 0];
    for (const seed of SEEDS) trial(seed, lag, from, sayNo).forEach((v, i) => (sum[i] += v));
    console.log(`${name}: jumps a minute, by 5 minutes: ${sum.map((v) => fmt(v / (5 * SEEDS.length), 2)).join(', ')}`);
    if (lag < 0) console.log(`  share of its tiredness gained on the ticks it bounced: ${fmt((100 * tired.bounce) / tired.all, 0)}% (${fmt(tired.all / SEEDS.length, 2)} tiredness gained a pet in 20 minutes)`);
  }
}

const parts: Record<string, () => void> = { disappoint: disappointPart, harsh, alone, quietsleep: quietSleepPart, jumps: jumpsPart, candle, tiring, plant: plantPart, glimmer: glimmerPart, lamp: lampPart, letdown: letdownPart, jack: jackPart, corners: cornersPart, urn: urnPart };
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
