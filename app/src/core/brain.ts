// The brain: two small layers of connections and one learning rule.
//
// Attention layer: drives and heard nouns -> one cell per class of object. Strongest cell wins the gaze.
// Decision layer:  the situation and heard verbs -> one cell per action. Strongest cell wins.
//
// The situation is described by simple input cells, some watching one thing and some watching two:
//   "bias"                   always on (what it tends to do in general)
//   "see:ball"               on when it is attending to a ball
//   "feel:hunger"            as active as the drive is strong
//   "feel:hunger+see:food"   active only when both are true
//   "hear:push"              active when it has just heard a word it links to "push"
//   "holding:doll"           on while it holds the doll (thirteenth pass; in both layers, so where it looks can
//                            depend on what it carries)
// A new situation shares the simpler cells with old ones, so experience carries over.
//
// Learning, in four steps:
//   1. Every connection that is feeding the winning cell gets marked "responsible". The mark fades.
//   2. Reward strengthens the excitatory weight of marked connections.
//   3. Punishment strengthens the inhibitory weight of marked connections.
//   4. Those are fast weights. They drift back toward slow weights, and the slow weights
//      creep a little toward them. One scolding works now and mostly wears off;
//      repeated ones become the pet's lasting opinion.

import type { Genome, InstinctGene } from './genome.ts';
import type { Critter, KindName, Layout, SimState, Tract } from './types.ts';
import { apart } from './place.ts';
import { objectOfClass } from './room.ts';
import { CLASSES, DRIVES, STATES, TICK_HZ, VERBS, currentLayout } from './types.ts';
import { lowMods } from './low.ts';
import { atEdge } from './room.ts';
import { HIGH_SHELF, LADDER } from './world.ts';

const C = CLASSES.length;
const D = DRIVES.length;
const V = VERBS.length;
const S = STATES.length;
const HUNGER_D = DRIVES.indexOf('hunger');

/**
 * Where each kind of input cell starts in the attention layer's input list. The last ones (thirteenth pass) say what it
 * holds, one per class, so "holding the doll, look at the bed" can be learned.
 */
export const ATT = { bias: 0, feel: 1, hear: 1 + D, hold: 1 + D + C, size: 1 + D + C + C };
/**
 * Where each kind of input cell starts in the decision layer's input list. The last cells are about the pet itself
 * ("is: holding something"), so a state can call for an action the way seeing a thing can.
 */
export const DEC = {
  bias: 0,
  see: 1,
  feel: 1 + C,
  pair: 1 + C + D,
  hear: 1 + C + D + D * C,
  state: 1 + C + D + D * C + V,
  // (Thirteenth pass: what it holds, one per class, as in the attention layer. The general "is: holding" stays.)
  hold: 1 + C + D + D * C + V + S,
  size: 1 + C + D + D * C + V + S + C,
};

export function newTract(nIn: number, nOut: number): Tract {
  const zeros = (): number[] => new Array<number>(nIn * nOut).fill(0);
  return { nIn, nOut, excFast: zeros(), excSlow: zeros(), inhFast: zeros(), inhSlow: zeros(), responsible: zeros() };
}

export function attentionInputLabels(layout: Layout = currentLayout()): string[] {
  const out: string[] = ['bias'];
  for (const d of layout.drives) out.push(`feel:${d}`);
  for (const c of layout.classes) out.push(`hear:${c}`);
  if (layout.holds) for (const c of layout.classes) out.push(`holding:${c}`);
  return out;
}

export function decisionInputLabels(layout: Layout = currentLayout()): string[] {
  const out: string[] = ['bias'];
  for (const c of layout.classes) out.push(`see:${c}`);
  for (const d of layout.drives) out.push(`feel:${d}`);
  for (const d of layout.drives) for (const c of layout.classes) out.push(`feel:${d}+see:${c}`);
  for (const v of layout.verbs) out.push(`hear:${v}`);
  for (const st of layout.states) out.push(`is:${st}`);
  if (layout.holds) for (const c of layout.classes) out.push(`holding:${c}`);
  return out;
}

/**
 * Lay a saved bundle of connections out again under new names: each connection keeps its weights if both its input
 * and its output still exist (matched by name), and a connection to anything new starts at zero, as at birth.
 */
export function remapTract(t: Tract, inFrom: readonly string[], outFrom: readonly string[], inTo: readonly string[], outTo: readonly string[]): Tract {
  const out = newTract(inTo.length, outTo.length);
  const inIndex = new Map(inFrom.map((label, i) => [label, i]));
  const outIndex = new Map(outFrom.map((label, o) => [label, o]));
  for (let i = 0; i < inTo.length; i++) {
    const fi = inIndex.get(inTo[i]);
    if (fi === undefined) continue;
    for (let o = 0; o < outTo.length; o++) {
      const fo = outIndex.get(outTo[o]);
      if (fo === undefined) continue;
      const from = fi * t.nOut + fo;
      const to = i * out.nOut + o;
      out.excFast[to] = t.excFast[from];
      out.excSlow[to] = t.excSlow[from];
      out.inhFast[to] = t.inhFast[from];
      out.inhSlow[to] = t.inhSlow[from];
      out.responsible[to] = t.responsible[from];
    }
  }
  return out;
}

/** Activity of each attention input cell right now. */
export function attentionInputs(s: SimState, me: Critter): number[] {
  const x = new Array<number>(ATT.size).fill(0);
  x[ATT.bias] = me.genome.brain.biasActivity;
  // (In some low states its feelings count for less: see low.ts.)
  const feel = lowMods(me).feelInputs;
  for (let d = 0; d < D; d++) x[ATT.feel + d] = me.chem.drives[d] * feel;
  for (let c = 0; c < C; c++) x[ATT.hear + c] = me.brain.heardNoun[c] * me.genome.brain.wordPull;
  const held = heldClass(s, me);
  if (held >= 0) x[ATT.hold + held] = me.genome.brain.seeActivity;
  return x;
}

/** The class of the thing it holds right now (thirteenth pass: the water, not the empty urn), or -1. */
export function heldClass(s: SimState, me: Critter): number {
  if (me.pet.holding < 0) return -1;
  return s.objects.find((o) => o.id === me.pet.holding && o.present)?.cls ?? -1;
}

/** Activity of each decision input cell right now. */
export function decisionInputs(s: SimState, me: Critter): number[] {
  const x = new Array<number>(DEC.size).fill(0);
  const seen = me.pet.attention;
  x[DEC.bias] = me.genome.brain.biasActivity;
  if (seen >= 0) x[DEC.see + seen] = me.genome.brain.seeActivity;
  const feel = lowMods(me).feelInputs;
  for (let d = 0; d < D; d++) {
    const level = me.chem.drives[d] * feel;
    x[DEC.feel + d] = level;
    if (seen >= 0) x[DEC.pair + d * C + seen] = level;
  }
  for (let v = 0; v < V; v++) x[DEC.hear + v] = me.brain.heardVerb[v] * me.genome.brain.wordPull;
  for (let st = 0; st < S; st++) x[DEC.state + st] = petStateActive(s, me, STATES[st]) ? me.genome.brain.seeActivity : 0;
  const held = heldClass(s, me);
  if (held >= 0) x[DEC.hold + held] = me.genome.brain.seeActivity;
  return x;
}

/** Is this true of the pet right now? (Perceived like seeing a thing, at the same strength.) */
export function petStateActive(s: SimState, me: Critter, state: string): boolean {
  if (state === 'holding') return me.pet.holding >= 0;
  if (state === 'asleep') return me.pet.asleep;
  // (Up high: on the platform, and since R1 on the high shelf or the ladder too, so what it learned up there carries.)
  if (state === 'on platform') return me.pet.perch !== -1;
  // (FL: by an edge up there; and which high place. The ladder is the high shelf's.)
  if (state === 'at edge') return atEdge(s, me);
  if (state === 'on floating platform') return me.pet.perch >= 0;
  if (state === 'on high shelf') return me.pet.perch === HIGH_SHELF || me.pet.perch === LADDER;
  // (GF step C, Rob 11/29: "hungry critters should obviously try eating when presented with an unfamiliar object".)
  if (state === 'hungry by a new thing') return hungryByNew(s, me);
  return false;
}

/**
 * Has it never tried eating this kind (GF step C)? Tried: a bite of it landed (`pet.tasted`), or (a save from before the
 * list) it learned to expect something of eating it.
 */
export function newToMouth(me: Critter, kind: KindName): boolean {
  return !me.pet.tasted?.includes(kind) && !me.pet.expects[`eat ${kind}`];
}

/** It tried eating this kind (a bite landed, GF step C): it is no longer new to its mouth. */
export function tasteOf(me: Critter, kind: KindName): void {
  const t = me.pet.tasted ?? [];
  if (!t.includes(kind)) me.pet.tasted = [...t, kind];
}

/**
 * GF step C: hungrier than `brain.tryNewAbove`, awake, looking at a thing (not the other critter, not your hand) within
 * `brain.tryNewWithin` that is new to its mouth. Then the input "is: hungry by a new thing" is on, and its instinct leans
 * it to try eating it (genome.ts). A food, it eats it and learns it as ever; not a food, it learns that, and once tried
 * the kind is no longer new, so the lean is gone.
 */
export function hungryByNew(s: SimState, me: Critter): boolean {
  const pet = me.pet;
  const g = me.genome.brain;
  // (Startled, a fright or a hurt still with it, it doesn't: `brain.frightHolds`.)
  if (pet.asleep || pet.attention < 0 || !(me.chem.drives[HUNGER_D] > g.tryNewAbove) || me.chem.punishment > g.frightHolds) return false;
  const obj = objectOfClass(s, me, pet.attention);
  if (!obj || obj.kind === 'hand' || obj.kind === 'critter' || !obj.present) return false;
  return apart(obj, pet) <= g.tryNewWithin && newToMouth(me, obj.kind);
}

/** How strongly the inputs call for output cell `o`: pushes minus hold-backs. */
export function tractScore(t: Tract, x: readonly number[], o: number): number {
  let sum = 0;
  for (let i = 0; i < t.nIn; i++) {
    const xi = x[i];
    if (xi === 0) continue;
    const k = i * t.nOut + o;
    sum += xi * (t.excFast[k] - t.inhFast[k]);
  }
  return sum;
}

/** Step 1: mark every connection currently feeding the winner as responsible. */
export function markResponsible(t: Tract, x: readonly number[], winner: number): void {
  if (winner < 0) return;
  for (let i = 0; i < t.nIn; i++) {
    const activity = x[i] > 1 ? 1 : x[i];
    if (activity <= 0) continue;
    const k = i * t.nOut + winner;
    if (activity > t.responsible[k]) t.responsible[k] = activity;
  }
}

/** Steps 2 and 3: reward grows the push, punishment grows the hold-back, in proportion to the mark. */
export function reinforce(t: Tract, reward: number, punishment: number, learnRate: number): void {
  if (reward <= 0 && punishment <= 0) return;
  const n = t.nIn * t.nOut;
  for (let k = 0; k < n; k++) {
    const mark = t.responsible[k];
    if (mark < 1e-3) continue;
    if (reward > 0) t.excFast[k] += learnRate * reward * mark * (1 - t.excFast[k]);
    if (punishment > 0) t.inhFast[k] += learnRate * punishment * mark * (1 - t.inhFast[k]);
  }
}

/** Punishment that reaches only some inputs' connections (a yuck's lesson: only what is about the thing). */
export function punishOnly(t: Tract, punishment: number, learnRate: number, aim: (input: number) => boolean): void {
  if (!(punishment > 0)) return;
  for (let i = 0; i < t.nIn; i++) {
    if (!aim(i)) continue;
    for (let o = 0; o < t.nOut; o++) {
      const k = i * t.nOut + o;
      const mark = t.responsible[k];
      if (mark >= 1e-3) t.inhFast[k] += learnRate * punishment * mark * (1 - t.inhFast[k]);
    }
  }
}

/**
 * Is this decision input about the thing it is looking at: seeing it, or a feeling paired with seeing it? (Only the
 * thing it looks at is seen, so these are the same cells a burn spreads on, in `spreadPain`.)
 */
export function aboutTheThing(i: number): boolean {
  return (i >= DEC.see && i < DEC.feel) || (i >= DEC.pair && i < DEC.hear);
}

/** Is this decision input about which high place it is up on (FL)? A fall's lesson reaches only these. */
export function aboutTheHighPlace(i: number): boolean {
  return i === DEC.state + STATES.indexOf('on floating platform') || i === DEC.state + STATES.indexOf('on high shelf');
}

/**
 * Step 4: fast weights drift back toward slow ones, and slow ones keep a share of the difference.
 * `fade` is the per-tick fraction of the gap the fast weight gives up.
 * `keep` is the share of any jump that ends up permanent.
 */
export function settle(t: Tract, fade: number, keep: number): void {
  const creep = keep >= 1 ? fade : (fade * keep) / (1 - keep);
  const n = t.nIn * t.nOut;
  for (let k = 0; k < n; k++) {
    const de = t.excFast[k] - t.excSlow[k];
    if (de !== 0) {
      t.excFast[k] -= de * fade;
      t.excSlow[k] += de * creep;
    }
    const di = t.inhFast[k] - t.inhSlow[k];
    if (di !== 0) {
      t.inhFast[k] -= di * fade;
      t.inhSlow[k] += di * creep;
    }
  }
}

export function fadeResponsible(t: Tract, factor: number): void {
  const n = t.nIn * t.nOut;
  for (let k = 0; k < n; k++) {
    const m = t.responsible[k] * factor;
    t.responsible[k] = m < 1e-4 ? 0 : m;
  }
}

/** The fraction of the fast/slow gap closed each tick, for a given half-life in seconds. */
export function fadeFraction(halfLifeSec: number): number {
  if (halfLifeSec <= 0) return 1;
  return 1 - Math.pow(0.5, 1 / (halfLifeSec * TICK_HZ));
}

/** Write the inborn weights into a freshly made brain. Unknown names are ignored, so a mutated genome can't crash it. */
export function applyInstincts(genome: Genome, attention: Tract, decision: Tract): void {
  const attIn = attentionInputLabels();
  const decIn = decisionInputLabels();
  const set = (t: Tract, i: number, o: number, gene: InstinctGene): void => {
    if (i < 0 || o < 0) return;
    const k = i * t.nOut + o;
    const w = Math.min(1, Math.abs(gene.weight));
    if (gene.weight >= 0) {
      t.excFast[k] = w;
      t.excSlow[k] = w;
    } else {
      t.inhFast[k] = w;
      t.inhSlow[k] = w;
    }
  };
  for (const gene of genome.brain.instincts) {
    if (gene.tract === 'attention') {
      set(attention, attIn.indexOf(gene.input), (CLASSES as readonly string[]).indexOf(gene.output), gene);
    } else {
      set(decision, decIn.indexOf(gene.input), (VERBS as readonly string[]).indexOf(gene.output), gene);
    }
  }
}

/**
 * A pet saved by an older build may have been born without an instinct today's pets have (the 3rd-pass pet had no
 * urge to eat when hungry, so it never fed itself). Give it each one it is missing, matched by tract, input and output,
 * and write it into the brain the way birth would have: a push or a hold-back at least that strong.
 * An instinct it does have is left as it is, whatever its weight. Returns the instincts that were added.
 */
export function addMissingInstincts(
  genome: Genome,
  attention: Tract,
  decision: Tract,
  current: readonly InstinctGene[],
  /**
   * Write these into the brain even if the genome already lists them. For instincts about something new to the save
   * (a thing or an action it has never had), the connection is new and so empty, whatever the genome says.
   */
  writeAll = false,
): InstinctGene[] {
  const key = (g: InstinctGene): string => `${g.tract}|${g.input}|${g.output}`;
  const have = new Set(genome.brain.instincts.map(key));
  const added = current.filter((g) => writeAll || !have.has(key(g))).map((g) => ({ ...g }));
  if (added.length === 0) return added;
  const attIn = attentionInputLabels();
  const decIn = decisionInputLabels();
  for (const gene of added) {
    const t = gene.tract === 'attention' ? attention : decision;
    const i = (gene.tract === 'attention' ? attIn : decIn).indexOf(gene.input);
    const o = ((gene.tract === 'attention' ? CLASSES : VERBS) as readonly string[]).indexOf(gene.output);
    if (i < 0 || o < 0) continue;
    const k = i * t.nOut + o;
    const w = Math.min(1, Math.abs(gene.weight));
    if (gene.weight >= 0) {
      t.excFast[k] = Math.max(t.excFast[k], w);
      t.excSlow[k] = Math.max(t.excSlow[k], w);
    } else {
      t.inhFast[k] = Math.max(t.inhFast[k], w);
      t.inhSlow[k] = Math.max(t.inhSlow[k], w);
    }
    if (!have.has(key(gene))) genome.brain.instincts.push(gene);
  }
  return added;
}
