// GA and GB, step 1: the frame for living things (research/ga-gb-rules.md section 1) and the place: the Hearth takes in
// the Garden behind its fence, the gate open, the Garden open to the sky, its beds soil; saves.

import { describe, expect, it } from 'vitest';
import { walkToward } from './movement.ts';
import { deserialize, deserializeWithNotes, serialize } from './save.ts';
import { createSim } from './sim.ts';
import { noDeath } from './testkit.ts';
import { underOpenSky, zoneAt } from './zones.ts';
import { FENCE } from './hearth.ts';
import { BEDS, PLACE, bedAt } from './garden.ts';
import { ROOMS } from './world.ts';
import { KINDS } from './types.ts';
import { ANIMAL_KINDS, LIVING_KINDS, PLANT_KINDS } from './living/kinds.ts';
import { livingThings, gardenView } from './living/index.ts';
import { POOLED } from './living/state.ts';
import type { SimState } from './types.ts';

const hearth = (seed = 1): SimState => createSim(seed, noDeath(), 'hearth');

describe('L: one frame for every living thing', () => {
  it('L1: every plant and animal is a kind, and a kind is data', () => {
    expect(Object.keys(LIVING_KINDS).sort()).toEqual(['apple', 'bee', 'brassica', 'corn', 'datulip', 'dayflower', 'goldfish', 'melon', 'rose', 'shufflebug', 'starfly', 'tomato', 'warb']);
    for (const k of PLANT_KINDS) {
      // (HT slice 2: the apple tree has two, its seed and the grown tree.)
      expect(k.phases.length).toBeGreaterThan(1);
      expect(k.maxPop).toBeGreaterThan(0);
      expect(k.spacing).toBeGreaterThan(0);
      expect(k.spawn.points.length).toBeGreaterThan(0);
    }
    for (const k of ANIMAL_KINDS) {
      expect(k.phases.map((p) => p.id)).toEqual(['egg', 'young', 'adult']);
      expect(k.instincts.length).toBeGreaterThan(2);
      expect(k.life.upkeepPerSec).toBeGreaterThan(0);
    }
  });

  it('L2a: plants have phases and no life force; animals have life force', () => {
    const s = hearth();
    for (const v of livingThings(s)) {
      if (v.is === 'plant') expect(v.force).toBeUndefined();
      if (v.is === 'animal') expect(v.force).toBeGreaterThan(0);
    }
    // (A critter has life, which stays as it is: no life force on it.)
    expect('force' in s.critters[0].pet).toBe(false);
  });

  it('L4: the flat rooms and the roaming room have no Garden and none of its things', () => {
    for (const room of ['classic', 'full', 'roam'] as const) {
      const s = createSim(1, noDeath(), room);
      expect(s.garden).toBeUndefined();
      expect(s.objects.some((o) => POOLED.includes(o.kind) || o.kind === 'mound' || o.kind === 'can')).toBe(false);
      expect(ROOMS[room].fences).toBeUndefined();
    }
    // (Today's potted plant stays in the Hearth as it was.)
    expect(ROOMS.hearth.things.filter((t) => t.kind === 'plant')).toHaveLength(1);
  });

  it('a new Hearth starts with its first living things, and every new kind has a name', () => {
    const s = hearth();
    const v = livingThings(s);
    expect(v.filter((t) => t.thing === 'tomatoplant')).toHaveLength(2);
    expect(v.filter((t) => t.thing === 'dayflower')).toHaveLength(3);
    expect(v.filter((t) => t.thing === 'goldfish')).toHaveLength(1);
    expect(v.filter((t) => t.thing === 'shufflebug')).toHaveLength(3);
    expect(gardenView(s)?.mound?.flat).toBe(false);
    expect(KINDS).toContain('mound');
  });
});

describe('the place: the Hearth takes in the Garden', () => {
  it('is as deep as the whole place, with the fence its gate open', () => {
    expect(ROOMS.hearth.depth).toBe(PLACE.depth);
    const f = ROOMS.hearth.fences?.[0];
    expect(f?.z).toBe(FENCE.z);
    expect(f?.gaps[0].x0).toBeLessThan(FENCE.gate.x);
    expect(f?.gaps[0].x1).toBeGreaterThan(FENCE.gate.x);
    // (The front hedge's gate, the way out to the rest of Hearthstead, is shut.)
    expect(ROOMS.hearth.place?.exits.every((e) => !e.open)).toBe(true);
  });

  it('the Garden is under open sky, and its beds are soil and zones of their own', () => {
    const place = ROOMS.hearth.place!;
    for (const b of BEDS) {
      const x = (b.rect.x0 + b.rect.x1) / 2;
      const z = (b.rect.z0 + b.rect.z1) / 2;
      expect(underOpenSky(place, x, z)).toBe(true);
      expect(zoneAt(place, x, z, 'ground')?.id).toBe(b.id);
      expect(bedAt(x, z)?.id).toBe(b.id);
    }
    expect(zoneAt(place, 126, 300, 'ground')?.id).toBe('garden');
    expect(bedAt(126, 250)).toBeUndefined();
  });

  it('a critter walks through the gate into the Garden, and never over the fence elsewhere', () => {
    const s = hearth();
    const me = s.critters[0];
    me.pet.x = 40;
    me.pet.z = 150;
    let crossedAt: number | undefined;
    for (let i = 0; i < 4000; i++) {
      const before = { x: me.pet.x, z: me.pet.z ?? 0 };
      if (walkToward(s, me, 40, 230)) break;
      const z = me.pet.z ?? 0;
      if (before.z < FENCE.z && z >= FENCE.z) crossedAt = (before.x + me.pet.x) / 2;
    }
    expect(me.pet.z).toBeCloseTo(230, 0);
    expect(crossedAt).toBeDefined();
    const gap = ROOMS.hearth.fences![0].gaps[0];
    expect(crossedAt!).toBeGreaterThanOrEqual(gap.x0);
    expect(crossedAt!).toBeLessThanOrEqual(gap.x1);
  });
});

describe('saves', () => {
  it('a Hearth with its Garden saves and loads as it was', () => {
    const s = hearth(3);
    const t = deserialize(serialize(s));
    expect(t.garden).toEqual(s.garden);
    expect(livingThings(t)).toEqual(livingThings(s));
  });

  it('a Hearth saved before the Garden (deck at 40) still loads, and gets its Garden', async () => {
    // (Node by name, as the scripts do: the project has no Node types. The save was made by this branch before GA, b08a88c.)
    const fs = (await import('node:fs' as string)) as { readFileSync(p: URL): Uint8Array };
    const zlib = (await import('node:zlib' as string)) as { gunzipSync(b: Uint8Array): { toString(enc: string): string } };
    const json = zlib.gunzipSync(fs.readFileSync(new URL('./fixtures/hearth-before-garden.json.gz', import.meta.url))).toString('utf8');
    const { state, notes } = deserializeWithNotes(json);
    expect(state.room).toBe('hearth');
    expect(state.critters).toHaveLength(2);
    expect(state.garden).toBeDefined();
    expect(notes.addedThings).toEqual(expect.arrayContaining(['mound', 'can', 'tomatoplant', 'goldfish']));
    // (HT slice 4: and the four bees and the warb. HT slice 5: and the five starflies.)
    expect(livingThings(state).filter((v) => v.is === 'animal').length).toBe(14);
    // (It runs on, and saves again.)
    const again = deserialize(serialize(state));
    expect(again.garden).toEqual(state.garden);
  });
});
