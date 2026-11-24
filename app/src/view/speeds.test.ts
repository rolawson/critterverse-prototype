import { describe, expect, it } from 'vitest';
import { SPEEDS, START_SPEED_INDEX, nextSpeedIndex, speedLabel, speedSpoken } from './speeds.ts';

describe('SC: speeds', () => {
  it('are half, one, two and four, and start at one', () => {
    expect([...SPEEDS]).toEqual([0.5, 1, 2, 4]);
    expect(SPEEDS[START_SPEED_INDEX]).toBe(1);
  });
  it('cycle round', () => {
    let i = START_SPEED_INDEX;
    const seen: number[] = [];
    for (let n = 0; n < 5; n++) {
      seen.push(SPEEDS[i]);
      i = nextSpeedIndex(i);
    }
    expect(seen).toEqual([1, 2, 4, 0.5, 1]);
  });
  it('read as .5×, 1×, 2×, 4×', () => {
    expect(SPEEDS.map(speedLabel)).toEqual(['.5×', '1×', '2×', '4×']);
    expect(speedSpoken(0.5)).toBe('Speed, now half');
    expect(speedSpoken(2)).toBe('Speed, now 2 times');
  });
});
