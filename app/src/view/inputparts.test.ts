import { describe, expect, it } from 'vitest';
import { CLASSES, DRIVES, VERBS } from '../core/index.ts';
import { decisionInputLabels } from '../core/brain.ts';
import { hasIcon } from './icons.ts';
import { inputItems } from './inputparts.ts';

describe('SC: reasons as pictures', () => {
  it('turns every input the brain has into pictures, icons and feeling labels, and never a thing\'s name', () => {
    const other = { id: 1, sig: '1.x' };
    for (const raw of decisionInputLabels()) {
      const items = inputItems(raw, other);
      for (const item of items) {
        if ('label' in item) expect([...DRIVES.map((d) => ({ hunger: 'hungry', tiredness: 'tired', boredom: 'bored', loneliness: 'lonely', distress: 'upset', pain: 'sore', fear: 'scared' })[d]), 'habit']).toContain(item.label);
        if ('icon' in item) expect(hasIcon(item.icon), `${raw}: ${item.icon}`).toBe(true);
      }
    }
  });
  it('shows a feeling and a picture for "feeling hungry and seeing the ball"', () => {
    const items = inputItems('feel:hunger+see:ball', null);
    expect(items[0]).toEqual({ label: 'hungry' });
    expect(items[1]).toEqual({ pic: { type: 'thing', kind: 'ball', look: '' } });
    expect(CLASSES).toContain('ball');
    expect(VERBS).toContain('push');
  });
});
