// How often each thing really raised or eased each feeling, in play (Rob, 11/20, NEXT-PASS section 16).
//
// `balance.ts` says how often each source COULD come round (`often`: once a minute, a sleep about every 10 minutes, the
// soup not without you). This counts how often it DID, so the dashboard can show the two side by side. Where they
// disagree, the gap is in what the critter does, not in the numbers.
//
// What it counts: every time a feeling really moved because of something, as `chemistry.ts` reports it (`watchDrives`):
// a bite that eased hunger, a squeak that scared it, a stretch of music that calmed it. One use is:
//   - a one-off (a bite, a fright): each go;
//   - something that works by the second (a sleep, the music, holding the doll): one stretch of it, however long. Two
//     changes from the same source to the same feeling no more than `SAME_USE_TICKS` apart are the same stretch.
// A go or stretch that moved the feeling by less than `MIN_USE_MOVE` isn't a use: that is the game's own line for "it
// eased nothing" (an apple eaten when it isn't hungry). And how far a use really moved the feeling, on average, so
// "used often but eased it by little" shows.
//
// What it can't count: quiet side effects that don't punish or reward (walking's tiredness, the hunger a sleep builds, being
// low), which the game applies as plain drift. They aren't things the critter uses, and the dashboard says so.
//
// Names: the game reports each change under its own note ("ate the food", "the music"), and `balance.ts` calls the same
// thing by its source and what happens ("Apple", "ate the food"). `noteIndex` joins them; `uses.test.ts` fails if a note
// the game reports in play has no source.

import { watchDrives } from './chemistry.ts';
import { feelingEffects, KIND_NAMES, type FeelingEffect } from './balance.ts';
import { defaultGenome, type Genome } from './genome.ts';
import { DRIVES, KINDS, VERBS, type DriveName, type VerbName } from './types.ts';
import { CLASS_DEFS, GRABBABLE, KIND_DEFS, NO_RELIEF_BELOW, VERB_DEFS, type Affordance } from './world.ts';

/** Two changes this many ticks apart or fewer, same source and feeling and direction, are one stretch. (A per-second effect changes it every tick.) */
export const SAME_USE_TICKS = 2;
/** A go or stretch has to move the feeling this much to be a use: the game's own line for "it eased nothing". */
export const MIN_USE_MOVE = NO_RELIEF_BELOW;

export type Side = 'raises' | 'eases';

export interface Tally {
  /** How many times. */
  uses: number;
  /** How far the feeling moved, in all of them, as a positive number. */
  moved: number;
}

/** Counts uses of one critter's life, by feeling, direction and the game's own note. */
export class UseCounter {
  /** Stretches still going, by `drive|side|note`: when the last change was, and how far it has moved the feeling. */
  private open = new Map<string, { last: number; moved: number }>();
  private done = new Map<string, Tally>();

  record(tick: number, drive: number, change: number, note: string): void {
    const key = `${DRIVES[drive]}|${change > 0 ? 'raises' : 'eases'}|${note}`;
    const o = this.open.get(key);
    if (o && tick - o.last <= SAME_USE_TICKS) {
      o.last = tick;
      o.moved += Math.abs(change);
      return;
    }
    if (o) this.close(key, o.moved);
    this.open.set(key, { last: tick, moved: Math.abs(change) });
  }

  private close(key: string, moved: number): void {
    if (moved < MIN_USE_MOVE) return;
    const t = this.done.get(key) ?? { uses: 0, moved: 0 };
    t.uses++;
    t.moved += moved;
    this.done.set(key, t);
  }

  /** What it came to, by `drive|side|note`. A stretch still going counts as it stands. */
  get tallies(): Map<string, Tally> {
    const all = new Map([...this.done].map(([k, t]) => [k, { ...t }]));
    for (const [k, o] of this.open) {
      if (o.moved < MIN_USE_MOVE) continue;
      const t = all.get(k) ?? { uses: 0, moved: 0 };
      t.uses++;
      t.moved += o.moved;
      all.set(k, t);
    }
    return all;
  }
}

/** Counts every change to a feeling made while `fn` runs (the game's hook is off again afterwards). */
export function counting<T>(counter: UseCounter, fn: () => T): T {
  watchDrives((tick, drive, change, note) => counter.record(tick, drive, change, note));
  try {
    return fn();
  } finally {
    watchDrives(null);
  }
}

// --- Joining the game's notes to balance.ts's sources ---------------------------------------------------------------

export interface SourceWay {
  /** "Apple", "Its own body", "You". */
  source: string;
  /** What happens, as balance.ts words it ("ate the food"). */
  how: string;
  /** For a feeling `how` doesn't list, the way balance.ts lists it under instead (the bed sleep with the doll eases
   * fear and upset as any sleep on the bed does). */
  elseHow?: string;
}

/**
 * What the game calls its own changes outside the things' actions in world.ts (the ones `sim.ts` makes itself), against
 * what `balance.ts` calls them (its EXTRAS). When a pass adds one of these to sim.ts, add it here.
 */
export const SIM_NOTES: ({ note: string } & SourceWay)[] = [
  { note: 'holding the doll', source: 'Doll', how: 'holding or carrying it' },
  { note: 'holding the ball', source: 'Ball', how: 'holding or carrying it' },
  { note: 'the doll squeaked', source: 'Doll', how: 'a squeak (you press it, or it squeezes the doll)' },
  // (GF step B, loud.ts: the others hearing the jack pop, and the gong's ring.)
  { note: 'heard the jack pop', source: 'Jack-in-the-box', how: 'heard it pop' },
  { note: 'the gong rang', source: 'Gong', how: 'its ring (your button, or a critter hits it)' },
  // HT: the bees' sting and the warb's song (living/fliers.ts), by the rows balance.ts gives them.
  { note: 'stung by a bee (ow!)', source: 'Spotted bee', how: 'stung by a bee (ow!)' },
  { note: 'heard the warb sing', source: 'Humming warb', how: 'heard the warb sing' },
  { note: 'up on the platform', source: 'Floating platform', how: 'being up there' },
  { note: 'fell off the platform (ow!)', source: 'Floating platform', how: 'falling off' },
  // (The high shelf and the ladder, R1, are part of the room, not things: being up there and falling off work as the
  // platform does, by the same genome numbers, so they count under its rows. H3 put the lamp and the jambox up there, so
  // a critter left alone climbs it now.)
  { note: 'up on the high shelf', source: 'Floating platform', how: 'being up there' },
  { note: 'fell off the high shelf (ow!)', source: 'Floating platform', how: 'falling off' },
  { note: 'fell off the ladder (ow!)', source: 'Floating platform', how: 'falling off' },
  { note: 'hopped down from the high shelf (ow!)', source: 'Floating platform', how: 'falling off' },
  { note: 'the music', source: 'Jambox', how: 'its music, a little way off' },
  { note: 'the music, too loud', source: 'Jambox', how: 'its music, too close' },
  { note: 'the music, again', source: 'Jambox', how: 'too much music' },
  { note: 'seeing your hand', source: 'You', how: 'seeing your hand' },
  { note: 'your voice', source: 'You', how: 'your voice (anything you say)' },
  { note: 'a pat', source: 'You', how: 'a pat' },
  { note: 'a scolding', source: 'You', how: 'a scolding' },
  // (The thirteenth pass's let-downs became the effort build's disappointment; since LK, 11/28, it is upsetting.)
  { note: 'let down: it paid before and paid nothing now', source: 'Its own body', how: 'disappointed: an action that paid before pays nothing now (a bounce on the bed, say)' },
  // Thirteenth pass. A glimmer's note doesn't say which pair it was, so every glimmer counts as the doll's by the bed,
  // the one a critter left alone can make; the urn by the plant is rarer. Naming the pair in sim.ts would split them.
  { note: 'a glimmer', source: 'Doll', how: 'put down by the bed: a glimmer' },
  { note: 'slept on the bed with the doll', source: 'Bed', how: 'slept on the bed with the doll beside it', elseHow: 'slept on the bed' },
  { note: 'slept by the fountain', source: 'Fountain', how: 'slept by the fountain' },
  // The plant's look is one note at every stage, where balance.ts has a row a stage; its uses go on the middle stage's
  // row (the size a use is measured, so it shows what the looks really eased). The flower has its own note.
  { note: 'looked at the plant', source: 'Plant', how: 'looked at the plant (leafy)' },
  { note: 'had the plant in sight', source: 'Plant', how: 'had the plant in sight (leafy)' },
  { note: 'ate the flower (it feels better)', source: 'Plant', how: 'ate the flower while low: a bite' },
  { note: 'ate the flower (bitter)', source: 'Plant', how: 'ate the flower while well: bitter' },
  // H1: the soup by how hot it is (TE17). The hot bowl is the soup's own row; tepid and cold are worked out from it.
  { note: 'ate the tepid soup', source: 'Soup', how: 'ate the tepid soup' },
  { note: 'ate the cold soup (refreshing)', source: 'Soup', how: 'ate the cold soup' },
  // (Eaten when it eased nothing, the disappointment is the bowl's whatever its warmth: the hot bowl's row.)
  { note: 'ate the tepid soup, for nothing', source: 'Soup', how: 'ate the hot soup (warm and cosy), when it eases nothing' },
  { note: 'ate the cold soup (refreshing), for nothing', source: 'Soup', how: 'ate the hot soup (warm and cosy), when it eases nothing' },
  // H2b: water by how warm it is (TE18). Tepid is the urn's own row; cold and warm are worked out from it.
  { note: 'drank the cold water (refreshing)', source: 'Water urn', how: 'drank the cold water (refreshing)' },
  { note: 'drank the warm water', source: 'Water urn', how: 'drank the warm water' },
  { note: 'drank the cold water (refreshing), for nothing', source: 'Water urn', how: 'drank the water, when it eases nothing' },
  { note: 'drank the warm water, for nothing', source: 'Water urn', how: 'drank the water, when it eases nothing' },
  // 11/22: warm bread. The plain bite is the loaf's own row; the warm one is worked out from it.
  { note: 'ate a bite of the warm bread (warm and cosy)', source: 'Bread', how: 'ate a bite of the warm bread (warm and cosy)' },
  { note: 'ate a bite of the warm bread (warm and cosy), for nothing', source: 'Bread', how: 'ate a bite of the bread, when it eases nothing' },
  // TE: the picked flower.
  { note: 'ate the picked flower (it feels better)', source: 'Flower', how: 'ate the picked flower while low: a bite' },
  { note: 'ate the picked flower (bitter)', source: 'Flower', how: 'ate the picked flower while well: bitter' },
  // TE: cold tea is worked out from the tea's own row.
  { note: 'drank the cold tea (soothing)', source: 'Water urn', how: 'drank the cold tea (soothing)' },
  { note: 'drank the cold tea (soothing), for nothing', source: 'Water urn', how: 'drank the tea (soothing), when it eases nothing' },
  // FD: stale bread, and the plant's slow cure is quiet (a drift), so it has no note.
  { note: 'ate a bite of the stale bread', source: 'Bread', how: 'ate a bite of the stale bread' },
  { note: 'ate a bite of the stale bread, for nothing', source: 'Bread', how: 'ate a bite of the bread, when it eases nothing' },
  // C3b (helping.ts): catching from the other's face, comforting and giving.
  { note: "caught the other critter's fright", source: 'The other critter', how: 'its scared face, read: catching the fright' },
  { note: "caught the other critter's upset", source: 'The other critter', how: 'its upset, sore, lonely or hungry face, read: catching the upset' },
  { note: "eased by the other critter's content face", source: 'The other critter', how: 'its content face, read' },
  { note: 'comforted by the other critter', source: 'The other critter', how: 'comforted by it (a nuzzle while its face showed it needed one)' },
  { note: 'comforting the other critter eased what it caught', source: 'The other critter', how: 'comforting it: what it caught eases' },
  { note: 'giving the other critter food eased what it caught', source: 'The other critter', how: 'bringing it food: what it caught eases' },
  // (C1a: 'nuzzled by the other critter' and 'swatted by the other critter' happen only with two critters in the room,
  // which the score doesn't count yet: SCORED_KINDS in balance.ts. LK's 'the other critter took it' too.)
];

/**
 * Every note the game can report, each with the source and way balance.ts knows it by. The things' own actions are read
 * the way balance.ts reads them, so a thing a pass adds to world.ts joins without a line here.
 */
export function noteIndex(g: Genome = defaultGenome()): Map<string, SourceWay> {
  const index = new Map<string, SourceWay>();
  const put = (note: string, way: SourceWay): void => {
    const known = index.get(note);
    // Two sources never share a note today; if a pass makes two, the count can't tell them apart, so say so.
    if (known && known.source !== way.source) throw new Error(`The note "${note}" belongs to both ${known.source} and ${way.source}, so a count can't tell them apart.`);
    if (!known) index.set(note, way);
  };
  const putAffordance = (a: Affordance, source: string, simNote: string, how: string): void => {
    put(simNote, { source, how });
    // It eased nothing: the game adds "for nothing", balance.ts "when it eases nothing".
    if (a.ifNoRelief) put(`${simNote}, for nothing`, { source, how: `${how}, when it eases nothing` });
  };
  // SIM_NOTES first: a line there can also stand in for a thing's own note (the plant's look, one note at every stage).
  for (const x of SIM_NOTES) put(x.note, { source: x.source, how: x.how, elseHow: x.elseHow });
  for (const kind of KINDS) {
    const source = kind === 'hand' ? 'You' : KIND_NAMES[kind];
    const states = KIND_DEFS[kind].states.length ? KIND_DEFS[kind].states : [''];
    for (const state of states) {
      const cls = KIND_DEFS[kind].classFor(state);
      const def = CLASS_DEFS[cls];
      for (const verb of VERBS) {
        const own = def.affordances[verb];
        const fallback = !own && VERB_DEFS[verb].needsGrabbable && GRABBABLE.includes(kind) ? VERB_DEFS[verb].anywhere : undefined;
        const found = own ?? fallback;
        if (!found) continue;
        // (In its state, as balance.ts reads it: H2a's loaf is the apple's class with notes of its own.)
        const a: Affordance = typeof found === 'function' ? found(g, state) : found;
        // The game names the thing by what it looks like (its class: "open jack"), balance.ts by what it is.
        putAffordance(a, source, a.note.replace('{thing}', cls), a.note.replace('{thing}', KIND_NAMES[kind].toLowerCase()));
        // Having it in its eyes, not looking (11/21): see `tickSeen` in sim.ts.
        if (verb === 'look' && a.drivesPerSec && g.brain.seenShare > 0) put(`had the ${cls} in sight`, { source, how: `had the ${KIND_NAMES[kind].toLowerCase()} in sight` });
      }
    }
  }
  for (const verb of VERBS) {
    const v = VERB_DEFS[verb as VerbName];
    if (!v.anywhere || v.needsGrabbable) continue;
    const a: Affordance = typeof v.anywhere === 'function' ? v.anywhere(g) : v.anywhere;
    putAffordance(a, 'Its own body', a.note.replace('{thing}', 'thing'), a.note);
  }
  return index;
}

// --- The rates ------------------------------------------------------------------------------------------------------

/** One way a source changes a feeling, and how it went in play: a case at a time. */
export interface UseRate {
  feeling: DriveName;
  source: string;
  how: string;
  side: Side;
  /** Uses a minute of a critter's life, by case ("alone", "touch"). */
  perMin: Record<string, number>;
  /** How far one use moved the feeling, on average, by case. 0 where it was never used. */
  size: Record<string, number>;
}

export interface Unmatched {
  feeling: DriveName;
  side: Side;
  note: string;
  uses: number;
}

export interface UseCase {
  /** Every critter's counter in this case. */
  counters: UseCounter[];
  /** The critters' time alive, in all, in minutes. */
  petMinutes: number;
}

/** The key two rows share when they are the same way of changing a feeling. */
export const wayKey = (feeling: string, side: string, source: string, how: string): string => `${feeling}|${side}|${source}|${how}`;

/**
 * One rate per way a source can raise or ease a feeling that the game applies as a use (not the quiet drifts, not what a
 * feeling does by itself), in each case. A way never used is a rate of zero. Notes with no source come back `unmatched`.
 */
export function useRates(cases: Record<string, UseCase>, effects: FeelingEffect[] = feelingEffects(), index: Map<string, SourceWay> = noteIndex()): { rates: UseRate[]; unmatched: Unmatched[] } {
  const rates = new Map<string, UseRate>();
  const names = Object.keys(cases);
  for (const e of effects) {
    if (e.quiet || e.who === 'itself') continue;
    const side: Side = e.dose > 0 ? 'raises' : 'eases';
    const key = wayKey(e.feeling, side, e.source, e.how);
    if (!rates.has(key)) rates.set(key, { feeling: e.feeling, source: e.source, how: e.how, side, perMin: Object.fromEntries(names.map((n) => [n, 0])), size: Object.fromEntries(names.map((n) => [n, 0])) });
  }
  const unmatched = new Map<string, Unmatched>();
  for (const name of names) {
    const total = new Map<string, Tally>();
    for (const counter of cases[name].counters) {
      for (const [k, t] of counter.tallies) {
        const sum = total.get(k) ?? { uses: 0, moved: 0 };
        sum.uses += t.uses;
        sum.moved += t.moved;
        total.set(k, sum);
      }
    }
    // Uses and distance by way, then rates.
    const byWay = new Map<string, Tally>();
    for (const [k, t] of total) {
      const [feeling, side, ...rest] = k.split('|');
      const note = rest.join('|');
      const way = index.get(note);
      let wk = way ? wayKey(feeling, side, way.source, way.how) : '';
      if (way?.elseHow && !rates.has(wk)) wk = wayKey(feeling, side, way.source, way.elseHow);
      if (!way || !rates.has(wk)) {
        const u = unmatched.get(k) ?? { feeling: feeling as DriveName, side: side as Side, note, uses: 0 };
        u.uses += t.uses;
        unmatched.set(k, u);
        continue;
      }
      const sum = byWay.get(wk) ?? { uses: 0, moved: 0 };
      sum.uses += t.uses;
      sum.moved += t.moved;
      byWay.set(wk, sum);
    }
    for (const [wk, t] of byWay) {
      const r = rates.get(wk)!;
      r.perMin[name] = cases[name].petMinutes > 0 ? t.uses / cases[name].petMinutes : 0;
      r.size[name] = t.uses > 0 ? t.moved / t.uses : 0;
    }
  }
  return { rates: [...rates.values()], unmatched: [...unmatched.values()] };
}

/**
 * The way balance.ts's card names as the strongest on one side of a feeling: counted, able to come round, not the
 * feeling's own build-up, not yours. (The same choice as `topEaser` and `topRaiser` there.)
 */
export function strongestWay(effects: FeelingEffect[], feeling: DriveName, side: Side): FeelingEffect | undefined {
  return effects
    .filter((e) => e.feeling === feeling && e.counted && e.who !== 'itself' && e.often > 0 && (side === 'raises' ? e.dose > 0 : e.dose < 0))
    .sort((a, b) => Math.abs(b.dose) - Math.abs(a.dose))[0];
}
