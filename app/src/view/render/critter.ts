// The critter: what it is doing as a pose (squash, lift, eyes, mouth, what it feels), drawing it from that, the marks that
// show which is selected and its name, and the sparkles where it died.

import type { Critter, SimState } from '../../core/index.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS, letDownBy } from '../../core/index.ts';
import { BED_TOP, FLOOR_Y, PLATFORM_TOP, TRAMPOLINE_TOP, ellipse, mix, standPx, view } from './stage.ts';

const DISTRESS = DRIVES.indexOf('distress');

const HUNGER = DRIVES.indexOf('hunger');

const TIREDNESS = DRIVES.indexOf('tiredness');

interface PetPose {
  x: number;
  lift: number;
  squashX: number;
  squashY: number;
  eyesClosed: boolean;
  mouthOpen: number;
  lookX: number;
  earPerk: number;
  /** Turned to face the player (it has been called). */
  front: boolean;
  eyeScale: number;
  /** A floating question mark: it is trying to work a word out. */
  wondering: boolean;
  /** 0 to 1: how heavy its eyelids are. */
  sleepy: number;
  /** 0 to 1: how loudly its tummy is rumbling. */
  rumbling: number;
  ill: boolean;
  /** Asleep: z's drift up from it. */
  asleep: boolean;
  /** Lying down for a short rest: eyes half open, no z's (twelfth pass, so a rest doesn't look like sleep). */
  resting: boolean;
  /** The low states it is in, for their looks (twelfth pass). */
  sickly: boolean;
  droopy: boolean;
  weary: boolean;
  sad: boolean;
  mad: boolean;
  hurt: boolean;
  shaking: boolean;
  /** Let down by what it is looking at (the empty bowl, the empty urn, the plant out of flower): a small frown. */
  letDown: boolean;
  /** Torn about a word it heard (pass 15): its head (its whole round body) tilts by this many radians. 0 for not. */
  tilt: number;
  /** Standing on top of something (the bed, the trampoline), this many pixels above the floor. */
  stand: number;
}

export function poseFor(s: SimState, petPx: number, time: number, listening: boolean, me: Critter = s.critters[0]): PetPose {
  const pet = me.pet;
  const verb = VERBS[pet.action];
  const acting = pet.phase === 'act' && pet.attention >= 0;
  const dur = Math.max(1, me.genome.body.actSeconds[verb] * TICK_HZ);
  const progress = Math.min(1, pet.phaseTicks / dur);
  const pose: PetPose = {
    x: petPx,
    lift: 0,
    squashX: 1,
    squashY: 1,
    eyesClosed: false,
    mouthOpen: 0,
    lookX: pet.facing,
    earPerk: listening ? 1 : 0,
    front: false,
    eyeScale: 1,
    wondering: false,
    sleepy: Math.max(0, Math.min(1, (me.chem.drives[TIREDNESS] - 0.6) / 0.3)),
    rumbling: Math.max(0, Math.min(1, (me.chem.drives[HUNGER] - 0.55) / 0.3)),
    ill: pet.ill,
    asleep: pet.asleep,
    resting: false,
    sickly: lowOn(me, 'hunger'),
    droopy: lowOn(me, 'tiredness'),
    weary: lowOn(me, 'boredom'),
    sad: lowOn(me, 'loneliness'),
    mad: lowOn(me, 'distress'),
    letDown: letDownBy(s, me) !== null,
    tilt: 0,
    hurt: lowOn(me, 'pain'),
    shaking: lowOn(me, 'fear'),
    stand: 0,
  };
  // Low: it sags, and its ears droop. Weary or sad, more so.
  if (pet.ill) {
    pose.squashX += 0.06;
    pose.squashY -= 0.08;
  }
  if (pose.weary || pose.sad) {
    pose.squashX += 0.04;
    pose.squashY -= 0.05;
    pose.earPerk = Math.min(pose.earPerk, 0) - 0.6;
  }
  // Scared and low: it trembles.
  if (pose.shaking) pose.x += Math.sin(time * 47) * 2.2;
  // Sore and low: it limps when it walks (a lopsided bob).
  const pending = me.lang.pending;
  pose.wondering = pending.guessing && pending.texts.length > 0 && s.tick <= pending.until;
  // Called by the button or by its name: it turns to face you for a moment.
  const sinceCalled = pet.calledAt >= 0 ? (s.tick - pet.calledAt) / TICK_HZ : Infinity;
  if (sinceCalled < 1.6 || me.brain.called > 0.35 || me.brain.selected > 0.35) {
    pose.front = true;
    pose.lookX = 0;
    pose.earPerk = 1;
  }
  const breathing = Math.sin(time * 2.2) * 0.015;
  pose.squashX += breathing;
  pose.squashY -= breathing;
  const walking = pet.phase === 'approach' || (acting && (verb === 'come' || verb === 'leave'));
  if (walking) pose.lift = Math.abs(Math.sin(time * 11)) * (pose.hurt ? 3 + 6 * Math.max(0, Math.sin(time * 5.5)) : 7);
  // Up on the floating platform it stands on top. Climbing up, it hops up there in an arc.
  // (R1: wherever it is up, as high as the sim says: the high shelf, the ladder, the stoop.)
  if (pet.perch >= 0) pose.stand = PLATFORM_TOP;
  else if (pet.up > 0) pose.stand = standPx(me);
  else if (acting && verb === 'climb') {
    const up = Math.min(1, progress * 2);
    pose.stand = PLATFORM_TOP * up;
    pose.lift = Math.sin(up * Math.PI) * 40;
  }
  if (acting && verb === 'jump') {
    // On the bed or the trampoline it stands on top and bounces higher; the trampoline most of all.
    const on = CLASSES[pet.attention];
    const thing = s.objects.find((o) => o.cls === pet.attention && o.present);
    const onTop = (on === 'bed' || on === 'trampoline') && !!thing && Math.abs(thing.x - pet.x) < 1 && pet.perch < 0;
    const height = onTop ? (on === 'trampoline' ? 170 : 120) : pet.perch >= 0 ? 60 : 95;
    if (onTop) pose.stand = on === 'trampoline' ? TRAMPOLINE_TOP : BED_TOP;
    pose.lift = Math.sin(progress * Math.PI) * height;
    pose.squashY += Math.sin(progress * Math.PI) * 0.12;
    pose.squashX -= Math.sin(progress * Math.PI) * 0.08;
  }
  // Asleep (or just dropping off): curled up flat, eyes shut.
  if (pet.asleep || (acting && verb === 'sleep')) {
    pose.squashX = 1.24;
    pose.squashY = 0.68;
    pose.eyesClosed = true;
    pose.front = false;
    pose.lookX = pet.facing;
    pose.earPerk = 0;
  }
  // Waking up: a big stretch upward, eyes opening halfway through.
  if (acting && verb === 'wake up') {
    const stretch = Math.sin(progress * Math.PI);
    pose.squashY = 0.75 + 0.45 * stretch;
    pose.squashX = 1.15 - 0.2 * stretch;
    pose.eyesClosed = progress < 0.45;
    pose.earPerk = stretch;
  }
  // A short rest: lying down, eyes half open, no z's. (Sleep is curled up flatter, eyes shut, with z's.)
  if (acting && verb === 'rest') {
    pose.squashX = 1.16;
    pose.squashY = 0.78;
    pose.resting = true;
  }
  if (acting && verb === 'look') {
    // Stretching toward the thing with wide eyes.
    pose.x += pet.facing * 10 * Math.sin(progress * Math.PI);
    pose.squashY += 0.07 * Math.sin(progress * Math.PI);
    pose.squashX -= 0.04 * Math.sin(progress * Math.PI);
    pose.eyeScale = 1.35;
    pose.earPerk = 1;
  }
  if (acting && verb === 'eat') pose.mouthOpen = 0.5 + 0.5 * Math.sin(time * 16);
  if (acting && (verb === 'push' || verb === 'hit')) {
    const lunge = Math.sin(progress * Math.PI) * (verb === 'hit' ? 20 : 12);
    pose.x += pet.facing * lunge;
    pose.squashX += 0.06 * Math.sin(progress * Math.PI);
  }
  if (pet.said.tick >= 0 && s.tick - pet.said.tick < 1.2 * TICK_HZ && pet.said.text) pose.mouthOpen = Math.max(pose.mouthOpen, 0.6);
  // Torn about a word it heard (pass 15): it holds still and tilts its head to one side, ears up, eyes wide. It eases
  // into the tilt and out of it.
  const tiltLeft = (pet.tiltUntil - s.tick) / TICK_HZ;
  if (tiltLeft > 0 && !pet.asleep) {
    const span = Math.max(0.1, me.genome.lang.tiltSec);
    const into = Math.min(1, (span - tiltLeft) / 0.25, tiltLeft / 0.25);
    pose.tilt = -pet.facing * 0.26 * Math.max(0, into);
    pose.earPerk = 1;
    pose.eyeScale = Math.max(pose.eyeScale, 1.15);
  }
  return pose;
}

/** Is it in the low state of this drive? */
function lowOn(me: Critter, drive: string): boolean {
  const d = DRIVES.indexOf(drive as (typeof DRIVES)[number]);
  return d >= 0 && (me.pet.low?.[d] ?? 0) > 0;
}

export function drawPet(ctx: CanvasRenderingContext2D, s: SimState, pose: PetPose, time: number, me: Critter = s.critters[0]): void {
  const look = me.genome.look;
  const R = 50 * look.size;
  const cx = pose.x;
  const baseY = FLOOR_Y + 8;
  const rx = R * pose.squashX;
  const ry = R * look.roundness * pose.squashY;
  const cy = baseY - ry - pose.lift;
  const facing = me.pet.facing;
  const happy = Math.min(1, me.chem.reward * 3);
  const upset = Math.min(1, me.chem.punishment * 3 + me.chem.drives[DISTRESS] * 0.8 + (pose.ill ? 0.5 : 0));
  // Low pets lose their colour: sickly green when hungry and low, red hot when angry, greyer when weary or sad.
  const bodyColour = pose.mad
    ? mix(look.body, '#e0412f', 0.45 + 0.1 * Math.sin(time * 6))
    : pose.sickly
      ? mix(look.body, '#a9c48a', 0.6)
      : pose.weary || pose.sad
        ? mix(look.body, '#b8b0a8', 0.45)
        : pose.ill
          ? mix(look.body, '#b9c4a6', 0.4)
          : look.body;

  // Shadow shrinks as it leaves the floor.
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  ellipse(ctx, cx, baseY + 4, rx * (1 - pose.lift / 260), 9 * (1 - pose.lift / 260));
  ctx.fill();

  // Torn about a word: the whole of it tilts about its feet (the shadow stays put).
  const tilted = pose.tilt !== 0;
  if (tilted) {
    ctx.save();
    ctx.translate(cx, baseY - pose.lift);
    ctx.rotate(pose.tilt);
    ctx.translate(-cx, -(baseY - pose.lift));
  }

  // Tail: a small curl behind it.
  ctx.strokeStyle = bodyColour;
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const tx = cx - facing * (rx - 4);
  const ty = cy + ry * 0.45;
  ctx.moveTo(tx, ty);
  ctx.bezierCurveTo(tx - facing * 26, ty + 4, tx - facing * 30, ty - 26, tx - facing * 12, ty - 22);
  ctx.stroke();

  // Feet.
  ctx.fillStyle = look.spots;
  ellipse(ctx, cx - rx * 0.42, baseY - pose.lift * 0.9, 17, 9);
  ctx.fill();
  ellipse(ctx, cx + rx * 0.42, baseY - pose.lift * 0.9, 17, 9);
  ctx.fill();

  // Ears: clusters of petals. They perk up when it is listening.
  const perk = pose.earPerk * 0.25 + happy * 0.1 - upset * 0.25;
  for (const side of [-1, 1]) {
    for (let p = 0; p < look.earPetals; p++) {
      const spread = (p - (look.earPetals - 1) / 2) * 0.42;
      const angle = side * (0.75 - perk) + spread;
      const ex = cx + Math.sin(angle) * rx * 0.86;
      const ey = cy - Math.cos(angle) * ry * 0.98;
      ctx.fillStyle = p % 2 === 0 ? bodyColour : look.earUnderside;
      ellipse(ctx, ex, ey, 11, 25, angle);
      ctx.fill();
    }
  }

  // Body.
  ctx.fillStyle = bodyColour;
  ellipse(ctx, cx, cy, rx, ry);
  ctx.fill();

  // Spots and belly, clipped to the body.
  ctx.save();
  ellipse(ctx, cx, cy, rx, ry);
  ctx.clip();
  ctx.fillStyle = look.spots;
  ellipse(ctx, cx - facing * rx * 0.62, cy - ry * 0.45, 13, 11);
  ctx.fill();
  ellipse(ctx, cx - facing * rx * 0.8, cy + ry * 0.05, 9, 8);
  ctx.fill();
  ctx.fillStyle = look.belly;
  ellipse(ctx, cx + facing * rx * 0.12, cy + ry * 0.48, rx * 0.66, ry * 0.6);
  ctx.fill();
  ctx.restore();

  // Face. The eyes point at whatever it is attending to.
  const eyeY = cy - ry * 0.08;
  const eyeGap = rx * 0.36;
  const faceX = pose.front ? cx : cx + facing * rx * 0.2;
  const er = 9.5 * look.eyeSize * pose.eyeScale;
  for (const side of [-1, 1]) {
    const ex = faceX + side * eyeGap;
    if (pose.eyesClosed) {
      ctx.strokeStyle = '#3a2a22';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ex, eyeY, er * 0.8, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#3a2a22';
      ellipse(ctx, ex + pose.lookX * 2.5, eyeY, er, er * 1.25);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ellipse(ctx, ex + pose.lookX * 2.5 + 3, eyeY - 4, er * 0.35, er * 0.4);
      ctx.fill();
      // Heavy eyelids when it is tired or low; half shut while it rests; very droopy in languor.
      const lid = Math.max(pose.sleepy * 0.55, pose.ill ? 0.3 : 0, pose.weary ? 0.4 : 0, pose.droopy ? 0.62 : 0, pose.resting ? 0.5 : 0);
      if (lid > 0.05) {
        ctx.save();
        ellipse(ctx, ex + pose.lookX * 2.5, eyeY, er + 1, er * 1.25 + 1);
        ctx.clip();
        ctx.fillStyle = bodyColour;
        ctx.fillRect(ex - er * 2, eyeY - er * 1.4, er * 4, er * 2.6 * lid);
        ctx.restore();
      }
      if (pose.mad) {
        // Angry brows, slanting down to the middle.
        ctx.strokeStyle = '#3a2a22';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(ex + side * 11, eyeY - er * 2.1);
        ctx.lineTo(ex - side * 6, eyeY - er * 1.4);
        ctx.stroke();
      } else if (upset > 0.25 || pose.sad || pose.letDown) {
        // A worried brow.
        ctx.strokeStyle = '#3a2a22';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(ex - side * 10, eyeY - er * 1.9);
        ctx.lineTo(ex + side * 6, eyeY - er * 1.9 - 5 * Math.max(upset, pose.letDown ? 0.6 : 0));
        ctx.stroke();
      }
    }
    ctx.fillStyle = `rgba(240,120,130,${0.35 + happy * 0.4})`;
    ellipse(ctx, ex + side * 9, eyeY + er * 1.9, 9, 5);
    ctx.fill();
  }
  const my = eyeY + er * 1.7;
  if (pose.mouthOpen > 0.05) {
    ctx.fillStyle = '#8a3b3b';
    ellipse(ctx, faceX, my + 3, 6, 2 + 6 * pose.mouthOpen);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#3a2a22';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    if (upset > 0.25 || pose.sad || pose.mad || pose.letDown) ctx.arc(faceX, my + 8, 6, 1.15 * Math.PI, 1.85 * Math.PI);
    else if (pose.weary || pose.droopy) {
      // A flat, tired mouth.
      ctx.moveTo(faceX - 6, my + 3);
      ctx.lineTo(faceX + 6, my + 3);
    } else ctx.arc(faceX, my - 1, 6, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  // Lonely and low: tears.
  if (pose.sad && !pose.eyesClosed) {
    ctx.fillStyle = 'rgba(110,170,225,0.85)';
    for (const side of [-1, 1]) {
      const tx = faceX + side * eyeGap + side * 4;
      const ty = eyeY + er * 1.2 + ((time * 22 + (side > 0 ? 9 : 0)) % 26);
      ellipse(ctx, tx, ty, 2.6, 4);
      ctx.fill();
    }
  }
  // Angry and low: steam puffs from its head.
  if (pose.mad) {
    ctx.fillStyle = 'rgba(200,200,205,0.7)';
    for (let i = 0; i < 2; i++) {
      const t = (time * 0.9 + i / 2) % 1;
      ctx.globalAlpha = 0.8 * (1 - t);
      for (const side of [-1, 1]) {
        ellipse(ctx, cx + side * (rx * 0.55 + t * 14), cy - ry - 4 - t * 30, 6 + t * 6, 5 + t * 5);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  // Sore and low: a plaster on its side.
  if (pose.hurt) {
    ctx.save();
    ctx.translate(cx - facing * rx * 0.5, cy + ry * 0.05);
    ctx.rotate(-0.5 * facing);
    ctx.fillStyle = '#f2d7a9';
    ctx.strokeStyle = '#d4b07c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-15, -5, 30, 10, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e8c594';
    ctx.fillRect(-4, -5, 8, 10);
    ctx.restore();
  }
  // Scared and low: little shake lines beside it.
  if (pose.shaking) {
    ctx.strokeStyle = 'rgba(90,80,120,0.55)';
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const sx = cx + side * (rx + 8 + i * 6);
        ctx.beginPath();
        ctx.moveTo(sx, cy - 12 + i * 8);
        ctx.lineTo(sx + side * 4, cy - 4 + i * 8);
        ctx.stroke();
      }
    }
  }

  // A rumbling tummy: little wobbly lines by its belly.
  if (pose.rumbling > 0.05 && !pose.eyesClosed) {
    ctx.strokeStyle = `rgba(120,80,50,${0.35 + 0.45 * pose.rumbling})`;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    const wobble = Math.sin(time * 14) * 2 * pose.rumbling;
    for (let i = 0; i < 3; i++) {
      const gx = cx - facing * (rx + 8 + i * 7);
      const gy = cy + ry * 0.35 + (i - 1) * 9;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 4 + wobble);
      ctx.quadraticCurveTo(gx - facing * 5, gy + wobble * -1, gx, gy + 4 - wobble);
      ctx.stroke();
    }
  }

  // Hungry and low (stupor), or low with no other look: a drop of sweat on its brow.
  if (pose.sickly || (pose.ill && !pose.droopy && !pose.weary && !pose.sad && !pose.mad && !pose.hurt && !pose.shaking)) {
    const sx = cx - facing * rx * 0.45;
    const sy = cy - ry * 0.55 + ((time * 14) % 14);
    ctx.fillStyle = 'rgba(120,180,220,0.9)';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 9);
    ctx.quadraticCurveTo(sx + 6, sy + 1, sx, sy + 4);
    ctx.quadraticCurveTo(sx - 6, sy + 1, sx, sy - 9);
    ctx.fill();
  }

  if (tilted) ctx.restore();

  // A question mark while it is trying to work a word out, or tilting its head over one.
  const bubbleUp = me.pet.said.text !== '' && me.pet.said.tick >= 0 && (s.tick - me.pet.said.tick) / TICK_HZ < 2.6;
  if ((pose.wondering || tilted) && !bubbleUp && !pose.eyesClosed) {
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(226,112,58,0.9)';
    ctx.fillText('?', cx + rx * 0.55, cy - ry - 14 - Math.sin(time * 4) * 4 - pose.lift * 0.2);
  }

  // Hearts after a pat, a scribble after a scolding.
  const sincePat = (s.tick - me.pet.lastPattedAt) / TICK_HZ;
  if (me.pet.lastPattedAt >= 0 && sincePat >= 0 && sincePat < 1.4) {
    ctx.font = '26px system-ui, sans-serif';
    ctx.globalAlpha = 1 - sincePat / 1.4;
    ctx.fillStyle = '#e2523f';
    ctx.fillText('♥', cx - 34, cy - ry - 18 - sincePat * 30);
    ctx.fillText('♥', cx + 18, cy - ry - 30 - sincePat * 38);
    ctx.globalAlpha = 1;
  }
  const sinceScold = (s.tick - me.pet.lastScoldedAt) / TICK_HZ;
  if (me.pet.lastScoldedAt >= 0 && sinceScold >= 0 && sinceScold < 1.2) {
    ctx.globalAlpha = 1 - sinceScold / 1.2;
    ctx.strokeStyle = '#6b6b78';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const sx = cx - 26 + i * 16;
      ctx.moveTo(sx, cy - ry - 14);
      ctx.lineTo(sx + 6, cy - ry - 30 - (i % 2) * 6);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Asleep: z's drifting up.
  if (pose.asleep) {
    ctx.fillStyle = 'rgba(110,90,200,0.75)';
    for (let i = 0; i < 3; i++) {
      const t = (time * 0.6 + i / 3) % 1;
      ctx.globalAlpha = Math.sin(t * Math.PI);
      ctx.font = `700 ${16 + 10 * t}px system-ui, sans-serif`;
      ctx.fillText('z', cx + facing * (rx * 0.5) + 14 * t, cy - ry - 6 - 46 * t);
    }
    ctx.globalAlpha = 1;
  }

  // Speech bubble.
  const sinceSaid = (s.tick - me.pet.said.tick) / TICK_HZ;
  if (me.pet.said.text && me.pet.said.tick >= 0 && sinceSaid >= 0 && sinceSaid < 2.6) {
    const text = me.pet.said.text;
    // A cry (or the word it has for one) gets its own colours, so it reads as a reaction, not as talk.
    const cry = me.pet.lastYelp.kind >= 0 && me.pet.lastYelp.tick === me.pet.said.tick ? me.pet.lastYelp.kind : -1;
    ctx.font = cry >= 0 ? 'italic 800 26px system-ui, sans-serif' : '700 24px system-ui, sans-serif';
    const w = ctx.measureText(text).width + 30;
    const bx = Math.min(view.left + view.width - w - 10, Math.max(view.left + 10, cx - w / 2));
    const by = Math.max(10, cy - ry - 92 - pose.lift * 0.2);
    ctx.globalAlpha = Math.min(1, (2.6 - sinceSaid) * 3);
    ctx.fillStyle = cry === 0 ? '#ffe9e6' : cry === 1 ? '#fff6d6' : '#fff';
    ctx.strokeStyle = cry === 0 ? '#d6453d' : cry === 1 ? '#d99a00' : '#e2703a';
    ctx.lineWidth = 3;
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

/** The selected critter's name, on a dark tag just over its head (C1a, UI2). */
export function drawNameTag(ctx: CanvasRenderingContext2D, s: SimState, x: number, pose: PetPose, me: Critter, name: string): void {
  const R = 50 * me.genome.look.size;
  const top = FLOOR_Y + 8 - 2 * R * me.genome.look.roundness * pose.squashY - pose.lift - pose.stand;
  ctx.save();
  ctx.font = '700 17px system-ui, sans-serif';
  const w = ctx.measureText(name).width + 20;
  // (Above its ears; above its speech bubble while it is talking, so neither covers the other.)
  const sinceSaid = (s.tick - me.pet.said.tick) / TICK_HZ;
  const talking = me.pet.said.text !== '' && me.pet.said.tick >= 0 && sinceSaid >= 0 && sinceSaid < 2.6;
  const y = Math.max(8, talking ? top - 92 - pose.lift * 0.2 - 34 : top - 40);
  const left = Math.min(view.left + view.width - w - 6, Math.max(view.left + 6, x - w / 2));
  ctx.fillStyle = 'rgba(47,42,37,0.88)';
  ctx.beginPath();
  ctx.roundRect(left, y, w, 26, 13);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, left + 10, y + 13.5);
  ctx.restore();
}
