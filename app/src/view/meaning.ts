// What a word means, in plain terms (the Words list, the numbers card and the log's English): "the ball", "to push", "its name".

import type { MeaningKind } from '../core/index.ts';

/**
 * What a word means, in plain terms: "the ball", "to push", "its name", "feeling hungry", "its cry when hurt".
 * A known noun or verb reads with its "the" / "to"; a guess drops them ("maybe ball or push?").
 */
export function describeMeaning(kind: MeaningKind, name: string, known: boolean): string {
  switch (kind) {
    case 'noun':
      // (C1a: 'critter' is the other one in the room.)
      if (name === 'critter') return 'the other critter';
      return known ? `the ${name}` : name;
    case 'verb':
      return known ? `to ${name}` : name;
    case 'who':
      return 'its name';
    case 'feel':
      return `feeling ${name}`;
    // (H1: how things are, and its own body: "hot" = hot things, or feeling hot.)
    case 'trait':
      return known ? `${name} things` : name;
    case 'body':
      return name;
    default:
      // (Pass 15: its word for a cry works a little like the button.)
      return known ? `its cry when ${name} (said, it works a little like ${name === 'hurt' ? 'Scold' : 'Pat'})` : `its cry when ${name}`;
  }
}
