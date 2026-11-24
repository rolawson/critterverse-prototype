// Small pieces the page builds again and again (SC): a row of icons and pictures, a picture for a reference. Player text
// only ever goes in through textContent, never as markup.

import type { SimState } from '../core/index.ts';
import type { HintItem } from './hints.ts';
import { iconEl } from './icons.ts';
import type { IconName } from './icons.ts';
import { pictureFor } from './pictures.ts';
import type { PicRef } from './picref.ts';

export function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A picture element for a reference, or null when there is none to draw. */
export function picEl(s: SimState, ref: PicRef, className = '', px?: number): HTMLImageElement | null {
  const src = pictureFor(s, ref);
  if (!src) return null;
  const img = make('img', className);
  img.src = src;
  img.alt = '';
  if (px) {
    img.width = px;
    img.height = px;
  }
  return img;
}

/** Icons, pictures, the player's words and feeling labels, in order, into `parent`. */
export function putItems(parent: HTMLElement, s: SimState, items: readonly HintItem[], opts: { wordClass?: string; labelClass?: string; icon?: number; pic?: number; onSay?: (text: string) => void; onPress?: (what: 'pat' | 'scold') => void } = {}): void {
  for (const item of items) {
    if ('icon' in item) parent.append(iconEl(item.icon, opts.icon ?? 24));
    else if ('pic' in item) {
      const img = picEl(s, item.pic, '', opts.pic);
      if (img) parent.append(img);
    } else if ('say' in item) {
      // (A button, and it looks like one: a speech bubble and the words. Plain words are never boxed.)
      const b = make('button', 'hsay');
      b.type = 'button';
      b.append(iconEl('say', 20), make('span', '', item.say));
      b.setAttribute('aria-label', `Say ${item.say}`);
      b.addEventListener('click', () => opts.onSay?.(item.say));
      parent.append(b);
    } else if ('press' in item) {
      const b = make('button', `hpress ${item.press}`);
      b.type = 'button';
      b.append(iconEl(item.press, 26));
      b.setAttribute('aria-label', item.press === 'pat' ? 'Pat' : 'Scold');
      b.addEventListener('click', () => opts.onPress?.(item.press));
      parent.append(b);
    } else if ('word' in item) parent.append(make('span', opts.wordClass ?? 'hw', item.word));
    else parent.append(make('span', opts.labelClass ?? 'hl', item.label));
  }
}

export function putIcons(parent: HTMLElement, icons: readonly IconName[], px = 24): void {
  for (const name of icons) parent.append(iconEl(name, px));
}
