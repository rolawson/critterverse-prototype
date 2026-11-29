// NP: learning from what happened (Rob, 11/26: "a habit is learned for the feeling it had at the time"). What didn't work
// drops (unpaid.ts), what paid well sticks (the trampoline), and a strong need keeps it on track (TF: decide.ts, `needCalm`).

import { describe, expect, it } from 'vitest';
import { DEC, ATT, attentionInputs } from './brain.ts';
import { defaultGenome, type Genome } from './genome.ts';
import { setHarmDial } from './harm.ts';
import { focusedInputs, needCalm, strength, strongestFeeling } from './decide.ts';
import { deserialize, serialize } from './save.ts';
import { createSim, step } from './sim.ts';
import { objectOfClass } from './room.ts';
import { ticks } from './testkit.ts';
import { unpaidKey } from './unpaid.ts';
import { freshness, wornAtPace } from './mind.ts';
import type { ClassName, Critter, DriveName, SimEvent, SimState, VerbName } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';

const D = (n: DriveName): number => DRIVES.indexOf(n);
const C = (n: ClassName): number => CLASSES.indexOf(n);
const V = (n: VerbName): number => VERBS.indexOf(n);

/** Nothing builds up by itself and effort costs nothing, so a test sees only what a go does. */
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

/** Walk over from right beside it and do it once, as disappointment.test.ts does; the events up to its landing. */
function oneGo(s: SimState, cls: ClassName, verb: VerbName, who = 0): SimEvent[] {
  const me = s.critters[who];
  const o = objectOfClass(s, me, C(cls))!;
  me.pet.x = Math.min(220, o.x + 3);
  if (me.pet.z !== undefined && o.z !== undefined) me.pet.z = o.z;
  me.pet.attention = o.cls;
  me.pet.previousAction = me.pet.action;
  me.pet.action = V(verb);
  me.brain.redecideAt = -1;
  me.pet.phase = 'approach';
  me.pet.phaseTicks = 0;
  me.pet.effectDone = false;
  me.pet.actionStartedAt = s.tick;
  const ev: SimEvent[] = [];
  for (let i = 0; i < ticks(20); i++) {
    const out = step(s);
    ev.push(...out);
    if (out.some((e) => e.type === 'effect' && e.verb === verb && (e.who === undefined || e.who === me.id))) break;
  }
  return ev;
}

/** The hold-back from "that feeling, seeing that thing" to the action. */
function holdBack(s: SimState, feeling: DriveName, cls: ClassName, verb: VerbName, who = 0): number {
  const t = s.critters[who].brain.decision;
  return t.inhFast[(DEC.pair + D(feeling) * CLASSES.length + C(cls)) * t.nOut + V(verb)];
}

/** The full room, every feeling at 0 to start (a newborn starts a little bored). */
function room(seed: number, g: Genome): SimState {
  const s = createSim(seed, g, 'full');
  for (const c of s.critters) c.chem.drives.fill(0);
  return s;
}

/** Two critters in the full room, the second just brought in, every feeling at 0. */
function pair(seed: number, g: Genome): SimState {
  const s = room(seed, g);
  step(s, [{ type: 'add' }]);
  for (const c of s.critters) c.chem.drives.fill(0);
  return s;
}

describe('NP 1: what didn\'t work drops', () => {
  it('hungry, it nipped the other critter and got nothing: a hold-back from hunger-and-the-critter to eating, bigger the next time', () => {
    const s = pair(5, stillGenome());
    const me = s.critters[0];
    me.chem.drives[D('hunger')] = 0.7;
    const before = holdBack(s, 'hunger', 'critter', 'eat');
    const ev = oneGo(s, 'critter', 'eat');
    expect(ev.some((e) => e.type === 'effect' && e.note === 'nipped the other critter')).toBe(true);
    const first = holdBack(s, 'hunger', 'critter', 'eat') - before;
    expect(first).toBeGreaterThan(0.2);
    expect(me.pet.unpaid[unpaidKey('eat', C('critter'))]).toBeCloseTo(1, 2);
    // (Not a feeling it didn't have: boredom was 0.)
    expect(holdBack(s, 'boredom', 'critter', 'eat')).toBe(0);
    // Again: the lesson is bigger (times 1 + unpaidGrows), on what is left to 1.
    me.chem.drives[D('hunger')] = 0.7;
    const at = holdBack(s, 'hunger', 'critter', 'eat');
    oneGo(s, 'critter', 'eat');
    const second = (holdBack(s, 'hunger', 'critter', 'eat') - at) / (1 - at);
    expect(second).toBeGreaterThan(first / (1 - before) * 1.5);
  });

  it('a share of it reaches seeing that thing, whatever it feels; not the feeling alone, so eating real food is untouched', () => {
    const g = stillGenome();
    const s = pair(5, g);
    const t = s.critters[0].brain.decision;
    const see = (cls: ClassName): number => t.inhFast[(DEC.see + C(cls)) * t.nOut + V('eat')];
    const feel = t.inhFast[(DEC.feel + D('hunger')) * t.nOut + V('eat')];
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    oneGo(s, 'critter', 'eat');
    expect(see('critter')).toBeGreaterThan(0.1);
    expect(see('soup')).toBe(0);
    expect(holdBack(s, 'hunger', 'soup', 'eat')).toBe(0);
    expect(t.inhFast[(DEC.feel + D('hunger')) * t.nOut + V('eat')]).toBeCloseTo(feel, 6);
  });

  it('nothing needed (every feeling under the line), nothing learned against it', () => {
    const g = stillGenome();
    const s = pair(5, g);
    s.critters[0].chem.drives[D('hunger')] = g.mind.unpaidNeedAbove - 0.05;
    oneGo(s, 'critter', 'eat');
    expect(holdBack(s, 'hunger', 'critter', 'eat')).toBe(0);
    expect(s.critters[0].pet.unpaid[unpaidKey('eat', C('critter'))]).toBeUndefined();
  });

  it('the empty bowl, licked while hungry, teaches it too; soup that fed it does not, nor (GF) a drink from the fountain', () => {
    const s = room(2, stillGenome());
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    oneGo(s, 'soup', 'eat');
    expect(holdBack(s, 'hunger', 'soup', 'eat')).toBe(0);
    expect(Object.keys(s.critters[0].pet.unpaid)).toEqual([]);
    // (The bowl is empty now.)
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    oneGo(s, 'empty bowl', 'eat');
    expect(holdBack(s, 'hunger', 'empty bowl', 'eat')).toBeGreaterThan(0.2);
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    oneGo(s, 'fountain', 'eat');
    // (GF: the fountain is a drink now, Rob 11/29: it eased hunger, so nothing is held back.)
    expect(holdBack(s, 'hunger', 'fountain', 'eat')).toBeLessThan(0.05);
  });

  it('a press of the bread box that gives a loaf is not a try that failed; a clunk is', () => {
    const s = room(3, stillGenome());
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    const ev = oneGo(s, 'bread box', 'push');
    const press = ev.find((e) => e.type === 'effect' && e.verb === 'push');
    const gaveOne = !!press && press.type === 'effect' && !press.note.includes('clunk');
    expect(holdBack(s, 'hunger', 'bread box', 'push') > 0).toBe(!gaveOne);
  });

  it('the tries it remembers are forgotten by half every unpaidForgetSec', () => {
    const g = stillGenome();
    const s = pair(5, g);
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    oneGo(s, 'critter', 'eat');
    const key = unpaidKey('eat', C('critter'));
    const n = s.critters[0].pet.unpaid[key];
    for (let i = 0; i < ticks(g.mind.unpaidForgetSec); i++) step(s);
    expect(s.critters[0].pet.unpaid[key]).toBeCloseTo(n / 2, 2);
  });

  it('once it moves on, what pays next is no reward for the nip (the mis-reward the trace found)', () => {
    const g = stillGenome();
    const s = pair(5, g);
    const me = s.critters[0];
    me.chem.drives[D('hunger')] = 0.7;
    oneGo(s, 'critter', 'eat');
    const t = me.brain.decision;
    const k = (DEC.see + C('critter')) * t.nOut + V('eat');
    expect(me.pet.judged.verb).toBe(V('eat'));
    // It moves on to the soup, which feeds it: the nip's marks are wiped as it begins, so the meal doesn't strengthen it.
    const push = t.excFast[k];
    me.chem.drives[D('hunger')] = 0.7;
    oneGo(s, 'soup', 'eat');
    expect(t.responsible[k]).toBe(0);
    expect(t.excFast[k]).toBeLessThanOrEqual(push + 1e-9);
    expect(me.pet.judged.verb).toBe(-1);
    // (Its attention's marks on the critter go too.)
    const a = me.brain.attention;
    expect(a.responsible[(ATT.feel + D('hunger')) * a.nOut + C('critter')]).toBe(0);
  });

  it('moving on to something else that pays, the nip\'s marks are wiped: the bounce\'s reward doesn\'t reach it', () => {
    const s = pair(5, stillGenome());
    const me = s.critters[0];
    me.chem.drives[D('hunger')] = 0.7;
    oneGo(s, 'critter', 'eat');
    const t = me.brain.decision;
    const k = (DEC.see + C('critter')) * t.nOut + V('eat');
    expect(t.responsible[k]).toBeGreaterThan(0.05);
    me.chem.drives[D('boredom')] = 0.8;
    const push = t.excFast[k];
    oneGo(s, 'trampoline', 'jump');
    expect(t.responsible[k]).toBe(0);
    expect(t.excFast[k]).toBeLessThanOrEqual(push + 1e-9);
  });

  it('the lesson is the same at any harm dial: it is learning, not a rise of a feeling', () => {
    const run = (dial: number): number => {
      setHarmDial(dial);
      const s = pair(5, stillGenome());
      s.critters[0].chem.drives[D('hunger')] = 0.7;
      oneGo(s, 'critter', 'eat');
      setHarmDial(1);
      return holdBack(s, 'hunger', 'critter', 'eat');
    };
    expect(run(0.5)).toBeCloseTo(run(1), 9);
  });

  it('unpaidLesson 0 switches it off; the marks are still wiped', () => {
    const s = pair(5, stillGenome((x) => (x.mind.unpaidLesson = 0)));
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    oneGo(s, 'critter', 'eat');
    expect(holdBack(s, 'hunger', 'critter', 'eat')).toBe(0);
    expect(s.critters[0].pet.judged.verb).toBe(V('eat'));
  });
});

describe('NP 2: what paid well sticks', () => {
  it('a bounce eases boredom twice what it did (0.35), and a repeat counts half toward getting used to it', () => {
    const g = stillGenome();
    expect(g.world.trampolineFun).toBeCloseTo(0.7, 9);
    const s = room(4, g);
    const me = s.critters[0];
    me.chem.drives[D('boredom')] = 0.9;
    oneGo(s, 'trampoline', 'jump');
    expect(0.9 - me.chem.drives[D('boredom')]).toBeCloseTo(0.7, 3);
    expect(me.pet.used['jump trampoline']).toBeCloseTo(g.world.trampolineWears, 2);
    // The second bounce is worn thin by getsUsed^0.5, not getsUsed.
    me.chem.drives[D('boredom')] = 0.9;
    oneGo(s, 'trampoline', 'jump');
    expect(0.9 - me.chem.drives[D('boredom')]).toBeCloseTo(0.7 * freshness(g, me.pet.used['jump trampoline'] - g.world.trampolineWears), 2);
    expect(freshness(g, g.world.trampolineWears)).toBeGreaterThan(g.mind.getsUsed);
  });

  it('the balance score counts it worn thin more slowly than a thing worn at the usual pace', () => {
    const g = defaultGenome();
    expect(wornAtPace(g, 60, g.world.trampolineWears)).toBeGreaterThan(wornAtPace(g, 60));
  });

  it('a critter saved on the old number gets the new one; one changed by hand keeps its own', () => {
    const s = createSim(4, stillGenome(), 'full');
    const old = JSON.parse(serialize(s)) as SimState;
    old.critters[0].genome.world.trampolineFun = 0.35;
    expect(deserialize(JSON.stringify(old)).critters[0].genome.world.trampolineFun).toBeCloseTo(0.7, 9);
    old.critters[0].genome.world.trampolineFun = 0.5;
    expect(deserialize(JSON.stringify(old)).critters[0].genome.world.trampolineFun).toBeCloseTo(0.5, 9);
  });
});

describe('NP 3 and TF: a strong need keeps it on track, strong boredom widens its eye', () => {
  const calm0 = (me: Critter): void => {
    for (let d = 0; d < me.chem.drives.length; d++) me.chem.drives[d] = 0;
    me.pet.low = me.chem.drives.map(() => 0);
  };
  it('strong from strongFrom: below it nothing changes, at 1 it is full', () => {
    const me = createSim(1, stillGenome(), 'full').critters[0];
    const from = me.genome.brain.strongFrom;
    expect(strength(me, from)).toBe(0);
    expect(strength(me, from / 2)).toBe(0);
    expect(strength(me, 1)).toBe(1);
    expect(strength(me, (1 + from) / 2)).toBeCloseTo(0.5, 9);
    calm0(me);
    me.chem.drives[D('hunger')] = from;
    me.chem.drives[D('boredom')] = from - 0.01;
    expect(needCalm(me)).toBe(1);
    expect(focusedInputs(me, attentionInputs(createSim(1, stillGenome(), 'full'), me))).toEqual(attentionInputs(createSim(1, stillGenome(), 'full'), me));
  });

  it('what catches its eye counts for 1 − needFocus × how strong its strongest need is, awake; asleep, nothing changes', () => {
    const s = createSim(1, stillGenome(), 'full');
    const me = s.critters[0];
    const focus = me.genome.brain.needFocus;
    calm0(me);
    expect(needCalm(me)).toBe(1);
    for (const need of ['tiredness', 'hunger', 'fear', 'pain', 'loneliness'] as const) {
      calm0(me);
      me.chem.drives[D(need)] = 0.8;
      me.chem.drives[D('hunger')] = Math.max(me.chem.drives[D('hunger')], 0.3);
      expect(needCalm(me), need).toBeCloseTo(1 - focus * strength(me, 0.8), 9);
    }
    me.pet.asleep = true;
    expect(needCalm(me)).toBe(1);
  });

  it('the strongest need decides; upset counts for neither', () => {
    const s = createSim(1, stillGenome(), 'full');
    const me = s.critters[0];
    calm0(me);
    me.chem.drives[D('tiredness')] = 0.5;
    me.chem.drives[D('hunger')] = 0.8;
    me.chem.drives[D('distress')] = 1;
    expect(strongestFeeling(me)).toEqual({ need: D('hunger'), bored: false, level: 0.8 });
    expect(needCalm(me)).toBeCloseTo(1 - me.genome.brain.needFocus * strength(me, 0.8), 9);
  });

  it('hungrier than tired, it keeps to what it learned for hunger: the tiredness pull counts less, the hunger pull in full', () => {
    const s = createSim(1, stillGenome(), 'full');
    const me = s.critters[0];
    calm0(me);
    me.chem.drives[D('tiredness')] = 0.5;
    me.chem.drives[D('hunger')] = 0.8;
    me.chem.drives[D('distress')] = 0.4;
    const xa = attentionInputs(s, me);
    const xf = focusedInputs(me, xa);
    const keep = 1 - me.genome.brain.needFocus * strength(me, 0.8);
    expect(xf[ATT.feel + D('hunger')]).toBeCloseTo(xa[ATT.feel + D('hunger')], 9);
    expect(xf[ATT.feel + D('tiredness')]).toBeCloseTo(xa[ATT.feel + D('tiredness')] * keep, 9);
    expect(xf[ATT.feel + D('distress')]).toBeCloseTo(xa[ATT.feel + D('distress')], 9);
    // (What it learns from still sees every feeling as it is.)
    expect(attentionInputs(s, me)).toEqual(xa);
  });

  it('bored more than it needs anything, its eye widens: 1 + boredWiden × boredom', () => {
    const s = createSim(1, stillGenome(), 'full');
    const me = s.critters[0];
    calm0(me);
    me.chem.drives[D('boredom')] = 0.7;
    me.chem.drives[D('hunger')] = 0.3;
    expect(needCalm(me)).toBeCloseTo(1 + me.genome.brain.boredWiden * strength(me, 0.7), 9);
    me.chem.drives[D('hunger')] = 0.75;
    expect(needCalm(me)).toBeCloseTo(1 - me.genome.brain.needFocus * strength(me, 0.75), 9);
  });

  it("Rob's Reduced States: in trauma, fear keeps it on track no more; in depression, boredom keeps it on track instead of widening", () => {
    const s = createSim(1, stillGenome(), 'full');
    const me = s.critters[0];
    calm0(me);
    me.chem.drives[D('fear')] = 0.9;
    me.chem.drives[D('hunger')] = 0.6;
    me.pet.low![D('fear')] = 1;
    expect(needCalm(me)).toBeCloseTo(1 - me.genome.brain.needFocus * strength(me, 0.6), 9);
    calm0(me);
    me.chem.drives[D('boredom')] = 0.9;
    me.pet.low![D('boredom')] = 1;
    expect(needCalm(me)).toBeCloseTo(1 - me.genome.brain.needFocus * strength(me, 0.9), 9);
  });

  it('a tap pulls a tired critter\'s eye less than a rested one\'s; its learned pulls are as they were', () => {
    // (No randomness in where it looks, so the scores can be compared.)
    const boost = (tired: number): { tap: number; learned: number } => {
      const s = room(1, stillGenome((x) => ((x.brain.attentionNoise = 0), (x.brain.boredWiden = 0))));
      const me = s.critters[0];
      const ball = objectOfClass(s, me, C('ball'))!;
      const scoreNow = (): number => {
        me.chem.drives[D('tiredness')] = tired;
        me.brain.redecideAt = s.tick;
        step(s);
        return me.brain.attentionScores[ball.cls];
      };
      const before = scoreNow();
      step(s, [{ type: 'point', cls: ball.cls }]);
      return { tap: scoreNow() - before, learned: me.brain.attention.excFast[(ATT.feel + D('tiredness')) * me.brain.attention.nOut + C('bed')] };
    };
    const rested = boost(0);
    const tired = boost(0.9);
    expect(rested.tap).toBeGreaterThan(0.5);
    expect(tired.tap).toBeLessThan(rested.tap * 0.6);
    expect(tired.learned).toBeCloseTo(rested.learned, 9);
  });

  it('needFocus 0 and boredWiden 0 switch it off', () => {
    const s = createSim(1, stillGenome((x) => ((x.brain.needFocus = 0), (x.brain.boredWiden = 0))), 'full');
    s.critters[0].chem.drives[D('tiredness')] = 1;
    expect(needCalm(s.critters[0])).toBe(1);
    s.critters[0].chem.drives[D('tiredness')] = 0;
    s.critters[0].chem.drives[D('boredom')] = 1;
    expect(needCalm(s.critters[0])).toBe(1);
  });
});

describe('NP saves', () => {
  it('a save from before NP loads, with nothing remembered as not working', () => {
    const s = createSim(4, stillGenome(), 'full');
    const old = JSON.parse(serialize(s)) as { critters: { pet: Record<string, unknown> }[] };
    delete old.critters[0].pet.unpaid;
    delete old.critters[0].pet.judged;
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.critters[0].pet.unpaid).toEqual({});
    expect(loaded.critters[0].pet.judged).toEqual({ verb: -1, cls: -1, at: -1 });
  });

  it('what it remembers round-trips through a save', () => {
    const s = pair(5, stillGenome());
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    oneGo(s, 'critter', 'eat');
    const copy = deserialize(serialize(s));
    expect(copy.critters[0].pet.unpaid).toEqual(s.critters[0].pet.unpaid);
    expect(serialize(copy)).toBe(serialize(s));
  });
});
