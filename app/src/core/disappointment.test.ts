// Disappointment replaces "tired for nothing" and the let-down (Rob, 11/21). An action that paid off before (on that
// thing) and pays nothing now is a small dip, sized by what it expected, worn thin as the fun is. The tummy aches stay,
// as the food's own. The guard tests for old saves (v12, with everything the plan replaced) are here too.

import { describe, expect, it } from 'vitest';
import { bodyCard } from './describe.ts';
import { defaultGenome, type Genome } from './genome.ts';
import { asOneCritterSave, createSim, deserialize, letDownBy, run, serialize, step } from './sim.ts';
import { ticks } from './testkit.ts';
import type { ClassName, DriveName, SimEvent, SimState, VerbName } from './types.ts';
import { CLASSES, DRIVES, KINDS, VERBS } from './types.ts';
import { CLASS_DEFS, KIND_DEFS, VERB_DEFS, type Affordance, type AffordanceSource } from './world.ts';

const D = (n: string) => DRIVES.indexOf(n as DriveName);
const C = (n: string) => CLASSES.indexOf(n as ClassName);
const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;

/** Nothing builds up by itself, and effort costs nothing, so a test sees only what a go does. */
function stillGenome(change?: (g: Genome) => void): Genome {
  const g = defaultGenome();
  for (const d of DRIVES) g.chem.drives[d].driftPerSec = 0;
  g.chem.boredomBareTimes = 1;
  g.low.deathAfterSec = 0;
  g.body.tirePerEffort = 0;
  g.body.hungerPerEffort = 0;
  g.body.actSeconds.wait = 600;
  change?.(g);
  return g;
}

/** Walk over (from right beside it) and do it once; the events, and the punishment at the moment it landed. */
function oneGo(s: SimState, cls: string, verb: VerbName): { ev: SimEvent[]; punished: number } {
  const o = s.objects.find((x) => x.cls === C(cls))!;
  s.critters[0].pet.x = Math.min(220, o.x + 3);
  s.critters[0].pet.attention = o.cls;
  s.critters[0].pet.previousAction = s.critters[0].pet.action;
  s.critters[0].pet.action = VERBS.indexOf(verb);
  s.critters[0].brain.redecideAt = -1;
  s.critters[0].pet.phase = 'approach';
  s.critters[0].pet.phaseTicks = 0;
  s.critters[0].pet.effectDone = false;
  s.critters[0].pet.actionStartedAt = s.tick;
  const ev: SimEvent[] = [];
  let punished = 0;
  for (let i = 0; i < ticks(20); i++) {
    s.critters[0].chem.punishment = 0;
    const out = step(s);
    ev.push(...out);
    if (out.some((e) => e.type === 'effect' && e.verb === verb)) {
      punished = s.critters[0].chem.punishment;
      break;
    }
  }
  return { ev, punished };
}
const dipOf = (ev: SimEvent[]): number => ev.reduce((a, e) => a + (e.type === 'disappointed' ? e.dip : 0), 0);

describe('disappointment (Rob, 11/21)', () => {
  it('a newborn expects nothing: licking the empty bowl is no disappointment', () => {
    const s = createSim(2, stillGenome(), 'full');
    const bowl = thing(s, 'soup');
    bowl.state = 'empty';
    bowl.cls = C('empty bowl');
    s.critters[0].chem.drives[D('hunger')] = 0.8;
    expect(dipOf(oneGo(s, 'empty bowl', 'eat').ev)).toBe(0);
    expect(letDownBy(s, s.critters[0])).toBeNull();
  });

  it('once soup has fed it, licking the empty bowl while hungry lets it down: a lesson sized by what it expected, no upset kept, and a frown', () => {
    const g = stillGenome();
    // (LK: a let-down is upsetting by default since 11/28; this is the lesson-only setting, 0. lk.test.ts has the default.)
    g.mind.disappointUpset = 0;
    // (FR off: this test is about the let-down's own upset, and hunger 0.7 is past its line.)
    g.chem.wantUpsetPerSec = 0;
    g.chem.thwartUpset = 0;
    g.chem.wokenUpset = 0;
    const s = createSim(2, g, 'full');
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    oneGo(s, 'soup', 'eat');
    expect(s.critters[0].pet.expects['eat soup'][D('hunger')]).toBeCloseTo(g.mind.expectLearns * g.world.soupFill, 3);
    const bowl = thing(s, 'soup');
    expect(bowl.state).toBe('empty');
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    s.critters[0].chem.drives[D('distress')] = 0.1;
    const { ev, punished } = oneGo(s, 'empty bowl', 'eat');
    const sad = ev.find((e) => e.type === 'disappointed');
    expect(sad && sad.type === 'disappointed' && sad.expected).toBeGreaterThan(g.mind.expectLearns * g.world.soupFill * 0.99);
    expect(dipOf(ev)).toBeCloseTo(g.mind.disappointment * (sad && sad.type === 'disappointed' ? sad.expected : 0), 6);
    // A lesson with no feeling: punished, as an upset that size would be, and the upset is where it was.
    expect(punished).toBeGreaterThan(dipOf(ev) * g.chem.punishmentPerDriveRise * 0.5);
    expect(s.critters[0].chem.drives[D('distress')]).toBeCloseTo(0.1, 6);
    expect(letDownBy(s, s.critters[0])).toEqual({ kind: 'soup', drive: 'hunger' });
    // (Standing still, so it doesn't let itself down again meanwhile.)
    s.critters[0].pet.action = VERBS.indexOf('wait');
    s.critters[0].pet.phase = 'act';
    s.critters[0].pet.effectDone = true;
    s.critters[0].brain.redecideAt = -1;
    run(s, ticks(g.mind.disappointShowSec + 0.5));
    expect(letDownBy(s, s.critters[0])).toBeNull();
    // Each let-down moves the expectation toward nothing: the next is smaller.
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    expect(dipOf(oneGo(s, 'empty bowl', 'eat').ev)).toBeLessThan(dipOf(ev) * 0.75);
  });

  it('as upset, if the genome says so: upset rises by the dip', () => {
    const g = stillGenome((x) => {
      x.mind.disappointUpset = 1;
      // (FR off: this test is about the let-down's own upset, and hunger 0.7 is past its line.)
      x.chem.wantUpsetPerSec = 0;
      x.chem.thwartUpset = 0;
      x.chem.wokenUpset = 0;
    });
    const s = createSim(2, g, 'full');
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    oneGo(s, 'soup', 'eat');
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    s.critters[0].chem.drives[D('distress')] = 0.1;
    const dip = dipOf(oneGo(s, 'empty bowl', 'eat').ev);
    expect(dip).toBeGreaterThan(0);
    expect(s.critters[0].chem.drives[D('distress')]).toBeCloseTo(0.1 + dip, 4);
  });

  it('bouncing on the bed when it isn\'t bored, once it has paid: a dip, and smaller as the fun has worn thin', () => {
    const fresh = createSim(3, stillGenome(), 'full');
    fresh.critters[0].chem.drives[D('boredom')] = 0.6;
    oneGo(fresh, 'bed', 'jump');
    fresh.critters[0].chem.drives[D('boredom')] = 0;
    const once = dipOf(oneGo(fresh, 'bed', 'jump').ev);
    expect(once).toBeGreaterThan(0);
    // Bored, it pays: no dip.
    fresh.critters[0].chem.drives[D('boredom')] = 0.6;
    expect(dipOf(oneGo(fresh, 'bed', 'jump').ev)).toBe(0);

    const worn = createSim(3, stillGenome(), 'full');
    for (let i = 0; i < 6; i++) {
      worn.critters[0].chem.drives[D('boredom')] = 0.6;
      oneGo(worn, 'bed', 'jump');
    }
    worn.critters[0].chem.drives[D('boredom')] = 0;
    expect(dipOf(oneGo(worn, 'bed', 'jump').ev)).toBeLessThan(once * 0.6);
  });

  it('a heavy push that moves nothing, once pushing has paid on something: a dip; a nudge that moves the food is not', () => {
    const s = createSim(4, stillGenome(), 'full');
    s.critters[0].chem.drives[D('boredom')] = 0.6;
    oneGo(s, 'ball', 'push');
    expect(dipOf(oneGo(s, 'bed', 'push').ev)).toBeGreaterThan(0);
    const t = createSim(4, stillGenome(), 'full');
    t.critters[0].chem.drives[D('boredom')] = 0.6;
    oneGo(t, 'ball', 'push');
    expect(dipOf(oneGo(t, 'food', 'push').ev)).toBe(0);
  });

  it('a look that pays a second (the plant) isn\'t "nothing at all", whatever looking has paid elsewhere', () => {
    const s = createSim(4, stillGenome(), 'full');
    s.critters[0].chem.drives[D('boredom')] = 0.6;
    oneGo(s, 'food', 'look');
    expect(s.critters[0].pet.expects['look (anything)']?.[D('boredom')] ?? 0).toBeGreaterThan(0);
    s.critters[0].chem.drives.fill(0);
    expect(dipOf(oneGo(s, 'plant', 'look').ev)).toBe(0);
  });

  it('it doesn\'t expect comfort it doesn\'t need (your hand, below its level), and a tummy ache is the food\'s own let-down', () => {
    const g = stillGenome();
    const s = createSim(5, g, 'full');
    const hand = thing(s, 'hand');
    hand.present = true;
    s.critters[0].chem.drives[D('loneliness')] = 0.8;
    oneGo(s, 'hand', 'push');
    s.critters[0].chem.drives.fill(0);
    expect(dipOf(oneGo(s, 'hand', 'push').ev)).toBe(0);
    // Eating the apple when full: the ache, and no disappointment on top.
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    oneGo(s, 'food', 'eat');
    run(s, ticks(8));
    s.critters[0].chem.drives.fill(0);
    const ev = oneGo(s, 'food', 'eat').ev;
    expect(dipOf(ev)).toBe(0);
    expect(s.critters[0].chem.drives[D('distress')]).toBeCloseTo(g.world.tummyAche, 3);
  });

  // The step 1 guard, all of it now: no thing charges tiredness or hunger for nothing either.
  it('no thing, and no action anywhere, is tired or hungry for nothing: those were costs, and disappointment took them over', () => {
    const g = defaultGenome();
    const resolve = (a: AffordanceSource | undefined, st?: string): Affordance | null => (!a ? null : typeof a === 'function' ? a(g, st) : a);
    const bad: string[] = [];
    for (const kind of KINDS) {
      for (const st of KIND_DEFS[kind].states.length ? KIND_DEFS[kind].states : ['']) {
        for (const verb of VERBS) {
          const a = resolve(CLASS_DEFS[KIND_DEFS[kind].classFor(st)].affordances[verb], st);
          for (const d of ['tiredness', 'hunger'] as const) if ((a?.ifNoRelief?.[d] ?? 0) > 0) bad.push(`${kind} ${st} ${verb}: ${d}`);
        }
      }
    }
    for (const verb of VERBS) {
      const a = resolve(VERB_DEFS[verb].anywhere);
      for (const d of ['tiredness', 'hunger'] as const) if ((a?.ifNoRelief?.[d] ?? 0) > 0) bad.push(`(anywhere) ${verb}: ${d}`);
    }
    expect(bad).toEqual([]);
  });

  it('the body and mind card says it', () => {
    const g = defaultGenome();
    expect(bodyCard(g).lines.some((l) => l.includes('disappointed') && l.includes(`${g.mind.disappointment}`))).toBe(true);
  });
});

describe('old saves load (the plan\'s guard test)', () => {
  it('a v12 save with jackHabit, squeakHabit, glimmer.habit, the let-down\'s expects and the old genes loads, and carries them over', () => {
    const s = createSim(6, undefined, 'full');
    run(s, ticks(10));
    const old = asOneCritterSave(s);
    expect(old.version).toBe(13);
    delete old.pet.used;
    delete old.pet.letDown;
    old.pet.jackHabit = 2;
    old.pet.squeakHabit = 1;
    old.glimmer.habit = [0, 0.7];
    old.pet.expects = { soup: [1, 0, 0, 0, 0, 0, 0], water: [0, 1, 0, 0, 0, 0, 0], flower: [0, 0, 0, 1, 0, 0, 0] };
    const genes = old.genome;
    delete genes.mind;
    delete genes.body.effort;
    Object.assign(genes.body, { walkTirePerUnit: 0.0002, grabTire: 0.01, carryTirePerUnit: 0.0001, exerciseHunger: 0.005, exerciseTire: 0.03, throwTire: 0.02 });
    Object.assign(genes.world, { bedJumpTire: 0.03, ballThrowTire: 0.04, heavyPushTire: 0.03, jackGetsUsed: 0.8, jackForgetHalfLifeSec: 90, squeakGetsUsed: 0.8, squeakForgetHalfLifeSec: 90, glimmerGetsUsed: 0.7, glimmerForgetHalfLifeSec: 120, letDownPerSec: 0.01 });
    const loaded = deserialize(JSON.stringify(old));
    const g = defaultGenome();
    expect(loaded.critters[0].pet.used).toEqual({ 'the jack popping': 2, 'the doll squeaking': 1, 'a glimmer: water and plant': 0.7 });
    expect(loaded.critters[0].pet.expects['eat soup'][D('hunger')]).toBeCloseTo(g.world.soupFill, 6);
    // (H2b, TE18: tepid water no longer eases tiredness, only cold water does; it comes to expect what water gives now,
    // which is nothing for tiredness.)
    expect(loaded.critters[0].pet.expects['eat urn'][D('tiredness')]).toBe(0);
    expect(loaded.critters[0].pet.expects['eat plant'][D('loneliness')]).toBeCloseTo(g.world.flowerBite, 6);
    expect(loaded.critters[0].pet.expects['eat soup'][D('distress')]).toBe(0);
    expect(loaded.critters[0].genome.mind).toEqual(g.mind);
    expect(loaded.critters[0].genome.body.effort).toEqual(g.body.effort);
    for (const gone of ['walkTirePerUnit', 'grabTire', 'exerciseTire', 'throwTire']) expect(gone in loaded.critters[0].genome.body, gone).toBe(false);
    for (const gone of ['bedJumpTire', 'jackGetsUsed', 'letDownPerSec']) expect(gone in loaded.critters[0].genome.world, gone).toBe(false);
    // It carries on, and saves and loads the same.
    run(loaded, ticks(30));
    expect(serialize(deserialize(serialize(loaded)))).toBe(serialize(loaded));
  });
});
