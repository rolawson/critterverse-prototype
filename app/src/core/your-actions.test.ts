import { describe, it, expect } from 'vitest';
import { COMMANDS, TOGGLES, notYet } from './your-actions.ts';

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
  return `missing: [${missing.join(', ')}], extra: [${extra.join(', ')}]. Rob's rule (11/28): add it to COMMANDS in your-actions.ts with the critter's way to do it`;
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
    expect(notYet().map((n) => n.action)).toEqual([
      'torch (push or hit)',
      'candle (push or hit)',
      'jack (push or hit)',
      'icebox (push or hit)',
      'icebox (command)',
      'basket (command)',
      'plant (command)',
      'topUp (command)',
      'feedFish (command)',
      'pull (command)',
    ]);
  });
});
