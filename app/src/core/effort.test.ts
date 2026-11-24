// Effort rows and one converter (Rob, 11/21: each effect has one home; charging twice is a mistake).
// The body charges what an action costs, by its effort row; a thing only says what is special about it.

import { describe, expect, it } from 'vitest';
import { effortOf, exertion, isExercise } from './body.ts';
import { bodyCard, thingCard } from './describe.ts';
import { defaultGenome } from './genome.ts';
import { createSim, step } from './sim.ts';
import { ticks } from './testkit.ts';
import type { ClassName, DriveName, SimEvent, SimState, VerbName } from './types.ts';
import { CLASSES, DRIVES, KINDS, VERBS } from './types.ts';
import { CLASS_DEFS, KIND_DEFS, VERB_DEFS, affordanceFor, type Affordance, type AffordanceSource } from './world.ts';

const D = (n: string) => DRIVES.indexOf(n as DriveName);
const C = (n: string) => CLASSES.indexOf(n as ClassName);

function startDoing(s: SimState, cls: string, verb: string): void {
  s.critters[0].pet.previousAction = s.critters[0].pet.action;
  s.critters[0].pet.attention = C(cls);
  s.critters[0].pet.action = VERBS.indexOf(verb as VerbName);
  s.critters[0].brain.redecideAt = -1;
  s.critters[0].pet.phase = 'approach';
  s.critters[0].pet.phaseTicks = 0;
  s.critters[0].pet.effectDone = false;
  s.critters[0].pet.actionStartedAt = s.tick;
}

/** Walk it over and do it; how much tiredness and hunger rose on the tick the effect landed, and the events. */
function oneGo(cls: string, verb: string, setup?: (s: SimState) => void): { tired: number; hungry: number; ev: SimEvent[] } {
  const s = createSim(3, undefined, 'full');
  s.critters[0].chem.drives[D('boredom')] = 0.6;
  s.critters[0].chem.drives[D('tiredness')] = 0.2;
  s.critters[0].chem.drives[D('hunger')] = 0.3;
  setup?.(s);
  startDoing(s, cls, verb);
  const ev: SimEvent[] = [];
  let before = [0, 0];
  for (let i = 0; i < ticks(20); i++) {
    before = [s.critters[0].chem.drives[D('tiredness')], s.critters[0].chem.drives[D('hunger')]];
    const out = step(s);
    ev.push(...out);
    if (out.some((e) => e.type === 'effect' && e.verb === verb)) break;
  }
  const drift = defaultGenome().chem.drives;
  return { tired: s.critters[0].chem.drives[D('tiredness')] - before[0] - drift.tiredness.driftPerSec / 10, hungry: s.critters[0].chem.drives[D('hunger')] - before[1] - drift.hunger.driftPerSec / 10, ev };
}

const resolve = (g: ReturnType<typeof defaultGenome>, a: AffordanceSource | undefined, state?: string): Affordance | null =>
  !a ? null : typeof a === 'function' ? a(g, state) : a;

describe('effort rows and one converter (Rob, 11/21)', () => {
  it('the converter turns effort into tiredness and hunger, by plain multiplication', () => {
    const g = defaultGenome();
    expect(exertion(g, 2)).toEqual({ tiredness: 2 * g.body.tirePerEffort, hunger: 2 * g.body.hungerPerEffort });
    expect(exertion(g, 0)).toEqual({});
    expect(effortOf(g, 'jump', 1.5)).toBeCloseTo(1.5 * g.body.effort.jump, 10);
  });

  it('a bounce on the bed is charged once: the jump row, nothing of the bed\'s own', () => {
    const g = defaultGenome();
    const go = oneGo('bed', 'jump');
    // (HC: a plain jump is light; the bed's bounce is a hard burst, as every jump was.)
    expect(g.body.effort.jump * g.world.bedJumpEffort).toBeCloseTo(1, 9);
    expect(go.tired).toBeCloseTo(g.body.tirePerEffort, 3);
    expect(go.hungry).toBeCloseTo(g.body.hungerPerEffort, 3);
  });

  it('a thing that makes an action harder says so as a multiplier: the trampoline ×10 (HC, of a light jump), the ball ×5, a heavy push ×5', () => {
    const g = defaultGenome();
    const tire = (effort: number) => effort * g.body.tirePerEffort;
    expect(oneGo('trampoline', 'jump').tired).toBeCloseTo(tire(g.body.effort.jump * g.world.trampolineJumpEffort), 3);
    expect(oneGo('ball', 'push').tired).toBeCloseTo(tire(g.body.effort.push * g.world.ballPlayEffort), 3);
    expect(oneGo('ball', 'hit').tired).toBeCloseTo(tire(g.body.effort.hit * g.world.ballPlayEffort), 3);
    // A nudge is light.
    expect(oneGo('food', 'push').tired).toBeCloseTo(tire(g.body.effort.push), 3);
    // Pushing the bed: straining at it, unpunished (it used to be 0.03 tiredness of its own, punished).
    const bed = oneGo('bed', 'push');
    expect(bed.tired).toBeCloseTo(tire(g.body.effort.push * g.world.heavyPushEffort), 3);
    expect(bed.ev.some((e) => e.type === 'punishment')).toBe(false);
  });

  it('effort is unpunished: no punishment comes of the cost', () => {
    const go = oneGo('platform', 'climb');
    expect(go.tired).toBeGreaterThan(0);
    expect(go.ev.some((e) => e.type === 'punishment' && /tired|effort|exercise/.test(e.source))).toBe(false);
  });

  // The guard (the plan's first test): a thing never restates a cost the body charges. Removing `tires` from the type
  // catches most of it at compile time; this catches a drive change that is really a cost.
  it('no thing, in any state, charges tiredness or hunger for an action that takes effort', () => {
    const g = defaultGenome();
    const bad: string[] = [];
    const costs = (a: Affordance): string[] => {
      const found: string[] = [];
      for (const [field, c] of [['drives', a.drives], ['drivesPerSec', a.drivesPerSec], ['drifts', a.drifts]] as const) {
        for (const d of ['tiredness', 'hunger'] as const) if ((c?.[d] ?? 0) > 0) found.push(`${field}.${d}`);
      }
      if (a.sleepy) found.push('sleepy');
      if ('tires' in a) found.push('tires');
      return found;
    };
    for (const kind of KINDS) {
      for (const st of KIND_DEFS[kind].states.length ? KIND_DEFS[kind].states : ['']) {
        const cls = KIND_DEFS[kind].classFor(st);
        for (const verb of VERBS) {
          const a = resolve(g, CLASS_DEFS[cls].affordances[verb], st);
          if (!a || !(effortOf(g, verb, a.effortTimes) > 0)) continue;
          for (const c of costs(a)) bad.push(`${cls} ${verb}: ${c}`);
        }
      }
    }
    for (const verb of VERBS) {
      const a = resolve(g, VERB_DEFS[verb].anywhere);
      if (!a || !(effortOf(g, verb, a.effortTimes) > 0)) continue;
      for (const c of costs(a)) bad.push(`(anywhere) ${verb}: ${c}`);
    }
    expect(bad).toEqual([]);
  });

  it('"exercise" is a label worked out from the effort, not a rule', () => {
    const g = defaultGenome();
    const ex = (verb: VerbName, kind: string | null) => {
      const obj = kind ? createSim(1, undefined, 'full').objects.find((o) => o.kind === kind)! : null;
      const a = affordanceFor(g, verb, obj);
      return isExercise(g, effortOf(g, verb, a?.effortTimes));
    };
    expect(ex('jump', 'bed')).toBe(true);
    expect(ex('jump', 'trampoline')).toBe(true);
    // (HC: a jump on nothing is light.)
    expect(ex('jump', null)).toBe(false);
    expect(ex('throw', 'ball')).toBe(true);
    expect(ex('climb', 'platform')).toBe(true);
    expect(ex('push', 'ball')).toBe(true);
    expect(ex('push', 'doll')).toBe(false);
    expect(ex('grab', 'doll')).toBe(false);
    expect(ex('eat', 'food')).toBe(false);
  });

  it('the cards say it: the bed\'s bounce once, the trampoline ×10, and the body\'s own card has every row', () => {
    const g = defaultGenome();
    const line = (kind: (typeof KINDS)[number], start: string) => thingCard(g, kind).lines.find((l) => l.startsWith(start)) ?? '';
    expect(line('bed', 'jump on it')).toContain(`exercise, ×6.67 here: tiredness +${g.body.tirePerEffort}`);
    expect(line('trampoline', 'jump on it')).toContain('×10 here');
    expect(line('ball', 'push')).toContain('×5 here');
    expect(line('bed', 'push')).toContain('×5 here');
    const body = bodyCard(g);
    for (const verb of VERBS) if (g.body.effort[verb] > 0) expect(body.lines.some((l) => l.includes(`effort ${Math.round(g.body.effort[verb] * 100) / 100} a go`)), verb).toBe(true);
    expect(body.lines.some((l) => l.startsWith('walking:'))).toBe(true);
  });
});
