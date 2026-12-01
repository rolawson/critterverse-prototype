## GA and GB: the Garden's first plants and animals (Rob, 11/28: "yes, delegate and build using opus only")

These are the rules side of the spec in research/ga-gb-rules.md, built by one Opus critter-builder on `claude/garden`. Every rule id below is that note's. The page (src/view3d, src/mock3d, 3d.html) is another builder's half.

### What was built

- **The frame (L1, L2a, L3).** Each kind is plain data in `core/living/kinds.ts`: `TOMATO`, `DAYFLOWER`, `GOLDFISH`, `SHUFFLEBUG`, plus the bowl (`BOWL`), the mound (`MOUND_DEF`), light (`LIGHTS`), wetness (`WETNESS`), closed time (`CLOSED`), the Garden's things (`GARDEN_THINGS`) and what each does to a critter (`CRITTER_EFFECTS`). Every number lives there.
  - Each living thing is one of the room's things, carrying `life` (types.ts `Life`). The Garden's shared state is `SimState.garden` (`GardenState`): its own random numbers, the bowl, the mound, respawn clocks, the basket, and a short log for the page.
  - Each kind's things come from a fixed pool, away until needed, in the Hearth only.
  - A plant has phases and no life force. An animal has `force`. A critter's life is untouched.
- **The place.** The Hearth takes in the Garden.
  - Depth is 319, was 168.
  - The fence is `RoomDef.fences` (`core/fences.ts`). Critters cross it only through the open gate; rolling things bounce off it; animals ignore it.
  - The Garden's zones are open sky, and its beds are soil (`core/garden.ts`, which `mock3d/layout.ts` re-exports).
  - The only exit is the front hedge's gate, shut.
- **Plants (PL1 to PL6, SP1 to SP3, MP1 and MP2, RP2, RP5, RP6), in `living/plants.ts`.**
  - A phase moves on only while its needs are met: light by kind, warmth from `airAt`, bed soil. Otherwise it stalls. Water only speeds it.
  - Nothing wilts. The dayflower ends by its own withering, dropping 3 to 5 seeds.
  - Tomatoes ripen on the plant at its pace and off it at their own: unripe 4 min, ripe 6, overripe 4, then they fall, then rot 2 min later.
  - Spacing takes the larger of the two kinds'. Max pop counts plants and sprouting seeds.
  - A seed that can't sprout rots after 10 min. A kind with none left gets a seed at a spawn point after 2 min.
- **Things (`living/things.ts`, `living/actions.ts`).**
  - The can fills by the fountain or the rain barrel.
  - The can poured, or the can or urn put down by plants, wets them.
  - The basket holds 4. A picked dayflower put in or by an empty pot stands there.
  - Food put by the bowl falls in.
- **Animals (LF1 to LF7, IN1 to IN5, RP3, RP4, RP7, RP8), in `living/animals.ts`.**
  - Upkeep, faster outside the animal's warmth range. Death, lying still, fading.
  - Phases egg, young, adult. An egg hatches sooner where warm, and a fish's egg only in the bowl.
  - The instinct engine: the strongest true instinct plus a little chance, held 3 s unless an urgent one comes stronger.
  - The fish eats a bug that falls in. The bugs carry food home, eat together, dig and sleep, flee critters, and climb to food up high.
  - The colony lays when its store is full. Three pushes or a jump flatten the mound; a new mound and egg come elsewhere 20 s later.
- **Critters (IN6).** 17 new sights. Each gets only the usual instinct: hear its word, look. Eating a bug or a tomato is learned.
- **Closed (section 9).** `catchUpWhileClosed`: plants only, capped at 1200 s.

### Changed from the spec, and why

- **"A day's worth" while closed** is read as a game day: 1200 s (`CLOSED.capSec`).
- **Picked flowers and pots keep for good.** Rob's "nothing wilts" covers them too, until rain.
- **A picked dayflower is no food.** Bugs don't take it. In the first balance run, critters nibbled it 78 times in 30 lives and starved.
- **Bug fleeing, 26 a second.** A critter walks 24, so bugs at 11 were all eaten within three minutes.
- **The Garden's colours, smells and moving things catch a critter's eye only from near:** 60 for colours and smells, 40 for a bug, 30 for the fish. From 150 away they drew critters out of the Hearth, away from its food.
- **The fish's hunger nudge is 0.01 a look**, was 0.02.
- **Bug range is 100**, so they reach the vine bed.
- **The basket's sight is 'garden basket'.** Old saves use the class name `basket` for the ice box.
- **Garden events go in `garden.log`, not as room events,** so the flat log has nothing new.

### Measured

**Other rooms.** The four other balance runs (full, full pair, roam, roam pair) are byte-identical to this branch before GA.

**The Hearth** (`npm run measure -- balance hearth`, 30 newborns, 20 minutes), deaths, all of hunger:

| | Left alone | Pair |
|---|---|---|
| Before GA | 8/30 | 8/30 |
| After | 8/30 | 15/30 |
| Before, with `brain.tiredFocus` 0 | 1/30 | 4/30 |
| After, with `brain.tiredFocus` 0 | 7/30 | 14/30 |

- The first untuned runs lost 13 left alone and 16 for the pair.
- With `tiredFocus` off, the Garden's own cost is about 6 left alone and 10 for the pair.
- Critters spend about 9% of their lives behind the fence. Most of that is just past the gate, at the can, the pots and the basket.
- With every Garden thing hidden, the bigger, open place alone lost 4 of 30.
- So the cost is the bigger place plus new things to attend to, not the bugs: they stored food once in 30 lives.
- No critter numbers were changed.

**Sleep.** Asleep 5.9% of the time in the Hearth left alone, against 6.4% in roam.

**Speed** (one critter, ms per simulated minute on the Mac):

| | Before | After |
|---|---|---|
| Full room | 81 | 104 |
| Hearth | 134 | 217 |

The 17 new sights make every brain bigger; the Hearth also pays for its living things.

### Tests

New:
- `ga.test.ts` (9): the frame, the place, saves, an old Hearth save loading.
- `ga-plants.test.ts` (18).
- `gb.test.ts` (20).

Changed on purpose:
- `hh.test.ts`: the fence has a gate now, and the room is deeper.
- `balance.test.ts` and `habits.test.ts`: the full room's things only.
- `ninth.test.ts`: the jack test's timeout is 40 s.
- `view/cloud.test.ts`: a save is two parts.
- `view/picref.test.ts`: Hearth-only sights have no flat picture.

### Not checked

- The page, a phone, and a critter learning to eat bugs over a long run.
- Seasons, rain and the moon: their slots are there, but nothing feeds them.
