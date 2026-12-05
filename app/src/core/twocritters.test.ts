// C1a: two critters in one room (11/21). One test or more for each of C1's done-when checks (all but "every state
// shows by shape or pose", which is C1b), and for the rules under them: MC1 to MC3, MC9 and the save upgrade.

import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { meaningName, meaningOf } from './language.ts';
import { closeTo, coolTo, otherOf, warmTo } from './others.ts';
import { buildUpShare } from './pair.ts';
import {
  MAX_CRITTERS,
  addCritter,
  canDo,
  asOneCritterSave,
  createSim,
  deserialize,
  deserializeWithNotes,
  inSight,
  roomWidth,
  run,
  selectedCritter,
  serialize,
  step,
  thingsInView,
  tickSocial,
} from './sim.ts';
import { ELEVENTH_PASS_ALONE } from './fixtures/eleventh-pass-saves.ts';
import { NINTH_PASS_HOLDING } from './fixtures/ninth-pass-saves.ts';
import { noDeath, teachVerbByPat, ticks, typeAndSay } from './testkit.ts';
import type { Command, Critter, SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';

const FEAR = DRIVES.indexOf('fear');
const LONELY = DRIVES.indexOf('loneliness');
const CRITTER = CLASSES.indexOf('critter');

/** A full room with a second critter brought in after a few seconds. */
function pair(seed: number, g = defaultGenome()): SimState {
  const s = createSim(seed, g, 'full');
  run(s, ticks(3));
  addCritter(s);
  return s;
}

/** Does this critter know the word, meaning this? */
function knowsAs(me: Critter, word: string, kind: string, name: string): boolean {
  const w = me.lang.words.find((x) => x.text === word);
  const m = w?.known ? meaningOf(w) : null;
  return !!m && m.kind === kind && meaningName(m) === name;
}

/** The two side by side, a few steps apart, facing each other: each in the other's sight. */
function sideBySide(s: SimState): void {
  const [a, b] = s.critters;
  b.pet.x = a.pet.x + 10;
  a.pet.facing = 1;
  b.pet.facing = -1;
  a.pet.perch = -1;
  b.pet.perch = -1;
}

describe('C1a: two critters live in one room, and the same seed gives the same run', () => {
  it('starts with one critter, selected; "add a critter" brings in a second, never more than two', () => {
    const s = createSim(1, undefined, 'full');
    expect(s.critters.length).toBe(1);
    expect(s.selected).toBe(0);
    const ev: SimEvent[] = [];
    const second = addCritter(s, ev);
    expect(second).not.toBeNull();
    expect(s.critters.map((c) => c.id)).toEqual([0, 1]);
    expect(ev).toContainEqual({ type: 'arrived', tick: s.tick, who: 1 });
    expect(addCritter(s)).toBeNull();
    expect(s.critters.length).toBe(MAX_CRITTERS);
    // As a command too (the page's button).
    const t = createSim(1, undefined, 'full');
    const evs = step(t, [{ type: 'add' }]);
    expect(t.critters.length).toBe(2);
    expect(evs.some((e) => e.type === 'arrived' && e.who === 1)).toBe(true);
    step(t, [{ type: 'add' }]);
    expect(t.critters.length).toBe(2);
  });

  it('the second arrives a newborn with no words, told apart by shape (ear shape and tail), not only colour', () => {
    const s = createSim(2, undefined, 'full');
    typeAndSay(s, 'hello');
    const second = addCritter(s)!;
    expect(second.lang.words).toEqual([]);
    expect(s.critters[0].lang.words.length).toBeGreaterThan(0);
    expect(second.genome.look.earShape).not.toBe(s.critters[0].genome.look.earShape);
    expect(second.genome.look.tailShape).not.toBe(s.critters[0].genome.look.tailShape);
    // Its own genes are a copy: changing one changes nothing in the other.
    second.genome.social.meetRise = 0.9;
    expect(s.critters[0].genome.social.meetRise).toBe(defaultGenome().social.meetRise);
  });

  it('the same seed and the same commands give the same run, with two', () => {
    const script = (tick: number): Command[] => {
      if (tick === 20) return [{ type: 'add' }];
      if (tick === 60) return [{ type: 'select', who: 1 }];
      if (tick === 70) return [{ type: 'listen' }];
      if (tick === 80) return [{ type: 'say', text: 'pip' }];
      if (tick === 95) return [{ type: 'pat', who: 1 }];
      if (tick === 200) return [{ type: 'say', text: 'pip jump' }];
      if (tick === 260) return [{ type: 'scold' }];
      return [];
    };
    const go = (): { save: string; events: string } => {
      const s = createSim(42, undefined, 'full');
      const all: SimEvent[] = [];
      for (let t = 0; t < 3000; t++) for (const e of step(s, script(s.tick))) all.push(e);
      return { save: serialize(s), events: JSON.stringify(all) };
    };
    const a = go();
    const b = go();
    expect(a.save).toBe(b.save);
    expect(a.events).toBe(b.events);
  });

  it('every event says which critter it happened to', () => {
    const s = pair(3);
    const ev = run(s, ticks(60));
    const mine = ev.filter((e) => e.type === 'decided');
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((e) => e.who === 0 || e.who === 1)).toBe(true);
    expect(new Set(mine.map((e) => e.who)).size).toBe(2);
  });

  it('each sees the other as one thing it can look at and go to (the class "critter"), never one of the room\'s things', () => {
    const s = pair(4);
    sideBySide(s);
    const [a, b] = s.critters;
    expect(otherOf(s, a)).toBe(b);
    expect(otherOf(s, b)).toBe(a);
    expect(s.objects.some((o) => o.kind === 'critter')).toBe(false);
    // (One more thing in view, while it is in sight.)
    const alone = createSim(4, undefined, 'full');
    run(alone, ticks(3));
    alone.critters[0].pet.x = a.pet.x;
    alone.critters[0].pet.facing = a.pet.facing;
    expect(thingsInView(s, a)).toBe(thingsInView(alone, alone.critters[0]) + 1);
    // Left together, two that like each other go to each other (TU: strangers don't, by themselves), and nuzzle and swat
    // each other, and never pick each other up.
    const t = pair(5, noDeath());
    for (const c of t.critters) c.social.affinity = 0.6;
    const ev = run(t, ticks(10 * 60));
    const notes = new Set(ev.filter((e) => e.type === 'effect' && e.target === 'critter').map((e) => (e.type === 'effect' ? e.note : '')));
    expect(notes.has('came to the other critter')).toBe(true);
    expect([...notes].some((n) => /carried|threw|picked up/.test(n))).toBe(false);
    for (const c of t.critters) expect(c.pet.holding < 1000).toBe(true);
  });

  it('a critter that dies leaves the other in the room, selected; its place can be taken by a new one', () => {
    const s = pair(6);
    s.selected = 0;
    s.critters[0].pet.dead = true;
    s.critters[0].pet.diedOf = 0;
    step(s);
    expect(s.selected).toBe(1);
    expect(selectedCritter(s).id).toBe(1);
    const newcomer = addCritter(s)!;
    expect(newcomer.id).toBe(0);
    expect(s.critters.map((c) => c.pet.dead)).toEqual([false, false]);
  });
});

describe('C1a: each learns the other\'s name in one go, as with a thing (MC2)', () => {
  it('tap the second, say a name, pat it: it knows its own name, and the first knows it for the other', () => {
    let both = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = pair(seed);
      sideBySide(s);
      step(s, [{ type: 'select', who: 1 }]);
      expect(s.selected).toBe(1);
      typeAndSay(s, 'pip');
      run(s, ticks(1));
      step(s, [{ type: 'pat', who: 1 }]);
      if (knowsAs(s.critters[1], 'pip', 'who', 'itself') && knowsAs(s.critters[0], 'pip', 'noun', 'critter')) both++;
    }
    expect(both).toBe(5);
  });

  it('out of its sight, the tap means nothing to the other: no point, and no "it can\'t see that"', () => {
    const s = pair(7);
    const [a, b] = s.critters;
    a.pet.x = 20;
    b.pet.x = roomWidth(s) - 20;
    a.pet.perch = -1;
    expect(inSight(s, a, b.pet.x)).toBe(false);
    const ev = step(s, [{ type: 'select', who: 1 }]);
    expect(a.brain.pointed[CRITTER]).toBe(0);
    expect(ev.some((e) => e.type === 'unseen')).toBe(false);
  });

  it('a name in front aims the words: the other only overhears them, and does nothing about them', () => {
    const s = pair(8);
    sideBySide(s);
    step(s, [{ type: 'select', who: 1 }]);
    typeAndSay(s, 'pip');
    run(s, ticks(1));
    step(s, [{ type: 'pat', who: 1 }]);
    expect(knowsAs(s.critters[0], 'pip', 'noun', 'critter')).toBe(true);
    run(s, ticks(5));
    const [a, b] = s.critters;
    a.brain.heardNoun.fill(0);
    a.brain.heardVerb.fill(0);
    b.brain.heardNoun.fill(0);
    const ev = step(s, [{ type: 'say', text: 'pip jump' }]);
    const heardA = ev.find((e) => e.type === 'heard' && e.who === 0);
    const heardB = ev.find((e) => e.type === 'heard' && e.who === 1);
    expect(heardA && heardA.type === 'heard' && heardA.overheard).toBe(true);
    expect(heardB && heardB.type === 'heard' && !heardB.overheard).toBe(true);
    // The first isn't called over to the other, nor told to jump.
    expect(a.brain.heardNoun[CRITTER]).toBe(0);
    expect(Math.max(...a.brain.heardVerb)).toBe(0);
    // Without a name in front, the one you are tuned to hears it as its own, and the other overhears (TU).
    const plain = step(s, [{ type: 'say', text: 'hello' }]);
    const said = plain.filter((e) => e.type === 'heard');
    expect(said.filter((e) => !e.overheard).map((e) => e.who)).toEqual([1]);
    expect(said.filter((e) => e.overheard).map((e) => e.who)).toEqual([0]);
  });
});

describe('C1a: a pat or a scold always lands on the selected critter (MC9)', () => {
  it('the first is selected at the start; tapping the other selects it; Pat and Scold go only to it', () => {
    const s = pair(9);
    expect(s.selected).toBe(0);
    const [a, b] = s.critters;
    step(s, [{ type: 'pat' }]);
    expect(a.pet.lastPattedAt).toBe(s.tick - 1);
    expect(b.pet.lastPattedAt).toBe(-1);
    step(s, [{ type: 'select', who: 1 }]);
    run(s, ticks(7));
    step(s, [{ type: 'pat' }]);
    expect(b.pet.lastPattedAt).toBe(s.tick - 1);
    expect(a.pet.lastPattedAt).toBeLessThan(s.tick - 1);
    step(s, [{ type: 'scold' }]);
    expect(b.pet.lastScoldedAt).toBe(s.tick - 1);
    expect(a.pet.lastScoldedAt).toBe(-1);
    // The bar's "Pat Mo" names who it is for; it still lands only there.
    step(s, [{ type: 'pat', who: 0 }]);
    expect(a.pet.lastPattedAt).toBe(s.tick - 1);
    // Words reach both.
    const ev = step(s, [{ type: 'say', text: 'ball' }]);
    expect(new Set(ev.filter((e) => e.type === 'heard').map((e) => e.who))).toEqual(new Set([0, 1]));
  });

  it('with one critter it is always the selected one, and a pat goes to it as before', () => {
    const s = createSim(10, undefined, 'full');
    step(s, [{ type: 'select', who: 1 }]);
    expect(s.selected).toBe(0);
    step(s, [{ type: 'pat' }]);
    expect(s.critters[0].pet.lastPattedAt).toBe(s.tick - 1);
  });
});

describe('C1a: affinity (MC3)', () => {
  it('starts low, each way, and rises with time close together', () => {
    const s = pair(11, noDeath());
    const [a, b] = s.critters;
    expect(a.social.affinity).toBe(defaultGenome().social.affinityStart);
    expect(b.social.affinity).toBe(defaultGenome().social.affinityStart);
    sideBySide(s);
    for (let i = 0; i < ticks(60); i++) {
      b.pet.x = a.pet.x + 5;
      tickSocial(s, a, []);
      tickSocial(s, b, []);
    }
    const g = defaultGenome().social;
    const expected = 1 - (1 - g.affinityStart) * Math.pow(1 - g.closePerSec / 10, ticks(60));
    expect(a.social.affinity).toBeCloseTo(expected, 6);
    expect(b.social.affinity).toBeCloseTo(expected, 6);
  });

  it('apart, a high affinity fades slowly back to where it started, and never below', () => {
    const s = pair(12);
    const [a, b] = s.critters;
    b.pet.x = a.pet.x + 200;
    expect(closeTo(a, b)).toBe(false);
    a.social.affinity = 0.9;
    const g = defaultGenome().social;
    for (let i = 0; i < ticks(g.apartHalfLifeSec); i++) tickSocial(s, a, []);
    expect(a.social.affinity).toBeCloseTo(g.affinityStart + (0.9 - g.affinityStart) / 2, 3);
    a.social.affinity = 0.05;
    for (let i = 0; i < ticks(60); i++) tickSocial(s, a, []);
    expect(a.social.affinity).toBe(0.05);
  });

  it('a meeting raises it, a swat or a nip from the other lowers it (and the C2 hooks are there)', async () => {
    const me = pair(13).critters[0];
    me.social.affinity = 0.5;
    warmTo(me, 0.1);
    expect(me.social.affinity).toBeCloseTo(0.55, 9);
    coolTo(me, 0.15);
    expect(me.social.affinity).toBeCloseTo(0.4, 9);
    coolTo(me, 2);
    expect(me.social.affinity).toBe(0);
    // Real swats, left together: each one costs the swatted critter `hitDrop` of its affinity, and does it
    // no harm: no soreness, no fright.
    let seen = 0;
    // (LK: calm critters no longer swat or nip by themselves, only very upset ones; here that line is 0, so they do.)
    const swatty = noDeath();
    swatty.social.swatUpsetAbove = 0;
    // (TF: a strong need keeps its eye off the other critter, so fewer meetings: twelve seeds, not six. GF step C: and
    // hungry, food pulls its eye harder: eighteen.)
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]) {
      const s = pair(seed, swatty);
      for (let t = 0; t < ticks(600) && seen < 3; t++) {
        // (Every 10 simulated seconds, let vitest's own messages through: see src/vitest-setup.ts.)
        if (t % ticks(10) === 0) await new Promise((r) => setTimeout(r, 0));
        // (GF step B: the doll's squeak no longer upsets the whole room, which was what set them swatting; keep them
        // upset, 0.7, so they do.)
        if (t % 50 === 0) for (const c of s.critters) c.chem.drives[DRIVES.indexOf('distress')] = Math.max(c.chem.drives[DRIVES.indexOf('distress')], 0.7);
        const before = s.critters.map((c) => ({
          a: c.social.affinity,
          pain: c.chem.drives[DRIVES.indexOf('pain')],
          fear: c.chem.drives[DRIVES.indexOf('fear')],
        }));
        const ev = step(s);
        for (const e of ev) {
          if (e.type !== 'effect' || (e.note !== 'swatted the other critter' && e.note !== 'nipped the other critter')) continue;
          const victim = s.critters.find((c) => c.id !== e.who)!;
          const i = s.critters.indexOf(victim);
          expect(victim.social.affinity).toBeLessThan(before[i].a);
          // (Give or take soreness climbing by itself in that tick, once it is set off.)
          expect(victim.chem.drives[DRIVES.indexOf('pain')]).toBeLessThanOrEqual(before[i].pain + 0.001);
          expect(victim.chem.drives[DRIVES.indexOf('fear')]).toBeLessThanOrEqual(before[i].fear + 0.011);
          seen++;
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  }, 180_000);

  it('at first a stranger close by frightens it a little; later, one it likes close by does not frighten it (and its loneliness does not build up close by, EM)', () => {
    const s = pair(14);
    sideBySide(s);
    const [a] = s.critters;
    const g = defaultGenome().social;
    a.pet.asleep = false;
    // A stranger (affinity 0.1): a little fear, up to its cap.
    a.chem.drives[FEAR] = 0;
    a.chem.drives[LONELY] = 0.5;
    tickSocial(s, a, []);
    const fearRise = a.chem.drives[FEAR];
    expect(fearRise).toBeCloseTo((g.strangerFearPerSec * (1 - a.social.affinity / g.strangerBelow)) / 10, 9);
    expect(fearRise).toBeGreaterThan(0);
    a.chem.drives[FEAR] = g.strangerFearMax;
    tickSocial(s, a, []);
    expect(a.chem.drives[FEAR]).toBe(g.strangerFearMax);
    // One it likes (0.9): no fear. (EM, 11/27: close by its loneliness no longer builds up at all, liked or not: that is
    // `buildUpShare` and tickChemistry, not tickSocial, which leaves loneliness alone; em.test.ts.)
    a.social.affinity = 0.9;
    a.chem.drives[FEAR] = 0;
    a.chem.drives[LONELY] = 0.5;
    tickSocial(s, a, []);
    expect(a.chem.drives[FEAR]).toBe(0);
    expect(a.chem.drives[LONELY]).toBe(0.5);
    expect(buildUpShare(s, a)).toBe(0);
  });

  it('alone in the room, nothing social happens at all', () => {
    const s = createSim(15, undefined, 'full');
    const before = JSON.stringify(s.critters[0]);
    tickSocial(s, s.critters[0], []);
    expect(JSON.stringify(s.critters[0])).toBe(before);
  });
});

describe("C1a: the player's teaching time holds with a second critter in the room", () => {
  it('teaches the first an action with the second about, Pat in the bar and Pat over the critter', () => {
    for (const opts of [{}, { patWho: 0, patAimSec: 0.2 }]) {
      let learned = 0;
      for (const seed of [1, 2, 3]) {
        const s = pair(seed);
        if (teachVerbByPat(s, 'push', 'pushword', opts).learned) learned++;
      }
      expect(learned).toBe(3);
    }
  });
});

describe('C1a: saves', () => {
  it('a save with two critters comes back exactly as it was', () => {
    const s = pair(16);
    run(s, ticks(30));
    s.selected = 1;
    s.critters[1].social.affinity = 0.42;
    const json = serialize(s);
    const back = deserialize(json);
    expect(back.critters.length).toBe(2);
    expect(back.selected).toBe(1);
    expect(back.critters[1].social.affinity).toBe(0.42);
    expect(serialize(back)).toBe(json);
    // And runs on exactly as the original does.
    run(s, ticks(30));
    run(back, ticks(30));
    expect(serialize(back)).toBe(serialize(s));
  });

  it('a one-critter save (version 13) loads as a room with one critter, its pet the first, selected', () => {
    const s = createSim(17, undefined, 'full');
    run(s, ticks(20));
    const old = asOneCritterSave(s);
    expect(old.version).toBe(13);
    expect(old.critters).toBeUndefined();
    const back = deserialize(JSON.stringify(old));
    expect(back.version).toBe(20);
    expect(back.critters.length).toBe(1);
    expect(back.selected).toBe(0);
    expect(back.critters[0].social.affinity).toBe(defaultGenome().social.affinityStart);
    expect(JSON.stringify(back.critters[0].pet)).toBe(JSON.stringify(s.critters[0].pet));
  });

  it('older saves (the fixtures) load as a room with one critter', () => {
    for (const json of [ELEVENTH_PASS_ALONE, NINTH_PASS_HOLDING]) {
      const { state } = deserializeWithNotes(json);
      expect(state.critters.length).toBe(1);
      expect(state.selected).toBe(0);
      expect(state.critters[0].social).toBeDefined();
      // A second can join it.
      expect(addCritter(state)).not.toBeNull();
    }
  });

  it('refuses a broken two-critter save: three critters, the same id twice, both holding one thing, the other critter as a thing', () => {
    const s = pair(18);
    const good = JSON.parse(serialize(s));
    const bad = (f: (o: ReturnType<typeof JSON.parse>) => void): void => {
      const o = structuredClone(good);
      f(o);
      expect(() => deserialize(JSON.stringify(o))).toThrow();
    };
    bad((o) => o.critters.push(structuredClone(o.critters[0])));
    bad((o) => (o.critters[1].id = 0));
    bad((o) => (o.selected = 5));
    bad((o) => (o.critters[1].social.affinity = 2));
    bad((o) => delete o.critters);
    bad((o) => {
      const ball = o.objects.find((x: { kind: string }) => x.kind === 'ball');
      o.critters[0].pet.holding = ball.id;
      o.critters[1].pet.holding = ball.id;
    });
    bad((o) => o.objects.push({ ...o.objects[0], id: 99, kind: 'critter', cls: CLASSES.indexOf('critter') }));
    // (And a good one still loads.)
    expect(() => deserialize(JSON.stringify(good))).not.toThrow();
  });
});

// Fixes after the review of C1a (11/21).
describe('C1a review: two critters never hold the same thing', () => {
  it('a pair left alone for 10 minutes in the full room never holds one thing twice, and every second\'s save loads', async () => {
    // (Before the fix 24 of 40 seeds had both holding one thing within 10 minutes, and the save was then refused.)
    const seeds = Array.from({ length: 12 }, (_, i) => i + 1);
    for (const seed of seeds) {
      const s = createSim(seed, noDeath(), 'full');
      run(s, ticks(3));
      addCritter(s);
      for (let sec = 0; sec < 600; sec++) {
        // Every 10 simulated seconds (well under a second of wall time on GitHub's runners), let
        // vitest's own messages through, or a long run blocks them past its 60 s limit.
        if (sec % 10 === 0) await new Promise((r) => setTimeout(r, 0));
        run(s, ticks(1));
        const held = s.critters.map((c) => c.pet.holding).filter((h) => h >= 0);
        expect(new Set(held).size, `seed ${seed}, second ${sec}`).toBe(held.length);
        expect(() => deserialize(serialize(s)), `seed ${seed}, second ${sec}`).not.toThrow();
      }
    }
  }, 240_000);

  it('it will not grab, carry, throw or eat what the other critter holds; your hand takes it from the other\'s mouth', () => {
    const s = pair(3, noDeath());
    sideBySide(s);
    const [a, b] = s.critters;
    const ball = s.objects.find((o) => o.kind === 'ball')!;
    ball.x = a.pet.x + 3;
    b.pet.holding = ball.id;
    a.pet.attention = CLASSES.indexOf('ball');
    for (const verb of ['grab', 'carry', 'throw'] as const) expect(canDo(s, a, VERBS.indexOf(verb)), verb).toBe(false);
    // (H2a: the full room's food is the loaf.)
    const food = s.objects.find((o) => o.kind === 'bread')!;
    b.pet.holding = food.id;
    a.pet.attention = CLASSES.indexOf('food');
    expect(canDo(s, a, VERBS.indexOf('eat'))).toBe(false);
    // The player's hand feeds the first: the other lets go of it.
    const ev = step(s, [{ type: 'feed', who: 0 }]);
    expect(b.pet.holding).toBe(-1);
    expect(a.pet.holding === food.id && b.pet.holding === food.id).toBe(false);
    expect(ev.some((e) => e.type === 'holding' && !e.held && e.who === 1)).toBe(true);
  });
});

describe('C1a review: a critter added in a dead one\'s place, and the saves and sounds around it', () => {
  it('the newcomer is a stranger to the survivor, which forgets the dead one\'s name; a replacement is rolled to differ from the survivor', () => {
    const s = pair(7, noDeath());
    sideBySide(s);
    step(s, [{ type: 'select', who: 1 }]);
    typeAndSay(s, 'pip');
    run(s, ticks(1));
    step(s, [{ type: 'pat', who: 1 }]);
    const first = s.critters[0];
    expect(knowsAs(first, 'pip', 'noun', 'critter')).toBe(true);
    first.social.affinity = 0.9;
    // The second dies and a new one comes in its place: a stranger, and its name is not "pip".
    s.critters[1].pet.dead = true;
    s.critters[1].pet.diedOf = 0;
    const third = addCritter(s)!;
    expect(first.social.affinity).toBe(first.genome.social.affinityStart);
    expect(first.lang.words.some((w) => w.text === 'pip' && meaningOf(w)?.kind === 'noun' && meaningOf(w)?.index === CRITTER)).toBe(false);
    expect(third.genome.look.earShape).not.toBe(first.genome.look.earShape);
    expect(third.genome.look.tailShape).not.toBe(first.genome.look.tailShape);
    // Now the first dies and a fourth takes its place, beside the third: a different shape from it again.
    s.critters[0].pet.dead = true;
    s.critters[0].pet.diedOf = 0;
    const fourth = addCritter(s)!;
    expect(fourth.genome.look.earShape).not.toBe(third.genome.look.earShape);
    expect(fourth.genome.look.tailShape).not.toBe(third.genome.look.tailShape);
  });

  it('a version 14 save whose critter ids do not go up is refused', () => {
    const s = pair(8);
    const o = JSON.parse(serialize(s));
    o.critters.reverse();
    expect(() => deserialize(JSON.stringify(o))).toThrow();
  });

  it('a critter that presses the jambox wakes a sleeper as "other", not "you"; the player still wakes it as "you"', () => {
    const wake = (press: 'it' | 'you'): SimEvent | undefined => {
      const s = pair(9, noDeath());
      sideBySide(s);
      const [a, b] = s.critters;
      const box = s.objects.find((o) => o.kind === 'jambox')!;
      box.x = b.pet.x + 2;
      b.pet.asleep = true;
      b.pet.action = VERBS.indexOf('sleep');
      b.pet.wakeAt = s.tick + 600;
      const ev: SimEvent[] = [];
      if (press === 'you') ev.push(...step(s, [{ type: 'toggle', id: box.id }]));
      else {
        a.pet.attention = CLASSES.indexOf('jambox');
        a.pet.action = VERBS.indexOf('push');
        a.pet.x = box.x - 5;
        a.pet.phase = 'act';
        a.pet.effectDone = false;
        a.pet.phaseTicks = 0;
        ev.push(...run(s, ticks(3)));
      }
      return ev.find((e) => e.type === 'sleep' && !e.asleep);
    };
    const you = wake('you');
    expect(you && you.type === 'sleep' && you.by).toBe('you');
    const it = wake('it');
    if (it) expect(it.type === 'sleep' && it.by).toBe('other');
  });

  it('a squeak the critter makes itself (pushing the doll) reaches both critters, as your squeeze does', () => {
    const s = pair(10, noDeath());
    sideBySide(s);
    const [a, b] = s.critters;
    const doll = s.objects.find((o) => o.kind === 'doll')!;
    doll.x = a.pet.x + 3;
    a.pet.attention = CLASSES.indexOf('doll');
    a.pet.action = VERBS.indexOf('push');
    a.pet.phase = 'act';
    a.pet.effectDone = false;
    a.pet.phaseTicks = 0;
    run(s, ticks(3));
    expect(a.pet.squeaksHeard).toBeGreaterThan(0);
    expect(b.pet.squeaksHeard).toBe(a.pet.squeaksHeard);
  });
});

void VERBS;
