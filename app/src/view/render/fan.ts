// The fan bot (H3, Rob's TE11): an orb with two propellers, hanging in the air. Each state reads by shape, not colour:
// off, the blades stand still and it hangs level; on, the blades turn (a blurred disc each) and cool air falls from it in
// wavy lines; flying, it also tilts the way it goes and trails speed lines. In the room's soft light (finish.ts), with no
// ink outlines.

import { solid, solidEllipse, tone } from './finish.ts';
import { FLOOR_Y, ellipse } from './stage.ts';

const BODY = '#a7b3bd';
const BLADE = '#6f7c88';

/** One propeller at (x, y): two blades, still or turning. */
function propeller(ctx: CanvasRenderingContext2D, x: number, y: number, turning: boolean, time: number, phase: number): void {
  // The hub.
  solidEllipse(ctx, tone(BLADE, -0.1), x, y, 3, 3);
  if (turning) {
    // Turning: a pale disc where the blades sweep, and one blade seen part way round.
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#e9eef2';
    ellipse(ctx, x, y, 15, 3.5);
    ctx.fill();
    ctx.restore();
    const a = time * 22 + phase;
    const w = Math.cos(a) * 14;
    ctx.save();
    ctx.globalAlpha = 0.8;
    solidEllipse(ctx, BLADE, x + w / 2, y, Math.max(1.5, Math.abs(w) / 2), 1.8);
    solidEllipse(ctx, BLADE, x - w / 2, y, Math.max(1.5, Math.abs(w) / 2), 1.8);
    ctx.restore();
  } else {
    // Still: two blades out flat.
    solidEllipse(ctx, BLADE, x - 8, y, 7, 2);
    solidEllipse(ctx, BLADE, x + 8, y, 7, 2);
  }
}

/** The fan bot at x, as if it stood on the floor (the caller lifts it to its height in the air). */
export function drawFanBot(ctx: CanvasRenderingContext2D, x: number, state: string, dir: number, time: number): void {
  const turning = state === 'on' || state === 'flying';
  const flying = state === 'flying';
  // (Turning, it bobs a little as it hangs; flying, it tilts into the way it goes.)
  const bob = turning ? Math.sin(time * 3) * 1.5 : 0;
  const cy = FLOOR_Y - 22 + bob;
  ctx.save();
  if (flying) {
    ctx.translate(x, cy);
    ctx.rotate(dir * 0.12);
    ctx.translate(-x, -cy);
  }
  // The cool air falling from it: wavy lines, drifting down.
  if (turning) {
    ctx.save();
    ctx.strokeStyle = 'rgba(206,226,240,0.85)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (const dx of [-10, 0, 10]) {
      const t = (time * 0.9 + (dx + 10) / 30) % 1;
      const y0 = cy + 18 + t * 26;
      ctx.globalAlpha = 1 - t;
      ctx.beginPath();
      ctx.moveTo(x + dx, y0);
      ctx.quadraticCurveTo(x + dx + 4, y0 + 5, x + dx, y0 + 10);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Speed lines behind it while it flies.
  if (flying) {
    ctx.save();
    ctx.strokeStyle = 'rgba(140,151,163,0.6)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (const dy of [-6, 2, 10]) {
      ctx.beginPath();
      ctx.moveTo(x - dir * 22, cy + dy);
      ctx.lineTo(x - dir * 36, cy + dy);
      ctx.stroke();
    }
    ctx.restore();
  }
  // The two arms up to the propellers.
  ctx.strokeStyle = tone(BODY, -0.3);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 8, cy - 12);
  ctx.lineTo(x - 16, cy - 22);
  ctx.moveTo(x + 8, cy - 12);
  ctx.lineTo(x + 16, cy - 22);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // The orb.
  solid(ctx, BODY, { x: x - 16, y: cy - 16, w: 32, h: 32 }, () => ellipse(ctx, x, cy, 16, 16), { round: true });
  // Its eye-band: a dark visor with two round lights, so it reads as a little robot.
  solidEllipse(ctx, tone(BODY, -0.45), x, cy - 1, 11, 5);
  ctx.fillStyle = turning ? '#f2f7fa' : tone(BODY, 0.1);
  ellipse(ctx, x - 4.5, cy - 1, 2, 2);
  ctx.fill();
  ellipse(ctx, x + 4.5, cy - 1, 2, 2);
  ctx.fill();
  propeller(ctx, x - 16, cy - 23, turning, time, 0);
  propeller(ctx, x + 16, cy - 23, turning, time, 1.3);
  ctx.restore();
}
