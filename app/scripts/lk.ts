// LK: affinity, liking that is earned, and what it does. Run from app/ (the tuned effect numbers and the harm dial, as
// `npm run measure` does):
//   node scripts/lk.ts [seeds] [minutes] [full,roam]
// Pairs left alone, in the flat room and the roaming room: how often they are together and how often their bodies
// overlap (against chance), by how much they like each other; the spread of liking at the end; upset beside sore and
// scared, by half-minutes; how much of what each would say is about the other; deaths and of what.
// To compare, run it in a copy of the code from before (git worktree) with the same counts.
// LK_SET="social.closePerSec=0.001" tries other numbers (for tuning).
import { fs } from './naturalist/node.ts';
import { harmFrom, setHarmDial } from '../src/core/harm.ts';
import { defaultGenome, type Genome } from '../src/core/genome.ts';
import { createSim, step } from '../src/core/sim.ts';
import { setEffectOverrides } from '../src/core/overrides.ts';
import { apart } from '../src/core/place.ts';
import { ticks } from '../src/core/testkit.ts';
import type { RoomName } from '../src/core/types.ts';
import { CLASSES, DRIVES, TICK_HZ } from '../src/core/types.ts';

const map = JSON.parse(fs.readFileSync('effects.json', 'utf8')) as Record<string, number>;
setEffectOverrides(map);
setHarmDial(harmFrom(map));

const ARGV = (globalThis as { process?: { argv: string[] } }).process?.argv ?? [];
const SEEDS = Number(ARGV[2] ?? 30);
const MINUTES = Number(ARGV[3] ?? 20);
const ROOMS = (ARGV[4] ?? 'full,roam').split(',') as RoomName[];
const CRIT = CLASSES.indexOf('critter');
const UPSET = DRIVES.indexOf('distress');
const SORE = DRIVES.indexOf('pain');
const SCARED = DRIVES.indexOf('fear');
/** Within this many steps: together (the game's own close range). */
const TOGETHER = 30;
/** Nearer than this, middle to middle: their bodies overlap (two critter footprints, `CRITTER_FOOTPRINT` in world.ts). */
const OVERLAP = 12;
const HALF_MIN = ticks(30);
const f = (x: number, d = 0): string => (Number.isFinite(x) ? x.toFixed(d) : 'n/a');
const pc = (a: number, b: number): string => (b > 0 ? `${f((100 * a) / b)}%` : 'n/a');

function genome(): Genome {
  const g = defaultGenome();
  const set = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.LK_SET;
  for (const pair of set ? set.split(',') : []) {
    const [path, value] = pair.split('=');
    const keys = path.split('.');
    const at = keys.slice(0, -1).reduce<Record<string, unknown>>((o, k) => o[k] as Record<string, unknown>, g as unknown as Record<string, unknown>);
    at[keys[keys.length - 1]] = Number(value);
  }
  return g;
}

interface Band { n: number; together: number; overlap: number }
const band = (): Band => ({ n: 0, together: 0, overlap: 0 });

function measure(room: RoomName): void {
  const all = band();
  const chance = band();
  const liked = band();
  const middling = band();
  const disliked = band();
  const under = band();
  const g0 = genome().social;
  const endLiking: number[] = [];
  const pairEnd: number[] = [];
  let died = 0;
  const diedOf: Record<string, number> = {};
  let hurtWindows = 0;
  let hurtUpset = 0;
  let hurtUpset10 = 0;
  const hurtUpsets: number[] = [];
  let upsetPeak = 0;
  let hurtPeak = 0;
  let starts = 0;
  let aboutOther = 0;
  let awake = 0;
  let eyeOnOther = 0;
  let upsetTop = 0;
  const acts: Record<string, number> = {};
  let walkAways = 0;
  let aliveMin = 0;
  const first = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.LK_FIRST ?? 1);
  for (let seed = first; seed < first + SEEDS; seed++) {
    const s = createSim(seed, genome(), room);
    step(s, [{ type: 'add' }]);
    const trail: { x: number; z?: number }[][] = [[], []];
    const win = new Map<number, { hurt: number; upset: number }>();
    const total = ticks(MINUTES * 60);
    for (let k = 0; k < total; k++) {
      const ev = step(s);
      for (const e of ev) {
        if (e.type === 'died') {
          died++;
          diedOf[e.drive] = (diedOf[e.drive] ?? 0) + 1;
        }
        // (What it would name as it starts something: its word for what its eye is on, maybeSpeak in decide.ts.)
        if (e.type === 'effect' && e.target === 'critter') acts[e.note] = (acts[e.note] ?? 0) + 1;
        if (e.type === 'punishment' && e.source === 'the other critter took it') acts['jealous (the other took it)'] = (acts['jealous (the other took it)'] ?? 0) + 1;
        if (e.type === 'decided') {
          starts++;
          if (e.target === 'critter') aboutOther++;
        }
      }
      const [a, b] = s.critters;
      if (!a || !b) continue;
      trail[0].push({ x: a.pet.x, ...(a.pet.z !== undefined ? { z: a.pet.z } : {}) });
      trail[1].push({ x: b.pet.x, ...(b.pet.z !== undefined ? { z: b.pet.z } : {}) });
      for (const c of s.critters) {
        if (c.pet.dead) continue;
        aliveMin += 1 / TICK_HZ / 60;
        // (Walking away from the other: a Caution about its body with no hurt or fright, just begun.)
        if (c.pet.caution.thing >= 1000 && !c.pet.caution.fear && !c.pet.caution.pain && c.pet.caution.left === c.pet.caution.total - 1) walkAways++;
        const w = win.get(c.id) ?? { hurt: 0, upset: 0 };
        w.hurt = Math.max(w.hurt, c.chem.drives[SORE], c.chem.drives[SCARED]);
        w.upset = Math.max(w.upset, c.chem.drives[UPSET]);
        win.set(c.id, w);
        upsetTop = Math.max(upsetTop, c.chem.drives[UPSET]);
        if (!c.pet.asleep) {
          awake++;
          if (c.pet.attention === CRIT) eyeOnOther++;
        }
      }
      if ((k + 1) % HALF_MIN === 0) {
        for (const w of win.values()) {
          if (w.hurt >= 0.15) {
            hurtWindows++;
            if (w.upset >= 0.15) hurtUpset++;
            if (w.upset >= 0.1) hurtUpset10++;
            hurtUpsets.push(w.upset);
          }
          hurtPeak = Math.max(hurtPeak, w.hurt);
          upsetPeak = Math.max(upsetPeak, w.upset);
        }
        win.clear();
      }
      if (a.pet.dead || b.pet.dead) continue;
      const d = apart(a.pet, b.pet);
      const liking = (a.social.affinity + b.social.affinity) / 2;
      for (const bd of [all, liking >= g0.pullFull ? liked : liking < g0.avoidBelow ? disliked : middling, ...(liking < 0.3 ? [under] : [])]) {
        bd.n++;
        if (d <= TOGETHER) bd.together++;
        if (d < OVERLAP) bd.overlap++;
      }
    }
    // Chance: where one was against where the other was half the run later (or earlier), so the room, its things and each
    // one's habits are the same but the two are no longer tied to each other.
    const n = Math.min(trail[0].length, trail[1].length);
    for (let k = 0; k < n; k++) {
      const d = apart(trail[0][k], trail[1][(k + Math.floor(n / 2)) % n]);
      chance.n++;
      if (d <= TOGETHER) chance.together++;
      if (d < OVERLAP) chance.overlap++;
    }
    for (const c of s.critters) if (!c.pet.dead) endLiking.push(c.social.affinity);
    if (s.critters.every((c) => !c.pet.dead)) pairEnd.push((s.critters[0].social.affinity + s.critters[1].social.affinity) / 2);
  }
  const bins = [0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 1.01];
  const spread = bins.slice(0, -1).map((lo, i) => `${lo}-${bins[i + 1] > 1 ? 1 : bins[i + 1]}: ${endLiking.filter((v) => v >= lo && v < bins[i + 1]).length}`).join(', ');
  const sorted = [...pairEnd].sort((x, y) => x - y);
  const q = (p: number): string => f(sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? NaN, 2);
  const row = (name: string, bd: Band): string => `${name} ${pc(bd.together, bd.n)} together, ${pc(bd.overlap, bd.n)} overlap (${f(bd.n / TICK_HZ / 60)} min)`;
  console.log(`\n${room === 'full' ? 'flat' : 'roaming'} room, ${SEEDS} pairs, ${MINUTES} min, left alone`);
  console.log(`  within ${TOGETHER} steps / bodies overlap (nearer than ${OVERLAP}): ${row('all', all)}; ${row('chance', chance)}`);
  console.log(`  by liking (the mean of the two): ${row(`liked (${g0.pullFull}+)`, liked)}; ${row('middling', middling)}; ${row(`disliked (under ${g0.avoidBelow}, where it walks away)`, disliked)}; ${row('under 0.3', under)}`);
  console.log(`  liking at the end, each critter alive: ${spread}; pairs (mean of the two) quartiles ${q(0.25)} / ${q(0.5)} / ${q(0.75)}, lowest ${f(sorted[0] ?? NaN, 2)}, highest ${f(sorted[sorted.length - 1] ?? NaN, 2)}; pairs liked (${g0.pullFull}+) ${pairEnd.filter((v) => v >= g0.pullFull).length}, disliked (under ${g0.avoidBelow}) ${pairEnd.filter((v) => v < g0.avoidBelow).length}, under 0.3 ${pairEnd.filter((v) => v < 0.3).length}, of ${pairEnd.length}`);
  console.log(`  upset: half-minutes with sore or scared at 15%+: ${hurtWindows}; upset 15%+ in ${pc(hurtUpset, hurtWindows)} of them (10%+ in ${pc(hurtUpset10, hurtWindows)}; its median ${pc([...hurtUpsets].sort((x, y) => x - y)[Math.floor(hurtUpsets.length / 2)] ?? NaN, 1)}); peaks: upset ${pc(upsetPeak, 1)}, sore or scared ${pc(hurtPeak, 1)}; highest upset ${pc(upsetTop, 1)}`);
  console.log(`  talk: of what it starts (what it names as it starts), about the other ${pc(aboutOther, starts)} of ${starts}; its eye on the other ${pc(eyeOnOther, awake)} of the time awake`);
  console.log(`  between them, a critter-minute: ${Object.entries(acts).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${f(v / aliveMin, 2)}`).join('; ')}; walked away from the other ${f(walkAways / aliveMin, 2)}`);
  console.log(`  died ${died} of ${2 * SEEDS}${died ? ` (${Object.entries(diedOf).map(([k, v]) => `${k} ${v}`).join(', ')})` : ''}`);
}

console.log(`LK: ${SEEDS} pairs, ${MINUTES} minutes, left alone; the tuned effect numbers and the harm dial.`);
for (const room of ROOMS) measure(room);
