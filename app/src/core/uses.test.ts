import { describe, expect, it } from 'vitest';
import { feelingBalance, feelingEffects, type FeelingEffect } from './balance.ts';
import { watchDrives } from './chemistry.ts';
import { createSim, step } from './sim.ts';
import { DRIVES, TICK_HZ, type SimEvent } from './types.ts';
import { counting, MIN_USE_MOVE, noteIndex, SAME_USE_TICKS, SIM_NOTES, strongestWay, UseCounter, useRates, wayKey, type UseCase } from './uses.ts';

const HUNGER = DRIVES.indexOf('hunger');
const DISTRESS = DRIVES.indexOf('distress');

/** What `balance.ts` calls the strongest ease or raise of a feeling, as its card words it ("Apple: ate the food (−0.45)"). */
const cardName = (e: FeelingEffect): string => `${e.who === 'body' ? e.how : `${e.source}: ${e.how}`} (${e.dose > 0 ? '+' : '−'}${Math.abs(e.dose)})`;

describe('uses: counting how often a thing really raised or eased a feeling', () => {
  describe('the counter', () => {
    it('counts each one-off as a use, and adds up how far it moved the feeling', () => {
      const c = new UseCounter();
      c.record(100, HUNGER, -0.3, 'ate the food');
      c.record(400, HUNGER, -0.1, 'ate the food');
      expect(c.tallies.get('hunger|eases|ate the food')).toEqual({ uses: 2, moved: expect.closeTo(0.4, 9) });
    });

    it('counts a stretch of changes from one thing, tick after tick, as one use', () => {
      const c = new UseCounter();
      for (let t = 100; t < 400; t++) c.record(t, DISTRESS, -0.0006, 'the music');
      for (let t = 900; t < 1000; t++) c.record(t, DISTRESS, -0.0006, 'the music');
      const x = c.tallies.get('distress|eases|the music')!;
      expect(x.uses).toBe(2);
      expect(x.moved).toBeCloseTo(0.0006 * 400, 9);
    });

    it('does not count a go or a stretch that moved the feeling by less than the game’s "eased nothing" line', () => {
      const c = new UseCounter();
      c.record(10, HUNGER, -(MIN_USE_MOVE / 2), 'tiny go');
      for (let t = 100; t < 200; t++) c.record(t, DISTRESS, -(MIN_USE_MOVE / 200), 'tiny stretch');
      for (let t = 300; t < 400; t++) c.record(t, DISTRESS, -(MIN_USE_MOVE / 50), 'enough stretch');
      expect([...c.tallies.keys()]).toEqual(['distress|eases|enough stretch']);
    });

    it('starts a new use after a gap longer than the allowance, not within it', () => {
      const c = new UseCounter();
      c.record(10, HUNGER, -0.1, 'a');
      c.record(10 + SAME_USE_TICKS, HUNGER, -0.1, 'a');
      expect(c.tallies.get('hunger|eases|a')!.uses).toBe(1);
      c.record(10 + 2 * SAME_USE_TICKS + 1, HUNGER, -0.1, 'a');
      expect(c.tallies.get('hunger|eases|a')!.uses).toBe(2);
    });

    it('keeps each feeling, direction and note apart', () => {
      const c = new UseCounter();
      c.record(10, HUNGER, -0.1, 'a');
      c.record(10, DISTRESS, -0.1, 'a');
      c.record(10, HUNGER, 0.1, 'a');
      c.record(10, HUNGER, -0.1, 'b');
      expect([...c.tallies.keys()].sort()).toEqual(['distress|eases|a', 'hunger|eases|a', 'hunger|eases|b', 'hunger|raises|a']);
    });

    it('only counts while it is watching, and is off again afterwards', () => {
      const c = new UseCounter();
      const s = createSim(3, undefined, 'full');
      s.critters[0].chem.drives[HUNGER] = 0.9;
      counting(c, () => {
        for (let t = 0; t < 600; t++) step(s, []);
      });
      const seen = JSON.stringify([...c.tallies]);
      expect(seen).not.toBe('[]');
      for (let t = 0; t < 600; t++) step(s, []);
      expect(JSON.stringify([...c.tallies])).toBe(seen);
    });
  });

  describe('joining the game to balance.ts', () => {
    const effects = feelingEffects();
    const index = noteIndex();

    it('names the things by what they are, not by how the game sees them', () => {
      expect(index.get('ate the food')).toEqual({ source: 'Apple', how: 'ate the food' });
      expect(index.get('slept with the doll')).toEqual({ source: 'Doll', how: 'slept with the doll' });
      // The open jack-in-the-box is "open jack" to the game.
      expect(index.get('threw the open jack')?.source).toBe('Jack-in-the-box');
      // Eased nothing: the game says "for nothing", balance.ts "when it eases nothing".
      expect(index.get('ate the food, for nothing')).toEqual({ source: 'Apple', how: 'ate the food, when it eases nothing' });
      expect(index.get('the music')).toEqual({ source: 'Jambox', how: 'its music, a little way off' });
    });

    it('has a way in balance.ts for every note the game makes outside the things’ actions', () => {
      const ways = new Set(effects.map((e) => `${e.source}|${e.how}`));
      for (const x of SIM_NOTES) expect(ways.has(`${x.source}|${x.how}`), `"${x.note}" → ${x.source}: ${x.how}`).toBe(true);
    });

    it('finds the strongest ease and raise of each feeling the way its card does', () => {
      for (const b of feelingBalance(undefined, effects)) {
        const ease = strongestWay(effects, b.feeling, 'eases');
        const raise = strongestWay(effects, b.feeling, 'raises');
        expect(ease ? cardName(ease) : 'nothing', `${b.label} eases`).toBe(b.topEaser);
        expect(raise ? cardName(raise) : 'nothing', `${b.label} raises`).toBe(b.topRaiser);
      }
    });
  });

  describe('the rates', () => {
    const effects = feelingEffects();
    const index = noteIndex();
    const counterOf = (...records: [number, number, number, string][]): UseCounter => {
      const c = new UseCounter();
      for (const r of records) c.record(...r);
      return c;
    };

    it('turns uses into a rate a minute of life, and how far each moved the feeling', () => {
      // Three critters, 10 minutes of life in all: 4 bites that eased hunger by 0.2 each. (H2a: the full room's food is the
      // loaf, so the score counts the bread, not the apple.)
      const BITE = 'ate a bite of the bread';
      const alone: UseCase = {
        counters: [counterOf([10, HUNGER, -0.2, BITE], [200, HUNGER, -0.2, BITE]), counterOf([50, HUNGER, -0.2, BITE]), counterOf([90, HUNGER, -0.2, BITE])],
        petMinutes: 10,
      };
      const { rates, unmatched } = useRates({ alone, touch: { counters: [], petMinutes: 10 } }, effects, index);
      const apple = rates.find((r) => r.feeling === 'hunger' && r.source === 'Bread' && r.how === BITE && r.side === 'eases')!;
      expect(apple.perMin.alone).toBeCloseTo(0.4, 9);
      expect(apple.size.alone).toBeCloseTo(0.2, 9);
      // Never used in the other case: a rate of zero, not a missing one.
      expect(apple.perMin.touch).toBe(0);
      expect(unmatched).toEqual([]);
    });

    it('gives a thing it never used a rate of zero', () => {
      const { rates } = useRates({ alone: { counters: [new UseCounter()], petMinutes: 5 } }, effects, index);
      const lit = rates.find((r) => r.source === 'Candle' && r.feeling === 'pain' && r.side === 'raises')!;
      expect(lit.perMin.alone).toBe(0);
      expect(rates.length).toBeGreaterThan(50);
    });

    it('leaves out what the game applies as quiet drift, and what a feeling does by itself', () => {
      const { rates } = useRates({ alone: { counters: [], petMinutes: 1 } }, effects, index);
      const quiet = effects.filter((e) => e.quiet || e.who === 'itself');
      expect(quiet.length).toBeGreaterThan(0);
      for (const e of quiet) {
        // (A way can be quiet for one feeling and not for another; only the quiet feeling's row is left out.)
        expect(rates.some((r) => r.feeling === e.feeling && r.source === e.source && r.how === e.how && r.side === (e.dose > 0 ? 'raises' : 'eases')), `${e.feeling} ${e.source}: ${e.how}`).toBe(false);
      }
    });

    it('reports a note that no source in balance.ts owns, instead of dropping it', () => {
      const alone: UseCase = { counters: [counterOf([10, HUNGER, -0.2, 'ate a thing nobody has heard of'])], petMinutes: 1 };
      const { unmatched } = useRates({ alone }, effects, index);
      expect(unmatched).toEqual([{ feeling: 'hunger', side: 'eases', note: 'ate a thing nobody has heard of', uses: 1 }]);
    });

    it('does not count an apple eaten when it eased nothing as an ease of hunger', () => {
      const c = new UseCounter();
      const s = createSim(5, undefined, 'full');
      s.critters[0].chem.drives[HUNGER] = 0; // not hungry
      counting(c, () => {
        for (let t = 0; t < 3000; t++) {
          s.critters[0].chem.drives[HUNGER] = 0; // and stays that way, so a bite has nothing to ease
          step(s, []);
        }
      });
      expect(c.tallies.get('hunger|eases|ate the food')).toBeUndefined();
    });
  });

  describe('in play', () => {
    // Six critters left alone for five minutes in the full room, as the balance measure runs them. (TF: seed 9 added; a
    // strong need keeping them on track, seeds 1 to 5 now eat the soup in their first five minutes, not the bread.)
    const run = (): { counters: UseCounter[]; petMinutes: number; events: SimEvent[] } => {
      const counters: UseCounter[] = [];
      const events: SimEvent[] = [];
      let ticks = 0;
      for (const seed of [1, 2, 3, 4, 5, 9]) {
        const s = createSim(seed, undefined, 'full');
        const c = new UseCounter();
        counting(c, () => {
          for (let t = 0; t < 5 * 60 * TICK_HZ && !s.critters[0].pet.dead; t++, ticks++) events.push(...step(s, []));
        });
        counters.push(c);
      }
      return { counters, petMinutes: ticks / TICK_HZ / 60, events };
    };
    const played = run();

    it('knows whose every change was (no note without a source)', () => {
      const { unmatched } = useRates({ alone: played }, feelingEffects(), noteIndex());
      expect(unmatched, 'Map these notes in uses.ts: add the thing to world.ts, or the note to SIM_NOTES').toEqual([]);
    });

    it('counts the bread eased hunger, never more often than the game did the eating', () => {
      // (H2a: the full room's food is the loaf, a bite a third of the apple.)
      const { rates } = useRates({ alone: played }, feelingEffects(), noteIndex());
      const apple = rates.find((r) => r.feeling === 'hunger' && r.source === 'Bread' && r.side === 'eases')!;
      const bites = played.events.filter((e) => e.type === 'effect' && e.note === 'ate a bite of the bread').length;
      const uses = apple.perMin.alone * played.petMinutes;
      expect(uses).toBeGreaterThan(0);
      expect(uses).toBeLessThanOrEqual(bites + 1e-9);
      // A bite never eases more than the code's one go.
      expect(apple.size.alone).toBeLessThanOrEqual(0.15 + 1e-9);
    });

    it('counts a sleep, however long, once', () => {
      const { rates } = useRates({ alone: played }, feelingEffects(), noteIndex());
      const sleeps = played.events.filter((e) => e.type === 'sleep' && e.asleep).length;
      const slept = rates.filter((r) => r.feeling === 'tiredness' && r.side === 'eases' && /^slept /.test(r.how)).reduce((n, r) => n + r.perMin.alone * played.petMinutes, 0);
      expect(slept).toBeGreaterThan(0);
      // Each sleep eases tiredness under one note, so the sleeps counted can't outnumber the sleeps there were.
      expect(slept).toBeLessThanOrEqual(sleeps + 1e-9);
    });

    it('has the same hook off in the game: nothing is watching now', () => {
      let told = 0;
      watchDrives(() => told++);
      watchDrives(null);
      const s = createSim(9, undefined, 'full');
      s.critters[0].chem.drives[HUNGER] = 0.9;
      for (let t = 0; t < 300; t++) step(s, []);
      expect(told).toBe(0);
    });
  });

  it('names the rows it finds the same way the dashboard joins them', () => {
    expect(wayKey('hunger', 'eases', 'Apple', 'ate the food')).toBe('hunger|eases|Apple|ate the food');
  });
});
