import { describe, it, expect } from 'vitest';
import { COMMANDS, TOGGLES, NOTHING_TO_DO, notYet } from './your-actions.ts';
import { CLASS_DEFS } from './world.ts';

import src from './commands.ts?raw';

/** The text from the line that starts `start` to the next line that is just `}`. */
function bodyFrom(start: string): string {
  const lines = src.split('\n');
  const i = lines.findIndex((l) => l.startsWith(start));
  expect(i, `${start} not found in commands.ts`).toBeGreaterThanOrEqual(0);
  const j = lines.findIndex((l, k) => k > i && l === '}');
  return lines.slice(i, j + 1).join('\n');
}

function missingAndExtra(found: Set<string>, listed: string[]): string {
  const missing = [...found].filter((k) => !listed.includes(k));
  const extra = listed.filter((k) => !found.has(k));
  return `missing: [${missing.join(', ')}], extra: [${extra.join(', ')}]. Rob's rule (11/28): add it to COMMANDS in your-actions.ts with the critter's way to do it (a merging session: if a new Command came in from another branch, add its line to COMMANDS before you merge)`;
}

describe('YA: every player action has the critter\'s way', () => {
  it('lists every Command the game applies', () => {
    const body = bodyFrom('export function applyCommand');
    const found = new Set([...body.matchAll(/case '(\w+)':/g)].map((m) => m[1]!));
    const listed = Object.keys(COMMANDS);
    expect([...found].sort(), missingAndExtra(found, listed)).toEqual([...listed].sort());
  });

  it('lists every kind toggleThing handles', () => {
    const body = bodyFrom('function toggleThing');
    const found = new Set([...body.matchAll(/o\.kind === '(\w+)'/g)].map((m) => m[1]!));
    const listed = Object.keys(TOGGLES);
    expect([...found].sort(), missingAndExtra(found, listed).replace('COMMANDS', 'TOGGLES')).toEqual([...listed].sort());
  });

  // When pass CA gives the critter one of these, move it to `critter` in your-actions.ts and drop it here.
  it('says what the critter cannot do yet', () => {
    expect(notYet().map((n) => n.key)).toEqual([
      'toggle:torch',
      'toggle:candle',
      'toggle:jack',
      'toggle:icebox',
      'icebox',
      'basket',
      'plant',
      'topUp',
      'feedFish',
      'pull',
      'gate',
    ]);
  });

  it('every look says what the critter can do with it', () => {
    const empty = Object.entries(CLASS_DEFS).filter(([, d]) => Object.keys(d.affordances).length === 0).map(([k]) => k);
    const unsaid = empty.filter((k) => !(k in NOTHING_TO_DO));
    expect(unsaid, `no affordances and no reason: [${unsaid.join(', ')}]. Rob's rule (11/28): give it affordances in CLASS_DEFS (what the critter can do with it), or add it to NOTHING_TO_DO in your-actions.ts with why`).toEqual([]);
    const stale = Object.keys(NOTHING_TO_DO).filter((k) => !(k in CLASS_DEFS) || !empty.includes(k));
    expect(stale, `in NOTHING_TO_DO but not a class, or it has affordances now: take it off NOTHING_TO_DO: [${stale.join(', ')}]`).toEqual([]);
  });
});
