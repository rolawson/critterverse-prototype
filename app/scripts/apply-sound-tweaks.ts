// Copies the shared sound tweaks (pass SQ, view/soundshare.ts) into sounds.json, so they become "the game's own" in every
// copy built from here on. HQ runs it whenever the phone copies are rebuilt (Rob, 11/28: "Shared, like the dial").
//
//   node scripts/apply-sound-tweaks.ts <doc.json> [sounds.json]
//
// <doc.json> is the `sound/tweaks` document saved from the page's database: { tweaks, at, updatedAt } at the top, or under
// `data`. It is made safe (sound/tweaks.ts, `sanitizeTweaks`), then written as `tweaks` and `tweaksUpdated` (an ISO time)
// into sounds.json (app/sounds.json unless another is named), keeping everything else and its order. It prints each sound
// that changed, in plain words.

import { fs, path, proc } from './naturalist/node.ts';
import { soundDef } from '../src/sound/catalog.ts';
import type { Tweak, Tweaks } from '../src/sound/tweaks.ts';
import { sanitizeTweaks } from '../src/sound/tweaks.ts';

const SHARE_WORDS: Record<number, string> = { 0.7: 'a little quieter', 0.5: 'half as loud', 0.35: 'a third as loud', 0.25: 'a quarter as loud' };

/** A tweak in plain words: "half as loud, at most once every 10 s", "off", or "as made". */
export function inWords(t: Tweak | undefined): string {
  if (!t || Object.keys(t).length === 0) return 'as made';
  const parts: string[] = [];
  if (t.off) parts.push('off');
  if (t.loud !== undefined) parts.push(SHARE_WORDS[t.loud] ?? `${Math.round(t.loud * 100)}% as loud`);
  if (t.gap !== undefined) parts.push(`at most once every ${t.gap} s`);
  return parts.join(', ');
}

/** Each sound whose tweak changed, as "Fan bot humming: half as loud". */
export function changes(before: Tweaks, after: Tweaks): string[] {
  const ids = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return ids
    .filter((id) => JSON.stringify(before[id] ?? {}) !== JSON.stringify(after[id] ?? {}))
    .map((id) => `${soundDef(id)?.label ?? id}: ${inWords(after[id])}`);
}

/** The tweaks and when, from the saved document (at the top or under `data`). */
export function fromDoc(doc: unknown): { tweaks: Tweaks; at: number } {
  const d = doc && typeof doc === 'object' ? (doc as Record<string, unknown>) : {};
  const body = d.data && typeof d.data === 'object' && !('tweaks' in d) ? (d.data as Record<string, unknown>) : d;
  const at = typeof body.at === 'number' && Number.isFinite(body.at) && body.at > 0 ? body.at : 0;
  return { tweaks: sanitizeTweaks(body.tweaks), at };
}

/** JSON as sounds.json is written: the top two levels a key a line, anything deeper on one line with spaces. */
export function format(v: unknown, depth = 0): string {
  const pad = '  '.repeat(depth + 1);
  const end = '  '.repeat(depth);
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const entries = Object.entries(v as Record<string, unknown>);
    if (entries.length === 0) return '{}';
    if (depth >= 2) return `{ ${entries.map(([k, x]) => `${JSON.stringify(k)}: ${format(x, depth + 1)}`).join(', ')} }`;
    return `{\n${entries.map(([k, x]) => `${pad}${JSON.stringify(k)}: ${format(x, depth + 1)}`).join(',\n')}\n${end}}`;
  }
  return JSON.stringify(v);
}

if (proc.argv[1]?.endsWith('apply-sound-tweaks.ts')) {
  const [docPath, soundsArg] = proc.argv.slice(2);
  if (!docPath) {
    console.log('Usage: node scripts/apply-sound-tweaks.ts <doc.json> [sounds.json]');
    proc.exitCode = 1;
  } else {
    const here = path.dirname(proc.argv[1]);
    const soundsPath = soundsArg ?? path.join(here, '..', 'sounds.json');
    const text = fs.readFileSync(docPath, 'utf8');
    const { tweaks, at } = fromDoc(JSON.parse(text.slice(Math.max(0, text.indexOf('{')))));
    const sounds = JSON.parse(fs.readFileSync(soundsPath, 'utf8')) as Record<string, unknown>;
    const before = sanitizeTweaks(sounds.tweaks);
    // (Replacing a key keeps its place; a new one goes at the end.)
    sounds.tweaks = tweaks;
    sounds.tweaksUpdated = at > 0 ? new Date(at).toISOString() : new Date().toISOString();
    fs.writeFileSync(soundsPath, `${format(sounds)}\n`);
    const lines = changes(before, tweaks);
    console.log(lines.length ? lines.join('\n') : 'No sound changed.');
    console.log(`Written to ${soundsPath} (tweaks as of ${sounds.tweaksUpdated}).`);
  }
}
