// The reasons behind a choice (SC), as pictures: "feel:hunger+see:ball" is a feeling's label and the ball's picture, not a
// sentence naming the ball. Feelings keep their English labels; nothing else is named.

import { CLASSES, FEELINGS } from '../core/index.ts';
import type { ClassName, DriveName } from '../core/index.ts';
import type { HintItem } from './hints.ts';
import { classRef, critterRef } from './picref.ts';

/** Pictures for one cell of the decision's input, e.g. 'feel:hunger+see:ball'. `other` is the other critter, if there is one. */
export function inputItems(raw: string, other: { id: number; sig: string } | null): HintItem[] {
  if (raw === 'bias') return [{ label: 'habit' }];
  const out: HintItem[] = [];
  for (const part of raw.split('+')) {
    const [kind, name] = part.split(':');
    if (kind === 'feel') out.push({ label: FEELINGS[name as DriveName] ?? name });
    else if (kind === 'see' || kind === 'holding') {
      if (kind === 'holding') out.push({ icon: 'carry' });
      if (name === 'hand') out.push({ icon: 'hand' });
      else if (name === 'critter') {
        if (other) out.push({ pic: critterRef(other.id, other.sig) });
      } else if ((CLASSES as readonly string[]).includes(name)) {
        const ref = classRef(name as ClassName);
        if (ref) out.push({ pic: ref });
      }
    } else if (kind === 'hear') {
      out.push({ icon: 'say' });
      if (name) out.push({ icon: name as never });
    } else if (kind === 'is') {
      out.push({ icon: name === 'asleep' ? 'sleep' : name === 'holding' ? 'carry' : 'climb' });
    }
  }
  return out;
}
