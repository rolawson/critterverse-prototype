import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { createSim, deserialize, inSight, run, serialize, step } from './sim.ts';
import { teachName, ticks } from './testkit.ts';
import { asVersion6Save } from './testkit.ts';
import type { Command, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';

/** A fixed script of player inputs, keyed by tick. */
function script(tick: number): Command[] {
  if (tick === 30) return [{ type: 'point', cls: 1 }];
  if (tick === 45) return [{ type: 'listen' }];
  if (tick === 55) return [{ type: 'say', text: 'ball' }];
  if (tick === 120) return [{ type: 'pat' }];
  if (tick === 200) return [{ type: 'scold' }];
  if (tick === 260) return [{ type: 'say', text: 'push ball' }];
  if (tick === 300) return [{ type: 'call' }];
  if (tick === 310) return [{ type: 'say', text: 'spot' }];
  if (tick === 330) return [{ type: 'say', text: 'wake up' }];
  if (tick === 350) return [{ type: 'pat' }];
  if (tick % 97 === 0) return [{ type: 'point', cls: tick % 3 }];
  return [];
}

function play(s: SimState, from: number, to: number): void {
  for (let t = from; t < to; t++) step(s, script(t));
}

describe('determinism', () => {
  it('gives the same run for the same seed and the same inputs', () => {
    const a = createSim(42);
    const b = createSim(42);
    play(a, 0, 1500);
    play(b, 0, 1500);
    expect(serialize(a)).toBe(serialize(b));
  });

  it('gives a different run for a different seed', () => {
    const a = createSim(42);
    const b = createSim(43);
    play(a, 0, 600);
    play(b, 0, 600);
    expect(serialize(a)).not.toBe(serialize(b));
  });

  it('carries on identically after a save and load', () => {
    const original = createSim(7);
    play(original, 0, 700);
    const loaded = deserialize(serialize(original));
    play(original, 700, 1400);
    play(loaded, 700, 1400);
    expect(serialize(loaded)).toBe(serialize(original));
  });

  it('keeps its whole state as plain data', () => {
    const s = createSim(3);
    play(s, 0, 400);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    // No value JSON would silently mangle.
    expect(serialize(s)).not.toMatch(/null|NaN|Infinity/);
  });

  it('refuses a save it cannot read', () => {
    expect(() => deserialize('{"version":99}')).toThrow();
    const s = createSim(1);
    play(s, 0, 50);
    const missingPart = JSON.parse(serialize(s));
    delete missingPart.critters[0].lang.listening;
    expect(() => deserialize(JSON.stringify(missingPart))).toThrow();
    const wrongSize = JSON.parse(serialize(s));
    wrongSize.critters[0].brain.decision.excFast.pop();
    expect(() => deserialize(JSON.stringify(wrongSize))).toThrow();
    step(s, [{ type: 'say', text: 'ball' }]);
    const noCount = JSON.parse(serialize(s));
    delete noCount.critters[0].lang.words[0].timesHeard;
    expect(() => deserialize(JSON.stringify(noCount))).toThrow();
    const halfAction = JSON.parse(serialize(s));
    halfAction.critters[0].pet.previousAction = 1.5;
    expect(() => deserialize(JSON.stringify(halfAction))).toThrow();
  });

  it('loads a save from an older build by filling in missing genome numbers', () => {
    const s = createSim(1);
    play(s, 0, 50);
    const old = JSON.parse(serialize(s));
    delete old.critters[0].genome.lang.arrivalWeight;
    delete old.critters[0].genome.body.standOff;
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.critters[0].genome.lang.arrivalWeight).toBe(defaultGenome().lang.arrivalWeight);
    step(loaded, [{ type: 'listen' }]);
    run(loaded, 5);
    step(loaded, [{ type: 'say', text: 'ball' }]);
    run(loaded, 300);
    expect(serialize(loaded)).not.toMatch(/null|NaN|Infinity/);
  });

  it('refuses a save from before the pet could have a name', () => {
    const s = createSim(1);
    play(s, 0, 50);
    const old = JSON.parse(asVersion6Save(s));
    old.version = 1;
    expect(() => deserialize(JSON.stringify(old))).toThrow();
  });

  it('saves and loads a pet with a name and a word on its mind', () => {
    const s = createSim(4);
    run(s, ticks(5));
    teachName(s, 'spot');
    step(s, [{ type: 'say', text: 'wake up' }]);
    const loaded = deserialize(serialize(s));
    run(s, ticks(30));
    run(loaded, ticks(30));
    expect(serialize(loaded)).toBe(serialize(s));
  });

  it('shrugs off a command with the wrong kind of text', () => {
    const s = createSim(1);
    run(s, 10);
    expect(() => step(s, [{ type: 'say', text: 42 as unknown as string }])).not.toThrow();
    expect(s.critters[0].lang.words).toEqual([]);
  });
});

describe('a newborn', () => {
  it('knows no words', () => {
    const s = createSim(1);
    run(s, ticks(30));
    expect(s.critters[0].lang.words).toEqual([]);
  });

  it('picks one object and one of the nine actions', () => {
    const s = createSim(1);
    run(s, 5);
    expect(s.critters[0].pet.attention).toBeGreaterThanOrEqual(0);
    expect(s.critters[0].pet.attention).toBeLessThan(CLASSES.length);
    expect(s.critters[0].pet.action).toBeGreaterThanOrEqual(0);
    expect(s.critters[0].pet.action).toBeLessThan(VERBS.length);
  });

  it('tries a variety of things when left alone', () => {
    const seen = new Set<string>();
    const s = createSim(5);
    for (const e of run(s, ticks(180))) if (e.type === 'decided') seen.add(e.verb);
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });
});

describe('the genome', () => {
  it('is where the tunable numbers come from', () => {
    const still = defaultGenome();
    for (const d of DRIVES) still.chem.drives[d].driftPerSec = 0;
    still.chem.drives.hunger.start = 0.2;
    // (Effort costs no hunger: Rob, 11/21, walking and every action through the body's converter.)
    still.body.hungerPerEffort = 0;
    // Take away everything that could change hunger: it must then stay exactly where it started.
    const s = createSim(1, still);
    s.objects.find((o) => CLASSES[o.cls] === 'food')!.present = false;
    run(s, 50);
    expect(s.critters[0].chem.drives[DRIVES.indexOf('hunger')]).toBeCloseTo(0.2, 10);

    const hungry = defaultGenome();
    hungry.chem.drives.hunger.start = 0.2;
    hungry.chem.drives.hunger.driftPerSec = 0.05;
    hungry.body.hungerPerEffort = 0;
    const h = createSim(1, hungry);
    h.objects.find((o) => CLASSES[o.cls] === 'food')!.present = false;
    run(h, 50);
    expect(h.critters[0].chem.drives[DRIVES.indexOf('hunger')]).toBeCloseTo(0.45, 5);
  });

  it('is copied into the pet, so changing the original later changes nothing', () => {
    const g = defaultGenome();
    const s = createSim(1, g);
    g.brain.learnRate = 999;
    expect(s.critters[0].genome.brain.learnRate).not.toBe(999);
  });

  it('survives an instinct that names something that does not exist', () => {
    const g = defaultGenome();
    g.brain.instincts.push({ tract: 'decision', input: 'see:dragon', output: 'fly', weight: 1 });
    const s = createSim(1, g);
    expect(() => run(s, 100)).not.toThrow();
  });
});

describe('the player', () => {
  it('cannot point at food that has been eaten', () => {
    const s = createSim(1);
    run(s, 5);
    s.objects.find((o) => CLASSES[o.cls] === 'food')!.present = false;
    step(s, [{ type: 'point', cls: CLASSES.indexOf('food') }]);
    expect(s.critters[0].brain.pointed[CLASSES.indexOf('food')]).toBe(0);
  });

  it('draws the pet\'s eye by snapping, and less often by pointing (TP, Rob: a tap is much weaker than a Snap)', () => {
    const looked = { point: 0, snap: 0 };
    for (const how of ['point', 'snap'] as const)
    for (let seed = 1; seed <= 20; seed++) {
      const s = createSim(seed);
      run(s, ticks(8));
      const target = (s.critters[0].pet.attention + 1) % s.objects.length;
      // You can't point at an empty plate: wait for the food to come back. (Thirteenth pass: nor at a thing it can't see
      // from where it is, so wait for that too, as a person told "it can't see that from here" would.)
      for (let i = 0; i < 600 && !(s.objects[target].present && inSight(s, s.critters[0], s.objects[target].x)); i++) step(s);
      step(s, [{ type: how, cls: target }]);
      run(s, ticks(1));
      if (s.critters[0].pet.attention === target) looked[how]++;
    }
    expect(looked.snap).toBeGreaterThanOrEqual(14);
    expect(looked.point).toBeLessThan(looked.snap);
    expect(looked.point).toBeGreaterThanOrEqual(6);
  });
});
