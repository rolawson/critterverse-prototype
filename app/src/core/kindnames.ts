// What the player calls each kind of thing (the dashboard's "By thing" names, and the dashboard's edit mode).

import type { KindName } from './types.ts';

export const KIND_NAMES: Record<KindName, string> = {
  food: 'Apple',
  ball: 'Ball',
  bed: 'Bed',
  candle: 'Candle',
  jack: 'Jack-in-the-box',
  doll: 'Doll',
  lamp: 'Lava lamp',
  trampoline: 'Trampoline',
  hand: 'Your hand',
  platform: 'Floating platform',
  soup: 'Soup',
  jambox: 'Jambox',
  plant: 'Plant',
  urn: 'Water urn',
  critter: 'The other critter',
  // (H1.)
  torch: 'Torch',
  cauldron: 'Cauldron',
  // H2a.
  bread: 'Bread',
  breadbox: 'Bread box',
  fountain: 'Fountain',
  // (H2a's basket; the ice box since H3.)
  icebox: 'Ice box',
  // H2b.
  fruit: 'Fruit',
  // TE.
  leaf: 'Leaf',
  flower: 'Flower',
  // H3.
  fan: 'Fan bot',
  // GA: the Garden's plants, what they give, and its things.
  tomatoplant: 'Tomato plant',
  tomato: 'Tomato',
  dayflower: 'Dayflower',
  bloom: 'Dayflower bloom',
  seedhead: 'Seed head',
  seed: 'Seed',
  can: 'Watering can',
  basket: 'Basket',
  pot: 'Flower pot',
  // GB: the first animals.
  goldfish: 'Goldfish',
  shufflebug: 'Shuffle bug',
  egg: 'Egg',
  mound: 'Mound',
  // GF: the fence's gate.
  gate: 'Gate',
  // GF step B: the gong.
  gong: 'Gong',
  // HT: the stool, the bench, the candle lantern and the starfly jar.
  stool: 'Stool',
  bench: 'Bench',
  lantern: 'Candle lantern',
  jar: 'Starfly jar',
  // HT slice 2: the melon vine and its melon, the apple tree and its apples, the rose bush and its rose.
  melonvine: 'Melon vine',
  melon: 'Sweet melon',
  appletree: 'Apple tree',
  apple: 'Garden apple',
  rosebush: 'Rose bush',
  rose: 'Rose',
  // HT slice 3: the corn stalk and its cob, the brassica and its head, the datulip.
  cornstalk: 'Corn stalk',
  cob: 'Corn cob',
  brassica: 'Brassica',
  brassicahead: 'Brassica head',
  datulip: 'Datulip',
  // HT slice 4: the hive, the spotted bee, the humming warb, the honey jar, the warb feeder.
  hive: 'Beehive',
  bee: 'Spotted bee',
  warb: 'Humming warb',
  honeyjar: 'Honey jar',
  feeder: 'Warb feeder',
  // HT slice 5: the starfly.
  starfly: 'Starfly',
};
