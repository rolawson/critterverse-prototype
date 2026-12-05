// The rows the dashboard's edit mode can change: every effect balance.ts lists that is one number of an affordance edit mode can change, one row
// each, with the keys the dashboard's "The things" tab carries. Also what the save endpoint accepts. (Not loaded by the game.)

import { SCORED_KINDS, feelingEffects } from './balance.ts';
import { defaultGenome, type Genome } from './genome.ts';
import { HARM, HARM_KEY, HARM_MAX, HARM_MIN } from './harm.ts';
import { SOUP_SMELL_REACH } from './reach.ts';
import { KIND_NAMES } from './kindnames.ts';
import {
  NEARBY, BODY_SOURCE, EFFECT_MAX, EFFECT_MIN, SENSE_LIMITS, TEMP_NAMES, tempKey, tempKeyName, tempLimits, effectKey, howOf, newFeelingField, senseKey, senseKeyField, rangeKey,
  BUILD_LIMITS, COMPANY_GIVEN, COMPANY_LIMITS, COMPANY_SOURCE, DEATH_LIMITS, DEATH_NAMES, NUZZLED_HOW, STRANGER_HOW, YOU, YOU_SOURCE,
  buildUpKey, buildUpKeyFeeling, companyKey, companyKeyName, deathKey, deathKeyName,
  type EffectField, type SenseField,
} from './overrides.ts';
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
  // (EM: the other critter's two actions are rows too, though the score leaves it out.)
  for (const kind of [...SCORED_KINDS, 'critter' as KindName]) {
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
  // (EM: what you do that isn't an action of the hand, and what the nuzzled critter feels: any of the seven, in the go.)
  for (const [source, how] of [...Object.values(YOU).map((h) => [YOU_SOURCE, h] as const), [COMPANY_SOURCE, NUZZLED_HOW] as const]) {
    for (const d of DRIVES) if (!out.has(effectKey(source, how, d, 'drives'))) out.set(effectKey(source, how, d, 'drives'), 0);
  }
  // What a thing does to the feelings by being near (the game's own rows come with `effectRows`): any of the seven can be added.
  for (const [source, how] of Object.values(NEARBY)) for (const d of DRIVES) if (!out.has(effectKey(source, how, d, 'nearby'))) out.set(effectKey(source, how, d, 'nearby'), 0);
  return out;
}

/**
 * The numbers of what a thing gives off that edit mode can set: a light's range and rest share, a sound's keep-awake distance, a heat's strength and reach. One row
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
  // (AV: how far the fan's wind and the fountain's lull reach, and how far a smell is drawn, which the sim has no number for.)
  out.set(rangeKey('fan', 'wind'), g.world.fanBlowRange);
  out.set(rangeKey('fountain', 'lull'), g.world.fountainLullRange);
  for (const kind of Object.keys(KIND_DEFS) as KindName[]) {
    for (const state of KIND_DEFS[kind].states.length ? KIND_DEFS[kind].states : ['']) {
      const aroma = CLASS_DEFS[KIND_DEFS[kind].classFor(state)].senses?.aroma?.(g);
      if (aroma) out.set(rangeKey(kind, 'smell'), aroma.reach ?? SOUP_SMELL_REACH);
    }
  }
  // How near the fountain's sound and the jambox's music reach (the nearby effects' own distance).
  out.set('Fountain|nearby|range', g.world.fountainSoundRange);
  out.set('Jambox|nearby|range', g.world.jamNearRange);
  return [...out].map(([key, given]) => ({ key, given }));
}

/** How hot things are (overrides.ts): one row per temperature edit mode can set. */
export function tempRows(): { key: string; given: number }[] {
  const g = defaultGenome();
  return TEMP_NAMES.map((n) => ({ key: tempKey(n), given: n === 'fever' ? 0.5 + g.sick.fever.warmShare * 0.5 : g.heat[n] }));
}

/** The harm dial (harm.ts): one number, saved with the effects. */
export function harmRow(): { key: string; given: number } {
  return { key: HARM_KEY, given: HARM };
}

/** A row of a number that isn't an action's effect: the game's own, and the limits the page and the save keep it in. */
export interface NumberRow {
  key: string;
  given: number;
  min?: number;
  max?: number;
  /** The number a bar is full at, where 0.5 would hardly show it (a build-up is a few thousandths a second). */
  full?: number;
}

/**
 * EM: the numbers that sat in the genome, as the page edits them. The other critter's company (its two actions as
 * the class has them, what the nuzzled one feels, a stranger's fear, how much of the loneliness build-up close by is cancelled);
 * how fast each feeling builds up by itself; and the death clock. The rows of what you do (a pat, a scolding, your voice) come
 * with `effectRows`: they are rows of balance.ts.
 */
export function companyRows(): NumberRow[] {
  const g = defaultGenome();
  const out: NumberRow[] = [];
  const def = CLASS_DEFS.critter;
  for (const verb of ['come', 'push'] as VerbName[]) {
    const found = def.affordances[verb];
    const a: Affordance | undefined = typeof found === 'function' ? found(g, '') : found;
    if (!a?.drives) continue;
    for (const d of DRIVES) if (typeof a.drives[d] === 'number') out.push({ key: effectKey(COMPANY_SOURCE, howOf('critter', '', verb, a.note), d, 'drives'), given: a.drives[d] as number });
  }
  out.push({ key: effectKey(COMPANY_SOURCE, NUZZLED_HOW, 'loneliness', 'drives'), given: -g.social.nuzzleRelief });
  out.push({ key: effectKey(COMPANY_SOURCE, STRANGER_HOW, 'fear', 'drivesPerSec'), given: g.social.strangerFearPerSec, min: 0, max: 1, full: 0.05 });
  out.push({ key: companyKey('strangerFearMax'), given: g.social.strangerFearMax, ...COMPANY_LIMITS });
  out.push({ key: companyKey('buildUpCancelled'), given: COMPANY_GIVEN.buildUpCancelled, ...COMPANY_LIMITS });
  return out;
}
/** How fast each feeling builds up by itself, a second (the genome's `driftPerSec`), one row for each of the seven. */
export function buildUpRows(): NumberRow[] {
  const g = defaultGenome();
  return DRIVES.map((d) => ({ key: buildUpKey(d), given: g.chem.drives[d].driftPerSec, ...BUILD_LIMITS, full: 0.01 }));
}
/** The death clock: the level, and how many seconds there. */
export function deathRows(): NumberRow[] {
  const g = defaultGenome();
  return DEATH_NAMES.map((n) => ({ key: deathKey(n), given: g.low[n], ...DEATH_LIMITS[n] }));
}
/** Every row of the numbers above, for the page. */
export function emRows(): NumberRow[] {
  return [...companyRows(), ...buildUpRows(), ...deathRows()];
}

/** The limits of a key that isn't an action's effect (a sense, a temperature, the harm dial, the company, a build-up, the death clock), or null. */
export function numberLimits(key: string): { min: number; max: number } | null {
  const sense = senseKeyField(key);
  const temp = tempKeyName(key);
  const death = deathKeyName(key);
  if (temp) return tempLimits(temp);
  if (key === HARM_KEY) return { min: HARM_MIN, max: HARM_MAX };
  if (sense) return SENSE_LIMITS[sense];
  if (death) return DEATH_LIMITS[death];
  if (buildUpKeyFeeling(key)) return BUILD_LIMITS;
  if (companyKeyName(key)) return COMPANY_LIMITS;
  const stranger = companyRows().find((r) => r.key === key && r.min !== undefined && r.max !== undefined);
  return stranger ? { min: stranger.min as number, max: stranger.max as number } : null;
}

export { SENSE_LIMITS };
export type { SenseField };

export function knownEffectKeys(): Set<string> {
  return new Set([...effectRows().map((r) => r.key), ...actionEffectKeys().keys(), ...senseRows().map((r) => r.key), ...tempRows().map((r) => r.key), ...emRows().map((r) => r.key), HARM_KEY]);
}

/** The map the save endpoint writes: only known keys, finite numbers in range. Throws a plain sentence when it isn't. */
export function cleanEffects(body: unknown): Record<string, number> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Expected a map of effect to number.');
  const known = knownEffectKeys();
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(body)) {
    if (!known.has(k)) throw new Error(`Not an effect the game has: ${k}`);
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Not a number: ${k}`);
    const lim = numberLimits(k) ?? { min: EFFECT_MIN, max: EFFECT_MAX };
    if (v < lim.min || v > lim.max) throw new Error(`Out of range (${lim.min} to ${lim.max}): ${k}`);
    out[k] = v;
  }
  return out;
}
