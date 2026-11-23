// After the twelfth pass's review (11/20): the jambox and the candle are on/off buttons, the "dying" warning ends with
// the danger, a thing held out of sight is not shown, and the throw's pointless-effort tiredness is a genome number.

import { describe, expect, it } from 'vitest';
import { defaultGenome, completeGenome } from './genome.ts';
import { inspect } from './inspect.ts';
import { createSim, deserialize, musicPlayedSec, run, serialize, step } from './sim.ts';
import { ticks, runUntil, preH3Layout } from './testkit.ts';
import { CLASS_DEFS, VERB_DEFS } from './world.ts';
import type { SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';

const D = (n: string) => DRIVES.indexOf(n as (typeof DRIVES)[number]);
const V = (n: string) => VERBS.indexOf(n as (typeof VERBS)[number]);
const C = (n: string) => CLASSES.indexOf(n as (typeof CLASSES)[number]);
const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;

function holdStill(s: SimState, sec: number): void {
  s.critters[0].pet.action = V('wait');
  s.critters[0].pet.phase = 'act';
  s.critters[0].brain.redecideAt = s.tick + ticks(sec);
}

describe('the jambox is an on/off button (Rob, 11/20)', () => {
  it('a press by you while it plays turns it off, and it is not started again', () => {
    const s = createSim(1, undefined, 'full');
    const box = thing(s, 'jambox');
    holdStill(s, 120);
    step(s, [{ type: 'toggle', id: box.id }]);
    expect(box.state).toBe('playing');
    run(s, ticks(5));
    const ev = step(s, [{ type: 'toggle', id: box.id }]);
    expect(box.state).toBe('off');
    expect(s.jam.until).toBe(-1);
    expect(ev.some((e) => e.type === 'music' && !e.on && e.by === 'you')).toBe(true);
    // Left alone, it stays off (the old 60 s does not come back).
    const later = run(s, ticks(70));
    expect(box.state).toBe('off');
    expect(later.some((e) => e.type === 'music')).toBe(false);
    // And one more press turns it on again.
    step(s, [{ type: 'toggle', id: box.id }]);
    expect(box.state).toBe('playing');
  });

  it('a press by the pet while it plays turns it off too, and earns no fun', () => {
    const s = preH3Layout(createSim(1, undefined, 'full'));
    const box = thing(s, 'jambox');
    step(s, [{ type: 'toggle', id: box.id }]);
    expect(box.state).toBe('playing');
    // The pet is looking at the playing jambox and pushes it.
    s.critters[0].pet.previousAction = s.critters[0].pet.action;
    s.critters[0].pet.attention = C('playing jambox');
    s.critters[0].pet.action = V('push');
    s.critters[0].brain.redecideAt = -1;
    s.critters[0].pet.phase = 'approach';
    s.critters[0].pet.phaseTicks = 0;
    s.critters[0].pet.effectDone = false;
    s.critters[0].pet.actionStartedAt = s.tick;
    const ev: SimEvent[] = [];
    runUntil(s, () => ev.some((e) => e.type === 'effect' && e.verb === 'push'), ticks(30), ev);
    expect(ev.some((e) => e.type === 'music' && !e.on && e.by === 'it')).toBe(true);
    expect(box.state).toBe('off');
    // Turning it off pays nothing: no drive change in the affordance (turning it on still does).
    const g = defaultGenome();
    for (const verb of ['push', 'hit'] as const) {
      const off = CLASS_DEFS['playing jambox'].affordances[verb];
      const aff = typeof off === 'function' ? off(g) : off;
      expect(aff?.physical).toBe('play');
      expect(aff?.drives).toBeUndefined();
      const on = CLASS_DEFS.jambox.affordances[verb];
      const onAff = typeof on === 'function' ? on(g) : on;
      expect(onAff?.drives?.boredom).toBeLessThan(0);
    }
  });

  it('the overuse log counts only the time it actually played', () => {
    const s = createSim(1, undefined, 'full');
    const box = thing(s, 'jambox');
    holdStill(s, 200);
    step(s, [{ type: 'toggle', id: box.id }]);
    run(s, ticks(10));
    step(s, [{ type: 'toggle', id: box.id }]);
    const played = musicPlayedSec(s);
    expect(played).toBeGreaterThan(9);
    expect(played).toBeLessThan(11.5);
    run(s, ticks(60));
    expect(musicPlayedSec(s)).toBeCloseTo(played, 5);
  });

  it('the candle still lights and blows out', () => {
    const s = createSim(1, undefined, 'full');
    const candle = thing(s, 'candle');
    const was = candle.state;
    step(s, [{ type: 'toggle', id: candle.id }]);
    expect(candle.state).not.toBe(was);
    step(s, [{ type: 'toggle', id: candle.id }]);
    expect(candle.state).toBe(was);
  });
});

describe('the dying warning ends with the danger (review item 1)', () => {
  it('false once the feeling is back under the death line, though the clock is still above 0', () => {
    const s = createSim(1, undefined, 'full');
    for (let i = 0; i < ticks(20); i++) {
      s.critters[0].chem.drives[D('hunger')] = 1;
      step(s);
    }
    const t = inspect(s, s.critters[0]);
    expect(t.dying?.drive).toBe('hunger');
    expect(t.recovering).toBeNull();
    // It eats: the feeling drops under the line, and the clock runs back.
    s.critters[0].chem.drives[D('hunger')] = 0.3;
    step(s);
    expect(s.critters[0].pet.deathClock[D('hunger')]).toBeGreaterThan(0);
    const after = inspect(s, s.critters[0]);
    expect(after.dying).toBeNull();
    expect(after.recovering?.drive).toBe('hunger');
    // Back at the line, the warning returns.
    s.critters[0].chem.drives[D('hunger')] = 1;
    step(s);
    expect(inspect(s, s.critters[0]).dying).not.toBeNull();
    // Once the clock is back at 0, there is nothing at all. (Thirteenth pass: its other feelings are kept calm meanwhile,
    // so a squeak or a pop it happens on doesn't put it at a death line of its own.)
    for (let i = 0; i < ticks(60); i++) {
      s.critters[0].chem.drives[D('hunger')] = 0.1;
      for (const d of ['fear', 'distress', 'pain', 'loneliness']) s.critters[0].chem.drives[D(d)] = Math.min(s.critters[0].chem.drives[D(d)], 0.5);
      step(s);
    }
    expect(s.critters[0].pet.deathClock[D('hunger')]).toBe(0);
    const calm = inspect(s, s.critters[0]);
    expect(calm.dying).toBeNull();
    expect(calm.recovering).toBeNull();
  });
});

describe('held out of sight, a thing is not shown (review item 3)', () => {
  it('shown fades once the held thing leaves sight, even while it is still held', () => {
    const s = createSim(1, undefined, 'full');
    const ball = thing(s, 'ball');
    holdStill(s, 60);
    step(s, [{ type: 'hold', id: ball.id, x: s.critters[0].pet.x + 10 }]);
    expect(s.critters[0].brain.shown[C('ball')]).toBe(1);
    // Carried far across the room, still in the hand.
    const far = s.critters[0].pet.x < 100 ? 200 : 5;
    step(s, [{ type: 'hold', id: ball.id, x: far }]);
    expect(s.youHold).toBe(ball.id);
    run(s, ticks(10));
    expect(s.youHold).toBe(ball.id);
    expect(s.critters[0].brain.shown[C('ball')]).toBeLessThan(0.2);
  });
});

describe('the throw\'s pointless-effort tiredness is in the genome (review item 5)', () => {
  // (Since 11/21 it is part of the body's throw row: exercise's 0.03 and its old 0.02 together, one charge.)
  it('is the throw row now: an old save with the old number loads without it, and the verb charges nothing of its own', () => {
    const g = defaultGenome();
    expect(g.body.effort.throw * g.body.tirePerEffort).toBeCloseTo(0.05, 10);
    const old = JSON.parse(serialize(createSim(1, undefined, 'full')));
    old.critters[0].genome.body.throwTire = 0.02;
    const loaded = deserialize(JSON.stringify(old));
    expect('throwTire' in loaded.critters[0].genome.body).toBe(false);
    expect(completeGenome({}).body.effort.throw).toBe(g.body.effort.throw);
    const any = VERB_DEFS.throw.anywhere;
    const aff = typeof any === 'function' ? any(g) : any;
    expect(aff?.ifNoRelief).toBeUndefined();
  });
});
