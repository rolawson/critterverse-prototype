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
    const s: Slot = { button, canvas, id: -1, key: '' };
    button.addEventListener('click', () => {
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
    }
  };

  return {
    place(state, open, at, width, time) {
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
        const key = `${o.id}:${o.kind}:${o.state}`;
        if (s.key !== key) {
          s.key = key;
          s.id = o.id;
          const name = (THING_NAMES[o.kind] ?? o.kind).replace(/^(Bowl of |Glass urn of |Loaf of )/, (m) => m.toLowerCase());
          s.button.setAttribute('aria-label', pull ? (o.kind === 'flower' ? 'Pull off the flower' : 'Pull off a leaf') : `Take out the ${name.charAt(0).toLowerCase()}${name.slice(1)}`);
          draw(s, state, o, time);
        }
        s.id = o.id;
        s.button.style.transform = `translate(${(left + i * STEP).toFixed(1)}px, ${y.toFixed(1)}px)`;
        s.button.hidden = false;
      });
      hideFrom(n);
    },
  };
}
