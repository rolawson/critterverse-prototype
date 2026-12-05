// C3c: critters teaching each other, measured (11/28). `npm run measure -- c3c` (the tuned effect numbers and the harm dial,
// as the rest of `measure`). The same 30 seeds in the full room: first the player teaches the first critter 4 names of
// things, alone, before the second comes (so the second hears none of it), the way the other measures teach (tap the
// thing, wait for it to look, say the word, Pat). Then the second, a newborn, arrives, and the pair is left 20 minutes,
// alone and with a light touch (as the C3b measure: a Pat every 30 s, food held out or the bread box pressed when either
// is hungry, the soup refilled 10 s after it empties), with teaching on and switched off (`social.teachEverySec` 0).
// It counts how many of the 4 words the second knows at the end, the teaching words said and the yeses, and the deaths:
// deaths may not rise with teaching on. C3C_MIN=60 measures an hour; C3C_ONLY=alone (or touch) runs one half.

import { createSim, step } from '../src/core/sim.ts';
import { defaultGenome } from '../src/core/genome.ts';
import { meaningName, meaningOf } from '../src/core/language.ts';
import { feedOrPress, teachNoun, ticks } from '../src/core/testkit.ts';
import type { ClassName, Command, Critter, DriveName } from '../src/core/types.ts';
import { DRIVES, VERBS } from '../src/core/types.ts';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);
const MINUTES = Number(env.C3C_MIN ?? 20);
const ONLY = env.C3C_ONLY ?? '';
const HUNGER = DRIVES.indexOf('hunger');
/** The 4 names the player teaches the first critter: made-up words, as a player's are. */
const WORDS: [ClassName, string][] = [
  ['ball', 'boba'],
  ['doll', 'dimi'],
  ['jack', 'joko'],
  ['lamp', 'lulu'],
];

function genome(teach: boolean) {
  const g = defaultGenome();
  if (!teach) g.social.teachEverySec = 0;
  return g;
}

function knowsAs(c: Critter, word: string, cls: ClassName): boolean {
  const w = c.lang.words.find((x) => x.text === word);
  const m = w && w.known ? meaningOf(w) : null;
  return !!m && m.kind === 'noun' && meaningName(m) === cls;
}

interface Run {
  died: DriveName[];
  /** Of the 4, how many the first knew when the second came, and how many each knows at the end. */
  firstAtStart: number;
  firstAtEnd: number;
  secondAtEnd: number;
  teachings: number;
  /** Teachings of the 4 words. */
  teachingsOfFour: number;
  yeses: number;
  nuzzles: number;
  /** Teachings by the second critter (it learns words too). */
  bySecond: number;
}

function onePair(seed: number, touch: boolean, teach: boolean): Run {
  const s = createSim(seed, genome(teach), 'full');
  for (const [cls, word] of WORDS) teachNoun(s, cls, word, { pat: true, maxReps: 12 });
  const first = s.critters[0];
  const firstAtStart = WORDS.filter(([cls, word]) => knowsAs(first, word, cls)).length;
  step(s, [{ type: 'add' }]);
  const second = s.critters[1];
  const bowl = s.objects.find((o) => o.kind === 'soup');
  let emptySince = -1;
  const r: Run = { died: [], firstAtStart, firstAtEnd: 0, secondAtEnd: 0, teachings: 0, teachingsOfFour: 0, yeses: 0, nuzzles: 0, bySecond: 0 };
  const four = new Set(WORDS.map(([, w]) => w));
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
    for (const e of step(s, commands)) {
      if (e.type === 'died') r.died.push(e.drive);
      else if (e.type === 'said' && e.taught !== undefined) {
        r.teachings++;
        if (four.has(e.text.toLowerCase())) r.teachingsOfFour++;
        if (e.who === second.id) r.bySecond++;
      } else if (e.type === 'yes') {
        r.yeses++;
        if (e.nuzzled) r.nuzzles++;
      }
    }
  }
  r.firstAtEnd = WORDS.filter(([cls, word]) => knowsAs(first, word, cls)).length;
  r.secondAtEnd = WORDS.filter(([cls, word]) => knowsAs(second, word, cls)).length;
  return r;
}

export function c3cPass(): void {
  console.log(`\n== C3c: teaching each other (${SEEDS.length} pairs, ${MINUTES} minutes, full room; the first taught ${WORDS.length} names alone first) ==`);
  const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
  for (const [touch, title] of [[false, 'left alone'], [true, 'a light touch']] as const) {
    if (ONLY && ONLY !== (touch ? 'touch' : 'alone')) continue;
    for (const teach of [false, true]) {
      const runs = SEEDS.map((seed) => onePair(seed, touch, teach));
      const died = runs.flatMap((r) => r.died);
      const by = new Map<string, number>();
      for (const d of died) by.set(d, (by.get(d) ?? 0) + 1);
      const dist = [0, 1, 2, 3, 4].map((n) => runs.filter((r) => r.secondAtEnd === n).length);
      console.log(`\n-- ${title}, C3c ${teach ? 'on' : 'off'} --`);
      console.log(`first knew at the start: ${sum(runs.map((r) => r.firstAtStart))} of ${4 * runs.length}; at the end: ${sum(runs.map((r) => r.firstAtEnd))}`);
      console.log(`second knows at the end: ${sum(runs.map((r) => r.secondAtEnd))} of ${4 * runs.length} (mean ${(sum(runs.map((r) => r.secondAtEnd)) / runs.length).toFixed(2)} a pair; pairs by 0-4 words: ${dist.join(' / ')})`);
      console.log(`teachings: ${sum(runs.map((r) => r.teachings))} (of the 4 words ${sum(runs.map((r) => r.teachingsOfFour))}; by the second ${sum(runs.map((r) => r.bySecond))}); yeses: ${sum(runs.map((r) => r.yeses))} (nuzzled ${sum(runs.map((r) => r.nuzzles))})`);
      console.log(`deaths (of 60): ${died.length}${died.length ? ` (${[...by.entries()].map(([d, n]) => `${d} ${n}`).join(', ')})` : ''}; pairs with a death: ${runs.filter((r) => r.died.length > 0).length}`);
    }
  }
}
