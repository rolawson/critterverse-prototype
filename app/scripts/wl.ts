// `npm run measure -- wl`: warmth, light and teaching (Rob's notes of 11/22). Not part of the full run.
//
// 1. How cold critters get in ordinary 20-minute lives (alone, and with the light touch), and how long they spend below
//    the comfortable band. 2. How long a critter gone cold (0.2) takes to get back into the band by each warm thing, and
//    away from all of them. 3. The air under and beside the wall torch. 4. How far it sees from the floor with each light.
// 5. The cauldron heating and cooling, the loaf warming and cooling. 6. Teaching time (P4's 11 actions, alone) and the
//    teaching report of those critters.

import { createSim, inSight, run, step } from '../src/core/sim.ts';
import { defaultGenome } from '../src/core/genome.ts';
import type { Genome } from '../src/core/genome.ts';
import { feedOrPress, noDeath, teachVerbByPat, ticks } from '../src/core/testkit.ts';
import type { Command, SimState, VerbName } from '../src/core/types.ts';
import { DRIVES, TICK_HZ, VERBS } from '../src/core/types.ts';
import { airAt } from '../src/core/heat.ts';
import { livedSpan, setState } from '../src/core/room.ts';
import * as heat from '../src/core/heat.ts';

const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);
const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const median = (xs: number[]): number => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const fmt = (x: number, d = 1): string => (Number.isFinite(x) ? x.toFixed(d) : 'n/a');
const thingIn = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;

/** 1. Ordinary lives: alone, or the light touch (a pat every 30 s, food when hungry, the bowl refilled 10 s after it empties). */
function coldLives(): void {
  console.log('\n-- 1. how cold it gets in an ordinary 20-minute life (full room, 30 newborns, death on) --');
  const HUNGER = DRIVES.indexOf('hunger');
  for (const [label, touch, torch] of [['alone', false, false], ['a light touch', true, false], ['alone, the torch lit on its wall spot (by the candle)', false, true], ['a light touch, the torch lit on its wall spot', true, true]] as const) {
    const lows: number[] = [];
    const at: number[][] = [[], [], []];
    let below = 0;
    let lived = 0;
    let everBelow = 0;
    let longest: number[] = [];
    let died = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, undefined, 'full');
      if (torch) step(s, [{ type: 'toggle', id: thingIn(s, 'torch').id }]);
      const me = s.critters[0];
      const bowl = thingIn(s, 'soup');
      const g = me.genome;
      let low = me.pet.temp;
      let was = false;
      let run_ = 0;
      let best = 0;
      let emptySince = -1;
      for (let t = 0; t < ticks(1200) && !me.pet.dead; t++) {
        const cmds: Command[] = [];
        if (touch) {
          if (t > 0 && t % ticks(30) === 0) cmds.push({ type: 'pat' });
          if (t % ticks(5) === 0 && me.chem.drives[HUNGER] >= 0.6 && !(VERBS[me.pet.action] === 'eat' && me.pet.phase === 'act')) cmds.push(...feedOrPress(s));
          if (bowl.state === 'empty') {
            if (emptySince < 0) emptySince = t;
            if (t - emptySince >= ticks(10)) {
              cmds.push({ type: 'toggle', id: bowl.id });
              emptySince = -1;
            }
          }
        }
        step(s, cmds);
        lived++;
        low = Math.min(low, me.pet.temp);
        const cold = me.pet.temp < g.heat.bandLow;
        if (cold) {
          below++;
          was = true;
          run_++;
          best = Math.max(best, run_);
        } else run_ = 0;
        if (t + 1 === ticks(300)) at[0].push(me.pet.temp);
        if (t + 1 === ticks(600)) at[1].push(me.pet.temp);
        if (t + 1 === ticks(1200)) at[2].push(me.pet.temp);
      }
      if (me.pet.dead) died++;
      lows.push(low);
      if (was) everBelow++;
      longest.push(best / TICK_HZ / 60);
    }
    console.log(
      `  ${label}: died ${died}/30; lowest temperature median ${fmt(median(lows), 3)} (lowest ${fmt(Math.min(...lows), 3)}); ` +
        `below the band ${fmt((100 * below) / lived)}% of its life, ever ${everBelow}/30, its longest stretch median ${fmt(median(longest))} min; ` +
        `mean at 5 / 10 / 20 min (of those alive) ${fmt(mean(at[0]), 3)} / ${fmt(mean(at[1]), 3)} / ${fmt(mean(at[2]), 3)}`,
    );
  }
}

/** 2. Back from cold: set to 0.2, held in a place, death off, feelings kept low; seconds until it is in the band. */
function recovery(): void {
  console.log('\n-- 2. back from cold (0.2) into the band (1/3): seconds, median of 30 [range], 600 s at most --');
  type Setup = (s: SimState) => { x: number; asleep?: boolean };
  const lightTorch = (s: SimState, x?: number, onto?: number): void => {
    const torch = thingIn(s, 'torch');
    step(s, [{ type: 'toggle', id: torch.id }]);
    if (x !== undefined) step(s, [{ type: 'move', id: torch.id, x, onto }]);
  };
  const cases: [string, Setup][] = [
    ['beside the lit torch on the floor (torch at 100, it at 104)', (s) => (lightTorch(s, 100), { x: 104 })],
    ['under the lit torch on its wall spot (176)', (s) => (lightTorch(s), { x: 176 })],
    ['20 steps from the lit wall torch', (s) => (lightTorch(s), { x: 156 })],
    ['40 steps from the lit wall torch', (s) => (lightTorch(s), { x: 136 })],
    ['beside the lit candle (167, it at 162; the torch carried away first)', (s) => {
      lightTorch(s, 176 - 0, -5);
      run(s, 2);
      const torch = thingIn(s, 'torch');
      step(s, [{ type: 'move', id: torch.id, x: 60 }]);
      step(s, [{ type: 'toggle', id: torch.id }]);
      return { x: 162 };
    }],
    ['asleep on the bed (14)', () => ({ x: 14, asleep: true })],
    ['awake by the bed (14)', () => ({ x: 14 })],
    ['away from every warm thing (at 122, the room as it starts)', () => ({ x: 122 })],
  ];
  for (const [label, setup] of cases) {
    const secs: number[] = [];
    let never = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, noDeath(), 'full');
      const where = setup(s);
      const me = s.critters[0];
      me.pet.temp = 0.2;
      let t = 0;
      for (; t < ticks(600) && me.pet.temp < me.genome.heat.bandLow; t++) {
        me.pet.x = where.x;
        me.chem.drives.fill(0.1);
        if (where.asleep) {
          me.pet.asleep = true;
          me.pet.wakeAt = s.tick + 100;
          me.pet.action = VERBS.indexOf('sleep');
          me.pet.phase = 'act';
        }
        step(s);
      }
      if (me.pet.temp >= me.genome.heat.bandLow) secs.push(t / TICK_HZ);
      else never++;
    }
    console.log(`  ${label}: ${fmt(median(secs), 0)} s [${fmt(Math.min(...secs), 0)}-${fmt(Math.max(...secs), 0)}]${never ? `, not in 10 min ${never}/30` : ''}`);
  }
}

/** 3. The air, the torch lit on its wall spot (176): under it and along the floor. And the candle, lit, on its own. */
function airProfile(): void {
  console.log('\n-- 3. the air (the room is 0.5; the band ends at 0.667) --');
  const g = defaultGenome();
  const s = createSim(1, undefined, 'full');
  const torch = thingIn(s, 'torch');
  step(s, [{ type: 'toggle', id: torch.id }]);
  run(s, 2);
  const row = (x0: number) => [0, 10, 20, 30, 40, 50, 60].map((d) => `${d} off ${fmt(airAt(s, g, x0 + d, 0), 3)}`).join(', ');
  console.log(`  the lit torch on its wall spot (176), along the floor: ${row(176)}`);
  step(s, [{ type: 'move', id: torch.id, x: 100 }]);
  run(s, 2);
  console.log(`  the lit torch on the floor at 100: ${row(100)}`);
  step(s, [{ type: 'toggle', id: torch.id }]);
  run(s, 2);
  const candle = thingIn(s, 'candle');
  console.log(`  the lit candle (167), the torch out at 100: ${[0, 5, 10, 15, 20, 25].map((d) => `${d} off ${fmt(airAt(s, g, candle.x + d, 0), 3)}`).join(', ')} (candle ${candle.state})`);
  console.log(`  the bed (14): ${[0, 4, 8, 12].map((d) => `${d} off ${fmt(airAt(s, g, 14 + d, 0), 3)}`).join(', ')}`);
}

/** 4. How far it sees from the floor, by which lights are on. */
function sight(): void {
  console.log('\n-- 4. how far it sees from the floor (steps each way; the lived span is 230, the room 340) --');
  const reach = (s: SimState): number => {
    const me = s.critters[0];
    let d = 0;
    while (d < 400 && inSight(s, me, { x: me.pet.x + d + 1 })) d++;
    return d;
  };
  const cases: [string, (s: SimState) => void][] = [
    ['no light on', () => {}],
    ['the lit candle', (s) => setState(thingIn(s, 'candle'), 'lit')],
    ['the lava lamp on', (s) => step(s, [{ type: 'toggle', id: thingIn(s, 'lamp').id }])],
    ['the lit torch (it lights the candle too)', (s) => step(s, [{ type: 'toggle', id: thingIn(s, 'torch').id }])],
    ['the lit torch, the candle blown out', (s) => {
      step(s, [{ type: 'toggle', id: thingIn(s, 'torch').id }]);
      run(s, 2);
      setState(thingIn(s, 'candle'), 'out');
    }],
    ['all three', (s) => {
      step(s, [{ type: 'toggle', id: thingIn(s, 'torch').id }]);
      step(s, [{ type: 'toggle', id: thingIn(s, 'lamp').id }]);
    }],
  ];
  for (const [label, setup] of cases) {
    const s = createSim(1, noDeath(), 'full');
    setup(s);
    run(s, 2);
    console.log(`  ${label}: ${reach(s)} (of ${livedSpan(s)})`);
  }
}

/** 5. The cauldron's temperature, and the loaf's (only once this pass has them). */
function cauldronAndLoaf(): void {
  console.log('\n-- 5. the cauldron and the loaf --');
  const s = createSim(1, noDeath(), 'full');
  const pot = thingIn(s, 'cauldron');
  if (typeof (pot as { warmth?: number }).warmth !== 'number') {
    console.log('  (no cauldron temperature on this build)');
    return;
  }
  const torch = thingIn(s, 'torch');
  step(s, [{ type: 'toggle', id: torch.id }]);
  step(s, [{ type: 'move', id: torch.id, x: s.wallSpots![1], onto: -6 }]);
  const w = (): number => (pot as { warmth?: number }).warmth ?? 0;
  let t = 0;
  while (w() < 0.99 && t < ticks(120)) {
    step(s);
    t++;
  }
  console.log(`  the torch hung over it: full heat after ${fmt(t / TICK_HZ, 0)} s`);
  step(s, [{ type: 'move', id: torch.id, x: s.wallSpots![0], onto: -5 }]);
  const marks: string[] = [];
  let cold = -1;
  for (t = 1; t <= ticks(400); t++) {
    step(s);
    if (t % ticks(60) === 0) marks.push(`${t / ticks(60)} min ${fmt(w(), 2)} (soup ${fmt(heat.cauldronSoup(s, pot), 2)})`);
    if (cold < 0 && heat.traitOf(s, pot) === heat.COLD) cold = t / TICK_HZ;
  }
  console.log(`  the torch taken away: ${marks.join(', ')}; frost (cold) after ${fmt(cold, 0)} s`);
  // The loaf by the lit torch on the floor, then away.
  const s2 = createSim(2, noDeath(), 'full');
  const loaf = thingIn(s2, 'bread');
  const torch2 = thingIn(s2, 'torch');
  step(s2, [{ type: 'toggle', id: torch2.id }]);
  step(s2, [{ type: 'move', id: torch2.id, x: loaf.x - 4 }]);
  let warmAt = -1;
  for (t = 1; t <= ticks(180); t++) {
    s2.critters[0].pet.x = 30;
    step(s2);
    if (warmAt < 0 && heat.traitOf(s2, loaf) === heat.HOT) warmAt = t / TICK_HZ;
  }
  const top = loaf.temp ?? NaN;
  step(s2, [{ type: 'move', id: torch2.id, x: 60 }]);
  let coolAt = -1;
  for (t = 1; t <= ticks(400); t++) {
    s2.critters[0].pet.x = 30;
    step(s2);
    if (coolAt < 0 && heat.traitOf(s2, loaf) !== heat.HOT) coolAt = t / TICK_HZ;
  }
  console.log(`  the loaf beside the lit torch on the floor: warm after ${fmt(warmAt, 0)} s, ${fmt(top, 2)} after 3 min; the torch taken away: no longer warm after ${fmt(coolAt, 0)} s`);
}

/** 6. The teaching report (once this pass has it): 11 actions taught in turn to one critter, then 10 commands. */
async function teach(): Promise<void> {
  console.log('\n-- 6. the teaching report: 11 actions taught in turn (say, pat), then each said once as a command, 12 s apart --');
  let teaching: { teachingReport: (s: SimState, me: SimState['critters'][number]) => any } | null = null;
  try {
    teaching = await import('../src/core/teaching.ts');
  } catch {
    console.log('  (no teaching report on this build)');
    return;
  }
  const VERBS11: VerbName[] = ['eat', 'rest', 'jump', 'look', 'hit', 'come', 'leave', 'push', 'grab', 'sleep', 'climb'];
  const obeyed: number[] = [];
  const known: number[] = [];
  const slow: number[] = [];
  for (const seed of SEEDS) {
    const s = createSim(seed, noDeath(), 'full');
    run(s, ticks(5));
    for (const v of VERBS11) teachVerbByPat(s, v, v === 'rest' ? 'lie down' : v);
    for (const v of VERBS11.slice(0, 10)) {
      step(s, [{ type: 'say', text: v === 'rest' ? 'lie down' : v }]);
      run(s, ticks(12));
    }
    const rep = teaching.teachingReport(s, s.critters[0]);
    if (rep.obeyed.told > 0) obeyed.push(rep.obeyed.did / rep.obeyed.told);
    known.push(rep.words.length);
    slow.push(rep.words.filter((w: { pace?: string }) => w.pace === 'slower').length);
  }
  console.log(`  words it knows, median ${median(known)}; slower than the test critters, median ${median(slow)}; did what it was told, median ${fmt(100 * median(obeyed), 0)}% [${fmt(100 * Math.min(...obeyed), 0)}-${fmt(100 * Math.max(...obeyed), 0)}]`);
}

export async function wlPass(): Promise<void> {
  const g: Genome = defaultGenome();
  console.log(`\n== Warmth, light and teaching (11/22) ==`);
  console.log(`defaults: torch ${g.heat.torchHeat} to ${g.heat.torchRange}, candle ${g.heat.candleHeat} to ${g.heat.candleRange}, bed ${g.heat.bedHeat} to ${g.heat.bedRange}; the body toward the air ${g.heat.bodyPerSec} a second`);
  const only = (globalThis as { process?: { argv?: string[] } }).process?.argv?.[3];
  if (!only || only === 'cold') coldLives();
  if (!only || only === 'back') recovery();
  if (!only || only === 'air') airProfile();
  if (!only || only === 'sight') sight();
  if (!only || only === 'things') cauldronAndLoaf();
  if (!only || only === 'teach') await teach();
}
