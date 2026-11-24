// The rows the dashboard's edit mode can change: every effect balance.ts lists that is one number of an affordance Rob can change, one row
// each, with the keys the dashboard's "The things" tab carries. Also what the save endpoint accepts. (Not loaded by the game.)

import { SCORED_KINDS, feelingEffects } from './balance.ts';
import { defaultGenome, type Genome } from './genome.ts';
import { HARM, HARM_KEY, HARM_MAX, HARM_MIN } from './harm.ts';
import { KIND_NAMES } from './kindnames.ts';
import { NEARBY, BODY_SOURCE, EFFECT_MAX, EFFECT_MIN, SENSE_LIMITS, TEMP_NAMES, tempKey, tempKeyName, tempLimits, effectKey, howOf, newFeelingField, senseKey, senseKeyField, type EffectField, type SenseField } from './overrides.ts';
import { DRIVES, VERBS, type DriveName, type KindName, type VerbName } from './types.ts';
import { CLASS_DEFS, GRABBABLE, KIND_DEFS, VERB_DEFS, type Affordance } from './world.ts';

export interface EffectRow {
  key: string;
  /** The thing ("Apple"), "You" or "Its own body". */
  source: string;
  /** What the critter did, in plain words. */
  how: string;
  feeling: DriveName;
  field: EffectField;
  /** The game's own number. */
  given: number;
  /** Where the number comes from its genes, so a changed number replaces it for every critter. */
  genes: boolean;
}

/** The same genome with every number a little bigger: a row whose number moves with it is set by the genes. */
function nudged(g: Genome): Genome {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'number') return Number.isFinite(v) && v !== 0 ? v * 1.37 : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(g) as Genome;
}

/** Rows in the dashboard's order (thing by thing). A key the game gives twice (a thing's states) is one row. */
export function effectRows(): EffectRow[] {
  const base = defaultGenome();
  const moved = new Map(feelingEffects(nudged(base)).filter((e) => e.key).map((e) => [e.key as string, e.given as number]));
  const rows = new Map<string, EffectRow>();
  for (const e of feelingEffects(base)) {
    if (!e.key || typeof e.given !== 'number' || !e.field || rows.has(e.key)) continue;
    const other = moved.get(e.key);
    rows.set(e.key, { key: e.key, source: e.source, how: e.how, feeling: e.feeling, field: e.field, given: e.given, genes: other !== undefined && Math.abs(other - e.given) > 1e-9 });
  }
  return [...rows.values()];
}

export { EFFECT_MAX, EFFECT_MIN };

/**
 * Every action of every thing (each state where `howOf` names the state), and the body's own, times all seven feelings: the
 * keys a feeling can be added under. Walked the way balance.ts walks (CLASS_DEFS, the default genome), not listed by hand.
 * `given` is the game's number where it has one in the field the action uses (overrides.ts's `newFeelingField`), else 0.
 */
export function actionEffectKeys(): Map<string, number> {
  const g = defaultGenome();
  const out = new Map<string, number>();
  const put = (source: string, how: string, a: Affordance): void => {
    const field = newFeelingField(a);
    for (const d of DRIVES) {
      const k = effectKey(source, how, d, field);
      if (!out.has(k)) out.set(k, a[field]?.[d] ?? 0);
    }
  };
  for (const kind of SCORED_KINDS) {
    const source = kind === 'hand' ? 'You' : KIND_NAMES[kind];
    for (const state of KIND_DEFS[kind].states.length ? KIND_DEFS[kind].states : ['']) {
      const def = CLASS_DEFS[KIND_DEFS[kind].classFor(state)];
      for (const verb of VERBS as readonly VerbName[]) {
        const own = def.affordances[verb];
        const found = own ?? (VERB_DEFS[verb].needsGrabbable && GRABBABLE.includes(kind) ? VERB_DEFS[verb].anywhere : undefined);
        if (!found) continue;
        const a: Affordance = typeof found === 'function' ? found(g, state) : found;
        put(source, howOf(kind, state, verb, a.note), a);
      }
    }
  }
  for (const verb of VERBS as readonly VerbName[]) {
    const v = VERB_DEFS[verb];
    if (!v.anywhere || v.needsGrabbable) continue;
    const a: Affordance = typeof v.anywhere === 'function' ? v.anywhere(g) : v.anywhere;
    put(BODY_SOURCE, a.note, a);
  }
  // An action's variants by warmth (cold soup, warm bread): under their own notes, any of the seven.
  for (const e of feelingEffects(g)) {
    if (!e.noteKey) continue;
    for (const d of DRIVES) {
      const k = effectKey(e.source, e.noteKey, d, 'drives');
      if (e.feeling === d && e.field === 'drives' && typeof e.given === 'number') out.set(k, e.given);
      else if (!out.has(k)) out.set(k, 0);
    }
  }
  // What a thing does to the feelings by being near (the game's own rows come with `effectRows`): any of the seven can be added.
  for (const [source, how] of Object.values(NEARBY)) for (const d of DRIVES) if (!out.has(effectKey(source, how, d, 'nearby'))) out.set(effectKey(source, how, d, 'nearby'), 0);
  return out;
}

/**
 * The numbers of what a thing gives off that Rob can set: a light's range and rest share, a sound's keep-awake distance, a heat's strength and reach. One row
 * for each thing that has it (every state of it shares the number), with the game's own number. Walked from `senses`, not listed.
 */
export function senseRows(): { key: string; given: number }[] {
  const g = defaultGenome();
  const out = new Map<string, number>();
  for (const kind of Object.keys(KIND_DEFS) as KindName[]) {
    for (const state of KIND_DEFS[kind].states.length ? KIND_DEFS[kind].states : ['']) {
      const sn = CLASS_DEFS[KIND_DEFS[kind].classFor(state)].senses;
      const light = sn?.light?.(g);
      if (light && !out.has(senseKey(kind, 'light', 'range'))) {
        out.set(senseKey(kind, 'light', 'range'), light.range);
        out.set(senseKey(kind, 'light', 'restShare'), light.restShare);
      }
      const sound = sn?.sound?.(g);
      if (sound && sound.keepsAwake > 0) out.set(senseKey(kind, 'sound', 'keepsAwake'), sound.keepsAwake);
      const heat = sn?.heat?.(g);
      if (heat && !out.has(senseKey(kind, 'heat', 'strength'))) {
        out.set(senseKey(kind, 'heat', 'strength'), heat.strength);
        out.set(senseKey(kind, 'heat', 'range'), heat.range);
      }
    }
  }
  // How near the fountain's sound and the jambox's music reach (the nearby effects' own distance).
  out.set('Fountain|nearby|range', g.world.fountainSoundRange);
  out.set('Jambox|nearby|range', g.world.jamNearRange);
  return [...out].map(([key, given]) => ({ key, given }));
}

/** How hot things are (overrides.ts): one row per temperature Rob can set. */
export function tempRows(): { key: string; given: number }[] {
  const g = defaultGenome();
  return TEMP_NAMES.map((n) => ({ key: tempKey(n), given: n === 'fever' ? 0.5 + g.sick.fever.warmShare * 0.5 : g.heat[n] }));
}

/** The harm dial (harm.ts): one number, saved with the effects. */
export function harmRow(): { key: string; given: number } {
  return { key: HARM_KEY, given: HARM };
}

export { SENSE_LIMITS };
export type { SenseField };

export function knownEffectKeys(): Set<string> {
  return new Set([...effectRows().map((r) => r.key), ...actionEffectKeys().keys(), ...senseRows().map((r) => r.key), ...tempRows().map((r) => r.key), HARM_KEY]);
}

/** The map the save endpoint writes: only known keys, finite numbers in range. Throws a plain sentence when it isn't. */
export function cleanEffects(body: unknown): Record<string, number> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Expected a map of effect to number.');
  const known = knownEffectKeys();
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(body)) {
    if (!known.has(k)) throw new Error(`Not an effect the game has: ${k}`);
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Not a number: ${k}`);
    const sense = senseKeyField(k);
    const temp = tempKeyName(k);
    const lim = temp ? tempLimits(temp) : k === HARM_KEY ? { min: HARM_MIN, max: HARM_MAX } : sense ? SENSE_LIMITS[sense] : { min: EFFECT_MIN, max: EFFECT_MAX };
    if (v < lim.min || v > lim.max) throw new Error(`Out of range (${lim.min} to ${lim.max}): ${k}`);
    out[k] = v;
  }
  return out;
}
