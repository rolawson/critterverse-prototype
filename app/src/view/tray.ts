// The actions tray (SC): Pat and Scold, then a picture for each thing in this room that has a button. Each tile is the game's
// own drawing of the thing in the look it has, with the player's own word for it under it once the chosen critter has
// learned one; a thing that is on has a thick outline and a dot, never colour alone.

import type { KindName, SimState } from '../core/index.ts';
import { selectedCritter } from '../core/index.ts';
import { iconEl } from './icons.ts';
import { make } from './parts.ts';
import { critterPicture, lookOf, thingPicture } from './pictures.ts';
import { knownWordForKind } from './wordsfor.ts';

type Obj = SimState['objects'][number];

interface Tile {
  kind: KindName;
  /** Only with debug on (the candle's light, the soup's refill and the urn's refill are debugging tools). */
  debug?: boolean;
  /** Is it on (a thick outline and a dot)? */
  on: (o: Obj) => boolean;
  /** What a screen reader says: today's sentence, which names the thing. */
  label: (o: Obj, s: SimState) => string;
  /** Switched off, and why not. */
  off?: (o: Obj, s: SimState, debug: boolean) => boolean;
}

const TILES: Tile[] = [
  { kind: 'torch', on: (o) => o.state === 'lit', label: (o) => (o.state === 'lit' ? 'Put the torch out' : 'Light the torch') },
  { kind: 'jack', on: () => false, label: (o) => (o.state === 'open' ? 'Shut the jack-in-the-box: it popped!' : "Shut the jack-in-the-box. It's shut now: it pops when your pet pushes, hits or picks it up."), off: (o) => o.state !== 'open' },
  {
    kind: 'doll',
    on: () => false,
    label: (o, s) => (heldBy(s, o) ? "Squeeze the doll (not while it's holding it)" : 'Squeeze the doll: it squeaks'),
    off: (o, s) => !o.present || heldBy(s, o),
  },
  { kind: 'jambox', on: (o) => o.state === 'playing', label: (o) => (o.state === 'playing' ? 'Turn the music off' : 'Play music for a minute') },
  { kind: 'lamp', on: (o) => o.state === 'on', label: (o) => (o.state === 'on' ? 'Switch the lava lamp off' : 'Switch the lava lamp on') },
  { kind: 'breadbox', on: () => false, label: (o) => (o.state === 'given' ? 'Press the bread box (a loaf is out, so it will only clunk)' : 'Press the bread box: a loaf of bread comes out') },
  { kind: 'icebox', on: (o) => o.state === 'on', label: (o) => (o.state === 'on' ? 'Switch the ice box off' : 'Switch the ice box on') },
  { kind: 'fan', on: (o) => o.state !== 'off', label: (o) => (o.state === 'off' ? 'Switch the fan bot on' : o.state === 'on' ? 'Send the fan bot flying along the room' : 'Switch the fan bot off') },
  { kind: 'candle', debug: true, on: (o) => o.state === 'lit', label: (o) => (o.state === 'lit' ? 'Blow the candle out' : 'Light the candle (debug)'), off: (o, _s, debug) => o.state !== 'lit' && !debug },
  { kind: 'soup', debug: true, on: () => false, label: (o) => (o.state === 'empty' ? 'Refill the soup bowl (debug)' : 'Refill the soup bowl (debug; it is full)'), off: (o) => o.state !== 'empty' },
  {
    kind: 'urn',
    debug: true,
    on: () => false,
    label: (_o, s) => (s.urn.drinks === 0 ? 'Refill the water urn (it is empty)' : 'Top up the water urn'),
    off: (_o, s) => s.urn.drinks >= s.critters[0].genome.world.urnDrinks,
  },
];

function heldBy(s: SimState, o: Obj): boolean {
  return s.critters.some((c) => c.pet.holding === o.id);
}

export class Tray {
  private readonly buttons = new Map<KindName, { button: HTMLButtonElement; img: HTMLImageElement; word: HTMLSpanElement; key: string }>();
  private portraitKey = '';

  private readonly root: HTMLElement;
  private readonly tiles: HTMLElement;
  private readonly portrait: HTMLImageElement;

  /** `press` is what a tile does: the page sends the toggle (and checks debug and that someone is alive). */
  constructor(root: HTMLElement, tiles: HTMLElement, portrait: HTMLImageElement, press: (kind: KindName) => void) {
    this.root = root;
    this.tiles = tiles;
    this.portrait = portrait;
    for (const t of TILES) {
      const button = make('button', 'th') as HTMLButtonElement;
      button.type = 'button';
      button.hidden = true;
      const img = make('img');
      img.alt = '';
      const word = make('span', 'tw');
      const dot = make('i');
      dot.hidden = true;
      button.append(img, word, dot);
      button.addEventListener('click', () => press(t.kind));
      this.tiles.append(button);
      this.buttons.set(t.kind, { button, img, word, key: '' });
    }
    // Pat and Scold get their icons once.
    document.getElementById('pat-ic')?.append(iconEl('pat', 32));
    document.getElementById('scold-ic')?.append(iconEl('scold', 32));
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  show(on: boolean): void {
    this.root.hidden = !on;
  }

  update(s: SimState, debug: boolean): void {
    if (this.root.hidden) return;
    const me = selectedCritter(s);
    const key = `${me.id}|${JSON.stringify(me.genome.look).length}`;
    if (this.portraitKey !== key || !this.portrait.src) {
      const src = critterPicture(me);
      if (src) {
        this.portrait.src = src;
        this.portrait.alt = '';
        this.portraitKey = key;
      }
    }
    for (const t of TILES) {
      const slot = this.buttons.get(t.kind)!;
      const o = s.objects.find((x) => x.kind === t.kind);
      const shown = !!o && (!t.debug || debug);
      slot.button.hidden = !shown;
      if (!shown || !o) continue;
      const look = lookOf(o);
      const k = `${t.kind}|${look}`;
      if (slot.key !== k) {
        const src = thingPicture(s, t.kind, look);
        if (src) {
          slot.img.src = src;
          slot.key = k;
        }
      }
      const word = knownWordForKind(me, t.kind) ?? '';
      if (slot.word.textContent !== word) slot.word.textContent = word;
      const on = t.on(o);
      slot.button.classList.toggle('on', on);
      slot.button.querySelector('i')!.hidden = !on;
      slot.button.setAttribute('aria-pressed', String(on));
      slot.button.disabled = !!t.off?.(o, s, debug);
      const label = t.label(o, s);
      if (slot.button.getAttribute('aria-label') !== label) slot.button.setAttribute('aria-label', label);
    }
  }
}
