// Eleventh pass (11/20, Rob): a floating platform (climb, descend, falls), soup, a doll that squeaks, candle light,
// and how much each thing catches the pet's eye.

import { describe, expect, it } from 'vitest';
import { attentionInputLabels, decisionInputLabels, decisionInputs } from './brain.ts';
import { thingCard } from './describe.ts';
import { defaultGenome } from './genome.ts';
import { canDo, createSim, deserialize, deserializeWithNotes, run, serialize, step, visibility } from './sim.ts';
import { asVersion6Save, asVersion8Save, runUntil, teachNoun, teachVerbByPat, ticks, typeAndSay } from './testkit.ts';
import type { SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';

const D = (n: string) => DRIVES.indexOf(n as (typeof DRIVES)[number]);
const V = (n: string) => VERBS.indexOf(n as (typeof VERBS)[number]);
const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;

function startDoing(s: SimState, cls: string, verb: string): void {
  s.pet.previousAction = s.pet.action;
  s.pet.attention = CLASSES.indexOf(cls as (typeof CLASSES)[number]);
  s.pet.action = V(verb);
  s.brain.redecideAt = -1;
  s.pet.phase = 'approach';
  s.pet.phaseTicks = 0;
  s.pet.effectDone = false;
  s.pet.actionStartedAt = s.tick;
}

/** Do it, and collect what happened until its effect lands (or time runs out). */
function doUntilEffect(s: SimState, cls: string, verb: string, sec = 15): SimEvent[] {
  startDoing(s, cls, verb);
  const ev: SimEvent[] = [];
  runUntil(s, () => ev.some((e) => e.type === 'effect' && e.verb === verb), ticks(sec), ev);
  return ev;
}

function upOnPlatform(seed: number): SimState {
  const s = createSim(seed, undefined, 'full');
  doUntilEffect(s, 'platform', 'climb');
  return s;
}

describe('the floating platform', () => {
  it('it climbs up from underneath: less bored and upset, a little scared; up there it can only do what it can do in place', () => {
    const s = createSim(1, undefined, 'full');
    const w = defaultGenome().world;
    s.chem.drives[D('boredom')] = 0.6;
    s.chem.drives[D('distress')] = 0.3;
    expect(canDo(s, V('descend'))).toBe(false);
    s.pet.attention = CLASSES.indexOf('platform');
    expect(canDo(s, V('climb'))).toBe(true);
    const ev = doUntilEffect(s, 'platform', 'climb');
    expect(ev.find((e) => e.type === 'effect')).toMatchObject({ note: 'climbed up onto the floating platform' });
    expect(s.pet.perch).toBe(thing(s, 'platform').id);
    expect(s.pet.x).toBe(thing(s, 'platform').x);
    expect(s.chem.drives[D('boredom')]).toBeLessThan(0.6 - w.climbFun + 0.03);
    expect(s.chem.drives[D('distress')]).toBeLessThan(0.3 - w.climbCalm + 0.03);
    expect(s.chem.drives[D('fear')]).toBeGreaterThan(0);
    // It perceives being up there.
    expect(decisionInputs(s)[decisionInputLabels().indexOf('is:on platform')]).toBeGreaterThan(0);
    // Up there: no walking off, no picking things up, no sleeping; down, yes.
    s.pet.attention = CLASSES.indexOf('ball');
    for (const v of ['come', 'leave', 'grab', 'carry', 'push', 'climb']) expect(canDo(s, V(v)), v).toBe(false);
    s.chem.drives[D('tiredness')] = 0.9;
    expect(canDo(s, V('sleep'))).toBe(false);
    for (const v of ['descend', 'jump', 'look', 'wait']) expect(canDo(s, V(v)), v).toBe(true);
  });

  it('descend brings it down beside the platform', () => {
    const s = upOnPlatform(2);
    const p = thing(s, 'platform');
    const ev = doUntilEffect(s, 'platform', 'descend');
    expect(ev.find((e) => e.type === 'effect')).toMatchObject({ note: 'climbed down' });
    expect(s.pet.perch).toBe(-1);
    expect(Math.abs(s.pet.x - p.x)).toBeGreaterThan(0);
    expect(Math.abs(s.pet.x - p.x)).toBeLessThan(10);
  });

  it('up there it sees the whole room: far things catch its eye as much as near ones', () => {
    const s = createSim(3, undefined, 'full');
    const bed = thing(s, 'bed');
    const floor = visibility(s, bed);
    const up = upOnPlatform(3);
    expect(visibility(up, thing(up, 'bed'))).toBeGreaterThan(floor + 0.1);
    expect(visibility(up, thing(up, 'bed'))).toBeCloseTo(visibility(up, thing(up, 'candle')), 6);
  });

  it('it may fall: rarely keeping still, far more often bouncing; a fall is sore, scary and upsetting', () => {
    const w = defaultGenome().world;
    const fallsPerMinute = (verb: string): number => {
      let falls = 0;
      let minutes = 0;
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const s = upOnPlatform(seed);
        for (let t = 0; t < ticks(120); t++) {
          if (s.pet.perch < 0) {
            falls++;
            break;
          }
          // Keep it at one thing up there.
          s.pet.action = V(verb);
          s.pet.phase = 'act';
          s.brain.redecideAt = s.tick + 10;
          step(s);
          if (t % 10 === 0) minutes += 1 / 60;
        }
      }
      return falls / minutes;
    };
    const still = fallsPerMinute('wait');
    const bouncing = fallsPerMinute('jump');
    expect(bouncing).toBeGreaterThan(still * 2);
    // One fall, close up.
    const s = upOnPlatform(5);
    const ev: SimEvent[] = [];
    for (let t = 0; t < ticks(600) && s.pet.perch >= 0; t++) {
      s.pet.action = V('jump');
      s.pet.phase = 'act';
      s.brain.redecideAt = s.tick + 10;
      ev.push(...step(s));
    }
    expect(ev.some((e) => e.type === 'fell')).toBe(true);
    expect(s.chem.drives[D('pain')]).toBeGreaterThan(w.fallHurt * 0.5);
    expect(s.chem.drives[D('fear')]).toBeGreaterThan(w.fallScare * 0.5);
    expect(ev.some((e) => e.type === 'punishment' && e.source.includes('fell'))).toBe(true);
  });

  it('moving the platform carries the pet with it; the same commands give the same run', () => {
    const play = (): SimState => {
      const s = upOnPlatform(6);
      step(s, [{ type: 'move', id: thing(s, 'platform').id, x: 60 }]);
      if (s.pet.perch >= 0) expect(s.pet.x).toBe(60);
      run(s, ticks(120));
      return s;
    };
    expect(serialize(play())).toBe(serialize(play()));
    const s = play();
    expect(serialize(deserialize(serialize(s)))).toBe(serialize(s));
  });

  it('"climb platform" can be taught and obeyed', () => {
    let obeyed = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const s = createSim(seed, undefined, 'full');
      run(s, ticks(5));
      if (!teachNoun(s, 'platform', 'platform', { pat: true }).learned) continue;
      if (!teachVerbByPat(s, 'climb', 'climb').learned) continue;
      if (s.pet.perch >= 0) doUntilEffect(s, 'platform', 'descend');
      run(s, ticks(3));
      const ev = typeAndSay(s, 'climb platform');
      if (runUntil(s, () => s.pet.perch >= 0, ticks(15), ev)) obeyed++;
    }
    expect(obeyed).toBeGreaterThanOrEqual(8);
  });
});

describe('the soup', () => {
  it('eating it fills less than the apple, calms it and makes it sleepy; then the bowl is empty until you refill it', () => {
    const w = defaultGenome().world;
    const s = createSim(1, undefined, 'full');
    s.chem.drives[D('hunger')] = 0.7;
    s.chem.drives[D('distress')] = 0.3;
    s.chem.drives[D('tiredness')] = 0.2;
    const ev = doUntilEffect(s, 'soup', 'eat');
    expect(ev.find((e) => e.type === 'effect')).toMatchObject({ note: 'ate the soup (warm and cosy)' });
    expect(w.soupFill).toBeLessThan(0.45);
    expect(s.chem.drives[D('hunger')]).toBeGreaterThan(0.7 - 0.45);
    expect(s.chem.drives[D('hunger')]).toBeLessThan(0.7 - w.soupFill + 0.03);
    expect(s.chem.drives[D('distress')]).toBeLessThan(0.3 - w.soupCalm + 0.02);
    expect(s.chem.drives[D('tiredness')]).toBeGreaterThan(0.2 + w.soupSleepy - 0.01);
    // The tiredness is a comfort, not a punishment.
    expect(ev.some((e) => e.type === 'punishment' && e.source.includes('soup'))).toBe(false);
    const bowl = thing(s, 'soup');
    expect(bowl.state).toBe('empty');
    expect(CLASSES[bowl.cls]).toBe('empty bowl');
    // It stays empty.
    run(s, ticks(60));
    expect(bowl.state).toBe('empty');
    // Licking the empty bowl does nothing for it.
    s.chem.drives[D('hunger')] = 0.7;
    doUntilEffect(s, 'empty bowl', 'eat');
    expect(s.chem.drives[D('hunger')]).toBeGreaterThan(0.69);
    // You refill it.
    const tev = step(s, [{ type: 'toggle', id: bowl.id }]);
    expect(bowl.state).toBe('full');
    expect(tev.some((e) => e.type === 'toggled' && e.kind === 'soup' && e.state === 'full')).toBe(true);
    // Refilling a full bowl does nothing.
    step(s, [{ type: 'toggle', id: bowl.id }]);
    expect(bowl.state).toBe('full');
  });

  it('knocking it over spills it: a little upset, and an empty bowl', () => {
    const s = createSim(2, undefined, 'full');
    doUntilEffect(s, 'soup', 'hit');
    expect(thing(s, 'soup').state).toBe('empty');
    expect(s.chem.drives[D('distress')]).toBeGreaterThan(0);
  });
});

describe('the doll', () => {
  it('a squeak (yours, or its push) scares it, less each time; eases loneliness and wakes it a little; catches its eye', () => {
    const w = defaultGenome().world;
    const s = createSim(1, undefined, 'full');
    const doll = thing(s, 'doll');
    const frights: number[] = [];
    for (let i = 0; i < 6; i++) {
      s.chem.drives[D('fear')] = 0;
      s.chem.drives[D('loneliness')] = 0.6;
      s.chem.drives[D('tiredness')] = 0.5;
      const ev = step(s, [{ type: 'toggle', id: doll.id }]);
      const sq = ev.find((e) => e.type === 'squeak');
      expect(sq).toMatchObject({ by: 'you' });
      frights.push(s.chem.drives[D('fear')]);
      expect(s.chem.drives[D('loneliness')]).toBeLessThan(0.6 - w.squeakComfort + 0.01);
      expect(s.chem.drives[D('tiredness')]).toBeLessThan(0.5 - w.squeakWakes + 0.01);
      run(s, ticks(2));
    }
    expect(frights[0]).toBeGreaterThan(0.25);
    expect(frights[0]).toBeLessThan(w.jackFright);
    for (let i = 1; i < frights.length; i++) expect(frights[i]).toBeLessThan(frights[i - 1]);
    expect(frights[5]).toBeLessThan(frights[0] * 0.4);
    // It catches the eye, and that fades.
    const t = createSim(1, undefined, 'full');
    const before = visibility(t, thing(t, 'doll'));
    step(t, [{ type: 'toggle', id: thing(t, 'doll').id }]);
    const fresh = visibility(t, thing(t, 'doll'));
    expect(fresh).toBeGreaterThan(before + w.squeakDrawsEye * 0.9);
    run(t, ticks(20));
    expect(visibility(t, thing(t, 'doll'))).toBeLessThan(before + 0.1);
    // Its push squeaks it too.
    const p = createSim(3, undefined, 'full');
    const ev = doUntilEffect(p, 'doll', 'push');
    expect(ev.some((e) => e.type === 'squeak' && e.by === 'it')).toBe(true);
  });

  it('your squeeze is about the doll: it turns to look at it, and eating the apple it was busy with gets none of the fright', () => {
    const labelsD = decisionInputLabels();
    const labelsA = attentionInputLabels();
    const FOOD = CLASSES.indexOf('food');
    const DOLL = CLASSES.indexOf('doll');
    for (const seed of [1, 2, 3]) {
      const s = createSim(seed, undefined, 'full');
      s.chem.drives[D('hunger')] = 0.8;
      startDoing(s, 'food', 'eat');
      runUntil(s, () => s.pet.phase === 'act', ticks(15));
      const eatCell = labelsD.indexOf('see:food') * VERBS.length + V('eat');
      const foodLook = labelsA.indexOf('bias') * CLASSES.length + FOOD;
      const dollLook = labelsA.indexOf('bias') * CLASSES.length + DOLL;
      const before = { eat: s.brain.decision.inhFast[eatCell], food: s.brain.attention.inhFast[foodLook], doll: s.brain.attention.inhFast[dollLook] };
      const ev = step(s, [{ type: 'toggle', id: thing(s, 'doll').id }]);
      expect(ev.some((e) => e.type === 'decided' && e.verb === 'look' && e.target === 'doll')).toBe(true);
      expect(s.pet.attention).toBe(DOLL);
      run(s, ticks(3));
      expect(s.brain.decision.inhFast[eatCell], 'eating the apple').toBeLessThanOrEqual(before.eat + 1e-9);
      expect(s.brain.attention.inhFast[foodLook], 'looking at the apple').toBeLessThanOrEqual(before.food + 1e-9);
      expect(s.brain.attention.inhFast[dollLook], 'looking at the doll').toBeGreaterThan(before.doll + 0.005);
    }
    // Asleep, a squeeze wakes it, looking at the doll.
    const a = createSim(4, undefined, 'full');
    a.chem.drives[D('tiredness')] = 0.9;
    startDoing(a, 'bed', 'sleep');
    runUntil(a, () => a.pet.asleep, ticks(20));
    const ev = step(a, [{ type: 'toggle', id: thing(a, 'doll').id }]);
    expect(a.pet.asleep).toBe(false);
    expect(ev.some((e) => e.type === 'sleep' && !e.asleep)).toBe(true);
    expect(a.pet.attention).toBe(DOLL);
  });

  it('a cuddle calms it, passes the time and makes it sleepy; holding it is company only once it has squeaked', () => {
    const s = createSim(1, undefined, 'full');
    s.chem.drives[D('distress')] = 0.4;
    s.chem.drives[D('boredom')] = 0.5;
    s.chem.drives[D('tiredness')] = 0.2;
    s.chem.drives[D('loneliness')] = 0.6;
    startDoing(s, 'doll', 'rest');
    const ev: SimEvent[] = [];
    runUntil(s, () => ev.some((e) => e.type === 'effect' && e.verb === 'rest'), ticks(15), ev);
    run(s, ticks(1));
    expect(s.chem.drives[D('distress')]).toBeLessThan(0.4);
    expect(s.chem.drives[D('boredom')]).toBeLessThan(0.5);
    expect(s.chem.drives[D('tiredness')]).toBeGreaterThan(0.2);
    // Holding it: nothing for loneliness before a squeak, something after.
    const lonelyAfterHolding = (squeaked: boolean): number => {
      const h = createSim(4, undefined, 'full');
      if (squeaked) h.pet.squeaksHeard = 1;
      h.chem.drives[D('loneliness')] = 0.8;
      h.pet.holding = thing(h, 'doll').id;
      h.pet.action = V('wait');
      h.brain.redecideAt = h.tick + ticks(20);
      for (let i = 0; i < ticks(5); i++) step(h);
      return h.chem.drives[D('loneliness')];
    };
    expect(lonelyAfterHolding(true)).toBeLessThan(lonelyAfterHolding(false) - 0.1);
  });
});

describe('candle light', () => {
  it('a lit candle makes things near it catch the eye more; far things, no', () => {
    const s = createSim(1, undefined, 'full');
    const candle = thing(s, 'candle');
    const jack = thing(s, 'jack');
    const bed = thing(s, 'bed');
    const nearBefore = visibility(s, jack);
    const farBefore = visibility(s, bed);
    step(s, [{ type: 'toggle', id: candle.id }]);
    expect(candle.state).toBe('lit');
    expect(visibility(s, jack)).toBeGreaterThan(nearBefore + 0.05);
    expect(visibility(s, bed)).toBeCloseTo(farBefore, 6);
  });
});

describe('saves and cards', () => {
  it('a tenth-pass save (version 8) loads into the wider room with the new things, and carries on', () => {
    const s = createSim(7, undefined, 'full');
    run(s, ticks(30));
    const v8 = asVersion8Save(s);
    expect(JSON.parse(v8).layout.classes).not.toContain('platform');
    const { state: loaded, notes } = deserializeWithNotes(v8);
    expect(loaded.version).toBe(9);
    expect(notes.addedThings.sort()).toEqual(['platform', 'soup']);
    expect(notes.respread).toBe(true);
    expect(loaded.objects.some((o) => o.kind === 'soup' && o.state === 'full')).toBe(true);
    expect(loaded.pet.perch).toBe(-1);
    expect(loaded.pet.squeaksHeard).toBe(0);
    run(loaded, ticks(120));
    expect(serialize(loaded)).not.toMatch(/null|NaN|Infinity/);
  });

  it('a tenth-pass pet saved asleep on its bed loads still on its bed, in its new place', () => {
    const s = createSim(4, undefined, 'full');
    s.chem.drives[D('tiredness')] = 0.9;
    startDoing(s, 'bed', 'sleep');
    runUntil(s, () => s.pet.asleep, ticks(20));
    expect(s.pet.asleep).toBe(true);
    const loaded = deserialize(asVersion8Save(s));
    expect(loaded.pet.asleep).toBe(true);
    expect(loaded.pet.x).toBe(thing(loaded, 'bed').x);
  });

  it('an eighth-pass save (version 6) still loads', () => {
    const s = createSim(2);
    run(s, ticks(20));
    expect(deserialize(asVersion6Save(s)).version).toBe(9);
  });

  it('the new things have cards', () => {
    const g = defaultGenome();
    expect(thingCard(g, 'platform').lines.join('\n')).toMatch(/climb: .*climbs up/);
    expect(thingCard(g, 'soup').lines.join('\n')).toMatch(/full, eat: hunger −0.3/);
    expect(thingCard(g, 'doll').lines.join('\n')).toMatch(/squeak/);
    expect(thingCard(g, 'candle').lines.join('\n')).toMatch(/its light/);
  });
});

