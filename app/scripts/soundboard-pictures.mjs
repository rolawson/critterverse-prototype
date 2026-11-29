// Sound board pictures: copies the pictures the board shows out of the dashboard's picture file into
// src/soundboard/pictures.json as { id: src }. Run from app/: node scripts/soundboard-pictures.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const catalog = fs.readFileSync(path.join(root, 'src/sound/catalog.ts'), 'utf8');
const want = new Set(['critter-content', 'critter-pain', 'critter-fear', 'fountain', 'jambox-playing']);
for (const m of catalog.matchAll(/\bpic:\s*'([^']+)'/g)) want.add(m[1]);

// Pictures the dashboard has none of (SN part 3): drawn here in the game's way, lit from the upper left, no outlines.
// The Hearth's slide: a polished wooden chute from a deck's edge down to the ground, rails along both sides.
const SLIDE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
<defs>
<linearGradient id="w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9b483"/><stop offset="1" stop-color="#9c7246"/></linearGradient>
<linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b48a5c"/><stop offset="1" stop-color="#6f4e2e"/></linearGradient>
<linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c49a68"/><stop offset="1" stop-color="#8a6440"/></linearGradient>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf1e2"/><stop offset="1" stop-color="#f4e3cb"/></linearGradient>
</defs>
<rect width="120" height="120" fill="url(#bg)"/>
<rect y="96" width="120" height="24" fill="#ecd9bd"/>
<ellipse cx="66" cy="108" rx="46" ry="5" fill="#000" opacity="0.12"/>
<rect x="10" y="22" width="34" height="9" rx="3" fill="url(#d)"/>
<rect x="14" y="31" width="5" height="76" rx="2" fill="url(#r)"/>
<rect x="36" y="31" width="5" height="76" rx="2" fill="url(#r)"/>
<path d="M38 26 L106 96 Q110 101 104 104 L96 106 L30 38 Z" fill="url(#w)"/>
<path d="M38 26 L106 96" stroke="#f2dcb8" stroke-width="3" stroke-linecap="round" opacity="0.8" fill="none"/>
<path d="M30 38 L96 106" stroke="#7a5532" stroke-width="4" stroke-linecap="round" fill="none"/>
</svg>`;
const EXTRA = { slide: 'data:image/svg+xml;base64,' + Buffer.from(SLIDE_SVG).toString('base64') };

const all = JSON.parse(fs.readFileSync(path.join(root, '..', 'status', 'pictures', 'pictures.json'), 'utf8'));
const out = {};
const missing = [];
for (const id of want) {
  const p = (all.pictures || []).find((x) => x.id === id);
  if (p && typeof p.src === 'string') out[id] = p.src;
  else if (EXTRA[id]) out[id] = EXTRA[id];
  else missing.push(id);
}
fs.writeFileSync(path.join(root, 'src', 'soundboard', 'pictures.json'), JSON.stringify(out) + '\n');
console.log(`wrote ${Object.keys(out).length} pictures` + (missing.length ? `; not found: ${missing.join(', ')}` : ''));
