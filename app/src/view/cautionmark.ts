// The mark for Caution (CN) on the sore and scared bars: a yield sign with a "!" (Rob, 11/24). Solid ink while the critter
// moves away from what hurt or scared it; outlined while it is only wary. Ink and the card's own color, a shape and not a
// color, with a halo so it reads over the fill. To change the drawing, change `SIGN` and `bang`.

import type { Thinking } from '../core/index.ts';

type Caution = Thinking['caution'];

const NS = 'http://www.w3.org/2000/svg';
const SIGN = 'M1 1 H13 L7 12.2 Z';

function shape(tag: string, attrs: Record<string, string>): SVGElement {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

const bang = (color: string): SVGElement[] => [
  shape('path', { d: 'M7 3 V5.9', stroke: color, 'stroke-width': '1.6', 'stroke-linecap': 'round' }),
  shape('circle', { cx: '7', cy: '8.1', r: '0.95', fill: color }),
];

/** What the mark looks like for this feeling now: none, solid (moving away) or outlined (wary). */
export function cautionLook(c: Caution, feeling: string): 'none' | 'solid' | 'outline' {
  if (!c || !(feeling === 'fear' ? c.fear : feeling === 'pain' ? c.pain : false)) return 'none';
  return c.away ? 'solid' : 'outline';
}

/** What it says aloud: "cautious, 12 seconds left". */
export function cautionSaid(c: Caution): string {
  const sec = Math.max(1, Math.ceil(c?.secLeft ?? 0));
  return `cautious, ${sec} ${sec === 1 ? 'second' : 'seconds'} left`;
}

/** The mark itself, drawn 1:1 in the small bars. Hidden until `setCautionMark`. */
export function cautionMark(): SVGElement {
  const svg = shape('svg', { class: 'cmark', viewBox: '-1 -1 16 15.4', width: '16', height: '15.4', 'aria-hidden': 'true', hidden: '' });
  svg.dataset.look = 'none';
  return svg;
}

/** Show it as it is now. Draws only when the look changes. */
export function setCautionMark(svg: SVGElement, look: 'none' | 'solid' | 'outline'): void {
  if (svg.dataset.look === look) return;
  svg.dataset.look = look;
  svg.toggleAttribute('hidden', look === 'none');
  if (look === 'none') return svg.replaceChildren();
  const solid = look === 'solid';
  svg.replaceChildren(
    shape('path', { d: SIGN, fill: 'var(--card)', stroke: 'var(--card)', 'stroke-width': '3.4', 'stroke-linejoin': 'round' }),
    shape('path', { d: SIGN, fill: solid ? 'var(--ink)' : 'var(--card)', stroke: 'var(--ink)', 'stroke-width': '1.5', 'stroke-linejoin': 'round' }),
    ...bang(solid ? 'var(--card)' : 'var(--ink)'),
  );
}
