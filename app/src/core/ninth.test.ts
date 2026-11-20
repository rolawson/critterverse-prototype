// Ninth pass: things with a state the pet can see (the candle, the jack-in-the-box), pain and fear as drives,
// and saves from before them loading into the new room.

import { describe, expect, it } from 'vitest';
import { DEC, decisionInputLabels } from './brain.ts';
import { defaultGenome } from './genome.ts';
import { createSim, deserialize, deserializeWithNotes, run, serialize, step } from './sim.ts';
import { asVersion6Save, candleOf, jackOf, knows, removeThing, teachName, teachNoun, teachVerbByPat, ticks } from './testkit.ts';
import type { SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const PAIN = DRIVES.indexOf('pain');
const FEAR = DRIVES.indexOf('fear');
const PUSH = VERBS.indexOf('push');

/** Make the pet push whatever it is attending to, right now, and let the push land. */
function pushIt(s: SimState, cls: string): SimEvent[] {
  const o = s.objects.find((x) => CLASSES[x.cls] === cls && x.present)!;
  s.pet.x = o.x - 4;
  s.pet.attention = o.cls;
  s.pet.action = PUSH;
  s.pet.phase = 'act';
  s.pet.phaseTicks = 0;
  s.pet.effectDone = false;
  s.brain.redecideAt = -1;
  const events: SimEvent[] = [];
  for (let t = 0; t < ticks(1.2); t++) for (const e of step(s)) events.push(e);
  return events;
}

const touches = (events: SimEvent[], targets: string[]): number =>
  events.filter((e) => e.type === 'effect' && ['push', 'hit', 'eat'].includes(e.verb) && targets.includes(e.target)).length;

describe('the candle', () => {
  it('starts unlit; the player lights it and blows it out, and the pet sees the two as different things', () => {
    const s = createSim(1, undefined, 'full');
    const c = candleOf(s);
    expect(c.state).toBe('out');
    expect(CLASSES[c.cls]).toBe('candle');
    const ev = step(s, [{ type: 'toggle', id: c.id }]);
    expect(c.state).toBe('lit');
    expect(CLASSES[c.cls]).toBe('lit candle');
    expect(ev.some((e) => e.type === 'toggled' && e.kind === 'candle' && e.state === 'lit')).toBe(true);
    step(s, [{ type: 'toggle', id: c.id }]);
    expect(CLASSES[c.cls]).toBe('candle');
  });

  it('touching it lit hurts, through the pain drive and the punishment it releases; unlit it does not', () => {
    const s = createSim(1, undefined, 'full');
    const lit = createSim(1, undefined, 'full');
    step(lit, [{ type: 'toggle', id: candleOf(lit).id }]);
    const evLit = pushIt(lit, 'lit candle');
    expect(touches(evLit, ['lit candle'])).toBe(1);
    expect(lit.chem.drives[PAIN]).toBeGreaterThan(0.3);
    expect(evLit.some((e) => e.type === 'punishment' && e.amount > 0.5)).toBe(true);
    // A burn is a strong punishment, so it yelps.
    expect(evLit.some((e) => e.type === 'yelped' && e.kind === 'hurt')).toBe(true);
    const evOut = pushIt(s, 'candle');
    expect(touches(evOut, ['candle'])).toBe(1);
    expect(s.chem.drives[PAIN]).toBe(0);
    expect(evOut.some((e) => e.type === 'punishment')).toBe(false);
  });

  it('the burn is a genome number: at 0 a lit candle does nothing', () => {
    const g = defaultGenome();
    g.world.candleBurn = 0;
    const s = createSim(1, g, 'full');
    step(s, [{ type: 'toggle', id: candleOf(s).id }]);
    pushIt(s, 'lit candle');
    expect(s.chem.drives[PAIN]).toBe(0);
  });

  it('pain fades by itself', () => {
    const s = createSim(1, undefined, 'full');
    step(s, [{ type: 'toggle', id: candleOf(s).id }]);
    pushIt(s, 'lit candle');
    const after = s.chem.drives[PAIN];
    run(s, ticks(20));
    expect(s.chem.drives[PAIN]).toBeLessThan(after * 0.1);
  });

  it('a pet left with a lit candle learns to leave it alone: far fewer touches in minutes 8-10 than in minutes 1-2', () => {
    let early = 0;
    let late = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, undefined, 'full');
      removeThing(jackOf(s));
      step(s, [{ type: 'toggle', id: candleOf(s).id }]);
      early += touches(run(s, ticks(120)), ['lit candle']);
      run(s, ticks(300));
      late += touches(run(s, ticks(180)), ['lit candle']);
    }
    expect(early / 2).toBeGreaterThan(5); // touches per minute, summed over ten pets
    expect(late / 3).toBeLessThan(early / 2 / 4);
  });
});

describe('the jack-in-the-box', () => {
  it('pops when the pet turns its handle, which frightens it; the player shuts it again', () => {
    const s = createSim(1, undefined, 'full');
    const j = jackOf(s);
    expect(CLASSES[j.cls]).toBe('jack');
    const ev = pushIt(s, 'jack');
    expect(j.state).toBe('open');
    expect(CLASSES[j.cls]).toBe('open jack');
    expect(s.chem.drives[FEAR]).toBeGreaterThan(0.3);
    expect(ev.some((e) => e.type === 'punishment')).toBe(true);
    // Open, it is harmless: pushing it again frightens it no more.
    const fearBefore = s.chem.drives[FEAR];
    pushIt(s, 'open jack');
    expect(s.chem.drives[FEAR]).toBeLessThanOrEqual(fearBefore);
    step(s, [{ type: 'toggle', id: j.id }]);
    expect(j.state).toBe('shut');
  });

  it('the player cannot make it pop: the fright has to follow something the pet did', () => {
    const s = createSim(1, undefined, 'full');
    const j = jackOf(s);
    const ev = step(s, [{ type: 'toggle', id: j.id }]);
    expect(j.state).toBe('shut');
    expect(ev.some((e) => e.type === 'toggled')).toBe(false);
  });

  it('a pet whose jack is shut again after each pop learns to leave it alone', () => {
    let early = 0;
    let late = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, undefined, 'full');
      removeThing(candleOf(s));
      const j = jackOf(s);
      let shutAt = -1;
      for (let t = 0; t < ticks(600); t++) {
        const ev = step(s, t === shutAt ? [{ type: 'toggle', id: j.id }] : []);
        if (j.state === 'open' && shutAt < t) shutAt = t + ticks(4);
        const n = touches(ev, ['jack']);
        if (t < ticks(120)) early += n;
        if (t >= ticks(420)) late += n;
      }
    }
    expect(late / 3).toBeLessThan(early / 2 / 3);
  });
});

describe('same seed, same run', () => {
  it('two full-room pets with the same seed and the same toggles stay identical', () => {
    const a = createSim(42, undefined, 'full');
    const b = createSim(42, undefined, 'full');
    for (let t = 0; t < ticks(120); t++) {
      const cmds = t === 50 ? [{ type: 'toggle' as const, id: candleOf(a).id }] : [];
      step(a, cmds);
      step(b, cmds);
    }
    expect(serialize(a)).toBe(serialize(b));
  });

  it('save and load in the full room carries on identically', () => {
    const a = createSim(7, undefined, 'full');
    step(a, [{ type: 'toggle', id: candleOf(a).id }]);
    run(a, ticks(60));
    const b = deserialize(serialize(a));
    run(a, ticks(60));
    run(b, ticks(60));
    expect(serialize(a)).toBe(serialize(b));
  });
});

describe('old saves in the new room', () => {
  /** A pet raised and taught under the eighth-pass build, then saved the way that build saved it. */
  function oldTaughtPet(seed: number): { before: SimState; json: string } {
    const s = createSim(seed);
    run(s, ticks(5));
    teachNoun(s, 'ball', 'ball', { pat: true });
    teachVerbByPat(s, 'push', 'push');
    teachName(s, 'spot', { pat: true });
    run(s, ticks(30));
    return { before: s, json: asVersion6Save(s) };
  }

  it('a version 6 save loads: same words with the same meanings, its learning kept by name, the new things added', () => {
    for (const seed of [1, 2, 3]) {
      const { before, json } = oldTaughtPet(seed);
      const old = JSON.parse(json);
      expect(old.version).toBe(6);
      expect(old.brain.decision.nOut).toBe(9);
      expect(old.chem.drives.length).toBe(5);
      const { state, notes } = deserializeWithNotes(json);
      expect(state.version).toBe(7);
      expect(state.room).toBe('full');
      expect(notes.addedThings).toEqual(['candle', 'jack', 'doll', 'lamp']);
      expect(notes.gaveEatingUrge).toBe(false);
      expect(notes.addedInstincts).toContain('hear:candle -> candle');
      expect(knows(state, 'ball', 'noun', 'ball')).toBe(true);
      expect(knows(state, 'push', 'verb', 'push')).toBe(true);
      expect(knows(state, 'spot', 'who', 'itself')).toBe(true);
      // Every connection it had is where its name says, with the same weights.
      const labels = decisionInputLabels();
      for (const label of ['bias', 'see:ball', 'feel:boredom+see:ball', 'hear:push']) {
        const i = labels.indexOf(label);
        for (let v = 0; v < 9; v++) {
          expect(state.brain.decision.excSlow[i * VERBS.length + v], `${label} -> ${VERBS[v]}`).toBeCloseTo(
            before.brain.decision.excSlow[i * VERBS.length + v],
            12,
          );
        }
      }
      // New drives start as at birth; the old ones keep their levels.
      expect(state.chem.drives.slice(0, 5)).toEqual(before.chem.drives.slice(0, 5));
      expect(state.chem.drives[PAIN]).toBe(0);
      // And it carries on without trouble, candle and all.
      step(state, [{ type: 'toggle', id: candleOf(state).id }]);
      run(state, ticks(120));
      expect(serialize(state)).not.toMatch(/null|NaN|Infinity/);
      expect(state.brain.decision.nIn).toBe(DEC.size);
    }
  });

  it('a pet saved by this build loads exactly as it was (nothing added, nothing upgraded)', () => {
    const s = createSim(3, undefined, 'full');
    run(s, ticks(30));
    const json = serialize(s);
    const { state, notes } = deserializeWithNotes(json);
    expect(serialize(state)).toBe(json);
    expect(notes.addedThings).toEqual([]);
    expect(notes.addedInstincts).toEqual([]);
  });

  it('refuses things in impossible states or looking like the wrong kind', () => {
    const fresh = (): ReturnType<typeof JSON.parse> => JSON.parse(serialize(createSim(1, undefined, 'full')));
    const breakers: ((o: ReturnType<typeof fresh>) => void)[] = [
      (o) => (o.objects.find((x: { kind: string }) => x.kind === 'candle').state = 'melted'),
      (o) => (o.objects.find((x: { kind: string }) => x.kind === 'candle').cls = CLASSES.indexOf('ball')),
      (o) => (o.objects.find((x: { kind: string }) => x.kind === 'ball').state = 'lit'),
      (o) => (o.objects[0].kind = 'dragon'),
      (o) => (o.objects[1].id = o.objects[0].id),
      (o) => (o.room = 'kitchen'),
      (o) => (o.layout = { classes: 'food' }),
      (o) => (o.chem.drives = [0, 0, 0]),
    ];
    for (const breakIt of breakers) {
      const o = fresh();
      breakIt(o);
      expect(() => deserialize(JSON.stringify(o)), breakIt.toString()).toThrow();
    }
  });

  it('a classic-room pet stays in the classic room when it is saved and loaded', () => {
    const s = createSim(1);
    const state = deserialize(serialize(s));
    expect(state.objects.map((o) => o.kind)).toEqual(['food', 'ball', 'bed']);
  });
});
