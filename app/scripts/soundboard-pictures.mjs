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

const all = JSON.parse(fs.readFileSync(path.join(root, '..', 'status', 'pictures', 'pictures.json'), 'utf8'));
const out = {};
const missing = [];
for (const id of want) {
  const p = (all.pictures || []).find((x) => x.id === id);
  if (p && typeof p.src === 'string') out[id] = p.src;
  else missing.push(id);
}
fs.writeFileSync(path.join(root, 'src', 'soundboard', 'pictures.json'), JSON.stringify(out) + '\n');
console.log(`wrote ${Object.keys(out).length} pictures` + (missing.length ? `; not found: ${missing.join(', ')}` : ''));
