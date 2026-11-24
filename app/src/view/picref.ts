// What a picture on the page can be of (SC), and which picture a class of thing in the room is: no drawing here, so the
// tests and the log mapper can use it. (pictures.ts draws them.)

import { CLASSES, KIND_DEFS, KINDS } from '../core/index.ts';
import { LOAF_STATES } from '../core/world.ts';
import type { ClassName, KindName } from '../core/index.ts';

/** What a picture shows: a kind of thing in a look ('lit', 'open', ''), or one critter. */
export type PicRef = { type: 'thing'; kind: KindName; look: string } | { type: 'critter'; id: number; sig: string };

export const thingRef = (kind: KindName, look = ''): PicRef => ({ type: 'thing', kind, look });
export const critterRef = (id: number, sig = ''): PicRef => ({ type: 'critter', id, sig });

/** The kind and look each class of thing is (what a critter sees): 'lit candle' is a candle that is lit. Built once. */
const CLASS_REFS = new Map<ClassName, { kind: KindName; look: string }>();
for (const kind of KINDS) {
  const def = KIND_DEFS[kind];
  // (The loaf is 'food' to a critter, as the apple is: the apple is the kind 'food'.)
  if (kind === 'bread' || kind === 'critter' || kind === 'hand') continue;
  for (const state of def.states.length ? def.states : ['']) {
    const cls = def.classFor(state);
    if (!CLASS_REFS.has(cls)) CLASS_REFS.set(cls, { kind, look: state });
  }
}
// (The plant in flower, the urn with water, and the fan bot, whose states are not all in its kind's list.)
CLASS_REFS.set('plant in flower', { kind: 'plant', look: 'flower' });
CLASS_REFS.set('water', { kind: 'urn', look: 'full' });

/** The picture of a class of thing, or null for one with none (the other critter and the hand are told apart by the caller). */
export function classRef(name: ClassName): PicRef | null {
  const r = CLASS_REFS.get(name);
  return r ? thingRef(r.kind, r.look) : null;
}

/** What is drawn for a kind in a room with these kinds: in the bigger room the food is the loaf (a critter sees either as food). */
export function drawnAs(kind: KindName, look: string, kinds: readonly KindName[]): { kind: KindName; look: string } {
  return kind === 'food' && !kinds.includes('food') && kinds.includes('bread') ? { kind: 'bread', look: LOAF_STATES[0] } : { kind, look };
}

/** The kind a class of thing belongs to (for a tray tile's word), or null. */
export function kindOfClassName(name: ClassName): KindName | null {
  return CLASS_REFS.get(name)?.kind ?? null;
}

/** Every class that belongs to a kind (the candle and the lit candle are both the candle). */
export function classesOfKind(kind: KindName): ClassName[] {
  // (The loaf is food to a critter, as the apple is.)
  const k = kind === 'bread' ? 'food' : kind;
  return CLASSES.filter((c) => CLASS_REFS.get(c)?.kind === k);
}
