// What the Garden's living things and things are to a critter (GA, GB; L3): a thing like any other. It sees each, hears
// its word, can carry the small ones and eat the edible ones. Its numbers are the kinds' (kinds.ts `CRITTER_EFFECTS`), so
// the dashboard edits them in one place. Read by world.ts `CLASS_DEFS`.
//
// A critter isn't born knowing a tomato is food: it finds out by eating one (IN6). Eating a bug is learned, never
// instinct (Rob, 11/28): nothing here, and nothing in the genome, gives it an urge to.

import type { Affordance, ClassDef } from '../world.ts';
import type { Genome } from '../genome.ts';
import { APPLE, APPLE_FILL, BEE, BRASSICA, BRASSICA_GROWS, CORN, CRITTER_EFFECTS as E, DAYFLOWER, FEEDER_DEF, GARDEN_THINGS, GOLDFISH, HIVE_DEF, HONEY_JAR_DEF, LIKE_BREAD, MELON, NEST_DEF, ROSE, ROSE_BUSH, SHUFFLEBUG, SHUFFLEBUG_ROCK as ROCK, SONG, STARFLY, STARFLY_DEF, STING, TOMATO, WARB, type AnimalKind } from './kinds.ts';
import { SWEET, sweetEat } from '../sweet.ts';

const nudge = (what: string) => ({ push: { physical: 'nudge' as const, note: `nudged the ${what}` }, hit: { physical: 'nudge' as const, note: `knocked the ${what}` } });
const throwIt = (what: string) => ({ throw: { physical: 'throw' as const, note: `threw the ${what}` } });
const mins = (sec: number): string => `${Math.round((sec / 60) * 10) / 10} minutes`;

/**
 * HT slice 2, looking at plants (Rob, 11/29): a flowering plant eases upset (`flowerLook`), the dayflower a little more by
 * day (`byDay`); no plant eases boredom. A potted one eases a bit of loneliness too: the houseplant in flower's numbers,
 * each second it looks (world.ts 'plant in flower').
 */
const flowerLook = (what: string, dayflower = false) => ({ look: { drives: { ...E.flowerLook }, ...(dayflower ? { byDay: { ...E.dayflowerByDay } } : {}), note: `gazed at the ${what}` } });
const pottedLook = (what: string) => ({
  look: (g: Genome): Affordance => ({ drivesPerSec: { distress: -g.world.plantLookCalmPerSec, loneliness: -g.world.plantLookCompanyPerSec }, note: `looked at the ${what}` }),
});

/**
 * HT slice 2, watching animals (Rob, 11/29: "All animals ease loneliness"): one rule for every animal, the bee, the warb
 * and the starfly to come. Watching it eases loneliness (`E.animalWatch`, times its kind's `watch.lonelyTimes`); if it
 * moves about, and is moving (not curled up, not dead), boredom too; then its own `watch.more`. `times`: two fish, twice.
 */
export function watchAnimal(k: AnimalKind, moving: boolean, times = 1): Partial<Record<keyof typeof E.animalWatch | 'distress' | 'hunger', number>> {
  const out: Record<string, number> = { loneliness: E.animalWatch.loneliness * k.watch.lonelyTimes };
  if (k.watch.moves && moving) out.boredom = E.animalWatch.boredom;
  for (const [d, v] of Object.entries(k.watch.more ?? {})) out[d] = (out[d] ?? 0) + v!;
  return Object.fromEntries(Object.entries(out).map(([d, v]) => [d, v * times]));
}

/** HT slice 2: the rose's scent (an aroma: core/aroma.ts), on the bush in bloom, a picked rose and a potted one. */
const roseAroma = () => ({ pull: E.overripeSmell, reach: E.roseScentReach, perSec: { ...E.roseScent } });

/**
 * HT slice 3: something eaten like a bite of bread (`LIKE_BREAD`): things/affordance.ts makes its hunger the bread bite's
 * (Rob's −0.31) times its share. The genome's own bread bite stands in until then. Not worth it barely hungry: the bread's
 * line, a tummy ache.
 */
const breadLike = (share: number, note: string) => ({
  eat: (g: Genome): Affordance => ({ drives: { hunger: -g.world.breadBiteFill * share }, likeBread: share, ifNoRelief: { distress: g.world.tummyAche }, worthwhileAbove: (0.2 / 3) * share, physical: 'finish', note }),
});
const brushed = (what: string) => ({ push: { physical: 'none' as const, note: `brushed the ${what}` }, hit: { physical: 'none' as const, note: `swatted the ${what}` } });
/** HT slice 3: the datulip bitten: bitter, and a fever, as spoiled food. Only a bite: it stays. */
const datulipBite = { eat: { drives: { ...E.datulipBitter }, physical: 'none' as const, sickens: 'fever', note: 'bit the datulip (bitter)' } };
/** HT slice 3: the open datulip's sweet scent (an aroma): within the fountain's lull reach it lulls a critter to sleep as the fountain does. */
const datulipAroma = (g: Genome) => ({ pull: E.overripeSmell, reach: g.world.fountainLullRange, lulls: true });

/** HT slice 2: a whole melon bitten, small or big: hard rind, as chewing a toy (a yuck). */
const rindBite = (what: string) => ({ eat: (g: Genome): Affordance => ({ drives: { distress: g.world.toyBite }, yuck: true, note: `bit the ${what} (hard rind)` }) });

export const GARDEN_CLASS_DEFS: Record<
  | 'tomato plant' | 'unripe tomato' | 'tomato' | 'overripe tomato' | 'dayflower' | 'dayflower in flower' | 'dayflower bloom' | 'seed head' | 'seed' | 'watering can' | 'garden basket' | 'flower pot' | 'potted dayflower' | 'goldfish' | 'shuffle bug' | 'egg' | 'mound' | 'gate' | 'shut gate'
  | 'melon vine' | 'small melon' | 'melon' | 'cracked melon' | 'overripe melon' | 'apple tree' | 'unripe apple' | 'apple' | 'overripe apple' | 'rose bush' | 'rose bush in bloom' | 'rose' | 'wilted rose' | 'potted rose'
  | 'corn stalk' | 'corn cob' | 'brassica' | 'bare brassica' | 'brassica in flower' | 'brassica head' | 'datulip bud' | 'datulip' | 'open datulip'
  | 'beehive' | 'spotted bee' | 'humming warb' | 'honey jar' | 'empty honey jar' | 'warb feeder'
  | 'starfly',
  ClassDef
> = {
  // GA. The tomato plant: rooted in its bed, it can't be moved. Its tomatoes hang on it, each a thing of its own.
  'tomato plant': {
    returnsAfterSec: 0,
    affordances: { push: { physical: 'none', note: 'brushed the tomato plant' }, hit: { physical: 'none', note: 'swatted the tomato plant' } },
    extras: () => [
      `it grows from a seed in phases while its needs are met (sun, warm enough), faster watered: first ripe tomato about ${mins(TOMATO.phases.slice(0, 4).reduce((t, p) => t + p.sec, 0) + (TOMATO.fruit?.phases[0].sec ?? 0))} after the seed`,
      `up to ${TOMATO.phases.find((p) => p.gives?.fruit)?.gives?.fruit?.most} tomatoes hang on it; it fruits again once they are picked or have fallen; it never wilts or dies of neglect`,
    ],
  },
  'unripe tomato': {
    returnsAfterSec: 0,
    affordances: { eat: { drives: { ...E.unripeTomato }, physical: 'finish', note: 'ate the hard, sour tomato' }, ...nudge('tomato'), ...throwIt('tomato') },
    extras: () => ['small, hard and matte; it ripens on the plant, or off it'],
  },
  tomato: {
    returnsAfterSec: 0,
    affordances: {
      eat: { drives: { ...E.ripeTomato }, ifNoRelief: { distress: 0.05 }, worthwhileAbove: 0.2, physical: 'finish', note: 'ate the ripe tomato' },
      ...nudge('tomato'),
      ...throwIt('tomato'),
    },
    senses: { colour: () => E.tomatoColour, within: () => E.colourSeenWithin },
    extras: () => ['full, round and glossy: great at easing hunger', `ripe for ${mins(TOMATO.fruit?.phases[1].sec ?? 0)}, then overripe`],
  },
  'overripe tomato': {
    returnsAfterSec: 0,
    affordances: {
      eat: { drives: { ...E.overripeTomato }, ifNoRelief: { distress: 0.05 }, worthwhileAbove: 0.2, physical: 'finish', sickens: 'fever', note: 'ate the overripe tomato' },
      ...nudge('overripe tomato'),
      ...throwIt('overripe tomato'),
    },
    senses: { aroma: () => ({ pull: E.overripeSmell }), within: () => E.colourSeenWithin },
    extras: () => ['slumped and split, with flies: eaten, it brings on a fever, as the overripe fruit does', `it falls from the plant, and rots away ${mins(TOMATO.fruit?.rotSec ?? 0)} later`],
  },
  dayflower: {
    returnsAfterSec: 0,
    affordances: { push: { physical: 'none', note: 'brushed the dayflower' }, hit: { physical: 'none', note: 'swatted the dayflower' } },
    extras: () => [`it grows from a seed, flowers, goes to seed, withers and drops its seeds, about ${mins(DAYFLOWER.phases.reduce((t, p) => t + p.sec, 0) - (DAYFLOWER.phases.find((p) => p.id === 'spent')?.sec ?? 0))} in all`],
  },
  'dayflower in flower': {
    returnsAfterSec: 0,
    affordances: { ...flowerLook('dayflower', true), push: { physical: 'none', note: 'brushed the dayflower' }, hit: { physical: 'none', note: 'swatted the dayflower' } },
    senses: { colour: () => E.flowerColour, within: () => E.colourSeenWithin },
    extras: () => [`a big flower that faces the sun: looking at it eases upset (−${-E.flowerLook.distress}, and −${-E.dayflowerByDay.distress} more by day)`],
  },
  'dayflower bloom': {
    returnsAfterSec: 0,
    affordances: { ...flowerLook('picked dayflower', true), ...nudge('dayflower'), ...throwIt('dayflower') },
    senses: { colour: () => E.flowerColour, within: () => E.colourSeenWithin },
    extras: () => ['picked off the dayflower: it keeps, and looking at it comforts as the flower does; put in a pot, it stands; it is no food'],
  },
  'seed head': {
    returnsAfterSec: 0,
    affordances: { eat: { drives: { ...E.seedheadEat }, physical: 'finish', note: 'munched the seed head' }, ...nudge('seed head'), ...throwIt('seed head') },
    extras: () => ['a bag of seeds: a snack that slightly raises hunger'],
  },
  seed: {
    returnsAfterSec: 0,
    affordances: { eat: { drives: { ...E.seedEat }, physical: 'finish', note: 'ate a seed' }, ...nudge('seed') },
    extras: () => [`on bed soil, spaced from other plants, it sprouts; anywhere else it rots away after ${mins(TOMATO.seedKeepsSec)}`],
  },
  'watering can': {
    returnsAfterSec: 0,
    affordances: { ...nudge('watering can'), ...throwIt('watering can') },
    extras: (g) => [`it fills by the fountain or the rain barrel in ${GARDEN_THINGS.can.fillSec} s; poured on a bed, the plants there grow faster`, `poured on a critter, by you or another critter, it cools it and calms it: scared −${g.chem.patFearRelief}, upset −${g.chem.patUpsetRelief}, as much as a pat`],
  },
  'garden basket': {
    returnsAfterSec: 0,
    affordances: { ...nudge('basket') },
    extras: () => [`it holds ${GARDEN_THINGS.basketHolds} picked things, out of sight and out of the bugs' reach`],
  },
  'flower pot': { returnsAfterSec: 0, affordances: { ...nudge('flower pot') }, extras: () => ['a picked flower put in it stands and keeps'] },
  'potted dayflower': {
    returnsAfterSec: 0,
    affordances: { ...pottedLook('dayflower in its pot'), ...nudge('flower pot') },
    senses: { colour: () => E.flowerColour },
    extras: () => ['a dayflower in a pot: looking at it eases upset and a bit of loneliness, as the houseplant in flower does, anywhere it is put'],
  },
  // GB. The goldfish in its bowl: watching it eases lonely a lot, bored and upset a little, and makes it a touch hungry;
  // with a second fish in the bowl, twice that.
  goldfish: {
    returnsAfterSec: 0,
    affordances: {
      // (HT slice 2: the one rule for watching animals, `watchAnimal`.)
      look: (_g, state) => {
        const times = state === 'pair' ? 2 : state === 'dead' ? 0 : 1;
        return { drives: watchAnimal(GOLDFISH, true, times), note: state === 'dead' ? 'looked at the still fish' : 'watched the goldfish' };
      },
    },
    senses: { moves: 'it swims', within: () => E.fishSeenWithin },
    extras: () => [`it lives in the bowl: full to empty in about ${mins(1 / GOLDFISH.life.upkeepPerSec)} with no food; any food dropped in feeds it; too hot or cold water drains it`],
  },
  'shuffle bug': {
    returnsAfterSec: 0,
    affordances: {
      // (GF: curled up into a rock, it is hard: upset, as chewing a toy, and it isn't eaten.)
      eat: (g, state) =>
        state === 'rock'
          ? { drives: { distress: g.world.toyBite }, yuck: true, physical: 'living', note: 'bit the shuffle bug (hard as a rock)' }
          : { drives: { ...E.bugEat }, physical: 'finish', note: 'ate a shuffle bug' },
      hit: { physical: 'living', note: 'swatted the shuffle bug' },
      push: { physical: 'living', note: 'poked the shuffle bug' },
      // (HT slice 2: watching it, the one rule: curled up as a rock it doesn't move, so only loneliness; dead, nothing.)
      look: (_g, state) =>
        state === 'dead'
          ? { note: 'looked at the still bug' }
          : { drives: watchAnimal(SHUFFLEBUG, state !== 'rock'), note: state === 'rock' ? 'watched the curled-up bug' : 'watched the shuffle bug' },
    },
    senses: { moves: 'it scuttles', within: () => E.bugSeenWithin },
    extras: () => [`a small teal beetle: it works in a group, carries food to its mound, flees a critter coming at it; full to empty in about ${mins(1 / SHUFFLEBUG.life.upkeepPerSec)}`, 'eaten, a small snack (a critter has to learn that)', `too late to run (a critter coming within ${ROCK.within} steps), or poked, swatted, patted, picked up or carried, it curls up into a rock: still, catching no eye, hard to bite (upset, as chewing a toy); it peeks out after ${ROCK.peekSec} s and runs once nothing is within ${ROCK.closeWithin} steps (after ${ROCK.mostSec} s, whatever is close)`],
  },
  egg: { returnsAfterSec: 0, affordances: { ...nudge('egg') }, extras: () => ['an egg hatches after a while, sooner where it is warm; it can be carried'] },
  mound: {
    returnsAfterSec: 0,
    affordances: { push: { physical: 'living', note: 'pushed the mound' }, hit: { physical: 'living', note: 'thumped the mound' } },
    extras: () => ['the shuffle bugs\' home and their food store; pushed a few times, or jumped on, it is flattened and the bugs scatter'],
  },
  // GF. The gate in the fence: open, critters and bugs go through; shut, nobody does, but a critter can push it open
  // (a little fun, so it can learn to); locked, the latch is up out of its reach, so only you open it.
  gate: {
    returnsAfterSec: 0,
    affordances: { push: { physical: 'none', note: 'pushed the open gate' }, hit: { physical: 'none', note: 'rattled the open gate' } },
    extras: () => ['the gate in the fence, standing open: critters and shuffle bugs go through it (bugs no longer climb the fence)'],
  },
  'shut gate': {
    returnsAfterSec: 0,
    affordances: {
      push: (_g, state) =>
        state === 'locked'
          ? { physical: 'none', note: 'pushed the gate (locked: it held)' }
          : { drives: { boredom: -GARDEN_THINGS.gate.pushFun }, physical: 'gate', note: 'pushed the gate open' },
      hit: { physical: 'none', note: 'rattled the shut gate' },
    },
    extras: () => [`shut, nobody crosses the fence; pushed, it swings open (boredom -${GARDEN_THINGS.gate.pushFun}); locked, the latch is up out of reach, so only you can open it`],
  },
  // HT slice 2. The sweet melon's vine: on the ground, rooted; its melon hangs on it, a thing of its own.
  'melon vine': {
    returnsAfterSec: 0,
    affordances: { push: { physical: 'none', note: 'brushed the melon vine' }, hit: { physical: 'none', note: 'swatted the melon vine' } },
    extras: () => [`a vine on the ground: one melon at a time grows on it, small, then big and whole; picked, the vine grows another after ${mins(MELON.phases.find((p) => p.id === 'vine')?.sec ?? 0)}`],
  },
  'small melon': {
    returnsAfterSec: 0,
    affordances: { ...rindBite('small melon'), ...nudge('melon') },
    extras: () => [`small and hard on its vine: it grows big in ${mins(MELON.fruit?.phases[0].sec ?? 0)}`],
  },
  melon: {
    returnsAfterSec: 0,
    affordances: { ...rindBite('melon'), ...nudge('melon'), ...throwIt('melon') },
    extras: () => [`big, whole and heavy: it can't be eaten and never spoils; let go, dropped or falling off something, it cracks open into ${MELON.fruit?.cracked?.eats} eats`],
  },
  'cracked melon': {
    returnsAfterSec: 0,
    affordances: {
      eat: { drives: { ...E.crackedMelon }, ifNoRelief: { distress: 0.05 }, worthwhileAbove: 0.2, physical: 'finish', note: 'ate a piece of the melon' },
      ...nudge('cracked melon'),
    },
    senses: { colour: () => E.tomatoColour, within: () => E.colourSeenWithin },
    extras: () => [`cracked open: ${MELON.fruit?.cracked?.eats} eats, each like a ripe tomato, so two can share it`, `it keeps ${mins(MELON.fruit?.cracked?.phases[0].sec ?? 0)}, then goes overripe like a tomato`],
  },
  'overripe melon': {
    returnsAfterSec: 0,
    affordances: {
      eat: { drives: { ...E.overripeTomato }, ifNoRelief: { distress: 0.05 }, worthwhileAbove: 0.2, physical: 'finish', sickens: 'fever', note: 'ate the overripe melon' },
      ...nudge('overripe melon'),
    },
    senses: { aroma: () => ({ pull: E.overripeSmell }), within: () => E.colourSeenWithin },
    extras: () => ['cracked and gone soft, with flies: eaten, it brings on a fever, as overripe fruit does'],
  },
  // The apple tree: rooted for good; up to eight apples on it, the low ones in reach.
  'apple tree': {
    returnsAfterSec: 0,
    affordances: { push: { physical: 'none', note: 'leaned on the apple tree' }, hit: { physical: 'none', note: 'thumped the apple tree' } },
    extras: () => [`up to ${APPLE.fruit?.slots?.length} apples hang on it at once; the low ones (up to ${APPLE.fruit?.reachUp} high) are in a critter's reach, the rest fall as they ripen`],
  },
  'unripe apple': {
    returnsAfterSec: 0,
    affordances: { eat: { drives: { ...E.unripeApple }, physical: 'finish', note: 'ate the hard, sour apple' }, ...nudge('unripe apple'), ...throwIt('unripe apple') },
    extras: () => ['small, hard and green; it ripens on the tree, or off it'],
  },
  apple: {
    returnsAfterSec: 0,
    affordances: {
      eat: (g: Genome): Affordance => ({ drives: { hunger: -APPLE_FILL, distress: -g.world.appleCalm }, ifNoRelief: { distress: g.world.tummyAche }, worthwhileAbove: 0.2, physical: 'finish', note: 'ate the apple' }),
      ...nudge('garden apple'),
      ...throwIt('garden apple'),
    },
    senses: { colour: () => E.tomatoColour, within: () => E.colourSeenWithin },
    extras: () => [`round, red and glossy: eases hunger as the room's apple does (−${APPLE_FILL})`, `ripe for ${mins(APPLE.fruit?.phases[1].sec ?? 0)}, then overripe`],
  },
  'overripe apple': {
    returnsAfterSec: 0,
    affordances: {
      eat: { drives: { ...E.overripeApple }, ifNoRelief: { distress: 0.05 }, worthwhileAbove: 0.2, physical: 'finish', sickens: 'fever', note: 'ate the overripe apple' },
      ...nudge('overripe apple'),
      ...throwIt('overripe apple'),
    },
    senses: { aroma: () => ({ pull: E.overripeSmell }), within: () => E.colourSeenWithin },
    extras: () => ['brown, soft and wrinkled, with flies: eaten, it brings on a fever', `it rots away ${mins(APPLE.fruit?.rotSec ?? 0)} later`],
  },
  // The rose bush: prickly (core/prickly.ts): a touch hurts and starts a Caution. In bloom, looking at it and its scent
  // ease upset.
  'rose bush': {
    returnsAfterSec: 0,
    affordances: { push: { physical: 'none', note: 'brushed the rose bush (thorns)' }, hit: { physical: 'none', note: 'swatted the rose bush (thorns)' }, eat: { physical: 'none', note: 'bit the rose bush (thorns)' } },
    extras: () => [`prickly: a touch hurts as a fall does, and it keeps away a while; in bud, it blooms in ${mins(ROSE_BUSH.phases.find((p) => p.id === 'buds')?.sec ?? 0)}`],
  },
  'rose bush in bloom': {
    returnsAfterSec: 0,
    affordances: { ...flowerLook('rose bush'), push: { physical: 'none', note: 'brushed the rose bush (thorns)' }, hit: { physical: 'none', note: 'swatted the rose bush (thorns)' }, eat: { physical: 'none', note: 'bit the rose bush (thorns)' } },
    senses: { colour: () => E.roseColour, aroma: roseAroma, within: () => E.colourSeenWithin },
    extras: () => ['in bloom: looking at it eases upset, and so does its scent nearby; its rose can be picked (no thorns on the rose)', 'prickly: a touch hurts as a fall does, and it keeps away a while'],
  },
  rose: {
    returnsAfterSec: 0,
    affordances: { ...flowerLook('rose'), ...nudge('rose'), ...throwIt('rose') },
    senses: { colour: () => E.roseColour, aroma: roseAroma, within: () => E.colourSeenWithin },
    extras: () => [`picked: looking at it eases upset, and so does its scent; it wilts after ${mins(ROSE.wiltSec)} unless it is put in a pot, where it keeps; it is no food`],
  },
  'wilted rose': {
    returnsAfterSec: 0,
    affordances: { ...nudge('wilted rose') },
    extras: () => [`drooping and brown: it does nothing now, and is gone after ${mins(ROSE.goneSec)}`],
  },
  'potted rose': {
    returnsAfterSec: 0,
    affordances: { ...pottedLook('rose in its pot'), ...nudge('flower pot') },
    senses: { colour: () => E.roseColour, aroma: roseAroma },
    extras: () => ['a rose in a pot: it keeps; looking at it eases upset and a bit of loneliness, as the houseplant in flower does, and its scent eases upset nearby'],
  },  // HT slice 3. Corn: a stalk rooted in the farm; its cobs hang on it within a critter's reach.
  'corn stalk': {
    returnsAfterSec: 0,
    affordances: { ...brushed('corn') },
    extras: () => [`a sprout, a young stalk, then tall, with up to ${CORN.fruit?.slots?.length} cobs on it, low enough for a critter to pick; it grows another after ${mins(CORN.phases.find((p) => p.gives?.fruit)?.gives?.fruit?.everySec ?? 0)}`],
  },
  'corn cob': {
    returnsAfterSec: 0,
    affordances: { ...breadLike(LIKE_BREAD.cob, 'ate a bite of the corn cob'), ...nudge('corn cob'), ...throwIt('corn cob') },
    extras: () => [`eaten in ${CORN.fruit?.bites} bites, each a go of its own and each like a bite of bread: a slow meal`, `it never spoils; left on the ground ${mins(CORN.fruit?.goneSec ?? 0)}, it is gone (the shuffle bugs may carry it home first)`],
  },
  // The brassica: its leaves eaten off it, one at a time, grow back; left to grow it makes a head, then flowers.
  brassica: {
    returnsAfterSec: 0,
    affordances: { ...breadLike(LIKE_BREAD.leaf, 'ate a brassica leaf'), ...brushed('brassica') },
    extras: () => [`a leaf is a small snack (half a bite of bread); they grow back one every ${mins(BRASSICA_GROWS.leafEverySec)}, up to ${BRASSICA_GROWS.leavesMost}`, `left to grow it makes a head (a meal, eaten once); a head not taken by ${mins(BRASSICA.phases.find((p) => p.id === 'head')?.sec ?? 0)} flowers`],
  },
  'bare brassica': {
    returnsAfterSec: 0,
    affordances: { eat: { physical: 'none', note: 'nibbled the bare brassica (nothing on it)' }, ...brushed('brassica') },
    extras: () => [`a sprout, or every leaf eaten: its leaves grow back one every ${mins(BRASSICA_GROWS.leafEverySec)}`],
  },
  'brassica in flower': {
    returnsAfterSec: 0,
    affordances: { ...breadLike(LIKE_BREAD.flower, 'ate a brassica flower'), ...brushed('brassica') },
    senses: { colour: () => E.flowerColour, within: () => E.colourSeenWithin },
    extras: () => [`in flower: ${BRASSICA_GROWS.flowers} flowers, each a small snack (half a bite of bread), and nectar for the bees and the warb; then it is in leaf again`],
  },
  'brassica head': {
    returnsAfterSec: 0,
    affordances: { eat: { drives: { ...E.brassicaHead }, ifNoRelief: { distress: 0.05 }, worthwhileAbove: 0.2, physical: 'finish', note: 'ate the brassica head' }, ...nudge('brassica head'), ...throwIt('brassica head') },
    extras: () => ['a meal, eaten once, like a ripe tomato; cut, the plant grows leaves again'],
  },
  // The datulip: a closed tulip by day, an open trumpet at night with a scent that helps sleep; bitten, a fever.
  'datulip bud': {
    returnsAfterSec: 0,
    affordances: { ...brushed('datulip'), ...datulipBite },
    extras: () => ['it grows only by moonlight'],
  },
  datulip: {
    returnsAfterSec: 0,
    affordances: { ...flowerLook('datulip'), ...brushed('datulip'), ...datulipBite },
    senses: { colour: () => E.flowerColour, within: () => E.colourSeenWithin },
    extras: () => ['by day a closed tulip: looking at it eases upset; at night it opens', 'bitten, it is bitter and brings on a fever, as spoiled food does'],
  },
  'open datulip': {
    returnsAfterSec: 0,
    affordances: { ...flowerLook('open datulip'), ...brushed('datulip'), ...datulipBite },
    senses: { colour: () => E.flowerColour, aroma: datulipAroma, within: () => E.colourSeenWithin },
    extras: (g) => [`open at night, a pale trumpet: looking at it eases upset, and within ${g.world.fountainLullRange} steps its sweet scent helps a critter fall asleep, as the fountain's sound does`, 'bitten, it is bitter and brings on a fever, as spoiled food does'],
  },
  // HT slice 4. The hive on its stool: knocked, the bees come out and likely sting; near it, a critter may be stung.
  beehive: {
    returnsAfterSec: 0,
    affordances: { push: { physical: 'living', note: 'knocked the hive' }, hit: { physical: 'living', note: 'thumped the hive' } },
    extras: () => [
      `the spotted bees' home: they bring nectar back to it, up to ${HIVE_DEF.most} honeys`,
      `within ${STING.within} steps of it, while a bee is about, a critter may be stung now and then; knocked, it likely is (a sting hurts like the hot cauldron and frightens, and starts a Caution on the hive); never away from it`,
    ],
  },
  // The bees and the warb: watching them, the one rule (`watchAnimal`): in flight or sipping they move; at home or asleep, only loneliness.
  'spotted bee': {
    returnsAfterSec: 0,
    affordances: {
      look: (_g, state) =>
        state === 'dead' ? { note: 'looked at the still bee' } : { drives: watchAnimal(BEE, state === 'flying' || state === 'sipping'), note: state === 'flying' || state === 'sipping' ? 'watched the bee' : 'watched the bee at the hive' },
    },
    senses: { moves: 'it flies', within: () => E.bugSeenWithin },
    extras: () => ['a small round bee with spots (never stripes): it flies from flower to flower sipping nectar and carries it home to the hive; at night it sleeps there'],
  },
  'humming warb': {
    returnsAfterSec: 0,
    affordances: {
      look: (_g, state) =>
        state === 'dead' ? { note: 'looked at the still warb' } : { drives: watchAnimal(WARB, state === 'flying' || state === 'sipping'), note: state === 'flying' || state === 'sipping' ? 'watched the warb' : 'watched the warb on its nest' },
    },
    senses: { moves: 'it darts', within: () => E.colourSeenWithin },
    extras: () => [
      'a tiny golden bird: it sips flowers and the feeder, and nests on top of the apple tree, out of reach',
      `its song, now and then, heard within ${SONG.reach} steps, eases loneliness and boredom a little; it lays up to ${NEST_DEF.most} eggs that hatch into more warbs, up to ${WARB.maxPop}`,
    ],
  },
  // The honey jar: carried like anything; eaten from, one honey at a time (a sweet: core/sweet.ts).
  'honey jar': {
    returnsAfterSec: 0,
    affordances: { eat: sweetEat('honey', 'ate a honey from the jar (sweet)'), ...nudge('honey jar') },
    extras: () => [
      `honey: a sweet, it eases hunger ${Math.round(SWEET.hungerShare * 100)}% of a bite of bread, and upset and tiredness a little`,
      `it fills by the hive, a honey every ${HONEY_JAR_DEF.fillSec} s while the hive has one, up to ${HONEY_JAR_DEF.most}; put down by the warb feeder, it pours a honey in`,
    ],
  },
  'empty honey jar': {
    returnsAfterSec: 0,
    affordances: { ...nudge('honey jar') },
    extras: () => ['empty: put down by the hive, it fills with what the bees have made'],
  },
  // The warb feeder on the fence: a critter can put food in (by putting it down by it), but can't drink from it.
  'warb feeder': {
    returnsAfterSec: 0,
    affordances: { push: { physical: 'none', note: 'nudged the feeder' }, hit: { physical: 'none', note: 'knocked the feeder' } },
    extras: () => [
      `hanging on the fence: honey, a sweet or a small fruit (a tomato) put down by it goes in, and after ${FEEDER_DEF.turnSec} s it is nectar, ${FEEDER_DEF.sips} sips for a warb`,
      'sized for a warb: a critter can\'t drink from it',
    ],
  },
  // HT slice 5. The starfly: watching it, the one rule (`watchAnimal`): flying it moves; resting in the tree, only
  // loneliness. Carried as any small thing, when it flies low enough to reach (kinds.ts `hangsOutOfReach`).
  starfly: {
    returnsAfterSec: 0,
    affordances: {
      look: (_g, state) => {
        if (state === 'dead') return { note: 'looked at the still starfly' };
        const flying = !!state?.startsWith('flying');
        return { drives: watchAnimal(STARFLY, flying), note: flying ? 'watched the starfly' : 'watched the starfly in the tree' };
      },
    },
    senses: { moves: 'it drifts', within: () => E.bugSeenWithin },
    extras: () => [
      `a large purple dragonfly: by day it rests still in the apple tree, and now and then drifts over to the fountain; at night it glows and drifts about, often round the fountain`,
      `carried when it flies low enough to reach (${STARFLY.flies?.cruise} up as it travels); put down within ${STARFLY_DEF.jarWithin} steps of an empty starfly jar at night, it goes in and the jar glows till day; by day it flies straight out`,
    ],
  },
};
