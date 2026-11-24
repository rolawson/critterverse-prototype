// FL: falls and time up high, for newborns in the full room on the same seeds. Run from app/:
//   node scripts/fl.ts alone 300      left alone, 40 minutes or until dead
//   node scripts/fl.ts taught 120     taught nonstop, cared for 25 s after a feeling goes low (40 minutes or until dead)
//   node scripts/fl.ts teach 60       how long a lone critter takes to learn six words from birth (deaths off)
// To compare, run it in a copy of the code from before (git archive) with the same counts.
import { fs } from './naturalist/node.ts';
import { defaultGenome } from '../src/core/genome.ts';
import { harmFrom, setHarmDial } from '../src/core/harm.ts';
import { createSim, step } from '../src/core/sim.ts';
import { setEffectOverrides } from '../src/core/overrides.ts';
import { feedOrPress, knows, noDeath, teachNoun, teachVerbByPat, ticks } from '../src/core/testkit.ts';
import { inSight } from '../src/core/sight.ts';
import { surfaceOf } from '../src/core/room.ts';
import type { ClassName, Command, SimState, VerbName } from '../src/core/types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS } from '../src/core/types.ts';

const map = JSON.parse(fs.readFileSync('effects.json', 'utf8')) as Record<string, number>;
setEffectOverrides(map);
setHarmDial(harmFrom(map));

const ARGV = (globalThis as { process?: { argv: string[] } }).process?.argv ?? [];
const [mode, count] = [ARGV[2] ?? 'alone', Number(ARGV[3] ?? 30)];
const MINUTES = Number(ARGV[4] ?? 40);
const HUNGER = DRIVES.indexOf('hunger');
const WORDS: { cls: ClassName; word: string }[] = [
  { cls: 'ball', word: 'bo' }, { cls: 'doll', word: 'dali' }, { cls: 'jack', word: 'jaka' }, { cls: 'trampoline', word: 'tramo' },
  { cls: 'platform', word: 'plati' }, { cls: 'lamp', word: 'luma' }, { cls: 'jambox', word: 'jamo' }, { cls: 'soup', word: 'supa' },
];
const VERB_WORDS: { verb: VerbName; word: string }[] = [
  { verb: 'push', word: 'pusha' }, { verb: 'jump', word: 'jupi' }, { verb: 'hit', word: 'hita' }, { verb: 'come', word: 'koma' },
];
const median = (xs: number[]): number => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)] : NaN);
const f = (x: number, d = 2): string => (Number.isFinite(x) ? x.toFixed(d) : 'n/a');

interface Run { died: number; of: string; diedUp: boolean; falls: Record<string, number>; ladder: number; highSec: number; edgeSec: number; stays: number[]; livedSec: number; words: number; seeFear: number }

function one(seed: number, taught: boolean): Run {
  const s = createSim(seed, undefined, 'full');
  const me = (): SimState['critters'][0] => s.critters[0];
  const r: Run = { died: NaN, of: '', diedUp: false, falls: {}, ladder: 0, highSec: 0, edgeSec: 0, stays: [], livedSec: 0, words: 0, seeFear: 0 };
  const bowl = s.objects.find((o) => o.kind === 'soup')!;
  let emptySince = -1;
  const lowSince = DRIVES.map(() => -1);
  // The nonstop teacher: point (or say a verb), 1.4 s, say, 1 s, pat, 2 s, the next word.
  let at = 0;
  let next = 0;
  let phase = 0;
  let up = 0;
  for (let t = 0; t < ticks(MINUTES * 60) && !me().pet.dead; t++) {
    const commands: Command[] = [];
    if (taught) {
      if (bowl.state === 'empty') {
        if (emptySince < 0) emptySince = t;
        if (t - emptySince >= ticks(10)) {
          commands.push({ type: 'toggle', id: bowl.id });
          emptySince = -1;
        }
      }
      let care = false;
      for (let d = 0; d < DRIVES.length; d++) {
        if (me().chem.drives[d] > me().genome.low.above) {
          if (lowSince[d] < 0) lowSince[d] = t;
        } else if (me().chem.drives[d] < 0.5) lowSince[d] = -1;
        if (lowSince[d] >= 0 && t - lowSince[d] >= ticks(25)) {
          if (d === HUNGER) {
            if (t % ticks(5) === 0 && !(VERBS[me().pet.action] === 'eat' && me().pet.phase === 'act')) commands.push(...feedOrPress(s));
          } else if (t % ticks(3) === 0) care = true;
        }
      }
      if (care) commands.push({ type: 'pat' });
      if (t >= next && !me().pet.asleep) {
        const i = at % (WORDS.length + VERB_WORDS.length);
        const w = i < WORDS.length ? WORDS[i] : null;
        const c = w ? CLASSES.indexOf(w.cls) : -1;
        if (phase === 0) {
          const ready = !w || s.objects.some((o) => o.cls === c && o.present && inSight(s, me(), o.x));
          if (!ready) at++;
          else {
            if (w) commands.push({ type: 'point', cls: c });
            commands.push({ type: 'listen' });
            phase = 1;
            next = t + ticks(1.4);
          }
        } else if (phase === 1) {
          commands.push({ type: 'say', text: w ? w.word : VERB_WORDS[i - WORDS.length].word });
          phase = 2;
          next = t + ticks(1.5);
        } else {
          commands.push({ type: 'pat' });
          phase = 0;
          at++;
          next = t + ticks(2);
        }
      }
    }
    const perch = me().pet.perch;
    for (const e of step(s, commands)) {
      if (e.type === 'died') {
        r.died = s.tick / TICK_HZ / 60;
        r.of = e.drive;
        r.diedUp = perch !== -1;
      }
      if (e.type === 'fell') r.falls[e.from ?? 'platform'] = (r.falls[e.from ?? 'platform'] ?? 0) + 1;
    }
    r.livedSec += 1 / TICK_HZ;
    if (perch !== -1) {
      up++;
      r.highSec += 1 / TICK_HZ;
      const p = surfaceOf(s, perch);
      if (p && p.half - Math.abs(me().pet.x - p.mid) <= 4) r.edgeSec += 1 / TICK_HZ;
    } else if (up) {
      r.stays.push(up / TICK_HZ);
      up = 0;
    }
  }
  r.words = WORDS.filter((w) => knows(s, w.word, 'noun', w.cls)).length + VERB_WORDS.filter((w) => knows(s, w.word, 'verb', w.verb)).length;
  return r;
}

if (mode === 'teach') {
  const secs: number[] = [];
  let ok = 0;
  let of = 0;
  const each: Record<string, number[]> = {};
  for (let seed = 1; seed <= count; seed++) {
    const s = createSim(seed, noDeath(defaultGenome()), 'full');
    for (let i = 0; i < ticks(5); i++) step(s);
    for (const job of [() => teachNoun(s, 'ball', 'bo'), () => teachNoun(s, 'doll', 'dali'), () => teachNoun(s, 'lamp', 'luma'), () => teachVerbByPat(s, 'push', 'pusha'), () => teachVerbByPat(s, 'jump', 'jupi'), () => teachVerbByPat(s, 'come', 'koma')]) {
      const x = job();
      of++;
      const key = String(job).split("'")[1];
      (each[key] ??= []).push(x.learned ? x.seconds : NaN);
      if (x.learned) {
        ok++;
        secs.push(x.seconds);
      }
    }
  }
  console.log(`teach, ${count} newborns: ${ok}/${of} learned, median ${f(median(secs), 1)} s a word, mean ${f(secs.reduce((a, b) => a + b, 0) / secs.length, 1)} s`);
  for (const [k, v] of Object.entries(each)) console.log(`  ${k}: ${v.filter((x) => !Number.isNaN(x)).length}/${v.length}, median ${f(median(v.filter((x) => !Number.isNaN(x))), 1)} s`);
} else {
  const rs: Run[] = [];
  for (let seed = 1; seed <= count; seed++) rs.push(one(seed, mode === 'taught'));
  const died = rs.map((r) => (Number.isNaN(r.died) ? Infinity : r.died)).sort((a, b) => a - b);
  const half = died[Math.ceil(count / 2) - 1];
  const livedMin = rs.reduce((a, r) => a + r.livedSec, 0) / 60;
  const total = (k: string): number => rs.reduce((a, r) => a + (r.falls[k] ?? 0), 0);
  const all = total('platform') + total('ladder') + total('high shelf');
  const by20 = died.filter((x) => x <= 20).length;
  const causes: Record<string, number> = {};
  for (const r of rs) if (r.of) causes[r.of + (r.diedUp ? ' (up high)' : '')] = (causes[r.of + (r.diedUp ? ' (up high)' : '')] ?? 0) + 1;
  const stays = rs.flatMap((r) => r.stays);
  const sum = (g: (r: Run) => number): number => rs.reduce((a, r) => a + g(r), 0);
  console.log(`${mode}, ${count} newborns, up to ${MINUTES} min: half dead at ${half === Infinity ? `more than ${MINUTES}` : f(half, 1)} min; dead by 10 ${f((30 * died.filter((x) => x <= 10).length) / count, 1)}, by 20 ${f((30 * by20) / count, 1)}, by ${MINUTES} ${f((30 * died.filter((x) => x !== Infinity).length) / count, 1)} of 30`);
  console.log(`  falls ${f(all / count)} a critter, ${f((10 * all) / livedMin)} in 10 min of life (platform ${f(total('platform') / count)}, high shelf ${f(total('high shelf') / count)}, ladder ${f(total('ladder') / count)})`);
  console.log(`  up high ${f((100 * sum((r) => r.highSec)) / sum((r) => r.livedSec), 1)}% of its life (${f(sum((r) => r.highSec) / count / 60, 1)} min); within 4 of an edge ${f((100 * sum((r) => r.edgeSec)) / sum((r) => r.livedSec), 1)}%; a stay median ${f(median(stays), 1)} s, longest ${f(Math.max(0, ...stays), 0)} s`);
  console.log(`  died of: ${Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${f((30 * v) / count, 1)}`).join(', ')}; words known ${f(sum((r) => r.words) / count)}`);
}
