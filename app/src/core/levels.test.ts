// R1, a bigger room with levels (11/21): a place is a spot along the room and a level. One test (or a few) for each of
// "R1 is done when" in research/critters-temperature-time.md. `npm run measure -- r1` measures the rest.

import { describe, expect, it } from 'vitest';
import { beginAction } from './action.ts';
import { defaultGenome } from './genome.ts';
import { addCritter, asOneCritterSave, canDo, createSim, deserialize, deserializeWithNotes, inSight, roomWidth, serialize, step, visibility } from './sim.ts';
import { groundAt, heightOf, ladderReaches, surfaceOf } from './room.ts';
import { noDeath, ticks, preH3Layout } from './testkit.ts';
import type { Critter, SimEvent, SimState, VerbName } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';
import { FLOOR, HIGH_SHELF, LADDER, LOW_SHELF, PIECES, PIECE_DEFS, PLATFORM_HEIGHT, ROOMS } from './world.ts';

const PAIN = DRIVES.indexOf('pain');
const FEAR = DRIVES.indexOf('fear');
const TOUCH: VerbName[] = ['push', 'hit', 'eat', 'grab', 'carry', 'throw'];

// (Laid out as before H3, for the tests of how levels work; the layout tests use the room as it is.)
function full(seed = 1): SimState {
  return preH3Layout(createSim(seed, noDeath(), 'full'));
}

function thing(s: SimState, kind: string) {
  return s.objects.find((o) => o.kind === kind)!;
}

/** Start it doing this to that, the way a decision would (walking over first if it has to). */
function start(s: SimState, me: Critter, cls: string, verb: VerbName, ev: SimEvent[] = []): void {
  me.pet.attention = CLASSES.indexOf(cls as (typeof CLASSES)[number]);
  me.pet.action = VERBS.indexOf(verb);
  me.brain.redecideAt = -1;
  beginAction(s, me, ev);
}

/** Run until the condition holds, at most this many seconds, keeping it from choosing anything else meanwhile. */
function runFor(s: SimState, me: Critter, sec: number, until: () => boolean, ev: SimEvent[] = []): boolean {
  for (let t = 0; t < ticks(sec); t++) {
    if (me.brain.redecideAt >= 0 && !until()) me.brain.redecideAt = s.tick + ticks(30);
    for (const e of step(s)) ev.push(e);
    if (until()) return true;
  }
  return false;
}

/** A save as C1a's build (version 14) wrote it: no structure, no levels. */
function asVersion14(s: SimState): string {
  const copy = JSON.parse(serialize(s)) as Record<string, unknown> & SimState;
  delete (copy as Partial<SimState>).structure;
  for (const c of copy.critters) {
    delete (c.pet as Partial<Critter['pet']>).up;
    delete (c.pet as Partial<Critter['pet']>).ladder;
  }
  (copy as { version: number }).version = 14;
  return JSON.stringify(copy);
}

describe('R1: every place is a spot along the room and a level', () => {
  it('things and critters each have one; the platform is one kind of high surface, the shelves others', () => {
    const s = full();
    for (const o of s.objects) expect(Number.isInteger(o.on)).toBe(true);
    expect(s.critters[0].pet.perch).toBe(FLOOR);
    expect(s.critters[0].pet.up).toBe(0);
    const platform = thing(s, 'platform');
    expect(surfaceOf(s, platform.id)?.height).toBeCloseTo(PLATFORM_HEIGHT, 9);
    expect(surfaceOf(s, HIGH_SHELF)?.height).toBe(PIECE_DEFS.highShelf.height);
    expect(surfaceOf(s, LOW_SHELF)?.height).toBe(PIECE_DEFS.lowShelf.height);
    // A thing put on each is at that level, and how high it sits follows.
    const ball = thing(s, 'ball');
    for (const onto of [platform.id, HIGH_SHELF, LOW_SHELF]) {
      step(s, [{ type: 'move', id: ball.id, x: surfaceOf(s, onto)!.mid, onto }]);
      expect(ball.on).toBe(onto);
      expect(heightOf(s, ball)).toBeCloseTo(surfaceOf(s, onto)!.height, 9);
    }
  });

  it('the classic room has no structure, and nothing in it is ever off the floor', () => {
    const s = createSim(3);
    expect(s.structure).toBeUndefined();
    expect(serialize(s)).not.toContain('structure');
    for (let t = 0; t < ticks(120); t++) step(s);
    expect(s.critters[0].pet.perch).toBe(FLOOR);
    expect(s.critters[0].pet.up).toBe(0);
    expect(s.objects.every((o) => o.on === FLOOR)).toBe(true);
    // A command for a piece does nothing there.
    expect(step(s, [{ type: 'piece', piece: 'ladder', x: 50 }]).some((e) => e.type === 'pieceMoved')).toBe(false);
  });
});

describe('R1: the full room is wider, with a stoop, a ladder, two shelves and two wall spots', () => {
  it('is 340 wide, with the stoop, the ladder at the high shelf, the low shelf and two wall spots (H3 laid it out in Rob\'s areas: h3.test.ts)', () => {
    const s = createSim(1, noDeath(), 'full');
    expect(roomWidth(s)).toBe(340);
    expect(s.structure).toEqual(ROOMS.full.structure);
    for (const k of PIECES) expect(s.structure![k]).toBeGreaterThan(0);
    expect(ROOMS.full.wallSpots).toHaveLength(2);
    expect(ladderReaches(s)).toBe(true);
    // Room for two: a second critter comes in, and there is floor to spare.
    expect(addCritter(s)).not.toBeNull();
  });
});

describe('R1: it walks up the stoop, and climbs the ladder', () => {
  it('walks onto the stoop without climbing: it stands a little higher, still on the floor', () => {
    const s = full(2);
    const me = s.critters[0];
    const ball = thing(s, 'ball');
    step(s, [{ type: 'move', id: ball.id, x: s.structure!.stoop + 6 }]);
    me.pet.x = 238;
    const ev: SimEvent[] = [];
    start(s, me, 'ball', 'come', ev);
    expect(runFor(s, me, 10, () => me.pet.up > 0, ev)).toBe(true);
    expect(me.pet.perch).toBe(FLOOR);
    expect(me.pet.up).toBe(groundAt(s, me.pet.x));
    expect(me.pet.up).toBe(PIECE_DEFS.stoop.height);
    expect(ev.some((e) => e.type === 'climbed')).toBe(false);
  });

  it('climbs the ladder to the high shelf for a thing up there, and eats it there', () => {
    const s = full(4);
    const me = s.critters[0];
    const soup = thing(s, 'soup');
    step(s, [{ type: 'move', id: soup.id, x: s.structure!.highShelf + 5, onto: HIGH_SHELF }]);
    me.pet.x = 280;
    const ev: SimEvent[] = [];
    start(s, me, 'soup', 'eat', ev);
    expect(runFor(s, me, 10, () => me.pet.perch === LADDER, ev)).toBe(true);
    // On the ladder it rises, and its action waits.
    const up = me.pet.up;
    step(s);
    expect(me.pet.up).toBeGreaterThan(up);
    expect(runFor(s, me, 10, () => me.pet.perch === HIGH_SHELF, ev)).toBe(true);
    expect(ev.some((e) => e.type === 'climbed' && e.up)).toBe(true);
    expect(me.pet.up).toBe(PIECE_DEFS.highShelf.height);
    expect(runFor(s, me, 10, () => soup.state === 'empty', ev)).toBe(true);
    // And it comes down by the ladder.
    start(s, me, 'soup', 'descend', ev);
    expect(runFor(s, me, 15, () => me.pet.perch === FLOOR, ev)).toBe(true);
    expect(ev.some((e) => e.type === 'climbed' && !e.up)).toBe(true);
    expect(ev.some((e) => e.type === 'fell')).toBe(false);
  });

  it('a thing on the low shelf is in reach from the floor', () => {
    const s = full(5);
    const me = s.critters[0];
    const soup = thing(s, 'soup');
    step(s, [{ type: 'move', id: soup.id, x: s.structure!.lowShelf, onto: LOW_SHELF }]);
    me.pet.x = 270;
    me.pet.attention = soup.cls;
    expect(canDo(s, me, VERBS.indexOf('eat'))).toBe(true);
    const ev: SimEvent[] = [];
    start(s, me, 'soup', 'eat', ev);
    expect(runFor(s, me, 10, () => soup.state === 'empty', ev)).toBe(true);
    expect(me.pet.perch).toBe(FLOOR);
  });
});

describe('R1: up high it sees further, and it can fall', () => {
  it('sees the whole room from the high shelf, as from the platform', () => {
    const s = full(6);
    const me = s.critters[0];
    const bed = thing(s, 'bed');
    me.pet.x = 322;
    expect(inSight(s, me, bed.x)).toBe(false);
    const low = visibility(s, me, bed);
    me.pet.perch = HIGH_SHELF;
    expect(inSight(s, me, bed.x)).toBe(true);
    expect(visibility(s, me, bed)).toBeGreaterThan(low);
  });

  it('the room got wider, but it sees no further from the floor', () => {
    const s = full(6);
    const me = s.critters[0];
    me.pet.x = 122;
    expect(inSight(s, me, 122 + 0.5 * 230)).toBe(true);
    expect(inSight(s, me, 122 + 0.5 * 230 + 1)).toBe(false);
  });

  it('taken off the ladder, it falls: a small knock, a little sore and scared', () => {
    const s = full(7);
    const me = s.critters[0];
    const soup = thing(s, 'soup');
    step(s, [{ type: 'move', id: soup.id, x: s.structure!.highShelf, onto: HIGH_SHELF }]);
    me.pet.x = 300;
    const ev: SimEvent[] = [];
    start(s, me, 'soup', 'eat', ev);
    expect(runFor(s, me, 10, () => me.pet.perch === LADDER && me.pet.up > 5, ev)).toBe(true);
    const pain = me.chem.drives[PAIN];
    const fear = me.chem.drives[FEAR];
    const fell = step(s, [{ type: 'piece', piece: 'ladder', x: 200 }]);
    expect(fell.some((e) => e.type === 'fell' && e.from === 'ladder')).toBe(true);
    expect(me.pet.perch).toBe(FLOOR);
    expect(me.pet.up).toBe(0);
    const g = defaultGenome().world;
    expect(me.chem.drives[PAIN] - pain).toBeGreaterThan(g.knockHurt * 0.8);
    expect(me.chem.drives[PAIN] - pain).toBeLessThan(g.knockHurt * 1.2);
    expect(me.chem.drives[FEAR] - fear).toBeGreaterThan(g.knockScare * 0.8);
    expect(me.chem.drives[FEAR] - fear).toBeLessThan(g.knockScare * 1.2);
  });

  it('up on the high shelf with the ladder gone, it can only hop down, and that is a knock', () => {
    const s = full(8);
    const me = s.critters[0];
    me.pet.perch = HIGH_SHELF;
    me.pet.x = 322;
    step(s, [{ type: 'piece', piece: 'ladder', x: 200 }]);
    const ev: SimEvent[] = [];
    start(s, me, 'ball', 'descend', ev);
    expect(runFor(s, me, 5, () => me.pet.perch === FLOOR, ev)).toBe(true);
    expect(ev.some((e) => e.type === 'fell' && e.from === 'high shelf')).toBe(true);
    expect(ev.some((e) => e.type === 'climbed')).toBe(false);
    expect(me.pet.up).toBe(0);
  });

  it('may fall off the high shelf by itself, by its edge (FL), as off the platform', () => {
    let falls = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = full(seed);
      const me = s.critters[0];
      for (let t = 0; t < ticks(120); t++) {
        if (me.pet.perch === FLOOR && me.pet.ladder === 0) {
          me.pet.perch = HIGH_SHELF;
        }
        // (FL: kept by its end, the only place it can fall.)
        if (me.pet.perch === HIGH_SHELF) me.pet.x = 322 + PIECE_DEFS.highShelf.half - 1;
        for (const e of step(s)) if (e.type === 'fell' && e.from === 'high shelf') falls++;
      }
    }
    expect(falls).toBeGreaterThan(0);
  });
});

describe('R1: a thing on the high shelf is out of reach without the ladder', () => {
  it('no touching it from the floor while the ladder stands elsewhere; looking is fine', () => {
    const s = full(9);
    const me = s.critters[0];
    const candle = thing(s, 'candle');
    step(s, [
      { type: 'move', id: candle.id, x: s.structure!.highShelf, onto: HIGH_SHELF },
      { type: 'piece', piece: 'ladder', x: 240 },
    ]);
    me.pet.x = s.structure!.highShelf;
    me.pet.attention = candle.cls;
    for (const v of TOUCH) expect(canDo(s, me, VERBS.indexOf(v)), v).toBe(false);
    expect(canDo(s, me, VERBS.indexOf('look'))).toBe(true);
    // With the ladder back, it can (it climbs to it).
    step(s, [{ type: 'piece', piece: 'ladder', x: s.structure!.highShelf - PIECE_DEFS.highShelf.half - 2 }]);
    expect(ladderReaches(s)).toBe(true);
    expect(canDo(s, me, VERBS.indexOf('push'))).toBe(true);
    // (Never to sleep up there.)
    expect(canDo(s, me, VERBS.indexOf('sleep'))).toBe(false);
  });

  it('left alone with a lit candle up there and the ladder away, it never touches it (8 newborns, 5 minutes)', () => {
    // (`npm run measure -- r1` runs the done-when check itself: 30 runs of 10 minutes.)
    for (let seed = 1; seed <= 8; seed++) {
      const s = full(seed);
      const candle = thing(s, 'candle');
      step(s, [
        { type: 'move', id: candle.id, x: s.structure!.highShelf, onto: HIGH_SHELF },
        { type: 'piece', piece: 'ladder', x: 240 },
        { type: 'toggle', id: candle.id },
      ]);
      for (let t = 0; t < ticks(300); t++) {
        for (const e of step(s)) {
          if (e.type === 'effect' && (e.target === 'candle' || e.target === 'lit candle')) expect(TOUCH.includes(e.verb), `${seed}: ${e.verb}`).toBe(false);
        }
        expect(s.critters[0].pet.perch).not.toBe(LADDER);
      }
    }
  });
});

describe('R1: Rob can drag the stoop, the ladder and the shelves', () => {
  it('each moves, inside the walls; a shelf takes what is on it along, a critter up there too', () => {
    const s = full(10);
    const me = s.critters[0];
    for (const piece of ['stoop', 'ladder', 'lowShelf', 'highShelf'] as const) {
      const ev = step(s, [{ type: 'piece', piece, x: 260 }]);
      expect(s.structure![piece]).toBe(260);
      expect(ev.some((e) => e.type === 'pieceMoved' && e.piece === piece)).toBe(true);
      step(s, [{ type: 'piece', piece, x: 9999 }]);
      expect(s.structure![piece]).toBe(340 - 5 - PIECE_DEFS[piece].half);
    }
    const ball = thing(s, 'ball');
    step(s, [{ type: 'move', id: ball.id, x: s.structure!.highShelf, onto: HIGH_SHELF }]);
    me.pet.perch = HIGH_SHELF;
    me.pet.x = s.structure!.highShelf;
    me.brain.redecideAt = s.tick + ticks(30);
    step(s, [{ type: 'piece', piece: 'highShelf', x: 250 }]);
    // (Along with it, give or take what the critter did to the ball in that tick.)
    expect(Math.abs(ball.x - 250)).toBeLessThanOrEqual(PIECE_DEFS.highShelf.half);
    expect(ball.on).toBe(HIGH_SHELF);
    expect(Math.abs(me.pet.x - 250)).toBeLessThanOrEqual(PIECE_DEFS.highShelf.half);
    expect(me.pet.perch).toBe(HIGH_SHELF);
    // A thing dragged off the shelf to the floor is on the floor.
    step(s, [{ type: 'move', id: ball.id, x: 100 }]);
    expect(ball.on).toBe(FLOOR);
  });

  it('a ball pushed along a shelf rolls off the end and lands on the floor', () => {
    const s = full(11);
    const ball = thing(s, 'ball');
    step(s, [{ type: 'move', id: ball.id, x: s.structure!.lowShelf, onto: LOW_SHELF }]);
    ball.vx = 30;
    for (let t = 0; t < ticks(3); t++) step(s);
    expect(ball.on).toBe(FLOOR);
  });
});

describe('R1: saves', () => {
  it('a version 14 save loads into H3\'s room: the structure, every thing where the room puts it, and a critter up on something on the floor', () => {
    const s = full(12);
    const me = s.critters[0];
    const platform = thing(s, 'platform');
    const soup = thing(s, 'soup');
    step(s, [{ type: 'move', id: soup.id, x: platform.x, onto: platform.id }]);
    me.pet.perch = platform.id;
    me.pet.x = platform.x;
    me.brain.redecideAt = s.tick + ticks(30);
    const before = JSON.parse(serialize(s)) as SimState;
    const loaded = deserialize(asVersion14(s));
    expect(loaded.version).toBe(20);
    expect(loaded.structure).toEqual(ROOMS.full.structure);
    // (H3, Rob 11/22: an old save is laid out in the new areas, so a critter up on something comes down where it is.)
    expect(loaded.critters[0].pet.perch).toBe(FLOOR);
    // (Standing where it was: on H3's stoop, if that is where it is now.)
    const st = loaded.structure!;
    expect(loaded.critters[0].pet.up).toBe(Math.abs(loaded.critters[0].pet.x - st.stoop) <= PIECE_DEFS.stoop.half ? PIECE_DEFS.stoop.height : 0);
    expect(loaded.critters[0].pet.ladder).toBe(0);
    expect(loaded.critters[0].pet.x).toBe(before.critters[0].pet.x);
    for (const o of loaded.objects) {
      const home = ROOMS.full.things.find((r) => r.kind === o.kind)!;
      if (o.kind === 'hand') continue;
      expect([o.kind, o.x, o.on]).toEqual([o.kind, home.x, home.on ?? FLOOR]);
    }
    // A one-critter save (version 13) too, and a classic room.
    expect(deserialize(JSON.stringify(asOneCritterSave(full(13)))).structure).toEqual(ROOMS.full.structure);
    expect(deserialize(JSON.stringify(asOneCritterSave(createSim(13)))).structure).toBeUndefined();
  });

  it('a critter saved on the ladder or the high shelf loads as it was, and carries on the same', () => {
    const s = full(14);
    const me = s.critters[0];
    const soup = thing(s, 'soup');
    step(s, [{ type: 'move', id: soup.id, x: s.structure!.highShelf, onto: HIGH_SHELF }]);
    me.pet.x = 300;
    start(s, me, 'soup', 'eat');
    expect(runFor(s, me, 10, () => me.pet.perch === LADDER)).toBe(true);
    const copy = deserialize(serialize(s));
    for (let t = 0; t < ticks(60); t++) {
      step(s);
      step(copy);
    }
    expect(serialize(copy)).toBe(serialize(s));
  });

  it('refuses a save that is in two places at once', () => {
    const s = full(15);
    const bad1 = JSON.parse(serialize(s));
    bad1.critters[0].pet.perch = LADDER;
    expect(() => deserialize(JSON.stringify(bad1))).toThrow();
    const bad2 = JSON.parse(serialize(s));
    bad2.critters[0].pet.perch = LOW_SHELF;
    expect(() => deserialize(JSON.stringify(bad2))).toThrow();
    const classic = JSON.parse(serialize(createSim(15)));
    classic.objects[0].on = HIGH_SHELF;
    expect(() => deserialize(JSON.stringify(classic))).toThrow();
    expect(deserializeWithNotes(serialize(s)).state.version).toBe(20);
  });
});

describe('R1 review (11/21): states the game reached that its own save refused', () => {
  it('up high, it can push or eat a thing up there, but never pick up or carry one that can’t be carried', () => {
    const s = full(3);
    const me = s.critters[0];
    const soup = thing(s, 'soup');
    step(s, [{ type: 'move', id: soup.id, x: s.structure!.highShelf, onto: HIGH_SHELF }]);
    me.pet.perch = HIGH_SHELF;
    me.pet.x = s.structure!.highShelf;
    me.pet.attention = soup.cls;
    expect(canDo(s, me, VERBS.indexOf('eat'))).toBe(true);
    for (const v of ['grab', 'carry', 'throw'] as VerbName[]) expect(canDo(s, me, VERBS.indexOf(v)), v).toBe(false);
    // Over 10 minutes with the soup up there and the ladder in place, it never holds it, and every save loads.
    // (Before the fix, 9 of 30 seeds picked it up and wrote a save the game refused.)
    for (const seed of [1, 2, 3]) {
      const r = full(seed);
      const bowl = thing(r, 'soup');
      step(r, [{ type: 'move', id: bowl.id, x: r.structure!.highShelf, onto: HIGH_SHELF }]);
      for (let t = 0; t < ticks(600); t++) {
        step(r);
        expect(r.critters[0].pet.holding).not.toBe(bowl.id);
        if (t % ticks(30) === 0) expect(() => deserialize(serialize(r))).not.toThrow();
      }
    }
  }, 120_000);

  it('it never falls asleep off the floor, and a save that has it so is put right (it wakes) rather than refused', () => {
    const s = full(4);
    const me = s.critters[0];
    const doll = thing(s, 'doll');
    // It sets off to sleep by the doll; the doll goes up onto the high shelf on the way.
    me.chem.drives[DRIVES.indexOf('tiredness')] = 0.95;
    start(s, me, 'doll', 'sleep');
    step(s, [{ type: 'move', id: doll.id, x: s.structure!.highShelf, onto: HIGH_SHELF }]);
    for (let t = 0; t < ticks(60); t++) {
      step(s);
      expect(me.pet.asleep && me.pet.perch !== FLOOR).toBe(false);
    }
    // A save from before the fix, asleep on the high shelf, loads awake.
    const o = JSON.parse(serialize(s));
    o.critters[0].pet.perch = HIGH_SHELF;
    o.critters[0].pet.asleep = true;
    o.critters[0].pet.action = VERBS.indexOf('sleep');
    expect(deserialize(JSON.stringify(o)).critters[0].pet.asleep).toBe(false);
  });
});
