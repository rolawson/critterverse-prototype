// H2a, food and water from somewhere, and sickness defined once (11/21). One test (or a few) for each of "H2a is done
// when" in the brief: the bread box and its one loaf, the loaf's three bites, the word for the apple carrying over, old
// saves, the fountain, the basket, no returning apple in the full room (X3), and the sickness definitions (SK1, SK2,
// SK5). `npm run measure -- h2` measures the rest (B4's question, one loaf and two critters, the fountain watched,
// teaching time, harshness).

import { describe, expect, it } from 'vitest';
import { defaultGenome, type Genome } from './genome.ts';
import { addCritter, createSim, deserializeWithNotes, run, serialize, step } from './sim.ts';
import { FEVER, internalSicknesses, sicknessLine, sicknesses } from './sickness.ts';
import { knows, teachNoun, ticks } from './testkit.ts';
import { FOUNTAIN_SOUND } from './things/fountain.ts';
import type { ClassName, Critter, DriveName, SimEvent, SimState, VerbName } from './types.ts';
import { CLASSES, DRIVES, VERBS, currentLayout } from './types.ts';
import { upgradeLayout } from './upgrade.ts';
import { LOW_SHELF, ROOMS, sensesOf } from './world.ts';

const D = (n: DriveName): number => DRIVES.indexOf(n);
const C = (n: ClassName): number => CLASSES.indexOf(n);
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

/** Walk over (from right beside it) and do it once to the thing; the events. */
function oneGo(s: SimState, me: Critter, kind: string, verb: VerbName): SimEvent[] {
  const o = thing(s, kind);
  me.pet.x = o.x - 3;
  me.pet.attention = o.cls;
  me.pet.previousAction = me.pet.action;
  me.pet.action = VERBS.indexOf(verb);
  me.brain.redecideAt = -1;
  me.pet.phase = 'approach';
  me.pet.phaseTicks = 0;
  me.pet.effectDone = false;
  me.pet.actionStartedAt = s.tick;
  me.pet.asleep = false;
  const ev: SimEvent[] = [];
  for (let i = 0; i < ticks(20); i++) {
    const out = step(s);
    ev.push(...out);
    if (out.some((e) => e.type === 'effect' && e.verb === verb && e.who === me.id)) break;
  }
  // (Then stand still, so the next go is the test's.)
  me.pet.action = VERBS.indexOf('wait');
  me.pet.phase = 'act';
  me.pet.effectDone = true;
  me.brain.redecideAt = -1;
  return ev;
}

/** The loaf eaten up, so none is out and the box is ready. */
function noLoaf(s: SimState): void {
  const loaf = thing(s, 'bread');
  for (const c of s.critters) if (c.pet.holding === loaf.id) c.pet.holding = -1;
  loaf.present = false;
  loaf.state = 'whole';
  step(s);
}

/**
 * A save as R1's build wrote it (version 15, the full room): the apple, no bread box, fountain or basket, and (since H1
 * and H2a met on main, 11/21) none of H1 either: no torch or cauldron, no wall spots, no temperatures, no traits.
 */
function asR1Save(s: SimState): string {
  const copy = JSON.parse(serialize(s)) as SimState;
  const NEW_KINDS = ['breadbox', 'fountain', 'basket', 'torch', 'cauldron'];
  const NEW_CLASSES = ['bread box', 'fountain', 'basket', 'torch', 'lit torch', 'cauldron', 'lit cauldron'];
  (copy as { version: number }).version = 15;
  delete copy.wallSpots;
  copy.objects = copy.objects.filter((o) => !NEW_KINDS.includes(o.kind));
  for (const o of copy.objects) {
    delete o.temp;
    delete o.byFire;
    delete o.fillsAt;
  }
  for (const c of copy.critters) {
    delete (c.pet as Partial<Critter['pet']>).temp;
    for (const w of c.lang.words) {
      delete (w as Partial<typeof w>).trait;
      delete (w as Partial<typeof w>).body;
    }
  }
  for (const o of copy.objects) {
    if (o.kind !== 'bread') continue;
    o.kind = 'food';
    o.state = '';
  }
  delete copy.basket;
  delete copy.fountain;
  for (const c of copy.critters) if (c.pet.attention >= 0 && NEW_CLASSES.includes(CLASSES[c.pet.attention])) c.pet.attention = -1;
  const cur = currentLayout();
  const old = { ...cur, classes: cur.classes.filter((x) => !NEW_CLASSES.includes(x)) };
  upgradeLayout(copy, cur, old);
  for (const c of copy.critters) c.genome.brain.instincts = c.genome.brain.instincts.filter((g) => !NEW_CLASSES.some((n) => g.input.endsWith(`:${n}`) || g.output === n));
  (copy as { layout: unknown }).layout = old;
  return JSON.stringify(copy);
}

describe('H2a: the bread box (W2)', () => {
  it('pressed with no loaf out, a loaf comes out beside it, whole; pressed again, it clunks and gives nothing', () => {
    const s = createSim(1, stillGenome(), 'full');
    const box = thing(s, 'breadbox');
    const loaf = thing(s, 'bread');
    expect(loaf.present).toBe(true);
    expect(box.state).toBe('given');
    // (A loaf out already: a clunk.)
    let ev = step(s, [{ type: 'toggle', id: box.id }]);
    expect(ev.some((e) => e.type === 'pressed' && e.by === 'you' && !e.gave)).toBe(true);
    noLoaf(s);
    expect(box.state).toBe('ready');
    ev = step(s, [{ type: 'toggle', id: box.id }]);
    expect(ev.some((e) => e.type === 'pressed' && e.gave)).toBe(true);
    expect(loaf.present).toBe(true);
    expect(loaf.state).toBe('whole');
    expect(loaf.x).toBeCloseTo(box.x + s.critters[0].genome.world.breadOutSide, 6);
    expect(box.state).toBe('given');
    // Only one loaf ever: there is one in the room, and a second press gives nothing.
    ev = step(s, [{ type: 'toggle', id: box.id }]);
    expect(ev.some((e) => e.type === 'pressed' && !e.gave)).toBe(true);
    expect(s.objects.filter((o) => o.kind === 'bread')).toHaveLength(1);
  });

  it('a critter presses it too (push or hit): with no loaf out, a loaf; with one out, a clunk', () => {
    const s = createSim(2, stillGenome(), 'full');
    const me = s.critters[0];
    noLoaf(s);
    let ev = oneGo(s, me, 'breadbox', 'push');
    expect(ev.some((e) => e.type === 'pressed' && e.by === 'it' && e.gave)).toBe(true);
    expect(thing(s, 'bread').present).toBe(true);
    ev = oneGo(s, me, 'breadbox', 'hit');
    expect(ev.some((e) => e.type === 'pressed' && e.by === 'it' && !e.gave)).toBe(true);
  });

  it('a press that once gave a loaf and now clunks is a disappointment (it learns to wait)', () => {
    const s = createSim(3, stillGenome(), 'full');
    const me = s.critters[0];
    noLoaf(s);
    me.chem.drives[D('boredom')] = 0.6;
    oneGo(s, me, 'breadbox', 'push');
    me.chem.drives[D('boredom')] = 0.6;
    const ev = oneGo(s, me, 'breadbox', 'push');
    expect(ev.some((e) => e.type === 'pressed' && !e.gave)).toBe(true);
    expect(ev.some((e) => e.type === 'disappointed' && e.target === 'bread box')).toBe(true);
  });

  it('the loaf in the basket still counts: the box clunks', () => {
    const s = createSim(4, stillGenome(), 'full');
    const loaf = thing(s, 'bread');
    step(s, [{ type: 'basket', id: loaf.id, put: true }]);
    expect(loaf.present).toBe(false);
    const ev = step(s, [{ type: 'toggle', id: thing(s, 'breadbox').id }]);
    expect(ev.some((e) => e.type === 'pressed' && !e.gave)).toBe(true);
    expect(loaf.present).toBe(false);
  });
});

describe('H2a: bread in place of the apple (TE13)', () => {
  it('is three bites, each a third of the apple (0.15 of hunger), each easing tiredness; the last finishes it', () => {
    const g = stillGenome();
    const s = createSim(5, g, 'full');
    const me = s.critters[0];
    const loaf = thing(s, 'bread');
    expect(g.world.breadBiteFill).toBeCloseTo(0.45 / 3, 9);
    for (const [i, after] of (['bitten', 'last bite', 'whole'] as const).entries()) {
      me.chem.drives[D('hunger')] = 0.8;
      me.chem.drives[D('tiredness')] = 0.5;
      oneGo(s, me, 'bread', 'eat');
      expect(me.chem.drives[D('hunger')]).toBeCloseTo(0.8 - g.world.breadBiteFill, 3);
      // (A little else tires it over the go, under 0.001: the walk over.)
      expect(me.chem.drives[D('tiredness')]).toBeCloseTo(0.5 - g.world.breadBiteRest, 2);
      expect(loaf.state).toBe(after);
      expect(loaf.present).toBe(i < 2);
    }
    // Eaten up: the box is ready, and nothing comes back by itself (X3).
    expect(thing(s, 'breadbox').state).toBe('ready');
    run(s, ticks(30));
    expect(loaf.present).toBe(false);
  });

  it('X3: in the full room no food appears from nowhere; the classic room keeps its returning apple', () => {
    expect(ROOMS.full.things.some((t) => t.kind === 'food')).toBe(false);
    expect(ROOMS.classic.things.some((t) => t.kind === 'food')).toBe(true);
    const s = createSim(6, stillGenome(), 'classic');
    const apple = thing(s, 'food');
    s.critters[0].chem.drives[D('hunger')] = 0.8;
    oneGo(s, s.critters[0], 'food', 'eat');
    expect(apple.present).toBe(false);
    run(s, ticks(10));
    expect(apple.present).toBe(true);
  });

  it('is food to it: a word for the apple is a word for the bread', () => {
    const s = createSim(7, undefined, 'full');
    run(s, ticks(5));
    expect(thing(s, 'bread').cls).toBe(C('food'));
    expect(teachNoun(s, 'food', 'apple', { pat: true }).learned).toBe(true);
    expect(knows(s, 'apple', 'noun', 'food')).toBe(true);
    // Every bite left is still 'food' to it.
    for (const st of ['whole', 'bitten', 'last bite']) {
      thing(s, 'bread').state = st;
      step(s);
      expect(thing(s, 'bread').cls).toBe(C('food'));
    }
  });

  it('an R1 save (the apple, no bread box) loads with the loaf in the apple\'s place and the new things added, and carries on', () => {
    const s = createSim(8, undefined, 'full');
    run(s, ticks(20));
    const { state: loaded, notes } = deserializeWithNotes(asR1Save(s));
    // (Brought up to H1's version 16 on the way, with its torch and cauldron.)
    expect(loaded.version).toBe(17);
    expect(notes.breadForApple).toBe(true);
    expect(notes.addedThings.sort()).toEqual(['basket', 'breadbox', 'cauldron', 'fountain', 'torch']);
    expect(loaded.objects.some((o) => o.kind === 'food')).toBe(false);
    const loaf = thing(loaded, 'bread');
    expect(loaf.cls).toBe(C('food'));
    expect(loaf.state).toBe('whole');
    expect(thing(loaded, 'basket').on).toBe(LOW_SHELF);
    expect(thing(loaded, 'breadbox').state).toBe(loaf.present ? 'given' : 'ready');
    expect(thing(loaded, 'torch').on).toBe(-5);
    expect(thing(loaded, 'soup').temp).toBe(0.5);
    run(loaded, ticks(60));
    expect(serialize(loaded)).not.toMatch(/null|NaN|Infinity/);
  });
});

describe('H2a: the fountain (W3)', () => {
  it('fills the empty urn put beside it in about 10 s, from empty to full, and says so', () => {
    const g = stillGenome();
    const s = createSim(9, g, 'full');
    const urn = thing(s, 'urn');
    const fountain = thing(s, 'fountain');
    s.urn.drinks = 0;
    urn.state = 'empty';
    step(s, [{ type: 'move', id: urn.id, x: fountain.x - 8 }]);
    // (Nobody takes it away meanwhile.)
    s.critters[0].pet.x = 20;
    let filledAt = -1;
    const start = s.tick;
    for (let t = 0; t < ticks(20) && filledAt < 0; t++) if (step(s).some((e) => e.type === 'urnFilled')) filledAt = (s.tick - start) / 10;
    expect(filledAt).toBeGreaterThan(g.world.fountainFillSec - 1);
    expect(filledAt).toBeLessThan(g.world.fountainFillSec + 1);
    expect(s.urn.drinks).toBe(g.world.urnDrinks);
    expect(urn.state).toBe('full');
  });

  it("doesn't fill the urn out of its reach, or on another level", () => {
    const s = createSim(10, stillGenome(), 'full');
    const urn = thing(s, 'urn');
    s.urn.drinks = 0;
    urn.state = 'empty';
    s.critters[0].pet.x = 20;
    step(s, [{ type: 'move', id: urn.id, x: thing(s, 'fountain').x - 30 }]);
    run(s, ticks(15));
    expect(s.urn.drinks).toBe(0);
  });

  it('its sound makes it a little sleepy near it, less as it gets used to it, and never keeps it awake', () => {
    const g = stillGenome();
    const s = createSim(11, g, 'full');
    const me = s.critters[0];
    me.pet.x = thing(s, 'fountain').x - 10;
    me.chem.drives[D('tiredness')] = 0.2;
    run(s, ticks(10));
    const first = me.chem.drives[D('tiredness')] - 0.2;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(g.world.fountainDrowsyPerSec * 10 + 1e-6);
    // Used to it after a long while: it barely does anything.
    for (let i = 0; i < 40; i++) run(s, ticks(10));
    expect(me.pet.used[FOUNTAIN_SOUND]).toBeGreaterThan(0);
    const before = me.chem.drives[D('tiredness')];
    run(s, ticks(10));
    expect(me.chem.drives[D('tiredness')] - before).toBeLessThan(first);
    // Its sound keeps it awake nowhere (Rob's default).
    const sound = sensesSoundOf(g);
    expect(sound.keepsAwake).toBe(0);
  });

  it('watching it eases boredom, like the lava lamp, and it moves by itself and makes a sound', () => {
    const g = stillGenome();
    const s = createSim(12, g, 'full');
    const me = s.critters[0];
    me.chem.drives[D('boredom')] = 0.6;
    oneGo(s, me, 'fountain', 'look');
    expect(me.chem.drives[D('boredom')]).toBeLessThan(0.6);
    expect(sensesSoundOf(g).pull).toBeGreaterThan(0);
  });

  it("can't be switched off: it has no button and pressing it does nothing to it", () => {
    const s = createSim(13, stillGenome(), 'full');
    const f = thing(s, 'fountain');
    const before = JSON.stringify(f);
    step(s, [{ type: 'toggle', id: f.id }]);
    expect(JSON.stringify(f)).toBe(before);
  });
});

describe('H2a: the basket (TE12)', () => {
  it('starts on the low shelf, holds a few things, and what is in it is out of sight and reach', () => {
    const g = stillGenome();
    const s = createSim(14, g, 'full');
    const basket = thing(s, 'basket');
    expect(basket.on).toBe(LOW_SHELF);
    const ball = thing(s, 'ball');
    step(s, [{ type: 'basket', id: ball.id, put: true }]);
    expect(ball.present).toBe(false);
    expect(s.basket).toEqual([ball.id]);
    // Out: back in the room where the basket is.
    step(s, [{ type: 'basket', id: ball.id, put: false }]);
    expect(ball.present).toBe(true);
    expect(ball.x).toBe(basket.x);
    expect(ball.on).toBe(LOW_SHELF);
    expect(s.basket).toEqual([]);
  });

  it('refuses a lit candle, the furniture, and more than it holds', () => {
    const g = stillGenome();
    const s = createSim(15, g, 'full');
    const candle = thing(s, 'candle');
    step(s, [{ type: 'toggle', id: candle.id }]);
    expect(candle.state).toBe('lit');
    step(s, [{ type: 'basket', id: candle.id, put: true }]);
    expect(candle.present).toBe(true);
    step(s, [{ type: 'basket', id: thing(s, 'bed').id, put: true }]);
    expect(thing(s, 'bed').present).toBe(true);
    const small = ['ball', 'jack', 'doll', 'urn', 'bread'].map((k) => thing(s, k));
    for (const o of small) step(s, [{ type: 'basket', id: o.id, put: true }]);
    expect(s.basket).toHaveLength(g.world.basketHolds);
    expect(small.filter((o) => o.present)).toHaveLength(small.length - g.world.basketHolds);
  });

  it('a thing it is holding, put in the basket, leaves its paws; the basket and its contents save and load', () => {
    const s = createSim(16, stillGenome(), 'full');
    const doll = thing(s, 'doll');
    s.critters[0].pet.holding = doll.id;
    step(s, [{ type: 'basket', id: doll.id, put: true }]);
    expect(s.critters[0].pet.holding).toBe(-1);
    const { state: loaded } = deserializeWithNotes(serialize(s));
    expect(loaded.basket).toEqual([doll.id]);
    expect(thing(loaded, 'doll').present).toBe(false);
  });
});

describe('H2a: one loaf, two critters', () => {
  it('one loaf between them: when one has eaten it up, a press by either gives the next', () => {
    const s = createSim(17, stillGenome(), 'full');
    addCritter(s);
    const [a, b] = s.critters;
    for (let i = 0; i < 3; i++) {
      a.chem.drives[D('hunger')] = 0.8;
      oneGo(s, a, 'bread', 'eat');
    }
    expect(thing(s, 'bread').present).toBe(false);
    const ev = oneGo(s, b, 'breadbox', 'push');
    expect(ev.some((e) => e.type === 'pressed' && e.gave && e.who === b.id)).toBe(true);
    expect(s.objects.filter((o) => o.kind === 'bread' && o.present)).toHaveLength(1);
  });
});

describe('H2a: sickness defined once (SK1, SK2, SK5)', () => {
  it('every sickness has a name, a kind, a cause, its effects, a look, an end, what helps and whether it spreads', () => {
    const all = sicknesses(defaultGenome());
    for (const x of all) {
      expect(x.name.length).toBeGreaterThan(0);
      expect(['internal', 'external']).toContain(x.kind);
      expect(x.cause).toBeTruthy();
      expect(x.effects.walk).toBeGreaterThan(0);
      expect(x.looks.length).toBeGreaterThan(0);
      expect(x.ends.length).toBeGreaterThan(0);
      expect(x.helps.length).toBeGreaterThan(0);
      // (SK5: nothing spreads yet.)
      expect(x.spreads).toBe(false);
      expect(sicknessLine(x)).toContain(x.name);
    }
  });

  it("the internal ones are today's six low states, one per feeling, read from the genome so they can't drift", () => {
    const g = defaultGenome();
    const internal = internalSicknesses(g);
    expect(internal).toHaveLength(DRIVES.length);
    expect(new Set(internal.map((x) => x.name))).toEqual(new Set(['stupor', 'languor', 'depression', 'anger', 'handicapped', 'trauma']));
    for (const [i, x] of internal.entries()) {
      expect(x.kind).toBe('internal');
      expect(x.cause).toEqual({ feeling: DRIVES[i] });
      const low = g.low.states[DRIVES[i]];
      expect(x.name).toBe(low.name);
      expect(x.effects.walk).toBe(low.walk);
      expect(x.effects.decisionNoise).toBe(low.decisionNoise);
      for (const d of DRIVES) expect(x.effects.builds[d] ?? 0).toBe(low.drives[d] ?? 0);
    }
    // A change to the genome shows in the definition.
    g.low.states.hunger.walk = 0.3;
    expect(internalSicknesses(g)[D('hunger')].effects.walk).toBe(0.3);
  });

  it('fever is the first external one: from overripe fruit (wired since H2b), hotter, sore and tired climbing faster; cold and rest help', () => {
    expect(FEVER.kind).toBe('external');
    expect(FEVER.cause).toEqual({ thing: 'overripe fruit', how: 'eating it', wired: true });
    expect(FEVER.effects.temperature).toBeGreaterThan(0);
    expect(FEVER.effects.climbs.pain).toBeGreaterThan(1);
    expect(FEVER.effects.climbs.tiredness).toBeGreaterThan(1);
    expect(FEVER.helps.join(' ')).toMatch(/cold/);
    expect(FEVER.helps).toContain('rest');
    expect(sicknesses(defaultGenome()).filter((x) => x.kind === 'external')).toEqual([FEVER]);
    expect(FEVER.spreads).toBe(false);
  });
});

/** The fountain's sound, as its senses entry gives it. */
function sensesSoundOf(g: Genome): { pull: number; keepsAwake: number } {
  return sensesOf(C('fountain')).sound!(g);
}
