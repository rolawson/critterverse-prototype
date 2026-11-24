// SC: every class of thing a critter can look at has a picture in the bigger room (a thing in it to draw), so no row of the
// page is left with a blank where the picture goes.

import { describe, expect, it } from 'vitest';
import { CLASSES, createSim } from '../core/index.ts';
import { classRef, drawnAs } from './picref.ts';

describe('SC: pictures for classes', () => {
  it('every class but the hand and the other critter is a thing in the bigger room', () => {
    const s = createSim(5, undefined, 'full');
    const kinds = s.objects.map((o) => o.kind);
    const without = CLASSES.filter((c) => {
      const ref = classRef(c);
      return !ref || ref.type !== 'thing' || !kinds.includes(drawnAs(ref.kind, ref.look, kinds).kind);
    });
    expect(without).toEqual(['hand', 'critter']);
  });

  it('the food is the loaf where there is no apple, and the apple where there is', () => {
    expect(drawnAs('food', '', ['bread', 'ball'])).toEqual({ kind: 'bread', look: 'whole' });
    expect(drawnAs('food', '', ['food', 'ball'])).toEqual({ kind: 'food', look: '' });
  });
});
