// The mind: rules about experience in general (Rob, 11/21: "each effect has one home").
//
// Getting used to things. The critter keeps a familiarity count for each source: what it did, and to what (bouncing on
// the bed, pushing the ball, popping the jack, hearing the squeak, a pair's glimmer). Each repeat counts for less, by
// `mind.getsUsed` a time; the count is forgotten by half every `mind.forgetHalfLifeSec`, whatever it does meanwhile, so a
// pleasure it left alone for a while is fresh again. Which feelings wear thin is one switch each (`mind.wearsThin`): fun
// and frights do; needs and company don't.
//
// It replaces the jack's, the squeak's and the glimmer's own rules. A thing that ever needs to be an exception says so
// with a stated flag, not numbers of its own.

import type { Genome } from './genome.ts';
import type { DriveName } from './types.ts';
import { DRIVES } from './types.ts';
import type { Affordance, DriveChanges } from './world.ts';

/** What it did, to what: the source its familiarity is counted by. A thing can name the source (every way of popping the jack is the one pop). */
export function sourceOf(verb: string, cls: string | null, aff?: Pick<Affordance, 'source'>): string {
  return aff?.source ?? (cls ? `${verb} ${cls}` : verb);
}

/** Does this change in this feeling wear thin with repeats? (The switch's sign is the direction that does.) */
export function wears(g: Genome, d: DriveName, delta: number): boolean {
  const sw = g.mind.wearsThin[d] ?? 0;
  return sw !== 0 && delta !== 0 && Math.sign(sw) === Math.sign(delta);
}

/** How much a source still counts after `count` repeats: 1, then getsUsed, getsUsed², ... */
export function freshness(g: Genome, count: number): number {
  return Math.pow(g.mind.getsUsed, Math.max(0, count));
}

/** The changes as it feels them, used to the source `count` times: the ones that wear thin are scaled down. */
export function felt(g: Genome, changes: DriveChanges | undefined, count: number): DriveChanges | undefined {
  if (!changes || count <= 0) return changes;
  const f = freshness(g, count);
  let out: DriveChanges | undefined;
  for (const d of DRIVES) {
    const v = changes[d];
    if (typeof v !== 'number' || !wears(g, d, v)) continue;
    out ??= { ...changes };
    out[d] = v * f;
  }
  return out ?? changes;
}

/** Does any of these changes wear thin? */
export function anyWears(g: Genome, changes: DriveChanges | undefined): boolean {
  return !!changes && DRIVES.some((d) => wears(g, d, changes[d] ?? 0));
}

/**
 * How worn a source is when it comes round once every `everySec`, once it has settled: the count c that a repeat adds 1
 * to and forgetting brings back to c, so c = (c + 1) × ½^(everySec / half-life). For the balance score.
 */
export function wornAtPace(g: Genome, everySec: number, by = 1): number {
  const keep = g.mind.forgetHalfLifeSec > 0 ? Math.pow(0.5, everySec / g.mind.forgetHalfLifeSec) : 0;
  // (NP: a thing that counts only `by` of a repeat, the trampoline: c = (c + by) × keep.)
  return freshness(g, keep < 1 ? (by * keep) / (1 - keep) : Infinity);
}
