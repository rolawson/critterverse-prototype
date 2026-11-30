// HT, slice 5 (Rob, 11/29; research/ht-gp-gw-night.md, "Night"): the night switch, the starflies, and a starfly in a jar.

import { describe, expect, it } from 'vitest';
import { createSim } from './sim.ts';
import { noDeath, ticks } from './testkit.ts';
import type { Critter, SimEvent, SimState, WorldObject } from './types.ts';
import { CLASSES } from './types.ts';
import { FLOOR, GRABBABLE, UNMOVABLE } from './world.ts';
import { FOUNTAIN_SPOT, HOOK_REACH } from './hearth.ts';
import { APPLE_TREE } from './garden.ts';
import { applyCommand } from './commands.ts';
import { affordanceFor } from './things/affordance.ts';
import { canGoInIcebox } from './things/icebox.ts';
import { reachableFromFloor } from './action.ts';
import { keepOutOfThings, letGo } from './movement.ts';
import { footprintOf } from './room.ts';
import { HIVE, HONEY_JAR_SPOT } from './garden.ts';
import { HONEY_JAR_DEF } from './living/kinds.ts';
import { apartFrom } from './place.ts';
import { gardenView, livingThings, tickLiving } from './living/index.ts';
import { animalsOf, gardenOk, retire } from './living/state.ts';
import { BEE, CRITTER_EFFECTS, DATULIP, STARFLY, STARFLY_DEF, TOMATO, WARB } from './living/kinds.ts';
import { starflyIn } from './living/starflies.ts';
import { watchAnimal } from './living/classes.ts';
import { COMMANDS } from './your-actions.ts';
import { ON_DASHBOARD_LATER } from './on-dashboard.ts';
import { deserialize, serialize } from './save.ts';

const hearth = (seed = 1): SimState => createSim(seed, noDeath(), 'hearth');
/** The Garden alone, tick by tick (the critters wait). */
const live = (s: SimState, sec: number, ev: SimEvent[] = [], each?: () => void): void => {
  for (let i = 0; i < ticks(sec); i++) {
    s.tick++;
    tickLiving(s, ev);
    each?.();
  }
};
const night = (s: SimState, on: boolean): void => applyCommand(s, { type: 'night', on }, []);
const flies = (s: SimState): WorldObject[] => animalsOf(s, STARFLY);
const jars = (s: SimState): WorldObject[] => s.objects.filter((o) => o.kind === 'jar' && o.present);
/** The starfly jar on the fountain's low hook (the one a critter reaches). */
const lowJar = (s: SimState): WorldObject => jars(s).sort((a, b) => (b.z ?? 0) - (a.z ?? 0))[0];
const fountain = (s: SimState): WorldObject => s.objects.find((o) => o.kind === 'fountain' && o.present)!;
const put = (s: SimState, o: WorldObject, x: number, z: number): void => applyCommand(s, { type: 'move', id: o.id, x, z }, []);
const pin = (me: Critter, x: number, z: number): void => {
  me.pet.x = x;
  me.pet.z = z;
  me.pet.perch = FLOOR;
  me.pet.asleep = false;
};

describe('HT slice 5: the night switch', () => {
  it('turns night on and off, is saved with the world, and is yours alone', () => {
    const s = hearth();
    expect(s.night).toBeFalsy();
    const drives = s.critters.map((c) => [...c.chem.drives]);
    night(s, true);
    expect(s.night).toBe(true);
    // (It changes no critter's feelings.)
    expect(s.critters.map((c) => [...c.chem.drives])).toEqual(drives);
    expect(deserialize(serialize(s)).night).toBe(true);
    night(s, false);
    expect(s.night).toBe(false);
    expect(deserialize(serialize(s)).night).toBe(false);
    expect('yours' in COMMANDS.night).toBe(true);
    expect(gardenView(s)!.night).toBe(false);
  });

  it('at night most plants pause; the datulip grows only then, and opens', () => {
    const s = hearth();
    const tomato = s.objects.find((o) => o.life?.of === TOMATO.id && o.kind === TOMATO.thing && o.present)!;
    const tulip = s.objects.find((o) => o.life?.of === DATULIP.id && o.kind === DATULIP.thing && o.present)!;
    tulip.life!.phase = 'bud';
    tulip.life!.sec = 0;
    tomato.life!.wet = 1;
    live(s, 20);
    const tomatoByDay = tomato.life!.sec;
    expect(tomatoByDay).toBeGreaterThan(0);
    expect(tulip.life!.sec).toBe(0);
    night(s, true);
    live(s, 20);
    expect(tomato.life!.sec).toBeCloseTo(tomatoByDay, 5);
    expect(tulip.life!.sec).toBeGreaterThan(0);
    // (A grown datulip is open at night, closed by day.)
    tulip.life!.phase = 'grown';
    live(s, 1);
    expect(tulip.state).toBe('open');
    night(s, false);
    live(s, 1);
    expect(tulip.state).toBe('closed');
  });

  it('at night the bees and the warb go home to sleep', () => {
    const s = hearth();
    live(s, 120);
    night(s, true);
    live(s, 120);
    for (const b of [...animalsOf(s, BEE), ...animalsOf(s, WARB)]) expect(b.state).toBe('asleep');
  });

  it("the dayflower's by-day upset goes to its night amount", () => {
    const s = hearth();
    const me = s.critters[0];
    const flower = s.objects.find((o) => o.kind === 'dayflower' && o.present)!;
    flower.state = 'flower';
    flower.cls = CLASSES.indexOf('dayflower in flower');
    const day = affordanceFor(s, me, 'look', flower)!.drives!.distress!;
    night(s, true);
    const atNight = affordanceFor(s, me, 'look', flower)!.drives!.distress!;
    expect(day - atNight).toBeCloseTo(CRITTER_EFFECTS.dayflowerByDay.distress, 5);
  });
});

describe('HT slice 5: the starflies', () => {
  it('five rest still in the apple tree to start, out of reach; carried by hand, not unmovable, not on the dashboard yet', () => {
    const s = hearth();
    expect(flies(s).length).toBe(STARFLY_DEF.count);
    for (const f of flies(s)) {
      expect(f.state).toBe('resting');
      expect(apartFrom(f, APPLE_TREE.x, APPLE_TREE.z)).toBeLessThan(STARFLY_DEF.perchR + 1);
      expect(f.life!.up!).toBeGreaterThan(HOOK_REACH);
      expect(reachableFromFloor(s, f, 'grab')).toBe(false);
    }
    expect(CLASSES[flies(s)[0].cls]).toBe('starfly');
    expect(GRABBABLE).toContain('starfly');
    expect(UNMOVABLE).not.toContain('starfly');
    expect(canGoInIcebox('starfly')).toBe(false);
    expect(ON_DASHBOARD_LATER.starfly).toBeDefined();
  });

  it('by day most rest in the tree; now and then one drifts to the fountain and back; none glows', () => {
    const s = hearth();
    const f = fountain(s);
    let resting = 0;
    let samples = 0;
    const visited = new Set<number>();
    live(s, 600, [], () => {
      if (s.tick % 10) return;
      for (const o of flies(s)) {
        samples++;
        if (o.state === 'resting') resting++;
        expect(o.state.endsWith(' lit')).toBe(false);
        if (apartFrom(o, f.x, f.z ?? 0) < FOUNTAIN_SPOT.half && (o.life!.up ?? 99) <= STARFLY_DEF.waterUp + 0.5) visited.add(o.id);
      }
    });
    expect(resting / samples).toBeGreaterThan(0.6);
    expect(visited.size).toBeGreaterThan(0);
    // (Low over the water it is in a critter's reach.)
    expect(livingThings(s).some((v) => v.lit)).toBe(false);
  });

  it('at night they come out, glow, drift about, often round the fountain', () => {
    const s = hearth();
    const f = fountain(s);
    night(s, true);
    let near = 0;
    let samples = 0;
    let low = 0;
    live(s, 300, [], () => {
      if (s.tick < ticks(60) || s.tick % 10) return;
      for (const o of flies(s)) {
        samples++;
        if (apartFrom(o, f.x, f.z ?? 0) <= STARFLY_DEF.fountainWithin + FOUNTAIN_SPOT.half) near++;
        if ((o.life!.up ?? 99) <= HOOK_REACH) low++;
      }
    });
    for (const o of flies(s)) expect(o.state.endsWith(' lit')).toBe(true);
    expect(flies(s).filter((o) => o.state === 'flying lit').length).toBeGreaterThan(2);
    expect(livingThings(s).filter((v) => v.thing === 'starfly').every((v) => v.lit)).toBe(true);
    expect(near / samples).toBeGreaterThan(0.3);
    // (Some of the time low enough for a critter to reach.)
    expect(low / samples).toBeGreaterThan(0.1);
  });

  it('watching one is the animal-watching rule: loneliness, and boredom while it flies', () => {
    const s = hearth();
    const me = s.critters[0];
    const o = flies(s)[0];
    expect(affordanceFor(s, me, 'look', o)!.drives).toEqual(watchAnimal(STARFLY, false));
    o.state = 'flying lit';
    expect(affordanceFor(s, me, 'look', o)!.drives).toEqual(watchAnimal(STARFLY, true));
    expect(watchAnimal(STARFLY, true).boredom).toBeLessThan(0);
  });

  it('never gone for good: fewer than five, a young one comes out in the tree a minute later', () => {
    const s = hearth();
    retire(s, flies(s)[0]);
    expect(flies(s).length).toBe(4);
    live(s, STARFLY.spawnWaitSec + 2);
    expect(flies(s).length).toBe(5);
    expect(flies(s).some((o) => o.life!.phase === 'young')).toBe(true);
  });
});

describe('HT slice 5: a starfly in a jar', () => {
  it('at night, put down by an empty jar by you, it goes in and the jar glows; at day it flies out', () => {
    const s = hearth();
    night(s, true);
    live(s, 2);
    const jar = lowJar(s);
    const o = flies(s)[0];
    put(s, o, jar.x + 2, jar.z ?? 0);
    live(s, 0.2);
    expect(jar.state).toBe('starfly');
    expect(CLASSES[jar.cls]).toBe('glowing jar');
    expect(o.present).toBe(false);
    expect(starflyIn(s, jar)).toBe(o);
    expect(gardenView(s)!.starflyJars).toEqual([{ jar: jar.id, starfly: o.id }]);
    expect(s.garden!.log.some((e) => e.id === o.id && e.what === 'put in a jar' && e.by === 'you')).toBe(true);
    // (Saved and loaded, it is still in there.)
    expect(gardenOk(s)).toBe(true);
    const back = deserialize(serialize(s));
    expect(back.garden!.jarred).toEqual({ [String(jar.id)]: o.id });
    // (Only one to a jar: a second put down by it stays out.)
    const o2 = flies(s)[0];
    put(s, o2, jar.x + 2, jar.z ?? 0);
    live(s, 0.2);
    expect(o2.present).toBe(true);
    // (Day: it flies out, the jar goes dark, and it heads back to its tree.)
    night(s, false);
    live(s, 0.2);
    expect(jar.state).toBe('empty');
    expect(o.present).toBe(true);
    expect(apartFrom(o, jar.x, jar.z ?? 0)).toBeLessThan(2);
    expect(s.garden!.log.some((e) => e.id === o.id && e.what === 'flew out of the jar')).toBe(true);
    live(s, 60);
    expect(o.life!.act).toBe('rest at home');
  });

  it('by day it will not stay: put in, it flies straight out', () => {
    const s = hearth();
    live(s, 1);
    const jar = lowJar(s);
    const o = flies(s)[0];
    put(s, o, jar.x + 2, jar.z ?? 0);
    live(s, 0.2);
    expect(jar.state).toBe('empty');
    expect(o.present).toBe(true);
    expect(s.garden!.log.some((e) => e.id === o.id && e.what.startsWith('flew straight out'))).toBe(true);
  });

  it('a critter can too: one low enough is in its reach, and carried to the jar and let go, it goes in', () => {
    const s = hearth();
    night(s, true);
    live(s, 2);
    const me = s.critters[0];
    const jar = lowJar(s);
    const o = flies(s)[0];
    // (High, out of its reach; low, in it.)
    o.life!.up = HOOK_REACH + 5;
    expect(reachableFromFloor(s, o, 'grab')).toBe(false);
    o.life!.up = HOOK_REACH - 4;
    expect(reachableFromFloor(s, o, 'grab')).toBe(true);
    pin(me, jar.x + 3, jar.z ?? 0);
    me.pet.holding = o.id;
    live(s, 0.5);
    expect(o.present).toBe(true);
    expect(o.life!.up).toBe(STARFLY_DEF.heldUp);
    o.x = jar.x + 3;
    o.z = jar.z ?? 0;
    letGo(s, me, []);
    live(s, 0.2);
    expect(jar.state).toBe('starfly');
    expect(s.garden!.log.some((e) => e.id === o.id && e.what === 'put in a jar' && e.by === me.id)).toBe(true);
  });

  it('let go away from any jar, it just flies on', () => {
    const s = hearth();
    night(s, true);
    live(s, 2);
    const o = flies(s)[0];
    put(s, o, 200, 200);
    live(s, 0.2);
    expect(o.present).toBe(true);
    expect(jars(s).every((j) => j.state === 'empty')).toBe(true);
  });
});

describe('HT slice 5: two slice 4 fixes from the page check', () => {
  it('the honey jar starts forward of the hive, off the back hedge, still within its fill reach', () => {
    const s = hearth();
    const jar = s.objects.find((o) => o.kind === 'honeyjar')!;
    expect(jar.z).toBeCloseTo(HONEY_JAR_SPOT.z, 5);
    expect(HONEY_JAR_SPOT.z).toBeLessThan(HIVE.z);
    expect(apartFrom(jar, HIVE.x, HIVE.z)).toBeLessThanOrEqual(HONEY_JAR_DEF.fillWithin);
  });

  it('the hive is solid: a critter put inside it is moved out to its edge', () => {
    const s = hearth();
    const hive = s.objects.find((o) => o.kind === 'hive')!;
    expect(footprintOf(s, hive)).toBeDefined();
    const me = s.critters[0];
    pin(me, hive.x + 1, (hive.z ?? 0) + 1);
    keepOutOfThings(s, me);
    expect(apartFrom(me.pet, hive.x, hive.z ?? 0)).toBeGreaterThanOrEqual(footprintOf(s, hive)!.along - 0.01);
  });
});
