// Section 1's levers (Rob, 11/21: "the hunger/loneliness levers make sense to me"): a hungry pet wakes up, and a little
// company it can find alone (a cuddle with the doll, the grown plant).

import { describe, expect, it } from 'vitest';
import { bodyCard, thingCard } from './describe.ts';
import { defaultGenome } from './genome.ts';
import { canDo, createSim, step } from './sim.ts';
import { ticks } from './testkit.ts';
import type { DriveName, SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';

const D = (n: string) => DRIVES.indexOf(n as DriveName);
const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;

/** Asleep on the bed, as tired as a sleep starts. */
function asleepOnBed(s: SimState): void {
  const bed = thing(s, 'bed');
  s.critters[0].pet.x = bed.x + 2;
  s.critters[0].pet.attention = bed.cls;
  s.critters[0].pet.action = VERBS.indexOf('sleep');
  s.critters[0].pet.phase = 'act';
  s.critters[0].pet.phaseTicks = 0;
  s.critters[0].pet.effectDone = false;
  s.critters[0].pet.asleep = true;
  s.critters[0].pet.wakeAt = s.tick + ticks(60);
  s.critters[0].brain.redecideAt = -1;
  s.critters[0].chem.drives[D('tiredness')] = 0.7;
}

describe('a hungry pet wakes up (Rob, 11/21)', () => {
  it('asleep, it wakes once hunger passes the line, and not before', () => {
    const g = defaultGenome();
    const s = createSim(2, g, 'full');
    asleepOnBed(s);
    s.critters[0].chem.drives[D('hunger')] = g.body.hungerWakesAbove - 0.05;
    for (let i = 0; i < ticks(2); i++) step(s);
    expect(s.critters[0].pet.asleep).toBe(true);
    s.critters[0].chem.drives[D('hunger')] = g.body.hungerWakesAbove + 0.01;
    const ev: SimEvent[] = [];
    for (let i = 0; i < 3; i++) ev.push(...step(s));
    expect(s.critters[0].pet.asleep).toBe(false);
    expect(ev.some((e) => e.type === 'sleep' && !e.asleep && e.by === 'itself')).toBe(true);
  });

  it('that hungry, it won\'t go to sleep by itself; told "sleep", it does; 0 turns the rule off', () => {
    const g = defaultGenome();
    const s = createSim(2, g, 'full');
    const bed = thing(s, 'bed');
    s.critters[0].pet.x = bed.x + 2;
    s.critters[0].pet.attention = bed.cls;
    s.critters[0].chem.drives[D('tiredness')] = 0.8;
    s.critters[0].chem.drives[D('hunger')] = g.body.hungerWakesAbove + 0.05;
    const SLEEP = VERBS.indexOf('sleep');
    expect(canDo(s, s.critters[0], SLEEP)).toBe(false);
    s.critters[0].brain.heardVerb[SLEEP] = 1;
    expect(canDo(s, s.critters[0], SLEEP)).toBe(true);
    s.critters[0].brain.heardVerb[SLEEP] = 0;
    s.critters[0].genome.body.hungerWakesAbove = 0;
    expect(canDo(s, s.critters[0], SLEEP)).toBe(true);
  });
});

describe('a little company it can find alone (Rob, 11/21)', () => {
  it('a cuddle with the doll eases loneliness, once it has heard it squeak; the grown plant more than before', () => {
    const g = defaultGenome();
    const s = createSim(3, g, 'full');
    const doll = thing(s, 'doll');
    s.critters[0].pet.squeaksHeard = 1;
    s.critters[0].pet.x = doll.x + 3;
    s.critters[0].pet.attention = CLASSES.indexOf('doll');
    s.critters[0].pet.action = VERBS.indexOf('rest');
    s.critters[0].pet.phase = 'approach';
    s.critters[0].pet.phaseTicks = 0;
    s.critters[0].pet.effectDone = false;
    s.critters[0].brain.redecideAt = -1;
    s.critters[0].chem.drives[D('loneliness')] = 0.8;
    s.critters[0].chem.drives[D('tiredness')] = 0.2;
    for (let i = 0; i < ticks(2); i++) step(s);
    expect(s.critters[0].chem.drives[D('loneliness')]).toBeLessThan(0.8 - g.world.dollCuddleCompanyPerSec * 0.5);
    expect(g.world.plantLookCompanyPerSec).toBeGreaterThan(0.01);
    expect(thingCard(g, 'doll').lines.some((l) => l.startsWith('lie down') && l.includes(`loneliness −${g.world.dollCuddleCompanyPerSec} a second`))).toBe(true);
    expect(bodyCard(g).lines.some((l) => l.includes(`hungrier than ${g.body.hungerWakesAbove}`))).toBe(true);
  });
});
