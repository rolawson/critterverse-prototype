/**
 * The buttons for what is kept in the ice box, and for what can be pulled off the plant, on the 3D page. The same
 * commands and the same small pictures as the flat page's item buttons (`drawItemButton` in view/render/draw.ts, which
 * is not exported: its small picture is redone here round the exported `drawThing`, with the same numbers).
 */
import { THING_NAMES, pullable } from '../core/index.ts';
import type { Command, SimState } from '../core/index.ts';
import { drawThing } from '../view/render/things.ts';
import { FLOOR_Y } from '../view/render/stage.ts';
import { ITEM_R } from '../view/render/overlays.ts';
import { gardenView } from '../core/living/index.ts';
import { LIVE_COLOURS } from '../mock3d/plants.ts';
import { BOWL_TARGET } from './garden3d.ts';

export interface ItemButtons {
  /**
   * Called every frame. `open` is what the player last tapped (null if nothing, or it timed out); `at` is where that
   * thing's middle and top are on the picture, in page pixels from the picture's top left; `width` is the picture's width.
   * Shows this thing's item buttons in a row above `at.top` (above where its own round button sits, which is 32 px above
   * the top: so start about 80 px above), kept inside the picture; hides them all otherwise.
   */
  place(state: SimState, open: { kind: 'critter' | 'thing'; id: number } | null, at: { x: number; y: number; top: number } | null, width: number, time: number): void;
}

const SIZE = 46; // CSS px, square
const STEP = SIZE + 8; // between middles: 8 px apart
const UP = 80; // from the thing's top to the row's middle
const PX = 2; // the small canvas's pixels per CSS pixel

interface Slot {
  button: HTMLButtonElement;
  canvas: HTMLCanvasElement;
  id: number;
  key: string;
  /** GA, GB: the Garden's buttons send their own command. */
  cmd: Command | null;
}

/** A Garden button (GA, GB): what it sends, what it says to a screen reader, and its small picture. */
interface GardenItem {
  key: string;
  cmd: Command;
  label: string;
  icon: GardenIcon;
}
type GardenIcon = 'unripe' | 'ripe' | 'overripe' | 'rotten' | 'bloom' | 'seedbag' | 'seed' | 'egg' | 'bread' | 'fruit' | 'fruitOver' | 'fruitRotten' | 'rock' | 'leaf' | 'flower' | 'food' | 'topup' | 'push' | 'gateAjar' | 'gateShut' | 'lockShut' | 'lockOpen' | 'ring';

/**
 * A food's or a Garden thing's own small picture (GF step C, Rob's note 14), the same in the Garden basket and the ice box:
 * each told from the others by its shape. Null for a thing with none (the ice box draws those from the flat page).
 */
function thingIcon(t: SimState['objects'][number]): GardenIcon | null {
  switch (t.kind) {
    case 'tomato':
      return t.life?.phase === 'ripe' ? 'ripe' : t.life?.phase === 'overripe' ? 'overripe' : t.life?.phase === 'rotten' || t.state === 'rotten' ? 'rotten' : 'unripe';
    case 'bloom':
      return 'bloom';
    case 'seedhead':
      return 'seedbag';
    case 'egg':
      return 'egg';
    case 'seed':
      return 'seed';
    case 'bread':
      return 'bread';
    case 'fruit':
      return t.state === 'overripe' ? 'fruitOver' : t.state === 'rotten' ? 'fruitRotten' : 'fruit';
    case 'shufflebug':
      // (GF step C, note 15: a bug kept in the basket or the ice box is curled up into its rock.)
      return 'rock';
    case 'leaf':
      return 'leaf';
    case 'flower':
      return 'flower';
    default:
      return null;
  }
}

// The flat page's own colours for these (view/render/sources.ts, fruit.ts, garden.ts keep theirs to themselves).
const CRUST = '#bb7a3e';
const CRUMB = '#efdcb8';
const PLUM = '#5b5fa6';
const PLUM_OVER = '#3a3042';
const PLUM_FLESH = '#c99a52';
const STALK = '#5e4630';
const LEAF_GREEN = '#62905a';
const FLOWER_PETAL = '#e7b25a';
// (The bug's shell and its rim, mock3d/animals.ts.)
const SHELL = '#3d78c6';
const SHELL_DEEP = '#24467e';

/** A puckered outline: an ellipse whose edge goes in and out `folds` times by `deep` (a shrivelled thing's). */
function puckered(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, folds: number, deep: number): void {
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const k = 1 + deep * Math.sin(a * folds);
    ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k);
  }
  ctx.closePath();
}

/** The Garden's buttons for the open thing (GA, GB): pick what hangs on a plant, take a thing out of the basket, feed the
 *  fish or top up its bowl, push the mound. Empty for anything else. */
function gardenItems(state: SimState, openId: number): GardenItem[] {
  const g = gardenView(state);
  if (!g) return [];
  const o = state.objects.find((t) => t.id === openId);
  const out: GardenItem[] = [];
  const iconOf = (t: SimState['objects'][number]): GardenIcon => thingIcon(t) ?? 'seed';
  // A plant: what can be picked off it now (ripe or overripe fruit, its flower, its seed head).
  if (o && (o.kind === 'tomatoplant' || o.kind === 'dayflower')) {
    for (const t of state.objects) {
      if (!t.present || t.life?.stem !== o.id) continue;
      if (t.kind === 'tomato' && t.life.phase === 'unripe') continue;
      const icon = iconOf(t);
      out.push({ key: `pick:${t.id}:${icon}`, cmd: { type: 'pick', id: t.id }, label: t.kind === 'tomato' ? `Pick the ${icon} tomato` : t.kind === 'bloom' ? 'Pick the flower' : 'Pick the seed head', icon });
    }
  }
  // The basket: each thing in it, to take out.
  if (o && g.basket && o.id === g.basket.id) {
    for (const id of g.basket.things) {
      const t = state.objects.find((x) => x.id === id);
      if (!t) continue;
      const icon = iconOf(t);
      out.push({ key: `out:${id}:${icon}`, cmd: { type: 'basket', id, put: false }, label: 'Take it out of the basket', icon });
    }
  }
  // The fishbowl (or a fish or a fish egg in it): its food button, and topping it up from the full can.
  const fishy = openId === BOWL_TARGET || (o && (o.kind === 'goldfish' || (o.kind === 'egg' && o.life?.of === 'goldfish')));
  if (fishy) {
    out.push({ key: 'feedFish', cmd: { type: 'feedFish' }, label: 'Feed the fish', icon: 'food' });
    const can = g.can;
    if (can && can.full && g.bowl.level < g.bowl.levels) out.push({ key: 'topUp', cmd: { type: 'topUp' }, label: 'Top up the bowl from the watering can', icon: 'topup' });
  }
  // GF: the gate: open it or shut it (a gate ajar, a gate closed: what the tap does), and lock it or unlock it (a padlock
  // shut, a padlock open). Opening a locked gate unlocks it too (you can reach the latch); locking an open one shuts it.
  if (o && o.kind === 'gate') {
    const isOpen = o.state === 'open';
    out.push(isOpen ? { key: 'gate:shut', cmd: { type: 'gate', act: 'shut' }, label: 'Shut the gate', icon: 'gateShut' } : { key: 'gate:open', cmd: { type: 'gate', act: 'open' }, label: 'Open the gate', icon: 'gateAjar' });
    out.push(o.state === 'locked' ? { key: 'gate:unlock', cmd: { type: 'gate', act: 'unlock' }, label: 'Unlock the gate', icon: 'lockOpen' } : { key: 'gate:lock', cmd: { type: 'gate', act: 'lock' }, label: 'Lock the gate', icon: 'lockShut' });
  }
  // GF step B: the gong: ring it (its disc with sound lines).
  if (o && o.kind === 'gong') out.push({ key: 'ring', cmd: { type: 'ring', id: o.id }, label: 'Ring the gong', icon: 'ring' });
  // The mound, while it stands: push it.
  if (o && g.mound && o.id === g.mound.id && !g.mound.flat) out.push({ key: 'push', cmd: { type: 'pushMound' }, label: 'Push the mound', icon: 'push' });
  return out;
}

/**
 * A Garden button's small picture, in the round (x, y): soft shapes lit from the upper left, no outlines. A tomato's
 * ripeness by its size, its shape, its lightness and its shine, with colour on top: small, many-sided and dark unripe;
 * full, round, lighter and glossy ripe; slumped, split pale and darkest overripe.
 */
function drawGardenIcon(ctx: CanvasRenderingContext2D, x: number, y: number, icon: GardenIcon): void {
  const C = LIVE_COLOURS;
  const blob = (cx: number, cy: number, rx: number, ry: number, fill: string): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const shine = (cx: number, cy: number, r: number, a: number): void => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const calyx = (cx: number, cy: number, r: number, droop = false): void => {
    ctx.fillStyle = C.calyx;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * (droop ? 0.5 : 0.25), r * 0.55, r * 0.18, a, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  switch (icon) {
    case 'unripe': {
      // Small and many-sided, matte, dark.
      ctx.fillStyle = C.unripe;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * 8, y + 2 + Math.sin(a) * 7);
      }
      ctx.closePath();
      ctx.fill();
      calyx(x, y - 5, 6);
      break;
    }
    case 'ripe':
      // Full and round, lighter, with a bright shine at the upper left.
      blob(x, y + 2, 13, 11.5, C.ripe);
      shine(x - 5, y - 3, 7, 0.85);
      calyx(x, y - 8, 8);
      break;
    case 'overripe':
      // Slumped low and wide, darkest, split open on top to pale flesh; no shine.
      blob(x, y + 6, 14, 8, C.overripe);
      blob(x + 2, y + 1, 6, 2.2, C.flesh);
      calyx(x - 4, y - 1, 6, true);
      break;
    case 'rotten': {
      // GF step C (note 12): shrivelled flat, smaller than the overripe one, its edge puckered all round, darkest, creased;
      // no split; its calyx three shrunken wisps lying flat.
      ctx.fillStyle = C.rotten;
      puckered(ctx, x, y + 6, 11, 5.5, 8, 0.07);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      for (const dx of [-5, 0, 5]) {
        ctx.beginPath();
        ctx.moveTo(x + dx - 1.5, y + 2.5);
        ctx.quadraticCurveTo(x + dx + 1, y + 6, x + dx - 0.5, y + 9.5);
        ctx.stroke();
      }
      ctx.fillStyle = '#8a8a4c';
      for (const a of [-2.6, -1.6, -0.5]) {
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * 4, y + 1 + Math.sin(a) * 1.5, 3.2, 1, a, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'fruitRotten': {
      // GF step C (note 12): the plum shrivelled like a prune: small, round-ish, deeply wrinkled, darkest, a short stub
      // of stalk and no leaf. (The rotten tomato beside it is a flat pancake with wisps.)
      ctx.fillStyle = '#211b26';
      puckered(ctx, x, y + 4, 8.5, 7.5, 6, 0.06);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      for (const [dx, dy, a] of [[-3, 1, 0.6], [2.5, 5, -0.4], [-1, 8, 0.2]] as const) {
        ctx.beginPath();
        ctx.ellipse(x + dx, y + dy, 3.5, 1.2, a, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = STALK;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y - 2.5);
      ctx.lineTo(x + 2.5, y - 5.5);
      ctx.stroke();
      break;
    }
    case 'rock': {
      // GF step C (note 15): a shuffle bug curled into its rock: a smooth wide dome sat flat on its deep rim, a soft ridge
      // down its back, a shine at the upper left. No head, legs or feelers.
      ctx.fillStyle = SHELL_DEEP;
      ctx.beginPath();
      ctx.ellipse(x, y + 8, 13.5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = SHELL;
      ctx.beginPath();
      ctx.ellipse(x, y + 8, 13, 15, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y - 6.5);
      ctx.quadraticCurveTo(x + 1.5, y + 1, x, y + 7.5);
      ctx.stroke();
      shine(x - 5, y - 2, 6, 0.55);
      break;
    }
    case 'bloom': {
      ctx.fillStyle = C.petal;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * 9, y + Math.sin(a) * 9, 5.5, 2.6, a, 0, Math.PI * 2);
        ctx.fill();
      }
      blob(x, y, 6.5, 6.5, C.face);
      shine(x - 3, y - 3, 4, 0.35);
      break;
    }
    case 'seedbag':
      blob(x, y + 4, 10, 10, C.sack);
      blob(x, y - 7, 4, 3, C.sack);
      ctx.fillStyle = '#7a5232';
      ctx.fillRect(x - 4, y - 5, 8, 2);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        blob(x + Math.cos(a) * 3, y + 5 + Math.sin(a) * 3, 2.2, 1.2, C.petal);
      }
      blob(x, y + 5, 1.6, 1.6, C.face);
      break;
    case 'seed':
      blob(x, y, 4, 7, C.face);
      shine(x - 1.5, y - 3, 3, 0.3);
      break;
    case 'egg':
      blob(x, y + 1, 8, 10, '#e2efe6');
      shine(x - 3, y - 4, 5, 0.7);
      break;
    case 'bread': {
      // A loaf: long and low, flat underneath, its top domed, three pale scores across the crust.
      ctx.fillStyle = CRUST;
      ctx.beginPath();
      ctx.moveTo(x - 15, y + 8);
      ctx.lineTo(x - 15, y + 1);
      ctx.bezierCurveTo(x - 15, y - 10, x + 15, y - 10, x + 15, y + 1);
      ctx.lineTo(x + 15, y + 8);
      ctx.quadraticCurveTo(x + 15, y + 10, x + 13, y + 10);
      ctx.lineTo(x - 13, y + 10);
      ctx.quadraticCurveTo(x - 15, y + 10, x - 15, y + 8);
      ctx.fill();
      ctx.strokeStyle = CRUMB;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (const dx of [-7, 0, 7]) {
        ctx.beginPath();
        ctx.moveTo(x + dx - 2.5, y - 1);
        ctx.lineTo(x + dx + 2.5, y - 5.5);
        ctx.stroke();
      }
      shine(x - 7, y - 5, 6, 0.4);
      break;
    }
    case 'fruit':
    case 'fruitOver': {
      // The plant's plum: round and a little tall, a seam down it, a straight stalk and one leaf to the side. Overripe it
      // slumps low and wide, splits on top, its stalk bends over and its leaf hangs (as on the flat page).
      const over = icon === 'fruitOver';
      if (over) {
        // (Sagging but still round, not flat like the overripe tomato: its edge wrinkled in and out, a crease across it.)
        ctx.fillStyle = PLUM_OVER;
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const a = (i / 40) * Math.PI * 2;
          const wob = 1 + 0.08 * Math.sin(a * 9);
          const sag = Math.sin(a) > 0 ? 1 + 0.15 * Math.sin(a) : 1;
          ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * 11 * wob * sag, y + 5 + Math.sin(a) * 8.5 * wob);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - 8, y + 7);
        ctx.quadraticCurveTo(x, y + 10, x + 8, y + 6);
        ctx.stroke();
        blob(x + 1, y - 1.5, 4.5, 1.6, PLUM_FLESH);
      } else {
        blob(x, y + 3, 10.5, 11, PLUM);
        ctx.strokeStyle = 'rgba(20,18,40,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 1, y - 7);
        ctx.quadraticCurveTo(x + 4, y + 3, x + 1, y + 13);
        ctx.stroke();
        shine(x - 4, y - 2, 5, 0.6);
      }
      ctx.strokeStyle = STALK;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (over) {
        ctx.moveTo(x - 1, y - 3);
        ctx.quadraticCurveTo(x - 2, y - 9, x - 8, y - 7);
      } else {
        ctx.moveTo(x, y - 7);
        ctx.lineTo(x + 1, y - 13);
      }
      ctx.stroke();
      ctx.fillStyle = over ? '#8a6c46' : LEAF_GREEN;
      ctx.beginPath();
      if (over) ctx.ellipse(x - 10, y - 4, 4, 1.8, 1.1, 0, Math.PI * 2);
      else ctx.ellipse(x + 6, y - 12, 5.5, 2.4, -0.45, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'leaf': {
      // One leaf, pointed at both ends, lying across from lower left to upper right, its stalk and a paler midrib.
      ctx.save();
      ctx.translate(x + 1, y);
      ctx.rotate(-0.6);
      ctx.fillStyle = LEAF_GREEN;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.quadraticCurveTo(0, -11, 14, 0);
      ctx.quadraticCurveTo(0, 11, -12, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,240,0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(12, 0);
      ctx.stroke();
      ctx.strokeStyle = STALK;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(-17, 1.5);
      ctx.stroke();
      ctx.restore();
      shine(x - 3, y - 3, 5, 0.25);
      break;
    }
    case 'flower': {
      // A picked flower: a long stem slanting down to the lower left with one small leaf on it, a small five-petal head
      // at its top right (smaller and fewer-petalled than the dayflower's bloom, and on its stem).
      const hx = x + 6;
      const hy = y - 6;
      ctx.strokeStyle = LEAF_GREEN;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 14, y + 14);
      ctx.quadraticCurveTo(x - 4, y + 6, hx, hy);
      ctx.stroke();
      ctx.fillStyle = LEAF_GREEN;
      ctx.beginPath();
      ctx.ellipse(x - 9, y + 6, 4.5, 2, -1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = FLOWER_PETAL;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.ellipse(hx + Math.cos(a) * 5, hy + Math.sin(a) * 5, 4, 3, a, 0, Math.PI * 2);
        ctx.fill();
      }
      blob(hx, hy, 3, 3, '#6f4a2c');
      shine(hx - 2, hy - 2, 3, 0.3);
      break;
    }
    case 'food': {
      // The fish food: flakes falling onto the water's top (a soft wave), a little fish under it.
      ctx.fillStyle = '#8fc6dc';
      ctx.beginPath();
      ctx.moveTo(x - 15, y + 2);
      for (let i = 0; i <= 6; i++) ctx.quadraticCurveTo(x - 15 + i * 5 + 2.5, y + (i % 2 ? 4 : 0), x - 15 + (i + 1) * 5, y + 2);
      ctx.lineTo(x + 15, y + 15);
      ctx.lineTo(x - 15, y + 15);
      ctx.closePath();
      ctx.fill();
      blob(x + 2, y + 9, 5, 3, '#f39a3a');
      ctx.fillStyle = '#f39a3a';
      ctx.beginPath();
      ctx.moveTo(x - 3, y + 9);
      ctx.lineTo(x - 8, y + 5.5);
      ctx.lineTo(x - 8, y + 12.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c98f4a';
      for (const [fx, fy, a] of [[-6, -12, 0.4], [3, -8, -0.5], [-1, -3, 0.9], [8, -14, 0.2]] as const) {
        ctx.save();
        ctx.translate(x + fx, y + fy);
        ctx.rotate(a);
        ctx.fillRect(-2.2, -1.4, 4.4, 2.8);
        ctx.restore();
      }
      break;
    }
    case 'topup': {
      // The can tipped, drops falling from its spout, the water below risen to a second line (higher, lighter).
      ctx.fillStyle = '#8fc6dc';
      ctx.fillRect(x - 14, y + 6, 28, 9);
      ctx.fillStyle = 'rgba(143,198,220,0.55)';
      ctx.fillRect(x - 14, y + 1, 28, 5);
      ctx.save();
      ctx.translate(x - 4, y - 8);
      ctx.rotate(0.45);
      ctx.fillStyle = '#9fb1ba';
      ctx.beginPath();
      ctx.roundRect(-8, -6, 14, 11, 3);
      ctx.fill();
      ctx.fillRect(5, -3, 9, 3);
      ctx.restore();
      ctx.fillStyle = '#6fa9c2';
      for (const [dx, dy] of [[11, -1], [13, 3]] as const) blob(x + dx, y + dy, 1.6, 2.2, '#6fa9c2');
      shine(x - 8, y - 12, 4, 0.5);
      break;
    }
    case 'gateShut':
    case 'gateAjar': {
      // Two posts with round caps; between them the leaf: shut, square across the gap; ajar, swung back on the left post,
      // narrow and leaning, the gap open beside it.
      const DARK = '#7a5a3c';
      const PALE = '#c9a271';
      ctx.fillStyle = DARK;
      for (const px of [x - 15, x + 13]) {
        ctx.fillRect(px, y - 10, 3.4, 24);
        blob(px + 1.7, y - 10.5, 2.4, 2.4, DARK);
      }
      ctx.save();
      if (icon === 'gateAjar') {
        // (Swung back: drawn narrower, its far end higher, as a leaf turned toward you looks.)
        ctx.translate(x - 11.6, y);
        ctx.transform(0.42, -0.2, 0, 1, 0, 0);
        ctx.translate(-(x - 11.6), -y);
      }
      ctx.fillStyle = PALE;
      for (let i = 0; i < 5; i++) {
        const px = x - 11 + i * 5.2;
        ctx.beginPath();
        ctx.roundRect(px, y - 6 + (i % 2 ? 1.5 : 0), 3, 18 - (i % 2 ? 1.5 : 0), 1.5);
        ctx.fill();
      }
      ctx.fillStyle = DARK;
      ctx.fillRect(x - 11.6, y - 2.5, 24.6, 2.6);
      ctx.fillRect(x - 11.6, y + 6.5, 24.6, 2.6);
      ctx.restore();
      break;
    }
    case 'lockShut':
    case 'lockOpen': {
      // A brass padlock: shut, its shackle down into the body; open, lifted and swung aside, one leg out.
      const BRASS = '#c9a24a';
      ctx.strokeStyle = '#4a433d';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (icon === 'lockShut') {
        ctx.moveTo(x - 6, y + 1);
        ctx.lineTo(x - 6, y - 5);
        ctx.arc(x, y - 5, 6, Math.PI, 0);
        ctx.lineTo(x + 6, y + 1);
      } else {
        ctx.moveTo(x - 6, y + 1);
        ctx.lineTo(x - 6, y - 10);
        ctx.arc(x, y - 10, 6, Math.PI, 0);
        ctx.lineTo(x + 6, y - 6);
      }
      ctx.stroke();
      ctx.fillStyle = BRASS;
      ctx.beginPath();
      ctx.roundRect(x - 10, y, 20, 15, 3.5);
      ctx.fill();
      shine(x - 5, y + 4, 6, 0.55);
      ctx.fillStyle = '#4a433d';
      blob(x, y + 6.5, 2, 2, '#4a433d');
      ctx.fillRect(x - 0.9, y + 6.5, 1.8, 4.5);
      break;
    }
    case 'ring': {
      // The gong's bronze disc, lit from the upper left, its raised boss in the middle, and three sound lines
      // spreading out to its right (the shape says "it sounds"; no words).
      blob(x - 4, y, 11, 11, '#c4924a');
      blob(x - 4, y, 4, 4, '#a8783a');
      shine(x - 8, y - 4, 6, 0.6);
      ctx.strokeStyle = '#4a433d';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (const r of [15, 19.5, 24]) {
        ctx.beginPath();
        ctx.arc(x - 4, y, r, -0.55, 0.55);
        ctx.stroke();
      }
      break;
    }
    case 'push': {
      // The mound, and an arrow pushing into its side.
      ctx.fillStyle = '#8c6648';
      ctx.beginPath();
      ctx.ellipse(x + 4, y + 10, 12, 12, 0, Math.PI, 0);
      ctx.fill();
      blob(x + 6, y + 4, 2.4, 1.8, '#2a1c13');
      ctx.fillStyle = '#2c2320';
      ctx.beginPath();
      ctx.moveTo(x - 15, y - 1);
      ctx.lineTo(x - 7, y - 1);
      ctx.lineTo(x - 7, y - 5);
      ctx.lineTo(x - 1, y + 1.5);
      ctx.lineTo(x - 7, y + 8);
      ctx.lineTo(x - 7, y + 4);
      ctx.lineTo(x - 15, y + 4);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
}

export function makeItemButtons(taps: HTMLElement, send: (c: Command) => void, stay: () => void): ItemButtons {
  const slots: Slot[] = [];
  // The ice box's keeps and the plant's parts are told apart by what the open thing is.
  let pull = false;

  function slot(i: number): Slot {
    if (slots[i]) return slots[i];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tap round item';
    button.hidden = true;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE * PX;
    button.append(canvas);
    const s: Slot = { button, canvas, id: -1, key: '', cmd: null };
    button.addEventListener('click', () => {
      if (s.cmd) {
        send(s.cmd);
        stay();
        return;
      }
      if (s.id < 0) return;
      send(pull ? { type: 'pull', id: s.id } : { type: 'icebox', id: s.id, put: false });
      stay();
    });
    taps.append(button);
    slots[i] = s;
    return s;
  }

  function draw(s: Slot, state: SimState, o: SimState['objects'][number], time: number): void {
    const ctx = s.canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, s.canvas.width, s.canvas.height);
    ctx.scale(PX, PX);
    const x = SIZE / 2;
    const y = SIZE / 2;
    ctx.fillStyle = 'rgba(255,250,242,0.95)';
    ctx.strokeStyle = '#d9c7ab';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, ITEM_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, ITEM_R - 2, 0, Math.PI * 2);
    ctx.clip();
    const small = o.kind === 'leaf' || o.kind === 'flower';
    const k = small ? 0.8 : 0.36;
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.translate(-x, -(FLOOR_Y - (small ? (o.kind === 'leaf' ? -1 : 2) : 28)));
    drawThing(ctx, state, { ...o, present: true, on: -1 }, x, time);
    ctx.restore();
  }

  const hideFrom = (n: number): void => {
    for (let i = n; i < slots.length; i++) {
      slots[i].button.hidden = true;
      slots[i].id = -1;
      slots[i].cmd = null;
    }
  };

  /** A Garden button's picture: the same round as the item buttons, its picture in it. */
  function drawGarden(s: Slot, icon: GardenIcon): void {
    const ctx = s.canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, s.canvas.width, s.canvas.height);
    ctx.scale(PX, PX);
    const x = SIZE / 2;
    const y = SIZE / 2;
    ctx.fillStyle = 'rgba(255,250,242,0.95)';
    ctx.strokeStyle = '#d9c7ab';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, ITEM_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, ITEM_R - 2, 0, Math.PI * 2);
    ctx.clip();
    drawGardenIcon(ctx, x, y, icon);
    ctx.restore();
  }

  /** A row centred over the thing, slid in so every button stays inside the picture: the left one's middle, and the row's height. */
  const rowAt = (n: number, at: { x: number; top: number }, width: number): { left: number; y: number } => {
    const half = SIZE / 2 + 4;
    const rowW = (n - 1) * STEP;
    return { left: Math.max(half, Math.min(width - half - rowW, at.x - rowW / 2)), y: Math.max(half, at.top - UP) };
  };

  return {
    place(state, open, at, width, time) {
      // GA, GB: the Garden's buttons first (a plant's pickings, the basket, the fishbowl, the mound).
      const garden = open && open.kind === 'thing' && at ? gardenItems(state, open.id) : [];
      if (garden.length && at) {
        const { left, y } = rowAt(garden.length, at, width);
        garden.forEach((item, i) => {
          const s = slot(i);
          if (s.key !== item.key) {
            s.key = item.key;
            s.button.setAttribute('aria-label', item.label);
            drawGarden(s, item.icon);
          }
          s.id = -1;
          s.cmd = item.cmd;
          s.button.style.transform = `translate(${(left + i * STEP).toFixed(1)}px, ${y.toFixed(1)}px)`;
          s.button.hidden = false;
        });
        return hideFrom(garden.length);
      }
      const box = open && open.kind === 'thing' && at ? state.objects.find((o) => o.id === open.id) : undefined;
      if (!box || !at || (box.kind !== 'icebox' && box.kind !== 'plant')) return hideFrom(0);
      pull = box.kind === 'plant';
      const ids = pull ? pullable(state, box).map((o) => o.id) : (state.icebox ?? []);
      const things = ids.map((id) => state.objects.find((o) => o.id === id)).filter((o): o is SimState['objects'][number] => !!o);
      const n = things.length;
      if (n === 0) return hideFrom(0);
      // A row centred over the thing, slid in so every button stays inside the picture.
      const half = SIZE / 2 + 4;
      const rowW = (n - 1) * STEP;
      const left = Math.max(half, Math.min(width - half - rowW, at.x - rowW / 2));
      const y = Math.max(half, at.top - UP);
      things.forEach((o, i) => {
        const s = slot(i);
        const key = `${o.id}:${o.kind}:${o.state}:${thingIcon(o) ?? ''}`;
        if (s.key !== key) {
          s.key = key;
          s.id = o.id;
          const name = (THING_NAMES[o.kind] ?? o.kind).replace(/^(Bowl of |Glass urn of |Loaf of )/, (m) => m.toLowerCase());
          s.button.setAttribute('aria-label', pull ? (o.kind === 'flower' ? 'Pull off the flower' : 'Pull off a leaf') : `Take out the ${name.charAt(0).toLowerCase()}${name.slice(1)}`);
          const icon = thingIcon(o);
          if (icon) drawGarden(s, icon);
          else draw(s, state, o, time);
        }
        s.id = o.id;
        s.cmd = null;
        s.button.style.transform = `translate(${(left + i * STEP).toFixed(1)}px, ${y.toFixed(1)}px)`;
        s.button.hidden = false;
      });
      hideFrom(n);
    },
  };
}

/**
 * GF: a fish's or a bug's life force for its card: a small picture of its phase (an egg; young, small; adult, full size,
 * with its fins or its legs and feelers), then a bar that is an outline emptying from the right, never a grey fill, its
 * filled length exactly the force. Told by length and shape, never by colour alone.
 */
export function lifeBarHtml(kind: string, phase: string, force: number): string {
  const f = Math.max(0, Math.min(1, force));
  const fish = kind === 'goldfish';
  const body = fish ? '#f39a3a' : '#3d78c6';
  let pic: string;
  if (phase === 'egg') {
    pic = `<ellipse cx="14" cy="11" rx="5.5" ry="7" fill="${fish ? '#f6d9b8' : '#e2efe6'}"/><ellipse cx="12" cy="8" rx="2" ry="2.6" fill="#fff" opacity=".7"/>` + (fish ? '' : '<circle cx="16" cy="12" r="1.1" fill="#3fb2a6"/><circle cx="12.5" cy="14" r="1" fill="#3fb2a6"/>');
  } else {
    const k = phase === 'young' ? 0.62 : 1;
    const t = `translate(14 12) scale(${k})`;
    pic = fish
      ? `<g transform="${t}"><path d="M-9 0 L-13 -5 L-13 5 Z" fill="#f8c47e"/><ellipse cx="0" cy="0" rx="9" ry="6" fill="${body}"/><circle cx="5" cy="-1.5" r="1.3" fill="#2a2320"/></g>`
      : `<g transform="${t}"><g stroke="#3fb2a6" stroke-width="1.8" stroke-linecap="round"><path d="M-6 3 L-9 7 M0 4 L0 8 M6 3 L9 7"/></g><path d="M-10 4 A10 9 0 0 1 10 4 Z" fill="${body}"/><circle cx="9" cy="1" r="3" fill="#24467e"/><path d="M10 -1 L13 -6 M8 -1.5 L9.5 -7" stroke="#e2b23c" stroke-width="1.4" stroke-linecap="round"/></g>`;
  }
  const label = `${fish ? 'Goldfish' : 'Shuffle bug'}, ${phase}: life force ${Math.round(f * 100)} of 100`;
  return `<svg viewBox="0 0 28 22" width="18" height="14" aria-hidden="true">${pic}</svg><span class="track" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(f * 100)}"><span class="fill" style="width:${(f * 100).toFixed(1)}%"></span></span>`;
}
