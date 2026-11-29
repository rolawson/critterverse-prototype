// Eleventh pass (11/20, Rob): a floating platform (climb, descend, falls), soup, a doll that squeaks, candle light,
// and how much each thing catches the pet's eye.

import { describe, expect, it } from 'vitest';
import { attentionInputLabels, decisionInputLabels, decisionInputs } from './brain.ts';
import { thingCard } from './describe.ts';
import { defaultGenome } from './genome.ts';
import { canDo, createSim, deserialize, deserializeWithNotes, run, serialize, step, visibility, asOneCritterSave } from './sim.ts';
import { appleInstead, dollBy, asVersion6Save, asVersion8Save, noWidening, runUntil, teachNoun, teachVerbByPat, ticks, typeAndSay, preH3Layout } from './testkit.ts';
import type { SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS } from './types.ts';
import { ROOMS } from './world.ts';

const D = (n: string) => DRIVES.indexOf(n as (typeof DRIVES)[number]);
const V = (n: string) => VERBS.indexOf(n as (typeof VERBS)[number]);
const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;

function startDoing(s: SimState, cls: string, verb: string): void {
  s.critters[0].pet.previousAction = s.critters[0].pet.action;
  s.critters[0].pet.attention = CLASSES.indexOf(cls as (typeof CLASSES)[number]);
  s.critters[0].pet.action = V(verb);
  s.critters[0].brain.redecideAt = -1;
  s.critters[0].pet.phase = 'approach';
  s.critters[0].pet.phaseTicks = 0;
  s.critters[0].pet.effectDone = false;
  s.critters[0].pet.actionStartedAt = s.tick;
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
    s.critters[0].chem.drives[D('boredom')] = 0.6;
    s.critters[0].chem.drives[D('distress')] = 0.3;
    expect(canDo(s, s.critters[0], V('descend'))).toBe(false);
    s.critters[0].pet.attention = CLASSES.indexOf('platform');
    expect(canDo(s, s.critters[0], V('climb'))).toBe(true);
    const ev = doUntilEffect(s, 'platform', 'climb');
    expect(ev.find((e) => e.type === 'effect')).toMatchObject({ note: 'climbed up onto the floating platform' });
    expect(s.critters[0].pet.perch).toBe(thing(s, 'platform').id);
    expect(s.critters[0].pet.x).toBe(thing(s, 'platform').x);
    expect(s.critters[0].chem.drives[D('boredom')]).toBeLessThan(0.6 - w.climbFun + 0.03);
    expect(s.critters[0].chem.drives[D('distress')]).toBeLessThan(0.3 - w.climbCalm + 0.03);
    expect(s.critters[0].chem.drives[D('fear')]).toBeGreaterThan(0);
    // It perceives being up there.
    expect(decisionInputs(s, s.critters[0])[decisionInputLabels().indexOf('is:on platform')]).toBeGreaterThan(0);
    // Up there: no walking off, no picking things up, no sleeping; down, yes.
    s.critters[0].pet.attention = CLASSES.indexOf('ball');
    for (const v of ['come', 'leave', 'grab', 'carry', 'push', 'climb']) expect(canDo(s, s.critters[0], V(v)), v).toBe(false);
    s.critters[0].chem.drives[D('tiredness')] = 0.9;
    expect(canDo(s, s.critters[0], V('sleep'))).toBe(false);
    for (const v of ['descend', 'jump', 'look', 'wait']) expect(canDo(s, s.critters[0], V(v)), v).toBe(true);
  });

  it('descend brings it down beside the platform', () => {
    const s = upOnPlatform(2);
    const p = thing(s, 'platform');
    const ev = doUntilEffect(s, 'platform', 'descend');
    expect(ev.find((e) => e.type === 'effect')).toMatchObject({ note: 'climbed down' });
    expect(s.critters[0].pet.perch).toBe(-1);
    expect(Math.abs(s.critters[0].pet.x - p.x)).toBeGreaterThan(0);
    expect(Math.abs(s.critters[0].pet.x - p.x)).toBeLessThan(10);
  });

  it('up there it sees the whole room: far things catch its eye as much as near ones', () => {
    const s = createSim(3, undefined, 'full');
    const bed = thing(s, 'bed');
    const floor = visibility(s, s.critters[0], bed);
    const up = upOnPlatform(3);
    expect(visibility(up, up.critters[0], thing(up, 'bed'))).toBeGreaterThan(floor + 0.1);
    expect(visibility(up, up.critters[0], thing(up, 'bed'))).toBeCloseTo(visibility(up, up.critters[0], thing(up, 'candle')), 6);
  });

  it('by an edge (FL) it may fall: rarely keeping still, far more often bouncing; a fall is sore, scary and upsetting', () => {
    const w = defaultGenome().world;
    const fallsPerMinute = (verb: string): number => {
      let falls = 0;
      let minutes = 0;
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const s = upOnPlatform(seed);
        for (let t = 0; t < ticks(120); t++) {
          if (s.critters[0].pet.perch < 0) {
            falls++;
            break;
          }
          // Keep it at one thing up there, by the edge.
          s.critters[0].pet.x = thing(s, 'platform').x + 13;
          s.critters[0].pet.action = V(verb);
          s.critters[0].pet.phase = 'act';
          s.critters[0].brain.redecideAt = s.tick + 10;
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
    for (let t = 0; t < ticks(600) && s.critters[0].pet.perch >= 0; t++) {
      s.critters[0].pet.x = thing(s, 'platform').x + 13;
      s.critters[0].pet.action = V('jump');
      s.critters[0].pet.phase = 'act';
      s.critters[0].brain.redecideAt = s.tick + 10;
      ev.push(...step(s));
    }
    expect(ev.some((e) => e.type === 'fell')).toBe(true);
    expect(s.critters[0].chem.drives[D('pain')]).toBeGreaterThan(w.fallHurt * 0.5);
    expect(s.critters[0].chem.drives[D('fear')]).toBeGreaterThan(w.fallScare * 0.5);
    expect(ev.some((e) => e.type === 'punishment' && e.source.includes('fell'))).toBe(true);
  });

  it('moving the platform carries the pet with it; the same commands give the same run', () => {
    const play = (): SimState => {
      const s = upOnPlatform(6);
      step(s, [{ type: 'move', id: thing(s, 'platform').id, x: 60 }]);
      if (s.critters[0].pet.perch >= 0) expect(s.critters[0].pet.x).toBe(60);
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
      if (s.critters[0].pet.perch >= 0) doUntilEffect(s, 'platform', 'descend');
      run(s, ticks(3));
      const ev = typeAndSay(s, 'climb platform');
      if (runUntil(s, () => s.critters[0].pet.perch >= 0, ticks(15), ev)) obeyed++;
    }
    expect(obeyed).toBeGreaterThanOrEqual(8);
  });
});

describe('things on the platform (eleventh pass, second round)', () => {
  const putUp = (s: SimState, kind: string, x?: number): SimEvent[] => {
    const p = thing(s, 'platform');
    return step(s, [{ type: 'move', id: thing(s, kind).id, x: x ?? p.x, onto: p.id }]);
  };

  it('you can put a thing up there; out of reach from the floor, in reach from up there, and it walks along the top to it', () => {
    const s = createSim(1, undefined, 'full');
    const p = thing(s, 'platform');
    putUp(s, 'ball', p.x + 10);
    const ball = thing(s, 'ball');
    expect(ball.on).toBe(p.id);
    expect(ball.x).toBe(p.x + 10);
    s.critters[0].pet.attention = ball.cls;
    expect(canDo(s, s.critters[0], V('push'))).toBe(false);
    expect(canDo(s, s.critters[0], V('grab'))).toBe(false);
    expect(canDo(s, s.critters[0], V('look'))).toBe(true);
    // Up there, from the far end: it walks along the top and pushes it.
    doUntilEffect(s, 'platform', 'climb');
    expect(s.critters[0].pet.perch).toBe(p.id);
    s.critters[0].pet.x = p.x - 12;
    const ev = doUntilEffect(s, 'ball', 'push');
    expect(ev.some((e) => e.type === 'effect' && e.verb === 'push' && e.target === 'ball')).toBe(true);
    expect(s.critters[0].pet.perch).toBe(p.id);
    expect(Math.abs(s.critters[0].pet.x - p.x)).toBeLessThanOrEqual(14);
  });

  it('pushed along the top, the ball rolls off the end and falls to the floor; a nudge never pushes a thing off', () => {
    // (Seed 3, was 2: with H2a's things in the room the random numbers run differently, and seed 2 falls off first.)
    const s = createSim(3, undefined, 'full');
    const p = thing(s, 'platform');
    putUp(s, 'ball', p.x + 6);
    doUntilEffect(s, 'platform', 'climb');
    s.critters[0].pet.x = p.x;
    s.critters[0].pet.facing = 1;
    doUntilEffect(s, 'ball', 'hit');
    run(s, ticks(3));
    const ball = thing(s, 'ball');
    expect(ball.on).toBe(-1);
    expect(ball.x).toBeGreaterThan(p.x + 14);
    // The doll, nudged up there, stays up there.
    putUp(s, 'doll', p.x + 13);
    s.critters[0].pet.x = p.x + 4;
    for (let i = 0; i < 4; i++) doUntilEffect(s, 'doll', 'push');
    expect(thing(s, 'doll').on).toBe(p.id);
  });

  it('what it puts down up there stays up there; picked up, it comes off; moving the platform takes everything along', () => {
    const s = createSim(3, undefined, 'full');
    const p = thing(s, 'platform');
    putUp(s, 'doll', p.x + 5);
    doUntilEffect(s, 'platform', 'climb');
    doUntilEffect(s, 'doll', 'grab');
    expect(s.critters[0].pet.holding).toBe(thing(s, 'doll').id);
    expect(thing(s, 'doll').on).toBe(-1);
    doUntilEffect(s, 'doll', 'drop');
    expect(thing(s, 'doll').on).toBe(p.id);
    putUp(s, 'soup', p.x - 8);
    const petAt = s.critters[0].pet.x - p.x;
    const dollAt = thing(s, 'doll').x - p.x;
    step(s, [{ type: 'move', id: p.id, x: 60 }]);
    expect(p.x).toBe(60);
    expect(thing(s, 'soup').x).toBe(52);
    expect(thing(s, 'doll').x - p.x).toBeCloseTo(dollAt, 9);
    if (s.critters[0].pet.perch === p.id) expect(s.critters[0].pet.x - p.x).toBeCloseTo(petAt, 9);
    // The furniture can't go up.
    step(s, [{ type: 'move', id: thing(s, 'bed').id, x: 60, onto: p.id }]);
    expect(thing(s, 'bed').on).toBe(-1);
    // Taken down again by you.
    step(s, [{ type: 'move', id: thing(s, 'soup').id, x: 90 }]);
    expect(thing(s, 'soup').on).toBe(-1);
  });

  it('food: held out to it up there while it has the apple in its mouth, the save still loads; an eaten apple comes back on its plate on the floor', () => {
    const s = createSim(5, undefined, 'full');
    const p = thing(s, 'platform');
    // (H2a: the full room has the loaf; the apple's plate is the apple's, so it is put back for this test.)
    const food = appleInstead(s);
    const plate = food.homeX;
    // You put the apple up there: it goes up, its plate stays on the floor.
    putUp(s, 'food', p.x + 4);
    expect(food.on).toBe(p.id);
    expect(food.homeX).toBe(plate);
    doUntilEffect(s, 'platform', 'climb');
    doUntilEffect(s, 'food', 'grab');
    expect(s.critters[0].pet.holding).toBe(food.id);
    // You hold the apple in its mouth out to it: it lets go and eats from your hand, up there.
    step(s, [{ type: 'feed' }]);
    expect(s.critters[0].pet.holding).toBe(-1);
    expect(food.on).toBe(p.id);
    // Cut short by a squeeze, the bite leaves a state that saves and loads.
    step(s, [{ type: 'toggle', id: thing(s, 'doll').id }]);
    expect(() => deserialize(serialize(s))).not.toThrow();
    // Eaten, it comes back on its plate on the floor, within reach.
    s.critters[0].chem.drives[D('hunger')] = 0.9;
    doUntilEffect(s, 'food', 'eat');
    runUntil(s, () => food.present, ticks(120));
    expect(food.present).toBe(true);
    expect(food.x).toBe(plate);
    expect(food.on).toBe(-1);
  });

  it('a squeeze while it is guessing a word is not a failed guess of "look", and it says it decided once', () => {
    // (Seed 7, was 6: since H1 seed 6 has wandered out of sight of the doll by 5 s. Seeds 1 to 8 but 6 pass.)
    const s = createSim(7, undefined, 'full');
    run(s, ticks(5));
    typeAndSay(s, 'zib');
    expect(s.critters[0].lang.pending.guessing).toBe(true);
    const w = s.critters[0].lang.words.find((x) => x.text === 'zib')!;
    w.verb[V('look')] = 0.2;
    const untilBefore = s.critters[0].lang.pending.until;
    const ev = step(s, [{ type: 'toggle', id: thing(s, 'doll').id }]);
    expect(ev.filter((e) => e.type === 'decided').length).toBe(1);
    expect(s.critters[0].pet.startled).toBe(true);
    expect(s.critters[0].lang.pending.until).toBeGreaterThan(untilBefore);
    runUntil(s, () => !s.critters[0].pet.startled, ticks(10));
    expect(w.verb[V('look')]).toBeCloseTo(0.2, 5);
  });

  it('it lingers up there, longer with things on it; the same commands give the same run, and it saves and loads', () => {
    const stay = (withThings: boolean): { perClimb: number } => {
      let climbs = 0;
      let up = 0;
      // (Thirteenth pass: 30 pets, was 10. With 10 the two came out within the noise, 13 climbs each: 12.1 s up there
      // without things and 11.0 with. With 30, 11.5 s without (26 climbs) and 15.7 with (34).)
      // (11/21: 60, was 30. With 30 it swung either way from one build to the next, 16 to 23 climbs; with 60 every build
      // since the thirteenth pass has things on it keep it up there longer, a go and in all.)
      // (H2a: left to climb by itself, 60 pets climbed only 8 and 7 times in 10 minutes, with the loaf and the fountain at
      // the far end of the room, too few to compare. So each climbs once at the start, and the test times how long it
      // stays: 15.8 s bare, 17.3 s with things up there.)
      for (const seed of Array.from({ length: 60 }, (_, i) => i + 1)) {
        const s = createSim(seed, undefined, 'full');
        if (withThings) for (const k of ['ball', 'doll', 'soup']) putUp(s, k, thing(s, 'platform').x - 8 + 8 * ['ball', 'doll', 'soup'].indexOf(k));
        doUntilEffect(s, 'platform', 'climb');
        climbs++;
        for (let t = 0; t < ticks(120) && s.critters[0].pet.perch >= 0; t++) {
          step(s);
          up++;
        }
      }
      return { perClimb: up / TICK_HZ / Math.max(1, climbs) };
    };
    const bare = stay(false);
    expect(bare.perClimb).toBeGreaterThan(5);
    const things = stay(true);
    expect(things.perClimb).toBeGreaterThan(bare.perClimb);
    const play = (): SimState => {
      const s = createSim(5, undefined, 'full');
      putUp(s, 'ball');
      putUp(s, 'soup', thing(s, 'platform').x + 9);
      run(s, ticks(300));
      return s;
    };
    const a = play();
    expect(serialize(a)).toBe(serialize(play()));
    expect(serialize(deserialize(serialize(a)))).toBe(serialize(a));
  }, 180_000);

  it('a version 9 save (nothing could go up) loads with everything on the floor', () => {
    const s = createSim(6, undefined, 'full');
    run(s, ticks(20));
    const v9 = asOneCritterSave(s);
    v9.version = 9;
    for (const o of v9.objects) delete o.on;
    const loaded = deserialize(JSON.stringify(v9));
    expect(loaded.version).toBe(20);
    // (H3: everything where the room puts it now: the lamp and the jambox on the high shelf, the ice box on the low one,
    // the torch on its wall spot, the fan bot in the air; everything else on the floor.)
    expect(loaded.objects.every((o) => o.on === (ROOMS.full.things.find((r) => r.kind === o.kind)?.on ?? -1))).toBe(true);
  });
});

describe('the soup', () => {
  it('eating it fills less than the apple, calms it and makes it sleepy; then the bowl is empty until you refill it', () => {
    const w = defaultGenome().world;
    const s = preH3Layout(createSim(1, undefined, 'full'));
    // (H1: a hot bowl, the soup as it always was, where it stood before H1, away from the cauldron that would fill it.)
    const hot = thing(s, 'soup');
    hot.x = 71;
    hot.homeX = 71;
    hot.temp = 0.9;
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    s.critters[0].chem.drives[D('distress')] = 0.3;
    s.critters[0].chem.drives[D('tiredness')] = 0.2;
    const ev = doUntilEffect(s, 'soup', 'eat');
    expect(ev.find((e) => e.type === 'effect')).toMatchObject({ note: 'ate the hot soup (warm and cosy)' });
    expect(w.soupFill).toBeLessThan(0.45);
    expect(s.critters[0].chem.drives[D('hunger')]).toBeGreaterThan(0.7 - 0.45);
    expect(s.critters[0].chem.drives[D('hunger')]).toBeLessThan(0.7 - w.soupFill + 0.03);
    expect(s.critters[0].chem.drives[D('distress')]).toBeLessThan(0.3 - w.soupCalm + 0.02);
    expect(s.critters[0].chem.drives[D('tiredness')]).toBeGreaterThan(0.2 + w.soupSleepy - 0.01);
    // The tiredness is a comfort, not a punishment.
    expect(ev.some((e) => e.type === 'punishment' && e.source.includes('soup'))).toBe(false);
    const bowl = thing(s, 'soup');
    expect(bowl.state).toBe('empty');
    expect(CLASSES[bowl.cls]).toBe('empty bowl');
    // It stays empty.
    run(s, ticks(60));
    expect(bowl.state).toBe('empty');
    // Licking the empty bowl does nothing for it.
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    doUntilEffect(s, 'empty bowl', 'eat');
    expect(s.critters[0].chem.drives[D('hunger')]).toBeGreaterThan(0.69);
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
    expect(s.critters[0].chem.drives[D('distress')]).toBeGreaterThan(0);
  });
});

describe('the doll', () => {
  it('a squeak (yours, or its push) scares it, less each time; eases loneliness and wakes it a little; catches its eye', () => {
    const w = defaultGenome().world;
    const s = createSim(1, undefined, 'full');
    const doll = thing(s, 'doll');
    const frights: number[] = [];
    for (let i = 0; i < 6; i++) {
      s.critters[0].chem.drives[D('fear')] = 0;
      s.critters[0].chem.drives[D('loneliness')] = 0.6;
      s.critters[0].chem.drives[D('tiredness')] = 0.5;
      dollBy(s);
      const ev = step(s, [{ type: 'toggle', id: doll.id }]);
      const sq = ev.find((e) => e.type === 'squeak');
      expect(sq).toMatchObject({ by: 'you' });
      frights.push(s.critters[0].chem.drives[D('fear')]);
      expect(s.critters[0].chem.drives[D('loneliness')]).toBeLessThan(0.6 - w.squeakComfort + 0.01);
      expect(s.critters[0].chem.drives[D('tiredness')]).toBeLessThan(0.5 - w.squeakWakes + 0.01);
      run(s, ticks(2));
    }
    expect(frights[0]).toBeGreaterThan(0.25);
    expect(frights[0]).toBeLessThan(w.jackFright);
    for (let i = 1; i < frights.length; i++) expect(frights[i]).toBeLessThan(frights[i - 1]);
    expect(frights[5]).toBeLessThan(frights[0] * 0.4);
    // It catches the eye, and that fades.
    const t = createSim(1, undefined, 'full');
    dollBy(t);
    const before = visibility(t, t.critters[0], thing(t, 'doll'));
    step(t, [{ type: 'toggle', id: thing(t, 'doll').id }]);
    const fresh = visibility(t, t.critters[0], thing(t, 'doll'));
    expect(fresh).toBeGreaterThan(before + w.squeakDrawsEye * 0.9);
    // (Only the clock moves on: carried and thrown, the doll would catch its eye again, a twelfth-pass rule.)
    t.tick += ticks(20);
    expect(visibility(t, t.critters[0], thing(t, 'doll'))).toBeLessThan(before + 0.1);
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
      s.critters[0].chem.drives[D('hunger')] = 0.8;
      startDoing(s, 'food', 'eat');
      runUntil(s, () => s.critters[0].pet.phase === 'act', ticks(15));
      const eatCell = labelsD.indexOf('see:food') * VERBS.length + V('eat');
      const foodLook = labelsA.indexOf('bias') * CLASSES.length + FOOD;
      const dollLook = labelsA.indexOf('bias') * CLASSES.length + DOLL;
      const before = { eat: s.critters[0].brain.decision.inhFast[eatCell], food: s.critters[0].brain.attention.inhFast[foodLook], doll: s.critters[0].brain.attention.inhFast[dollLook] };
      dollBy(s, s.critters[0], 12);
      const ev = step(s, [{ type: 'toggle', id: thing(s, 'doll').id }]);
      expect(ev.some((e) => e.type === 'decided' && e.verb === 'look' && e.target === 'doll')).toBe(true);
      expect(s.critters[0].pet.attention).toBe(DOLL);
      run(s, ticks(3));
      expect(s.critters[0].brain.decision.inhFast[eatCell], 'eating the apple').toBeLessThanOrEqual(before.eat + 1e-9);
      // (GF step C: a fright still with it holds back food's pull and the lean to try it, `brain.frightHolds`.)
      expect(s.critters[0].brain.attention.inhFast[foodLook], 'looking at the apple').toBeLessThanOrEqual(before.food + 1e-9);
      expect(s.critters[0].brain.attention.inhFast[dollLook], 'looking at the doll').toBeGreaterThan(before.doll + 0.005);
    }
    // Asleep, a squeeze wakes it, looking at the doll.
    const a = createSim(4, undefined, 'full');
    a.critters[0].chem.drives[D('tiredness')] = 0.9;
    startDoing(a, 'bed', 'sleep');
    runUntil(a, () => a.critters[0].pet.asleep, ticks(20));
    dollBy(a);
    const ev = step(a, [{ type: 'toggle', id: thing(a, 'doll').id }]);
    expect(a.critters[0].pet.asleep).toBe(false);
    expect(ev.some((e) => e.type === 'sleep' && !e.asleep)).toBe(true);
    expect(a.critters[0].pet.attention).toBe(DOLL);
  });

  it('a cuddle calms it and passes the time, and (twelfth pass) no longer makes it sleepy; holding it passes the time, not company', () => {
    const s = createSim(1, undefined, 'full');
    s.critters[0].chem.drives[D('distress')] = 0.4;
    s.critters[0].chem.drives[D('boredom')] = 0.5;
    s.critters[0].chem.drives[D('tiredness')] = 0.2;
    s.critters[0].chem.drives[D('loneliness')] = 0.6;
    startDoing(s, 'doll', 'rest');
    const ev: SimEvent[] = [];
    runUntil(s, () => ev.some((e) => e.type === 'effect' && e.verb === 'rest'), ticks(15), ev);
    run(s, ticks(1));
    expect(s.critters[0].chem.drives[D('distress')]).toBeLessThan(0.4);
    expect(s.critters[0].chem.drives[D('boredom')]).toBeLessThan(0.5);
    // (Walking over tires it a hair; the cuddle itself adds nothing.)
    expect(s.critters[0].chem.drives[D('tiredness')]).toBeLessThan(0.2 + 0.03);
    // Holding it: it passes the time (boredom down) and tires it a little; loneliness is left alone, squeaked or not.
    const afterHolding = (squeaked: boolean): { lonely: number; bored: number; tired: number } => {
      const h = createSim(4, undefined, 'full');
      if (squeaked) h.critters[0].pet.squeaksHeard = 1;
      h.critters[0].chem.drives[D('loneliness')] = 0.5;
      h.critters[0].chem.drives[D('boredom')] = 0.5;
      h.critters[0].chem.drives[D('tiredness')] = 0.2;
      h.critters[0].pet.holding = thing(h, 'doll').id;
      h.critters[0].pet.action = V('wait');
      h.critters[0].brain.redecideAt = h.tick + ticks(20);
      for (let i = 0; i < ticks(5); i++) step(h);
      return { lonely: h.critters[0].chem.drives[D('loneliness')], bored: h.critters[0].chem.drives[D('boredom')], tired: h.critters[0].chem.drives[D('tiredness')] };
    };
    const held = afterHolding(true);
    expect(held.bored).toBeLessThan(0.5 - 0.05);
    expect(held.tired).toBeGreaterThan(0.2);
    expect(held.lonely).toBeCloseTo(afterHolding(false).lonely, 6);
  });
});

describe('candle light', () => {
  it('a lit candle makes things near it catch the eye more; far things, no', () => {
    // (11/22: the lit candle also widens its sight, and the eye's reach with it: set aside here, as wl.test.ts tests it.)
    const s = preH3Layout(createSim(1, noWidening(), 'full'));
    const candle = thing(s, 'candle');
    const jack = thing(s, 'jack');
    const bed = thing(s, 'bed');
    const nearBefore = visibility(s, s.critters[0], jack);
    const farBefore = visibility(s, s.critters[0], bed);
    step(s, [{ type: 'toggle', id: candle.id }]);
    expect(candle.state).toBe('lit');
    expect(visibility(s, s.critters[0], jack)).toBeGreaterThan(nearBefore + 0.05);
    expect(visibility(s, s.critters[0], bed)).toBeCloseTo(farBefore, 6);
  });
});

describe('saves and cards', () => {
  it('a tenth-pass save (version 8) loads into the wider room with the new things, and carries on', () => {
    const s = createSim(7, undefined, 'full');
    run(s, ticks(30));
    const v8 = asVersion8Save(s);
    expect(JSON.parse(v8).layout.classes).not.toContain('platform');
    const { state: loaded, notes } = deserializeWithNotes(v8);
    expect(loaded.version).toBe(20);
    // (Thirteenth pass: and the plant and the water urn. H1: the torch and the cauldron. H2a: and the bread box, the
    // fountain and the basket (the ice box since H3); its apple is the loaf now. H2b: the plant's fruit. H3: the fan bot
    // and the spare loaves.)
    expect(notes.addedThings.sort()).toEqual(['bread', 'breadbox', 'cauldron', 'fan', 'flower', 'fountain', 'fruit', 'icebox', 'jambox', 'leaf', 'plant', 'platform', 'soup', 'torch', 'urn']);
    expect(notes.breadForApple).toBe(true);
    expect(loaded.objects.some((o) => o.kind === 'food')).toBe(false);
    // (One loaf out; H3's three spares away.)
    expect(loaded.objects.filter((o) => o.kind === 'bread' && o.present)).toHaveLength(1);
    expect(loaded.objects.filter((o) => o.kind === 'bread')).toHaveLength(4);
    expect(notes.respread).toBe(true);
    expect(loaded.objects.some((o) => o.kind === 'soup' && o.state === 'full')).toBe(true);
    expect(loaded.critters[0].pet.perch).toBe(-1);
    expect(loaded.critters[0].pet.squeaksHeard).toBe(0);
    run(loaded, ticks(120));
    expect(serialize(loaded)).not.toMatch(/null|NaN|Infinity/);
  });

  it('a tenth-pass pet saved asleep on its bed loads still on its bed, in its new place', () => {
    const s = createSim(4, undefined, 'full');
    s.critters[0].chem.drives[D('tiredness')] = 0.9;
    startDoing(s, 'bed', 'sleep');
    runUntil(s, () => s.critters[0].pet.asleep, ticks(20));
    expect(s.critters[0].pet.asleep).toBe(true);
    const loaded = deserialize(asVersion8Save(s));
    expect(loaded.critters[0].pet.asleep).toBe(true);
    expect(loaded.critters[0].pet.x).toBe(thing(loaded, 'bed').x);
  });

  it('an eighth-pass save (version 6) still loads', () => {
    const s = createSim(2);
    run(s, ticks(20));
    expect(deserialize(asVersion6Save(s)).version).toBe(20);
  });

  it('the new things have cards', () => {
    const g = defaultGenome();
    expect(thingCard(g, 'platform').lines.join('\n')).toMatch(/climb: .*climbs up/);
    expect(thingCard(g, 'soup').lines.join('\n')).toMatch(/full, eat: hunger −0.3/);
    expect(thingCard(g, 'doll').lines.join('\n')).toMatch(/squeak/);
    expect(thingCard(g, 'candle').lines.join('\n')).toMatch(/gives off light/);
  });
});

