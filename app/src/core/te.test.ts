// TE (Rob, 11/23): "hot water can be made into very medicinal tea". A leaf, fruit or flower put down at hot water is used up
// with it and makes tea, the best remedy for soreness; cold tea soothes soreness a little less, upset and boredom more.

import { describe, expect, it } from 'vitest';
import { CLASSES, DRIVES, TICK_HZ } from './types.ts';
import type { Critter, SimEvent, SimState, WorldObject } from './types.ts';
import { createSim, deserialize, deserializeWithNotes, run, serialize, step } from './sim.ts';
import { applyEffect } from './effects.ts';
import { affordanceFor } from './things/affordance.ts';
import { feelingEffects } from './balance.ts';
import { COLD, HOT, traitOf } from './heat.ts';
import { FRUIT_STAGES } from './world.ts';
import { letGo } from './movement.ts';
import { togethers } from './reach.ts';
import { leavesOff, pullable } from './things/tea.ts';
import { tickFountain } from './things/fountain.ts';
import { setState } from './room.ts';
import { noDeath, runUntil, ticks } from './testkit.ts';

const full = (seed = 1): SimState => createSim(seed, noDeath(), 'full');
const thing = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind)!;
const me0 = (s: SimState): Critter => s.critters[0];
const w0 = (s: SimState) => me0(s).genome.world;
const leafyRoom = (): SimState => {
  const s = full();
  setState(thing(s, 'plant'), 'leafy');
  return s;
};
const pullOne = (s: SimState): WorldObject => {
  const o = pullable(s, thing(s, 'plant'))[0];
  step(s, [{ type: 'pull', id: o.id }]);
  return o;
};
const hot = (s: SimState): WorldObject => {
  const urn = thing(s, 'urn');
  urn.temp = 0.9;
  return urn;
};
const put = (s: SimState, o: WorldObject, x: number): SimEvent[] => step(s, [{ type: 'move', id: o.id, x }]);
const made = (ev: SimEvent[]): number => ev.filter((e) => e.type === 'tea').length;
const drink = (s: SimState): SimEvent[] => {
  const ev: SimEvent[] = [];
  const urn = thing(s, 'urn');
  applyEffect(s, me0(s), 'eat', urn, affordanceFor(s, me0(s), 'eat', urn)!, ev);
  return ev;
};

describe('TE: pulling parts off the plant', () => {
  it('a leaf once it is leafy, up to three off it at once, one at a time, beside the pot', () => {
    const s = full();
    const plant = thing(s, 'plant');
    expect(pullable(s, plant)).toEqual([]);
    setState(plant, 'leafy');
    for (let i = 0; i < 3; i++) {
      const o = pullOne(s);
      expect(o.kind).toBe('leaf');
      expect(o.present).toBe(true);
      expect(Math.abs(o.x - plant.x)).toBeLessThan(20);
      expect(leavesOff(s)).toBe(i + 1);
    }
    expect(pullable(s, plant)).toEqual([]);
    step(s, [{ type: 'pull', id: thing(s, 'leaf').id }]);
    expect(s.objects.filter((o) => o.kind === 'leaf' && o.present).length).toBe(3);
    expect(new Set(s.objects.filter((o) => o.kind === 'leaf').map((o) => Math.round(o.x))).size).toBe(3);
  });

  it('one kept in the ice box still counts as off the plant; one used up grows back after its time', () => {
    const s = leafyRoom();
    const o = pullOne(s);
    step(s, [{ type: 'icebox', id: o.id, put: true }]);
    expect(s.icebox).toContain(o.id);
    expect(leavesOff(s)).toBe(1);
    step(s, [{ type: 'icebox', id: o.id, put: false }]);
    const ev: SimEvent[] = [];
    applyEffect(s, me0(s), 'eat', o, affordanceFor(s, me0(s), 'eat', o)!, ev);
    expect(o.present).toBe(false);
    expect(leavesOff(s)).toBe(1);
    s.tick += w0(s).leafGrowsSec * TICK_HZ;
    expect(leavesOff(s)).toBe(0);
  });

  it('the flower, once it is out: the plant is spent and its fruit falls; one flower at a time', () => {
    const s = full();
    const plant = thing(s, 'plant');
    setState(plant, 'two fruit');
    const flower = pullable(s, plant).find((o) => o.kind === 'flower')!;
    const ev = step(s, [{ type: 'pull', id: flower.id }]);
    expect(flower.present).toBe(true);
    expect(plant.state).toBe('spent');
    expect(FRUIT_STAGES).toContain(plant.state);
    expect(ev.filter((e) => e.type === 'fruit' && e.what === 'fell').length).toBe(2);
    setState(plant, 'flower');
    expect(pullable(s, plant).some((o) => o.kind === 'flower')).toBe(false);
  });

  it('a picked flower is the plant\'s: bitter while well, medicine while low, and only the flower is gone', () => {
    const s = full();
    const plant = thing(s, 'plant');
    setState(plant, 'flower');
    const flower = pullable(s, plant).find((o) => o.kind === 'flower')!;
    step(s, [{ type: 'pull', id: flower.id }]);
    expect(affordanceFor(s, me0(s), 'eat', flower)!.note).toMatch(/bitter/);
    me0(s).pet.low[0] = 1;
    const a = affordanceFor(s, me0(s), 'eat', flower)!;
    expect(a.note).toMatch(/feels better/);
    applyEffect(s, me0(s), 'eat', flower, a, []);
    expect(flower.present).toBe(false);
    expect(plant.state).toBe('spent');
    expect(me0(s).pet.plantCureUntil).toBeGreaterThan(s.tick);
    expect(me0(s).pet.cureUntil).toBeGreaterThan(s.tick);
  });
});

describe('TE: making tea', () => {
  for (const kind of ['leaf', 'fruit', 'flower'] as const) {
    it(`a ${kind} put down at the hot urn: both used up, every drink left is tea`, () => {
      const s = full();
      const urn = hot(s);
      s.urn.drinks = 2;
      const o = thing(s, kind);
      o.present = true;
      if (kind === 'fruit') o.fellAt = s.tick;
      const ev = put(s, o, urn.x + 3);
      expect(made(ev)).toBe(1);
      expect(o.present).toBe(false);
      expect(urn.state).toBe('tea');
      expect(CLASSES[urn.cls]).toBe('tea');
      expect(s.urn.drinks).toBe(2);
      expect(traitOf(s, urn)).toBe(HOT);
      // Not twice.
      const again = thing(s, 'leaf');
      again.present = true;
      expect(made(put(s, again, urn.x))).toBe(0);
      expect(again.present).toBe(true);
    });
  }

  it('not in cold or tepid water, an empty urn, too far off, on another level, or with an overripe fruit', () => {
    for (const set of [
      (_s: SimState, u: WorldObject) => void (u.temp = 0.5),
      (_s: SimState, u: WorldObject) => void (u.temp = 0.1),
      (s: SimState, u: WorldObject) => { s.urn.drinks = 0; setState(u, 'empty'); },
    ]) {
      const s = full();
      const urn = hot(s);
      set(s, urn);
      const leaf = thing(s, 'leaf');
      leaf.present = true;
      expect(made(put(s, leaf, urn.x))).toBe(0);
      expect(leaf.present).toBe(true);
    }
    const s = full();
    const urn = hot(s);
    const leaf = thing(s, 'leaf');
    leaf.present = true;
    expect(made(put(s, leaf, urn.x + w0(s).teaRange + 1))).toBe(0);
    const fruit = thing(s, 'fruit');
    fruit.present = true;
    fruit.fellAt = s.tick;
    setState(fruit, 'overripe');
    expect(made(put(s, fruit, urn.x))).toBe(0);
    step(s, [{ type: 'move', id: urn.id, x: 200, onto: thing(s, 'platform').id }]);
    urn.temp = 0.9;
    expect(made(put(s, leaf, urn.x))).toBe(0);
  });

  it('a critter that puts one down there makes it too', () => {
    const s = full();
    const urn = hot(s);
    const leaf = thing(s, 'leaf');
    leaf.present = true;
    leaf.x = urn.x;
    me0(s).pet.x = urn.x;
    me0(s).pet.holding = leaf.id;
    const ev: SimEvent[] = [];
    letGo(s, me0(s), ev);
    expect(ev).toContainEqual({ type: 'tea', tick: s.tick, by: 'it', part: 'leaf', who: me0(s).id });
    expect(me0(s).pet.holding).toBe(-1);
  });

  it('really: water heated by the lit torch becomes hot, and a leaf makes it tea', () => {
    const s = full();
    const torch = thing(s, 'torch');
    const urn = thing(s, 'urn');
    step(s, [{ type: 'toggle', id: torch.id }]);
    step(s, [{ type: 'move', id: urn.id, x: torch.x }]);
    step(s, [{ type: 'move', id: torch.id, x: urn.x }]);
    // (TP: the critter is kept at the far end, as it may otherwise carry the urn off before it is hot.)
    const hot = (): boolean => {
      me0(s).pet.x = 335;
      return traitOf(s, urn) === HOT;
    };
    expect(runUntil(s, hot, ticks(400))).toBe(true);
    // (Whatever it did with the urn meanwhile.)
    me0(s).pet.holding = -1;
    urn.on = -1;
    const leaf = thing(s, 'leaf');
    leaf.present = true;
    expect(made(put(s, leaf, urn.x))).toBe(1);
  });

  it('the fountain adds nothing to it, it waters no plant, and it is empty once drunk', () => {
    const s = full();
    const urn = thing(s, 'urn');
    setState(urn, 'tea');
    s.urn.drinks = 1;
    const fountain = thing(s, 'fountain');
    urn.x = fountain.x + 5;
    urn.on = fountain.on;
    expect(togethers(s).some((t) => t.kind === 'urn and fountain')).toBe(false);
    for (let i = 0; i < 300; i++) tickFountain(s, []);
    expect([urn.state, s.urn.drinks]).toEqual(['tea', 1]);
    const ev = put(s, urn, thing(s, 'plant').x + 3);
    expect(ev.some((e) => e.type === 'watered')).toBe(false);
    drink(s);
    expect([urn.state, s.urn.drinks]).toEqual(['empty', 0]);
  });
});

describe('TE: what tea does', () => {
  const at = (temp: number): Record<string, number> => {
    const s = full();
    const urn = thing(s, 'urn');
    setState(urn, 'tea');
    urn.temp = temp;
    return affordanceFor(s, me0(s), 'eat', urn)!.drives as Record<string, number>;
  };

  it('hot or tepid, the best remedy for soreness; cold, soreness a little less, upset and boredom more', () => {
    expect(at(0.9)).toEqual(at(0.5));
    const [h, c] = [at(0.9), at(0.1)];
    expect(c.pain).toBeGreaterThan(h.pain);
    expect(c.pain).toBeLessThan(0.7 * h.pain);
    expect(c.distress).toBeLessThan(h.distress);
    expect(c.boredom).toBeLessThan(h.boredom);
    expect(c.hunger).toBe(h.hunger);
    // (One go of it eases soreness more than one go of anything else in the room, cold tea included.)
    const others = feelingEffects().filter((e) => e.feeling === 'pain' && e.dose < 0 && e.who === 'thing' && !e.how.includes('tea') && !e.how.startsWith('slept'));
    expect(Math.max(...others.map((e) => -e.dose))).toBeLessThan(-h.pain);
  });

  it('it mends a low state, starts the slow cure, and cold or hot it moves its body', () => {
    const s = full();
    const urn = hot(s);
    setState(urn, 'tea');
    const pain = (DRIVES as readonly string[]).indexOf('pain');
    me0(s).pet.low[pain] = 1;
    const t = me0(s).pet.temp;
    drink(s);
    expect(me0(s).pet.low[pain]).toBeCloseTo(1 - w0(s).teaMends, 6);
    expect(me0(s).pet.plantCureUntil).toBeGreaterThan(s.tick);
    expect(me0(s).pet.temp).toBeGreaterThan(t);
  });

  it('kept in the ice box, switched on, it goes cold', () => {
    const s = full();
    const urn = hot(s);
    setState(urn, 'tea');
    step(s, [{ type: 'icebox', id: urn.id, put: true }]);
    expect(s.icebox).toContain(urn.id);
    setState(thing(s, 'icebox'), 'on');
    run(s, ticks(40));
    step(s, [{ type: 'icebox', id: urn.id, put: false }]);
    expect([traitOf(s, urn), urn.state]).toEqual([COLD, 'tea']);
  });
});

describe('TE: saves', () => {
  it('tea, a pulled leaf and one growing back all come back', () => {
    const s = leafyRoom();
    const a = pullOne(s);
    const b = pullOne(s);
    const urn = hot(s);
    put(s, b, urn.x);
    expect(urn.state).toBe('tea');
    const back = deserialize(serialize(s));
    expect(thing(back, 'urn').state).toBe('tea');
    expect(back.objects.find((o) => o.id === a.id)!.present).toBe(true);
    expect(leavesOff(back)).toBe(2);
    expect(serialize(back)).toBe(serialize(deserialize(serialize(back))));
    run(back, 50);
  });

  it('a save from before gets the leaves and the flower, away, and the words for them can be learned', () => {
    const s = full(4);
    run(s, 200);
    const old = JSON.parse(serialize(s));
    old.objects = old.objects.filter((o: WorldObject) => o.kind !== 'leaf' && o.kind !== 'flower');
    const { state, notes } = deserializeWithNotes(JSON.stringify(old));
    expect(notes.addedThings.sort()).toEqual(['flower', 'leaf']);
    expect(state.objects.filter((o) => o.kind === 'leaf').map((o) => o.present)).toEqual([false, false, false]);
    for (const c of ['leaf', 'picked flower', 'tea']) expect(me0(state).genome.brain.instincts.some((g) => g.input === `hear:${c}`)).toBe(true);
    run(state, 50);
  });
});
