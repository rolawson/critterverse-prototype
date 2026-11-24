// Senses (Rob, 11/21): what each thing gives off (moving by itself, light, sound, smell, colour) is one set of
// properties, and the rules read it the same way for every thing that has it. And a thing whose comfort is in looking
// at it helps a little just by being in its eyes.

import { describe, expect, it } from 'vitest';
import { eyeEffects } from './balance.ts';
import { watchDrives } from './chemistry.ts';
import { thingCard } from './describe.ts';
import { defaultGenome } from './genome.ts';
import { createSim, restShare, run, step, visibility, whyNoSleep } from './sim.ts';
import { wakesWithin } from './things/light.ts';
import { noWidening, ticks } from './testkit.ts';
import type { KindName, SimState, WorldObject } from './types.ts';
import { CLASSES, DRIVES, TICK_HZ } from './types.ts';
import { CLASS_DEFS, plantShare, sensesOf } from './world.ts';

const thing = (s: SimState, kind: KindName): WorldObject => s.objects.find((o) => o.kind === kind)!;
const toggle = (s: SimState, kind: KindName): void => void step(s, [{ type: 'toggle', id: thing(s, kind).id }]);

describe('senses', () => {
  it('every light catches the eye itself and lights up the things near it, the nearer the more', () => {
    const g = defaultGenome();
    for (const kind of ['candle', 'lamp'] as const) {
      // (11/22: a light also widens its sight, and the eye's reach with it: that has its own test, wl.test.ts. Set aside here.)
      const s = createSim(1, noWidening(), 'full');
      const src = thing(s, kind);
      const others = s.objects.filter((o) => o !== src && o.present);
      const x = s.critters[0].pet.x;
      const before = others.map((o) => visibility(s, s.critters[0], o));
      const ownBefore = visibility(s, s.critters[0], src);
      toggle(s, kind);
      // Same spot, and the switching-on catch set aside: only the light differs.
      s.critters[0].pet.x = x;
      src.catchAt = -1;
      const light = sensesOf(src.cls).light!(g);
      expect(light.range, kind).toBeGreaterThan(0);
      others.forEach((o, i) => {
        const expected = light.lights * Math.max(0, 1 - Math.abs(src.x - o.x) / light.range);
        expect(visibility(s, s.critters[0], o) - before[i], `${kind} on ${o.kind}`).toBeCloseTo(expected, 3);
      });
      expect(visibility(s, s.critters[0], src) - ownBefore, kind).toBeCloseTo(light.glow + (sensesOf(src.cls).moves ? g.brain.movementPull : 0), 6);
    }
  });

  it('within any light (the candle’s only close to it: SL), rest and sleep ease tiredness at that light’s share, and it won’t go to sleep there by itself', () => {
    const g = defaultGenome();
    for (const kind of ['candle', 'lamp'] as const) {
      const s = createSim(1, undefined, 'full');
      toggle(s, kind);
      const src = thing(s, kind);
      const light = sensesOf(src.cls).light!(g);
      s.critters[0].pet.x = src.x + wakesWithin(light) / 2;
      expect(restShare(s, s.critters[0]), kind).toBe(light.restShare);
      expect(whyNoSleep(s, s.critters[0], s.critters[0].pet.x), kind).toBe(kind);
      s.critters[0].pet.x = src.x + light.range + 20;
      if (Math.abs(s.critters[0].pet.x - src.x) > light.range && !s.objects.some((o) => o !== src && sensesOf(o.cls).light)) expect(restShare(s, s.critters[0]), kind).toBe(1);
    }
  });

  it('a sound keeps it awake within its range (the music)', () => {
    const g = defaultGenome();
    const s = createSim(1, undefined, 'full');
    toggle(s, 'jambox');
    const box = thing(s, 'jambox');
    expect(CLASSES[box.cls]).toBe('playing jambox');
    const sound = sensesOf(box.cls).sound!(g);
    expect(sound.pull).toBe(g.world.musicDrawsEye);
    expect(whyNoSleep(s, s.critters[0], box.x - sound.keepsAwake + 1)).toBe('jambox');
  });

  it('the lava lamp’s blobs move: on, it catches the eye like anything moving, on top of its glow', () => {
    const g = defaultGenome();
    const s = createSim(1, noWidening(), 'full');
    const lamp = thing(s, 'lamp');
    const off = visibility(s, s.critters[0], lamp);
    toggle(s, 'lamp');
    s.critters[0].pet.x = createSim(1, undefined, 'full').critters[0].pet.x;
    lamp.catchAt = -1;
    expect(CLASS_DEFS['glowing lamp'].senses?.moves).toBeTruthy();
    expect(visibility(s, s.critters[0], lamp) - off).toBeCloseTo(g.brain.movementPull + g.world.lampDrawsEye, 6);
    // The most eye-catching thing that stays that way: above the flame, and above anything moving.
    expect(g.brain.movementPull + g.world.lampDrawsEye).toBeGreaterThan(g.world.flameDrawsEye);
  });

  it('every way of catching the eye says which sense it is about, and the cards say what each thing gives off', () => {
    const g = defaultGenome();
    const eyes = eyeEffects(g);
    for (const e of eyes) expect(['near', 'motion', 'light', 'sound', 'smell', 'colour', 'you'], e.how).toContain(e.sense);
    expect(eyes.some((e) => e.source === 'Lava lamp' && e.sense === 'motion')).toBe(true);
    expect(eyes.filter((e) => e.sense === 'light' && e.kind === 'light').map((e) => e.source).sort()).toEqual(['Candle', 'Lava lamp', 'Torch']);
    expect(thingCard(g, 'candle').lines.join('\n')).toMatch(/gives off light/);
    expect(thingCard(g, 'lamp').lines.join('\n')).toMatch(/moves by itself \(its blobs rise and fall\)/);
    expect(thingCard(g, 'jambox').lines.join('\n')).toMatch(/makes a sound/);
    expect(thingCard(g, 'soup').lines.join('\n')).toMatch(/smells/);
    expect(thingCard(g, 'plant').lines.join('\n')).toMatch(/its colour catches its eye/);
  });
});

describe('in sight, not looking', () => {
  it('the plant in its eyes eases loneliness at half a look’s rate a second, and a proper look gives all of it', () => {
    const g = defaultGenome();
    const LONELY = DRIVES.indexOf('loneliness');
    const seen: number[] = [];
    const looked: number[] = [];
    // (Read as the change lands: the plant may have grown earlier in the same tick.)
    let s = createSim(1, undefined, 'full');
    const share = (): number => plantShare(g, thing(s, 'plant').state);
    watchDrives((_t, d, change, note) => {
      if (d !== LONELY) return;
      if (note === 'had the plant in sight') seen.push(-change / share());
      if (note === 'looked at the plant') looked.push(-change / share());
    });
    for (let seed = 1; seed <= 8 && (seen.length === 0 || looked.length === 0); seed++) {
      s = createSim(seed, undefined, 'full');
      for (let t = 0; t < ticks(300); t++) step(s);
    }
    watchDrives(null);
    expect(seen.length).toBeGreaterThan(0);
    expect(looked.length).toBeGreaterThan(0);
    // (Company doesn't wear thin, so every tick is the full rate. Loneliness can't go below 0: take the largest.)
    expect(Math.max(...seen)).toBeCloseTo((g.brain.seenShare * g.world.plantLookCompanyPerSec) / TICK_HZ, 8);
    expect(Math.max(...looked)).toBeCloseTo(g.world.plantLookCompanyPerSec / TICK_HZ, 8);
  });

  it('turned off (seenShare 0), being in sight gives nothing', () => {
    const g = defaultGenome();
    g.brain.seenShare = 0;
    let seen = 0;
    watchDrives((_t, _d, _c, note) => {
      if (note.endsWith(' in sight')) seen++;
    });
    const s = createSim(3, g, 'full');
    run(s, ticks(300));
    watchDrives(null);
    expect(seen).toBe(0);
  });
});
