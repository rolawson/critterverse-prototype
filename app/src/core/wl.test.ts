// Warmth, light and the teaching report (11/22, Rob's notes from his play that day): warm things warm a cold critter,
// lights widen what it sees (not what it hears), warmed things cool gradually (the cauldron), warm bread, and how well
// a critter is taught. Saves are version 18; Rob's own version 17 saves load and carry on.

import { putOutCauldron } from './things/fire.ts';
import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { HOT, MIDDLE, airAt, cauldronSoup, cauldronWarmth, onBed, tickBodyHeat, traitOf, warmedBy } from './heat.ts';
import { inEarshot, inSight, sightShareNow } from './sight.ts';
import { livedSpan, setState } from './room.ts';
import { createSim, deserialize, deserializeWithNotes, run, serialize, step } from './sim.ts';
import { BREAD_WARM, affordanceFor } from './things/affordance.ts';
import { applyEffect } from './effects.ts';
import { NORMS, teachingReport } from './teaching.ts';
import { asVersion17Save, noDeath, runUntil, teachNameByTap, teachNoun, teachVerbByPat, ticks, preH3Layout } from './testkit.ts';
import type { SimEvent, SimState, WorldObject } from './types.ts';
import { TICK_HZ, VERBS } from './types.ts';

// (Laid out as before H3: these tests were written against that layout.)
const full = (seed = 1): SimState => preH3Layout(createSim(seed, noDeath(defaultGenome()), 'full'));
const thing = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind)!;
const lightTorch = (s: SimState): WorldObject => {
  const torch = thing(s, 'torch');
  if (torch.state !== 'lit') step(s, [{ type: 'toggle', id: torch.id }]);
  return torch;
};
/** Seconds until its body is back in the band from 0.2, held here (its body's own clock only: no exercise, no food). */
const backFromCold = (s: SimState, x: number, asleep = false, maxSec = 600): number => {
  const me = s.critters[0];
  me.pet.x = x;
  me.pet.temp = 0.2;
  if (asleep) {
    me.pet.asleep = true;
    me.pet.action = VERBS.indexOf('sleep');
    me.pet.phase = 'act';
  }
  for (let t = 0; t < ticks(maxSec); t++) {
    tickBodyHeat(s, me);
    if (me.pet.temp >= me.genome.heat.bandLow) return t / TICK_HZ;
  }
  return Infinity;
};

describe('warming things (Rob: torch a good amount, candle less, bed a good amount)', () => {
  it('the lit torch on its wall spot warms a good stretch of floor: clearly warm under it, 40 steps off still warmer than the room', () => {
    const s = full();
    const g = s.critters[0].genome;
    const torch = lightTorch(s);
    // (The candle beside it set aside: only the torch.)
    setState(thing(s, 'candle'), 'out');
    thing(s, 'candle').byFire = true;
    expect(torch.on).toBe(-5);
    const under = airAt(s, g, torch.x, 0);
    expect(under).toBeGreaterThan(0.72);
    expect(under).toBeLessThan(0.78);
    expect(airAt(s, g, torch.x - 40, 0)).toBeGreaterThan(g.heat.roomAir + 0.03);
    expect(airAt(s, g, torch.x + 40, 0)).toBeGreaterThan(g.heat.roomAir + 0.03);
    expect(airAt(s, g, torch.x + 50, 0)).toBeLessThan(g.heat.roomAir + 0.02);
  });

  it('the lit candle warms less than the torch, over a shorter stretch', () => {
    const g = defaultGenome();
    expect(g.heat.candleHeat).toBeLessThan(g.heat.torchHeat);
    expect(g.heat.candleRange).toBeLessThan(g.heat.torchRange);
    const s = full();
    const candle = thing(s, 'candle');
    setState(candle, 'lit');
    expect(airAt(s, g, candle.x, 0)).toBeCloseTo(g.heat.roomAir + g.heat.candleHeat, 6);
    expect(airAt(s, g, candle.x + g.heat.candleRange, 0)).toBe(g.heat.roomAir);
  });

  it('a cold critter (0.2) is back in the band within 2 minutes by the lit torch or asleep on the bed; away from warmth, slowly', () => {
    const s = full();
    const torch = lightTorch(s);
    expect(backFromCold(s, torch.x)).toBeLessThan(120);
    const s2 = full();
    const bed = thing(s2, 'bed');
    expect(backFromCold(s2, bed.x, true)).toBeLessThan(120);
    expect(onBed(s2, s2.critters[0])).toBe(true);
    // (Away from every warm thing, the plain drift: about 9 minutes from its body alone.)
    const s3 = full();
    const away = backFromCold(s3, 122);
    expect(away).toBeGreaterThan(200);
    expect(away).toBeLessThan(600);
    expect(warmedBy(s3, s3.critters[0])).toBe(0);
    // (And the candle helps, less than the torch.)
    const s4 = full();
    setState(thing(s4, 'candle'), 'lit');
    const byCandle = backFromCold(s4, thing(s4, 'candle').x + 4);
    const s5 = full();
    expect(byCandle).toBeGreaterThan(backFromCold(s5, lightTorch(s5).x));
    expect(byCandle).toBeLessThan(away);
  });

  it('a warm thing only takes the chill off: past the middle it warms at the plain pace, as before', () => {
    const s = full();
    const torch = lightTorch(s);
    const me = s.critters[0];
    const g = me.genome;
    me.pet.x = torch.x;
    me.pet.temp = 0.2;
    for (let t = 0; t < ticks(240); t++) tickBodyHeat(s, me);
    // (It slows as it nears the middle, as the plain drift does near the air.)
    expect(me.pet.temp).toBeGreaterThan(MIDDLE - 0.03);
    me.pet.temp = MIDDLE;
    const at = me.pet.temp;
    for (let t = 0; t < ticks(60); t++) tickBodyHeat(s, me);
    expect(me.pet.temp - at).toBeLessThanOrEqual(g.heat.bodyPerSec * 60 + 1e-9);
    // (Awake by the bed, its own small heat; lying on it, the blanket.)
    const s2 = full();
    const c = s2.critters[0];
    c.pet.x = thing(s2, 'bed').x;
    const awake = warmedBy(s2, c);
    c.pet.asleep = true;
    c.pet.action = VERBS.indexOf('sleep');
    c.pet.phase = 'act';
    expect(warmedBy(s2, c)).toBeGreaterThan(awake);
    expect(warmedBy(s2, c)).toBe(1);
  });
});

describe('light makes the room more visible (Rob: lit torch, candle and lamp)', () => {
  it('each light that is on widens how far every critter sees from the floor: the torch the most, the lamp next, the candle least; all three, the whole room', () => {
    const g = defaultGenome();
    const s = full();
    const me = s.critters[0];
    const span = livedSpan(s);
    expect(sightShareNow(s, me)).toBe(g.brain.sightShare);
    expect(g.heat.torchSight).toBeGreaterThan(g.world.lampSight);
    expect(g.world.lampSight).toBeGreaterThan(g.world.candleSight);
    setState(thing(s, 'candle'), 'lit');
    expect(sightShareNow(s, me)).toBeCloseTo(g.brain.sightShare + g.world.candleSight, 9);
    setState(thing(s, 'lamp'), 'on');
    setState(thing(s, 'torch'), 'lit');
    expect(sightShareNow(s, me)).toBe(1);
    me.pet.x = 10;
    expect(inSight(s, me, 10 + span)).toBe(true);
    // (A light in a critter's paws, or out of the room, counts for nothing.)
    setState(thing(s, 'torch'), 'out');
    setState(thing(s, 'lamp'), 'off');
    thing(s, 'candle').present = false;
    expect(sightShareNow(s, me)).toBe(g.brain.sightShare);
  });

  it('a tap on a thing past the dark room\'s sight points at it once the torch is lit', () => {
    const s = full();
    const me = s.critters[0];
    const fountain = thing(s, 'fountain');
    me.pet.x = fountain.x - 150;
    const tap = (): SimEvent[] => step(s, [{ type: 'point', cls: fountain.cls }]);
    expect(tap().some((e) => e.type === 'unseen')).toBe(true);
    lightTorch(s);
    me.pet.x = fountain.x - 150;
    expect(tap().some((e) => e.type === 'unseen')).toBe(false);
    expect(me.brain.pointed[fountain.cls]).toBeGreaterThan(0);
  });

  it('hearing stays as it was: the lights don\'t carry the music further', () => {
    const s = full();
    const me = s.critters[0];
    const box = thing(s, 'jambox');
    me.pet.x = box.x - 150;
    expect(inEarshot(s, me, box.x)).toBe(false);
    setState(thing(s, 'lamp'), 'on');
    setState(thing(s, 'torch'), 'lit');
    expect(inSight(s, me, box.x)).toBe(true);
    expect(inEarshot(s, me, box.x)).toBe(false);
    me.pet.x = box.x - 100;
    expect(inEarshot(s, me, box.x)).toBe(true);
  });

  // (After landing, 11/22: a check that taught verbs with the torch lit learned none, every word "hot". The check had
  // moved the torch over the cauldron just before; lit, the torch widens sight, so the critter saw it put down, and a
  // thing put down in its sight is shown, like pointing at it. The word after was about the torch, as the rule says.
  // A few seconds later, with the showing faded, it learns the verb as before: 47 of 55 against 43 before the pass.)
  it('the lit torch, put over the cauldron where it can see, is shown to it; once that fades, a word said without a tap is about what it is doing', () => {
    let learned = 0;
    for (const verb of ['eat', 'jump', 'push'] as const) {
      for (let seed = 1; seed <= 10; seed++) {
        const s = full(seed);
        run(s, ticks(5));
        const torch = lightTorch(s);
        run(s, 2);
        step(s, [{ type: 'move', id: torch.id, x: s.wallSpots![1], onto: -6 }]);
        expect(s.critters[0].brain.shown[torch.cls]).toBeGreaterThan(0.9);
        run(s, ticks(30));
        if (teachVerbByPat(s, verb, `${verb}word`).learned) learned++;
      }
    }
    // (TP: ten seeds, not two, as the torch you move no longer draws its eye and two no longer told enough. Over 100 seeds
    // in this old layout: 261 of 300 here, 270 on main before; over 160 in today's room 462 of 480, 463 before.)
    expect(learned).toBeGreaterThanOrEqual(21);
  });
});

describe('the cauldron stays warm a while (Rob: "things warmed by the torch should not immediately be cold")', () => {
  it('it heats to full in about 30 s by the lit torch, and once the torch goes it stays hot about 5 minutes, then goes tepid (HC); its soup, its heat and its trait follow', () => {
    const s = full();
    const pot = thing(s, 'cauldron');
    const bowl = thing(s, 'soup');
    const g = s.critters[0].genome;
    expect(cauldronWarmth(pot)).toBe(0.5);
    expect(traitOf(s, pot)).toBe(-1);
    const torch = lightTorch(s);
    step(s, [{ type: 'move', id: torch.id, x: s.wallSpots![1], onto: -6 }]);
    expect(runUntil(s, () => cauldronWarmth(pot) >= 1, ticks(31))).toBe(true);
    expect(s.tick / TICK_HZ).toBeGreaterThan(28);
    expect(traitOf(s, pot)).toBe(HOT);
    const hotAir = airAt(s, g, pot.x, 0, torch.id);
    // The torch goes. (GF, Rob 11/29: its fire burns on by itself now; put out, as a pour or the fan would, the pot is
    // still hot.)
    step(s, [{ type: 'move', id: torch.id, x: 60 }]);
    run(s, 2);
    expect(pot.state).toBe('lit');
    putOutCauldron(s, pot, 'doused', []);
    run(s, 2);
    expect(pot.state).toBe('out');
    expect(traitOf(s, pot)).toBe(HOT);
    run(s, ticks(60));
    expect(cauldronWarmth(pot)).toBeGreaterThan(0.6);
    expect(airAt(s, g, pot.x, 0)).toBeLessThan(hotAir);
    // (GH: with the fire out, only the pot's leftover warmth warms the air, at `potWarmShare` of the fire's.)
    expect(airAt(s, g, pot.x, 0)).toBeGreaterThan(g.heat.roomAir);
    expect(airAt(s, g, pot.x, 0)).toBeLessThanOrEqual(g.heat.roomAir + g.heat.cauldronHeat * g.heat.potWarmShare + 1e-9);
    // Still hot 4 minutes after, and tepid by 6.
    run(s, ticks(180));
    expect(traitOf(s, pot)).toBe(HOT);
    expect(runUntil(s, () => traitOf(s, pot) === -1, ticks(120))).toBe(true);
    // The bowl it fills now: tepid, from a cooling pot.
    // (Put back beside it: in the minutes before, the critter may have nudged it out of the pot's reach.)
    bowl.x = pot.x - 10;
    setState(bowl, 'empty');
    const ev: SimEvent[] = [];
    expect(runUntil(s, () => bowl.state === 'full', ticks(12), ev)).toBe(true);
    expect(bowl.temp!).toBeGreaterThan(g.heat.bandLow);
    expect(bowl.temp!).toBeLessThan(g.heat.bandHigh);
    // Left alone it never goes cold: it settles as warm as the room.
    for (let i = 0; i < 30; i++) run(s, ticks(60));
    expect(traitOf(s, pot)).toBe(-1);
    expect(cauldronSoup(s, pot)).toBeCloseTo(g.heat.roomAir, 2);
  });
});

describe('warm bread (Rob: "let\'s add warm bread")', () => {
  it('a fresh loaf is as warm as the room; by the lit torch it warms (hot to it), and away it cools in a couple of minutes', () => {
    const s = full();
    const loaf = thing(s, 'bread');
    expect(loaf.temp).toBe(MIDDLE);
    expect(traitOf(s, loaf)).toBe(-1);
    const torch = lightTorch(s);
    step(s, [{ type: 'move', id: torch.id, x: loaf.x - 4 }]);
    // (The critter kept at the other end, so it doesn't eat the loaf.)
    const away = (until: () => boolean, sec: number): number => {
      for (let t = 0; t < ticks(sec); t++) {
        s.critters[0].pet.x = 30;
        step(s);
        if (until()) return t / TICK_HZ;
      }
      return Infinity;
    };
    expect(away(() => traitOf(s, loaf) === HOT, 90)).toBeLessThan(90);
    away(() => false, 60);
    step(s, [{ type: 'move', id: torch.id, x: 60 }]);
    const sec = away(() => traitOf(s, loaf) !== HOT, 240);
    expect(sec).toBeGreaterThan(45);
    expect(sec).toBeLessThan(200);
  });

  it('a bite of warm bread is a small comfort and warms its body; tepid, it just fills', () => {
    const s = full();
    const me = s.critters[0];
    const loaf = thing(s, 'bread');
    const plain = affordanceFor(s, me, 'eat', loaf)!;
    loaf.temp = 0.9;
    const warm = affordanceFor(s, me, 'eat', loaf)!;
    expect(warm.note).toBe(BREAD_WARM);
    expect(warm.drives!.distress!).toBeLessThan(plain.drives!.distress!);
    expect(warm.drives!.boredom!).toBeLessThan(0);
    expect(warm.drives!.hunger).toBe(plain.drives!.hunger);
    me.pet.temp = 0.4;
    applyEffect(s, me, 'eat', loaf, warm, []);
    expect(me.pet.temp).toBeCloseTo(0.4 + (0.9 - MIDDLE) * me.genome.heat.foodWarms, 9);
  });

  it('a loaf out of the bread box is fresh, at the room\'s warmth', () => {
    const s = full();
    const loaf = thing(s, 'bread');
    loaf.temp = 0.9;
    loaf.present = false;
    step(s, [{ type: 'toggle', id: thing(s, 'breadbox').id }]);
    expect(loaf.present).toBe(true);
    expect(loaf.temp).toBe(s.critters[0].genome.heat.roomAir);
  });
});

describe('the teaching report (Rob: can my teaching be assessed?)', () => {
  it('each word it knows, what it means, how sure, and how fast it learned it against the test critters', () => {
    const s = full(3);
    run(s, ticks(5));
    teachNoun(s, 'ball', 'ball');
    const pushed = teachVerbByPat(s, 'push', 'push');
    const r = teachingReport(s, s.critters[0]);
    const ball = r.words.find((w) => w.word === 'ball')!;
    expect(ball.kind).toBe('noun');
    expect(ball.name).toBe('ball');
    expect(ball.goes).toBeGreaterThanOrEqual(1);
    expect(ball.sure).toBeGreaterThanOrEqual(s.critters[0].genome.lang.knownThreshold);
    expect(ball.norm).toBe(NORMS.noun.text);
    if (pushed.learned) {
      const push = r.words.find((w) => w.word === 'push')!;
      expect(push.kind).toBe('verb');
      // (From the first time it heard the word; the scripted teacher counts from when it started typing.)
      expect(Math.abs(push.sec! - pushed.seconds)).toBeLessThan(3);
      expect(['faster', 'as fast', 'a little slower', 'slower']).toContain(push.pace);
    }
    expect(r.counted).toBe(r.words.length);
  });

  it('counts what it was told: a known action said, then done within 10 s, or not', () => {
    for (const seed of [1, 2, 3]) {
      const s = full(seed);
      run(s, ticks(5));
      if (!teachVerbByPat(s, 'jump', 'jump').learned) continue;
      const me = s.critters[0];
      me.pet.obeyed = [];
      step(s, [{ type: 'say', text: 'jump' }]);
      expect(me.pet.told.verb).toBe(VERBS.indexOf('jump'));
      run(s, ticks(11));
      expect(me.pet.obeyed.length + (me.pet.told.verb >= 0 ? 1 : 0)).toBe(1);
      const r = teachingReport(s, me);
      expect(r.obeyed.told).toBe(1);
      expect(r.obeyed.did).toBe(me.pet.obeyed[0] ?? 0);
      return;
    }
    throw new Error('none of seeds 1 to 3 learned "jump"');
  });

  it('a word it was corrected on is listed as wrong or unsure, and so is one still being learned', () => {
    const s = full(2);
    run(s, ticks(5));
    teachNameByTap(s, 'mo');
    step(s, [{ type: 'say', text: 'blorp' }]);
    const r = teachingReport(s, s.critters[0]);
    expect(r.unsure.some((w) => w.word === 'blorp' && w.why === 'learning')).toBe(true);
    const name = r.words.find((w) => w.kind === 'who');
    expect(name?.word).toBe('mo');
    const w = s.critters[0].lang.words.find((x) => x.text === 'mo')!;
    w.doubtUntil = s.tick + 100;
    expect(teachingReport(s, s.critters[0]).unsure.some((u) => u.word === 'mo' && u.why === 'corrected')).toBe(true);
  });
});

describe('saves (version 18)', () => {
  it('a cooling cauldron, a warm loaf, commands counted and words timed carry on identically after a reload', () => {
    const s = full(4);
    run(s, ticks(5));
    teachNoun(s, 'ball', 'ball');
    teachVerbByPat(s, 'jump', 'jump');
    step(s, [{ type: 'say', text: 'jump' }]);
    const torch = lightTorch(s);
    step(s, [{ type: 'move', id: torch.id, x: s.wallSpots![1], onto: -6 }]);
    run(s, ticks(20));
    step(s, [{ type: 'move', id: torch.id, x: thing(s, 'bread').x - 4 }]);
    const pot = thing(s, 'cauldron');
    // (GF: its fire burns on without the torch; put out, as a pour would, it cools.)
    putOutCauldron(s, pot, 'doused', []);
    run(s, ticks(30));
    expect(pot.state).toBe('out');
    expect(pot.warmth!).toBeGreaterThan(0.2);
    expect(thing(s, 'bread').temp!).toBeGreaterThan(MIDDLE);
    const json = serialize(s);
    expect(JSON.parse(json).version).toBe(20);
    for (let k = 0; k < 3; k++) {
      const copy = deserialize(serialize(s));
      for (let i = 0; i < ticks(20); i++) expect(step(copy)).toEqual(step(s));
      expect(serialize(copy)).toBe(serialize(s));
    }
  });

  it('Rob\'s version 17 saves load and carry on: the cauldron as warm as its fire, the loaf as the room, nothing counted yet, today\'s torch', () => {
    for (const lit of [false, true]) {
      const s = full(5);
      run(s, ticks(5));
      teachNoun(s, 'ball', 'ball');
      if (lit) {
        const torch = lightTorch(s);
        step(s, [{ type: 'move', id: torch.id, x: s.wallSpots![1], onto: -6 }]);
        run(s, 2);
      }
      const old = JSON.parse(asVersion17Save(s));
      // (As a version 17 build saved it: its genome had the torch's and the candle's old reach.)
      for (const c of old.critters) Object.assign(c.genome.heat, { torchHeat: 0.6, torchRange: 40, candleHeat: 0.15, candleRange: 12 });
      const { state, notes } = deserializeWithNotes(JSON.stringify(old));
      expect(state.version).toBe(20);
      // (H3's new things: the spare loaves, the spare fruit and the fan bot.)
      expect(notes.addedThings.sort()).toEqual(['bread', 'fan', 'flower', 'fruit', 'leaf']);
      expect(thing(state, 'cauldron').warmth).toBe(lit ? 1 : 0.5);
      expect(thing(state, 'bread').temp).toBe(MIDDLE);
      const me = state.critters[0];
      expect(me.pet.told).toEqual({ verb: -1, at: -1 });
      expect(me.pet.obeyed).toEqual([]);
      expect(me.lang.words.find((w) => w.text === 'ball')!.learnedIn).toBeUndefined();
      expect(teachingReport(state, me).words.find((w) => w.word === 'ball')!.pace).toBe('not counted');
      const g = defaultGenome().heat;
      expect([me.genome.heat.torchHeat, me.genome.heat.torchRange, me.genome.heat.candleHeat, me.genome.heat.candleRange]).toEqual([g.torchHeat, g.torchRange, g.candleHeat, g.candleRange]);
      expect(me.genome.heat.warmPerSec).toBe(g.warmPerSec);
      // It carries on, and saves and loads again.
      run(state, ticks(60));
      expect(deserialize(serialize(state)).version).toBe(20);
    }
  });

  it('refuses a save with a warmth on anything but the cauldron, out of range, or a bad count', () => {
    const s = full();
    run(s, ticks(2));
    const bad = (edit: (o: SimState) => void): void => {
      const copy = JSON.parse(serialize(s)) as SimState;
      edit(copy);
      expect(() => deserialize(JSON.stringify(copy))).toThrow();
    };
    expect(() => deserialize(serialize(s))).not.toThrow();
    bad((o) => (o.objects.find((t) => t.kind === 'ball')!.warmth = 0.5));
    bad((o) => (o.objects.find((t) => t.kind === 'cauldron')!.warmth = 1.5));
    bad((o) => (o.objects.find((t) => t.kind === 'bread')!.temp = -0.1));
    bad((o) => (o.critters[0].pet.obeyed = [1, 2]));
    bad((o) => (o.critters[0].pet.told = { verb: 99, at: 0 }));
    bad((o) => {
      o.critters[0].lang.words.push({ ...JSON.parse(JSON.stringify(s.critters[0].lang.words[0] ?? {})), text: 'x', noun: new Array(o.critters[0].brain.pointed.length).fill(0), learnedIn: { goes: -1, sec: 0 } });
    });
  });
});
