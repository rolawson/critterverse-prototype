// TU: Snap and Wag sit under the thing you tapped, inside the window, off its own button, and are told apart from each other.

import { describe, expect, it } from 'vitest';
import { createSim } from '../../core/index.ts';
import { badgeScale, badgeSpot, gestureAt, gestureSpot } from './overlays.ts';
import { STAGE_H, roomToPx, view } from './stage.ts';

describe('TU: Snap and Wag under a tapped thing', () => {
  it('stay inside the window, side by side, below the thing and clear of its own button', () => {
    const s = createSim(5, undefined, 'full');
    const was = { left: view.left, width: view.width, k: badgeScale.k };
    try {
      view.width = 563;
      badgeScale.k = 373 / 563;
      for (const o of s.objects) {
        if (!o.present || o.kind === 'hand') continue;
        const x = roomToPx(o.x);
        view.left = Math.max(0, x - 280);
        const b = gestureSpot(s, o, x)!;
        for (const p of [b.snap, b.wag]) {
          expect(p.x - p.w / 2).toBeGreaterThanOrEqual(view.left);
          expect(p.x + p.w / 2).toBeLessThanOrEqual(view.left + view.width);
          expect(p.y + p.h / 2).toBeLessThanOrEqual(STAGE_H);
          const badge = badgeSpot(s, o, x);
          if (badge) expect(Math.abs(badge.x - p.x) > p.w / 2 + 4 || Math.abs(badge.y - p.y) > p.h / 2 + 4, `${o.kind}'s own button`).toBe(true);
        }
        expect(b.wag.x - b.snap.x).toBeGreaterThanOrEqual(b.snap.w);
        expect(gestureAt(s, o.id, b.snap.x, b.snap.y)).toBe('snap');
        expect(gestureAt(s, o.id, b.wag.x, b.wag.y)).toBe('wag');
        expect(gestureAt(s, o.id, b.snap.x, b.snap.y - 200)).toBe(null);
        expect(gestureAt(s, null, b.snap.x, b.snap.y)).toBe(null);
      }
    } finally {
      view.left = was.left;
      view.width = was.width;
      badgeScale.k = was.k;
    }
  });
});
