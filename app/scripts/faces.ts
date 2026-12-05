// C3a: reading the other's face, measured (11/28). `npm run measure -- faces` (the tuned effect numbers and the harm dial,
// as the rest of `measure`). 30 pairs of newborns in the full room for 20 minutes, left alone and with a light touch (a pat
// every 30 s to the selected one, food held out or the bread box pressed when either is hungry (0.6), the soup refilled
// 10 s after it empties). For each critter at the end: how many of the other's faces it reads, and how many it reads
// wrong, meaning the feeling it reads isn't the other's strongest feeling (content when none shows) most of the times it
// saw the other show that face. Reported, not tuned.

import { CONTENT, FACES, LOW_FACE, READINGS, faceOf, facesKnown, innateReading, seesFace, showsFeeling } from '../src/core/faces.ts';
import type { Face } from '../src/core/faces.ts';
import { strongestFeeling } from '../src/core/inspect.ts';
import { otherOf } from '../src/core/others.ts';
import { createSim, step } from '../src/core/sim.ts';
import { defaultGenome } from '../src/core/genome.ts';
import { feedOrPress, ticks } from '../src/core/testkit.ts';
import type { Command } from '../src/core/types.ts';
import { DRIVES, FEELINGS, VERBS } from '../src/core/types.ts';

const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);
const MINUTES = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.FACES_MIN ?? 20);
const HUNGER = DRIVES.indexOf('hunger');

interface One {
  read: number;
  /** Read and seen, besides the innate faces (scared, sore and their low states). */
  learned: number;
  wrong: number;
  seenFaces: number;
  /** The other's hungry and scared faces: not seen, seen and unread, read right, read as something else. */
  hungry: 'unseen' | 'unread' | 'hunger' | 'other';
  scared: 'unseen' | 'unread' | 'hunger' | 'other';
  /** Per face read: [face, read as, the other's strongest most often]. */
  readings: [Face, number, number][];
}
interface PairRun {
  critters: One[];
  died: number;
}

/** FACES_SET="liftAbove=2,minSeen=10" tries other numbers in the genome's `faces` block. */
const SET = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.FACES_SET ?? '';
function genome() {
  const g = defaultGenome();
  for (const pair of SET ? SET.split(',') : []) {
    const [k, v] = pair.split('=');
    (g.faces as unknown as Record<string, number>)[k] = Number(v);
  }
  return g;
}

const name = (r: number): string => (r === CONTENT ? 'content' : FEELINGS[DRIVES[r]]);

function onePair(seed: number, touch: boolean): PairRun {
  const s = createSim(seed, genome(), 'full');
  step(s, [{ type: 'add' }]);
  // What each saw: counts[watcher][face][the other's strongest feeling].
  const counts = s.critters.map(() => new Map<Face, number[]>());
  const bowl = s.objects.find((o) => o.kind === 'soup');
  let emptySince = -1;
  let died = 0;
  for (let t = 0; t < ticks(MINUTES * 60) && s.critters.some((c) => !c.pet.dead); t++) {
    const commands: Command[] = [];
    if (touch) {
      if (t > 0 && t % ticks(30) === 0) commands.push({ type: 'pat' });
      const hungry = s.critters.some((c) => !c.pet.dead && c.chem.drives[HUNGER] >= 0.6 && !(VERBS[c.pet.action] === 'eat' && c.pet.phase === 'act'));
      if (t % ticks(5) === 0 && hungry) commands.push(...feedOrPress(s));
      if (bowl && bowl.state === 'empty') {
        if (emptySince < 0) emptySince = t;
        if (t - emptySince >= ticks(10)) {
          commands.push({ type: 'toggle', id: bowl.id });
          emptySince = -1;
        }
      }
    }
    for (const e of step(s, commands)) if (e.type === 'died') died++;
    s.critters.forEach((me, i) => {
      const other = otherOf(s, me);
      if (me.pet.dead || !other || !seesFace(s, me, other)) return;
      const face = faceOf(s, other);
      // (The yardstick follows the reading rule: only faces that show a feeling; a low state is the feeling it is the low
      // state of, the deepest one, as it chose the face.)
      if (!showsFeeling(face)) return;
      let truth: number;
      const low = DRIVES.findIndex((d) => LOW_FACE[d] === face);
      if (low >= 0) {
        let deepest = -1;
        for (let d = 0; d < DRIVES.length; d++) if ((other.pet.low?.[d] ?? 0) > 0 && LOW_FACE[DRIVES[d]] === face && (deepest < 0 || other.pet.low[d] > other.pet.low[deepest])) deepest = d;
        truth = deepest >= 0 ? deepest : low;
      } else {
        const f = strongestFeeling(s, other);
        truth = f ? DRIVES.indexOf(f.drive) : CONTENT;
      }
      const row = counts[i].get(face) ?? new Array<number>(READINGS).fill(0);
      row[truth]++;
      counts[i].set(face, row);
    });
  }
  return {
    died,
    critters: s.critters.map((me, i) => {
      const readings: [Face, number, number][] = [];
      let wrong = 0;
      let learned = 0;
      for (const { face, reads } of facesKnown(me)) {
        // (Scored only if it saw the other show it: an innate face it never saw isn't counted.)
        if (reads < 0 || !counts[i].has(face)) continue;
        if (innateReading(me, face) < 0) learned++;
        const row = counts[i].get(face)!;
        const most = row.indexOf(Math.max(...row));
        if (reads !== most) wrong++;
        readings.push([face, reads, most]);
      }
      const h = facesKnown(me).find((k) => k.face === 'hungry');
      const hungry = !counts[i].has('hungry') ? 'unseen' : !h || h.reads < 0 ? 'unread' : h.reads === HUNGER ? 'hunger' : 'other';
      const sc = facesKnown(me).find((k) => k.face === 'scared');
      const scared = !counts[i].has('scared') ? 'unseen' : !sc || sc.reads < 0 ? 'unread' : sc.reads === DRIVES.indexOf('fear') ? 'hunger' : 'other';
      return { read: readings.length, learned, wrong, seenFaces: counts[i].size, readings, hungry, scared } as One;
    }),
  };
}

export function facesPass(): void {
  console.log(`\n== C3a: reading the other's face (${SEEDS.length} pairs, ${MINUTES} minutes, full room${SET ? `; ${SET}` : ''}) ==`);
  for (const [touch, title] of [[false, 'left alone'], [true, 'a light touch']] as const) {
    const runs = SEEDS.map((seed) => onePair(seed, touch));
    const all = runs.flatMap((r) => r.critters);
    const reads = all.map((c) => c.read).sort((a, b) => a - b);
    const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
    const read = sum(reads);
    const wrong = sum(all.map((c) => c.wrong));
    const dist = new Map<number, number>();
    for (const n of reads) dist.set(n, (dist.get(n) ?? 0) + 1);
    console.log(`\n-- ${title} --`);
    console.log(`critters: ${all.length}; deaths: ${sum(runs.map((r) => r.died))}`);
    console.log(`faces read per critter: mean ${(read / all.length).toFixed(2)}, median ${reads[Math.floor(reads.length / 2)]}, max ${reads[reads.length - 1]}; reading none: ${reads.filter((n) => n === 0).length}`);
    console.log(`  how many read n faces: ${[...dist.entries()].map(([n, k]) => `${n}: ${k}`).join(', ')}`);
    const ln = all.map((c) => c.learned);
    console.log(`faces read besides the innate ones, per critter: mean ${(sum(ln) / all.length).toFixed(2)}, max ${Math.max(...ln)}; reading none besides: ${ln.filter((n) => n === 0).length}`);
    console.log(`faces seen at all per critter: mean ${(sum(all.map((c) => c.seenFaces)) / all.length).toFixed(2)}`);
    console.log(`faces read wrong: ${wrong} of ${read} (${read ? ((100 * wrong) / read).toFixed(0) : 0}%); critters with any wrong: ${all.filter((c) => c.wrong > 0).length}`);
    const hk = (k: One['hungry']): number => all.filter((c) => c.hungry === k).length;
    const sk = (k: One['scared']): number => all.filter((c) => c.scared === k).length;
    console.log(`the other's scared face: read as fear ${sk('hunger')}, as something else ${sk('other')}, seen but unread ${sk('unread')}, never seen ${sk('unseen')}`);
    console.log(`the other's hungry face: read as hunger ${hk('hunger')}, as something else ${hk('other')}, seen but unread ${hk('unread')}, never seen ${hk('unseen')}`);
    // Each face: how many read it, and what as.
    for (const face of FACES) {
      const as = all.flatMap((c) => c.readings.filter((r) => r[0] === face));
      if (as.length === 0) continue;
      const tally = new Map<string, number>();
      for (const [, r, most] of as) {
        const k = `${name(r)}${r === most ? '' : ` (wrong: mostly ${name(most)})`}`;
        tally.set(k, (tally.get(k) ?? 0) + 1);
      }
      console.log(`  ${face}: read by ${as.length}, as ${[...tally.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ×${n}`).join(', ')}`);
    }
  }
}
