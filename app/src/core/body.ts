// The body: what an action costs (Rob, 11/21: "each effect has one home").
//
// Each action has a row of effort in the genome (`body.effort`, by verb, a go; walking and carrying a room unit). Effort is
// how hard the action is on the body, not what it costs. One converter, `exertion`, turns effort into what it costs:
// tiredness and hunger, unpunished, the way walking tires it. A thing never charges a cost of its own; a thing that makes
// an action harder or easier says so with `effortTimes` on its row in world.ts ("jumping on the trampoline ×1.5").
//
// Today the converter is plain multiplication. A real exertion model (energy reserves, recovery, soreness from overdoing
// it) would replace `exertion` and nothing else: the rows say how hard things are, the converter says what that does.

import type { Genome } from './genome.ts';
import type { DriveName, VerbName } from './types.ts';

/** What a go of an action is to the body: its row's effort, times what the thing says about it. */
export function effortOf(g: Genome, verb: VerbName, effortTimes = 1): number {
  return (g.body.effort[verb] ?? 0) * effortTimes;
}

/** Effort a room unit walked: walking, and carrying something on top. */
export function walkEffort(g: Genome, carrying: boolean): number {
  return g.body.walkEffortPerUnit + (carrying ? g.body.carryEffortPerUnit : 0);
}

/** The converter: what an amount of effort costs, by drive. Unpunished (applied the way a drift is). */
export function exertion(g: Genome, effort: number): Partial<Record<DriveName, number>> {
  if (!(effort > 0)) return {};
  return { tiredness: effort * g.body.tirePerEffort, hunger: effort * g.body.hungerPerEffort };
}

/**
 * The converter's third output (H1, TE5): how much an amount of effort warms its body (heat.ts). Quiet, like the other two.
 */
export function exertionHeat(g: Genome, effort: number): number {
  return effort > 0 ? effort * g.heat.perEffort : 0;
}

/** Is this go exercise? A label only (for cards and the dashboard), worked out from the effort: a hard burst or more. */
export function isExercise(g: Genome, effort: number): boolean {
  return g.body.exerciseAt > 0 && effort >= g.body.exerciseAt - 1e-9;
}

/** How a row's effort reads on a card. */
export function effortWord(g: Genome, effort: number): string {
  if (isExercise(g, effort)) return 'exercise';
  if (effort >= g.body.exerciseAt / 2) return 'moderate effort';
  return 'light effort';
}
