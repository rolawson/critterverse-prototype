// SC: the Pat and Scold buttons over a tapped critter never cover its face and never leave the window.

import { describe, expect, it } from 'vitest';
import { createSim } from '../../core/index.ts';
import { badgeScale, patBadgeSpot } from './overlays.ts';
import { view } from './stage.ts';

describe('SC: Pat and Scold over a critter', () => {
  it('sit on each side of it, and both on the open side near an edge', () => {
    const me = createSim(5, undefined, 'full').critters[0];
    const was = { left: view.left, width: view.width, k: badgeScale.k };
    try {
      view.left = 1000;
      view.width = 563;
      badgeScale.k = 373 / 563;
      for (let px = 1030; px <= 1533; px += 10) {
        const b = patBadgeSpot(me, px);
        for (const p of [b.pat, b.scold]) {
          expect(p.x - p.w / 2).toBeGreaterThanOrEqual(view.left);
          expect(p.x + p.w / 2).toBeLessThanOrEqual(view.left + view.width);
          // (Clear of the middle of its body.)
          expect(Math.abs(p.x - px) - p.w / 2).toBeGreaterThan(30);
        }
        // (About as big as a speech bubble, not a panel: 36 page pixels each way, a drawing and no word.)
        expect(b.pat.h * badgeScale.k).toBeCloseTo(36);
        expect(b.pat.w * badgeScale.k).toBeCloseTo(36);
        // (One beside the other, or one over the other: never on top of each other.)
        expect(Math.abs(b.pat.x - b.scold.x) >= b.pat.w || Math.abs(b.pat.y - b.scold.y) >= b.pat.h).toBe(true);
      }
    } finally {
      view.left = was.left;
      view.width = was.width;
      badgeScale.k = was.k;
    }
  });
});
