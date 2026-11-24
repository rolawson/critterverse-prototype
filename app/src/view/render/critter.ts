// The critter: what it is doing and feeling as a pose (`poseFor` is the bridge from the sim to the puppet), drawing it
// with the puppet (`view/puppet.ts`, C1b), the marks that show which is selected, its card (its name and its strongest
// feeling), and the sparkles where it died.
//
// Every state shows by shape, pose or motion (X2): no body tint, no red against green. The puppet draws the faces and the
// marks; this file only says which one fits.

import type { Critter, DriveName, SimState } from '../../core/index.ts';
import { CLASSES, COLD, DRIVES, HOT, TICK_HZ, VERBS, bodyTrait, feverish, letDownBy, strongestFeeling } from '../../core/index.ts';
import { drawPuppet, drawStateMark, puppetBox } from '../puppet.ts';
import type { PuppetAction, PuppetPose, PuppetState } from '../puppet.ts';
import { BED_TOP, FLOOR_Y, PLATFORM_TOP, TRAMPOLINE_TOP, ellipse, standPx, view } from './stage.ts';

/**
 * A critter's pose for this frame. `x`, `lift` and `stand` are where the stage puts it (a column, a hop, standing on the
 * bed or the platform); `puppet` is what it looks like. The position comes from here and not from the floor, so a critter
 * on a higher level is drawn where it is (R1).
 */
export interface PetPose {
  x: number;
  /** Pixels off the ground it hops (a step, a jump, a climb). */
  lift: number;
  /** Standing on top of something (the bed, the trampoline, the platform), this many pixels above the floor. */
  stand: number;
  /** What it looks like: the state it is in and what it is doing. `time` is filled in when it is drawn. */
  puppet: Omit<PuppetPose, 'time'>;
}

/** A feeling is shown on its face once it is this strong (0 to 1, as the thinking panel reads it). */
export const SHOW_FEELING_ABOVE = 0.5;

/** The face for each feeling. */
const FEELING_STATE: Record<DriveName, PuppetState> = {
  hunger: 'hungry',
  tiredness: 'tired',
  boredom: 'bored',
  loneliness: 'lonely',
  distress: 'upset',
  pain: 'sore',
  fear: 'scared',
};

/**
 * The look of each low state (twelfth pass). Anger is "angry" (it was a red body); depression is both boredom and
 * loneliness. None is a colour: each has its own face, body and printed mark in the puppet.
 */
const LOW_STATE: Record<DriveName, PuppetState> = {
  hunger: 'stupor',
  tiredness: 'languor',
  boredom: 'depression',
  loneliness: 'depression',
  distress: 'angry',
  pain: 'handicapped',
  fear: 'trauma',
};

/**
 * The state a critter is in, for its face and its card: asleep first, then the low state it is in (the deepest, the
 * first if they are level), then a fever (H2b), then hot or cold once it is past the comfortable band (H1: sweat and heat lines, or a
 * shiver and a snowflake), then the feeling it plainly has, or content.
 */
export function stateOf(s: SimState, me: Critter): PuppetState {
  const pet = me.pet;
  const acting = pet.phase === 'act' && pet.attention >= 0;
  if (pet.asleep || (acting && VERBS[pet.action] === 'sleep')) return 'asleep';
  let deepest = -1;
  for (let d = 0; d < DRIVES.length; d++) if ((pet.low?.[d] ?? 0) > 0 && (deepest < 0 || pet.low[d] > pet.low[deepest])) deepest = d;
  if (deepest >= 0) return LOW_STATE[DRIVES[deepest]];
  // (H2b: a fever shows ahead of hot or cold: swaying, spiral eyes, a thermometer.)
  if (feverish(me)) return 'feverish';
  const heat = bodyTrait(me);
  if (heat === HOT) return 'hot';
  if (heat === COLD) return 'cold';
  const f = strongestFeeling(s, me);
  return f && f.strength >= SHOW_FEELING_ABOVE ? FEELING_STATE[f.drive] : 'content';
}

/** The word a card shows for a state: the low state's own name ("stupor"), else how it feels ("hungry"). */
export function wordOf(me: Critter, state: PuppetState): string {
  for (let d = 0; d < DRIVES.length; d++) if (LOW_STATE[DRIVES[d]] === state && (me.pet.low?.[d] ?? 0) > 0) return me.genome.low.states[DRIVES[d]].name;
  return state === 'asleep' ? 'asleep' : state;
}

export function poseFor(s: SimState, petPx: number, time: number, listening: boolean, me: Critter = s.critters[0]): PetPose {
  const pet = me.pet;
  const verb = VERBS[pet.action];
  const acting = pet.phase === 'act' && pet.attention >= 0;
  const dur = Math.max(1, me.genome.body.actSeconds[verb] * TICK_HZ);
  const progress = Math.min(1, pet.phaseTicks / dur);
  const state = stateOf(s, me);
  const walking = pet.phase === 'approach' || (acting && (verb === 'come' || verb === 'leave'));
  const limping = (pet.low?.[DRIVES.indexOf('pain')] ?? 0) > 0;
  const out: PetPose = { x: petPx, lift: 0, stand: 0, puppet: { state, facing: pet.facing >= 0 ? 1 : -1 } };
  const pose = out.puppet;
  pose.listening = listening;

  // What it is doing.
  let action: PuppetAction | null = null;
  if (walking) action = 'walking';
  else if (acting) {
    switch (verb) {
      case 'jump':
        action = 'jumping';
        break;
      case 'eat':
        action = 'eating';
        break;
      case 'push':
        action = 'nuzzling';
        break;
      case 'hit':
        action = 'swatting';
        break;
      case 'rest':
        action = 'resting';
        break;
      case 'look':
        action = 'looking';
        break;
      case 'wake up':
        action = 'waking';
        break;
      case 'grab':
        action = 'grabbing';
        break;
      case 'throw':
        action = 'throwing';
        break;
      case 'climb':
      case 'descend':
        action = 'climbing';
        break;
      default:
        break;
    }
  }
  if (!action && pet.holding >= 0 && state !== 'asleep') action = 'carrying';
  pose.action = action;
  pose.progress = progress;

  if (walking) out.lift = Math.abs(Math.sin(time * 11)) * (limping ? 3 + 6 * Math.max(0, Math.sin(time * 5.5)) : 7);
  // Up on the floating platform it stands on top. Climbing up, it hops up there in an arc.
  // (R1: wherever it is up, as high as the sim says: the high shelf, the ladder, the stoop.)
  if (pet.perch >= 0) out.stand = PLATFORM_TOP;
  else if (pet.up > 0) out.stand = standPx(me);
  else if (acting && verb === 'climb') {
    const up = Math.min(1, progress * 2);
    out.stand = PLATFORM_TOP * up;
    out.lift = Math.sin(up * Math.PI) * 40;
  }
  if (acting && verb === 'jump') {
    // On the bed or the trampoline it stands on top and bounces higher; the trampoline most of all.
    const on = CLASSES[pet.attention];
    const thing = s.objects.find((o) => o.cls === pet.attention && o.present);
    const onTop = (on === 'bed' || on === 'trampoline') && !!thing && Math.abs(thing.x - pet.x) < 1 && pet.perch < 0;
    const height = onTop ? (on === 'trampoline' ? 170 : 120) : pet.perch >= 0 ? 60 : 95;
    if (onTop) out.stand = on === 'trampoline' ? TRAMPOLINE_TOP : BED_TOP;
    out.lift = Math.sin(progress * Math.PI) * height;
  }
  if (acting && verb === 'look') out.x += pet.facing * 10 * Math.sin(progress * Math.PI);
  if (acting && (verb === 'push' || verb === 'hit')) out.x += pet.facing * Math.sin(progress * Math.PI) * (verb === 'hit' ? 20 : 12);
  // (The puppet is lifted by `lift`, which the stage works out, never twice. Its own shivers cover the scared faces.)
  pose.lift = out.lift;

  // Called by the button or by its name: it turns to face you for a moment.
  const sinceCalled = pet.calledAt >= 0 ? (s.tick - pet.calledAt) / TICK_HZ : Infinity;
  if (state !== 'asleep' && (sinceCalled < 1.6 || me.brain.called > 0.35 || me.brain.selected > 0.35)) {
    pose.front = true;
    pose.listening = true;
  }
  // Speaking opens its mouth.
  if (pet.said.tick >= 0 && s.tick - pet.said.tick < 1.2 * TICK_HZ && pet.said.text) pose.talking = true;
  // Working a word out: a question mark. Torn about one it heard (pass 15): it holds still and tilts its head, ears up and
  // eyes wide, easing into the tilt and out of it.
  const pending = me.lang.pending;
  pose.wondering = pending.guessing && pending.texts.length > 0 && s.tick <= pending.until;
  const tiltLeft = (pet.tiltUntil - s.tick) / TICK_HZ;
  if (tiltLeft > 0 && !pet.asleep) {
    const span = Math.max(0.1, me.genome.lang.tiltSec);
    const into = Math.min(1, (span - tiltLeft) / 0.25, tiltLeft / 0.25);
    pose.tilt = -pet.facing * 0.26 * Math.max(0, into);
    pose.wondering = true;
  }
  // Let down by what it is looking at (the empty bowl, the empty urn, the plant out of flower), or just scolded: a frown.
  pose.letDown = letDownBy(s, me) !== null || Math.max(me.chem.punishment, me.chem.fallLesson) * 3 > 0.25;
  return out;
}

/** Is it asleep, for the z's and the closed eyes the speech bubble should not hide? */
function isAsleep(pose: PetPose): boolean {
  return pose.puppet.state === 'asleep';
}

/**
 * Draw one critter with the puppet, and what goes over it: hearts after a pat, a scribble after a scolding, the speech
 * bubble. (`time` is seconds, for the motion; the card and the selected ring are drawn by `draw`.)
 */
export function drawPet(ctx: CanvasRenderingContext2D, s: SimState, pose: PetPose, time: number, me: Critter = s.critters[0]): void {
  const look = me.genome.look;
  const baseY = FLOOR_Y + 8;
  const cx = pose.x;
  const bubbleUp = me.pet.said.text !== '' && me.pet.said.tick >= 0 && (s.tick - me.pet.said.tick) / TICK_HZ < 2.6;
  // (The question mark gives way to the speech bubble, and the sleeper has none.)
  const puppet: PuppetPose = { ...pose.puppet, time, wondering: !!pose.puppet.wondering && !bubbleUp && !isAsleep(pose) };
  drawPuppet(ctx, look, puppet, cx, baseY, 1);
  const box = puppetBox(look, puppet);
  // The top of its head and ears, in stage pixels.
  const topY = baseY - box.top;

  // Hearts after a pat, a scribble after a scolding.
  const sincePat = (s.tick - me.pet.lastPattedAt) / TICK_HZ;
  if (me.pet.lastPattedAt >= 0 && sincePat >= 0 && sincePat < 1.4) {
    ctx.font = '26px system-ui, sans-serif';
    ctx.globalAlpha = 1 - sincePat / 1.4;
    ctx.fillStyle = '#e2523f';
    ctx.fillText('♥', cx - 34, topY + 6 - sincePat * 30);
    ctx.fillText('♥', cx + 18, topY - 6 - sincePat * 38);
    ctx.globalAlpha = 1;
  }
  const sinceScold = (s.tick - me.pet.lastScoldedAt) / TICK_HZ;
  if (me.pet.lastScoldedAt >= 0 && sinceScold >= 0 && sinceScold < 1.2) {
    ctx.globalAlpha = 1 - sinceScold / 1.2;
    ctx.strokeStyle = '#3a2a22';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const sx = cx - 26 + i * 16;
      ctx.moveTo(sx, topY + 6);
      ctx.lineTo(sx + 6, topY - 10 - (i % 2) * 6);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Speech bubble.
  const sinceSaid = (s.tick - me.pet.said.tick) / TICK_HZ;
  if (me.pet.said.text && me.pet.said.tick >= 0 && sinceSaid >= 0 && sinceSaid < 2.6) {
    const text = me.pet.said.text;
    // A cry (or the word it has for one) gets its own look, so it reads as a reaction, not as talk: bold italic.
    const cry = me.pet.lastYelp.kind >= 0 && me.pet.lastYelp.tick === me.pet.said.tick ? me.pet.lastYelp.kind : -1;
    ctx.font = cry >= 0 ? 'italic 800 26px system-ui, sans-serif' : '700 24px system-ui, sans-serif';
    const w = ctx.measureText(text).width + 30;
    const bx = Math.min(view.left + view.width - w - 10, Math.max(view.left + 10, cx - w / 2));
    const by = Math.max(10, bubbleTop(pose, box.top));
    ctx.globalAlpha = Math.min(1, (2.6 - sinceSaid) * 3);
    ctx.fillStyle = cry === 0 ? '#ffe9e6' : cry === 1 ? '#fff6d6' : '#fff';
    ctx.strokeStyle = cry >= 0 ? '#3a2a22' : '#e2703a';
    ctx.lineWidth = cry >= 0 ? 4 : 3;
    ctx.beginPath();
    ctx.roundRect(bx, by, w, 44, 16);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 8, by + 43);
    ctx.lineTo(cx, by + 58);
    ctx.lineTo(cx + 10, by + 43);
    ctx.fillStyle = cry === 0 ? '#ffe9e6' : cry === 1 ? '#fff6d6' : '#fff';
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(cx - 9, by + 38, 20, 6);
    ctx.fillStyle = '#2f2a25';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + 15, by + 23);
    ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = 1;
  }
}

/** The top of the speech bubble: its tip just over the head and ears. (The critter's own hop is not followed.) */
function bubbleTop(pose: PetPose, boxTop: number): number {
  return FLOOR_Y + 8 - boxTop - 58 + pose.lift * 0.8;
}

/** Sparkles where it died, drifting up and fading over a few seconds. */
export function drawSparkles(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, time: number): void {
  if (age > 6) return;
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = 10 + ((i * 37) % 50) + age * 14;
    const rise = age * (22 + (i % 5) * 9);
    const fade = Math.max(0, 1 - age / 6) * (0.55 + 0.45 * Math.sin(time * 9 + i));
    ctx.globalAlpha = fade;
    ctx.fillStyle = i % 3 === 0 ? '#ffd54a' : i % 3 === 1 ? '#c8b6ff' : '#fff6d6';
    const sx = x + Math.cos(a) * r;
    const sy = y + Math.sin(a) * r * 0.6 - rise;
    const k = 3 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(sx, sy - k * 1.6);
    ctx.lineTo(sx + k * 0.5, sy - k * 0.5);
    ctx.lineTo(sx + k * 1.6, sy);
    ctx.lineTo(sx + k * 0.5, sy + k * 0.5);
    ctx.lineTo(sx, sy + k * 1.6);
    ctx.lineTo(sx - k * 0.5, sy + k * 0.5);
    ctx.lineTo(sx - k * 1.6, sy);
    ctx.lineTo(sx - k * 0.5, sy - k * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** The selected critter: the one a pat goes to, whose panel shows (C1a). */
export function selectedOf(s: SimState): Critter {
  return s.critters.find((c) => c.id === s.selected) ?? s.critters[0];
}

/**
 * The selected critter's mark at its feet, with two in the room (C1a, UI2): a double ring in dark ink, so it reads by
 * shape and lightness, never by colour alone.
 */
export function drawSelectedRing(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(47,42,37,0.85)';
  ctx.lineWidth = 3;
  ellipse(ctx, x, y, 58 * size + 8, 12);
  ctx.stroke();
  ctx.lineWidth = 2;
  ellipse(ctx, x, y, 58 * size + 16, 17);
  ctx.stroke();
  ctx.restore();
}

/** One critter's card as it will be drawn: where, how big, and what it says. */
export interface Card {
  me: Critter;
  /** Stage pixels: where the critter stands, and the left edge, top and width of the card. */
  x: number;
  left: number;
  top: number;
  w: number;
  h: number;
  name: string;
  word: string;
  state: PuppetState;
  selected: boolean;
}

/** How big the card's writing is, in stage pixels: bigger on a phone, where the stage is shrunk to fit. */
function cardScale(): number {
  return view.width < 800 ? 1.4 : 1;
}

/**
 * The cards over the critters (layout c, UI6): a small one over each, with its name and its strongest feeling as a printed
 * mark and a word (shape plus word, never colour). The selected one is dark with light writing and the other light with
 * dark, and the selected one also has the ring at its feet. They are kept apart, so two critters close together do not
 * hide each other's. `only` is the critters whose card shows (every one's if missing).
 */
export function layoutCards(ctx: CanvasRenderingContext2D, s: SimState, poses: PetPose[], names: Record<number, string>, only?: ReadonlySet<number>): Card[] {
  const k = cardScale();
  const sel = selectedOf(s);
  const cards: Card[] = [];
  s.critters.forEach((me, i) => {
    if (me.pet.dead || (only && !only.has(me.id))) return;
    const pose = poses[i];
    const state = pose.puppet.state;
    const name = names[me.id] ?? '';
    const word = wordOf(me, state);
    ctx.font = `700 ${15 * k}px system-ui, sans-serif`;
    const nw = ctx.measureText(name).width;
    ctx.font = `600 ${13 * k}px system-ui, sans-serif`;
    const fw = ctx.measureText(word).width;
    const w = Math.max(nw, fw) + 14 * k + 32 * k;
    const h = 38 * k;
    const box = puppetBox(me.genome.look, { ...pose.puppet, time: 0 });
    // Over the ears (and over the speech bubble while it talks), standing still when it hops.
    const sinceSaid = (s.tick - me.pet.said.tick) / TICK_HZ;
    const talking = me.pet.said.text !== '' && me.pet.said.tick >= 0 && sinceSaid >= 0 && sinceSaid < 2.6;
    const crown = FLOOR_Y + 8 - (box.top - pose.lift) - pose.stand;
    const top = Math.max(4, talking ? crown - 58 - 44 - 4 - h : crown - 14 - h);
    const left = Math.min(view.left + view.width - w - 4, Math.max(view.left + 4, pose.x - w / 2));
    cards.push({ me, x: pose.x, left, top, w, h, name, word, state, selected: me === sel });
  });
  // Two cards that would cover each other move apart, the left one left and the right one right.
  if (cards.length === 2) {
    const [a, b] = cards[0].x <= cards[1].x ? [cards[0], cards[1]] : [cards[1], cards[0]];
    const gap = 6;
    const overlap = a.left + a.w + gap - b.left;
    if (overlap > 0 && Math.abs(a.top - b.top) < a.h) {
      const lo = view.left + 4;
      const hi = view.left + view.width - 4;
      let da = overlap / 2;
      let db = overlap / 2;
      if (a.left - da < lo) {
        db += da - (a.left - lo);
        da = a.left - lo;
      }
      if (b.left + b.w + db > hi) {
        da += db - (hi - (b.left + b.w));
        db = hi - (b.left + b.w);
      }
      a.left -= Math.max(0, da);
      b.left += Math.max(0, db);
    }
  }
  return cards;
}

/** Draw one card, with a small pointer down to its critter. */
export function drawCard(ctx: CanvasRenderingContext2D, card: Card, time: number): void {
  const k = cardScale();
  const { left, top, w, h, selected } = card;
  ctx.save();
  const ink = 'rgba(47,42,37,0.92)';
  // The pointer: a small triangle on the card's lower edge, as near the critter as the card reaches.
  const px = Math.min(left + w - 12 * k, Math.max(left + 12 * k, card.x));
  ctx.beginPath();
  ctx.moveTo(px - 7 * k, top + h - 1);
  ctx.lineTo(px, top + h + 8 * k);
  ctx.lineTo(px + 7 * k, top + h - 1);
  ctx.closePath();
  ctx.fillStyle = selected ? ink : '#fffaf0';
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  // The card. The selected one is solid dark, with a second outline round it; the other is light with one outline.
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, 10 * k);
  ctx.fillStyle = selected ? ink : '#fffaf0';
  ctx.fill();
  ctx.lineWidth = selected ? 3 : 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(px - 6 * k, top + h - 1);
  ctx.lineTo(px + 6 * k, top + h - 1);
  ctx.strokeStyle = selected ? ink : '#fffaf0';
  ctx.lineWidth = 3;
  ctx.stroke();
  if (selected) {
    ctx.beginPath();
    ctx.roundRect(left - 3, top - 3, w + 6, h + 6, 12 * k);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // The mark, on a light disc so the same ink mark reads on a dark card too.
  const mr = 15 * k;
  const mx = left + 8 * k + mr;
  const my = top + h / 2;
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fillStyle = '#fffaf0';
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawStateMark(ctx, card.state, mx, my, 24 * k, time);
  // The name over the word.
  ctx.fillStyle = selected ? '#ffffff' : '#2f2a25';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 ${15 * k}px system-ui, sans-serif`;
  ctx.fillText(card.name, mx + mr + 6 * k, top + 16 * k);
  ctx.font = `600 ${13 * k}px system-ui, sans-serif`;
  ctx.fillText(card.word, mx + mr + 6 * k, top + 32 * k);
  ctx.restore();
}
