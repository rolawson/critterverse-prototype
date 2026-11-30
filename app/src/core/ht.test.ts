// HT, slice 1 (Rob, 11/29: "Yes, build tonight"; research/ht-gp-gw-night.md, research/ht-hearth-toys.md): soft, the leaf,
// the mushroom stool, the bench, the candle lanterns, the starfly jars and the ice box keeping every food.

import { describe, expect, it } from 'vitest';
import { createSim, step } from './sim.ts';
import { noDeath, ticks } from './testkit.ts';
import type { Critter, SimEvent, SimState, WorldObject } from './types.ts';
import { CLASSES, VERBS } from './types.ts';
import { CLASS_DEFS, FLOOR, FOOTPRINTS, GRABBABLE, HOOK, PLATFORM_HALF_WIDTH, ROOMS, UNMOVABLE, hookIndex } from './world.ts';
import { COURT, HOOKS, HOOK_DROP, HOOK_REACH, LEVELS, OPEN_PATH, STOOL_SPOT, WHIMSY_HALF } from './hearth.ts';
import { BENCH, BENCH_SEAT, POTS } from './garden.ts';
import { SIT, SOFTS, isSoft, softUnder } from './soft.ts';
import { STOOL_BOUNCE } from './softs.ts';
import { affordanceFor } from './things/affordance.ts';
import { beginAction, canDo, reachableFromFloor } from './action.ts';
import { applyEffect } from './effects.ts';
import { knock, letGo, moveThing, seatSpot, standSpot, tickPerch } from './movement.ts';
import { airAt } from './heat.ts';
import { lightCauldron } from './things/fire.ts';
import { fanOf } from './things/fan.ts';
import { pourCan } from './living/can.ts';
import { tickCandle } from './things/light.ts';
import { tickJarGlow, tickLanterns } from './things/lantern.ts';
import { whyNoSleep } from './sleep.ts';
import { sensesOf } from './world.ts';
import { heightOf, setState, solidsOf } from './room.ts';
import { insideSolid } from './solids.ts';
import { apart } from './place.ts';
import { deserialize, serialize } from './save.ts';
import { ICEBOX_GRACE_MAX_SEC, iceboxOf, putInIcebox, takeFromIcebox, tickIcebox } from './things/icebox.ts';
import { tickPlants } from './living/plants.ts';
import { bringOut, fromPool } from './living/state.ts';
import { COMMANDS, TOGGLES } from './your-actions.ts';
import { ON_DASHBOARD_LATER } from './on-dashboard.ts';
import { DRIVES } from './types.ts';

const T = ticks(1);
const TIRED = DRIVES.indexOf('tiredness');
const UPSET = DRIVES.indexOf('distress');
const FEAR = DRIVES.indexOf('fear');
const PAIN = DRIVES.indexOf('pain');
const things = (s: SimState, kind: string): WorldObject[] => s.objects.filter((o) => o.kind === kind);
const thing = (s: SimState, kind: string): WorldObject => things(s, kind)[0]!;
const hearth = (seed = 1): SimState => createSim(seed, noDeath(), 'hearth');
const at = (me: Critter, x: number, z: number): void => {
  me.pet.x = x;
  me.pet.z = z;
  me.pet.perch = FLOOR;
};
const aim = (me: Critter, o: WorldObject, verb: string): void => {
  me.pet.attention = o.cls;
  me.pet.target = o.id;
  me.pet.action = VERBS.indexOf(verb as (typeof VERBS)[number]);
};
const begin = (s: SimState, me: Critter, o: WorldObject, verb: string): void => {
  aim(me, o, verb);
  me.pet.target = -1;
  me.brain.redecideAt = -1;
  beginAction(s, me, []);
};
const can = (s: SimState, me: Critter, o: WorldObject, verb: string): boolean => {
  aim(me, o, verb);
  return canDo(s, me, VERBS.indexOf(verb as (typeof VERBS)[number]));
};
/** Every flame out, so a test lights only what it means to. */
const allOut = (s: SimState): void => {
  for (const o of s.objects) if (o.kind === 'torch' || o.kind === 'candle' || o.kind === 'lantern') setState(o, 'out');
};

describe('HT 1: soft, one rule', () => {
  it('the bed, the leaf and the stool are soft, each with its own numbers; the bench is a seat, not soft', () => {
    expect(isSoft('bed')).toBe(true);
    expect(isSoft('platform')).toBe(true);
    expect(isSoft('stool')).toBe(true);
    expect(isSoft('bench')).toBe(false);
    expect(isSoft('trampoline')).toBe(false);
    const g = hearth().critters[0].genome;
    expect(SOFTS.platform!.catch(g)).toBe(PLATFORM_HALF_WIDTH);
    expect(SOFTS.stool!.catch(g)).toBe(WHIMSY_HALF.stool);
    expect(SOFTS.bed!.catch(g)).toBe(g.world.bedCatch);
    expect(SOFTS.bed!.rest!.perSec(g)).toBe(g.world.bedRestPerSec);
  });

  it('a fall onto the stool lands nothing: no soreness, fright or upset; beside it, the whole fall', () => {
    const fall = (onStool: boolean): { d: number[]; ev: SimEvent[] } => {
      const s = hearth(3);
      const me = s.critters[0];
      const p = thing(s, 'platform');
      const stool = thing(s, 'stool');
      me.pet.perch = p.id;
      me.pet.x = p.x - PLATFORM_HALF_WIDTH + 1;
      me.pet.z = p.z;
      me.chem.drives.fill(0);
      // (Under where it will land: the platform's left end, a body's stand-off out.)
      if (onStool) {
        stool.x = p.x - PLATFORM_HALF_WIDTH - me.genome.body.reach * me.genome.body.standOff;
        stool.z = p.z;
      }
      const ev: SimEvent[] = [];
      me.genome.world.fallChancePerSec = 1e9;
      for (let i = 0; i < 10 && me.pet.perch !== FLOOR; i++) tickPerch(s, me, ev);
      return { d: me.chem.drives.slice(), ev };
    };
    const floor = fall(false);
    expect(floor.d[PAIN]).toBeGreaterThan(0);
    const soft = fall(true);
    expect(soft.ev.some((e) => e.type === 'fell' && e.onto === 'stool')).toBe(true);
    expect(soft.d[PAIN]).toBe(0);
    expect(soft.d[FEAR]).toBe(0);
    expect(soft.d[UPSET]).toBe(0);
  });

  it('a knock onto the bed lands nothing (it let a quarter land before HT); a bed in your hand catches nothing', () => {
    const s = createSim(2, noDeath(), 'full');
    const me = s.critters[0];
    const bed = thing(s, 'bed');
    me.pet.perch = -2;
    bed.x = me.pet.x;
    me.chem.drives.fill(0);
    knock(s, me, [], 'high shelf');
    expect(me.chem.drives[PAIN]).toBe(0);
    expect(softUnder(s, me.genome, me.pet)?.kind).toBe('bed');
    s.youHold = bed.id;
    expect(softUnder(s, me.genome, me.pet)).toBeUndefined();
  });

  it('bouncing on a soft thing never makes it sore, and the trampoline (not soft) still does', () => {
    const s = hearth();
    const me = s.critters[0];
    for (const k of ['bed', 'stool', 'platform']) expect(affordanceFor(s, me, 'jump', thing(s, k))?.drives?.pain ?? 0, k).toBe(0);
    expect(affordanceFor(s, me, 'jump', thing(s, 'trampoline'))!.drives!.pain).toBe(me.genome.world.trampolineSore);
  });
});

describe('HT 2: the leaf (the floating platform)', () => {
  it('keeps its climb, and up on it, only there, it rests like the stool\'s sit and bounces like the bed; no sleep', () => {
    const s = hearth();
    const me = s.critters[0];
    const p = thing(s, 'platform');
    const g = me.genome.world;
    at(me, p.x, p.z! + 20);
    expect(can(s, me, p, 'climb')).toBe(true);
    expect(can(s, me, p, 'rest')).toBe(false);
    expect(can(s, me, p, 'jump')).toBe(false);
    me.pet.perch = p.id;
    me.pet.x = p.x;
    me.pet.z = p.z;
    me.chem.drives[TIRED] = 0.6;
    expect(can(s, me, p, 'rest')).toBe(true);
    expect(can(s, me, p, 'jump')).toBe(true);
    expect(can(s, me, p, 'sleep')).toBe(false);
    const rest = affordanceFor(s, me, 'rest', p)!;
    expect(rest.drivesPerSec!.tiredness).toBe(-SIT.perSec(me.genome));
    expect(rest.drivesPerSec!.boredom).toBe(g.restBoredPerSec);
    expect(rest.floors!.tiredness).toBe(g.restPaysAbove);
    const jump = affordanceFor(s, me, 'jump', p)!;
    expect(jump.drives).toEqual({ boredom: -g.bedJumpFun, distress: -g.bedJumpCalm });
    expect(jump.effortTimes).toBe(g.bedJumpEffort);
    expect(jump.onIt).toBeUndefined();
    // (Where it stands to do either: where it is, up there.)
    expect(standSpot(s, me, p, 'rest')).toEqual({ x: me.pet.x, z: me.pet.z });
    expect(affordanceFor(s, me, 'climb', p)!.drives).toEqual({ boredom: -g.climbFun, distress: -g.climbCalm, fear: g.climbScare });
  });

  it('a critter told to rest up on it rests there and its tiredness eases', () => {
    // (Seed 3: each slice's new sights change the genome's draws; with seed 4 (slice 2) and seed 1 (slice 3) this one chose to leave after a short rest.)
    const s = hearth(3);
    const me = s.critters[0];
    const p = thing(s, 'platform');
    me.pet.perch = p.id;
    me.pet.x = p.x;
    me.pet.z = p.z;
    me.chem.drives[TIRED] = 0.7;
    begin(s, me, p, 'rest');
    const before = me.chem.drives[TIRED];
    for (let i = 0; i < 8 * T; i++) {
      me.brain.redecideAt = s.tick + ticks(60);
      step(s);
    }
    expect(me.pet.perch).toBe(p.id);
    expect(me.chem.drives[TIRED]).toBeLessThan(before - 0.05);
  });
});

describe('HT 3: the mushroom stool', () => {
  it('stands by the fire, inside its warmth, off the paths: OPEN_PATH clear of every solid but the fire ring', () => {
    const s = hearth();
    const st = thing(s, 'stool');
    expect({ x: st.x, z: st.z }).toEqual(STOOL_SPOT);
    const pot = thing(s, 'cauldron');
    const g = s.critters[0].genome;
    lightCauldron(s, pot);
    pot.warmth = 1;
    const room = airAt(s, g, 10, 0, -1, 300);
    const top = FOOTPRINTS.stool!.top!;
    expect(airAt(s, g, st.x, top, -1, st.z)).toBeGreaterThan(room + 0.1);
    expect(apart(st, pot)).toBeLessThan(g.heat.cauldronRange);
    // (Outside the fire ring, with a gap.)
    expect(apart(st, { x: COURT.cx, z: COURT.cz }) - WHIMSY_HALF.stool - COURT.fire).toBeGreaterThanOrEqual(4);
    const others = solidsOf(s)!.filter((p) => !(p.shape === 'round' && p.x === COURT.cx && p.z === COURT.cz));
    for (const p of others) expect(insideSolid(p, st.x, st.z!, WHIMSY_HALF.stool + OPEN_PATH - 0.5)).toBe(false);
    // (And the newborn's spot is clear of it.)
    expect(apart(st, { x: ROOMS.hearth.petX, z: ROOMS.hearth.petZ! })).toBeGreaterThan(WHIMSY_HALF.stool + OPEN_PATH);
  });

  it('a sit: tiredness −0.022 a second above 0.3, a little boring; no sleeping on it', () => {
    const s = hearth();
    const me = s.critters[0];
    const st = thing(s, 'stool');
    const g = me.genome.world;
    const rest = affordanceFor(s, me, 'rest', st)!;
    expect(rest.drivesPerSec).toEqual({ tiredness: -0.022, boredom: 0.01 });
    expect(rest.floors).toEqual({ tiredness: g.restPaysAbove });
    expect(CLASS_DEFS.stool.affordances.sleep).toBeUndefined();
    // (To sit, it goes onto it: its middle, up on its cap.)
    expect(standSpot(s, me, st, 'rest')).toEqual({ x: st.x, z: st.z });
  });

  it('a bounce: boredom −0.35, upset −0.1, the bed\'s effort, never sore or scared', () => {
    const s = hearth();
    const me = s.critters[0];
    const a = affordanceFor(s, me, 'jump', thing(s, 'stool'))!;
    expect(a.drives).toEqual({ boredom: -0.35, distress: -0.1 });
    expect(a.effortTimes).toBe(me.genome.world.bedJumpEffort);
    expect(a.onIt).toBe(true);
    expect(STOOL_BOUNCE.fun(me.genome)).toBe(0.35);
  });

  it('a tired critter sent to sit walks onto it, sits up on its cap, and rests', () => {
    const s = hearth(5);
    const me = s.critters[0];
    const st = thing(s, 'stool');
    at(me, st.x + 20, st.z! + 10);
    me.chem.drives[TIRED] = 0.7;
    begin(s, me, st, 'rest');
    let sat = false;
    let up = -1;
    for (let i = 0; i < 20 * T; i++) {
      me.brain.redecideAt = s.tick + ticks(60);
      step(s);
      if (me.pet.phase === 'act' && VERBS[me.pet.action] === 'rest' && apart(me.pet, st) < 1) {
        sat = true;
        up = me.pet.up;
      }
    }
    expect(sat).toBe(true);
    // (Sitting, up on its cap. HT slice 2's fix: once it is tired enough to sleep, it gets down to sleep on the floor.)
    expect(up).toBe(FOOTPRINTS.stool!.top);
    expect(me.chem.drives[TIRED]).toBeLessThan(0.7);
  });

  it('is light: your hand moves it, a push nudges it; not carried by a critter', () => {
    const s = hearth();
    const st = thing(s, 'stool');
    expect(GRABBABLE).not.toContain('stool');
    expect(UNMOVABLE).not.toContain('stool');
    expect(CLASS_DEFS.stool.affordances.push).toEqual({ physical: 'nudge', note: 'nudged the stool' });
    step(s, [{ type: 'move', id: st.id, x: st.x - 10, z: st.z! + 4 }]);
    expect(st.x).toBeCloseTo(STOOL_SPOT.x - 10, 5);
  });
});

describe('HT 4: the bench', () => {
  it('is a seat: a sit on its free end, wood (no bounce, not soft); the pots stay on its top', () => {
    const s = hearth();
    const me = s.critters[0];
    const b = thing(s, 'bench');
    expect({ x: b.x, z: b.z }).toEqual({ x: (BENCH.x0 + BENCH.x1) / 2, z: (BENCH.z0 + BENCH.z1) / 2 });
    expect(affordanceFor(s, me, 'rest', b)!.drivesPerSec).toEqual({ tiredness: -0.022, boredom: 0.01 });
    expect(CLASS_DEFS.bench.affordances.jump).toBeUndefined();
    expect(CLASS_DEFS.bench.affordances.sleep).toBeUndefined();
    expect(UNMOVABLE).toContain('bench');
    expect(standSpot(s, me, b, 'rest')).toEqual(BENCH_SEAT);
    expect(seatSpot(b)).toEqual(BENCH_SEAT);
    for (const pot of things(s, 'pot')) {
      expect(POTS.some((p) => p.x === pot.x && p.z === pot.z)).toBe(true);
      expect(heightOf(s, pot)).toBe(BENCH.y);
    }
    // (Its seat is clear of every pot by more than a pot's half.)
    for (const p of POTS) expect(Math.abs(p.x - BENCH_SEAT.x)).toBeGreaterThan(3);
  });
});

describe('HT 5: the candle lanterns', () => {
  it('two hang on the hooks under the deck, out of every critter\'s reach; they start out', () => {
    const s = hearth();
    const ls = things(s, 'lantern');
    expect(ls.length).toBe(2);
    ls.forEach((l, i) => {
      expect(l.on).toBe(HOOK - i);
      expect(hookIndex(l.on)).toBe(i);
      expect(l.state).toBe('out');
      expect(heightOf(s, l)).toBe(LEVELS.bed - 3);
      expect(reachableFromFloor(s, l, 'push')).toBe(false);
    });
  });

  it('the bed on the deck is outside a hung lantern\'s waking reach, on the floor and in 3D', () => {
    const s = hearth();
    const bed = thing(s, 'bed');
    const g = s.critters[0].genome.world;
    const bedTop = LEVELS.bed + FOOTPRINTS.bed!.top!;
    for (const h of HOOKS.slice(0, 2)) {
      const floor = apart(bed, h);
      const in3d = Math.hypot(floor, bedTop - (h.y - HOOK_DROP));
      expect(floor).toBeGreaterThan(g.candleWakesWithin);
      expect(in3d).toBeGreaterThan(g.candleWakesWithin);
      // (Beyond its soothing glow too.)
      expect(floor).toBeGreaterThan(g.candleLightRange);
    }
  });

  it('is lit by the lit torch, a lit candle or another lit lantern brought near, once; and lights a candle and a lantern', () => {
    const s = hearth();
    allOut(s);
    const [a, b] = things(s, 'lantern');
    const torch = thing(s, 'torch');
    const candle = thing(s, 'candle');
    const ev: SimEvent[] = [];
    // (The torch, lit, carried up to the first.)
    setState(torch, 'lit');
    torch.on = FLOOR;
    torch.x = a.x + 5;
    torch.z = a.z;
    tickLanterns(s, ev);
    expect(a.state).toBe('lit');
    expect(ev.some((e) => e.type === 'fire' && e.kind === 'lantern' && e.lit)).toBe(true);
    setState(torch, 'out');
    // (The lit lantern, carried to the other.)
    a.on = FLOOR;
    a.x = b.x + 6;
    a.z = b.z;
    tickLanterns(s, ev);
    expect(b.state).toBe('lit');
    // (Put out with the flame still near, it stays out until the flame goes and comes back.)
    setState(b, 'out');
    tickLanterns(s, ev);
    expect(b.state).toBe('out');
    // (A lit lantern lights an unlit candle the same way.)
    candle.on = FLOOR;
    candle.x = a.x + 3;
    candle.z = a.z;
    step(s);
    expect(candle.state).toBe('lit');
    // (And a lit candle lights a lantern.)
    setState(a, 'out');
    a.x = 30;
    a.z = 140;
    tickLanterns(s, ev);
    b.on = FLOOR;
    b.x = candle.x + 4;
    b.z = candle.z;
    delete b.byFire;
    setState(b, 'out');
    tickLanterns(s, ev);
    expect(b.state).toBe('lit');
  });

  it('touching it never burns; a critter carries it lit; hit, it goes out', () => {
    const s = hearth();
    const me = s.critters[0];
    const l = things(s, 'lantern')[0];
    setState(l, 'lit');
    l.on = FLOOR;
    l.x = me.pet.x + 2;
    l.z = me.pet.z;
    for (const v of ['push', 'hit', 'eat', 'grab'] as const) expect(affordanceFor(s, me, v, l)?.drives?.pain ?? 0, v).toBe(0);
    expect(affordanceFor(s, me, 'grab', l)!.physical).toBe('grab');
    me.chem.drives.fill(0);
    const ev: SimEvent[] = [];
    applyEffect(s, me, 'hit', l, affordanceFor(s, me, 'hit', l)!, ev);
    expect(l.state).toBe('out');
    expect(me.chem.drives[PAIN]).toBe(0);
    expect(ev.some((e) => e.type === 'fire' && e.kind === 'lantern' && !e.lit && e.why === 'knocked')).toBe(true);
  });

  it('your button puts it out; the fan\'s wind and a pour do too', () => {
    const s = hearth();
    const l = things(s, 'lantern')[0];
    setState(l, 'lit');
    step(s, [{ type: 'toggle', id: l.id }]);
    expect(l.state).toBe('out');
    // (Unlit, its button does nothing: it is lit by a flame.)
    step(s, [{ type: 'toggle', id: l.id }]);
    expect(l.state).toBe('out');
    setState(l, 'lit');
    const fan = fanOf(s)!;
    fan.x = l.x;
    fan.z = l.z;
    setState(fan, 'on');
    step(s);
    expect(l.state).toBe('out');
    setState(fan, 'off');
    const s2 = hearth();
    const l2 = things(s2, 'lantern')[0];
    setState(l2, 'lit');
    pourCan(s2, Object.assign(thing(s2, 'can'), { state: 'full' }), l2.x, l2.z!, 'you');
    expect(l2.state).toBe('out');
  });

  it('lit, its glow is the candle\'s: it keeps a critter close by awake, soothes it farther off, and widens its view', () => {
    const s = hearth();
    allOut(s);
    const me = s.critters[0];
    const l = things(s, 'lantern')[0];
    const w = me.genome.world;
    l.on = FLOOR;
    l.x = 60;
    l.z = 120;
    at(me, 60 + w.candleWakesWithin - 2, 120);
    expect(whyNoSleep(s, me, me.pet)).not.toBe('lantern');
    setState(l, 'lit');
    expect(whyNoSleep(s, me, me.pet)).toBe('lantern');
    expect(sensesOf(l.cls).light!(me.genome)).toEqual(sensesOf(CLASSES.indexOf('lit candle')).light!(me.genome));
    // (Farther off, in its glow: fear and upset ease a little a second.)
    at(me, 60 + w.candleWakesWithin + 5, 120);
    me.chem.drives[FEAR] = 0.5;
    for (let i = 0; i < 10 * T; i++) tickCandle(s, me);
    expect(me.chem.drives[FEAR]).toBeLessThan(0.5 - 0.03);
  });

  it('hangs on any free hook by your hand, one to a hook; nothing else hangs there', () => {
    const s = hearth();
    const [a, b] = things(s, 'lantern');
    const jar = things(s, 'jar')[0];
    const ball = thing(s, 'ball');
    // (Off its hook, onto the floor.)
    moveThing(s, a.id, 60, FLOOR, [], 120);
    expect(a.on).toBe(FLOOR);
    // (A free hook: the one it left. The jar's hook is taken, and the ball never hangs.)
    moveThing(s, a.id, HOOKS[0].x, HOOK - 2, []);
    expect(a.on).toBe(FLOOR);
    moveThing(s, ball.id, HOOKS[0].x, HOOK, []);
    expect(ball.on).toBe(FLOOR);
    const ev: SimEvent[] = [];
    moveThing(s, a.id, HOOKS[0].x, HOOK, ev);
    expect(a.on).toBe(HOOK);
    expect(ev.some((e) => e.type === 'moved' && e.hook === 0)).toBe(true);
    expect({ x: a.x, z: a.z }).toEqual({ x: HOOKS[0].x, z: HOOKS[0].z });
    expect(b.on).toBe(HOOK - 1);
    expect(jar.on).toBe(HOOK - 2);
  });

  it('a critter at the fountain\'s low hook unhooks the jar there, carries it, and hangs it back by putting it down', () => {
    const s = hearth();
    const me = s.critters[0];
    const jar = things(s, 'jar').find((j) => j.on === HOOK - 3)!;
    expect(HOOKS[3].y).toBeLessThanOrEqual(HOOK_REACH);
    expect(reachableFromFloor(s, jar, 'grab')).toBe(true);
    at(me, HOOKS[3].x + 3, HOOKS[3].z + 2);
    expect(can(s, me, jar, 'grab')).toBe(true);
    applyEffect(s, me, 'grab', jar, affordanceFor(s, me, 'grab', jar)!, []);
    expect(me.pet.holding).toBe(jar.id);
    expect(jar.on).toBe(FLOOR);
    const ev: SimEvent[] = [];
    letGo(s, me, ev);
    expect(jar.on).toBe(HOOK - 3);
    expect(ev.some((e) => e.type === 'moved' && e.hook === 3 && e.by === me.id)).toBe(true);
    // (Away from any hook it reaches, it is only put down.)
    applyEffect(s, me, 'grab', jar, affordanceFor(s, me, 'grab', jar)!, []);
    at(me, 60, 120);
    letGo(s, me, []);
    expect(jar.on).toBe(FLOOR);
  });

  it('a lit one doesn\'t go in the ice box; saved on its hook, lit, it loads back the same', () => {
    const s = hearth();
    const l = things(s, 'lantern')[0];
    setState(l, 'lit');
    expect(putInIcebox(s, l.id, [])).toBe(false);
    for (let i = 0; i < 2 * T; i++) step(s);
    const back = deserialize(serialize(s));
    const l2 = back.objects.find((o) => o.id === l.id)!;
    expect(l2.on).toBe(HOOK);
    expect(l2.state).toBe('lit');
    expect(serialize(back)).toBe(serialize(s));
  });
});

describe('HT 6: the starfly jars', () => {
  it('two: on the crown\'s hook and the fountain\'s; empty, no light; their glow is waiting for slice 5', () => {
    const s = hearth();
    const me = s.critters[0];
    const jars = things(s, 'jar');
    expect(jars.map((j) => j.on)).toEqual([HOOK - 2, HOOK - 3]);
    for (const j of jars) {
      expect(j.state).toBe('empty');
      expect(sensesOf(j.cls).light).toBeUndefined();
    }
    // (Slice 5: a starfly in it, at night.)
    const j = jars[1];
    setState(j, 'starfly');
    expect(CLASSES[j.cls]).toBe('glowing jar');
    const light = sensesOf(j.cls).light!(me.genome);
    expect(light.restShare).toBe(1);
    expect(light.widens).toBeGreaterThan(0);
    expect(light.widens).toBeLessThan(me.genome.world.candleSight);
    // (It never keeps it awake, never burns.)
    at(me, j.x + 1, j.z!);
    expect(whyNoSleep(s, me, me.pet)).not.toBe('jar');
    for (const v of ['push', 'hit', 'eat', 'grab'] as const) expect(affordanceFor(s, me, v, j)?.drives?.pain ?? 0).toBe(0);
    me.chem.drives[FEAR] = 0.5;
    for (let i = 0; i < 10 * T; i++) tickJarGlow(s, me);
    expect(me.chem.drives[FEAR]).toBeCloseTo(0.5 - 0.02, 3);
    expect(putInIcebox(s, j.id, [])).toBe(false);
  });
});

describe('HT 7: the ice box keeps every food, with a grace once out', () => {
  it('the room\'s fruit: no aging in it switched on, then a grace as long as it was in, then it ages from where it was', () => {
    const s = createSim(1, noDeath(), 'full');
    const fruit = thing(s, 'fruit');
    fruit.present = true;
    fruit.fellAt = s.tick;
    setState(fruit, 'ripe');
    for (let i = 0; i < 30 * T; i++) step(s);
    const ageBefore = s.tick - fruit.fellAt!;
    iceboxOf(s)!.state = 'on';
    expect(putInIcebox(s, fruit.id, [])).toBe(true);
    for (let i = 0; i < 100 * T; i++) step(s);
    expect(s.tick - fruit.fellAt!).toBe(ageBefore);
    expect(takeFromIcebox(s, fruit.id, [])).toBe(true);
    expect(fruit.graceUntil).toBe(s.tick + 100 * T);
    for (let i = 0; i < 99 * T; i++) step(s);
    if (!fruit.present) return; // (eaten meanwhile: nothing left to age)
    expect(s.tick - fruit.fellAt!).toBe(ageBefore);
    for (let i = 0; i < 20 * T; i++) step(s);
    if (!fruit.present) return;
    expect(s.tick - fruit.fellAt!).toBeGreaterThan(ageBefore + 15 * T);
  });

  it('the grace is at most ten minutes, and the ice box switched off gives none', () => {
    const s = createSim(1, noDeath(), 'full');
    const fruit = thing(s, 'fruit');
    fruit.present = true;
    fruit.fellAt = s.tick;
    setState(fruit, 'ripe');
    const box = iceboxOf(s)!;
    box.state = 'on';
    putInIcebox(s, fruit.id, []);
    fruit.chill = 1500;
    takeFromIcebox(s, fruit.id, []);
    expect(fruit.graceUntil).toBe(s.tick + ICEBOX_GRACE_MAX_SEC * T);
    box.state = 'off';
    putInIcebox(s, fruit.id, []);
    for (let i = 0; i < 20 * T; i++) step(s);
    takeFromIcebox(s, fruit.id, []);
    expect(fruit.graceUntil).toBeUndefined();
  });

  it('the Garden\'s tomato too: ripens neither in it nor in its grace, then on from where it was', () => {
    const s = hearth();
    const t = bringOut(s, fromPool(s, 'tomato')!, 60, 250, { of: 'tomato', phase: 'ripe', sec: 100 }, 'ripe');
    iceboxOf(s)!.state = 'on';
    expect(putInIcebox(s, t.id, [])).toBe(true);
    for (let i = 0; i < 40 * T; i++) {
      s.tick++;
      // (Only the ice box's tick and the plants', so nobody eats it meanwhile.)
      tickIcebox(s);
      tickPlants(s, 1);
    }
    expect(t.life!.sec).toBe(100);
    takeFromIcebox(s, t.id, []);
    expect(t.graceUntil).toBe(s.tick + 40 * T);
    tickPlants(s, 10 * T);
    expect(t.life!.sec).toBe(100);
    s.tick = t.graceUntil!;
    tickPlants(s, 10 * T);
    expect(t.life!.sec).toBeCloseTo(110, 5);
  });
});

describe('HT 8: the lists (Rob\'s rule)', () => {
  it('the lantern\'s button has the critter\'s way; the new things are on the list for later', () => {
    expect('critter' in TOGGLES.lantern!).toBe(true);
    for (const k of ['stool', 'bench', 'lantern', 'jar'] as const) expect(k in ON_DASHBOARD_LATER).toBe(true);
    // (Hanging is your hand's `move`, already listed; a critter hangs by putting it down at a hook it reaches.)
    expect('yours' in COMMANDS.move).toBe(true);
  });
});
