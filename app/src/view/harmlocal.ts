// The harm dial in the game itself (pass GD; Rob, 11/26: "option 1 is what I want for now"). Set on the phone, it
// works at once, and only in that browser: the other copies, the Mac and the dashboard keep the shared one (effects.json,
// pass DD). Kept as a whole percent, 25 to 150 in steps of 5, like the dashboard's.
import { HARM_MAX, HARM_MIN } from '../core/harm.ts';

export const HARM_LOCAL_KEY = 'critters.harm';
export const HARM_STEP = 5;
const MIN = Math.round(HARM_MIN * 100);
const MAX = Math.round(HARM_MAX * 100);

/** A kept percent, or null if there's none or it isn't one the dial can be at. */
export function readHarmPct(kept: string | null): number | null {
  if (kept == null || kept.trim() === '') return null;
  const n = Number(kept);
  return Number.isInteger(n) && n >= MIN && n <= MAX && n % HARM_STEP === 0 ? n : null;
}

/** One step up or down from `pct`, held inside the dial. */
export function stepHarmPct(pct: number, dir: 1 | -1): number {
  const next = Math.round(pct / HARM_STEP) * HARM_STEP + dir * HARM_STEP;
  return Math.min(MAX, Math.max(MIN, next));
}

export const harmAtMin = (pct: number): boolean => pct <= MIN;
export const harmAtMax = (pct: number): boolean => pct >= MAX;
