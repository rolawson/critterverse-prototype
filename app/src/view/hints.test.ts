// SC: a critter close to death still gets a hint with no thing named in it: what helps, as pictures, and the seconds left.

import { describe, expect, it } from 'vitest';
import { createSim, inspect } from '../core/index.ts';
import { hint } from './hints.ts';

describe('SC: hints as pictures', () => {
  it('names no thing in the hint for a critter that is dying, and still says what helps', () => {
    const s = createSim(5, undefined, 'full');
    const t = { ...inspect(s, s.critters[0]), dying: { feeling: 'upset', drive: 'distress' as const, secondsLeft: 162.4 } } as ReturnType<typeof inspect>;
    const h = hint(t, { me: 0, sig: 'x' });
    expect(h.always).toBe(false);
    expect(h.seq.slice(0, 3)).toEqual([{ label: 'upset' }, { icon: 'clock' }, { label: '163 s' }]);
    expect(h.seq.filter((i) => 'pic' in i).length).toBeGreaterThan(0);
  });
});
