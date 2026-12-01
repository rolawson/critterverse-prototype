## GF: finish the first Garden, step A, the rules (Rob, 11/29: "Ok, do step A and B")

The rules half of research/gf-garden-finish.md step A (sections 1, 3, 4, 5, 7, 10, and section 8's reach data), built by one Opus critter-builder on `claude/gf-garden-finish`. The page half (src/view3d, src/mock3d, src/view) is another builder's. Tests: `core/gf.test.ts`. The old-save fixture `core/fixtures/hearth-before-gf.json.gz` was made with main at 81a61f1.

### What was built

- **The shuffle bug plays rock** (`living/animals.ts` `tickRock`, `curlUp`, `handledByYou`; numbers `SHUFFLEBUG_ROCK` in `living/kinds.ts`).
  - A critter coming at it from far off still makes it flee.
  - It curls up when it's too late to run (a critter coming at it within 10), or when it is poked, swatted, patted (`patBug`), picked up (`hold`), moved (`move`) or carried by a critter. Bugs are in `GRABBABLE` now, but not allowed in the ice box.
  - As a rock it is still. Its `state` is `'rock'` and `life.rock = {at, peek, until}`. Its moving catches no eye (`sight.ts`). Bitten, it gives upset `world.toyBite` and isn't eaten (classes.ts, by its state).
  - After 8 s it peeks out. With nothing within 16 it runs; otherwise it peeks again each second, up to 30 s, then runs and can't curl up again for 5 s (`life.again`). Held, it stays a rock; put down, it waits 1.5 s and runs.
- **Food kinds** (`FOOD_OF`, `eatsThing` in `living/kinds.ts`): fruit, greens, grains, meat, sweets, drinks, as in Rob's table.
  - Each animal's `eats` is a list of kinds. One rule for every animal: never its own kind.
  - The shuffle bug eats fruit, greens and grains. New for it: a pulled leaf, the plant's picked flower, a picked dayflower (greens).
  - The goldfish eats fruit, greens, grains and meat. Nothing new for it: its kinds cover exactly its old list.
  - Critters' eating is unchanged. A picked dayflower is still no food to them.
- **The fishbowl moves** (`living/actions.ts` `moveBowl`, `bowlFits`; `room.ts` `bowlSpot`, `solidsOf`).
  - Its spot is `garden.bowl.x/z`, saved. A save from before GF falls back to `FISHBOWL`.
  - `{type:'moveBowl', x, z}` moves the bowl, the fish, a fish's egg and what's in the water, onto clear floor only. Clear means 4.2 from every solid piece, solid thing, the fence and a critter.
  - The stump is solid where the bowl stands. It is no longer in `whimsySolids`.
  - The goldfish and the gate can't be lifted, moved or put down anywhere (`UNMOVABLE`).
- **The gate** (`living/gate.ts`): a thing of kind `gate`, its state `open`, `shut` or `locked`, saved, open to start with.
  - `{type:'gate', act}` opens, shuts, locks or unlocks it.
  - Fences read their gaps through `fencesOf`: a gap with a shut gate is no gap, for critters, rolling things and, now, shuffle bugs. Bugs no longer climb the fence (GA's rule goes).
  - A critter pushing the shut gate (class `shut gate`) opens it, with boredom −0.04, so it can learn the push. Locked, it holds.
- **The watering can** (`living/can.ts` `pourCan`).
  - It fills by the fountain, shown as the working pair `can and fountain` in `togethers` and `goesWith`.
  - `{type:'water', x, z}`, let go full anywhere, does all of these at once:
    - waters plants;
    - cools each critter within 6 by a cold drink's `foodHeat`;
    - puts out a lit torch or candle within 6;
    - puts out the cauldron's fire by putting out its torch.
  - If none of those apply, it's a puddle. Every pour sends the event `{type:'poured', …, puddle}`. The can is empty after, always.
- **The fountain.**
  - It moved out of the pantry to (158, 133), beside the path, about 48 from the gate (`FOUNTAIN_SPOT`).
  - Its footprint there is 12 by 12 (`RoomDef.footprints`). The Room keeps 4.
  - To make room:
    - the gong moved to (13, 121) on the courtyard's left side (`WHIMSY.gong`), the nearest spot with `OPEN_PATH` round it;
    - the plant and its fruit moved to (190, 150), under open sky (`PLANT_SPOT`);
    - the urn stands at (174, 135), beside the fountain (`URN_SPOT`).
  - Its reach numbers are unchanged but counted from its rim (`fountainRim`, 8 in the Hearth, 0 elsewhere): filling the urn and the can, the sound, the lull, its pull on the eye. `givesOffAll` and `goesWith` add the rim.
  - Critters drink from it in every room. A drink is the urn's numbers for a cold drink (hunger, calm, soothing, tiredness −`waterRefresh`), cooling the critter by a cold drink's `foodHeat`. It never runs dry. Note `FOUNTAIN_DRINK`.
- **Reach data** (`reach.ts`): a new sense, `calm`.
  - The flowering dayflower's reaches 60, how far its colour catches the eye.
  - The goldfish's reaches 30, round the bowl (`at`). Looking itself has no distance in the rules, so these are the eye-catch distances.
- **Old saves** (`load.ts`):
  - the gate is added, open;
  - a fountain or urn at its pantry spot, or at the first GF spot (210, 131) and (194, 135), moves to the new spot;
  - the plant, within a nudge of (157, 137), moves to `PLANT_SPOT`.
  - A critter's height on the ramp that already matches the ramp is kept as saved, so a save loads back exactly. A float rounding had shown up in HH6.
- **Events** for the page: `poured`, `gate`, `bowlMoved`. Each fire put out also sends `fire`, lit false.

### Defaults for Rob to check

- A swat or a poke still hurts a bug (as before), and now curls it up too.
- The rock starts once a critter coming at the bug is within 10. After the 30 s cap the bug runs and can't curl up again for 5 s. That window is the only time a critter can catch one.
- Pushing the shut gate open gives boredom −0.04, so it can be learned.
- The fountain stands at (158, 133), the gong at (13, 121), the plant at (190, 150).
- The can's pour reaches 6, for critters and fires.

### Measured (`npm run measure -- balance …`, 30 newborns, 20 minutes; main = 81a61f1, its own copy in a scratch folder; the full room's main figure is status/balance-measured.json at edc419b)

| Run | Main, alone | GF, alone | Main, light touch | GF, light touch |
|---|---|---|---|---|
| hearth | 15 died (hunger 15) | 1 (hunger) | 0 | 0 |
| hearth pair | 6 (hunger) | 0 | 0 | 0 |
| full room (balance) | 1 | 0 | 0 | 0 |
| full pair | 21 (hunger 19) | 0 | 2 | 0 |
| roam | 6 (hunger 3, lonely 3) | 0 | 0 | 0 |
| roam pair | 6 (hunger) | 0 | 0 | 0 |

The fountain's endless cold drink takes away almost all the deaths from hunger, in every room that has a fountain. It is measured, not tuned (the plan says so); it may be easing hunger too much.

**The bugs' meals.** Left alone, 30 Hearths each, the bugs carried nothing in 20 minutes or in 60, before and after. They stay round the mound in the farm corner, and the fallen tomatoes and dropped seeds are beyond their sight of 32. Eating greens costs the dayflowers and tomatoes nothing yet. The fish ate 0.03 meals a place either way.

### Tests changed (on purpose)

- gb: a swat curls the bug instead of making it flee; the bug's bite is by its state.
- hh: the fountain is in the courtyard, not the pantry.
- np: the fountain is a drink now, so lapping at it teaches nothing to hold back.

### Not checked

- The page: the poses, the buttons, the puddle and the reach marks are the other builder's.
- Whether the gate push is learned in long play: the test drives one push.
