import { describe, expect, it } from 'vitest';
import { harmAtMax, harmAtMin, readHarmPct, stepHarmPct } from './harmlocal.ts';

describe('the in-game harm dial', () => {
  it('keeps only a percent the dial can be at', () => {
    expect(readHarmPct('60')).toBe(60);
    expect(readHarmPct('25')).toBe(25);
    expect(readHarmPct('150')).toBe(150);
    for (const bad of [null, '', ' ', '20', '155', '62', '60.5', 'x']) expect(readHarmPct(bad)).toBeNull();
  });

  it('steps by 5 and stops at the ends', () => {
    expect(stepHarmPct(75, -1)).toBe(70);
    expect(stepHarmPct(75, 1)).toBe(80);
    expect(stepHarmPct(25, -1)).toBe(25);
    expect(stepHarmPct(150, 1)).toBe(150);
    expect(harmAtMin(25) && harmAtMax(150) && !harmAtMin(30) && !harmAtMax(145)).toBe(true);
  });
});
