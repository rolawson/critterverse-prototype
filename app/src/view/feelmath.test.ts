import { describe, expect, it } from 'vitest';
import { RiseTracker, fillPercent, fmtLevel, minutesToWorst } from './feelmath.ts';

describe('SC: feelings on the first screen', () => {
  it('prints a level as .77, and 0 for none', () => {
    expect(fmtLevel(0.77)).toBe('.77');
    expect(fmtLevel(0.3)).toBe('.30');
    expect(fmtLevel(0.031)).toBe('.03');
    expect(fmtLevel(0)).toBe('0');
    expect(fmtLevel(0.001)).toBe('0');
    expect(fmtLevel(1)).toBe('1.00');
  });

  it('a bar is as long as its number, to the point', () => {
    for (const v of [0, 0.03, 0.31, 0.5, 0.77, 0.999, 1]) {
      const printed = fmtLevel(v) === '0' ? 0 : Number(`0${fmtLevel(v)}`.replace('01.00', '1'));
      expect(Math.abs(fillPercent(v) - (v >= 1 ? 100 : printed * 100))).toBeLessThanOrEqual(1);
    }
    expect(fillPercent(-1)).toBe(0);
    expect(fillPercent(2)).toBe(100);
  });

  describe('minutes to its worst', () => {
    it('is left out while it is not rising', () => {
      expect(minutesToWorst(0.77, 0)).toBeNull();
      expect(minutesToWorst(0.77, -0.01)).toBeNull();
      expect(minutesToWorst(0.77, 0.0001)).toBeNull();
    });
    it('is the time to 1 at the current rise, in minutes, at least one', () => {
      expect(minutesToWorst(0.77, 0.01)).toBe(1);
      expect(minutesToWorst(0.4, 0.002)).toBe(5);
      expect(minutesToWorst(0, 0.001)).toBe(17);
    });
    it('is left out for one already at its worst', () => {
      expect(minutesToWorst(1, 0.01)).toBeNull();
    });
  });

  describe('the rise tracker', () => {
    it('reads the rise over the last seconds', () => {
      const r = new RiseTracker();
      for (let t = 0; t <= 10; t++) r.push(t, 0.5 + 0.004 * t);
      expect(r.rate()).toBeCloseTo(0.004, 4);
    });
    it('is zero when it has not risen, or there is too little to go on', () => {
      const r = new RiseTracker();
      expect(r.rate()).toBe(0);
      r.push(0, 0.5);
      r.push(1, 0.5);
      expect(r.rate()).toBe(0);
      for (let t = 2; t <= 10; t++) r.push(t, 0.5);
      expect(r.rate()).toBe(0);
    });
    it('forgets a rise once the feeling drops', () => {
      const r = new RiseTracker();
      for (let t = 0; t <= 10; t++) r.push(t, 0.5 + 0.01 * t);
      r.push(11, 0.2);
      for (let t = 12; t <= 20; t++) r.push(t, 0.2);
      expect(r.rate()).toBe(0);
    });
  });
});
