// What the Garden's living things and things are to a critter (GA, GB; L3): a thing like any other. It sees each, hears
// its word, can carry the small ones and eat the edible ones. Its numbers are the kinds' (kinds.ts `CRITTER_EFFECTS`), so
// the dashboard edits them in one place. Read by world.ts `CLASS_DEFS`.
//
// A critter isn't born knowing a tomato is food: it finds out by eating one (IN6). Eating a bug is learned, never
// instinct (Rob, 11/28): nothing here, and nothing in the genome, gives it an urge to.

import type { ClassDef } from '../world.ts';
import { CRITTER_EFFECTS as E, DAYFLOWER, GARDEN_THINGS, GOLDFISH, SHUFFLEBUG, SHUFFLEBUG_ROCK as ROCK, TOMATO } from './kinds.ts';

const nudge = (what: string) => ({ push: { physical: 'nudge' as const, note: `nudged the ${what}` }, hit: { physical: 'nudge' as const, note: `knocked the ${what}` } });
const throwIt = (what: string) => ({ throw: { physical: 'throw' as const, note: `threw the ${what}` } });
const mins = (sec: number): string => `${Math.round((sec / 60) * 10) / 10} minutes`;

/** Looking at a dayflower in flower, picked or in a pot (Rob: it eases upset, lonely and bored). */
const flowerLook = (what: string) => ({ look: { drives: { ...E.dayflowerLook }, note: `gazed at the ${what}` } });

export const GARDEN_CLASS_DEFS: Record<
  'tomato plant' | 'unripe tomato' | 'tomato' | 'overripe tomato' | 'dayflower' | 'dayflower in flower' | 'dayflower bloom' | 'seed head' | 'seed' | 'watering can' | 'garden basket' | 'flower pot' | 'potted dayflower' | 'goldfish' | 'shuffle bug' | 'egg' | 'mound' | 'gate' | 'shut gate',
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
    senses: { smell: () => E.overripeSmell, within: () => E.colourSeenWithin },
    extras: () => ['slumped and split, with flies: eaten, it brings on a fever, as the overripe fruit does', `it falls from the plant, and rots away ${mins(TOMATO.fruit?.rotSec ?? 0)} later`],
  },
  dayflower: {
    returnsAfterSec: 0,
    affordances: { push: { physical: 'none', note: 'brushed the dayflower' }, hit: { physical: 'none', note: 'swatted the dayflower' } },
    extras: () => [`it grows from a seed, flowers, goes to seed, withers and drops its seeds, about ${mins(DAYFLOWER.phases.reduce((t, p) => t + p.sec, 0) - (DAYFLOWER.phases.find((p) => p.id === 'spent')?.sec ?? 0))} in all`],
  },
  'dayflower in flower': {
    returnsAfterSec: 0,
    affordances: { ...flowerLook('dayflower'), push: { physical: 'none', note: 'brushed the dayflower' }, hit: { physical: 'none', note: 'swatted the dayflower' } },
    senses: { colour: () => E.flowerColour, within: () => E.colourSeenWithin },
    extras: () => ['a big flower that faces the sun: looking at it eases upset, lonely and bored'],
  },
  'dayflower bloom': {
    returnsAfterSec: 0,
    affordances: { ...flowerLook('picked dayflower'), ...nudge('dayflower'), ...throwIt('dayflower') },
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
    affordances: { ...flowerLook('dayflower in its pot'), ...nudge('flower pot') },
    senses: { colour: () => E.flowerColour },
    extras: () => ['a dayflower in a pot: looking at it comforts as the flower does, anywhere it is put'],
  },
  // GB. The goldfish in its bowl: watching it eases lonely a lot, bored and upset a little, and makes it a touch hungry;
  // with a second fish in the bowl, twice that.
  goldfish: {
    returnsAfterSec: 0,
    affordances: {
      look: (_g, state) => {
        const times = state === 'pair' ? 2 : state === 'dead' ? 0 : 1;
        const drives = Object.fromEntries(Object.entries(E.goldfishLook).map(([d, v]) => [d, v * times]));
        return { drives, note: state === 'dead' ? 'looked at the still fish' : 'watched the goldfish' };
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
};
