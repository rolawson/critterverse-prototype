// The critter as a puppet drawn from parts (L1, 11/21; DESIGN.md "Art direction").
//
// One soft blob for head and body, stubby arms, flat feet, and swappable parts: ears, a tail, a top, a skin pattern,
// a blush and paw pads. Every part is a shape the genome can set, so breeding shows.
//
// This module knows nothing about the simulation or the lab. It takes a plain object of look genes and a state (how
// it feels) and an action (what it is doing), and draws to a canvas context. The next pass (C1b) brings it into the
// game.
//
// Rule X2 (shape before colour): every state shows by shape, pose or motion. Nothing here tells two states apart by
// colour alone, and no state pairs red with green. Ink outlines and a printed mark (a thermometer, a snowflake, a
// bandage, z's) carry the meaning, so each state reads in grayscale and for a red-green colour-blind eye.

// The game set (the genes and their options) lives in core/look.ts, since the game's genome keeps them; this module
// draws them. Re-exported here so the lab imports everything about a look from one place.
import {
  BLUSH_SHAPES,
  DEFAULT_LOOK,
  EAR_SHAPES,
  PAD_SHAPES,
  PATTERNS,
  TAIL_SHAPES,
  TOP_SHAPES,
  completeLook,
} from '../core/look.ts';
import type { BlushShape, EarShape, LookGenes, PadShape, Pattern, TailShape, TopShape } from '../core/look.ts';

export { BLUSH_SHAPES, DEFAULT_LOOK, EAR_SHAPES, PAD_SHAPES, PATTERNS, TAIL_SHAPES, TOP_SHAPES, completeLook };
export type { BlushShape, EarShape, LookGenes, PadShape, Pattern, TailShape, TopShape };

// LATER parts (Rob, 11/21): drawn by this module, never rolled, and not in `LookGenes`, so the game's genome does not
// take them in C1b. Fins and wings are for swimming and flying critters; leaves and sprouts for critters with elements.
export const LATER_EAR_SHAPES = ['leaf', 'fin'] as const;
export const LATER_TAIL_SHAPES = ['leaf'] as const;
export const LATER_TOP_SHAPES = ['sprout'] as const;
export type LaterEarShape = (typeof LATER_EAR_SHAPES)[number];
export type LaterTailShape = (typeof LATER_TAIL_SHAPES)[number];
export type LaterTopShape = (typeof LATER_TOP_SHAPES)[number];

/** Why each later part is held back. */
export const LATER_NOTES: Record<string, string> = {
  fin: 'later: swimming and flying',
  leaf: 'later: elements',
  sprout: 'later: elements',
};

/** What `drawPuppet` accepts: a game look, or one with a later part (the lab's "Show later parts"). */
export type PartsLook = Omit<LookGenes, 'earShape' | 'tailShape' | 'topShape'> & {
  earShape: EarShape | LaterEarShape;
  tailShape: TailShape | LaterTailShape;
  topShape: TopShape | LaterTopShape;
};

/** How it feels (MC10): the lab's thirteen. */
export const STATES = [
  'content',
  'hungry',
  'tired',
  'asleep',
  'bored',
  'lonely',
  'upset',
  'angry',
  'sore',
  'scared',
  'hot',
  'cold',
  'feverish',
] as const;
export type FeltState = (typeof STATES)[number];

/**
 * The low states the game has (C1b): what a feeling left high turns into. Anger is the existing "angry" (the low state of
 * upset); depression covers boredom and loneliness both. Each has its own shape, so none is told apart by colour.
 */
export const LOW_STATES = ['stupor', 'languor', 'depression', 'handicapped', 'trauma'] as const;
export type LowState = (typeof LOW_STATES)[number];

export type PuppetState = FeltState | LowState;

/**
 * What it is doing. Jumping and eating take over the face and body; the rest move the body and arms and leave the face
 * to the state, so a hungry critter walking is still a hungry face on a walking body.
 */
export const ACTIONS = ['jumping', 'eating', 'walking', 'nuzzling', 'swatting', 'grabbing', 'carrying', 'throwing', 'climbing', 'looking', 'resting', 'waking'] as const;
export type PuppetAction = (typeof ACTIONS)[number];

export interface PuppetPose {
  state: PuppetState;
  /** An action takes over the face and body while it lasts. */
  action?: PuppetAction | null;
  /** Seconds. All motion (breathing, shivers, tears, chewing) runs from this, so a frozen time is a still picture. */
  time: number;
  /** Which way it faces (3/4 view). Default 1, to the right. */
  facing?: 1 | -1;
  /** Its mouth moves, as when it speaks. */
  talking?: boolean;
  /** 0 to 1: how far through the action it is. When missing, an action that has a beginning and an end loops with `time`. */
  progress?: number;
  /** Pixels (before `scale`) it is lifted off the floor, when the caller works out the hop itself, as the game does. */
  lift?: number;
  /** Ears up and eyes on the front: it is listening to the player typing, or has been called. */
  listening?: boolean;
  front?: boolean;
  /** Radians of head tilt (torn about a word it heard): ears up, eyes wide. */
  tilt?: number;
  /** A "?" over its head: it is working a word out. */
  wondering?: boolean;
  /** A small frown: it was let down by what it is looking at. */
  letDown?: boolean;
}

/**
 * How far above the floor the top of its head and ears reach (pixels at scale 1), and how wide the body is, for what the
 * game puts over it: a speech bubble, a name card. It follows the pose, so a squashed or stretched critter moves them.
 */
export function puppetBox(look: PartsLook, pose: PuppetPose): { top: number; half: number } {
  const rig = rigFor(pose, pose.facing ?? 1);
  const u = look.size;
  const ry = 50 * u * look.roundness * rig.sy;
  return { top: 2 * ry + 34 * u + rig.lift * u + (pose.lift ?? 0), half: 50 * u * rig.sx };
}

/**
 * Draw one critter. `x` is the middle of its feet and `floorY` the ground under it, in canvas pixels; `scale` scales
 * the whole drawing about that point. At scale 1 and size 1 the body is about 100 px wide and the ears and top add
 * about 60 px above it.
 */
export function drawPuppet(
  ctx: CanvasRenderingContext2D,
  look: PartsLook,
  pose: PuppetPose,
  x: number,
  floorY: number,
  scale = 1,
): void {
  const f = pose.facing ?? 1;
  const rig = rigFor(pose, f);
  const u = look.size;
  const R = 50 * u;
  const rx = R * rig.sx;
  const ry = R * look.roundness * rig.sy;
  const lift = rig.lift * u + (pose.lift ?? 0);
  const cy = -ry - lift;
  const faceX = rig.front ? 0 : f * rx * 0.2;
  const er = 9.5 * look.eyeSize * u * rig.eyeScale;
  const g: G = {
    c: ctx,
    l: look,
    u,
    cx: 0,
    cy,
    rx,
    ry,
    f,
    t: pose.time,
    rig,
    line: shade(look.body, -0.42),
    faceX,
    eyeY: cy - ry * 0.08,
    er,
    gap: rx * 0.36,
    lift,
  };
  g.my = g.eyeY + er * 1.7;

  ctx.save();
  ctx.translate(x + rig.dx * u * scale, floorY);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Shadow: it shrinks as the critter leaves the floor.
  const sh = Math.max(0.35, 1 - lift / (260 * u));
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ell(ctx, 0, 4, rx * sh, 9 * u * sh);
  ctx.fill();

  // Tilting turns the whole critter about its feet.
  if (rig.tilt !== 0) {
    ctx.translate(0, -lift);
    ctx.rotate(rig.tilt);
    ctx.translate(0, lift);
  }

  drawTail(g);
  drawEars(g);
  drawFeet(g);
  drawBody(g);
  drawTop(g);
  drawFace(g);
  drawArms(g);
  drawExtras(g, pose);
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------------------------------
// Rig: what each state does to the body, the face and the arms

type EyeKind = 'open' | 'closed' | 'squeeze' | 'wide' | 'spiral' | 'wince' | 'glazed';
type BrowKind = 'none' | 'worried' | 'angry' | 'high';
type MouthKind =
  | 'smile'
  | 'grin'
  | 'flat'
  | 'frown'
  | 'o'
  | 'wail'
  | 'grit'
  | 'chatter'
  | 'squiggle'
  | 'yawn'
  | 'pant'
  | 'therm'
  | 'chomp'
  | 'tiny'
  | 'slack';
type HandTo = 'belly' | 'tummy' | 'mouth' | 'cheek' | 'eyes' | 'head' | 'carry';
interface Arm {
  /** Angle from hanging straight down (0) to straight out (pi/2) to straight up (pi). */
  a: number;
  to?: HandTo;
}

interface Rig {
  sx: number;
  sy: number;
  lift: number;
  tilt: number;
  dx: number;
  /** -1 flopped, 0 relaxed, 1 perked up. */
  ears: number;
  /** One ear (the one on the facing side) flops. */
  earSplit: boolean;
  eyes: EyeKind;
  lid: number;
  lidTilt: number;
  look: [number, number];
  eyeScale: number;
  wet: boolean;
  bags: boolean;
  brow: BrowKind;
  mouth: MouthKind;
  open: number;
  armL: Arm;
  armR: Arm;
  footL: number;
  footR: number;
  front: boolean;
  wag: number;
  blush: number;
}

function rigFor(pose: PuppetPose, f: 1 | -1): Rig {
  const t = pose.time;
  const breath = Math.sin(t * 2.2) * 0.015;
  const r: Rig = {
    sx: 1 + breath,
    sy: 1 - breath,
    lift: 0,
    tilt: 0,
    dx: 0,
    ears: 0.4,
    earSplit: false,
    eyes: 'open',
    lid: 0,
    lidTilt: 0,
    look: [Math.sin(t * 0.7) * 0.6, 0],
    eyeScale: 1,
    wet: false,
    bags: false,
    brow: 'none',
    mouth: 'smile',
    open: 0,
    armL: { a: 0.4 },
    armR: { a: 0.4 },
    footL: 0,
    footR: 0,
    front: false,
    wag: Math.sin(t * 5) * 0.12,
    blush: 0.35,
  };
  const talk = pose.talking ? 0.5 + 0.5 * Math.sin(t * 15) : 0;

  switch (pose.action) {
    case 'jumping': {
      const p = pose.progress ?? (t * 1.35) % 1;
      const air = Math.sin(p * Math.PI);
      const crouch = Math.max(0, 1 - Math.min(p, 1 - p) / 0.12);
      // (When the caller works out the hop's height itself, as the game does, the body is not lifted twice.)
      r.lift = pose.lift === undefined ? air * 58 : 0;
      r.sy = 1 - 0.22 * crouch + 0.1 * air;
      r.sx = 1 + 0.14 * crouch - 0.06 * air;
      r.ears = air > 0.2 ? 1 : 0.1;
      r.eyeScale = 1.12;
      r.look = [0, -0.8];
      r.mouth = 'grin';
      r.open = 0.8;
      r.armL = { a: 2.7 };
      r.armR = { a: 2.7 };
      r.footL = 7 * air;
      r.footR = 7 * air;
      r.front = true;
      r.blush = 0.6;
      return r;
    }
    case 'eating': {
      const chew = 0.5 + 0.5 * Math.sin(t * 13);
      r.sy = 1 - breath - 0.015 * chew;
      r.tilt = 0.05 * f;
      r.ears = 0.6;
      r.mouth = 'chomp';
      r.open = chew;
      r.look = [f * 0.8, 1.2];
      r.armL = { a: 0.6, to: 'mouth' };
      r.armR = { a: 0.6, to: 'mouth' };
      r.blush = 0.6;
      return r;
    }
    default:
      break;
  }

  switch (pose.state) {
    case 'content': {
      r.ears = 0.55;
      r.mouth = 'smile';
      r.blush = 0.45;
      if (t % 3.7 < 0.13) r.eyes = 'closed';
      break;
    }
    case 'hungry': {
      // Narrow and a little hollow: a hand on its tummy, a wobbly mouth, eyes up at the thought of food.
      r.sx = 0.97;
      r.sy = 0.98;
      r.tilt = 0.05 * f;
      r.ears = -0.1;
      r.look = [f * 0.5, -0.8];
      r.brow = 'worried';
      r.mouth = 'squiggle';
      r.armL = { a: 0.3, to: 'tummy' };
      r.armR = { a: 0.4 };
      r.blush = 0.2;
      break;
    }
    case 'tired': {
      // Heavy lids, bags under the eyes, a slow nod, and a yawn.
      r.sx = 1.05;
      r.sy = 0.9;
      r.tilt = Math.sin(t * 0.9) * 0.07;
      r.ears = -0.7;
      r.lid = 0.55;
      r.bags = true;
      const cyc = (t % 5) / 5;
      if (cyc < 0.45) {
        r.mouth = 'yawn';
        r.open = Math.sin((cyc / 0.45) * Math.PI);
        r.lid = 0.8;
      } else r.mouth = 'flat';
      r.armL = { a: 0.15 };
      r.armR = { a: 0.15 };
      r.blush = 0.25;
      break;
    }
    case 'asleep': {
      // Lying flat, eyes shut, z's drifting up.
      r.sx = 1.26;
      r.sy = 0.66 + Math.sin(t * 1.6) * 0.03;
      r.ears = -1;
      r.eyes = 'closed';
      r.mouth = 'tiny';
      r.armL = { a: 0.15 };
      r.armR = { a: 0.15 };
      r.wag = 0;
      r.blush = 0.4;
      break;
    }
    case 'bored': {
      // Leaning on one side, one ear flopped, eyes wandering up and away, a flat mouth.
      r.sy = 0.97;
      r.tilt = 0.12 * f + Math.sin(t * 0.6) * 0.03;
      r.ears = 0.1;
      r.earSplit = true;
      r.lid = 0.3;
      r.look = [Math.sin(t * 0.9) * 1.8, -0.9];
      r.mouth = 'flat';
      r.armL = { a: 0.15 };
      r.armR = { a: 0.3 };
      r.footR = Math.max(0, Math.sin(t * 1.4)) * 4;
      r.blush = 0.2;
      break;
    }
    case 'lonely': {
      // Small and hunched, eyes drifting to where the other should be, a frown and one slow tear.
      r.sx = 0.95;
      r.sy = 0.94;
      r.tilt = -0.04 * f;
      r.ears = -0.8;
      r.lid = 0.15;
      r.lidTilt = -0.4;
      r.look = [f * 1.8, 0.6];
      r.wet = true;
      r.brow = 'worried';
      r.mouth = 'frown';
      r.armL = { a: 0.1 };
      r.armR = { a: 0.1 };
      r.blush = 0.15;
      break;
    }
    case 'upset': {
      // Wailing: a big open mouth, streaming tears, hands at its eyes, a sobbing shudder.
      r.sy = 0.95 + Math.sin(t * 9) * 0.02;
      r.dx = Math.sin(t * 28) * 0.7;
      r.ears = -0.9;
      r.lid = 0.1;
      r.wet = true;
      r.brow = 'worried';
      r.mouth = 'wail';
      r.open = 0.7 + 0.3 * Math.sin(t * 9);
      r.armL = { a: 0.5, to: 'eyes' };
      r.armR = { a: 0.5, to: 'eyes' };
      r.blush = 0.55;
      break;
    }
    case 'angry': {
      // Puffed up and pulsing, glaring, teeth gritted, stamping, steam from its head.
      const pulse = Math.sin(t * 7) * 0.025;
      r.sx = 1.1 + pulse;
      r.sy = 1.03 + pulse;
      r.tilt = 0.05 * f;
      r.ears = 0.9;
      r.lid = 0.3;
      r.lidTilt = 0.7;
      r.brow = 'angry';
      r.mouth = 'grit';
      r.armL = { a: 0.55 + Math.sin(t * 8) * 0.1 };
      r.armR = { a: 0.55 - Math.sin(t * 8) * 0.1 };
      r.footL = Math.max(0, Math.sin(t * 8)) * 6;
      r.footR = Math.max(0, -Math.sin(t * 8)) * 6;
      r.look = [f * 0.6, 0];
      r.front = true;
      r.blush = 0.1;
      break;
    }
    case 'sore': {
      // Leaning off a sore side, one eye screwed shut, a bandage and a pain burst, one foot held up.
      r.sy = 0.96;
      r.tilt = -0.14 * f;
      r.ears = -0.4;
      r.eyes = 'wince';
      r.lid = 0.25;
      r.brow = 'worried';
      r.mouth = 'squiggle';
      r.open = 0.5;
      r.lift = Math.abs(Math.sin(t * 3)) * 2;
      r.armL = { a: 0.3, to: 'tummy' };
      r.armR = { a: 0.3 };
      r.footL = 8;
      r.blush = 0.2;
      break;
    }
    case 'scared': {
      // Shrunk back and trembling, huge ringed eyes with tiny pupils, hands at its cheeks, a "!" over its head.
      r.sx = 0.94;
      r.sy = 0.93;
      r.dx = Math.sin(t * 47) * 1.6;
      r.tilt = -0.08 * f;
      r.ears = -0.9;
      r.eyes = 'wide';
      r.eyeScale = 1.25;
      r.look = [Math.sin(t * 3) * 1.8, 0];
      r.brow = 'high';
      r.mouth = 'o';
      r.open = 0.6 + 0.2 * Math.sin(t * 20);
      r.armL = { a: 0.5, to: 'cheek' };
      r.armR = { a: 0.5, to: 'cheek' };
      r.front = true;
      r.blush = 0.1;
      break;
    }
    case 'hot': {
      // Flat and spread out, ears flopped, a panting tongue, sweat flying off, heat rising, arms held away.
      r.sx = 1.1;
      r.sy = 0.9 + Math.sin(t * 8) * 0.012;
      r.ears = -1;
      r.lid = 0.45;
      r.lidTilt = -0.25;
      r.mouth = 'pant';
      r.open = 0.6 + 0.4 * Math.sin(t * 8);
      r.armL = { a: 1.25 + Math.sin(t * 6) * 0.2 };
      r.armR = { a: 1.25 - Math.sin(t * 6) * 0.2 };
      r.blush = 0.7;
      break;
    }
    case 'cold': {
      // Hunched narrow and shivering, hugging itself, eyes squeezed shut, teeth chattering, a snowflake by it.
      r.sx = 0.9;
      r.sy = 0.95;
      r.dx = Math.sin(t * 55) * 1.7;
      r.ears = -0.9;
      r.eyes = 'squeeze';
      r.mouth = 'chatter';
      r.armL = { a: 0.5, to: 'belly' };
      r.armR = { a: 0.5, to: 'belly' };
      r.front = true;
      r.blush = 0.2;
      break;
    }
    case 'feverish': {
      // Swaying, swirly eyes, a thermometer in its mouth, a drop of sweat.
      r.sx = 1.04;
      r.sy = 0.96;
      r.tilt = Math.sin(t * 1.8) * 0.13;
      r.ears = -0.5;
      r.eyes = 'spiral';
      r.mouth = 'therm';
      r.armL = { a: 0.2 };
      r.armR = { a: 0.2 };
      r.blush = 0.9;
      break;
    }
    case 'stupor': {
      // The low state of hunger (C1b): dull and sagging, glazed eyes drifting on their own, a slack mouth and a drip of
      // drool, a limp sway. An empty bowl outline over its head. It is not "hungry": that one is alert and wants food.
      r.sx = 1.03;
      r.sy = 0.86 + Math.sin(t * 1.2) * 0.02;
      r.tilt = Math.sin(t * 0.8) * 0.06;
      r.ears = -0.85;
      r.eyes = 'glazed';
      r.look = [Math.sin(t * 0.5) * 0.9, 0.3];
      r.mouth = 'slack';
      r.open = 0.5 + 0.3 * Math.sin(t * 0.9);
      r.armL = { a: 0.08 };
      r.armR = { a: 0.08 };
      r.wag = 0;
      r.blush = 0.1;
      break;
    }
    case 'languor': {
      // The low state of tiredness: far more than tired. Flat and limp, lids almost shut, a mouth left open, a slow
      // sway as if about to topple, arms hanging. Down chevrons sink over its head.
      r.sx = 1.14;
      r.sy = 0.78 + Math.sin(t * 0.9) * 0.015;
      r.tilt = Math.sin(t * 0.6) * 0.11;
      r.ears = -1;
      r.lid = 0.86;
      r.bags = true;
      r.look = [0, 0.8];
      r.mouth = 'yawn';
      r.open = 0.35 + 0.15 * Math.sin(t * 0.7);
      r.armL = { a: 0.04 };
      r.armR = { a: 0.04 };
      r.wag = 0;
      r.blush = 0.1;
      break;
    }
    case 'depression': {
      // The low state of boredom and of loneliness: the head hangs forward and to one side, eyes cast down under a
      // sad slant, a long frown, the brows raised in the middle. A rain cloud over its head.
      r.sx = 0.97;
      r.sy = 0.86;
      r.tilt = 0.13 * f;
      r.ears = -1;
      r.lid = 0.4;
      r.lidTilt = -0.55;
      r.look = [f * 0.3, 1.5];
      r.wet = true;
      r.brow = 'worried';
      r.mouth = 'frown';
      r.armL = { a: 0.05 };
      r.armR = { a: 0.05 };
      r.wag = 0;
      r.blush = 0.05;
      break;
    }
    case 'handicapped': {
      // The low state of soreness: a limp that stays. One foot held up in a cast, leaning on a crutch, a pinched
      // flat mouth, worried brows, the body hitching with each step.
      r.sx = 1;
      r.sy = 0.95;
      r.tilt = -0.1 * f;
      r.ears = -0.3;
      r.lid = 0.2;
      r.brow = 'worried';
      r.mouth = 'flat';
      r.lift = Math.abs(Math.sin(t * 2.6)) * 2.5;
      r.armL = { a: 0.2 };
      r.armR = { a: 0.2 };
      if (f === 1) r.footR = 9;
      else r.footL = 9;
      r.blush = 0.15;
      break;
    }
    case 'trauma': {
      // The low state of fear: curled small and shuddering, both hands clamped over its head, eyes screwed shut, a
      // wobbly frown. A jagged bolt over its head and shake lines at its sides.
      r.sx = 0.93;
      r.sy = 0.82;
      r.dx = Math.sin(t * 38) * 1.3;
      r.tilt = -0.1 * f;
      r.ears = -1;
      r.eyes = 'squeeze';
      r.mouth = 'frown';
      r.armL = { a: 2.4, to: 'head' };
      r.armR = { a: 2.4, to: 'head' };
      r.front = true;
      r.wag = 0;
      r.blush = 0.05;
      break;
    }
  }
  // What it is doing, on top of how it feels (the face stays the state's). A critter asleep only wakes.
  if (pose.action && pose.state !== 'asleep') actionOverlay(pose, r, f, t);
  else if (pose.action === 'waking') actionOverlay(pose, r, f, t);
  // Things that go on top of any state.
  if (pose.front || pose.listening) {
    r.ears = Math.max(r.ears, 1);
    if (pose.front) {
      r.front = true;
      r.look = [0, 0];
    }
  }
  if (pose.tilt) {
    // Torn about a word: its head (the whole round body) tilts, ears up, eyes wide.
    r.tilt += pose.tilt;
    r.ears = 1;
    r.eyeScale = Math.max(r.eyeScale, 1.15);
  }
  if (pose.letDown && pose.state === 'content') {
    r.brow = 'worried';
    r.mouth = 'frown';
  }
  if (talk > 0) {
    // Speaking opens the mouth, over whatever it was doing with it (not asleep or hot).
    if (pose.state !== 'asleep' && pose.state !== 'hot') {
      r.mouth = 'o';
      r.open = Math.max(r.open, talk);
    }
  }
  return r;
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * Math.max(0, Math.min(1, k));
const hump = (p: number): number => Math.sin(Math.max(0, Math.min(1, p)) * Math.PI);

/**
 * The body part of what it is doing (C1b): feet, arms, the lean and the lift. The face is left to the state. `progress`
 * is how far through the action it is, from the sim; without it the action loops with the time (the lab's way).
 */
function actionOverlay(pose: PuppetPose, r: Rig, f: 1 | -1, t: number): void {
  const p = pose.progress ?? (t * 0.9) % 1;
  const own = pose.lift === undefined;
  const near = (arm: Arm, far: Arm): [Arm, Arm] => (f === 1 ? [far, arm] : [arm, far]);
  // Which arm is on the side it faces: `facingArm` points ahead, the other trails.
  const set = (ahead: Arm, behind: Arm): void => {
    const [l, rr] = near(ahead, behind);
    r.armL = l.to || !r.armL.to ? l : r.armL;
    r.armR = rr.to || !r.armR.to ? rr : r.armR;
  };
  const free = (arm: Arm): boolean => !arm.to;
  switch (pose.action) {
    case 'walking': {
      // A bounce in the step, feet taking turns, the arms swinging (unless a hand is busy on its tummy or its face).
      const w = t * 11;
      if (own) r.lift = Math.abs(Math.sin(w)) * 7;
      r.footL = Math.max(0, Math.sin(w)) * 6;
      r.footR = Math.max(0, -Math.sin(w)) * 6;
      if (free(r.armL)) r.armL = { a: 0.4 + Math.sin(w) * 0.35 };
      if (free(r.armR)) r.armR = { a: 0.4 - Math.sin(w) * 0.35 };
      r.tilt += 0.03 * f;
      break;
    }
    case 'nuzzling': {
      // Pushing its head and arms against what it is looking at: it leans in, the near arm out ahead.
      const s = hump(p);
      r.tilt += 0.12 * f * s;
      r.sx += 0.06 * s;
      r.ears = Math.max(r.ears, 0.5);
      set({ a: lerp(0.5, 1.5, s * 2) }, { a: 0.5 });
      r.eyeScale = Math.max(r.eyeScale, 1.05);
      break;
    }
    case 'swatting': {
      // A swat: the near arm winds up high and swings down and across, the body twisting after it.
      const k = Math.min(1, p / 0.45);
      const a = p < 0.45 ? lerp(0.5, 2.7, k) : lerp(2.7, 0.9, (p - 0.45) / 0.3);
      set({ a }, { a: 0.4 });
      r.tilt += 0.1 * f * (p < 0.45 ? -k * 0.5 : hump((p - 0.45) / 0.55));
      r.sx += 0.05 * hump(p);
      break;
    }
    case 'grabbing': {
      // Both arms reach out ahead and down, then close.
      const s = hump(p);
      r.tilt += 0.1 * f * s;
      set({ a: lerp(0.5, 1.4, s * 2) }, { a: lerp(0.5, 1.0, s * 2) });
      r.ears = Math.max(r.ears, 0.4);
      r.look = [f * 0.8, 1.2];
      break;
    }
    case 'carrying': {
      // The thing is held in both hands at its chest and mouth; the face stays the state's.
      r.armL = { a: 0.8, to: 'carry' };
      r.armR = { a: 0.8, to: 'carry' };
      r.sy -= 0.015;
      break;
    }
    case 'throwing': {
      // An overarm throw: the near arm goes back and up, then over and forward as it lets go.
      const a = p < 0.4 ? lerp(0.2, -2.3, p / 0.4) : p < 0.7 ? lerp(3.98, 1.0, (p - 0.4) / 0.3) : lerp(1.0, 0.4, (p - 0.7) / 0.3);
      set({ a }, { a: 0.5 });
      r.tilt += 0.1 * f * (p < 0.4 ? -(p / 0.4) : hump((p - 0.4) / 0.6));
      r.sx += 0.04 * hump(p);
      r.look = [f * 1.2, -0.3];
      r.front = false;
      break;
    }
    case 'climbing': {
      // Reaching up hand over hand, feet taking turns, eyes on the top.
      const w = p * 14;
      r.armL = { a: 2.7 + Math.sin(w) * 0.35 };
      r.armR = { a: 2.7 - Math.sin(w) * 0.35 };
      r.footL = Math.max(0, Math.sin(w)) * 6;
      r.footR = Math.max(0, -Math.sin(w)) * 6;
      r.look = [0, -1.2];
      r.sy += 0.04;
      r.sx -= 0.02;
      r.ears = Math.max(r.ears, 0.6);
      break;
    }
    case 'looking': {
      // Stretching toward the thing with wide eyes and ears up.
      const s = hump(p);
      r.sy += 0.07 * s;
      r.sx -= 0.04 * s;
      r.eyeScale = Math.max(r.eyeScale, 1.35);
      r.ears = 1;
      r.look = [f * 0.7, -0.2];
      break;
    }
    case 'resting': {
      // Lying down for a short rest: low and wide, eyes half open, arms down, no z's (so it is not asleep).
      r.sx = 1.16;
      r.sy = 0.78;
      r.lid = Math.max(r.lid, 0.5);
      r.ears = Math.min(r.ears, -0.2);
      r.armL = { a: 0.1 };
      r.armR = { a: 0.1 };
      break;
    }
    case 'waking': {
      // A big stretch upward with both arms, the eyes opening halfway through.
      const s = hump(p);
      r.sy = 0.75 + 0.45 * s;
      r.sx = 1.15 - 0.2 * s;
      r.eyes = p < 0.45 ? 'closed' : r.eyes === 'closed' ? 'open' : r.eyes;
      r.ears = s;
      r.armL = { a: 2.4 * s + 0.2 };
      r.armR = { a: 2.4 * s + 0.2 };
      r.mouth = s > 0.6 ? 'yawn' : r.mouth;
      r.open = s;
      break;
    }
    default:
      break;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Drawing helpers

interface G {
  c: CanvasRenderingContext2D;
  l: PartsLook;
  u: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  f: 1 | -1;
  t: number;
  rig: Rig;
  line: string;
  faceX: number;
  eyeY: number;
  er: number;
  gap: number;
  lift: number;
  my?: number;
  /** The 3D critter (pass 3D) has real eyes: an open eye is left to it, and only what sits round the eye is drawn. */
  eyes3d?: boolean;
}

const INK = '#3a2a22';

function ell(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0): void {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, Math.PI * 2);
}

function hex(c: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(c);
  const n = m && m[1] ? parseInt(m[1], 16) : 0x888888;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mixColour(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hex(a);
  const [br, bg, bb] = hex(b);
  const k = (p: number, q: number): string =>
    Math.round(p + (q - p) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${k(ar, br)}${k(ag, bg)}${k(ab, bb)}`;
}

/** Lighter (t > 0) or darker (t < 0). */
function shade(c: string, t: number): string {
  return t < 0 ? mixColour(c, '#000000', -t) : mixColour(c, '#ffffff', t);
}

/** Fill the current path, then outline it. */
function paint(g: G, fill: string, outline = g.line, width = 2.4): void {
  g.c.fillStyle = fill;
  g.c.fill();
  g.c.strokeStyle = outline;
  g.c.lineWidth = width * g.u;
  g.c.stroke();
}

function inkLine(g: G, width = 2.6): void {
  g.c.strokeStyle = INK;
  g.c.lineWidth = width * g.u;
  g.c.stroke();
}

// ---------------------------------------------------------------------------------------------------------------------
// Parts

function drawTail(g: G): void {
  const { c, l, u, cx, cy, rx, ry, f, rig } = g;
  if (l.tailShape === 'none') return;
  const tx = cx - f * (rx - 4 * u);
  const ty = cy + ry * 0.45;
  const wag = rig.wag;
  c.save();
  c.translate(tx, ty);
  c.rotate(wag);
  const b = -f; // direction away from the face
  switch (l.tailShape) {
    case 'curl': {
      const path = (): void => {
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(b * 26 * u, 4 * u, b * 32 * u, -26 * u, b * 12 * u, -24 * u);
      };
      c.lineWidth = 15 * u;
      c.strokeStyle = g.line;
      path();
      c.stroke();
      c.lineWidth = 10.5 * u;
      c.strokeStyle = l.body;
      path();
      c.stroke();
      // A spot at the tip of the curl.
      c.fillStyle = l.spots;
      ell(c, b * 13 * u, -23 * u, 4.5 * u, 4.5 * u);
      c.fill();
      break;
    }
    case 'puff': {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(b * 12 * u, -2 * u);
      c.lineWidth = 7 * u;
      c.strokeStyle = g.line;
      c.stroke();
      const px = b * 26 * u;
      const py = -5 * u;
      c.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        c.moveTo(px + Math.cos(a) * 11 * u + 9 * u, py + Math.sin(a) * 11 * u);
        c.arc(px + Math.cos(a) * 11 * u, py + Math.sin(a) * 11 * u, 9 * u, 0, Math.PI * 2);
      }
      paint(g, l.belly);
      ell(c, px, py, 12 * u, 12 * u);
      c.fillStyle = l.belly;
      c.fill();
      break;
    }
    case 'whip': {
      // Thin and long with a small fluffy tip, like a lion's.
      const path = (): void => {
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(b * 16 * u, 6 * u, b * 20 * u, -14 * u, b * 38 * u, -12 * u);
      };
      c.lineWidth = 9 * u;
      c.strokeStyle = g.line;
      path();
      c.stroke();
      c.lineWidth = 5.5 * u;
      c.strokeStyle = l.body;
      path();
      c.stroke();
      const tip: [number, number, number][] = [
        [b * 43, -12, 6.5],
        [b * 49, -17, 5.5],
        [b * 49, -7, 5.5],
      ];
      c.lineWidth = 5 * u;
      c.strokeStyle = g.line;
      for (const [dx, dy, r] of tip) {
        ell(c, dx * u, dy * u, r * u, r * u);
        c.stroke();
      }
      c.fillStyle = l.earUnderside;
      for (const [dx, dy, r] of tip) {
        ell(c, dx * u, dy * u, r * u, r * u);
        c.fill();
      }
      break;
    }
    case 'leaf': {
      // LATER (elements): not in the game set.
      c.rotate(b * 0.1);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(b * 20 * u, -4 * u, b * 40 * u, -34 * u);
      c.quadraticCurveTo(b * 8 * u, -30 * u, 0, 0);
      paint(g, l.earUnderside);
      c.beginPath();
      c.moveTo(b * 3 * u, -2 * u);
      c.quadraticCurveTo(b * 20 * u, -10 * u, b * 34 * u, -29 * u);
      c.strokeStyle = g.line;
      c.lineWidth = 1.6 * u;
      c.stroke();
      break;
    }
  }
  c.restore();
}

function earBase(g: G, side: number, lift: number): { bx: number; by: number; th: number } {
  const { cx, cy, rx, ry } = g;
  const droop = Math.max(0, -lift);
  const th = side * (0.72 - 0.3 * Math.min(1, lift) + 0.9 * droop);
  const a = side * (0.72 - 0.1 * lift);
  return { bx: cx + Math.sin(a) * rx * 0.9, by: cy - Math.cos(a) * ry * 0.92, th };
}

/** The game's ears: soft, rounded or pointed, each with an inner ear. `earPetals` is how many on each side. */
function drawEars(g: G): void {
  const { c, l, u, rig, cx, cy, rx, ry } = g;
  if (l.earShape === 'leaf' || l.earShape === 'fin') {
    drawLaterEars(g);
    return;
  }
  const n = Math.max(1, Math.min(3, Math.round(l.earPetals)));
  // One to three ears a side, set apart along the head's edge (a fan from one point reads as a flower).
  const k = 1 / (1 + 0.2 * (n - 1));
  for (const side of [-1, 1]) {
    const lift = rig.earSplit && side === g.f ? -1 : rig.ears;
    const up = Math.max(0, lift);
    const droop = Math.max(0, -lift);
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 0.34 * side;
      const hang = l.earShape === 'floppy';
      const a = side * (hang ? 0.85 : 0.92 - 0.08 * lift) + off;
      const bx = cx + Math.sin(a) * rx * 0.93;
      const by = cy - Math.cos(a) * ry * 0.93;
      const th = hang ? side * (2.65 + 0.2 * droop - 0.5 * up) + off * 0.5 : side * 0.72 + off * 0.25 - side * 0.12 * up + side * 0.9 * droop;
      c.save();
      c.translate(bx, by);
      c.rotate(th);
      switch (l.earShape) {
        case 'lobe': {
          // A soft oval lobe.
          const len = 27 * u * k;
          const w = 11.5 * u * k;
          ell(c, 0, -len * 0.45, w, len * 0.62);
          paint(g, l.body);
          ell(c, 0, -len * 0.42, w * 0.55, len * 0.4);
          c.fillStyle = l.earUnderside;
          c.fill();
          break;
        }
        case 'round': {
          // A round bear ear sitting on the edge of the head.
          const r = 14 * u * k;
          ell(c, 0, -3 * u * k, r, r);
          paint(g, l.body);
          ell(c, 0, -4 * u * k, r * 0.55, r * 0.55);
          c.fillStyle = l.earUnderside;
          c.fill();
          break;
        }
        case 'pointed': {
          // A cat's ear: a triangle with a rounded tip.
          const len = 38 * u * k;
          const w = 13 * u * k;
          c.beginPath();
          c.moveTo(-w, 4 * u);
          c.quadraticCurveTo(-w * 0.9, -len * 0.55, -3 * u * k, -len + 3 * u);
          c.quadraticCurveTo(0, -len - 1 * u, 3 * u * k, -len + 3 * u);
          c.quadraticCurveTo(w * 0.9, -len * 0.55, w, 4 * u);
          c.closePath();
          paint(g, l.body);
          c.beginPath();
          c.moveTo(-w * 0.55, 0);
          c.quadraticCurveTo(-w * 0.5, -len * 0.5, 0, -len * 0.72);
          c.quadraticCurveTo(w * 0.5, -len * 0.5, w * 0.55, 0);
          c.closePath();
          c.fillStyle = l.earUnderside;
          c.fill();
          break;
        }
        case 'floppy': {
          // A lop ear that hangs down beside the head.
          const len = 36 * u * k;
          const w = 12.5 * u * k;
          ell(c, 0, -len * 0.45, w, len * 0.6);
          paint(g, l.body);
          ell(c, 0, -len * 0.42, w * 0.5, len * 0.38);
          c.fillStyle = l.earUnderside;
          c.fill();
          break;
        }
      }
      c.restore();
    }
  }
}

/** LATER parts (fins for swimming and flying, leaves for elements): not in the game set. */
function drawLaterEars(g: G): void {
  const { c, l, u, rig } = g;
  const n = Math.max(1, Math.round(l.earPetals));
  for (const side of [-1, 1]) {
    const lift = rig.earSplit && side === g.f ? -1 : rig.ears;
    const { bx, by, th } = earBase(g, side, lift);
    c.save();
    c.translate(bx, by);
    switch (l.earShape) {
      case 'leaf': {
        for (let i = 0; i < n; i++) {
          const spread = (i - (n - 1) / 2) * 0.5;
          c.save();
          c.rotate(th + spread);
          const w = 15 * u;
          const len = 46 * u;
          c.beginPath();
          c.moveTo(0, 4 * u);
          c.quadraticCurveTo(-w * 1.5, -len * 0.5, 0, -len);
          c.quadraticCurveTo(w * 1.5, -len * 0.5, 0, 4 * u);
          paint(g, l.body);
          c.beginPath();
          c.moveTo(0, -4 * u);
          c.quadraticCurveTo(-w * 0.75, -len * 0.5, 0, -len * 0.82);
          c.quadraticCurveTo(w * 0.75, -len * 0.5, 0, -4 * u);
          c.fillStyle = l.earUnderside;
          c.fill();
          c.restore();
        }
        break;
      }
      case 'fin': {
        // One broad fan with n + 1 rays and a scalloped edge.
        const rays = n + 1;
        const len = 50 * u;
        c.save();
        c.rotate(th);
        const half = Math.min(0.95, 0.3 + rays * 0.13);
        const pts: [number, number][] = [];
        for (let k = 0; k < rays; k++) {
          const phi = (k / (rays - 1) - 0.5) * 2 * half;
          const rl = len * (1 - 0.14 * Math.abs(k - (rays - 1) / 2) / Math.max(1, (rays - 1) / 2));
          pts.push([Math.sin(phi) * rl, -Math.cos(phi) * rl]);
        }
        c.beginPath();
        c.moveTo(-8 * u, 4 * u);
        const first = pts[0];
        if (first) c.lineTo(first[0], first[1]);
        for (let k = 1; k < pts.length; k++) {
          const p = pts[k];
          const q = pts[k - 1];
          if (!p || !q) continue;
          const mx = (p[0] + q[0]) / 2;
          const my = (p[1] + q[1]) / 2;
          c.quadraticCurveTo(mx * 0.78, my * 0.78, p[0], p[1]);
        }
        c.lineTo(8 * u, 4 * u);
        c.closePath();
        paint(g, l.earUnderside);
        c.strokeStyle = g.line;
        c.lineWidth = 1.6 * u;
        for (const p of pts) {
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(p[0] * 0.96, p[1] * 0.96);
          c.stroke();
        }
        ell(c, 0, 2 * u, 10 * u, 8 * u);
        c.fillStyle = l.body;
        c.fill();
        c.restore();
        break;
      }
    }
    c.restore();
  }
}

function drawFeet(g: G): void {
  const { c, l, u, cx, rx, rig, lift } = g;
  for (const side of [-1, 1]) {
    const up = side === -1 ? rig.footL : rig.footR;
    const fx = cx + side * rx * 0.42;
    const fy = -4 * u - lift * 0.9 - up * u;
    ell(c, fx, fy, 19 * u, 10 * u);
    paint(g, l.spots, shade(l.spots, -0.4), 2 * u);
    // The paw pad on the sole.
    c.save();
    c.translate(fx, fy + 1 * u);
    padShape(g, l.padShape, 5.5 * u);
    c.fillStyle = l.belly;
    c.fill();
    c.restore();
  }
}

function padShape(g: G, shape: PadShape, r: number): void {
  const c = g.c;
  c.beginPath();
  switch (shape) {
    case 'star': {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? r * 1.15 : r * 0.5;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.closePath();
      break;
    }
    case 'heart': {
      c.moveTo(0, r * 0.9);
      c.bezierCurveTo(-r * 1.6, -r * 0.1, -r * 0.8, -r * 1.2, 0, -r * 0.35);
      c.bezierCurveTo(r * 0.8, -r * 1.2, r * 1.6, -r * 0.1, 0, r * 0.9);
      break;
    }
    case 'round': {
      // One big pad and three toe beans.
      c.ellipse(0, r * 0.3, r * 0.85, r * 0.7, 0, 0, Math.PI * 2);
      c.moveTo(-r * 0.9 + r * 0.3, -r * 0.6);
      c.arc(-r * 0.9, -r * 0.6, r * 0.3, 0, Math.PI * 2);
      c.moveTo(r * 0.3, -r * 0.95);
      c.arc(0, -r * 0.95, r * 0.3, 0, Math.PI * 2);
      c.moveTo(r * 0.9 + r * 0.3, -r * 0.6);
      c.arc(r * 0.9, -r * 0.6, r * 0.3, 0, Math.PI * 2);
      break;
    }
    case 'diamond': {
      c.moveTo(0, -r * 1.15);
      c.lineTo(r * 0.8, 0);
      c.lineTo(0, r * 1.15);
      c.lineTo(-r * 0.8, 0);
      c.closePath();
      break;
    }
  }
}

function drawBody(g: G): void {
  const { c, l, u, cx, cy, rx, ry, f } = g;
  ell(c, cx, cy, rx, ry);
  paint(g, l.body, g.line, 2.6);

  c.save();
  ell(c, cx, cy, rx - 1, ry - 1);
  c.clip();
  c.fillStyle = l.spots;
  c.strokeStyle = l.spots;
  switch (l.pattern) {
    case 'spots': {
      const sp: [number, number, number][] = [
        [-0.62, -0.45, 13],
        [-0.8, 0.05, 9],
        [-0.3, -0.78, 8],
        [-0.5, 0.52, 10],
        [0.55, -0.72, 7],
      ];
      for (const [px, py, r] of sp) {
        ell(c, cx + f * px * rx, cy + py * ry, r * u, r * 0.85 * u);
        c.fill();
      }
      break;
    }
    case 'patches': {
      const pa: [number, number, number, number, number][] = [
        [-0.72, -0.15, 0.42, 0.5, 0.4],
        [0.05, -0.92, 0.46, 0.26, -0.2],
        [-0.38, 0.72, 0.3, 0.3, 0.6],
        [0.78, 0.3, 0.2, 0.34, -0.3],
      ];
      for (const [px, py, qx, qy, rot] of pa) {
        ell(c, cx + f * px * rx, cy + py * ry, qx * rx, qy * ry, rot * f);
        c.fill();
      }
      break;
    }
    case 'stripes': {
      c.lineWidth = 7 * u;
      c.lineCap = 'butt';
      for (let i = 0; i < 4; i++) {
        const sx = cx - f * rx * (0.92 - i * 0.24);
        c.beginPath();
        c.moveTo(sx - f * rx * 0.05, cy - ry * 1.1);
        c.quadraticCurveTo(sx + f * rx * 0.2, cy, sx - f * rx * 0.05, cy + ry * 1.1);
        c.stroke();
      }
      c.lineCap = 'round';
      break;
    }
    case 'none':
      break;
  }
  c.fillStyle = l.belly;
  ell(c, cx + f * rx * 0.12, cy + ry * 0.48, rx * 0.66, ry * 0.6);
  c.fill();
  c.restore();
}

function drawTop(g: G): void {
  const { c, l, u, cx, cy, ry, rx, f } = g;
  if (l.topShape === 'bare') return;
  const tx = cx + f * rx * 0.08;
  const ty = cy - ry + 2 * u;
  c.save();
  c.translate(tx, ty);
  switch (l.topShape) {
    case 'tuft': {
      // A small cloud of fluffy hair: overlapping round puffs, one outline round the lot.
      const puffs: [number, number, number][] = [
        [-9, -5, 7],
        [0, -11, 8.5],
        [9, -5, 7],
        [-3, -3, 6.5],
        [4, -3, 6.5],
      ];
      c.lineWidth = 5 * u;
      c.strokeStyle = g.line;
      for (const [px, py, r] of puffs) {
        ell(c, px * u, py * u, r * u, r * u);
        c.stroke();
      }
      c.fillStyle = shade(l.body, 0.2);
      for (const [px, py, r] of puffs) {
        ell(c, px * u, py * u, r * u, r * u);
        c.fill();
      }
      break;
    }
    case 'cowlick': {
      // One thick lock of hair that curls over at the top.
      const cxs = f * 7 * u;
      const cys = -17 * u;
      const draw = (): void => {
        c.beginPath();
        c.moveTo(0, 3 * u);
        c.lineTo(cxs - f * 8 * u, cys);
        for (let i = 1; i <= 24; i++) {
          const t = i / 24;
          const phi = Math.PI + t * 1.9 * Math.PI;
          const r = 8.5 * u * (1 - 0.5 * t);
          c.lineTo(cxs + f * Math.cos(phi) * r, cys + Math.sin(phi) * r);
        }
      };
      c.lineWidth = 13 * u;
      c.strokeStyle = g.line;
      draw();
      c.stroke();
      c.lineWidth = 8.5 * u;
      c.strokeStyle = shade(l.body, 0.15);
      draw();
      c.stroke();
      break;
    }
    case 'bun': {
      // A little round topknot with a band round its foot.
      ell(c, 0, -11 * u, 10.5 * u, 9.5 * u);
      paint(g, shade(l.body, 0.1));
      c.beginPath();
      c.roundRect(-9 * u, -4 * u, 18 * u, 6 * u, 3 * u);
      paint(g, l.earUnderside);
      break;
    }
    case 'sprout': {
      // LATER (elements): not in the game set.
      c.beginPath();
      c.moveTo(0, 3 * u);
      c.quadraticCurveTo(-2 * u, -12 * u, 2 * u, -22 * u);
      c.lineWidth = 5 * u;
      c.strokeStyle = g.line;
      c.stroke();
      c.lineWidth = 2.6 * u;
      c.strokeStyle = shade(l.body, -0.1);
      c.stroke();
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(2 * u, -21 * u);
        c.quadraticCurveTo(s * 14 * u, -34 * u, s * 24 * u, -22 * u);
        c.quadraticCurveTo(s * 12 * u, -16 * u, 2 * u, -21 * u);
        paint(g, l.earUnderside);
      }
      break;
    }
  }
  c.restore();
}

// ---------------------------------------------------------------------------------------------------------------------
// Face

function drawFace(g: G): void {
  const { u, rig, faceX, eyeY, gap } = g;
  const my = g.my ?? eyeY;
  for (const side of [-1, 1]) {
    const ex = faceX + side * gap;
    const lx = rig.look[0] * 2.5 * u;
    const ly = rig.look[1] * 2.5 * u;
    drawEye(g, side, ex, lx, ly);
    drawBrow(g, side, ex);
    drawBlush(g, side, ex, rig.blush);
  }
  drawMouth(g, faceX, my);
}

function drawEye(g: G, side: number, ex: number, lx: number, ly: number): void {
  const { c, u, rig, eyeY, er } = g;
  const ey = eyeY;
  switch (rig.eyes) {
    case 'closed': {
      c.beginPath();
      c.arc(ex, ey - er * 0.2, er * 0.85, 0.15 * Math.PI, 0.85 * Math.PI);
      inkLine(g, 3);
      return;
    }
    case 'squeeze': {
      // > on the left eye and < on the right: screwed shut.
      c.beginPath();
      c.moveTo(ex - side * er * 0.9, ey - er * 0.9);
      c.lineTo(ex + side * er * 0.7, ey);
      c.lineTo(ex - side * er * 0.9, ey + er * 0.9);
      inkLine(g, 3.2);
      return;
    }
    case 'wince': {
      // The eye on the side it leans off is screwed shut, the other is open and heavy.
      if (side === g.f) {
        c.beginPath();
        c.moveTo(ex - side * er * 0.9, ey - er * 0.9);
        c.lineTo(ex + side * er * 0.7, ey);
        c.lineTo(ex - side * er * 0.9, ey + er * 0.9);
        inkLine(g, 3.2);
        return;
      }
      break;
    }
    case 'wide': {
      // A white eye ringed in ink with a tiny pupil.
      ell(c, ex, ey, er * 1.35, er * 1.5);
      c.fillStyle = '#ffffff';
      c.fill();
      inkLine(g, 2.6);
      ell(c, ex + lx, ey + ly, er * 0.32, er * 0.38);
      c.fillStyle = INK;
      c.fill();
      return;
    }
    case 'glazed': {
      // A dull eye: a small white eye with a heavy lid across it and a pupil drifting low and on its own, no shine.
      ell(c, ex, ey, er * 1.15, er * 1.15);
      c.fillStyle = '#ffffff';
      c.fill();
      inkLine(g, 2.2);
      ell(c, ex + lx * 1.2 + side * er * 0.2, ey + er * 0.45 + ly * 0.3, er * 0.42, er * 0.42);
      c.fillStyle = INK;
      c.fill();
      c.beginPath();
      c.moveTo(ex - er * 1.3, ey - er * 0.15);
      c.lineTo(ex + er * 1.3, ey - er * 0.15);
      inkLine(g, 3);
      return;
    }
    case 'spiral': {
      c.beginPath();
      const turns = 2.2;
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * turns * Math.PI * 2 * side + g.t * 3 * side;
        const rr = (i / steps) * er * 1.25;
        const px = ex + Math.cos(a) * rr;
        const py = ey + Math.sin(a) * rr;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      inkLine(g, 2.4);
      return;
    }
    default:
      break;
  }
  // Open: a glossy dark eye, cut flat on top by a lid when it is heavy, slanted when it is glaring.
  const lid = rig.lid;
  c.save();
  if (g.eyes3d) {
    // Nothing: the 3D critter has the eye, the lid and the shine itself.
    c.beginPath();
    c.rect(0, 0, 0, 0);
    c.clip();
  } else if (lid > 0.02) {
    const lidY = ey - er * 1.25 + er * 2.5 * lid;
    const tilt = rig.lidTilt * er;
    const outer = lidY - tilt;
    const inner = lidY + tilt;
    c.beginPath();
    c.moveTo(ex + side * er * 2, outer);
    c.lineTo(ex - side * er * 2, inner);
    c.lineTo(ex - side * er * 2, ey + er * 3);
    c.lineTo(ex + side * er * 2, ey + er * 3);
    c.closePath();
    c.clip();
  }
  ell(c, ex + lx, ey + ly, er, er * 1.25);
  c.fillStyle = INK;
  c.fill();
  c.fillStyle = '#ffffff';
  ell(c, ex + lx + 3 * u, ey + ly - 4 * u, er * 0.35, er * 0.4);
  c.fill();
  if (rig.wet) {
    ell(c, ex + lx - 3.5 * u, ey + ly + 4 * u, er * 0.2, er * 0.22);
    c.fill();
  }
  c.restore();
  if (rig.bags) {
    c.beginPath();
    c.arc(ex, ey + er * 0.7, er * 1.0, 0.2 * Math.PI, 0.8 * Math.PI);
    c.strokeStyle = g.line;
    c.lineWidth = 2 * u;
    c.stroke();
  }
}

function drawBrow(g: G, side: number, ex: number): void {
  const { c, u, rig, eyeY, er } = g;
  c.beginPath();
  switch (rig.brow) {
    case 'angry':
      // Slanting down to the middle.
      c.moveTo(ex + side * 12 * u, eyeY - er * 2.3);
      c.lineTo(ex - side * 7 * u, eyeY - er * 1.35);
      inkLine(g, 4);
      return;
    case 'worried': {
      // Raised in the middle.
      c.moveTo(ex + side * 11 * u, eyeY - er * 1.75);
      c.lineTo(ex - side * 8 * u, eyeY - er * 2.35);
      // (sides are mirrored so the inner end is the high one)
      inkLine(g, 2.8);
      return;
    }
    case 'high':
      c.moveTo(ex - side * 8 * u, eyeY - er * 2.6);
      c.quadraticCurveTo(ex, eyeY - er * 3.3, ex + side * 9 * u, eyeY - er * 2.6);
      inkLine(g, 2.6);
      return;
    default:
      return;
  }
}

function drawBlush(g: G, side: number, ex: number, strength: number): void {
  const { c, l, u, eyeY, er } = g;
  const bx = ex + side * 11 * u;
  const by = eyeY + er * 1.95;
  const a = Math.max(0.15, Math.min(0.85, strength));
  c.save();
  c.fillStyle = `rgba(238,110,125,${a})`;
  c.strokeStyle = `rgba(238,110,125,${Math.min(1, a + 0.1)})`;
  c.lineWidth = 2 * u;
  switch (l.blushShape) {
    case 'oval':
      ell(c, bx, by, 9 * u, 5 * u);
      c.fill();
      break;
    case 'heart': {
      c.translate(bx, by);
      c.beginPath();
      c.moveTo(0, 5 * u);
      c.bezierCurveTo(-9 * u, -1 * u, -4.5 * u, -7 * u, 0, -2.5 * u);
      c.bezierCurveTo(4.5 * u, -7 * u, 9 * u, -1 * u, 0, 5 * u);
      c.fill();
      break;
    }
    case 'dots': {
      for (const [dx, dy] of [
        [-5, 1],
        [1, -2],
        [6, 2],
      ] as const) {
        ell(c, bx + dx * u, by + dy * u, 2.6 * u, 2.6 * u);
        c.fill();
      }
      break;
    }
    case 'lines': {
      for (let i = -1; i <= 1; i++) {
        c.beginPath();
        c.moveTo(bx + i * 5 * u - 2 * u, by + 4 * u);
        c.lineTo(bx + i * 5 * u + 2 * u, by - 4 * u);
        c.stroke();
      }
      break;
    }
  }
  c.restore();
}

function drawMouth(g: G, mx: number, my: number): void {
  const { c, u, rig, t } = g;
  const o = rig.open;
  const tongue = (x: number, y: number, rx: number, ry: number): void => {
    ell(c, x, y, rx, ry);
    c.fillStyle = '#f08a96';
    c.fill();
  };
  switch (rig.mouth) {
    case 'smile':
      c.beginPath();
      c.arc(mx, my - 1 * u, 6 * u, 0.15 * Math.PI, 0.85 * Math.PI);
      inkLine(g);
      break;
    case 'tiny':
      c.beginPath();
      c.arc(mx, my, 3.5 * u, 0.15 * Math.PI, 0.85 * Math.PI);
      inkLine(g, 2.2);
      break;
    case 'flat':
      c.beginPath();
      c.moveTo(mx - 6 * u, my + 3 * u);
      c.lineTo(mx + 6 * u, my + 3 * u);
      inkLine(g);
      break;
    case 'frown':
      c.beginPath();
      c.arc(mx, my + 8 * u, 6 * u, 1.15 * Math.PI, 1.85 * Math.PI);
      inkLine(g);
      break;
    case 'o':
      ell(c, mx, my + 3 * u, (3.5 + 2 * o) * u, (4 + 4 * o) * u);
      c.fillStyle = '#7a2f35';
      c.fill();
      inkLine(g, 2);
      break;
    case 'grin': {
      // An open smile: a half moon with a tongue.
      c.beginPath();
      c.moveTo(mx - 9 * u, my - 1 * u);
      c.quadraticCurveTo(mx, my + (14 + 4 * o) * u, mx + 9 * u, my - 1 * u);
      c.closePath();
      c.fillStyle = '#7a2f35';
      c.fill();
      inkLine(g, 2.4);
      c.save();
      c.clip();
      tongue(mx, my + 9 * u, 6 * u, 4 * u);
      c.restore();
      break;
    }
    case 'chomp': {
      ell(c, mx, my + 3 * u, 5.5 * u, (1.5 + 6.5 * o) * u);
      c.fillStyle = '#7a2f35';
      c.fill();
      inkLine(g, 2.2);
      break;
    }
    case 'yawn': {
      const h = 3 + 11 * o;
      ell(c, mx, my + 4 * u, (5 + 3 * o) * u, h * u);
      c.fillStyle = '#7a2f35';
      c.fill();
      inkLine(g, 2.2);
      if (o > 0.4) tongue(mx, my + (4 + h * 0.5) * u, 4 * u, 3 * u);
      break;
    }
    case 'wail': {
      // A wide open mouth with the corners pulled down, bigger and smaller with each sob.
      const w = 11 * u;
      const h = (9 + 8 * o) * u;
      c.beginPath();
      c.moveTo(mx - w, my + 7 * u);
      c.quadraticCurveTo(mx, my - 9 * u, mx + w, my + 7 * u);
      c.quadraticCurveTo(mx + w * 0.7, my + h + 3 * u, mx, my + h + 3 * u);
      c.quadraticCurveTo(mx - w * 0.7, my + h + 3 * u, mx - w, my + 7 * u);
      c.closePath();
      c.fillStyle = '#7a2f35';
      c.fill();
      inkLine(g, 2.4);
      tongue(mx, my + h - 1 * u, 5.5 * u, 3.2 * u);
      break;
    }
    case 'grit': {
      // Teeth gritted: a white bar with tooth lines.
      c.beginPath();
      c.roundRect(mx - 9 * u, my, 18 * u, 9 * u, 2.5 * u);
      c.fillStyle = '#ffffff';
      c.fill();
      inkLine(g, 2.4);
      c.beginPath();
      for (let i = 1; i < 4; i++) {
        c.moveTo(mx - 9 * u + i * 4.5 * u, my);
        c.lineTo(mx - 9 * u + i * 4.5 * u, my + 9 * u);
      }
      c.moveTo(mx - 9 * u, my + 4.5 * u);
      c.lineTo(mx + 9 * u, my + 4.5 * u);
      inkLine(g, 1.4);
      break;
    }
    case 'chatter': {
      // A zigzag of chattering teeth.
      c.beginPath();
      const n = 7;
      for (let i = 0; i <= n; i++) {
        const px = mx - 10 * u + (i / n) * 20 * u;
        const py = my + 4 * u + (i % 2 === 0 ? -3 : 3) * u;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      inkLine(g, 2.8);
      break;
    }
    case 'squiggle': {
      c.beginPath();
      const amp = (2 + 1.5 * o) * u;
      for (let i = 0; i <= 16; i++) {
        const px = mx - 9 * u + (i / 16) * 18 * u;
        const py = my + 3 * u + Math.sin(i * 0.9 + t * 8) * amp;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      inkLine(g, 2.4);
      break;
    }
    case 'pant': {
      // Open, with a long tongue hanging out.
      const h = (6 + 5 * o) * u;
      c.beginPath();
      c.moveTo(mx - 8 * u, my + 1 * u);
      c.quadraticCurveTo(mx, my + h * 2.1, mx + 8 * u, my + 1 * u);
      c.closePath();
      c.fillStyle = '#7a2f35';
      c.fill();
      inkLine(g, 2.2);
      c.beginPath();
      c.roundRect(mx - 3.5 * u, my + 3 * u, 7 * u, h * 1.4 + 3 * u, 3.5 * u);
      c.fillStyle = '#f08a96';
      c.fill();
      inkLine(g, 1.8);
      break;
    }
    case 'slack': {
      // Hanging open, off to one side, with the tongue lolling out of the corner.
      const h = (3 + 5 * o) * u;
      ell(c, mx, my + 5 * u, 5 * u, h);
      c.fillStyle = '#7a2f35';
      c.fill();
      inkLine(g, 2.2);
      c.beginPath();
      c.roundRect(mx + 1 * u, my + 6 * u, 6 * u, h + 4 * u, 3 * u);
      c.fillStyle = '#f08a96';
      c.fill();
      inkLine(g, 1.8);
      break;
    }
    case 'therm':
      // The mouth closes round a thermometer (drawn with the extras).
      c.beginPath();
      c.moveTo(mx - 6 * u, my + 3 * u);
      c.lineTo(mx + 3 * u, my + 3 * u);
      inkLine(g);
      break;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Arms

function handTarget(g: G, to: HandTo, side: number): [number, number] {
  const { cx, cy, rx, ry, faceX, eyeY, er, gap, u } = g;
  const my = g.my ?? eyeY;
  switch (to) {
    case 'belly':
      return [cx - side * rx * 0.2, cy + ry * 0.42];
    case 'tummy':
      return [cx + side * rx * 0.12, cy + ry * 0.4];
    case 'mouth':
      return [faceX + side * 4 * u, my + 6 * u];
    case 'cheek':
      return [faceX + side * (gap + 15 * u), eyeY + er * 1.5];
    case 'eyes':
      return [faceX + side * gap * 0.95, eyeY + er * 0.9];
    case 'head':
      // Both hands clamped over the top of its head.
      return [cx + side * rx * 0.34, cy - ry * 0.98];
    case 'carry':
      // Holding a thing up in front of its chin, a hand each side of it (the game draws the thing there).
      return [faceX + side * 15 * u, my];
  }
}

function drawArms(g: G): void {
  const { c, l, u, cx, cy, rx, ry, rig } = g;
  const L = 17 * u;
  for (const side of [-1, 1]) {
    const arm = side === -1 ? rig.armL : rig.armR;
    const sx = cx + side * rx * 0.9;
    const sy = cy + ry * 0.15;
    let hx = sx + side * Math.sin(arm.a) * L;
    let hy = sy + Math.cos(arm.a) * L;
    if (arm.to) {
      [hx, hy] = handTarget(g, arm.to, side);
      const d = Math.hypot(hx - sx, hy - sy);
      const max = L * 2.6;
      if (d > max) {
        hx = sx + ((hx - sx) * max) / d;
        hy = sy + ((hy - sy) * max) / d;
      }
    }
    c.beginPath();
    c.moveTo(sx, sy);
    c.lineTo(hx, hy);
    c.lineWidth = 13 * u;
    c.strokeStyle = g.line;
    c.stroke();
    c.lineWidth = 9.5 * u;
    c.strokeStyle = l.body;
    c.stroke();
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Extras: the printed marks that carry each state

function drop(g: G, x: number, y: number, s: number, alpha = 1): void {
  const { c, u } = g;
  c.save();
  c.globalAlpha = alpha;
  c.beginPath();
  c.moveTo(x, y - 8 * s * u);
  c.quadraticCurveTo(x + 6 * s * u, y + 1 * s * u, x, y + 4 * s * u);
  c.quadraticCurveTo(x - 6 * s * u, y + 1 * s * u, x, y - 8 * s * u);
  c.fillStyle = '#dff0fb';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 1.7 * u;
  c.stroke();
  c.restore();
}

function zShape(g: G, x: number, y: number, s: number): void {
  const { c, u } = g;
  c.beginPath();
  c.moveTo(x - s * u, y - s * u);
  c.lineTo(x + s * u, y - s * u);
  c.lineTo(x - s * u, y + s * u);
  c.lineTo(x + s * u, y + s * u);
  inkLine(g, 3.2);
}

function bang(g: G, x: number, y: number, s: number): void {
  const { c, u } = g;
  c.beginPath();
  c.moveTo(x, y - 12 * s * u);
  c.lineTo(x, y + 3 * s * u);
  inkLine(g, 5.5 * s);
  ell(c, x, y + 10 * s * u, 3.2 * s * u, 3.2 * s * u);
  c.fillStyle = INK;
  c.fill();
}

function burst(g: G, x: number, y: number, r: number, spikes: number, fill = '#ffffff'): void {
  const { c, u } = g;
  c.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const rr = (i % 2 === 0 ? r : r * 0.5) * u;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 2 * u;
  c.stroke();
}

function snowflake(g: G, x: number, y: number, r: number): void {
  const { c, u } = g;
  c.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    c.moveTo(x - Math.cos(a) * r * u, y - Math.sin(a) * r * u);
    c.lineTo(x + Math.cos(a) * r * u, y + Math.sin(a) * r * u);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bx = x + Math.cos(a) * r * 0.62 * u;
    const by = y + Math.sin(a) * r * 0.62 * u;
    c.moveTo(bx, by);
    c.lineTo(bx + Math.cos(a + 0.9) * r * 0.32 * u, by + Math.sin(a + 0.9) * r * 0.32 * u);
    c.moveTo(bx, by);
    c.lineTo(bx + Math.cos(a - 0.9) * r * 0.32 * u, by + Math.sin(a - 0.9) * r * 0.32 * u);
  }
  inkLine(g, 2.2);
}

function food(g: G, x: number, y: number, bite: number): void {
  // A round fruit with a stem and a leaf, bitten away as it goes.
  const { c, u } = g;
  const r = 11 * u * (1 - 0.5 * bite);
  c.save();
  c.translate(x, y);
  ell(c, 0, 0, r, r * 0.95);
  c.fillStyle = '#f4d58a';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 2 * u;
  c.stroke();
  if (bite > 0.15) {
    // A bite taken out of the far side.
    c.fillStyle = 'rgba(0,0,0,0)';
    c.save();
    c.globalCompositeOperation = 'destination-out';
    ell(c, r * 0.85, -r * 0.2, r * 0.5, r * 0.5);
    c.fill();
    c.restore();
  }
  c.beginPath();
  c.moveTo(0, -r * 0.9);
  c.lineTo(1 * u, -r * 1.6);
  c.strokeStyle = INK;
  c.lineWidth = 2 * u;
  c.stroke();
  c.restore();
}

function drawExtras(g: G, pose: PuppetPose): void {
  const { c, u, cx, cy, rx, ry, f, t, faceX, eyeY, er, lift } = g;
  const top = cy - ry - 24 * u;
  c.save();
  if (pose.action === 'jumping') {
    // Motion lines under it while it is in the air.
    if (lift > 6) {
      c.beginPath();
      for (let i = -1; i <= 1; i++) {
        c.moveTo(cx + i * rx * 0.45, -lift + 14 * u);
        c.lineTo(cx + i * rx * 0.45, -lift + 14 * u + 14 * u);
      }
      inkLine(g, 2.6);
    }
    // Little stars either side at the top of the jump.
    const p = pose.progress ?? (t * 1.35) % 1;
    if (p > 0.35 && p < 0.65) {
      burst(g, cx - rx - 14 * u, cy - ry * 0.4, 7, 4, '#fff4c2');
      burst(g, cx + rx + 14 * u, cy - ry * 0.7, 6, 4, '#fff4c2');
    }
    c.restore();
    return;
  }
  if (pose.action === 'eating') {
    const bite = ((t * 0.18) % 1) * 0.9;
    const mx = faceX + f * 6 * u;
    food(g, mx + f * 8 * u, (g.my ?? eyeY) + 10 * u, bite);
    // Crumbs fly out.
    c.fillStyle = '#d9b268';
    for (let i = 0; i < 3; i++) {
      const k = (t * 2.2 + i / 3) % 1;
      ell(c, mx + f * (14 + k * 16) * u, (g.my ?? eyeY) + (6 + k * 18 + i * 3) * u, 2.2 * u, 2.2 * u);
      c.globalAlpha = 1 - k;
      c.fill();
    }
    c.globalAlpha = 1;
    c.restore();
    return;
  }
  switch (pose.state) {
    case 'content':
      break;
    case 'hungry': {
      // Rumbling lines by its tummy and a thought of food.
      c.beginPath();
      const wob = Math.sin(t * 14) * 2;
      for (let i = 0; i < 3; i++) {
        const gx = cx - f * (rx + 9 * u + i * 8 * u);
        const gy = cy + ry * 0.35 + (i - 1) * 10 * u;
        c.moveTo(gx, gy - 4 * u + wob);
        c.quadraticCurveTo(gx - f * 6 * u, gy - wob, gx, gy + 4 * u - wob);
      }
      inkLine(g, 2.4);
      // Thought cloud.
      const tx = cx + f * (rx * 0.55 + 22 * u);
      const ty = top - 8 * u;
      for (const [dx, dy, r] of [
        [-16, 34, 3.2],
        [-10, 24, 4.5],
      ] as const) {
        ell(c, tx + f * dx * u, ty + dy * u, r * u, r * u);
        c.fillStyle = '#ffffff';
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 1.8 * u;
        c.stroke();
      }
      c.beginPath();
      c.ellipse(tx, ty, 17 * u, 14 * u, 0, 0, Math.PI * 2);
      c.fillStyle = '#ffffff';
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 2 * u;
      c.stroke();
      food(g, tx, ty + 1 * u, 0);
      break;
    }
    case 'tired':
      break;
    case 'asleep': {
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.55 + i / 3) % 1;
        c.globalAlpha = Math.sin(k * Math.PI);
        zShape(g, cx + f * rx * 0.5 + 18 * u * k, cy - ry - 6 * u - 44 * u * k, (4 + 5 * k));
      }
      c.globalAlpha = 1;
      break;
    }
    case 'bored': {
      // "..." over its head, one dot after another.
      const n = Math.floor((t * 1.6) % 4);
      for (let i = 0; i < 3; i++) {
        ell(c, cx + (i - 1) * 11 * u, top - 4 * u, 3.4 * u, 3.4 * u);
        if (i < n) {
          c.fillStyle = INK;
          c.fill();
        } else {
          c.strokeStyle = INK;
          c.lineWidth = 1.8 * u;
          c.stroke();
        }
      }
      break;
    }
    case 'lonely': {
      // A slow tear and an empty heart outline over its head.
      const k = (t * 0.5) % 1;
      drop(g, faceX + (g.gap + 4 * u) * (f === 1 ? 1 : -1), eyeY + er * 1.4 + k * 22 * u, 0.8, 1 - k * 0.6);
      const hx = cx + f * rx * 0.2;
      const hy = top - 2 * u + Math.sin(t * 1.5) * 2 * u;
      c.beginPath();
      c.moveTo(hx, hy + 9 * u);
      c.bezierCurveTo(hx - 20 * u, hy - 3 * u, hx - 9 * u, hy - 15 * u, hx, hy - 6 * u);
      c.bezierCurveTo(hx + 9 * u, hy - 15 * u, hx + 20 * u, hy - 3 * u, hx, hy + 9 * u);
      c.strokeStyle = INK;
      c.lineWidth = 2.4 * u;
      c.stroke();
      break;
    }
    case 'upset': {
      // Tears streaming from both eyes.
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const k = (t * 1.8 + i / 3 + (side > 0 ? 0.17 : 0)) % 1;
          drop(g, faceX + side * (g.gap + 5 * u), eyeY + er * 1.3 + k * 34 * u, 0.85, 1 - k * 0.8);
        }
      }
      break;
    }
    case 'angry': {
      // Steam puffs from each side of its head, and a cross-popped "anger" mark.
      c.fillStyle = '#ffffff';
      c.strokeStyle = INK;
      c.lineWidth = 1.8 * u;
      for (let i = 0; i < 2; i++) {
        const k = (t * 0.9 + i / 2) % 1;
        c.globalAlpha = 1 - k;
        for (const side of [-1, 1]) {
          ell(c, cx + side * (rx * 0.55 + k * 16 * u), cy - ry - 6 * u - k * 30 * u, (6 + k * 6) * u, (5 + k * 5) * u);
          c.fill();
          c.stroke();
        }
      }
      c.globalAlpha = 1;
      const ax = cx + f * (rx * 0.62);
      const ay = cy - ry * 0.95;
      const wob = 1 + Math.sin(t * 12) * 0.08;
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(ax + s * 3 * u * wob, ay - 10 * u * wob);
        c.quadraticCurveTo(ax + s * 3 * u * wob, ay - 3 * u, ax + s * 10 * u * wob, ay - 3 * u);
        c.moveTo(ax + s * 3 * u * wob, ay + 10 * u * wob);
        c.quadraticCurveTo(ax + s * 3 * u * wob, ay + 3 * u, ax + s * 10 * u * wob, ay + 3 * u);
      }
      inkLine(g, 3);
      break;
    }
    case 'sore': {
      // A bandage on its back and a spiky pain burst beside it.
      const bx = cx - f * rx * 0.55;
      const by = cy + ry * 0.12;
      c.save();
      c.translate(bx, by);
      c.rotate(-0.5 * f);
      c.beginPath();
      c.roundRect(-16 * u, -6 * u, 32 * u, 12 * u, 4 * u);
      c.fillStyle = '#f2d7a9';
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 2 * u;
      c.stroke();
      c.fillStyle = '#e0bb88';
      c.fillRect(-5 * u, -6 * u, 10 * u, 12 * u);
      c.strokeRect(-5 * u, -6 * u, 10 * u, 12 * u);
      c.restore();
      if (Math.sin(t * 9) > -0.4) burst(g, cx - f * (rx + 12 * u), cy - ry * 0.25, 11, 6, '#fff4c2');
      break;
    }
    case 'scared': {
      bang(g, cx + f * 6 * u, top - 2 * u, 1.1);
      // Shake lines at its sides.
      c.beginPath();
      for (const side of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const sx = cx + side * (rx + 8 * u + i * 6 * u);
          c.moveTo(sx, cy - 12 * u + i * 8 * u);
          c.lineTo(sx + side * 4 * u, cy - 4 * u + i * 8 * u);
        }
      }
      inkLine(g, 2.2);
      break;
    }
    case 'hot': {
      // Sweat flying off and heat rising in wavy lines.
      for (let i = 0; i < 3; i++) {
        const k = (t * 1.1 + i / 3) % 1;
        const side = i % 2 === 0 ? 1 : -1;
        drop(g, cx + side * (rx * 0.5 + k * 38 * u), cy - ry * 0.85 - Math.sin(k * Math.PI) * 24 * u + k * 22 * u, 1, 1 - k * 0.5);
      }
      c.beginPath();
      for (let i = -1; i <= 1; i++) {
        const base = top - 2 * u - ((t * 14) % 14) * 0.2;
        for (let j = 0; j <= 10; j++) {
          const px = cx + i * 17 * u + Math.sin(j * 0.9 + t * 4 + i) * 3.5 * u;
          const py = base - j * 2.4 * u;
          if (j === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
      }
      inkLine(g, 2.2);
      break;
    }
    case 'cold': {
      snowflake(g, cx + f * rx * 0.7, top - 4 * u + Math.sin(t * 2) * 2 * u, 11);
      snowflake(g, cx - f * rx * 0.55, top + 10 * u + Math.sin(t * 2 + 2) * 2 * u, 6);
      // Shiver marks beside it.
      c.beginPath();
      for (const side of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const sx = cx + side * (rx + 7 * u + i * 6 * u);
          c.moveTo(sx, cy - 10 * u + i * 9 * u);
          c.quadraticCurveTo(sx + side * 4 * u, cy - 5 * u + i * 9 * u, sx, cy + i * 9 * u);
        }
      }
      inkLine(g, 2.2);
      break;
    }
    case 'feverish': {
      // A thermometer from its mouth, and a drop of sweat on its brow.
      const mx = faceX - 1 * u;
      const my = (g.my ?? eyeY) + 3 * u;
      c.save();
      c.translate(mx, my);
      c.rotate(0.55 * f);
      c.beginPath();
      c.roundRect(f > 0 ? 0 : -34 * u, -3.4 * u, 34 * u, 6.8 * u, 3.4 * u);
      c.fillStyle = '#ffffff';
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 2 * u;
      c.stroke();
      // The bar inside, tall, and the bulb at the end.
      const sx = f > 0 ? 3 * u : -31 * u;
      c.fillStyle = INK;
      c.fillRect(f > 0 ? sx : sx, -1.4 * u, 26 * u, 2.8 * u);
      ell(c, f > 0 ? 34 * u : -34 * u, 0, 5 * u, 5 * u);
      c.fillStyle = INK;
      c.fill();
      c.restore();
      const k = (t * 0.7) % 1;
      drop(g, cx - f * rx * 0.5, cy - ry * 0.55 + k * 18 * u, 0.9, 1 - k * 0.6);
      break;
    }
    case 'stupor': {
      // An empty bowl outline over its head (nothing in it), and a long drip of drool from its mouth.
      bowl(g, cx + f * rx * 0.1, top - 8 * u, 15);
      const k = (t * 0.45) % 1;
      drop(g, faceX + f * 7 * u, (g.my ?? eyeY) + 16 * u + k * 26 * u, 0.7, 1 - k * 0.5);
      break;
    }
    case 'languor': {
      // Down chevrons sinking slowly over its head.
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.4 + i / 3) % 1;
        c.globalAlpha = Math.sin(k * Math.PI);
        chevron(g, cx + (i - 1) * 4 * u + f * rx * 0.1, top - 24 * u + k * 30 * u, 9);
      }
      c.globalAlpha = 1;
      break;
    }
    case 'depression': {
      // A rain cloud over its head with rain falling out of it.
      rainCloud(g, cx + f * rx * 0.1, top - 10 * u, 1);
      break;
    }
    case 'handicapped': {
      // A white cast round the foot held up, and a crutch under the arm on the far side.
      const side = f === 1 ? 1 : -1;
      const fx = cx + side * (rx * 0.78);
      const fy = -6 * u - lift * 0.9;
      c.beginPath();
      c.roundRect(fx - 12 * u, fy - 14 * u, 24 * u, 18 * u, 5 * u);
      c.fillStyle = '#ffffff';
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 2 * u;
      c.stroke();
      c.beginPath();
      c.moveTo(fx - 12 * u, fy - 8 * u);
      c.lineTo(fx + 12 * u, fy - 8 * u);
      c.moveTo(fx - 12 * u, fy - 2 * u);
      c.lineTo(fx + 12 * u, fy - 2 * u);
      inkLine(g, 1.4);
      // The crutch: a long stick from under the arm to the floor, with a crossbar and a foot.
      const kx = cx - side * (rx * 0.95);
      const ky = cy + ry * 0.2;
      c.beginPath();
      c.moveTo(kx - side * 5 * u, ky - 3 * u);
      c.lineTo(kx - side * 5 * u + side * 2 * u, ky + 4 * u);
      c.lineTo(kx - side * 9 * u, -2 * u);
      c.lineWidth = 6.5 * u;
      c.strokeStyle = INK;
      c.stroke();
      c.lineWidth = 3 * u;
      c.strokeStyle = '#d9b268';
      c.stroke();
      c.beginPath();
      c.moveTo(kx - side * 13 * u, ky - 4 * u);
      c.lineTo(kx - side * 1 * u, ky - 4 * u);
      c.lineWidth = 7 * u;
      c.strokeStyle = INK;
      c.stroke();
      c.lineWidth = 3.4 * u;
      c.strokeStyle = '#d9b268';
      c.stroke();
      break;
    }
    case 'trauma': {
      // A jagged bolt over its head, and shake lines at its sides.
      bolt(g, cx + f * rx * 0.05, top - 6 * u, 1);
      c.beginPath();
      for (const side of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const sx = cx + side * (rx + 8 * u + i * 6 * u);
          c.moveTo(sx, cy - 10 * u + i * 8 * u);
          c.lineTo(sx + side * 4 * u, cy - 2 * u + i * 8 * u);
        }
      }
      inkLine(g, 2.2);
      break;
    }
  }
  // A "?" bobbing over its head while it works a word out.
  if (pose.wondering) {
    c.font = `800 ${Math.round(30 * u)}px system-ui, sans-serif`;
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.fillText('?', cx + f * rx * 0.55, top - 4 * u - Math.sin(t * 4) * 4 * u);
  }
  // The impact of a swat, where the swinging hand lands.
  if (pose.action === 'swatting') {
    const p = pose.progress ?? (t * 0.9) % 1;
    if (p > 0.4 && p < 0.8) burst(g, cx + f * (rx + 26 * u), cy + ry * 0.1, 9, 5, '#fff4c2');
  }
  c.restore();
}

// ---------------------------------------------------------------------------------------------------------------------
// More printed marks, for the low states

function bowl(g: G, x: number, y: number, r: number): void {
  // An empty bowl: a half moon outline with nothing in it, and a rim.
  const { c, u } = g;
  c.beginPath();
  c.moveTo(x - r * u, y - 2 * u);
  c.quadraticCurveTo(x - r * u * 0.9, y + r * u * 0.95, x, y + r * u * 0.95);
  c.quadraticCurveTo(x + r * u * 0.9, y + r * u * 0.95, x + r * u, y - 2 * u);
  c.closePath();
  c.fillStyle = '#ffffff';
  c.fill();
  inkLine(g, 2.2);
  c.beginPath();
  c.moveTo(x - r * u - 2 * u, y - 2 * u);
  c.lineTo(x + r * u + 2 * u, y - 2 * u);
  inkLine(g, 2.6);
}

function chevron(g: G, x: number, y: number, s: number): void {
  const { c, u } = g;
  c.beginPath();
  c.moveTo(x - s * u, y - s * 0.5 * u);
  c.lineTo(x, y + s * 0.5 * u);
  c.lineTo(x + s * u, y - s * 0.5 * u);
  inkLine(g, 3.4);
}

function rainCloud(g: G, x: number, y: number, s: number): void {
  const { c, u, t } = g;
  const puffs: [number, number, number][] = [
    [-14, 2, 9],
    [-4, -6, 11],
    [8, -4, 10],
    [16, 3, 8],
  ];
  c.lineWidth = 4.6 * u * s;
  c.strokeStyle = INK;
  for (const [px, py, r] of puffs) {
    ell(c, x + px * u * s, y + py * u * s, r * u * s, r * u * s);
    c.stroke();
  }
  c.fillStyle = '#ffffff';
  for (const [px, py, r] of puffs) {
    ell(c, x + px * u * s, y + py * u * s, r * u * s, r * u * s);
    c.fill();
  }
  c.beginPath();
  c.roundRect(x - 20 * u * s, y + 1 * u * s, 42 * u * s, 10 * u * s, 5 * u * s);
  c.fillStyle = '#ffffff';
  c.fill();
  // Rain: short slanted lines falling and fading.
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.9 + i / 4) % 1;
    const rx2 = x - 14 * u * s + i * 9 * u * s - k * 3 * u;
    const ry2 = y + 14 * u * s + k * 22 * u;
    c.moveTo(rx2, ry2);
    c.lineTo(rx2 - 2 * u, ry2 + 6 * u);
  }
  inkLine(g, 2.2);
}

function bolt(g: G, x: number, y: number, s: number): void {
  const { c, u } = g;
  c.beginPath();
  c.moveTo(x + 4 * u * s, y - 18 * u * s);
  c.lineTo(x - 7 * u * s, y - 2 * u * s);
  c.lineTo(x - 1 * u * s, y - 2 * u * s);
  c.lineTo(x - 6 * u * s, y + 14 * u * s);
  c.lineTo(x + 8 * u * s, y - 5 * u * s);
  c.lineTo(x + 2 * u * s, y - 5 * u * s);
  c.closePath();
  c.fillStyle = '#fff4c2';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 2.2 * u;
  c.stroke();
}

/**
 * A small printed mark for a state, for a card or a list (C1b): the same shape the critter wears, drawn at a size of
 * about `size` pixels, centred on (x, y). Every state has its own, so a card reads without colour. Drawn in ink on a
 * white or pale ground.
 */
export function drawStateMark(ctx: CanvasRenderingContext2D, state: PuppetState | 'content', x: number, y: number, size: number, time = 0): void {
  const u = size / 26;
  const g = { c: ctx, u, t: time, line: INK } as unknown as G;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  switch (state) {
    case 'content':
      ctx.beginPath();
      ctx.arc(x, y - 1 * u, 11 * u, 0, Math.PI * 2);
      inkLine(g, 2.2);
      ctx.beginPath();
      ctx.arc(x, y + 1 * u, 6 * u, 0.15 * Math.PI, 0.85 * Math.PI);
      inkLine(g, 2.2);
      ell(ctx, x - 4 * u, y - 5 * u, 1.6 * u, 1.9 * u);
      ctx.fillStyle = INK;
      ctx.fill();
      ell(ctx, x + 4 * u, y - 5 * u, 1.6 * u, 1.9 * u);
      ctx.fill();
      break;
    case 'hungry':
      food(g, x, y + 2 * u, 0);
      break;
    case 'tired':
      zShape(g, x - 3 * u, y + 4 * u, 5);
      zShape(g, x + 6 * u, y - 6 * u, 3.4);
      break;
    case 'asleep':
      zShape(g, x - 6 * u, y + 5 * u, 3.6);
      zShape(g, x + 1 * u, y - 1 * u, 5);
      zShape(g, x + 8 * u, y - 8 * u, 3);
      break;
    case 'bored':
      for (let i = 0; i < 3; i++) {
        ell(ctx, x + (i - 1) * 8 * u, y, 3 * u, 3 * u);
        if (i < 2) {
          ctx.fillStyle = INK;
          ctx.fill();
        } else {
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.8 * u;
          ctx.stroke();
        }
      }
      break;
    case 'lonely':
      ctx.beginPath();
      ctx.moveTo(x, y + 9 * u);
      ctx.bezierCurveTo(x - 20 * u, y - 3 * u, x - 9 * u, y - 15 * u, x, y - 6 * u);
      ctx.bezierCurveTo(x + 9 * u, y - 15 * u, x + 20 * u, y - 3 * u, x, y + 9 * u);
      inkLine(g, 2.4);
      break;
    case 'upset':
      drop(g, x - 5 * u, y - 1 * u, 1.5);
      drop(g, x + 7 * u, y + 5 * u, 1);
      break;
    case 'angry':
      ctx.beginPath();
      for (const s of [-1, 1]) {
        ctx.moveTo(x + s * 3 * u, y - 10 * u);
        ctx.quadraticCurveTo(x + s * 3 * u, y - 3 * u, x + s * 10 * u, y - 3 * u);
        ctx.moveTo(x + s * 3 * u, y + 10 * u);
        ctx.quadraticCurveTo(x + s * 3 * u, y + 3 * u, x + s * 10 * u, y + 3 * u);
      }
      inkLine(g, 3);
      break;
    case 'sore':
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.5);
      ctx.beginPath();
      ctx.roundRect(-13 * u, -5 * u, 26 * u, 10 * u, 4 * u);
      ctx.fillStyle = '#f2d7a9';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2 * u;
      ctx.stroke();
      ctx.fillStyle = '#e0bb88';
      ctx.fillRect(-4 * u, -5 * u, 8 * u, 10 * u);
      ctx.strokeRect(-4 * u, -5 * u, 8 * u, 10 * u);
      ctx.restore();
      break;
    case 'scared':
      bang(g, x, y - 1 * u, 0.9);
      break;
    case 'hot':
      ctx.beginPath();
      for (let i = -1; i <= 1; i++)
        for (let j = 0; j <= 8; j++) {
          const px = x + i * 8 * u + Math.sin(j * 0.9 + i) * 2.5 * u;
          const py = y + 10 * u - j * 2.4 * u;
          if (j === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      inkLine(g, 2.2);
      break;
    case 'cold':
      snowflake(g, x, y, 11);
      break;
    case 'feverish':
      ctx.beginPath();
      ctx.roundRect(x - 13 * u, y - 3 * u, 22 * u, 6 * u, 3 * u);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2 * u;
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.fillRect(x - 10 * u, y - 1.2 * u, 14 * u, 2.4 * u);
      ell(ctx, x + 12 * u, y, 4.4 * u, 4.4 * u);
      ctx.fill();
      break;
    case 'stupor':
      bowl(g, x, y - 3 * u, 11);
      break;
    case 'languor':
      for (let i = 0; i < 2; i++) chevron(g, x, y - 6 * u + i * 9 * u, 8);
      break;
    case 'depression':
      rainCloud(g, x, y - 4 * u, 0.85);
      break;
    case 'handicapped':
      // A crutch.
      ctx.beginPath();
      ctx.moveTo(x - 3 * u, y - 10 * u);
      ctx.lineTo(x + 3 * u, y + 11 * u);
      ctx.lineWidth = 6 * u;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 2.8 * u;
      ctx.strokeStyle = '#d9b268';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 9 * u, y - 8 * u);
      ctx.lineTo(x + 4 * u, y - 8 * u);
      ctx.lineWidth = 6 * u;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 2.8 * u;
      ctx.strokeStyle = '#d9b268';
      ctx.stroke();
      break;
    case 'trauma':
      bolt(g, x, y, 0.85);
      break;
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------------------------------
// For the 3D critter (pass 3D, research/3d-prototype.md): the same rig, face and marks, so the two can't drift apart.
//
// The 3D critter is built from shapes (view3d/critter3d.ts) but takes every number of its pose from `rigFor`, has its
// face painted on by `drawFace`'s parts, and shows the printed marks on a card that faces the camera. Nothing here
// changes what the flat puppet draws.

export type PuppetRig = Rig;
export type PuppetArm = Arm;
export type PuppetHandTo = HandTo;

/** What a pose does to the body, the face and the arms, facing right (the 3D critter turns itself). */
export function puppetRig(pose: PuppetPose): PuppetRig {
  return rigFor(pose, 1);
}

/** Does a 3D eye show this pose's eye on that side (-1 its left as you look at it, 1 its right)? If not, it is painted. */
export function eyeIsSolid(rig: PuppetRig, side: number): boolean {
  return rig.eyes === 'open' || (rig.eyes === 'wince' && side !== 1);
}

function gFor(ctx: CanvasRenderingContext2D, look: PartsLook, pose: PuppetPose, rig: Rig, plain: boolean): G {
  const u = look.size;
  const R = 50 * u;
  // Plain: the body as it is at rest, its middle at the origin. The 3D critter squashes and lifts the body itself.
  const rx = plain ? R : R * rig.sx;
  const ry = plain ? R * look.roundness : R * look.roundness * rig.sy;
  const lift = plain ? 0 : rig.lift * u + (pose.lift ?? 0);
  const cy = plain ? 0 : -ry - lift;
  const er = 9.5 * look.eyeSize * u * rig.eyeScale;
  const g: G = { c: ctx, l: look, u, cx: 0, cy, rx, ry, f: 1, t: pose.time, rig, line: shade(look.body, -0.42), faceX: 0, eyeY: cy - ry * 0.08, er, gap: rx * 0.36, lift };
  g.my = g.eyeY + er * 1.7;
  return g;
}

/**
 * Paint the face for the 3D critter: brows, blush, the mouth, and any eye a 3D eye can't show (shut, screwed up, wide,
 * glazed, spiral). In puppet pixels with the middle of the body at the origin and y down, the face seen from the front.
 */
export function drawPuppetFace(ctx: CanvasRenderingContext2D, look: PartsLook, pose: PuppetPose): void {
  const rig = rigFor(pose, 1);
  const g = gFor(ctx, look, pose, rig, true);
  g.eyes3d = true;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawFace(g);
  ctx.restore();
}

/**
 * Draw only the printed marks of a pose (z's, tears, sparkles, the thought of food, a rain cloud), where the flat puppet
 * has them. In puppet pixels with the middle of its feet at the origin and y down.
 */
export function drawPuppetMarks(ctx: CanvasRenderingContext2D, look: PartsLook, pose: PuppetPose): void {
  const rig = rigFor(pose, 1);
  const g = gFor(ctx, look, pose, rig, false);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawExtras(g, pose);
  ctx.restore();
}

/** Does this pose have any printed marks at all? (So the 3D critter needn't redraw an empty card.) */
export function hasMarks(pose: PuppetPose): boolean {
  return pose.state !== 'content' || pose.action === 'jumping' || pose.action === 'eating' || pose.action === 'swatting' || !!pose.wondering;
}
