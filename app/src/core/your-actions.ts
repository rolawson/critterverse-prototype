import type { ClassName, Command, KindName } from './types.ts';

/** How the critter does one of your actions (Rob's rule, 11/28). */
export type CritterWay =
  | { critter: string } // it can do it today: how
  | { notYet: string; you: string } // it can't yet; pass CA brings it: how it will, and what you do (for the dashboard)
  | { outOfReach: string } // a thing it can't reach
  | { yours: string } // your hand, words, pat, scold, edit mode: not a thing's button, stays yours
  | { debug: string } // a debugging tool
  | { perThing: true }; // 'toggle': see TOGGLES

/** Every player action (Command type) and the critter's way to do it. */
export const COMMANDS: Record<Command['type'], CritterWay> = {
  listen: { yours: 'Typing is the player talking.' },
  say: { yours: 'Words are the player\'s.' },
  pat: { yours: 'A pat is the player\'s hand.' },
  scold: { yours: 'A scolding is the player\'s.' },
  point: { yours: 'Pointing at a thing is the player\'s hand.' },
  snap: { yours: 'Snap is the player\'s gesture.' },
  wag: { yours: 'Wag is the player\'s gesture.' },
  call: { yours: '"Hey, you" is the player talking.' },
  select: { yours: 'Tapping a critter is the player\'s hand.' },
  feed: { yours: 'Holding food up to its mouth is the player\'s hand.' },
  unpoint: { yours: 'Taking back a pointing is the player\'s hand.' },
  seen: { yours: 'Whether the page is showing is not a thing\'s button.' },
  hold: { yours: 'Dragging a thing by hand is the player\'s hand.' },
  hand: { yours: 'Where the pointer is in the room is the player\'s hand.' },
  move: { yours: 'Picking up and putting down by hand is the player\'s hand.' },
  piece: { yours: 'Moving the stoop, ladder or a shelf is edit mode.' },
  forget: { yours: 'Wiping a word is a correction tool for the player.' },
  add: { yours: 'Bringing in another critter is the player\'s.' },
  toggle: { perThing: true },
  pick: { critter: 'Carrying a fruit, flower or seed head pulls it off the plant (HT slice 2: a melon off its vine, a low apple off the tree, a rose off its bush; the high apples are out of its reach and fall as they ripen; HT slice 3: a corn cob off its stalk, every one within its reach, and a brassica head).' },
  water: { critter: 'Putting the full can down by plants pours one of its pours there (GF: you pour by holding it still).' },
  pot: { critter: 'Putting a picked flower (a dayflower, or a fresh rose: HT slice 2) down by an empty pot.' },
  pushMound: { critter: 'Pushing the mound.' },
  // (HT slice 4: no new commands. What your hand does to the new things, by `move` and `hold`, the critter does by
  // carrying and putting down: the honey jar put down by the hive fills (not while in its paws); a tomato, a small fruit or
  // the honey jar put down by the warb feeder goes in; a honey is eaten from the jar by biting it; the hive is knocked by
  // pushing or hitting it. The bees and the warb are out of everyone's reach in the air; the nest's eggs are out of reach.)
  icebox: { notYet: 'Put a thing down at the ice box to store it; pick from it to take one out.', you: 'Put a thing in the ice box, or take one out' },
  basket: { notYet: 'The same at the basket.', you: 'Put a thing in the basket, or take one out' },
  plant: { notYet: 'Put a seed down on the bed\'s soil.', you: 'Plant a seed' },
  topUp: { notYet: 'Put the full can down by the fishbowl.', you: 'Top up the fishbowl' },
  feedFish: { notYet: 'Food it drops in the bowl counts as the button.', you: 'Feed the fish' },
  pull: { notYet: 'Picking a leaf or the flower off the tea plant pulls it.', you: 'Pull a leaf or the flower off the tea plant' },
  // GF (11/29): the gate, the fishbowl's and the gong's Move, the bug's pat, the gong.
  ring: { critter: 'Hitting the gong rings it.' },
  moveBowl: { yours: 'Moving it by hand is the player\'s hand.' },
  moveGong: { yours: 'Moving it by hand is the player\'s hand.' },
  patBug: { yours: 'A pat is the player\'s hand.' },
  // HT slice 5 (11/30): the sun-and-moon button. A starfly is picked up and put down (by `move` and `hold`) like any small
  // thing: a critter carries one when it flies low enough to reach, and putting it down by an empty starfly jar at night
  // puts it in, as your hand does.
  night: { yours: 'The sun-and-moon button is the player\'s, like the harm dial: it is not a thing in the world, so no critter presses it.' },
  gate: { notYet: 'Pushing the open gate shuts it (pushing a shut one opens it today); the latch that locks and unlocks it is up out of its reach.', you: 'Shut, lock or unlock the gate' },
};

/** The 'toggle' command, kind by kind: every kind toggleThing handles. */
export const TOGGLES: Partial<Record<KindName, CritterWay>> = {
  doll: { critter: 'Pushing or hitting it squeaks it.' },
  jambox: { critter: 'Pushing or hitting it starts or stops it.' },
  breadbox: { critter: 'Pushing or hitting it presses it.' },
  lamp: { critter: 'Pushing or hitting it switches it.' },
  torch: { notYet: 'Push or hit it to light it or put it out.', you: 'Light the torch, or put it out' },
  candle: { notYet: 'Hit it while lit to put it out (it still burns). Lighting it by hand is debug only: it lights from the torch.', you: 'Blow out a candle' },
  jack: { notYet: 'Push it, open, to shut it.', you: 'Shut the jack' },
  icebox: { notYet: 'Push or hit it to switch it.', you: 'Switch the ice box on or off' },
  fan: { outOfReach: 'It hangs in the air; the rope (RO) brings it in reach.' },
  urn: { debug: 'The refill.' },
  soup: { debug: 'The refill.' },
  // HT (11/29): the candle lantern's button puts it out; lit by bringing a flame near, by you or a critter.
  lantern: { critter: 'Hitting it while lit puts it out (no burn: the flame is behind glass); carried to a flame, a lit candle or another lit lantern, it lights.' },
};

/**
 * What the critter can't do yet, for the things tab (TA) and pass CA: one line each.
 * When pass CA gives the critter one of these, move it to `critter` above and it drops out of this list.
 */
export function notYet(): { key: string; you: string; how: string }[] {
  const out: { key: string; you: string; how: string }[] = [];
  for (const [kind, way] of Object.entries(TOGGLES)) {
    if (way && 'notYet' in way) out.push({ key: `toggle:${kind}`, you: way.you, how: way.notYet });
  }
  for (const [type, way] of Object.entries(COMMANDS)) {
    if ('notYet' in way) out.push({ key: type, you: way.you, how: way.notYet });
  }
  return out;
}

// Rob's rule (11/28): a critter can do anything you can do to a thing with its buttons, if it can reach it. A look the
// critter can do nothing with (empty `affordances` in CLASS_DEFS) says why here, or the tests fail.
export const NOTHING_TO_DO: Partial<Record<ClassName, string>> = {
  'fan bot': 'it hangs in the air, out of its reach; the rope (RO) brings it in reach',
  'turning fan bot': 'it hangs in the air, out of its reach (it cools the air and blows out flames, but there is nothing to touch); the rope (RO) brings it in reach',
};
