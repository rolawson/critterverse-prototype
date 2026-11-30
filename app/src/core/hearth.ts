// The Hearth (pass HH, research/hearth-garden.md sections 2 and 12a): a fire-ring courtyard, the roaming room's
// successor. Its shape as plain data, in the rules' own room units, shared by the game (world.ts `ROOMS.hearth`) and the
// mock-up (mock3d/layout.ts re-exports all of it), so the two never drift apart. Nothing here draws.
//
// x runs 0 to 252, left to right as seen from the front. z runs from the back (0) toward the front fence (about 168).
// y is height above the ground. A critter is about 12 high and 12 across.
//
// (Rob, 11/28, after playing it: "the entire hearth area feels cramped, given the size of the critters". So the courtyard
// is 1.4 times its first size each way, 252 by 168 (was 180 by 120), scaled round its new middle: the floor ring, the
// decks, the ground areas, the tree, the fence, the whimsy's spots. Heights are not scaled (0, 14, 28 then), and nor
// is anything critter-sized: the fire ring round the cauldron, the trunk's thickness, posts, stools, the gate. The ramp
// is wider than scaling alone makes it, 22 across, so two critters pass on it.)
//
// Angles are in degrees round the fire, seen from above: 0 is +x (right), 90 is +z (the front, toward the Garden),
// 180 is left, 270 the back. A spot at angle a and radius r is x = cx + r cos a, z = cz + r sin a (`polar`).

/** The heights of the Hearth's levels: the ground, the ramp's landing, the bedroom deck. (Rob, 11/28, second play: "the
 *  upper level is a bit low. if it's higher, it doesn't obscure things as much. raise it". So 20 and 40, were 14 and 28.) */
export const LEVELS = { ground: 0, landing: 20, bed: 40 } as const;
/** The heights the Hearth's levels had before that, which a save from then was written at (`load.ts` lifts it). */
export const OLD_LEVELS = { ground: 0, landing: 14, bed: 28 } as const;

/** The courtyard's middle and rings: the fire ring and the open flagstone floor round it. */
export const COURT = { cx: 126, cz: 84, fire: 9, floor: 34 } as const;

export interface Arc {
  /** Start and end angle (degrees, as above), going the way the numbers grow. */
  from: number;
  to: number;
  /** Inner and outer radius. */
  r0: number;
  r1: number;
  /** Height at the start and at the end (the same for a flat deck, different for a ramp). */
  y0: number;
  y1: number;
}

/** The decks and ramps: plank surfaces on lashed poles, open underneath. In order up the spiral. (With the deck at 40 the
 *  two ramps are 41 degrees each, were 40 and 30, and the landing 13, was 25, so neither climbs more steeply than the
 *  steeper one did: about 0.37 up a unit along the middle line, was 0.36. The whole ramp still runs 120 to 215.) */
export const DECKS = {
  ramp1: { from: 120, to: 161, r0: 64, r1: 86, y0: LEVELS.ground, y1: LEVELS.landing },
  landing: { from: 161, to: 174, r0: 62, r1: 88, y0: LEVELS.landing, y1: LEVELS.landing },
  ramp2: { from: 174, to: 215, r0: 64, r1: 86, y0: LEVELS.landing, y1: LEVELS.bed },
  bed: { from: 215, to: 325, r0: 34, r1: 81, y0: LEVELS.bed, y1: LEVELS.bed },
} as const satisfies Record<string, Arc>;

/** Ground areas. The playroom is under the bedroom deck; the pantry at the right, paved, with a low stone kerb. */
export const GROUND = {
  playroom: { from: 200, to: 320, r0: 28, r1: 81 },
  pantry: { from: -40, to: 40, r0: 34, r1: 81 },
} as const;

/** Standing stones, out of the walking area (HH, Rob's "cramped"): one in each corner of the courtyard, about 10 in from
 *  its sides, and the tall one behind the back wall. Angle and distance from the fire; height above the ground. */
export const STONES: readonly { at: number; r: number; high: number }[] = [
  { at: 33, r: 136, high: 22 },
  { at: 147, r: 136, high: 20 },
  { at: 213, r: 136, high: 30 },
  { at: 255, r: 95, high: 40 },
  { at: 327, r: 136, high: 36 },
];
/** How far from the fire a standing stone stands when it doesn't say (the first layout's ring of them, scaled). */
export const STONE_R = 91;

/** The living tree at the back: its trunk rises through the bedroom deck; its round crown is the roof over the back
 *  half of the courtyard. Roots spread over the back corners. */
export const TREE = { x: 126, z: 12.6, trunk: 7, crownX: 126, crownZ: 42, crownR: 70, crownY: 64 } as const;

/** A low woven fence right across the front of the courtyard, hedge to hedge, with a gate on the path, so walking
 *  animals stay in the Garden and out of the pantry (Rob, 11/28). The gate is shut for now. */
export const FENCE = { z: 169, x0: 4, x1: 248, high: 8, gate: { x: 126, wide: 16 } } as const;

/**
 * The fishbowl on a stump (Rob, 11/28: "that fishbowl cant block the path"). GF: where it starts; the bowl and its stump
 * move as one with the Move button (`GardenState.bowl.x`, `z`). GF step C (Rob, 11/29: "forward, to the right of the
 * onramp, but still out of the way"): out of the playroom's back, inside the ramp's curve to the right of its band
 * (polar 135, 50 from the fire), off the walking floor round the fire, the ramp's way on and the path to the gate.
 */
export const FISHBOWL = { x: 91, z: 119, stand: 6, fish: 2 } as const;
/** Where the fishbowl started before GF step C (a Hearth saved then with it still there moves it: load.ts). */
export const OLD_FISHBOWL = { x: 91, z: 23 } as const;

/** The spot at angle `a` (degrees) and radius `r` round the fire (or round another middle). */
export function polar(a: number, r: number, cx: number = COURT.cx, cz: number = COURT.cz): { x: number; z: number } {
  const t = (a * Math.PI) / 180;
  return { x: cx + r * Math.cos(t), z: cz + r * Math.sin(t) };
}

/** A spot's angle round the fire (or another middle), in degrees, 0 to 360. */
export function angleOf(x: number, z: number, cx: number = COURT.cx, cz: number = COURT.cz): number {
  const a = (Math.atan2(z - cz, x - cx) * 180) / Math.PI;
  return a < 0 ? a + 360 : a;
}

/** How far a spot is from the fire (or another middle). */
export function radiusOf(x: number, z: number, cx: number = COURT.cx, cz: number = COURT.cz): number {
  return Math.hypot(x - cx, z - cz);
}

/** How far round an arc a spot's angle is, 0 at its start and 1 at its end; outside 0 to 1 when it is beyond either end. */
export function alongArc(arc: { from: number; to: number }, x: number, z: number, cx: number = COURT.cx, cz: number = COURT.cz): number {
  const span = arc.to - arc.from;
  let d = angleOf(x, z, cx, cz) - arc.from;
  // (Into the range that runs from half the gap before the start to half the gap after the end.)
  const gap = 360 - span;
  while (d < -gap / 2) d += 360;
  while (d > span + gap / 2) d -= 360;
  return d / span;
}

/** Is this spot inside the arc, seen from above (round the fire, or another middle)? */
export function inArc(arc: { from: number; to: number; r0: number; r1: number }, x: number, z: number, cx: number = COURT.cx, cz: number = COURT.cz): boolean {
  // (On its edge, give or take a rounding, counts as in it.)
  const r = radiusOf(x, z, cx, cz);
  if (r < arc.r0 - 1e-9 || r > arc.r1 + 1e-9) return false;
  const t = alongArc(arc, x, z, cx, cz);
  return t >= -1e-9 && t <= 1 + 1e-9;
}

/** Where a ramp's middle line starts on its lower end: halfway across its width, at its first angle. */
export function rampFoot(arc: Arc): { x: number; z: number } {
  return polar(arc.from, (arc.r0 + arc.r1) / 2);
}

/** The left and right ends of an arc along x, seen from above, round the fire or another middle (sampled every few degrees at most). */
export function arcSpanX(arc: { from: number; to: number; r0: number; r1: number }, cx: number = COURT.cx, cz: number = COURT.cz): { x0: number; x1: number } {
  let x0 = Infinity;
  let x1 = -Infinity;
  for (let i = 0; i <= 64; i++) {
    const a = arc.from + ((arc.to - arc.from) * i) / 64;
    for (const r of [arc.r0, arc.r1]) {
      const p = polar(a, r, cx, cz);
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
    }
  }
  return { x0, x1 };
}

/** How far a standing stone's foot reaches round its middle (the mock-up's stones are 4 across their base each way). */
export const STONE_HALF = 4;

/** A standing stone's spot. */
export function stoneSpot(st: { at: number; r?: number }): { x: number; z: number } {
  return polar(st.at, st.r ?? STONE_R);
}

/**
 * The torch's standing stone (GF, Rob 11/29: "torch: ... it should light the fire under the cauldron, and that fire
 * should go out over time"): the front-right stone, `STONES[0]`, at the courtyard's front corner, in plain view. The
 * torch stands on its top (a wall spot `high` up, world.ts), out of every critter's reach. It no longer has to keep the
 * cauldron lit from beside it: carried there lit, it lights the fire, which then burns on its own (things/fire.ts).
 */
export const TORCH_STONE = STONES[0];

/** The torch's spot, on its standing stone. */
export function torchSpot(): { x: number; z: number } {
  return stoneSpot(TORCH_STONE);
}

/**
 * Retired (GF): the iron post the torch stood on at the fire ring's edge (HH, HQ 11/28), within `heat.lightsWithin` of
 * the cauldron so a lit torch kept the fire going. It was at 45 degrees until GF step C, then 115. The post is gone from
 * the fire ring; these are only where a Hearth saved before has the torch (load.ts, which moves it to its stone).
 */
export const OLD_TORCH_POSTS: readonly { x: number; z: number }[] = [polar(45, 11), polar(115, 11)];

/**
 * Whimsy (Rob, 11/28): the mock-up's and the 3D page's look-only pieces, at the spots they are drawn (mock3d/hearth.ts
 * and whimsy.ts read them from here). The ones that stand up on the ground are solid pieces of the Hearth too
 * (`WHIMSY_SOLIDS`), so critters walk round them. HH, Rob's "cramped": one stool, not three, and each standing piece
 * placed off the paths critters use (round the fire, the ramp's foot to the pantry, through the playroom), at least two
 * critters' width (`OPEN_PATH`) from the next solid thing. The slide is no longer whimsy: it is a way down (`SLIDE`).
 */
export const WHIMSY = {
  /** A bouncing mushroom stool on the courtyard floor, in front of the fire to the left of the gate. */
  stools: [{ x: 117, z: 128 }],
  /** Jar lanterns: two hanging under the bedroom deck over the playroom, one from the crown over the landing. */
  lanterns: [
    { x: 109, z: 48, y: LEVELS.bed - 3 },
    { x: 146, z: 50, y: LEVELS.bed - 3 },
    { x: 67, z: 92, y: 46 },
  ],
  /**
   * The gong's first spot, for the mock-up only. GF step B (11/29): the gong is a thing now (world.ts, kind `gong`, at
   * `GONG_SPOT`), solid by its footprint, moved by the Move button; this stays until the page draws the thing instead.
   */
  gong: { x: 210, z: 131 },
  /** A pulley basket from the ground behind the bedroom deck up to it: its post just outside the deck's back edge, by the
   *  back wall, where nobody walks (it stood past the deck's right end, where the slide is now). */
  pulley: { ...polar(300, DECKS.bed.r1 + 4), high: LEVELS.bed + 10 },
  /** The root-cellar hatch in the pantry floor, beside the ice box (flush with the paving: walked over). */
  cellar: { x: 188, z: 56 },
  /** A rain barrel at the back right, behind the pantry, with a rain chain hanging into it from a branch. */
  rainBarrel: { x: 205, z: 16, chain: 44 },
} as const;

/**
 * How far each standing piece of whimsy reaches round its foot, from its drawn shape (mock3d/whimsy.ts): a stool's cap,
 * the gong's A-frame (its gong hangs too low to walk under), the fishbowl's stump, the barrel and the pulley's post.
 */
export const WHIMSY_HALF = { stool: 5, gong: 7.2, stump: 4.2, barrel: 4.5, pulleyPost: 1.5 } as const;

/** How much open floor the Hearth leaves between solid things along the paths critters use: two critters' width. */
export const OPEN_PATH = 24;

/**
 * GF step C (Rob, 11/29: "fountain should be in the open field outside of the garden on the west side"): the fountain,
 * three times as wide (`half` 12 each way: world.ts `RoomDef.footprints`), out on the open grass on the Garden's left
 * (seen from the front), west of the stepping-stone path, between the flower beds and the apple tree. Critters go through
 * the gate to drink. The urn stands beside it, near enough to fill (`world.fountainFillRange` from its rim), at its front
 * right corner: out from behind the apple tree's crown in the front view (on the far side it was hidden), and still off the
 * stepping stones. No plant takes root under either (living/plants.ts `canRoot`). (GF had it at 158, 133 in the
 * courtyard beside the path to the gate; before that, in the pantry.)
 */
export const FOUNTAIN_SPOT = { x: 80, z: 248, half: 12 } as const;
// (GF: at 92, 262 it stood 10.4 from the fountain's rim, past `fountainFillRange` (10), and never filled; 2 in and 2 back.)
export const URN_SPOT = { x: 90, z: 260 } as const;
/**
 * GF step B: the gong, a thing now. Its foot reaches `WHIMSY_HALF.gong` round (its A-frame), its footprint. GF step C
 * (Rob, 11/29: "close to the campfire"): front right of the fire, just off the open floor round it, `OPEN_PATH` clear of
 * every solid piece, the fence and the path to the gate. (Was 210, 131.)
 */
export const GONG_SPOT = { x: 166, z: 122 } as const;
/**
 * GF step C (Rob, 11/29, note 16): the platform "outside, between the slide and the garden", at the courtyard's front
 * right under open sky; the trampoline "near the platform"; the jambox and the lamp "on the platform" (its top holds
 * things: they stand on it, `along` from its middle). The doll "near the bed", up on the deck; the candle "upstairs, not
 * near the bed", at the deck's far end short of the slide's mouth; the jack and the ball "near the tree trunk", in the
 * playroom, the jack (solid) `OPEN_PATH` clear of the trunk.
 */
export const PLATFORM_SPOT = { x: 212, z: 128 } as const;
export const TRAMPOLINE_SPOT = { x: 230, z: 100 } as const;
export const ON_PLATFORM = { jambox: -8, lamp: 8 } as const;
export const DOLL_SPOT = { x: 94, z: 42 } as const;
export const CANDLE_SPOT = { x: 158.7, z: 37.3 } as const;
export const JACK_SPOT = { x: 91, z: 20 } as const;
export const BALL_SPOT = { x: 112, z: 28 } as const;
/**
 * Where GF step C's things started in the build before it (a Hearth saved then, with a thing still there, moves it to its
 * new spot: load.ts; a thing the player moved elsewhere stays put). On the floor, but the candle on the deck.
 */
export const OLD_STEP_B_SPOTS = {
  gong: { x: 210, z: 131 },
  platform: { x: 70, z: 90 },
  trampoline: { x: 88, z: 56 },
  jambox: { x: 165, z: 31 },
  lamp: { x: 175, z: 42 },
  doll: { x: 98, z: 70 },
  candle: { x: 92, z: 24 },
  jack: { x: 154, z: 36 },
  ball: { x: 106, z: 45 },
} as const;
/**
 * GF: the plant (and its fruit, leaves and flower, which start on it), moved off the fountain's spot (it stood at 157,
 * 137) to the courtyard's front right, under open sky, so it still grows as under a window.
 */
export const PLANT_SPOT = { x: 190, z: 150 } as const;
/** Where they stood in earlier builds (a Hearth saved then has them there: load.ts moves them to the spots above). */
export const OLD_FOUNTAIN_SPOTS: readonly { x: number; z: number }[] = [{ x: 196, z: 98 }, { x: 210, z: 131 }, { x: 158, z: 133 }];
export const OLD_URN_SPOTS: readonly { x: number; z: number }[] = [{ x: 176, z: 63 }, { x: 194, z: 135 }, { x: 174, z: 135 }, { x: 92, z: 262 }];
export const OLD_PLANT_SPOT = { x: 157, z: 137 } as const;

/**
 * HT (Rob, 11/29; research/ht-hearth-toys.md): the mushroom stool, a thing now (world.ts, kind `stool`), solid by its
 * footprint and stood on like the bed. "Close enough to the fire that its warmth reaches it": the fire's heat reaches
 * `heat.cauldronRange` (25) from the pot, inside the open floor round the fire (`COURT.floor`, 34), so the stool stands on
 * that floor, 18 from the fire at its back (polar 250), toward the playroom under the deck: the walk round the fire
 * passes outside it, off the spot a newborn starts at, and the way between the playroom and the ramp's foot passes to
 * its left (at polar 160 it stood in that way, and a critter going to and fro took longer than HH's test allows). Its gap
 * to the fire ring (4) is a seat's by a fire, too narrow to walk through. `WHIMSY.stools` stays the
 * mock-up's look-only stool until the page draws the thing instead (as `WHIMSY.gong` did).
 */
export const STOOL_SPOT = polar(250, 18);

/**
 * HT: the lantern hooks (`RoomDef.hooks`, world.ts): where a candle lantern or a starfly jar hangs, its hang point `y`
 * above the ground (what hangs from it hangs about `HOOK_DROP` below). Any lantern or jar hangs on any free hook.
 * - two under the bedroom deck over the playroom, where the mock-up hangs its jar lanterns (`WHIMSY.lanterns` 0 and 1):
 *   the candle lanterns start there;
 * - the crown branch over the landing (the mock-up's crown lantern, `WHIMSY.lanterns` 2): a starfly jar starts there;
 * - by the fountain (the builder's pick): a shepherd's crook on the grass at the fountain's right, toward the stepping
 *   stones, 8 off its rim and clear of the urn. Low, so a critter on the ground reaches what hangs there (`HOOK_REACH`):
 *   the other starfly jar starts there.
 * The first three are out of every critter's reach (under the deck's planks, or up in the tree), as the torch on its
 * stone is.
 */
export const HOOKS: readonly { id: string; x: number; z: number; y: number }[] = [
  { id: 'deck left', ...WHIMSY.lanterns[0] },
  { id: 'deck right', ...WHIMSY.lanterns[1] },
  { id: 'crown', ...WHIMSY.lanterns[2] },
  { id: 'fountain', x: 100, z: 242, y: 12 },
];
/** HT: how far below its hook a hung lantern or jar's middle is (mock3d/whimsy.ts: "the jar hangs about 4 below"). */
export const HOOK_DROP = 4;
/** HT: a hook this high or lower is in reach of a critter on the ground (a critter is about 12 high). */
export const HOOK_REACH = 14;

/**
 * The whimsy's solid pieces, as round pieces: x, z and how far each reaches. (GF: not the fishbowl's stump any more: it
 * moves with the bowl, so it is solid where the Garden says the bowl is, room.ts `solidsOf`.) (HT: nor the stool: a
 * thing now, solid by its footprint where it stands.)
 */
export function whimsySolids(): { x: number; z: number; r: number }[] {
  return [
    { x: WHIMSY.rainBarrel.x, z: WHIMSY.rainBarrel.z, r: WHIMSY_HALF.barrel },
    { x: WHIMSY.pulley.x, z: WHIMSY.pulley.z, r: WHIMSY_HALF.pulleyPost },
  ];
}

/**
 * A slide (HH, Rob 11/28: "do critters slide down it? doesn't it lower boredom?"): a straight chute, one way down from the
 * room's high floor. Its `top` is on the high floor's edge (its mouth, the one gap in the deck's rails there), `up` high;
 * its `foot` on the ground, where a critter sliding down lands. `wide` is the chute across. Room data (`RoomDef.slide`).
 */
export interface SlideDef {
  top: { x: number; z: number; up: number };
  foot: { x: number; z: number };
  wide: number;
}

/**
 * The Hearth's slide: from the bedroom deck's right end (325 degrees, halfway across the deck) out to the right and a
 * little forward, past the pantry's outer kerb, onto open floor between the pantry and the right side: 50 long,
 * dropping the deck's height (40 since the second play, was 28). Away from the fence, the fire ring and the ramp's foot (all on the other sides).
 */
export const SLIDE: SlideDef = (() => {
  const top = polar(DECKS.bed.to, 60);
  const run = 50;
  const dir = { x: 0.98, z: 0.2 };
  const n = Math.hypot(dir.x, dir.z);
  return { top: { ...top, up: LEVELS.bed }, foot: { x: top.x + (dir.x / n) * run, z: top.z + (dir.z / n) * run }, wide: 14 };
})();

/** How high a chute or a deck has to be for a critter to walk under it (a critter is about 12 high). */
export const WALK_UNDER = 13;

/**
 * The slide's low end as round pieces: from the foot back up the chute to where it is high enough to walk under, each
 * as wide as the chute, the first standing just short of the foot, so a critter sliding down lands on clear floor.
 */
export function slideSolids(sl: SlideDef): { x: number; z: number; r: number }[] {
  const run = Math.hypot(sl.foot.x - sl.top.x, sl.foot.z - sl.top.z);
  const up = { x: (sl.top.x - sl.foot.x) / run, z: (sl.top.z - sl.foot.z) / run };
  const r = sl.wide / 2;
  // (Low enough to bump into from this far up the chute: its height there under WALK_UNDER.)
  const low = run * (WALK_UNDER / sl.top.up);
  const out: { x: number; z: number; r: number }[] = [];
  for (let d = r + 1; d <= low; d += r) out.push({ x: sl.foot.x + up.x * d, z: sl.foot.z + up.z * d, r });
  return out;
}

/** How long a slide is along its middle line, top to foot. */
export function slideLength(sl: SlideDef): number {
  return Math.hypot(sl.foot.x - sl.top.x, sl.foot.z - sl.top.z);
}

/** The spot on a slide's middle line `d` down it from the top (0 to its length), and its height there. */
export function slideSpot(sl: SlideDef, d: number): { x: number; z: number; up: number } {
  const run = slideLength(sl);
  const t = run > 0 ? Math.min(1, Math.max(0, d / run)) : 1;
  return { x: sl.top.x + (sl.foot.x - sl.top.x) * t, z: sl.top.z + (sl.foot.z - sl.top.z) * t, up: sl.top.up * (1 - t) };
}

/** How far down a slide, from the top, a spot on (or by) its middle line is. */
export function slideDistance(sl: SlideDef, x: number, z: number): number {
  const run = slideLength(sl);
  if (run <= 0) return 0;
  const d = ((x - sl.top.x) * (sl.foot.x - sl.top.x) + (z - sl.top.z) * (sl.foot.z - sl.top.z)) / run;
  return Math.min(run, Math.max(0, d));
}
