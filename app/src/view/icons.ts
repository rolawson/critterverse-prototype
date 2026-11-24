// The game's small drawings for actions and a few marks (SC). Made once from the design's SVG files and inlined, so the
// page needs no files for them. Ink on a clear ground; the action icons are the 17 verbs, and the rest are named below.
// Never told apart by colour: each is its own shape.

import type { VerbName } from '../core/index.ts';

export type IconName = VerbName | 'clock' | 'heart' | 'squeeze' | 'scold' | 'pat' | 'snap' | 'wag' | 'say' | 'learn' | 'doubt' | 'cry' | 'gone' | 'music' | 'hand' | 'unseen' | 'arrow' | 'sound';

interface Drawing {
  vb: string;
  body: string;
}

const DRAWINGS: Record<string, Drawing> = {
  'wait': { vb: '0 0 24 24', body: '<g fill="#2f2a25"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></g>' },
  'come': { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 12h10M8.500 8l4 4-4 4"/><circle cx="18.500" cy="12" r="3.200" fill="#2f2a25"/>' },
  'leave': { vb: '0 0 24 24', body: '<circle cx="5.500" cy="12" r="3.200" fill="#2f2a25"/><path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M11.500 12h10M17.500 8l4 4-4 4"/>' },
  'push': { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 12h7M9 6v12"/><rect x="13" y="7.500" width="8.500" height="9" rx="1.500" fill="#2f2a25"/>' },
  'hit': { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 2l2.300 5.200 5.300-2.300-2.300 5.300L22 12l-4.700 1.800 2.300 5.300-5.300-2.300L12 22l-2.300-5.200-5.300 2.300 2.300-5.300L2 12l4.700-1.800-2.300-5.300 5.300 2.300z"/>' },
  'eat': { vb: '0 0 24 24', body: '<path d="M20 6.200A9 9 0 1 0 20 17.800L12 12z" fill="#2f2a25"/><circle cx="12.500" cy="6.800" r="1.400" fill="#fffaf2"/><circle cx="20.500" cy="12" r="1.600" fill="#2f2a25"/>' },
  'rest': { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 19h20M4.500 19a7.500 8 0 0 1 15 0M8.500 15.500h1.800M13.700 15.500h1.800"/>' },
  'jump': { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3 21h18M6 17C7 4 15 4 17 13M13.800 10.600L17 13.500l2.600-3.300"/>' },
  'look': { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 12q10-12 20 0-10 12-20 0z"/><circle cx="12" cy="12" r="3" fill="#2f2a25"/>' },
  'grab': { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 9v5a8 7 0 0 0 16 0V9"/><circle cx="12" cy="12" r="3.600" fill="#2f2a25"/>' },
  'carry': { vb: '0 0 24 24', body: '<circle cx="8.500" cy="8" r="4" fill="#2f2a25"/><path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2.500 16h18M16.500 12.500l4 3.500-4 3.500"/>' },
  'drop': { vb: '0 0 24 24', body: '<circle cx="12" cy="5.500" r="3.700" fill="#2f2a25"/><path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 11.500v5M8.800 13.800L12 17l3.200-3.200M4 21h16"/>' },
  'sleep': { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 10h7l-7 9h7M14 3h6l-6 7.500h6"/>' },
  'wake up': { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 19h20M6.500 19a5.500 5.500 0 0 1 11 0M12 4v4M4 8.500l2.600 2.600M20 8.500l-2.600 2.600"/>' },
  'climb': { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3.500 2v20M11.500 2v20M3.500 7h8M3.500 12h8M3.500 17h8M18.500 20V5M15 8.500L18.500 5 22 8.500"/>' },
  'descend': { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3.500 2v20M11.500 2v20M3.500 7h8M3.500 12h8M3.500 17h8M18.500 4v15M15 15.500l3.500 3.500 3.500-3.500"/>' },
  'throw': { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2.500 3.200" d="M2.500 19C5 7 11 4 16 8"/><circle cx="19" cy="10.500" r="3.600" fill="#2f2a25"/>' },
  'clock': { vb: '0 0 24 24', body: '<circle cx="12" cy="12" r="9" fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 7v5l3.500 2"/>' },
  'heart': { vb: '0 0 24 24', body: '<path d="M12 21C2 14 3 5 8 5q3 0 4 3 1-3 4-3c5 0 6 9-4 16z" fill="#2f2a25"/>' },
  'squeeze': { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3 8v8M6.500 10v4M21 8v8M17.500 10v4"/><circle cx="12" cy="12" r="3.400" fill="#2f2a25"/>' },
  // A stop hand and an exclamation mark. (WB)
  'scold': { vb: '0 0 32 32', body: '<g transform="translate(1.2 3) scale(.84)"><path d="M8.6 15V8.6" fill="none" stroke="#2f2a25" stroke-width="6.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M13.8 14V4.6" fill="none" stroke="#2f2a25" stroke-width="6.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 14V5" fill="none" stroke="#2f2a25" stroke-width="6.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 15.5V9" fill="none" stroke="#2f2a25" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 22.5L3.8 18.4" fill="none" stroke="#2f2a25" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.8 16.8h11.2v7.2c0 1.8-1 3-2.8 3h-5.6c-1.8 0-2.8-1.2-2.8-3z" fill="none" stroke="#2f2a25" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.6 15V8.6" fill="none" stroke="#fbd9b8" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M13.8 14V4.6" fill="none" stroke="#fbd9b8" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 14V5" fill="none" stroke="#fbd9b8" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 15.5V9" fill="none" stroke="#fbd9b8" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 22.5L3.8 18.4" fill="none" stroke="#fbd9b8" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.8 16.8h11.2v7.2c0 1.8-1 3-2.8 3h-5.6c-1.8 0-2.8-1.2-2.8-3z" fill="none" stroke="#fbd9b8" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.8 15.8h11.2v8h-11.2z" fill="#fbd9b8"/><path d="M10.8 15.8h11.2v10.5h-11.2z" fill="#fbd9b8"/></g><path d="M27.6 7.5V16.78" fill="none" stroke="#c25a0a" stroke-width="4.64" stroke-linecap="round" stroke-linejoin="round"/><path d="M27.6 22.869999999999997v.01" fill="none" stroke="#c25a0a" stroke-width="5.22" stroke-linecap="round" stroke-linejoin="round"/>' },
  // A paw and a sparkle: "come to this". (WB)
  'snap': { vb: '0 0 32 32', body: '<g transform="translate(12.2 20.2) scale(1.25)"><ellipse cx="-6.4" cy="-1.6" rx="2.2" ry="2.9" transform="rotate(-25 -6.4 -1.6)" fill="#cfe1f5" stroke="#2f2a25" stroke-width="1.12"/><ellipse cx="-2.4" cy="-5.6" rx="2.3" ry="3.1" transform="rotate(-8 -2.4 -5.6)" fill="#cfe1f5" stroke="#2f2a25" stroke-width="1.12"/><ellipse cx="2.4" cy="-5.6" rx="2.3" ry="3.1" transform="rotate(8 2.4 -5.6)" fill="#cfe1f5" stroke="#2f2a25" stroke-width="1.12"/><ellipse cx="6.4" cy="-1.6" rx="2.2" ry="2.9" transform="rotate(25 6.4 -1.6)" fill="#cfe1f5" stroke="#2f2a25" stroke-width="1.12"/><path d="M0-1.2c2.8 0 5.6 3.3 5.6 5.9 0 2.3-2 2.6-3.3 2.3-1.5-.4-3.1-.4-4.6 0-1.3.3-3.3 0-3.3-2.3 0-2.6 2.8-5.9 5.6-5.9z" fill="#cfe1f5" stroke="#2f2a25" stroke-width="1.12" stroke-linejoin="round"/></g><g transform="translate(24.8 7.8) scale(1.2)"><path d="M0-5C.6-1.5 1.5-.6 5 0 1.5.6.6 1.5 0 5-.6 1.5-1.5.6-5 0-1.5-.6-.6-1.5 0-5z" fill="#2f6fb5" stroke="#2f2a25" stroke-width="1.17" stroke-linejoin="round"/></g>' },
  // A paw with a bar through it: "don't touch this". (WB)
  'wag': { vb: '0 0 32 32', body: '<g transform="translate(16 17.6) scale(1.42)"><ellipse cx="-6.4" cy="-1.6" rx="2.2" ry="2.9" transform="rotate(-25 -6.4 -1.6)" fill="#fbd9b8" stroke="#2f2a25" stroke-width="0.99"/><ellipse cx="-2.4" cy="-5.6" rx="2.3" ry="3.1" transform="rotate(-8 -2.4 -5.6)" fill="#fbd9b8" stroke="#2f2a25" stroke-width="0.99"/><ellipse cx="2.4" cy="-5.6" rx="2.3" ry="3.1" transform="rotate(8 2.4 -5.6)" fill="#fbd9b8" stroke="#2f2a25" stroke-width="0.99"/><ellipse cx="6.4" cy="-1.6" rx="2.2" ry="2.9" transform="rotate(25 6.4 -1.6)" fill="#fbd9b8" stroke="#2f2a25" stroke-width="0.99"/><path d="M0-1.2c2.8 0 5.6 3.3 5.6 5.9 0 2.3-2 2.6-3.3 2.3-1.5-.4-3.1-.4-4.6 0-1.3.3-3.3 0-3.3-2.3 0-2.6 2.8-5.9 5.6-5.9z" fill="#fbd9b8" stroke="#2f2a25" stroke-width="0.99" stroke-linejoin="round"/></g><path d="M6.5 6L25.5 27.5" fill="none" stroke="#fffdf8" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.5 6L25.5 27.5" fill="none" stroke="#c25a0a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' },
  // A hand stroking a heart. (WB)
  'pat': { vb: '0 0 32 32', body: '<g transform="translate(-.6 -1.8)"><path d="M23 8.5C17 5.2 10.5 7 4.6 12.3" fill="none" stroke="#2f2a25" stroke-width="7.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 14L15.5 15.6" fill="none" stroke="#2f2a25" stroke-width="5.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M23 8.8h6v3h-6z" fill="none" stroke="#2f2a25" stroke-width="8.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M23 8.5C17 5.2 10.5 7 4.6 12.3" fill="none" stroke="#cfe1f5" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 14L15.5 15.6" fill="none" stroke="#cfe1f5" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M23 8.8h6v3h-6z" fill="none" stroke="#cfe1f5" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 6.8h11v5h-10z" fill="#cfe1f5"/></g><g transform="translate(12 23.2) scale(1.5)"><path d="M0 5.2C-5.6 1.2-5.4-4-2.4-4.2-1-4.3-.2-3.2 0-2.5.2-3.2 1-4.3 2.4-4.2 5.4-4 5.6 1.2 0 5.2z" fill="#2f6fb5" stroke="#2f2a25" stroke-width="1" stroke-linejoin="round"/></g>' },
  // A speech bubble: something said.
  say: { vb: '0 0 24 24', body: '<path d="M3 5h18v11H12l-5 4v-4H3z" fill="none" stroke="#2f2a25" stroke-width="2" stroke-linejoin="round"/>' },
  // A star: a word learned.
  learn: { vb: '0 0 24 24', body: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" fill="none" stroke="#2f2a25" stroke-width="2" stroke-linejoin="round"/>' },
  // A question mark: unsure.
  doubt: { vb: '0 0 24 24', body: '<path d="M8 8.5a4 4 0 1 1 6 3.4c-1.4.9-2 1.5-2 3" fill="none" stroke="#2f2a25" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="19.5" r="1.4" fill="#2f2a25"/>' },
  // An exclamation: a cry.
  cry: { vb: '0 0 24 24', body: '<path d="M12 4v10" stroke="#2f2a25" stroke-width="3" stroke-linecap="round"/><circle cx="12" cy="19.5" r="1.7" fill="#2f2a25"/>' },
  // A cross: gone.
  gone: { vb: '0 0 24 24', body: '<path d="M6 6l12 12M18 6L6 18" stroke="#2f2a25" stroke-width="2.6" stroke-linecap="round"/>' },
  // A note: music.
  music: { vb: '0 0 24 24', body: '<path d="M9 18V5l10-2v13" fill="none" stroke="#2f2a25" stroke-width="2" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.8" fill="#2f2a25"/><circle cx="16.5" cy="16" r="2.8" fill="#2f2a25"/>' },
  // A hand: yours.
  hand: { vb: '0 0 24 24', body: '<path d="M7 12V6.5a1.5 1.5 0 0 1 3 0V11m0-5.5v-1a1.5 1.5 0 0 1 3 0V11m0-5a1.5 1.5 0 0 1 3 0v6m0-3.5a1.5 1.5 0 0 1 3 0V15c0 4-2.500 6-6 6s-5-1.500-7-5l-1.500-3a1.500 1.500 0 0 1 2.500-1.500z" fill="none" stroke="#2f2a25" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' },
  // An eye with a bar through it: it can't see that.
  unseen: { vb: '0 0 24 24', body: '<path fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 12q10-12 20 0-10 12-20 0z"/><circle cx="12" cy="12" r="3" fill="#2f2a25"/><path d="M4 20L20 4" stroke="#fffdf8" stroke-width="5" stroke-linecap="round"/><path d="M4 20L20 4" stroke="#2f2a25" stroke-width="2.2" stroke-linecap="round"/>' },
  // An arrow: then.
  arrow: { vb: '0 0 24 24', body: '<path d="M3 12h16m-5-5l5 5-5 5" fill="none" stroke="#2f2a25" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' },
  // Sound waves: a squeak, a noise.
  sound: { vb: '0 0 24 24', body: '<path d="M4 9v6h4l5 4V5L8 9z" fill="none" stroke="#2f2a25" stroke-width="2" stroke-linejoin="round"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" fill="none" stroke="#2f2a25" stroke-width="2" stroke-linecap="round"/>' },
};

/** The icon as an SVG string, a square of the given size. Our own constants only: never player text. */
export function iconSvg(name: IconName, px = 24): string {
  const d = DRAWINGS[name];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${d.vb}" width="${px}" height="${px}" aria-hidden="true" focusable="false">${d.body}</svg>`;
}

/** An icon as an element, for the page to put in a row or a button. */
export function iconEl(name: IconName, px = 24, className = 'ic'): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = className;
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = iconSvg(name, px);
  return span;
}

/** Is there an icon with this name? (The 17 verbs all have one: a test holds it to that.) */
export function hasIcon(name: string): name is IconName {
  return name in DRAWINGS;
}
