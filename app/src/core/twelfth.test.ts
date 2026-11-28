// Twelfth pass (11/20, Rob): feelings that hold, six low states, death, throw, the jambox, showing by holding,
// what catches the eye, and saves from the eleventh pass.

import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { thingNearHand } from './language.ts';
import { inLow, lowMods } from './low.ts';
import { canDo, createSim, deserialize, deserializeWithNotes, inSight, musicPlayedSec, run, serialize, step, tooMuchMusic, visibility } from './sim.ts';
import { ELEVENTH_PASS_ALONE, ELEVENTH_PASS_SQUEAKED } from './fixtures/eleventh-pass-saves.ts';
import { runUntil, ticks, preH3Layout } from './testkit.ts';
import type { SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';

const D = (n: string) => DRIVES.indexOf(n as (typeof DRIVES)[number]);
const V = (n: string) => VERBS.indexOf(n as (typeof VERBS)[number]);
const C = (n: string) => CLASSES.indexOf(n as (typeof CLASSES)[number]);
const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;

function startDoing(s: SimState, cls: string, verb: string): void {
  s.critters[0].pet.previousAction = s.critters[0].pet.action;
  s.critters[0].pet.attention = C(cls);
  s.critters[0].pet.action = V(verb);
  s.critters[0].brain.redecideAt = -1;
  s.critters[0].pet.phase = 'approach';
  s.critters[0].pet.phaseTicks = 0;
  s.critters[0].pet.effectDone = false;
  s.critters[0].pet.actionStartedAt = s.tick;
}

function doUntilEffect(s: SimState, cls: string, verb: string, sec = 15): SimEvent[] {
  startDoing(s, cls, verb);
  const ev: SimEvent[] = [];
  runUntil(s, () => ev.some((e) => e.type === 'effect' && e.verb === verb), ticks(sec), ev);
  return ev;
}

/** Keep the pet where it is, doing nothing, for a while (so a test can watch one thing). */
function holdStill(s: SimState, sec: number): void {
  s.critters[0].pet.action = V('wait');
  s.critters[0].pet.phase = 'act';
  s.critters[0].brain.redecideAt = s.tick + ticks(sec);
}

describe('feelings that hold (section 1)', () => {
  it('upset, sore and scared no longer fade by themselves; upset and sore climb once they are high', () => {
    const s = createSim(1, undefined, 'full');
    s.critters[0].chem.drives[D('distress')] = 0.2;
    s.critters[0].chem.drives[D('pain')] = 0.2;
    s.critters[0].chem.drives[D('fear')] = 0.5;
    holdStill(s, 30);
    run(s, ticks(20));
    expect(s.critters[0].chem.drives[D('distress')]).toBeGreaterThanOrEqual(0.2 - 1e-9);
    expect(s.critters[0].chem.drives[D('pain')]).toBeGreaterThanOrEqual(0.2 - 1e-9);
    expect(s.critters[0].chem.drives[D('fear')]).toBeGreaterThan(0.45);
    // Above the line, they climb in proportion to how high they are.
    const t = createSim(1, undefined, 'full');
    t.critters[0].chem.drives[D('distress')] = 0.6;
    holdStill(t, 30);
    run(t, ticks(20));
    expect(t.critters[0].chem.drives[D('distress')]).toBeGreaterThan(0.6 + 0.01);
  });

  it('the soup eases upset and sore (the best way to ease sore)', () => {
    const s = createSim(2, undefined, 'full');
    // (HC, 11/23: hot soup. Tepid and cold only fill.)
    s.objects.find((o) => o.kind === 'soup')!.temp = s.critters[0].genome.heat.hotSoup;
    s.critters[0].chem.drives[D('hunger')] = 0.5;
    s.critters[0].chem.drives[D('distress')] = 0.5;
    s.critters[0].chem.drives[D('pain')] = 0.5;
    doUntilEffect(s, 'soup', 'eat');
    expect(s.critters[0].chem.drives[D('distress')]).toBeLessThan(0.5 - 0.1);
    expect(s.critters[0].chem.drives[D('pain')]).toBeLessThan(0.5 - 0.2);
  });

  // (BT, Rob 11/23: a pat no longer eases tiredness. It still eases fear, and doesn't wake it.)
  it('a pat eases loneliness and fear, not tiredness, and no longer wakes a sleeping pet', () => {
    const s = createSim(3, undefined, 'full');
    s.critters[0].chem.drives[D('tiredness')] = 0.9;
    doUntilEffect(s, 'bed', 'sleep', 20);
    runUntil(s, () => s.critters[0].pet.asleep, ticks(10));
    expect(s.critters[0].pet.asleep).toBe(true);
    s.critters[0].chem.drives[D('fear')] = 0.4;
    const tired = s.critters[0].chem.drives[D('tiredness')];
    step(s, [{ type: 'pat' }]);
    expect(s.critters[0].pet.asleep).toBe(true);
    expect(s.critters[0].chem.drives[D('tiredness')]).toBeGreaterThan(tired - 0.01);
    expect(s.critters[0].chem.drives[D('fear')]).toBeLessThan(0.4 - 0.1);
  });
});

describe('low states (section 2)', () => {
  it('a feeling above 0.7 puts it in that feeling\'s low state; it leaves a while after the feeling drops below 0.6', () => {
    const s = createSim(1, undefined, 'full');
    s.critters[0].chem.drives[D('boredom')] = 0.75;
    const on = step(s);
    expect(inLow(s.critters[0], D('boredom'))).toBe(true);
    expect(on.some((e) => e.type === 'low' && e.drive === 'boredom' && e.state === 'depression' && e.on)).toBe(true);
    expect(s.critters[0].pet.ill).toBe(true);
    // Eased to 0.65: still low (no flicker in and out).
    for (let i = 0; i < ticks(30); i++) {
      s.critters[0].chem.drives[D('boredom')] = 0.65;
      step(s);
    }
    expect(inLow(s.critters[0], D('boredom'))).toBe(true);
    // Below 0.6 for the recovery time: out.
    s.critters[0].chem.drives[D('boredom')] = 0.2;
    const ev: SimEvent[] = [];
    for (let i = 0; i < ticks(defaultGenome().low.recoverSec + 1); i++) {
      s.critters[0].chem.drives[D('boredom')] = 0.2;
      for (const e of step(s)) ev.push(e);
    }
    expect(inLow(s.critters[0], D('boredom'))).toBe(false);
    expect(ev.some((e) => e.type === 'low' && e.drive === 'boredom' && !e.on)).toBe(true);
  });

  it('each state does what the genome says: stupor slows it, anger halves what pats do, trauma doubles down on you', () => {
    const g = defaultGenome();
    const s = createSim(1, g, 'full');
    s.critters[0].chem.drives[D('hunger')] = 0.8;
    step(s);
    expect(lowMods(s.critters[0]).walk).toBeCloseTo(g.low.states.hunger.walk, 6);
    // Angry: a pat eases loneliness by half as much.
    const pat = (drive: string): number => {
      const t = createSim(1, undefined, 'full');
      t.critters[0].chem.drives[D(drive)] = 0.8;
      t.critters[0].chem.drives[D('loneliness')] = 0.5;
      step(t);
      step(t, [{ type: 'pat' }]);
      return 0.5 - t.critters[0].chem.drives[D('loneliness')];
    };
    const calm = pat('hunger');
    expect(pat('distress')).toBeCloseTo(calm * g.low.states.distress.answers, 3);
    expect(pat('fear')).toBeCloseTo(Math.min(0.5, calm * g.low.states.fear.answers), 3);
  });

  it('the states show in the thinking readout and the pet looks the part (sobbing when lonely)', () => {
    // (Seed 5 since NP: on seed 4 it now finds a little company within the 25 s, and sobs later.)
    const s = preH3Layout(createSim(5, undefined, 'full'));
    s.critters[0].chem.drives[D('loneliness')] = 0.9;
    const ev = run(s, ticks(25));
    expect(ev.some((e) => e.type === 'sob')).toBe(true);
    expect(s.critters[0].pet.said?.text).toBeDefined();
  });

  it('the genome can switch low states off', () => {
    const g = defaultGenome();
    g.low.above = 1.01;
    const s = createSim(1, g, 'full');
    s.critters[0].chem.drives[D('boredom')] = 1;
    run(s, ticks(5));
    expect(s.critters[0].pet.low.every((v) => v === 0)).toBe(true);
  });
});

describe('death (section 2, Rob\'s rule)', () => {
  it('a feeling at its worst (0.95 or more) for three minutes, while the game is in view, kills it', () => {
    const g = defaultGenome();
    const s = createSim(1, g, 'full');
    const ev: SimEvent[] = [];
    // Keep it starving: no food, no soup.
    const starve = (): void => {
      s.critters[0].chem.drives[D('hunger')] = 1;
    };
    starve();
    for (const e of step(s)) ev.push(e);
    expect(ev.some((e) => e.type === 'dying' && e.drive === 'hunger')).toBe(true);
    for (let i = 0; i < ticks(g.low.deathAfterSec - 2) && !s.critters[0].pet.dead; i++) {
      starve();
      for (const e of step(s)) ev.push(e);
    }
    expect(s.critters[0].pet.dead).toBe(false);
    expect(s.critters[0].chem.health).toBeLessThan(0.05);
    for (let i = 0; i < ticks(4) && !s.critters[0].pet.dead; i++) {
      starve();
      for (const e of step(s)) ev.push(e);
    }
    expect(s.critters[0].pet.dead).toBe(true);
    expect(ev.some((e) => e.type === 'died' && e.drive === 'hunger')).toBe(true);
    // Dead, it does nothing more, and a save of it stays dead.
    const where = s.critters[0].pet.x;
    const after = run(s, ticks(10));
    expect(after.some((e) => e.type === 'decided')).toBe(false);
    expect(s.critters[0].pet.x).toBe(where);
    expect(deserialize(serialize(s)).critters[0].pet.dead).toBe(true);
  });

  it('the clock only counts while the game is in view, and runs back when the feeling eases', () => {
    const s = createSim(1, undefined, 'full');
    step(s, [{ type: 'seen', on: false }]);
    for (let i = 0; i < ticks(200); i++) {
      s.critters[0].chem.drives[D('hunger')] = 1;
      step(s);
    }
    expect(s.critters[0].pet.dead).toBe(false);
    expect(s.critters[0].pet.deathClock[D('hunger')]).toBe(0);
    step(s, [{ type: 'seen', on: true }]);
    for (let i = 0; i < ticks(60); i++) {
      s.critters[0].chem.drives[D('hunger')] = 1;
      step(s);
    }
    const clock = s.critters[0].pet.deathClock[D('hunger')];
    expect(clock).toBeGreaterThan(55);
    s.critters[0].chem.drives[D('hunger')] = 0.3;
    run(s, ticks(10));
    expect(s.critters[0].pet.deathClock[D('hunger')]).toBeLessThan(clock - 15);
  });

  it('the genome can switch death off', () => {
    const g = defaultGenome();
    g.low.deathAfterSec = 0;
    const s = createSim(1, g, 'full');
    for (let i = 0; i < ticks(240); i++) {
      s.critters[0].chem.drives[D('hunger')] = 1;
      step(s);
    }
    expect(s.critters[0].pet.dead).toBe(false);
    expect(s.critters[0].chem.health).toBe(1);
  });
});

describe('saves from the eleventh pass', () => {
  it('a pet left alone too long loads as version 11, eased just inside its low states, alive, with a jambox', () => {
    const { state, notes } = deserializeWithNotes(ELEVENTH_PASS_ALONE);
    expect(state.version).toBe(20);
    expect(notes.eased).toBe(true);
    expect(notes.addedThings).toContain('jambox');
    expect(state.critters[0].pet.dead).toBe(false);
    const cap = state.critters[0].genome.low.above + 0.1;
    for (const level of state.critters[0].chem.drives) expect(level).toBeLessThanOrEqual(cap + 1e-9);
    // Its words and name are kept.
    expect(state.critters[0].lang.words.some((w) => w.text.toLowerCase() === 'mochi')).toBe(true);
    // And it doesn't die the moment it loads: there is time to help.
    run(state, ticks(60));
    expect(state.critters[0].pet.dead).toBe(false);
  });

  it('a doll squeezed before keeps how used to the squeak it was, and forgets it in quiet spells', () => {
    // (Since 11/21 its count for the squeak is one of the mind's, `pet.used`, under the squeak's name.)
    const { state } = deserializeWithNotes(ELEVENTH_PASS_SQUEAKED);
    expect(state.critters[0].pet.used['the doll squeaking']).toBe(state.critters[0].pet.squeaksHeard);
    expect(state.critters[0].pet.squeaksHeard).toBeGreaterThan(0);
    const before = state.critters[0].pet.used['the doll squeaking'];
    // (Standing still meanwhile, so it can't squeeze the doll again: since H2a's things came into the room, this pet's
    // run goes another way, and it did.)
    const pet = state.critters[0].pet;
    state.critters[0].genome.body.actSeconds.wait = 600;
    pet.action = VERBS.indexOf('wait');
    pet.phase = 'act';
    pet.phaseTicks = 0;
    pet.effectDone = true;
    pet.asleep = false;
    state.critters[0].brain.redecideAt = -1;
    run(state, ticks(defaultGenome().mind.forgetHalfLifeSec));
    expect(state.critters[0].pet.used['the doll squeaking']).toBeCloseTo(before / 2, 1);
  });

  it('a loaded pet carries on identically after another save and load', () => {
    const a = deserialize(ELEVENTH_PASS_ALONE);
    run(a, ticks(5));
    const b = deserialize(serialize(a));
    run(a, ticks(30));
    run(b, ticks(30));
    expect(serialize(a)).toBe(serialize(b));
  });
});

describe('throw (section 5)', () => {
  it('it throws a thing it can pick up: the thing flies off the way it faces, catches the eye, and the ball tires it', () => {
    const s = createSim(2, undefined, 'full');
    s.critters[0].chem.drives[D('boredom')] = 0.6;
    const tired = s.critters[0].chem.drives[D('tiredness')];
    const ev = doUntilEffect(s, 'ball', 'throw');
    const ball = thing(s, 'ball');
    expect(ev.some((e) => e.type === 'thrown' && e.kind === 'ball')).toBe(true);
    expect(Math.abs(ball.vx)).toBeGreaterThan(0);
    expect(Math.sign(ball.vx)).toBe(s.critters[0].pet.facing);
    expect(s.critters[0].pet.holding).toBe(-1);
    expect(s.critters[0].chem.drives[D('boredom')]).toBeLessThan(0.6 - defaultGenome().world.ballThrowFun + 0.05);
    expect(s.critters[0].chem.drives[D('tiredness')]).toBeGreaterThan(tired);
    expect(ball.catchPull).toBeGreaterThan(0);
    // It rolls to a stop and stays there (it is not put back).
    holdStill(s, 30);
    runUntil(s, () => ball.vx === 0, ticks(20));
    expect(ball.vx).toBe(0);
    expect(ball.homeX).toBe(ball.x);
  });

  it('only things it can pick up', () => {
    const s = createSim(2, undefined, 'full');
    s.critters[0].pet.attention = C('bed');
    s.critters[0].pet.x = thing(s, 'bed').x;
    expect(canDo(s, s.critters[0], V('throw'))).toBe(false);
    s.critters[0].pet.attention = C('ball');
    s.critters[0].pet.x = thing(s, 'ball').x;
    expect(canDo(s, s.critters[0], V('throw'))).toBe(true);
  });
});

describe('what catches the eye (section 6)', () => {
  it('a thing you drop catches it, and that fades in a few seconds', () => {
    const s = createSim(1, undefined, 'full');
    const ball = thing(s, 'ball');
    const before = visibility(s, s.critters[0], ball);
    step(s, [{ type: 'move', id: ball.id, x: ball.x + 10 }]);
    const fresh = visibility(s, s.critters[0], ball);
    expect(fresh).toBeGreaterThan(before + 0.2);
    s.tick += ticks(15);
    expect(visibility(s, s.critters[0], ball) - (fresh - defaultGenome().world.dropCatch)).toBeLessThan(0.05);
  });

  it('filling the soup and starting the music catch it too', () => {
    const s = createSim(1, undefined, 'full');
    const box = thing(s, 'jambox');
    const before = visibility(s, s.critters[0], box);
    step(s, [{ type: 'toggle', id: box.id }]);
    expect(visibility(s, s.critters[0], box)).toBeGreaterThan(before + 0.4);
  });
});

describe('showing a thing by holding it (section 6)', () => {
  it('held up where it can see, it counts as shown; it fades after you let go; out of sight it is not shown', () => {
    const s = createSim(1, undefined, 'full');
    const ball = thing(s, 'ball');
    holdStill(s, 30);
    const near = s.critters[0].pet.x + 10;
    step(s, [{ type: 'hold', id: ball.id, x: near }]);
    expect(s.youHold).toBe(ball.id);
    expect(ball.x).toBeCloseTo(near, 5);
    expect(s.critters[0].brain.shown[C('ball')]).toBe(1);
    // It can't touch a thing in your hand.
    s.critters[0].pet.attention = C('ball');
    s.critters[0].pet.x = ball.x;
    expect(canDo(s, s.critters[0], V('grab'))).toBe(false);
    step(s, [{ type: 'hold', id: -1 }]);
    expect(s.youHold).toBe(-1);
    run(s, ticks(10));
    expect(s.critters[0].brain.shown[C('ball')]).toBeLessThan(0.2);
    // Far across the room, out of its sight: not shown.
    const t = createSim(1, undefined, 'full');
    const doll = thing(t, 'doll');
    const far = t.critters[0].pet.x < 100 ? 200 : 5;
    expect(inSight(t, t.critters[0], far)).toBe(false);
    step(t, [{ type: 'hold', id: doll.id, x: far }]);
    expect(t.critters[0].brain.shown[C('doll')]).toBe(0);
  });

  it('pointing can be taken back (a second tap)', () => {
    const s = createSim(1, undefined, 'full');
    step(s, [{ type: 'point', cls: C('ball') }]);
    expect(s.critters[0].brain.pointed[C('ball')]).toBeGreaterThan(0);
    step(s, [{ type: 'unpoint' }]);
    expect(s.critters[0].brain.pointed.every((v) => v === 0)).toBe(true);
  });

  it('the thing nearest your hand is the one a name said alone is about', () => {
    const s = createSim(1, undefined, 'full');
    const ball = thing(s, 'ball');
    expect(thingNearHand(s, s.critters[0], ball.x + 2)?.kind).toBe('ball');
    expect(thingNearHand(s, s.critters[0], -500)).toBeNull();
  });
});

describe('the jambox (section 8)', () => {
  function jamSim(distance: number, play = true): SimState {
    // (The old layout: in H3's the ladder stands beside the jambox, and the critter climbs up and switches it off.)
    const s = preH3Layout(createSim(1, undefined, 'full'));
    const box = thing(s, 'jambox');
    s.critters[0].pet.x = box.x - distance;
    holdStill(s, 30);
    s.critters[0].chem.drives[D('boredom')] = 0.5;
    s.critters[0].chem.drives[D('distress')] = 0.5;
    s.critters[0].chem.drives[D('fear')] = 0;
    step(s, play ? [{ type: 'toggle', id: box.id }] : []);
    return s;
  }

  it('pressed, it plays for a minute and stops by itself', () => {
    const s = jamSim(20);
    const box = thing(s, 'jambox');
    expect(box.state).toBe('playing');
    const ev = run(s, ticks(defaultGenome().world.jamSec + 1));
    expect(box.state).toBe('off');
    expect(ev.some((e) => e.type === 'music' && !e.on && e.by === 'itself')).toBe(true);
    expect(musicPlayedSec(s)).toBeGreaterThan(55);
  });

  it('a little way off it eases boredom and upset; right up close it is too loud; out of sight it does nothing', () => {
    // (Against a pet just the same with the music off: boredom builds by itself, nearly as fast as the music eases it.)
    const near = jamSim(20);
    const quiet = jamSim(20, false);
    run(near, ticks(10));
    run(quiet, ticks(10));
    const w = defaultGenome().world;
    expect(near.critters[0].chem.drives[D('boredom')]).toBeLessThan(quiet.critters[0].chem.drives[D('boredom')] - w.jamBoredPerSec * 10 * 0.8);
    expect(near.critters[0].chem.drives[D('distress')]).toBeLessThan(quiet.critters[0].chem.drives[D('distress')] - w.jamUpsetPerSec * 10 * 0.8);
    const loud = jamSim(2);
    run(loud, ticks(10));
    expect(loud.critters[0].chem.drives[D('fear')]).toBeGreaterThan(0.05);
    expect(loud.critters[0].chem.drives[D('boredom')]).toBeGreaterThanOrEqual(0.5 - 1e-9);
    const far = jamSim(150);
    const bored = far.critters[0].chem.drives[D('boredom')];
    run(far, ticks(10));
    expect(far.critters[0].chem.drives[D('boredom')]).toBeGreaterThanOrEqual(bored - 1e-9);
  });

  it('played too much (over 3 of the last 10 minutes), it bores and upsets instead, until it has had a rest', () => {
    const s = jamSim(20);
    s.jam.log[1] = 60;
    s.jam.log[2] = 60;
    s.jam.log[3] = 61;
    expect(tooMuchMusic(s)).toBe(true);
    run(s, ticks(10));
    expect(s.critters[0].chem.drives[D('boredom')]).toBeGreaterThan(0.5);
    expect(s.critters[0].chem.drives[D('distress')]).toBeGreaterThan(0.5);
  });

  it('the pet can put it on itself, by pushing it', () => {
    const s = preH3Layout(createSim(1, undefined, 'full'));
    const ev = doUntilEffect(s, 'jambox', 'push', 20);
    expect(ev.some((e) => e.type === 'music' && e.on && e.by === 'it')).toBe(true);
  });
});

describe('same seed, same run', () => {
  it('two runs with the same seed and the same presses are the same, through low states and the jambox', () => {
    const go = (): string => {
      const s = createSim(9, undefined, 'full');
      run(s, ticks(30));
      step(s, [{ type: 'toggle', id: thing(s, 'jambox').id }]);
      run(s, ticks(30));
      step(s, [{ type: 'hold', id: thing(s, 'doll').id, x: s.critters[0].pet.x + 8 }]);
      step(s, [{ type: 'hold', id: -1 }]);
      run(s, ticks(240));
      return serialize(s);
    };
    expect(go()).toBe(go());
  });
});

describe('exercise (section 10, Rob)', () => {
  it('every jump, throw and climb, and pushing or hitting the ball, costs a little hunger and tiredness, unpunished', () => {
    const g = defaultGenome();
    const go = (cls: string, verb: string, exercise: boolean): void => {
      const s = createSim(2, undefined, 'full');
      s.critters[0].chem.drives[D('boredom')] = 0.6;
      s.critters[0].chem.drives[D('hunger')] = 0.3;
      startDoing(s, cls, verb);
      // Walking there costs tiredness too, so look at the moment of the effect only.
      const ev: SimEvent[] = [];
      let before = [0, 0];
      for (let i = 0; i < ticks(20); i++) {
        before = [s.critters[0].chem.drives[D('hunger')], s.critters[0].chem.drives[D('tiredness')]];
        const out = step(s);
        for (const e of out) ev.push(e);
        if (out.some((e) => e.type === 'effect' && e.verb === verb)) break;
      }
      const effect = ev.find((e) => e.type === 'effect' && e.verb === verb);
      expect(effect, `${verb} ${cls}`).toBeDefined();
      const hungerUp = s.critters[0].chem.drives[D('hunger')] - before[0];
      // (Since 11/21 through the body's effort rows: exercise is effort of a hard burst or more.)
      const jumpHunger = g.body.exerciseAt * g.body.hungerPerEffort;
      if (exercise) expect(hungerUp, `${verb} ${cls}`).toBeGreaterThan(jumpHunger * 0.9);
      else expect(hungerUp, `${verb} ${cls}`).toBeLessThan(jumpHunger * 0.5);
      // Not a punishment: no punishment event names the exercise.
      expect(ev.some((e) => e.type === 'punishment' && e.source.includes('exercise'))).toBe(false);
    };
    go('ball', 'push', true);
    go('ball', 'hit', true);
    go('trampoline', 'jump', true);
    go('bed', 'jump', true);
    go('ball', 'throw', true);
    go('platform', 'climb', true);
    go('doll', 'push', false);
    go('lamp', 'look', false);
  });

  it('the genome can switch it off', () => {
    const g = defaultGenome();
    g.body.hungerPerEffort = 0;
    g.body.tirePerEffort = 0;
    const s = createSim(2, g, 'full');
    s.critters[0].chem.drives[D('hunger')] = 0.3;
    startDoing(s, 'ball', 'push');
    let before = 0;
    for (let i = 0; i < ticks(20); i++) {
      before = s.critters[0].chem.drives[D('hunger')];
      if (step(s).some((e) => e.type === 'effect' && e.verb === 'push')) break;
    }
    expect(s.critters[0].chem.drives[D('hunger')] - before).toBeLessThan(0.005);
  });
});
