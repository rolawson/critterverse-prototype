import { describe, expect, it } from 'vitest';
import { cautionLook, cautionSaid } from './cautionmark.ts';

describe('the Caution mark (CN)', () => {
  const c = (away: boolean, fear: boolean, pain: boolean) => ({ secLeft: 11.2, away, fear, pain });
  it('only on the bar whose rise started it, solid while it moves away and outlined while wary; none without it', () => {
    expect(cautionLook(null, 'fear')).toBe('none');
    expect(cautionLook(c(true, true, false), 'fear')).toBe('solid');
    expect(cautionLook(c(true, true, false), 'pain')).toBe('none');
    expect(cautionLook(c(false, false, true), 'pain')).toBe('outline');
    for (const d of ['hunger', 'tiredness', 'boredom', 'loneliness', 'distress']) expect(cautionLook(c(true, true, true), d)).toBe('none');
  });
  it('says how long is left', () => {
    expect(cautionSaid(c(true, true, false))).toBe('cautious, 12 seconds left');
    expect(cautionSaid({ secLeft: 0.3, away: false, fear: true, pain: false })).toBe('cautious, 1 second left');
  });
});
