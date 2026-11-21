// How balanced each feeling is (Rob, 11/20, for the dashboard). A read of the numbers in the code, not of play:
// how a critter actually fares is measured by `npm run measure`.
//
// For each feeling this lists everything that can raise it and everything that can ease it, with the size of each,
// read from the same places the game reads them: the things in world.ts, the genome, and the effects sim.ts applies
// itself (holding, the squeak, the music, falls, being low). Then it weighs the two sides:
//
//   raised = what it builds by itself in a minute + one go of each source that raises it
//   eased  = one go of each source that eases it
//
// A source is a thing in the room (in all its states: the candle lit or not), or one situation of the critter's own
// (sleeping on the floor, being in stupor). A source that acts on a feeling in several ways counts once, at its
// strongest, so the lit candle's six ways to burn count as one burn.
//
// One go: a one-off counts once. Something that works by the second counts for the length of the action
// (`actSeconds`: 3 s for a lie-down, 30 for a sleep), the length of the music for the jambox's music, and 10 seconds
// for anything else that lasts (holding the doll, being up on the platform, being low).
//
// You (pats, scolds, your voice, your hand) are listed but not counted: the score is for a critter on its own.
//
// The score is the smaller side as a share of the bigger, 0 to 100: 100 is even, 50 is one side twice the other.

import { defaultGenome, type Genome } from './genome.ts';
import { DRIVES, FEELINGS, KINDS, VERBS, type DriveName, type KindName, type VerbName } from './types.ts';
import { CLASS_DEFS, GRABBABLE, KIND_DEFS, VERB_DEFS, type Affordance, type DriveChanges } from './world.ts';

/** How long something that lasts counts for, when nothing else says (seconds). */
export const LASTS_SEC = 10;
/** A score at least this high reads as "about even". */
export const EVEN_FROM = 80;

/** What the player calls each kind of thing. */
export const KIND_NAMES: Record<KindName, string> = {
  food: 'Apple',
  ball: 'Ball',
  bed: 'Bed',
  candle: 'Candle',
  jack: 'Jack-in-the-box',
  doll: 'Doll',
  lamp: 'Lava lamp',
  trampoline: 'Trampoline',
  hand: 'Your hand',
  platform: 'Floating platform',
  soup: 'Soup',
  jambox: 'Jambox',
};

/** 'itself': what a feeling does on its own. 'body': a situation of the critter's own. 'you': the player. */
export type Who = 'itself' | 'thing' | 'body' | 'you';

export interface FeelingEffect {
  feeling: DriveName;
  who: Who;
  /** The thing ("Lit candle" is "Candle"), or "By itself", "Its own body", "You". */
  source: string;
  /** What happens, in plain words. */
  how: string;
  /** The size as the game has it: positive raises the feeling, negative eases it. */
  amount: number;
  per: 'go' | 'second' | 'minute';
  /** One go of it (see the top of this file), with the same sign. */
  dose: number;
  /** Seconds a per-second effect counts for. */
  lastsSec: number;
  /** No reward or punishment comes of it (it builds up like a drift, or eases without teaching). */
  quiet: boolean;
  /** Only in some situations, in plain words. Empty when always. */
  when: string;
  /** Counted in the score: the strongest of its source in its direction, and not the player's. */
  counted: boolean;
}

export interface FeelingBalance {
  feeling: DriveName;
  /** "Hungry", "Upset". */
  label: string;
  /** Builds by itself in a minute. */
  natural: number;
  raised: number;
  eased: number;
  score: number;
  lean: 'about even' | 'leans easy' | 'leans hard';
  /** Sources counted on each side (the build-up by itself not included). */
  raisers: number;
  easers: number;
  topRaiser: string;
  topEaser: string;
  /** The most one of your own actions eases it (a pat, your hand), not counted. Zero if nothing of yours does. */
  youEase: number;
  youEaseHow: string;
}

interface Extra {
  who: 'thing' | 'body' | 'you';
  kind?: KindName;
  how: string | ((g: Genome) => string);
  per: 'go' | 'second';
  lastsSec?: (g: Genome) => number;
  changes: (g: Genome) => DriveChanges;
  quiet?: DriveName[];
  when?: (g: Genome) => string;
  floors?: (g: Genome) => DriveChanges;
}

/**
 * What sim.ts does to the feelings itself, outside the things' actions in world.ts. When a pass adds one there, add it
 * here too: `balance.test.ts` fails on any genome number that changes a feeling and isn't read here or in world.ts.
 */
const EXTRAS: Extra[] = [
  { who: 'thing', kind: 'doll', how: 'holding or carrying it', per: 'second', changes: (g) => ({ boredom: -g.world.dollHoldFunPerSec, tiredness: g.world.dollHoldTirePerSec }), quiet: ['tiredness'] },
  {
    who: 'thing', kind: 'doll', how: 'a squeak (you press it, or it squeezes the doll)', per: 'go',
    changes: (g) => ({ fear: g.world.squeakFright, loneliness: -g.world.squeakComfort, distress: -g.world.squeakCalm, tiredness: -g.world.squeakWakes }),
    when: () => 'the fright is less each time it hears it',
  },
  { who: 'thing', kind: 'ball', how: 'holding or carrying it', per: 'second', changes: (g) => ({ boredom: -g.world.ballHoldFunPerSec }) },
  { who: 'thing', kind: 'candle', how: 'in the lit candle’s glow', per: 'second', changes: (g) => ({ tiredness: g.world.candleDrowsyPerSec }), quiet: ['tiredness'], when: (g) => `within ${g.world.candleLightRange} steps, beyond its reach` },
  { who: 'thing', kind: 'candle', how: 'right by the lit flame', per: 'second', changes: (g) => ({ tiredness: -g.world.candlePerkPerSec }), quiet: ['tiredness'], when: (g) => `within reach (${g.body.reach} steps)` },
  { who: 'thing', kind: 'platform', how: 'being up there', per: 'second', changes: (g) => ({ boredom: -g.world.platformFunPerSec }) },
  { who: 'thing', kind: 'platform', how: 'falling off', per: 'go', changes: (g) => ({ pain: g.world.fallHurt, fear: g.world.fallScare, distress: g.world.fallUpset }) },
  {
    who: 'thing', kind: 'jambox', how: 'its music, a little way off', per: 'second', lastsSec: (g) => g.world.jamSec,
    changes: (g) => ({ tiredness: -g.world.jamTiredPerSec, boredom: -g.world.jamBoredPerSec, distress: -g.world.jamUpsetPerSec }),
    when: (g) => `${g.body.reach} to ${g.world.jamNearRange} steps away; less farther off`,
  },
  { who: 'thing', kind: 'jambox', how: 'its music, too close', per: 'second', changes: (g) => ({ fear: g.world.jamLoudFearPerSec }), when: (g) => `closer than ${g.body.reach} steps` },
  {
    who: 'thing', kind: 'jambox', how: 'too much music', per: 'second', changes: (g) => ({ boredom: g.world.jamBoredPerSec, distress: g.world.jamUpsetPerSec }),
    when: (g) => `after more than ${g.world.jamTooMuchSec} s of music in ten minutes`,
  },
  { who: 'body', how: 'walking', per: 'second', changes: (g) => ({ tiredness: g.body.walkTirePerUnit * g.body.walkSpeed }), quiet: ['tiredness'] },
  {
    who: 'body', how: 'exercise: every jump, throw and climb, and pushing or hitting the ball', per: 'go',
    changes: (g) => ({ hunger: g.body.exerciseHunger, tiredness: g.body.exerciseTire }), quiet: ['hunger', 'tiredness'],
  },
  { who: 'you', how: 'seeing your hand', per: 'second', changes: (g) => ({ loneliness: -g.world.handSeePerSec, fear: -g.world.handSeePerSec }), floors: (g) => ({ loneliness: g.world.handComfortAbove }) },
  { who: 'you', how: 'a pat', per: 'go', changes: (g) => ({ loneliness: -g.chem.patLonelinessRelief, tiredness: -g.chem.patTirednessRelief, fear: -g.chem.patFearRelief }), quiet: ['tiredness', 'fear'] },
  { who: 'you', how: 'a scolding', per: 'go', changes: (g) => ({ distress: g.chem.scoldDistress }) },
  { who: 'you', how: 'your voice (anything you say)', per: 'go', changes: (g) => ({ loneliness: -g.chem.voiceLonelinessRelief }) },
];

const round = (x: number): number => Math.round(x * 10000) / 10000;
const label = (d: DriveName): string => FEELINGS[d][0].toUpperCase() + FEELINGS[d].slice(1);

/** Everything that changes a feeling, one row per feeling per way, with `counted` set. */
export function feelingEffects(g: Genome = defaultGenome()): FeelingEffect[] {
  const out: Omit<FeelingEffect, 'counted'>[] = [];
  // `floors`: a relief that only counts while the feeling is above this (the hand, a rest), noted on that feeling only.
  const add = (who: Who, source: string, how: string, changes: DriveChanges | undefined, per: 'go' | 'second', lastsSec: number, quiet: readonly DriveName[] = [], when = '', floors?: DriveChanges): void => {
    if (!changes) return;
    for (const d of DRIVES) {
      const amount = changes[d];
      if (typeof amount !== 'number' || amount === 0) continue;
      const length = per === 'second' ? lastsSec : 0;
      const floor = floors?.[d];
      const note = typeof floor === 'number' ? `only while above ${floor}` : when;
      out.push({ feeling: d, who, source, how, amount: round(amount), per, dose: round(per === 'second' ? amount * length : amount), lastsSec: length, quiet: quiet.includes(d), when: note });
    }
  };

  // 1. What each feeling does by itself.
  for (const d of DRIVES) {
    const gene = g.chem.drives[d];
    if (gene.driftPerSec) out.push({ feeling: d, who: 'itself', source: 'By itself', how: 'builds up over a minute', amount: round(gene.driftPerSec * 60), per: 'minute', dose: round(gene.driftPerSec * 60), lastsSec: 60, quiet: true, when: '' });
    if (gene.climbShare) {
      const at = g.low.above;
      const perMin = gene.climbShare * at * 60;
      out.push({ feeling: d, who: 'itself', source: 'By itself', how: `keeps climbing once above ${gene.climbsAbove} (a minute of it at ${at})`, amount: round(perMin), per: 'minute', dose: round(perMin), lastsSec: 60, quiet: true, when: `only above ${gene.climbsAbove}` });
    }
    if (gene.halfLifeSec) {
      const at = g.low.above;
      const perMin = -at * (1 - Math.pow(0.5, 60 / gene.halfLifeSec));
      out.push({ feeling: d, who: 'itself', source: 'By itself', how: `fades, by half every ${gene.halfLifeSec} s (a minute of it from ${at})`, amount: round(perMin), per: 'minute', dose: round(perMin), lastsSec: 60, quiet: true, when: '' });
    }
  }

  // 2. The things, every state and every action, as world.ts has them.
  for (const kind of KINDS) {
    const who: Who = kind === 'hand' ? 'you' : 'thing';
    const source = who === 'you' ? 'You' : KIND_NAMES[kind];
    const states = KIND_DEFS[kind].states.length ? KIND_DEFS[kind].states : [''];
    for (const state of states) {
      const cls = KIND_DEFS[kind].classFor(state);
      const def = CLASS_DEFS[cls];
      for (const verb of VERBS) {
        const own = def.affordances[verb];
        // A thing it can pick up and has nothing special for (throwing the doll) does what the action does anywhere.
        const fallback = !own && VERB_DEFS[verb].needsGrabbable && GRABBABLE.includes(kind) ? VERB_DEFS[verb].anywhere : undefined;
        const found = own ?? fallback;
        if (!found) continue;
        const a: Affordance = typeof found === 'function' ? found(g) : found;
        const how = a.note.replace('{thing}', KIND_NAMES[kind].toLowerCase());
        const length = g.body.actSeconds[verb as VerbName];
        add(who, source, how, a.drives, 'go', 0, [], '', a.floors);
        add(who, source, how, a.drivesPerSec, 'second', length, [], '', a.floors);
        add(who, source, `${how}, when it eases nothing`, a.ifNoRelief, 'go', 0, [], 'only when there was nothing to ease');
        if (a.tires) add(who, source, how, { tiredness: a.tires }, 'go', 0, ['tiredness']);
        add(who, source, how, a.drifts, 'second', length, DRIVES);
      }
    }
  }

  // 3. What the critter's own actions do anywhere (lying on the floor, a jump on the spot).
  for (const verb of VERBS) {
    const v = VERB_DEFS[verb];
    if (!v.anywhere || v.needsGrabbable) continue;
    const a: Affordance = typeof v.anywhere === 'function' ? v.anywhere(g) : v.anywhere;
    const length = g.body.actSeconds[verb];
    add('body', 'Its own body', a.note, a.drives, 'go', 0, [], '', a.floors);
    add('body', 'Its own body', a.note, a.drivesPerSec, 'second', length, [], '', a.floors);
    add('body', 'Its own body', `${a.note}, when it eases nothing`, a.ifNoRelief, 'go', 0, [], 'only when there was nothing to ease');
    if (a.tires) add('body', 'Its own body', a.note, { tiredness: a.tires }, 'go', 0, ['tiredness']);
    add('body', 'Its own body', a.note, a.drifts, 'second', length, DRIVES);
  }

  // 4. What sim.ts does itself.
  for (const x of EXTRAS) {
    const source = x.who === 'you' ? 'You' : x.who === 'body' ? 'Its own body' : KIND_NAMES[x.kind as KindName];
    const how = typeof x.how === 'function' ? x.how(g) : x.how;
    add(x.who, source, how, x.changes(g), x.per, x.lastsSec ? x.lastsSec(g) : LASTS_SEC, x.quiet, x.when ? x.when(g) : '', x.floors?.(g));
  }

  // 5. Being low: each low state makes some other feelings build up (unpunished).
  for (const d of DRIVES) {
    const st = g.low.states[d];
    add('body', 'Its own body', `being in ${st.name} (low when ${FEELINGS[d]})`, st.drives, 'second', LASTS_SEC, DRIVES, `only while ${FEELINGS[d]} is low`);
  }

  // Count each source once a side: its strongest. A thing is one source; each situation of its own body is one.
  const key = (e: Omit<FeelingEffect, 'counted'>): string => `${e.feeling}|${e.who === 'body' ? e.how : e.source}|${e.dose > 0 ? '+' : '-'}`;
  const best = new Map<string, number>();
  out.forEach((e, i) => {
    if (e.who === 'you' || e.who === 'itself') return;
    const k = key(e);
    const j = best.get(k);
    if (j === undefined || Math.abs(e.dose) > Math.abs(out[j].dose)) best.set(k, i);
  });
  const counted = new Set(best.values());
  return out.map((e, i) => ({ ...e, counted: e.who === 'itself' || counted.has(i) }));
}

/** One row per feeling: the two sides, the score, and the strongest of each. */
export function feelingBalance(g: Genome = defaultGenome(), effects: FeelingEffect[] = feelingEffects(g)): FeelingBalance[] {
  return DRIVES.map((d) => {
    const mine = effects.filter((e) => e.feeling === d);
    const natural = mine.filter((e) => e.who === 'itself').reduce((s, e) => s + e.dose, 0);
    const up = mine.filter((e) => e.counted && e.who !== 'itself' && e.dose > 0);
    const down = mine.filter((e) => e.counted && e.who !== 'itself' && e.dose < 0);
    const raised = round(Math.max(0, natural) + up.reduce((s, e) => s + e.dose, 0));
    const eased = round(-Math.min(0, natural) - down.reduce((s, e) => s + e.dose, 0));
    const hi = Math.max(raised, eased);
    const score = hi > 0 ? Math.round((100 * Math.min(raised, eased)) / hi) : 100;
    const lean = score >= EVEN_FROM ? 'about even' : eased > raised ? 'leans easy' : 'leans hard';
    const name = (e: FeelingEffect | undefined): string => (e ? `${e.who === 'body' ? e.how : `${e.source}: ${e.how}`} (${e.dose > 0 ? '+' : '−'}${round(Math.abs(e.dose))})` : 'nothing');
    const strongest = (list: FeelingEffect[]): FeelingEffect | undefined => list.slice().sort((a, b) => Math.abs(b.dose) - Math.abs(a.dose))[0];
    const yours = strongest(mine.filter((e) => e.who === 'you' && e.dose < 0));
    return {
      feeling: d,
      label: label(d),
      natural: round(natural),
      raised,
      eased,
      score,
      lean,
      raisers: up.length,
      easers: down.length,
      topRaiser: name(strongest(up)),
      topEaser: name(strongest(down)),
      youEase: yours ? round(-yours.dose) : 0,
      youEaseHow: yours ? yours.how : '',
    };
  });
}

// --- What catches its eye (Rob, 11/20: the dashboard should show visibility too) --------------------------------
//
// Where it looks is chosen from what it feels and hears, plus how much each thing catches its eye right now
// (`visibility` in sim.ts): nearness, moving, a thing's own pull (a flame), a light near it, and something that just
// happened to it (dropped, popped, filled). These are those numbers, read from the same places.

export interface EyeEffect {
  who: Who;
  /** The thing, or "Any thing", "Its own eyes", "You". */
  source: string;
  how: string;
  /** How much more it catches the eye (attention's pull, the same scale as a word or a pointing). */
  pull: number;
  /** 'always': while it's there (in that state). 'event': when it happens, fading. 'light': on things near it. */
  kind: 'always' | 'event' | 'light' | 'sight';
  when: string;
}

interface EyeExtra {
  who: Who;
  kind?: KindName;
  source?: string;
  how: string;
  pull: (g: Genome) => number;
  type: EyeEffect['kind'];
  when?: (g: Genome) => string;
}

/** The eye-catches sim.ts applies itself. Like EXTRAS: add one here when a pass adds one there. */
const EYE_EXTRAS: EyeExtra[] = [
  { who: 'thing', source: 'Any thing', how: 'put down in front of it (by you, or it drops it)', pull: (g) => g.world.dropCatch, type: 'event', when: (g) => `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  { who: 'thing', source: 'Any thing', how: 'thrown', pull: (g) => g.world.throwCatch, type: 'event', when: (g) => `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  { who: 'thing', source: 'Any thing', how: 'moving (rolling, flying, nudged)', pull: (g) => g.brain.movementPull, type: 'event', when: () => 'while it moves' },
  { who: 'thing', kind: 'jack', how: 'pops open', pull: (g) => g.world.popCatch, type: 'event', when: (g) => `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  { who: 'thing', kind: 'soup', how: 'you fill it', pull: (g) => g.world.fillCatch, type: 'event', when: (g) => `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  { who: 'thing', kind: 'jambox', how: 'its music starts', pull: (g) => g.world.musicCatch, type: 'event', when: (g) => `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` },
  { who: 'thing', kind: 'doll', how: 'a squeak', pull: (g) => g.world.squeakDrawsEye, type: 'event', when: (g) => `fades by half every ${g.world.squeakHalfLifeSec} s` },
  { who: 'thing', kind: 'candle', how: 'its light, on things near it', pull: (g) => g.world.candleLightPull, type: 'light', when: (g) => `while lit; within ${g.world.candleLightRange} steps, the nearer the more` },
  { who: 'thing', kind: 'platform', how: 'up there, everything counts as near', pull: (g) => g.brain.proximityPull * g.world.platformSight, type: 'sight', when: () => 'while it is up there; it sees the whole room' },
  { who: 'body', source: 'Its own eyes', how: 'nearness', pull: (g) => g.brain.proximityPull, type: 'sight', when: (g) => `right beside it; nothing at ${g.brain.proximityRange} steps` },
  { who: 'body', source: 'Its own eyes', how: 'sight', pull: () => 0, type: 'sight', when: (g) => `it sees ${Math.round(g.brain.sightShare * 100)}% of the room's width each way; up on the platform, all of it` },
  { who: 'you', source: 'You', how: 'you tap a thing (pointing)', pull: (g) => g.brain.pointPull, type: 'event', when: (g) => `only within its sight from the thirteenth pass; fades by half every ${g.brain.pointHalfLifeSec} s` },
  { who: 'you', source: 'You', how: 'you hold a thing up', pull: (g) => g.brain.showPull, type: 'event', when: (g) => `fades by half every ${g.brain.showHalfLifeSec} s` },
  { who: 'you', source: 'You', how: 'you say a word it knows for a thing', pull: (g) => g.brain.wordPull, type: 'event', when: (g) => `fades by half every ${g.brain.heardHalfLifeSec} s` },
];

/** Everything that makes a thing catch its eye, with how much. */
export function eyeEffects(g: Genome = defaultGenome()): EyeEffect[] {
  const out: EyeEffect[] = [];
  for (const kind of KINDS) {
    const who: Who = kind === 'hand' ? 'you' : 'thing';
    const source = who === 'you' ? 'You' : KIND_NAMES[kind];
    const states = KIND_DEFS[kind].states.length ? KIND_DEFS[kind].states : [''];
    for (const state of states) {
      const def = CLASS_DEFS[KIND_DEFS[kind].classFor(state)];
      const pull = def.drawsEye?.(g) ?? 0;
      if (pull) out.push({ who, source, how: 'just by being there', pull, kind: 'always', when: state ? `while ${state}` : '' });
      for (const verb of VERBS) {
        const found = def.affordances[verb];
        if (!found) continue;
        const a: Affordance = typeof found === 'function' ? found(g) : found;
        if (a.catches) out.push({ who, source, how: a.note.replace('{thing}', KIND_NAMES[kind].toLowerCase()), pull: a.catches, kind: 'event', when: `fades by half every ${g.brain.eyeCatchHalfLifeSec} s` });
      }
    }
  }
  for (const x of EYE_EXTRAS) {
    const source = x.source ?? KIND_NAMES[x.kind as KindName];
    out.push({ who: x.who, source, how: x.how, pull: round(x.pull(g)), kind: x.type, when: x.when ? x.when(g) : '' });
  }
  return out;
}

// --- The grid: each source against each feeling, at a glance ------------------------------------------------------

export interface GridCell {
  /** The strongest way it eases the feeling, one go, as a positive number. 0 if it doesn't. */
  ease: number;
  /** The strongest way it raises the feeling, one go. 0 if it doesn't. */
  raise: number;
  /** How many ways it changes the feeling. */
  ways: number;
}

export interface GridRow {
  source: string;
  who: Who;
  cells: Record<DriveName, GridCell>;
  /** The most it catches the eye in any one way, and how. */
  eye: number;
  eyeHow: string;
}

/** One row per source (each thing, then its own body, the feelings by themselves, and you), one cell per feeling. */
export function effectGrid(effects: FeelingEffect[] = feelingEffects(), eyes: EyeEffect[] = eyeEffects()): GridRow[] {
  const things = KINDS.filter((k) => k !== 'hand').map((k) => KIND_NAMES[k]);
  const sources: { source: string; who: Who }[] = [
    ...things.map((source) => ({ source, who: 'thing' as Who })),
    { source: 'Any thing', who: 'thing' },
    { source: 'Its own body', who: 'body' },
    { source: 'By itself', who: 'itself' },
    { source: 'You', who: 'you' },
  ];
  return sources
    .map(({ source, who }) => {
      const mine = effects.filter((e) => e.source === source);
      const cells = Object.fromEntries(
        DRIVES.map((d) => {
          const f = mine.filter((e) => e.feeling === d);
          const ease = Math.max(0, ...f.filter((e) => e.dose < 0).map((e) => -e.dose));
          const raise = Math.max(0, ...f.filter((e) => e.dose > 0).map((e) => e.dose));
          return [d, { ease: round(ease), raise: round(raise), ways: f.length }];
        }),
      ) as Record<DriveName, GridCell>;
      const seen = eyes.filter((e) => e.source === (source === 'Its own body' ? 'Its own eyes' : source)).sort((a, b) => b.pull - a.pull)[0];
      return { source, who, cells, eye: seen ? seen.pull : 0, eyeHow: seen ? seen.how : '' };
    })
    .filter((r) => r.eye > 0 || DRIVES.some((d) => r.cells[d].ways > 0));
}
