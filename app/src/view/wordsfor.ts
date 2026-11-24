// The player's own word for a thing or an action, as a critter has learned it (SC): what goes under a picture, and beside an
// icon in the log. Blank (null) until the critter knows one.

import { CLASSES, VERBS, living, meaningOf, selectedCritter } from '../core/index.ts';
import type { Critter, KindName, SimState, VerbName } from '../core/index.ts';
import { classesOfKind } from './picref.ts';

/** The word it knows for a kind of thing (any of its looks: the candle and the lit candle are the candle), or null. */
export function knownWordForKind(me: Critter | undefined, kind: KindName): string | null {
  if (!me) return null;
  const classes = new Set<string>(classesOfKind(kind));
  for (const w of me.lang.words) {
    if (!w.known) continue;
    const m = meaningOf(w);
    if (m && m.kind === 'noun' && classes.has(CLASSES[m.index])) return w.spelling && w.spelling.toLowerCase() === w.text ? w.spelling : w.text;
  }
  return null;
}

/** The word it knows for an action, or null. */
export function knownWordForVerb(me: Critter | undefined, verb: VerbName): string | null {
  if (!me) return null;
  const v = VERBS.indexOf(verb);
  for (const w of me.lang.words) {
    if (!w.known) continue;
    const m = meaningOf(w);
    if (m && m.kind === 'verb' && m.index === v) return w.spelling && w.spelling.toLowerCase() === w.text ? w.spelling : w.text;
  }
  return null;
}

/** The critter a row is about: the one it names, else the selected one. */
export function critterFor(s: SimState | null, who: number | null | undefined): Critter | undefined {
  if (!s) return undefined;
  return (typeof who === 'number' ? s.critters.find((c) => c.id === who) : undefined) ?? selectedCritter(s) ?? living(s)[0];
}
