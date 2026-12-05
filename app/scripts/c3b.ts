// C3b: catching a feeling, comforting and bringing food, measured (11/28). `npm run measure -- c3b` (the tuned effect numbers
// and the harm dial, as the rest of `measure`). The same 30 pairs of newborns in the full room for 20 minutes, left alone
// and with a light touch (as the faces measure: a pat every 30 s, food held out or the bread box pressed when either is
// hungry, the soup refilled 10 s after it empties), with C3b on and switched off (`faces.help` 0). The harm check: pair
// deaths may not rise with it on. C3B_SET="catchShare=0.05" tries other numbers in the genome's `faces` block;
// C3B_MIN=60 measures an hour.

import { createSim, step } from '../src/core/sim.ts';
import { defaultGenome } from '../src/core/genome.ts';
import { feedOrPress, ticks } from '../src/core/testkit.ts';
import type { Command, DriveName } from '../src/core/types.ts';
import { DRIVES, VERBS } from '../src/core/types.ts';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);
const MINUTES = Number(env.C3B_MIN ?? 20);
const SET = env.C3B_SET ?? '';
const HUNGER = DRIVES.indexOf('hunger');
const FEAR = DRIVES.indexOf('fear');
const UPSET = DRIVES.indexOf('distress');

function genome(help: number) {
  const g = defaultGenome();
  for (const pair of SET ? SET.split(',') : []) {
    const [k, v] = pair.split('=');
    (g.faces as unknown as Record<string, number>)[k] = Number(v);
  }
  g.faces.help = help;
  return g;
}

interface Run {
  died: DriveName[];
  /** Per critter: moments it caught fear, and upset. */
  caughtFear: number[];
  caughtUpset: number[];
  comforts: number;
  gifts: number;
  eaten: number;
}

function onePair(seed: number, touch: boolean, help: number): Run {
  const s = createSim(seed, genome(help), 'full');
  step(s, [{ type: 'add' }]);
  const bowl = s.objects.find((o) => o.kind === 'soup');
  let emptySince = -1;
  const r: Run = { died: [], caughtFear: [0, 0], caughtUpset: [0, 0], comforts: 0, gifts: 0, eaten: 0 };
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
    const before = s.critters.map((c) => [c.social.caught?.[FEAR] ?? 0, c.social.caught?.[UPSET] ?? 0]);
    for (const e of step(s, commands)) {
      if (e.type === 'died') r.died.push(e.drive);
      else if (e.type === 'effect' && e.helped === 'comfort') r.comforts++;
      else if (e.type === 'effect' && e.helped === 'give') r.gifts++;
      else if (e.type === 'fed') r.eaten++;
    }
    s.critters.forEach((c, i) => {
      if (i > 1) return;
      if ((c.social.caught?.[FEAR] ?? 0) > before[i][0] + 1e-12) r.caughtFear[i]++;
      if ((c.social.caught?.[UPSET] ?? 0) > before[i][1] + 1e-12) r.caughtUpset[i]++;
    });
  }
  return r;
}

export function c3bPass(): void {
  console.log(`\n== C3b: catching, comforting, bringing food (${SEEDS.length} pairs, ${MINUTES} minutes, full room${SET ? `; ${SET}` : ''}) ==`);
  const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
  for (const [touch, title] of [[false, 'left alone'], [true, 'a light touch']] as const) {
    for (const help of [0, 1]) {
      const runs = SEEDS.map((seed) => onePair(seed, touch, help));
      const died = runs.flatMap((r) => r.died);
      const by = new Map<string, number>();
      for (const d of died) by.set(d, (by.get(d) ?? 0) + 1);
      const fear = runs.flatMap((r) => r.caughtFear);
      const upset = runs.flatMap((r) => r.caughtUpset);
      console.log(`\n-- ${title}, C3b ${help ? 'on' : 'off'} --`);
      console.log(`deaths (of 60): ${died.length}${died.length ? ` (${[...by.entries()].map(([d, n]) => `${d} ${n}`).join(', ')})` : ''}; pairs with a death: ${runs.filter((r) => r.died.length > 0).length}; starved: ${by.get('hunger') ?? 0}`);
      console.log(`caught fear: ${sum(fear)} moments (mean ${(sum(fear) / fear.length).toFixed(1)} a critter, ${fear.filter((n) => n > 0).length} critters ever); caught upset: ${sum(upset)} (mean ${(sum(upset) / upset.length).toFixed(1)}, ${upset.filter((n) => n > 0).length} critters ever)`);
      console.log(`comforts: ${sum(runs.map((r) => r.comforts))}; gifts: ${sum(runs.map((r) => r.gifts))}; gifts eaten: ${sum(runs.map((r) => r.eaten))}`);
    }
  }
}
