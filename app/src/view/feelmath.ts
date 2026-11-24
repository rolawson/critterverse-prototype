// Numbers for the feelings on the first screen (SC): how a level reads, how long a bar is, and how long until a rising
// feeling is at its worst. Pure, so a test can hold the bars to their numbers.

/** A level as the page prints it: ".77", and "0" for none. */
export function fmtLevel(v: number): string {
  if (!(v >= 0.005)) return '0';
  return v.toFixed(2).replace(/^0/, '');
}

/** The share of a track a level fills, as a percentage, exactly its number (a bar's length is its number). */
export function fillPercent(v: number): number {
  return Math.max(0, Math.min(1, v)) * 100;
}

/** Slower than this a second, a feeling is not rising. */
export const RISING_FROM = 0.0004;

/**
 * Minutes until a feeling at `level` that is rising by `perSec` a second is at its worst (1), at that rate. Null when it is
 * not rising. Always at least 1: "1 min" is the smallest the page says.
 */
export function minutesToWorst(level: number, perSec: number): number | null {
  if (!(perSec > RISING_FROM) || !(level < 1)) return null;
  return Math.max(1, Math.ceil((1 - level) / perSec / 60));
}

/**
 * Remembers where a feeling was lately, in game seconds, and says how fast it is rising now: the change over the last
 * `windowSec` seconds, from the oldest reading in that time. Resetting when it falls keeps an old rise from lingering.
 */
export class RiseTracker {
  private readings: { t: number; v: number }[] = [];
  private readonly windowSec: number;
  constructor(windowSec = 20) {
    this.windowSec = windowSec;
  }

  push(t: number, v: number): void {
    const last = this.readings[this.readings.length - 1];
    if (last && t < last.t) this.readings = [];
    if (last && v < last.v - 0.02) this.readings = [];
    if (!last || t - last.t >= 1) this.readings.push({ t, v });
    while (this.readings.length > 2 && t - this.readings[0].t > this.windowSec) this.readings.shift();
  }

  /** The rise a second, or 0 when it has not been rising or there is too little to tell. */
  rate(): number {
    const a = this.readings[0];
    const b = this.readings[this.readings.length - 1];
    if (!a || !b || b.t - a.t < 3) return 0;
    return Math.max(0, (b.v - a.v) / (b.t - a.t));
  }
}
