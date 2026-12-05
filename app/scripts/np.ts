// NP: learning from what happened. Run from app/ (the tuned effect numbers and the harm dial, as `npm run measure` does):
//   node scripts/np.ts rates [seeds] [minutes] [full,roam,roam-pair,full-pair]   eat tries that are not meals, meals, bounces, deaths: flat and roaming,
//                                                 alone and in a pair, left alone
//   node scripts/np.ts trace [seeds] [minutes]    where the eat-the-other-critter habit gets its push from (pairs, flat)
// To compare, run it in a copy of the code from before (git worktree) with the same counts.
import { fs } from './naturalist/node.ts';
import { harmFrom, setHarmDial } from '../src/core/harm.ts';
import { defaultGenome, type Genome } from '../src/core/genome.ts';
import { createSim, step } from '../src/core/sim.ts';
import { setEffectOverrides } from '../src/core/overrides.ts';
import { watchDrives, fadePerTick } from '../src/core/chemistry.ts';
import { DEC, ATT } from '../src/core/brain.ts';
import { ticks } from '../src/core/testkit.ts';
import type { Critter, RoomName, SimState } from '../src/core/types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS } from '../src/core/types.ts';

const map = JSON.parse(fs.readFileSync('effects.json', 'utf8')) as Record<string, number>;
setEffectOverrides(map);
setHarmDial(harmFrom(map));

const ARGV = (globalThis as { process?: { argv: string[] } }).process?.argv ?? [];
const MODE = ARGV[2] ?? 'rates';
const SEEDS = Number(ARGV[3] ?? 30);
const MINUTES = Number(ARGV[4] ?? 20);
const HUNGER = DRIVES.indexOf('hunger');
/** NP_SET="mind.unpaidLesson=3,brain.needFocus=0" tries other numbers (for tuning). */
function genome(): Genome {
  const g = defaultGenome();
  const set = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.NP_SET;
  for (const pair of set ? set.split(',') : []) {
    const [path, value] = pair.split('=');
    const keys = path.split('.');
    const at = keys.slice(0, -1).reduce<Record<string, unknown>>((o, k) => o[k] as Record<string, unknown>, g as unknown as Record<string, unknown>);
    at[keys[keys.length - 1]] = Number(value);
  }
  return g;
}
const TIRED = DRIVES.indexOf('tiredness');
const TIRED_LINE = 0.4;
const C = CLASSES.length;
const EAT = VERBS.indexOf('eat');
const CRIT = CLASSES.indexOf('critter');
const f = (x: number, d = 2): string => (Number.isFinite(x) ? x.toFixed(d) : 'n/a');
const median = (xs: number[]): number => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)] : NaN);

interface Tally { aliveMin: number; meals: number; failed: number; failedNeeding: number; firstTries: number; failedBy: Record<string, number>; bounces: number; died: number; toMeal: number[]; tiredTurns: number; tiredMin: number; tiredOnHelp: number }

function tally(room: RoomName, pair: boolean, seeds: number): Tally {
  const t: Tally = { aliveMin: 0, meals: 0, failed: 0, failedNeeding: 0, firstTries: 0, failedBy: {}, bounces: 0, died: 0, toMeal: [], tiredTurns: 0, tiredMin: 0, tiredOnHelp: 0 };
  for (let seed = 1; seed <= seeds; seed++) {
    const s = createSim(seed, genome(), room);
    if (pair) step(s, [{ type: 'add' }]);
    const hungrySince = new Map<number, number>();
    const lastAtt = new Map<number, number>();
    const deadSeen = new Set<number>();
    const tried = new Set<string>();
    const rested = new Set<string>();
    for (let k = 0; k < ticks(MINUTES * 60); k++) {
      const before = new Map(s.critters.map((c) => [c.id, c.chem.drives[HUNGER]]));
      const most = new Map(s.critters.map((c) => [c.id, Math.max(...c.chem.drives)]));
      const ev = step(s);
      for (const c of s.critters) {
        if (c.pet.dead) {
          if (!deadSeen.has(c.id)) {
            deadSeen.add(c.id);
            t.died++;
          }
          continue;
        }
        t.aliveMin += 1 / TICK_HZ / 60;
        const h = c.chem.drives[HUNGER];
        if (h >= 0.5 && !hungrySince.has(c.id)) hungrySince.set(c.id, s.tick);
        // (How often its eye moves on while tired: a turn of the head.)
        if (c.chem.drives[TIRED] >= TIRED_LINE && !c.pet.asleep) {
          t.tiredMin += 1 / TICK_HZ / 60;
          if (lastAtt.has(c.id) && lastAtt.get(c.id) !== c.pet.attention) t.tiredTurns++;
          // (Its eye on something that eased its tiredness before: where it has rested or slept.)
          if (rested.has(`${c.id} ${c.pet.attention}`)) t.tiredOnHelp += 1 / TICK_HZ / 60;
        }
        lastAtt.set(c.id, c.pet.attention);
        for (const e of ev) {
          if (e.who !== c.id || e.type !== 'effect') continue;
          if (e.verb === 'jump' && e.target === 'trampoline') t.bounces++;
          if (e.verb === 'rest' || e.verb === 'sleep') rested.add(`${c.id} ${CLASSES.indexOf(e.target)}`);
          if (e.verb !== 'eat') continue;
          const meal = (before.get(c.id) ?? 0) - h > 0.005;
          if (meal) {
            t.meals++;
            const since = hungrySince.get(c.id);
            if (since !== undefined) t.toMeal.push((s.tick - since) / TICK_HZ);
            hungrySince.delete(c.id);
          } else {
            t.failed++;
            if ((most.get(c.id) ?? 0) >= 0.3) t.failedNeeding++;
            if (!tried.has(`${c.id} ${e.target}`)) t.firstTries++;
            tried.add(`${c.id} ${e.target}`);
            t.failedBy[e.target] = (t.failedBy[e.target] ?? 0) + 1;
          }
        }
      }
    }
  }
  return t;
}

function rates(): void {
  console.log(`NP rates: ${SEEDS} newborns, ${MINUTES} minutes, left alone; per minute alive.`);
  const only = ARGV[5]?.split(',');
  for (const [room, pair] of [['full', false], ['roam', false], ['roam', true], ['full', true]] as const) {
    if (only && !only.includes(`${room}${pair ? '-pair' : ''}`)) continue;
    const t = tally(room, pair, SEEDS);
    const by = Object.entries(t.failedBy).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${f(v / t.aliveMin)}`).join(', ');
    console.log(
      `${room === 'full' ? 'flat' : 'roam'}${pair ? ' pair' : ''}: died ${t.died} of ${pair ? 2 * SEEDS : SEEDS}; ` +
        `failed eat tries ${f(t.failed / t.aliveMin)}/min (${f((100 * t.failedNeeding) / Math.max(1, t.failed), 0)}% while a feeling was 0.3+; first at that thing ${f(t.firstTries / t.aliveMin)}/min; ${f((100 * t.failed) / Math.max(1, t.failed + t.meals), 0)}% of eat tries; ${by}); ` +
        `meals ${f(t.meals / t.aliveMin)}/min; hungry (0.5) to a meal, median ${f(median(t.toMeal), 1)} s (n ${t.toMeal.length}); ` +
        `bounces ${f(t.bounces / t.aliveMin)}/min; tired (${TIRED_LINE}+), awake: eye moves ${f(t.tiredTurns / Math.max(1e-9, t.tiredMin))}/min, on what eased tiredness before ${f((100 * t.tiredOnHelp) / Math.max(1e-9, t.tiredMin), 0)}% of ${f(t.tiredMin, 0)} min`,
    );
  }
}

/**
 * Where the push to the "eat the other critter" connections comes from. Each tick, the reward in its blood is split by
 * what released it (fading as reward does); the gain each source gives the connections into "eat" that are about the
 * critter (seeing it; a feeling with seeing it) is the learning rule's own gain, times that source's share.
 */
function trace(): void {
  const gains: Record<string, number> = {};
  const counts = { nips: 0, nipReward: 0, nipPunish: 0 };
  let attGain = 0;
  let inhGain = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const s = createSim(seed, undefined, 'full');
    step(s, [{ type: 'add' }]);
    const share = new Map<number, Record<string, number>>();
    let current: Critter | null = null;
    watchDrives((_tick, _d, change, src) => {
      if (!current || change >= 0) return;
      const sh = share.get(current.id) ?? {};
      sh[src] = (sh[src] ?? 0) - change * current.genome.chem.rewardPerDriveDrop;
      share.set(current.id, sh);
    });
    // (The watcher can't tell which critter: step each separately is not possible, so split by whose drives fell.)
    for (let k = 0; k < ticks(MINUTES * 60); k++) {
      const w0 = s.critters.map((c) => snapshot(c));
      const drives0 = s.critters.map((c) => c.chem.drives.slice());
      current = null;
      const pending: { d: number; change: number; src: string }[] = [];
      watchDrives((_t, d, change, src) => pending.push({ d, change, src }));
      const ev = step(s);
      for (const [i, c] of s.critters.entries()) {
        if (c.pet.dead) continue;
        const sh = share.get(c.id) ?? {};
        const fade = fadePerTick(c.genome.chem.rewardHalfLifeSec);
        for (const key in sh) sh[key] *= fade;
        // (Its own eased feelings this tick: those of its drives that fell, matched to a source by the amount.)
        for (const p of pending) {
          if (p.change >= 0) continue;
          if (Math.abs(drives0[i][p.d] - c.chem.drives[p.d]) + 1e-9 >= -p.change * 0.5) sh[p.src] = (sh[p.src] ?? 0) - p.change * c.genome.chem.rewardPerDriveDrop;
        }
        share.set(c.id, sh);
        const total = Object.values(sh).reduce((a, b) => a + b, 0);
        const gain = snapshot(c).dec - w0[i].dec;
        attGain += snapshot(c).att - w0[i].att;
        inhGain += snapshot(c).inh - w0[i].inh;
        if (gain > 0 && total > 0) for (const key in sh) gains[key] = (gains[key] ?? 0) + (gain * sh[key]) / total;
        else if (gain > 0) gains['(reward with no eased feeling: your hand, or none)'] = (gains['(reward with no eased feeling: your hand, or none)'] ?? 0) + gain;
        for (const e of ev) if (e.who === c.id && e.type === 'effect' && e.verb === 'eat' && e.target === 'critter') {
          counts.nips++;
          counts.nipReward += c.chem.reward;
          counts.nipPunish += c.chem.punishment;
        }
      }
      watchDrives(null);
    }
  }
  console.log(`NP trace: ${SEEDS} pairs, flat room, ${MINUTES} minutes, left alone.`);
  console.log(`nips ${counts.nips}; reward in its blood the tick it nips, mean ${f(counts.nipReward / Math.max(1, counts.nips), 3)}; punishment ${f(counts.nipPunish / Math.max(1, counts.nips), 3)}`);
  console.log(`net gain to "eat" on the critter cells (see, and each feeling with see), all critters: ${f(Object.values(gains).reduce((a, b) => a + b, 0), 3)}; hold-back gained on the same cells ${f(inhGain, 3)}; attention (feelings -> look at the critter): ${f(attGain, 3)}`);
  for (const [k, v] of Object.entries(gains).sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(`  ${f(v, 4)}  ${k}`);
}

/** The excitatory minus inhibitory fast weight into "eat" from the cells about the critter; and into looking at it. */
function snapshot(c: Critter): { dec: number; att: number; inh: number } {
  const t = c.brain.decision;
  let dec = 0;
  const cells = [DEC.see + CRIT, ...DRIVES.map((_, d) => DEC.pair + d * C + CRIT)];
  let inh = 0;
  for (const i of cells) {
    dec += t.excFast[i * t.nOut + EAT];
    inh += t.inhFast[i * t.nOut + EAT];
  }
  const a = c.brain.attention;
  let att = 0;
  for (let d = 0; d < DRIVES.length; d++) att += a.excFast[(ATT.feel + d) * a.nOut + CRIT];
  return { dec, att, inh };
}

if (MODE === 'rates') rates();
else if (MODE === 'trace') trace();
else console.log('modes: rates, trace');
export type { SimState };
