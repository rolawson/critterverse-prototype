// Reads the play reports (view/lives.ts) and prints what they say about how critters live and die.
//
//   node scripts/read-lives.ts <file or folder> ...
//
// A file can be a report someone pasted ("Critterverse play report" and its JSON), or a document saved from the page's
// database (lives/<player>/life/<life>.json). A folder is read all the way down. Anything that isn't a record is skipped.

import { fs as files, path, proc } from './naturalist/node.ts';
import type { LifeRecord } from '../src/view/lives.ts';

const fs = files as typeof files & { readdirSync(p: string): string[]; statSync(p: string): { isDirectory(): boolean } };

interface Found {
  life: LifeRecord;
  player: string;
}

/** Every record in a parsed file, however deep it was saved. */
export function recordsIn(value: unknown, out: LifeRecord[] = []): LifeRecord[] {
  if (Array.isArray(value)) for (const v of value) recordsIn(v, out);
  else if (value && typeof value === 'object') {
    const r = value as Partial<LifeRecord>;
    if (r.v === 1 && typeof r.id === 'string' && typeof r.ageSec === 'number' && Array.isArray(r.curve) && Array.isArray(r.lowSec)) out.push(r as LifeRecord);
    else for (const v of Object.values(value)) recordsIn(v, out);
  }
  return out;
}

/** The newest copy of each life (one sent twice, or pasted and sent, counts once). */
export function newest(found: Found[]): Found[] {
  const by = new Map<string, Found>();
  for (const f of found) {
    const had = by.get(f.life.id);
    if (!had || f.life.ageSec > had.life.ageSec) by.set(f.life.id, { ...f, player: had && !had.player.startsWith('pasted') ? had.player : f.player });
    else if (had.player.startsWith('pasted')) had.player = f.player;
  }
  return [...by.values()].sort((a, b) => (a.life.startedAt < b.life.startedAt ? -1 : 1));
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? NaN : s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}

const mins = (sec: number): string => (Number.isNaN(sec) ? '-' : `${(sec / 60).toFixed(1)} min`);

/** Meals and empty-room time, from the records that count them (before 11/23's fix only tries were counted). */
function fed(ls: LifeRecord[]): string {
  const counted = ls.filter((r) => r.meals !== undefined);
  const sec = counted.reduce((n, r) => n + r.ageSec, 0);
  if (sec === 0) return '; meals not counted';
  const per = (counted.reduce((n, r) => n + (r.meals ?? 0), 0) / sec) * 60;
  const bare = Math.round((counted.reduce((n, r) => n + (r.noFoodSec ?? 0), 0) / sec) * 100);
  return `; ${per.toFixed(2)} real meals, nothing to eat out ${bare}% of the time (${counted.length} of ${ls.length} lives count these)`;
}

export function describe(found: Found[]): string[] {
  const all = newest(found);
  const odd = all.filter((f) => f.life.odd || f.life.midLife);
  const lives = all.filter((f) => !f.life.odd && !f.life.midLife).map((f) => f.life);
  const lines = [`${all.length} lives from ${new Set(all.map((f) => f.player)).size} player(s); ${odd.length} set aside (sped up, debug tools on, or already alive when its record began)`];
  const group = (name: string, ls: LifeRecord[]): void => {
    if (ls.length === 0) return;
    const died = ls.filter((r) => r.ended === 'died');
    const causes = new Map<string, number>();
    for (const r of died) causes.set(r.diedOf ?? '?', (causes.get(r.diedOf ?? '?') ?? 0) + 1);
    const sec = ls.reduce((n, r) => n + r.ageSec, 0);
    const rate = (f: (r: LifeRecord) => number): string => (sec > 0 ? ((ls.reduce((n, r) => n + f(r), 0) / sec) * 60).toFixed(2) : '-');
    const low = sec > 0 ? Math.round((ls.reduce((n, r) => n + Math.max(...r.lowSec), 0) / sec) * 100) : 0;
    lines.push(
      `${name}: ${ls.length} lives, ${died.length} died${died.length ? ` (${[...causes].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(', ')}), median age at death ${mins(median(died.map((r) => r.ageSec)))}` : ''}`,
      `   first low state at ${mins(median(ls.flatMap((r) => (r.firstLow ? [r.firstLow.sec] : []))))} (median); in its worst low state ${low}% of the time`,
      `   a minute: ${rate((r) => r.said)} lines said to it, ${rate((r) => r.pats)} pats, ${rate((r) => r.falls)} falls${fed(ls)}`,
    );
  };
  group('All', lives);
  // (A lesson every 15 s is 4 a minute: the line the 11/23 simulations drew.)
  group('Taught hard (4 or more lines a minute)', lives.filter((r) => r.ageSec >= 60 && (r.said / r.ageSec) * 60 >= 4));
  group('Taught lightly or not at all', lives.filter((r) => r.ageSec >= 60 && (r.said / r.ageSec) * 60 < 4));
  const builds = new Map<string, LifeRecord[]>();
  for (const r of lives) for (const b of r.builds.slice(-1)) builds.set(b, [...(builds.get(b) ?? []), r]);
  if (builds.size > 1) for (const [b, ls] of builds) group(`Build ${b}`, ls);
  const places = new Map<string, LifeRecord[]>();
  for (const r of lives) places.set(r.where ?? 'not said', [...(places.get(r.where ?? 'not said') ?? []), r]);
  if (places.size > 1) for (const [w, ls] of places) group(`Played on: ${w}`, ls);
  return lines;
}

function read(p: string, out: Found[]): void {
  if (fs.statSync(p).isDirectory()) {
    for (const name of fs.readdirSync(p)) read(path.join(p, name), out);
    return;
  }
  const text = fs.readFileSync(p, 'utf8');
  const at = text.indexOf('{');
  if (at < 0) return;
  try {
    const player = /lives\/([^/]+)\/life\//.exec(p)?.[1] ?? `pasted ${p}`;
    for (const life of recordsIn(JSON.parse(text.slice(at)))) out.push({ life, player });
  } catch {
    console.log(`(skipped, not a report: ${p})`);
  }
}

if (proc.argv[1]?.endsWith('read-lives.ts')) {
  const found: Found[] = [];
  for (const p of proc.argv.slice(2)) read(p, found);
  if (proc.argv.length < 3) console.log('Usage: node scripts/read-lives.ts <file or folder> ...');
  else for (const line of describe(found)) console.log(line);
}
