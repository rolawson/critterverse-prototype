// FR (Rob, 11/29: "critters rarely seem to get upset"): upset from wanting. A need that shows (hungry or tired, not lonely)
// makes it cranky while it is awake; a try that fails upsets it; being woken by anything but itself wakes it cranky. None of
// it teaches. Every number is read from the genome, never written here.

import { afterEach, describe, expect, it } from 'vitest';
import { feelingEffects } from './balance.ts';
import { watchDrives } from './chemistry.ts';
import { bodyCard } from './describe.ts';
import { defaultGenome } from './genome.ts';
import { setHarmDial } from './harm.ts';
import { applyEffect } from './effects.ts';
import { createSim, step } from './sim.ts';
import { affordanceFor } from './things/affordance.ts';
import { wakeUp } from './sleep.ts';
import { ticks } from './testkit.ts';
import { thwarted, tickWanting } from './wanting.ts';
import type { Critter, DriveName, SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';

afterEach(() => {
  setHarmDial(1);
  watchDrives(null);
});

const D = (d: DriveName): number => DRIVES.indexOf(d);
const level = (me: Critter, d: DriveName): number => me.chem.drives[D(d)];

/** One critter in a calm, awake room: every feeling at 0, so nothing is past its line. */
function calm(): { s: SimState; me: Critter } {
  const s = createSim(1, undefined, 'full');
  const me = s.critters[0];
  for (let d = 0; d < DRIVES.length; d++) me.chem.drives[d] = 0;
  me.pet.asleep = false;
  me.pet.attention = -1;
  return { s, me };
}

/** Call `tickWanting` for this many seconds, holding hunger and tiredness where they are. */
function wantFor(s: SimState, me: Critter, sec: number): void {
  const held = [level(me, 'hunger'), level(me, 'tiredness'), level(me, 'loneliness')];
  for (let k = 0; k < ticks(sec); k++) {
    tickWanting(s, me);
    me.chem.drives[D('hunger')] = held[0];
    me.chem.drives[D('tiredness')] = held[1];
    me.chem.drives[D('loneliness')] = held[2];
  }
}

/** How far past its line (0 at the line, 1 at the top) a need at `at` is. */
const excess = (me: Critter, d: 'hunger' | 'tiredness', at: number): number => {
  const line = me.genome.lang.feelAbove[d];
  return (at - line) / (1 - line);
};

describe('FR 1: a need that shows makes it cranky, slowly', () => {
  it('upset rises by about rate × how far past the line × the seconds', () => {
    const { s, me } = calm();
    const g = me.genome;
    const at = g.lang.feelAbove.hunger + (1 - g.lang.feelAbove.hunger) / 2;
    me.chem.drives[D('hunger')] = at;
    wantFor(s, me, 10);
    const want = g.chem.wantUpsetPerSec * excess(me, 'hunger', at) * 10;
    expect(want).toBeLessThan(g.chem.wantUpsetUpTo);
    expect(level(me, 'distress')).toBeGreaterThan(want * 0.95);
    expect(level(me, 'distress')).toBeLessThan(want * 1.05);
  });

  it('tiredness does the same; the further past the line, the faster', () => {
    const { s, me } = calm();
    const g = me.genome;
    const line = g.lang.feelAbove.tiredness;
    me.chem.drives[D('tiredness')] = line + (1 - line) * 0.25;
    wantFor(s, me, 10);
    const lo = level(me, 'distress');
    const t = calm();
    t.me.chem.drives[D('tiredness')] = line + (1 - line) * 0.75;
    wantFor(t.s, t.me, 10);
    expect(lo).toBeGreaterThan(0);
    expect(level(t.me, 'distress')).toBeGreaterThan(lo * 2.5);
  });

  it('wanting alone stops at wantUpsetUpTo', () => {
    const { s, me } = calm();
    const g = me.genome;
    me.chem.drives[D('hunger')] = 1;
    me.chem.drives[D('tiredness')] = 1;
    wantFor(s, me, Math.ceil((g.chem.wantUpsetUpTo / g.chem.wantUpsetPerSec) * 2) + 5);
    expect(level(me, 'distress')).toBeCloseTo(g.chem.wantUpsetUpTo, 6);
    // (Already past the cap from something else, wanting adds nothing.)
    me.chem.drives[D('distress')] = Math.min(1, g.chem.wantUpsetUpTo + 0.1);
    const before = level(me, 'distress');
    wantFor(s, me, 5);
    expect(level(me, 'distress')).toBe(before);
  });

  it('nothing while it sleeps, or dead', () => {
    const { s, me } = calm();
    me.chem.drives[D('hunger')] = 1;
    me.pet.asleep = true;
    wantFor(s, me, 10);
    expect(level(me, 'distress')).toBe(0);
    me.pet.asleep = false;
    me.pet.dead = true;
    wantFor(s, me, 10);
    expect(level(me, 'distress')).toBe(0);
  });

  it('nothing below the line, or at it', () => {
    const { s, me } = calm();
    const g = me.genome;
    me.chem.drives[D('hunger')] = g.lang.feelAbove.hunger;
    me.chem.drives[D('tiredness')] = g.lang.feelAbove.tiredness * 0.5;
    wantFor(s, me, 10);
    expect(level(me, 'distress')).toBe(0);
  });

  it('nothing with wantUpsetPerSec at 0', () => {
    const { s, me } = calm();
    me.genome.chem.wantUpsetPerSec = 0;
    me.chem.drives[D('hunger')] = 1;
    me.chem.drives[D('tiredness')] = 1;
    wantFor(s, me, 10);
    expect(level(me, 'distress')).toBe(0);
  });

  it('lonely makes it sad, not cranky: loneliness high with hunger and tiredness under their lines does nothing', () => {
    const { s, me } = calm();
    const g = me.genome;
    me.chem.drives[D('loneliness')] = 1;
    me.chem.drives[D('hunger')] = g.lang.feelAbove.hunger * 0.9;
    me.chem.drives[D('tiredness')] = g.lang.feelAbove.tiredness * 0.9;
    wantFor(s, me, 10);
    expect(level(me, 'distress')).toBe(0);
  });

  it('no punishment comes of it', () => {
    const { s, me } = calm();
    me.chem.drives[D('hunger')] = 1;
    me.chem.drives[D('tiredness')] = 1;
    const before = me.chem.punishment;
    wantFor(s, me, 10);
    expect(level(me, 'distress')).toBeGreaterThan(0);
    expect(me.chem.punishment).toBe(before);
  });

  it('the harm dial scales it', () => {
    const { s, me } = calm();
    me.chem.drives[D('hunger')] = 1;
    wantFor(s, me, 10);
    const full = level(me, 'distress');
    setHarmDial(0.5);
    const t = calm();
    t.me.chem.drives[D('hunger')] = 1;
    wantFor(t.s, t.me, 10);
    expect(level(t.me, 'distress')).toBeCloseTo(full * 0.5, 6);
  });
});

describe('FR 2: quiet, like a drift', () => {
  it("the measure's drive watcher isn't told (like LK's upset with a hurt): wanting, a failed try, being woken", () => {
    const heard: string[] = [];
    watchDrives((_t, d, _c, source) => {
      if (d === D('distress')) heard.push(source);
    });
    const { s, me } = calm();
    me.chem.drives[D('hunger')] = 1;
    wantFor(s, me, 2);
    thwarted(me);
    me.chem.drives[D('tiredness')] = 0.6;
    me.pet.asleep = true;
    wakeUp(s, me, [], 'you');
    expect(level(me, 'distress')).toBeGreaterThan(0);
    expect(heard).toEqual([]);
  });
});

describe('FR 3: a try that fails', () => {
  /** On its way to the doll (approach phase), every feeling at 0. */
  function goingForDoll(): { s: SimState; me: Critter; doll: ReturnType<typeof dollOf> } {
    const s = createSim(3, undefined, 'full');
    const me = s.critters[0];
    for (let d = 0; d < DRIVES.length; d++) me.chem.drives[d] = 0;
    const doll = dollOf(s);
    me.pet.x = doll.x - 60;
    me.pet.attention = CLASSES.indexOf('doll');
    me.pet.target = doll.id;
    me.pet.action = VERBS.indexOf('rest');
    me.pet.phase = 'approach';
    me.pet.phaseTicks = 0;
    me.pet.effectDone = false;
    me.brain.redecideAt = -1;
    return { s, me, doll };
  }
  const dollOf = (s: SimState) => s.objects.find((o) => o.kind === 'doll' && o.present)!;

  it('the thing it went for taken away: upset rises by thwartUpset, no punishment', () => {
    const { s, me, doll } = goingForDoll();
    const g = me.genome;
    for (let k = 0; k < 3; k++) step(s);
    expect(me.pet.phase).toBe('approach');
    const before = level(me, 'distress');
    doll.present = false;
    doll.returnsAt = -1;
    const ev: SimEvent[] = step(s);
    expect(g.chem.thwartUpset).toBeGreaterThan(0);
    expect(level(me, 'distress') - before).toBeGreaterThan(g.chem.thwartUpset * 0.95);
    expect(level(me, 'distress') - before).toBeLessThan(g.chem.thwartUpset * 1.05);
    expect(me.chem.punishment).toBe(0);
    expect(ev.some((e) => e.type === 'punishment')).toBe(false);
  });

  it('the harm dial scales it', () => {
    setHarmDial(0.5);
    const { s, me, doll } = goingForDoll();
    step(s);
    const before = level(me, 'distress');
    doll.present = false;
    doll.returnsAt = -1;
    step(s);
    const rose = level(me, 'distress') - before;
    expect(rose).toBeGreaterThan(me.genome.chem.thwartUpset * 0.5 * 0.95);
    expect(rose).toBeLessThan(me.genome.chem.thwartUpset * 0.5 * 1.05);
  });

  it('thwartUpset at 0 turns it off', () => {
    const { s, me, doll } = goingForDoll();
    me.genome.chem.thwartUpset = 0;
    step(s);
    doll.present = false;
    doll.returnsAt = -1;
    step(s);
    expect(level(me, 'distress')).toBeLessThan(0.01);
  });

  it('it gives up getting there (the timeout path): upset rises by thwartUpset once', () => {
    const { s, me } = goingForDoll();
    const g = me.genome;
    // (Held where it can never arrive: walking is stood still, the go times out.)
    me.pet.phaseTicks = ticks(g.body.approachTimeoutSec) + 1;
    me.pet.x = dollOf(s).x - 150;
    const before = level(me, 'distress');
    step(s);
    const rose = level(me, 'distress') - before;
    expect(rose).toBeGreaterThan(g.chem.thwartUpset * 0.95);
    expect(rose).toBeLessThan(g.chem.thwartUpset * 1.05);
  });
});

describe('FR 4: woken by anything but itself', () => {
  function asleepAt(tired: number): { s: SimState; me: Critter } {
    const { s, me } = calm();
    me.chem.drives[D('tiredness')] = tired;
    me.pet.asleep = true;
    return { s, me };
  }

  it("woken by you: upset rises by wokenUpset × how tired it still is (0.6); by the other critter too", () => {
    for (const by of ['you', 'other'] as const) {
      const { s, me } = asleepAt(0.6);
      wakeUp(s, me, [], by);
      expect(level(me, 'distress')).toBeCloseTo(me.genome.chem.wokenUpset * 0.6, 6);
      expect(me.chem.punishment).toBe(0);
    }
  });

  it('the harm dial scales it', () => {
    setHarmDial(0.5);
    const { s, me } = asleepAt(0.6);
    wakeUp(s, me, [], 'you');
    expect(level(me, 'distress')).toBeCloseTo(me.genome.chem.wokenUpset * 0.6 * 0.5, 6);
  });

  it('waking by itself raises nothing', () => {
    const { s, me } = asleepAt(0.6);
    wakeUp(s, me, [], 'itself');
    expect(level(me, 'distress')).toBe(0);
  });

  it('wokenUpset at 0 turns it off', () => {
    const { s, me } = asleepAt(0.6);
    me.genome.chem.wokenUpset = 0;
    wakeUp(s, me, [], 'you');
    expect(level(me, 'distress')).toBe(0);
  });
});

describe('FR 5: the balance sheet and the description say so', () => {
  it('feelingEffects has the three new upset rows, with the genome numbers', () => {
    const g = createSim(1).critters[0].genome;
    const rows = feelingEffects(g).filter((e) => e.feeling === 'distress' && e.who === 'body');
    const wanting = rows.find((e) => e.how.startsWith('hungry or tired for a while'));
    const failed = rows.find((e) => e.how.startsWith('a try that fails'));
    const woken = rows.find((e) => e.how.startsWith('woken up by you'));
    expect(wanting).toMatchObject({ per: 'second', quiet: true });
    expect(wanting!.amount).toBeCloseTo(g.chem.wantUpsetPerSec, 4);
    expect(failed).toMatchObject({ per: 'go', quiet: true });
    expect(failed!.amount).toBeCloseTo(g.chem.thwartUpset, 4);
    expect(woken).toMatchObject({ per: 'go', quiet: true });
    expect(woken!.amount).toBeCloseTo(g.chem.wokenUpset, 4);
  });

  it('the body card has the three lines, and drops each when its number is 0', () => {
    const g = createSim(1).critters[0].genome;
    const lines = bodyCard(g).lines;
    expect(lines.some((l) => l.startsWith('wanting makes it cranky') && l.includes(`${g.chem.wantUpsetPerSec} a second`) && l.includes(`${g.chem.wantUpsetUpTo}`))).toBe(true);
    expect(lines.some((l) => l.startsWith('a try that fails upsets it') && l.includes(`${g.chem.thwartUpset}`))).toBe(true);
    expect(lines.some((l) => l.startsWith('woken by you') && l.includes(`${g.chem.wokenUpset}×`))).toBe(true);
    g.chem.wantUpsetPerSec = 0;
    g.chem.thwartUpset = 0;
    g.chem.wokenUpset = 0;
    const off = bodyCard(g).lines;
    expect(off.some((l) => l.startsWith('wanting makes it cranky') || l.startsWith('a try that fails') || l.startsWith('woken by you'))).toBe(false);
  });
});


describe('FR 6: hungry, it ate something that eases no hunger', () => {
  /** Nothing builds up by itself and effort costs nothing, so a test sees only what the go does. */
  function still(change?: (g: Critter['genome']) => void): Critter['genome'] {
    const g = defaultGenome();
    for (const d of DRIVES) g.chem.drives[d].driftPerSec = 0;
    g.chem.boredomBareTimes = 1;
    g.low.deathAfterSec = 0;
    g.body.tirePerEffort = 0;
    g.body.hungerPerEffort = 0;
    g.body.actSeconds.wait = 600;
    // (FR's other two rules off: this block is about the one.)
    g.chem.wantUpsetPerSec = 0;
    g.chem.wokenUpset = 0;
    change?.(g);
    return g;
  }

  /** Eat it once, straight through `applyEffect` (so what it chooses to do doesn't matter), at this hunger. How far upset rose, and the punishment. */
  function eatAt(cls: string, kind: string, hunger: number, change?: (g: Critter['genome']) => void, state?: string): { rose: number; punished: number } {
    const s = createSim(2, still(change), 'full');
    const me = s.critters[0];
    const o = s.objects.find((x) => x.kind === kind)!;
    if (state) {
      o.state = state;
      o.cls = CLASSES.indexOf(cls as (typeof CLASSES)[number]);
    }
    for (let d = 0; d < DRIVES.length; d++) me.chem.drives[d] = 0;
    me.chem.drives[D('hunger')] = hunger;
    me.chem.punishment = 0;
    me.pet.asleep = false;
    me.pet.x = o.x;
    const aff = affordanceFor(s, me, 'eat', o);
    expect(aff).not.toBeNull();
    const before = level(me, 'distress');
    applyEffect(s, me, 'eat', o, aff!, []);
    return { rose: level(me, 'distress') - before, punished: me.chem.punishment };
  }

  const g0 = defaultGenome();
  const line = g0.lang.feelAbove.hunger;
  const ramp = g0.lang.feelRamp;
  /** The FR part alone: the same go with thwartUpset on, less the same go with it at 0 (where only the yuck lands). */
  function frPart(cls: string, kind: string, hunger: number, state?: string): number {
    const on = eatAt(cls, kind, hunger, undefined, state);
    const off = eatAt(cls, kind, hunger, (g) => { g.chem.thwartUpset = 0; }, state);
    return on.rose - off.rose;
  }

  it('hungry well past the line, it licks the lava lamp: the yuck plus thwartUpset, and no punishment of its own', () => {
    expect(line + ramp).toBeLessThanOrEqual(1);
    const T = g0.chem.thwartUpset;
    expect(T).toBeGreaterThan(0);
    const on = eatAt('lamp', 'lamp', line + ramp);
    const off = eatAt('lamp', 'lamp', line + ramp, (g) => { g.chem.thwartUpset = 0; });
    expect(off.rose).toBeGreaterThan(0);
    expect(off.rose).toBeGreaterThan(g0.world.toyBite * 0.5);
    expect(off.rose).toBeLessThan(g0.world.toyBite * 1.5);
    expect(on.rose - off.rose).toBeGreaterThan(T * 0.95);
    expect(on.rose - off.rose).toBeLessThan(T * 1.05);
    expect(on.punished).toBeCloseTo(off.punished, 9);
  });

  it('further past the line than feelRamp (hunger 0.9), it is no more than thwartUpset', () => {
    const T = g0.chem.thwartUpset;
    const rose = frPart('lamp', 'lamp', 0.9);
    expect(rose).toBeGreaterThan(T * 0.95);
    expect(rose).toBeLessThan(T * 1.05);
  });

  it('just past the line (half of feelRamp): about half of thwartUpset', () => {
    const T = g0.chem.thwartUpset;
    const rose = frPart('lamp', 'lamp', line + ramp / 2);
    expect(rose).toBeGreaterThan(T * 0.5 * 0.95);
    expect(rose).toBeLessThan(T * 0.5 * 1.05);
  });

  it('not hungry (under the line): only the yuck', () => {
    expect(Math.abs(frPart('lamp', 'lamp', line * 0.5))).toBeLessThan(1e-9);
    expect(Math.abs(frPart('lamp', 'lamp', 0))).toBeLessThan(1e-9);
  });

  it('hungry, it eats food that eases hunger (the fruit, the soup): no FR part', () => {
    expect(Math.abs(frPart('fruit', 'fruit', line + ramp))).toBeLessThan(1e-9);
    expect(Math.abs(frPart('soup', 'soup', line + ramp))).toBeLessThan(1e-9);
  });

  it("hungry, it drinks from the fountain (a drink; it does ease some hunger): no FR part", () => {
    expect(Math.abs(frPart('fountain', 'fountain', line + ramp))).toBeLessThan(1e-9);
  });

  it('hungry, it licks the empty bowl: thwartUpset (scaled by how hungry), no punishment of its own', () => {
    const T = g0.chem.thwartUpset;
    const rose = frPart('empty bowl', 'soup', line + ramp, 'empty');
    expect(rose).toBeGreaterThan(T * 0.95);
    expect(rose).toBeLessThan(T * 1.05);
    const half = frPart('empty bowl', 'soup', line + ramp / 2, 'empty');
    expect(half).toBeGreaterThan(T * 0.5 * 0.95);
    expect(half).toBeLessThan(T * 0.5 * 1.05);
  });

  it('the harm dial scales it', () => {
    const T = g0.chem.thwartUpset;
    setHarmDial(0.5);
    const rose = frPart('lamp', 'lamp', line + ramp);
    expect(rose).toBeGreaterThan(T * 0.5 * 0.95);
    expect(rose).toBeLessThan(T * 0.5 * 1.05);
  });
});
