// Sickness, defined once (H2a, 11/21; Rob's SK1, SK2 and SK5). Every kind of sickness is one `Sickness`: its name,
// whether it is internal (a feeling left high too long) or external (caused by a thing), what causes it, what it does
// (to how fast feelings climb, to its temperature, to what it can do), how it looks, how it ends, what helps, and whether
// it spreads to another critter.
//
// The internal ones are today's six low states (SK2). Their numbers stay where they were, in the genome
// (`low.states`), and the code that runs them stays in low.ts and health.ts: `sicknesses` reads the genome, so what is
// written here can't drift from what runs. Fever is the first external one (SK3), from overripe fruit: since H2b it is
// wired (fever.ts runs it), and its numbers are the genome's `sick.fever`, read here the same way. Nothing spreads (SK5:
// the field is there, off).

import type { Genome, LowEffect } from './genome.ts';
import { defaultGenome } from './genome.ts';
import type { DriveName } from './types.ts';
import { DRIVES } from './types.ts';
import { deathOf, feverShare } from './overrides.ts';

/** What one sickness does while it has it. 1 (or 0 for the added amounts) means no change. */
export interface SicknessEffects {
  /** How much faster a feeling climbs (2 is twice as fast). Missing means as usual. */
  climbs: Partial<Record<DriveName, number>>;
  /** A feeling that builds up by itself, a second, unpunished, like a drift (negative eases). */
  builds: Partial<Record<DriveName, number>>;
  /**
   * How far its body temperature moves, as a share of the way from the middle to the hot end (negative: toward the cold
   * end). 0 for none. (The scale is H1's body temperature.)
   */
  temperature: number;
  /** What it can do: the share of its walking speed it keeps, and the rest of what being low changes (see LowEffect). */
  walk: number;
  feelInputs: number;
  attentionNoise: number;
  decisionNoise: number;
  sleepLonger: number;
  doesLess: number;
  avoids: number;
  answers: number;
}

export interface Sickness {
  /** Its name, as the page shows it ("stupor", "fever"). */
  name: string;
  /** Internal: caused by a feeling left high (SK2). External: caused by a thing (SK3). */
  kind: 'internal' | 'external';
  /** What causes it: a feeling above `low.above`, or a thing. `wired` false: defined, but nothing in the sim causes it yet. */
  cause: { feeling: DriveName } | { thing: string; how: string; wired: boolean };
  effects: SicknessEffects;
  /** How it shows, to Rob and to the other critter (X1: if it can be learned, it has to show). By shape, never colour. */
  looks: string;
  /** How it ends. */
  ends: string;
  /** What helps it end sooner. */
  helps: string[];
  /** Can it pass to another critter? (SK5: off for every sickness for now.) */
  spreads: boolean;
}

/** How each internal sickness looks: its face, body and printed mark in the puppet (C1b). */
const LOOKS: Record<DriveName, string> = {
  hunger: 'slumped and slow, with an empty-bowl mark',
  tiredness: 'drooping, eyes half shut, with two down chevrons',
  boredom: 'flat and still, with a rain-cloud mark',
  loneliness: 'flat and still, with a rain-cloud mark, and it sobs',
  distress: 'steam puffs from its head and a cross-popped anger mark',
  pain: 'limping, with a crutch mark',
  fear: 'crouched and shaking, with a lightning-bolt mark',
};

/** What helps each internal one: easing the feeling behind it, and the soup (medicine, twelfth pass). */
const HELPS: Record<DriveName, string[]> = {
  hunger: ['food', 'soup'],
  tiredness: ['sleep', 'the bed', 'soup'],
  boredom: ['play', 'something new to look at', 'soup'],
  loneliness: ['a pat', 'your voice', 'another critter it likes', 'soup'],
  distress: ['a pat', 'food', 'soup'],
  pain: ['rest', 'soup'],
  fear: ['a pat', 'your hand', 'soup'],
};

function fromLow(e: LowEffect): SicknessEffects {
  const builds: Partial<Record<DriveName, number>> = {};
  for (const d of DRIVES) if (e.drives[d]) builds[d] = e.drives[d];
  return {
    climbs: {},
    builds,
    temperature: 0,
    walk: e.walk,
    feelInputs: e.feelInputs,
    attentionNoise: e.attentionNoise,
    decisionNoise: e.decisionNoise,
    sleepLonger: e.sleepLonger,
    doesLess: e.doesLess,
    avoids: e.avoids,
    answers: e.answers,
  };
}

/** No change to anything: what an effect is before a sickness says otherwise. */
const NO_EFFECT: SicknessEffects = {
  climbs: {},
  builds: {},
  temperature: 0,
  walk: 1,
  feelInputs: 1,
  attentionNoise: 1,
  decisionNoise: 1,
  sleepLonger: 1,
  doesLess: 0,
  avoids: 0,
  answers: 1,
};

/**
 * Fever, the first external sickness (SK3, Rob): from eating overripe fruit, its temperature climbs, and sore and tired
 * rise faster for a few minutes. Rest helps, and so does a cool spot (H3's fan and ice box; for now, away from a fire,
 * which makes it last longer). It hurts through feelings only (TE4). Wired since H2b (fever.ts), read from the genome's
 * `sick.fever`.
 */
export function feverOf(g: Genome): Sickness {
  const f = g.sick.fever;
  const climbs: Partial<Record<DriveName, number>> = {};
  for (const d of DRIVES) if (f.climbs[d] !== 1) climbs[d] = f.climbs[d];
  return {
    name: 'fever',
    kind: 'external',
    cause: { thing: 'overripe fruit', how: 'eating it', wired: true },
    effects: { ...NO_EFFECT, climbs, builds: f.aches ? { pain: f.aches } : {}, temperature: feverShare(f.warmShare), walk: f.walk, doesLess: f.doesLess },
    looks: 'the feverish face: it sways, its eyes are spirals, a thermometer sticks out of its mouth and a drop of sweat is on its brow; the card prints a thermometer and "feverish"; its temperature bar goes toward the hot end',
    ends: `by itself, after about ${Math.round(f.lastsSec / 60)} minutes (${f.restTimes} times as fast while it rests, ${f.byFireTimes} times by a fire); then the warmth it brought goes again`,
    helps: ['rest', 'a ripe fruit or a flower (the plant\'s slow cure)', 'cold: a cool spot (away from a fire for now; the fan and the ice box, H3)'],
    spreads: false,
  };
}

/** Fever as the default genome has it. */
export const FEVER: Sickness = feverOf(defaultGenome());

/** The external sicknesses, in the order they were added. */
export function externalSicknesses(g: Genome): Sickness[] {
  return [feverOf(g)];
}
/** The external sicknesses as the default genome has them. */
export const EXTERNAL: readonly Sickness[] = externalSicknesses(defaultGenome());

/** The internal sicknesses (SK2): one for each feeling, read from its low state in the genome. */
export function internalSicknesses(g: Genome): Sickness[] {
  const low = g.low;
  return DRIVES.map((d) => ({
    name: low.states[d].name,
    kind: 'internal' as const,
    cause: { feeling: d },
    effects: fromLow(low.states[d]),
    looks: LOOKS[d],
    ends: `once its ${d} is below ${low.leaveBelow}, over ${low.recoverSec} s; left at ${deathOf('deathAt', low.deathAt)} or more for ${deathOf('deathAfterSec', low.deathAfterSec)} s while the game is in view, it dies`,
    helps: HELPS[d],
    spreads: false,
  }));
}

/** Every sickness there is (SK1): the six low states, one for each of the seven feelings, then fever. */
export function sicknesses(g: Genome): Sickness[] {
  return [...internalSicknesses(g), ...externalSicknesses(g)];
}

/** One line per sickness, for the cards and the notes: "stupor (internal, from hunger): ...". */
export function sicknessLine(x: Sickness): string {
  const cause = 'feeling' in x.cause ? `from ${x.cause.feeling} left high` : `from ${x.cause.how} ${x.cause.thing}${x.cause.wired ? '' : ' (not wired yet)'}`;
  const e = x.effects;
  const parts: string[] = [];
  for (const [d, k] of Object.entries(e.climbs)) parts.push(`${d} climbs ${k} times as fast`);
  for (const [d, v] of Object.entries(e.builds)) parts.push(`${d} ${v! > 0 ? 'builds' : 'eases'} ${Math.abs(v!)} a second`);
  if (e.temperature) parts.push(`temperature ${e.temperature > 0 ? 'up' : 'down'} ${Math.abs(e.temperature)} of the way`);
  if (e.walk !== 1) parts.push(`walks at ${e.walk} speed`);
  if (e.doesLess) parts.push(`does less (+${e.doesLess})`);
  if (e.avoids) parts.push(`avoids things (+${e.avoids})`);
  if (e.sleepLonger !== 1) parts.push(`sleeps ${e.sleepLonger} times as long`);
  if (e.feelInputs !== 1) parts.push(`feelings count ${e.feelInputs}`);
  if (e.attentionNoise !== 1) parts.push(`looks about ${e.attentionNoise}`);
  if (e.decisionNoise !== 1) parts.push(`choices ${e.decisionNoise} as random`);
  if (e.answers !== 1) parts.push(`answers you ${e.answers}`);
  return `${x.name} (${x.kind}, ${cause}): ${parts.join(', ') || 'no effect'}. Looks: ${x.looks}. Ends ${x.ends}. Helps: ${x.helps.join(', ')}.${x.spreads ? ' Spreads.' : ''}`;
}
