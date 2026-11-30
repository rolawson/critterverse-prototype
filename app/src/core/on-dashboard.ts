// YB (Rob, 11/29: "how can we ensure that, for any new object, it gets put into the dashboard"). Which kinds the dashboard
// shows, and where the others are on purpose. on-dashboard.test.ts fails for a kind that is in none of these.

import type { KindName } from './types.ts';
import { KIND_DEFS, ROOMS } from './world.ts';

/**
 * The kinds the dashboard gives a card of their own: the things in the full room that are not 'away'. This mirrors
 * `placed` in status/build.mjs and must change with it.
 */
export function dashboardKinds(): Set<KindName> {
  return new Set(ROOMS.full.things.filter((t) => !KIND_DEFS[t.kind].away).map((t) => t.kind));
}

/** Kinds shown on another thing's card (status/looks.mjs puts an away kind after its parent, as AFTER there says). */
export const SHOWN_WITH: Partial<Record<KindName, { on: KindName; why: string }>> = {
  fruit: { on: 'plant', why: 'its fruit look, on the plant’s card (looks.mjs AFTER)' },
  leaf: { on: 'plant', why: 'its leaf look, on the plant’s card (looks.mjs AFTER)' },
  flower: { on: 'plant', why: 'its picked-flower look, on the plant’s card (looks.mjs AFTER)' },
};

/** Kinds that are not things in the room: your hand and the critter itself (the critter has its own 'body' and 'words' cards). */
export const NOT_THINGS: Partial<Record<KindName, { why: string }>> = {
  hand: { why: 'your hand, not a thing in the room' },
  critter: { why: 'the critter has its own cards, “Its body and mind” and “How it learns words”' },
};

/** Kinds not on the dashboard yet, each with the roadmap pass that brings them. */
export const ON_DASHBOARD_LATER: Partial<Record<KindName, { pass: string; why: string }>> = Object.fromEntries(
  ['food', 'tomatoplant', 'tomato', 'dayflower', 'bloom', 'seedhead', 'seed', 'can', 'basket', 'pot', 'goldfish', 'shufflebug', 'egg', 'mound', 'gate', 'gong',
    // (HT: the Hearth's stool and lanterns, the Garden's bench and starfly jars.)
    'stool', 'bench', 'lantern', 'jar',
    // (HT slice 2: the Garden's melon vines and melons, the apple tree and its apples, the rose bushes and roses.)
    'melonvine', 'melon', 'appletree', 'apple', 'rosebush', 'rose',
    // (HT slice 3: the corn stalks and cobs, the brassicas and their heads, the datulip.)
    'cornstalk', 'cob', 'brassica', 'brassicahead', 'datulip',
    // (HT slice 4: the hive, the bees, the warbs, the honey jar, the warb feeder.)
    'hive', 'bee', 'warb', 'honeyjar', 'feeder',
    // (HT slice 5: the starflies.)
    'starfly']
    .map((k) => [k, { pass: 'DS', why: 'the Garden on the dashboard' }]),
) as Partial<Record<KindName, { pass: string; why: string }>>;

/** For the things tab and DS: what is not on the dashboard yet, and which pass brings it. */
export function notOnDashboard(): { kind: KindName; pass: string; why: string }[] {
  return (Object.entries(ON_DASHBOARD_LATER) as [KindName, { pass: string; why: string }][]).map(([kind, v]) => ({ kind, ...v }));
}
