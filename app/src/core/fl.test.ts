// FL (11/24): falls only near the edge, a short capped scare there, stepping back, the lesson kept to that shelf or
// platform, and the bed breaking a fall.

import { describe, expect, it } from 'vitest';
import { canDo, beginAction } from './action.ts';
import { DEC, decisionInputs } from './brain.ts';
import { defaultGenome } from './genome.ts';
import { knock, tickPerch } from './movement.ts';
import { atEdge, stepBackX, surfaceOf } from './room.ts';
import { deserialize, serialize } from './save.ts';
import { createSim, run, step } from './sim.ts';
import { noDeath, ticks } from './testkit.ts';
import type { Critter, SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, STATES, TICK_HZ, VERBS } from './types.ts';
import { FLOOR, HIGH_SHELF, LADDER, PIECE_DEFS } from './world.ts';

const V = (v: string): number => VERBS.indexOf(v as never);
const D = (d: string): number => DRIVES.indexOf(d as never);
const FEAR = D('fear');
const PAIN = D('pain');
const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;

/** Up on this surface, `fromMiddle` steps from its middle. */
function up(seed: number, on: 'shelf' | 'platform', fromMiddle: number): { s: SimState; me: Critter } {
  const s = createSim(seed, noDeath(), 'full');
  const me = s.critters[0];
  me.pet.perch = on === 'shelf' ? HIGH_SHELF : thing(s, 'platform').id;
  me.pet.x = surfaceOf(s, me.pet.perch)!.mid + fromMiddle;
  me.pet.attention = CLASSES.indexOf('ball');
  return { s, me };
}

/** A second by second look at falling alone: the perch's own tick, `n` times, kept where it is. */
function fallsIn(s: SimState, me: Critter, n: number, verb = 'wait'): number {
  const { perch, x } = me.pet;
  let falls = 0;
  for (let i = 0; i < n; i++) {
    me.pet.action = V(verb);
    me.pet.phase = 'act';
    const ev: SimEvent[] = [];
    tickPerch(s, me, ev);
    if (ev.some((e) => e.type === 'fell')) falls++;
    me.pet.perch = perch;
    me.pet.x = x;
  }
  return falls;
}

describe('FL: a fall only near an edge', () => {
  it('in the middle of the shelf or the platform it never falls, however busy; by an end it does, busy far more often', () => {
    for (const on of ['shelf', 'platform'] as const) {
      const mid = up(1, on, 0);
      expect(atEdge(mid.s, mid.me)).toBe(false);
      expect(fallsIn(mid.s, mid.me, 20000, 'jump')).toBe(0);
      const half = surfaceOf(mid.s, mid.me.pet.perch)!.half;
      for (const side of [-1, 1]) {
        const edge = up(2, on, side * (half - 2));
        expect(atEdge(edge.s, edge.me)).toBe(true);
        const still = fallsIn(edge.s, edge.me, 20000);
        const busy = fallsIn(edge.s, edge.me, 20000, 'jump');
        expect(still).toBeGreaterThan(0);
        expect(busy).toBeGreaterThan(still * 3);
      }
    }
  });

  it('it is the edge within `edgeNear` steps of an end, not a step more; on the floor and the ladder there is none', () => {
    const near = defaultGenome().world.edgeNear;
    const { s, me } = up(1, 'shelf', PIECE_DEFS.highShelf.half - near);
    expect(atEdge(s, me)).toBe(true);
    me.pet.x -= 0.1;
    expect(atEdge(s, me)).toBe(false);
    me.pet.perch = FLOOR;
    expect(atEdge(s, me)).toBe(false);
    me.pet.perch = LADDER;
    expect(atEdge(s, me)).toBe(false);
  });

  it('it senses the edge, and which high place it is up on', () => {
    const on = (s: SimState, me: Critter): string[] => STATES.filter((_, i) => decisionInputs(s, me)[DEC.state + i] > 0);
    const a = up(1, 'shelf', 0);
    expect(on(a.s, a.me)).toEqual(['on platform', 'on high shelf']);
    const b = up(1, 'platform', 12);
    expect(on(b.s, b.me)).toEqual(['on platform', 'at edge', 'on floating platform']);
    b.me.pet.perch = FLOOR;
    expect(on(b.s, b.me)).toEqual([]);
  });

  it('over the edge it goes: it lands beyond the end it was by', () => {
    const { s, me } = up(1, 'platform', -13);
    const mid = thing(s, 'platform').x;
    for (let i = 0; i < 20000 && me.pet.perch !== FLOOR; i++) tickPerch(s, me, []);
    expect(me.pet.perch).toBe(FLOOR);
    expect(me.pet.x).toBeLessThan(mid - surfaceOf(s, thing(s, 'platform').id)!.half);
  });

  it('the high shelf is long enough to stand clear of both ends by the lamp and the jambox', () => {
    const { s, me } = up(1, 'shelf', 0);
    for (const kind of ['lamp', 'jambox']) {
      me.pet.x = thing(s, kind).x;
      expect(atEdge(s, me), kind).toBe(false);
    }
  });
});

describe('FL: the scare', () => {
  const still = (s: SimState, me: Critter, sec: number): void => {
    for (let i = 0; i < ticks(sec); i++) {
      const { perch, x } = me.pet;
      me.genome.world.fallChancePerSec = 0;
      tickPerch(s, me, []);
      me.pet.perch = perch;
      me.pet.x = x;
    }
  };

  it('rises by the edge to its cap and no further, teaches nothing, and is all given back once it steps away', () => {
    const { s, me } = up(1, 'shelf', PIECE_DEFS.highShelf.half - 1);
    me.chem.drives[FEAR] = 0.1;
    still(s, me, 60);
    expect(me.chem.drives[FEAR]).toBeCloseTo(me.genome.world.edgeFearMax, 6);
    expect(me.chem.punishment).toBe(0);
    me.pet.x = 322;
    still(s, me, 10);
    expect(me.chem.drives[FEAR]).toBeCloseTo(0.1, 6);
    expect(me.pet.edgeScare).toBe(0);
  });

  it('never piles up over many goes at the edge, and adds nothing to a critter already that scared', () => {
    const { s, me } = up(1, 'shelf', 0);
    me.chem.drives[FEAR] = 0.1;
    for (let go = 0; go < 50; go++) {
      me.pet.x = 322 + PIECE_DEFS.highShelf.half - 1;
      still(s, me, 5);
      expect(me.chem.drives[FEAR]).toBeLessThanOrEqual(me.genome.world.edgeFearMax + 1e-9);
      me.pet.x = 322;
      still(s, me, 5);
    }
    expect(me.chem.drives[FEAR]).toBeCloseTo(0.1, 6);
    me.chem.drives[FEAR] = 0.6;
    me.pet.x = 322 + PIECE_DEFS.highShelf.half - 1;
    still(s, me, 30);
    expect(me.chem.drives[FEAR]).toBeCloseTo(0.6, 9);
  });

  it('eased meanwhile by something else, it takes back no more than there is', () => {
    const { s, me } = up(1, 'shelf', PIECE_DEFS.highShelf.half - 1);
    me.chem.drives[FEAR] = 0;
    still(s, me, 10);
    me.chem.drives[FEAR] = 0.02;
    me.pet.perch = FLOOR;
    still(s, me, 10);
    expect(me.chem.drives[FEAR]).toBeCloseTo(0, 9);
  });
});

describe('FL: stepping back', () => {
  it('only by an edge can it leave up high, and it walks back clear of the end, whichever end', () => {
    for (const side of [-1, 1]) {
      const { s, me } = up(1, 'shelf', side * (PIECE_DEFS.highShelf.half - 1));
      me.genome.world.fallChancePerSec = 0;
      expect(canDo(s, me, V('leave'))).toBe(true);
      const to = stepBackX(s, me);
      me.pet.action = V('leave');
      me.brain.redecideAt = -1;
      beginAction(s, me, []);
      for (let i = 0; i < ticks(2) && atEdge(s, me); i++) step(s);
      expect(atEdge(s, me)).toBe(false);
      expect(Math.abs(me.pet.x - 322)).toBeLessThan(Math.abs(to - 322) + defaultGenome().world.edgeClear);
      me.pet.perch = HIGH_SHELF;
      me.pet.x = 322;
      expect(canDo(s, me, V('leave'))).toBe(false);
    }
  });

  it('left to itself by the edge, most step back within ten seconds', () => {
    let back = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { s, me } = up(seed, 'shelf', -(PIECE_DEFS.highShelf.half - 1));
      me.genome.world.fallChancePerSec = 0;
      me.brain.redecideAt = s.tick;
      let on = true;
      for (let i = 0; i < ticks(10) && on; i++) {
        step(s);
        if (me.pet.perch === HIGH_SHELF && !atEdge(s, me)) {
          back++;
          on = false;
        }
      }
    }
    expect(back).toBeGreaterThanOrEqual(12);
  });
});

describe('FL: hungry, it comes down', () => {
  it('up on the platform, a hungry one is down far sooner than one that is not', () => {
    const downIn = (hunger: number): number => {
      let sec = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const { s, me } = up(seed, 'platform', 0);
        me.brain.redecideAt = s.tick;
        for (let i = 0; i < ticks(60) && me.pet.perch !== FLOOR; i++) {
          me.chem.drives.fill(0.1);
          me.chem.drives[D('hunger')] = hunger;
          step(s);
          sec += 1 / TICK_HZ;
        }
      }
      return sec / 20;
    };
    expect(downIn(0.9)).toBeLessThan(downIn(0.1) * 0.7);
  });
});

describe('FL: the lesson sticks to that shelf or platform', () => {
  it('a fall holds back what it was doing on that shelf only: not every height, nor the floor, nor the thing', () => {
    const { s, me } = up(3, 'shelf', PIECE_DEFS.highShelf.half - 1);
    const w = me.genome.world;
    w.fallChancePerSec = 0;
    me.pet.action = V('jump');
    me.pet.phase = 'act';
    me.brain.redecideAt = s.tick + ticks(60);
    run(s, 3);
    const t = me.brain.decision;
    const held = (input: number): number => t.inhFast[input * t.nOut + V('jump')];
    const state = (n: string): number => DEC.state + STATES.indexOf(n as never);
    const at = { shelf: held(state('on high shelf')), any: held(state('on platform')), plat: held(state('on floating platform')), bias: held(DEC.bias), see: held(DEC.see + me.pet.attention) };
    const ev: SimEvent[] = [];
    knock(s, me, ev, 'high shelf');
    expect(me.chem.fallLesson).toBeGreaterThan(0);
    expect(me.chem.punishment).toBe(0);
    expect(ev.some((e) => e.type === 'punishment')).toBe(true);
    me.brain.redecideAt = s.tick + ticks(60);
    run(s, ticks(3));
    expect(held(state('on high shelf'))).toBeGreaterThan(at.shelf + 0.005);
    expect(held(state('on platform'))).toBeLessThanOrEqual(at.any + 1e-3);
    expect(held(state('on floating platform'))).toBeLessThanOrEqual(at.plat + 1e-9);
    expect(held(DEC.bias)).toBeLessThanOrEqual(at.bias + 1e-3);
  });

  it('it still cries out: the fall hurts as much as it teaches', () => {
    const { s, me } = up(4, 'platform', 13);
    const ev: SimEvent[] = [];
    me.pet.yelpReadyAt = 0;
    for (let i = 0; i < 20000 && me.pet.perch !== FLOOR; i++) tickPerch(s, me, ev);
    const after = run(s, ticks(2));
    expect(after.some((e) => e.type === 'yelped' && e.kind === 'hurt')).toBe(true);
  });
});

describe('FL: the bed breaks a fall', () => {
  const fall = (bedBy: boolean, held = false): { pain: number; fear: number; onBed: boolean } => {
    const { s, me } = up(5, 'shelf', PIECE_DEFS.highShelf.half - 1);
    const bed = thing(s, 'bed');
    bed.x = bedBy ? me.pet.x - 3 : 20;
    if (held) s.youHold = bed.id;
    me.chem.drives[PAIN] = 0;
    me.chem.drives[FEAR] = 0;
    const ev: SimEvent[] = [];
    knock(s, me, ev, 'high shelf');
    return { pain: me.chem.drives[PAIN], fear: me.chem.drives[FEAR], onBed: ev.some((e) => e.type === 'fell' && e.onBed === true) };
  };
  // (HT: the bed is soft, core/soft.ts: none of the fall lands on it. Until HT a share did, `bedFallShare`.)
  it('none of it lands on the bed (soft, HT), all of it on the floor, or on a bed you are holding up', () => {
    const floor = fall(false);
    const bed = fall(true);
    expect(floor.onBed).toBe(false);
    expect(floor.pain).toBeGreaterThan(0);
    expect(bed.onBed).toBe(true);
    expect(bed.pain).toBe(0);
    expect(bed.fear).toBe(0);
    expect(fall(true, true)).toEqual(floor);
  });
});

describe('FL: saves', () => {
  it('a save from before loads: the new senses and the pull in, nothing being scared or learned; it carries on', () => {
    const s = createSim(7, undefined, 'full');
    run(s, ticks(30));
    const old = JSON.parse(serialize(s)) as SimState & { layout: { states: string[] } };
    // As a build before FL wrote it: three states fewer, none of the new fields, the shelf against the wall.
    const keep = ['holding', 'asleep', 'on platform'];
    const t = old.critters[0].brain.decision;
    const states = old.layout.states;
    const cut = new Set(states.map((n, i) => (keep.includes(n) ? -1 : DEC.state + i)).filter((i) => i >= 0));
    for (const key of ['excFast', 'excSlow', 'inhFast', 'inhSlow', 'responsible'] as const) t[key] = t[key].filter((_, k) => !cut.has(Math.floor(k / t.nOut)));
    t.nIn -= cut.size;
    old.layout.states = keep;
    for (const c of old.critters) {
      delete (c.chem as Partial<Critter['chem']>).fallLesson;
      delete (c.pet as Partial<Critter['pet']>).edgeScare;
      for (const k of ['edgeNear', 'edgeClear', 'edgeScarePerSec', 'edgeFearMax', 'edgeEasePerSec', 'bedCatch', 'bedFallShare']) delete (c.genome.world as unknown as Record<string, unknown>)[k];
      c.genome.brain.instincts = c.genome.brain.instincts.filter((i) => i.input !== 'is:at edge' && !(i.input === 'feel:hunger' && i.output === 'descend'));
    }
    old.structure!.highShelf = 325;
    const loaded = deserialize(JSON.stringify(old));
    const me = loaded.critters[0];
    expect(me.pet.edgeScare).toBe(0);
    expect(me.chem.fallLesson).toBe(0);
    expect(me.genome.world.edgeNear).toBe(defaultGenome().world.edgeNear);
    expect(me.brain.decision.nIn).toBe(DEC.size);
    const k = (DEC.state + STATES.indexOf('at edge')) * VERBS.length + V('leave');
    expect(me.brain.decision.excFast[k]).toBeCloseTo(0.9, 9);
    expect(me.genome.brain.instincts.some((i) => i.input === 'is:at edge' && i.output === 'leave')).toBe(true);
    expect(me.genome.brain.instincts.some((i) => i.input === 'feel:hunger' && i.output === 'descend')).toBe(true);
    expect(loaded.structure!.highShelf).toBe(340 - 5 - PIECE_DEFS.highShelf.half);
    run(loaded, ticks(30));
    expect(serialize(deserialize(serialize(loaded)))).toBe(serialize(loaded));
  });

  it('a critter saved by an edge, scared by it, carries on identically', () => {
    const { s, me } = up(8, 'shelf', PIECE_DEFS.highShelf.half - 1);
    me.chem.drives[FEAR] = 0.05;
    run(s, ticks(2));
    const copy = deserialize(serialize(s));
    run(s, ticks(60));
    run(copy, ticks(60));
    expect(serialize(copy)).toBe(serialize(s));
  });
});
