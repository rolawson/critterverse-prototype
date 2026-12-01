// The Garden for the mock-up (research/hearth-garden.md, sections 3 and 11): open to the sky in front of the Hearth,
// with the flower garden on the left, the vine garden and the farm on the right. Look only: no game runs. The ground,
// hedge, gate and garden things are in garden-things.ts; plants, produce and animals come from plants.ts and animals.ts;
// the fountain is the game's own shape. Every spot is from layout.ts.

import { Group } from 'three';
import { createSim, defaultGenome } from '../core/index.ts';
import { SHAPES } from '../view3d/things3d.ts';
import { ANIMALS, BENCH, FOUNTAIN, PLANT_STAGES, PLANTS, POTS, PRODUCE } from './layout.ts';
import { animal } from './animals.ts';
import { appleTree, plant, produce, wrap } from './plants.ts';
import { place, tall } from './space.ts';
import { POT_SOIL, basket, bench, fence, groundY, hedge, path, pot, trellis, wateringCan, ground } from './garden-things.ts';

/** Does a plant at this stage stand tall enough to hide what is behind it? */
function standsTall(kind: string, stage: string): boolean {
  if (kind === 'corn' || kind === 'appletree') return true;
  if (kind === 'dayflower') return PLANT_STAGES.dayflower.indexOf(stage as never) >= PLANT_STAGES.dayflower.indexOf('young');
  return false;
}

/** How the Garden is built: for this mock-up (the default), or for the game's 3D page, which has its own fountain inside. */
export interface GardenOptions {
  /** Leave out the Garden's fountain (the game's own fountain stands where the rules put it, in the Hearth). */
  noFountain?: boolean;
  /**
   * GA, the game's 3D page: leave out what the game draws itself where the rules put it (the tomatoes, the dayflowers,
   * the shuffle bugs and their mound, the bug egg, the watering can, the basket and the pots), and draw the fence's gate
   * open (the Hearth takes in the Garden). The kinds the rules don't have yet stay as scenery.
   */
  game?: boolean;
}

/** What the game draws itself (GA): left out of the Garden's scenery on the game's page. */
const LIVE_PLANTS = new Set(['tomato', 'dayflower', 'melon', 'rosebush', 'corn', 'brassica', 'datulip']);
/** HT slice 2: loose things the game draws itself too (the apples are the rules', on the tree and fallen). */
const LIVE_PRODUCE = new Set(['tomato', 'dayflower', 'apple', 'cob', 'honey']);
// (HT slice 4: the hive, its bees, the warb and its nest are the rules' too; the honey by the hive is the rules' jar.)
const LIVE_ANIMALS = new Set(['shufflebug', 'mound', 'bugegg', 'hive', 'bee', 'warb', 'nest']);

export function buildGarden(opts: GardenOptions = {}): Group {
  const garden = new Group();
  garden.name = 'garden';
  const game = !!opts.game;
  garden.add(ground(), path(), hedge(), fence({ open: game, leaf: !game }), trellis(), bench());
  if (!game) garden.add(wateringCan(), basket());

  // The game's own fountain, shown once as the game would show it.
  const make = opts.noFountain ? undefined : SHAPES['fountain'];
  if (make) {
    const f = make();
    const s = createSim(1, defaultGenome(), 'roam');
    const o = s.objects.find((t) => t.kind === 'fountain') ?? s.objects[0];
    if (o) f.update(s, o, 0, 0);
    garden.add(place(f.group, FOUNTAIN.x, FOUNTAIN.z));
  }

  // The three pots on the bench: one empty, one with a picked rose, one with a picked dayflower.
  for (const p of game ? [] : POTS) {
    garden.add(place(pot(), p.x, p.z, BENCH.y));
    if (p.flower !== 'none') garden.add(place(produce(p.flower, 'picked'), p.x, p.z, BENCH.y + POT_SOIL));
  }

  // Every plant, each kind with its stages side by side, standing on its bed or ridge.
  PLANTS.forEach((p, i) => {
    if (game && LIVE_PLANTS.has(p.kind)) return;
    // (HT slice 2: on the game's page the tree is bare: its apples are the rules', drawn where the rules hang them.)
    const g = game && p.kind === 'appletree' ? wrap(appleTree(false)) : plant(p.kind, p.stage, i);
    garden.add(place(g, p.x, p.z, groundY(p.x, p.z)));
    if (standsTall(p.kind, p.stage)) {
      g.userData.fadeRadius = p.kind === 'appletree' ? 5 : 2;
      tall.push(g);
    }
  });

  // Loose things: picked, fallen, or in the basket.
  for (const p of PRODUCE) if (!game || !LIVE_PRODUCE.has(p.kind)) garden.add(place(produce(p.kind, p.stage), p.x, p.z, p.y ?? groundY(p.x, p.z)));

  // The animals and their homes.
  ANIMALS.forEach((a, i) => {
    if (game && LIVE_ANIMALS.has(a.kind)) return;
    const g = animal(a.kind, { carrying: a.note?.includes('carrying') ?? false, seed: i });
    g.rotation.y = a.turn ?? 0;
    garden.add(place(g, a.x, a.z, a.y > 0 ? a.y : groundY(a.x, a.z)));
  });

  return garden;
}
