// Taming the sounds (pass SQ; Rob, 11/28: "some of the sounds are annoying already. whats the best way to adjust them over
// time?"). Each game sound can be made quieter, heard less often, or turned off, while playing. Rob chose to set it in the
// game, "Shared, like the dial": what the player chooses is kept in this browser and, on the claude.ai link, in the
// artifact's database (view/soundshare.ts); HQ copies it into sounds.json ("the game's own", `tweaks`) when the phone copies
// are rebuilt. This file is only the rules for a tweak. Nothing here needs a browser.

import { soundDef } from './catalog.ts';

/** A sound tamed. Left out: as made. */
export interface Tweak {
  /** A share of its loudness, one of LOUD_STEPS. */
  loud?: number;
  /** Seconds before the same sound may start again, one of GAP_STEPS. Loops have none. */
  gap?: number;
  off?: true;
}
/** By sound id (catalog ids only). */
export type Tweaks = Record<string, Tweak>;
/** The tweaks and when they were set (ms since 1970; 0 = never). */
export interface TweakSet {
  tweaks: Tweaks;
  at: number;
}

/** Quieter, a step at a time: a share of its loudness (1 = as made). */
export const LOUD_STEPS = [1, 0.7, 0.5, 0.35, 0.25] as const;
/** Less often, a step at a time: seconds before the same sound may start again (0 = no limit). */
export const GAP_STEPS = [0, 3, 10, 30, 90] as const;

/** The step nearest a number (the first of two equally near). */
function nearest(steps: readonly number[], v: number): number {
  let best = steps[0];
  for (const s of steps) if (Math.abs(s - v) < Math.abs(best - v)) best = s;
  return best;
}

/** A tweak with nothing that is as made: no loud 1, no gap 0, no off that isn't true. */
function tidy(t: Tweak): Tweak {
  const out: Tweak = {};
  if (t.loud !== undefined && t.loud !== 1) out.loud = t.loud;
  if (t.gap !== undefined && t.gap !== 0) out.gap = t.gap;
  if (t.off === true) out.off = true;
  return out;
}

/** One loudness step down; at the quietest it stays. */
export function quieter(t: Tweak | undefined): Tweak {
  const i = LOUD_STEPS.indexOf(nearest(LOUD_STEPS, t?.loud ?? 1) as (typeof LOUD_STEPS)[number]);
  return tidy({ ...t, loud: LOUD_STEPS[Math.min(LOUD_STEPS.length - 1, i + 1)] });
}

/** One gap step up; at the longest it stays. */
export function lessOften(t: Tweak | undefined): Tweak {
  const i = GAP_STEPS.indexOf(nearest(GAP_STEPS, t?.gap ?? 0) as (typeof GAP_STEPS)[number]);
  return tidy({ ...t, gap: GAP_STEPS[Math.min(GAP_STEPS.length - 1, i + 1)] });
}

/** Off, or back on (keeping how quiet and how often). */
export function toggleOff(t: Tweak | undefined): Tweak {
  const { off, ...rest } = t ?? {};
  return tidy(off ? rest : { ...rest, off: true });
}

/**
 * Tweaks from anything (a browser's storage, the shared document, sounds.json), made safe: only sounds in the catalog,
 * each number snapped to its nearest step, no gap on a loop (it plays until stopped), and a sound left as made not listed.
 */
export function sanitizeTweaks(raw: unknown): Tweaks {
  const out: Tweaks = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const def = soundDef(id);
    if (!def || !v || typeof v !== 'object') continue;
    const { loud, gap, off } = v as Record<string, unknown>;
    const t: Tweak = {};
    if (typeof loud === 'number' && Number.isFinite(loud)) t.loud = nearest(LOUD_STEPS, loud);
    if (!def.loop && typeof gap === 'number' && Number.isFinite(gap)) t.gap = nearest(GAP_STEPS, gap);
    if (off === true) t.off = true;
    const clean = tidy(t);
    if (Object.keys(clean).length > 0) out[id] = clean;
  }
  return out;
}

/**
 * The tweaks that play: the player's set, once they have chosen anything; until then (null) the game's own. The player's
 * set is the whole of it, so a sound they put back is as made, even where the game's own has a tweak for it (the Sound fold
 * starts a player's first set from the game's own, so nothing changes until they change it). Rob is the one player who
 * sets these, and HQ copies his set into sounds.json, so for him the game's own and his own are the same set.
 */
export function layer(baked: Tweaks, chosen: Tweaks | null): Tweaks {
  return chosen ?? baked;
}
