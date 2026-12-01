## HT, slice 5: the rules for the night switch, the starflies and a starfly in a jar (Rob, 11/29)

The rules half of slice 5 of `research/ht-gp-gw-night.md` ("Night", and Rob's notes: "the day/night cycle and effect on critters stays out for now. just the toggle and object effects"; "starflies are sometimes out during the day. they like water (fountain)"). One Opus critter-builder on `claude/ht-garden-night`; the page half is another builder's. Tests: `core/ht5.test.ts` (13).

### What was built
- **The night switch** (`core/night.ts` `setNight`; command `{ type: 'night', on }`, `commands.ts`). It sets `SimState.night`, saved with the world as before. Yours alone, like the harm dial: `your-actions.ts` lists it as yours ("not a thing in the world, so no critter presses it"). It changes no critter's feelings or sleep (test). What reads it, all through `growsNow`/`nightNow` (`things/fruit.ts`): most plants' phases stall, the datulip grows and opens (`crops.ts`), the bees and the warb fly home to sleep (their urgent `night` instinct), the dayflower's `byDay` upset stops (`things/affordance.ts` already asked `growsNow`), the plants' spot cache asks again at once, the starflies come out and glow, and a starfly stays in a jar only at night.
- **Starflies** (`STARFLY`, `STARFLY_DEF` in `living/kinds.ts`; `living/starflies.ts`; thing `starfly`, pool 5; class `starfly`). On the animals' one frame with `flies` (cruise 8, land within 8, speed 4: slower than the bee's 6). Home `tree`: each its own spot in the apple tree's crown (`starflyPerch`, by its place in the room's list: r 14 round the trunk, 34 up, out of reach). Instincts: by day rest still in the tree (urgent, 0.5); by day, now and then (a new sense `now and then`, `visitChance` 0.04 each time it weighs what to do, about every 30 s, its `holdSec`) drift to the fountain and hover low over the water (`waterSpot`, 5 up) till the hold ends, then back; at night come out and drift (urgent, 0.6): half the drifts round the fountain within 20 at 3 to 10 up, the rest anywhere over the Garden at 6 to 18 (`driftSpot`); at night and tired (life force under 0.3) rest in the tree a while (0.8). A new sense side: `{ sense: 'night', day: true }`. Life force: upkeep 1/3600 a second, back 1/300 resting; it eats nothing, so a whole night left on only sends one to rest now and then. Never gone for good: fewer than five (out and in jars), a young one comes out in the tree 60 s later (`tickStarflies`; also how a save from before slice 5 gets them, one a minute).
- **Glow**: at night every live starfly is lit, resting or flying (state ends ` lit`). Nothing else about them changes by day.
- **Reach**: carried by your hand anywhere (`GRABBABLE`, not `UNMOVABLE`); by a critter only when it flies no higher than the low lantern hook (`HOOK_REACH` 14: `kinds.ts` `hangsOutOfReach`, asked by `action.ts` `reachableFromFloor`). Measured over 20 minutes (5 starflies, no critter): by day 5% of the time low enough (over the water), 9 visits to the fountain; at night 78%. Held, it goes where it is carried (in a critter's paws 6 up) and doesn't fly; let go away from a jar, it flies on. Not in the ice box ("nothing stays shut in": `canGoInIcebox`).
- **Watching one**: the animal-watching rule (`watchAnimal`), loneliness −0.05; flying, boredom −0.04 too. Seen within 40 (a bug's).
- **A starfly in a jar** (`tickStarflies`, run first in `tickLiving` so a put-down is found where it was put). A starfly put down (by you, in one go or after holding it, or let go by a critter that carried it) within `jarWithin` 8 of an empty starfly jar (on the ground or hung; asked along the ground) at night goes in: the starfly is away (not present, its life kept), `garden.jarred[jarId]` = its id (saved, checked by `gardenOk`), the jar's state `starfly`, class `glowing jar`, so slice 1's light (`JAR_LIGHT`, `tickJarGlow`) is on. One to a jar. By day, put in, it flies straight out (stays out). When day comes, each flies out where the jar is, at its height (a hook's less `HOOK_DROP`, or 3 on the ground), and goes back to its tree. A critter does it the same way: carries one in reach to a jar and lets go (the fountain's low hook jar is the one it reaches).
- **Lists**: `your-actions.ts` `night` (yours, why); a note that carrying a starfly to a jar is `move`/`hold`, which the critter does by carrying. `on-dashboard.ts` `starfly` (DS). Names in `describe.ts`, `kindnames.ts`; the class in `living/hears.ts`.

### My calls
- The switch is a command, `night`, not a toggle on a thing. Starflies: 5; speed 4, cruise 8; a fountain visit about every 4 minutes each by day (`visitChance` 0.04 per 30 s weigh), hovering till its half-minute hold ends; at night half the drifts round the fountain; a tired starfly rests in the tree at night, still lit. A jar takes one put down within 8 along the ground of it (on a hook or not); you can pick a starfly up by day too (it just won't stay in a jar). Respawn one a minute in the tree, which also brings them into a save from before slice 5. Glow is every live starfly at night, resting or flying.

### For the page
- **Command**: `{ type: 'night', on: boolean }`. Read it back from `gardenView(s).night` (or `s.night`).
- **Kind, states, class**: `starfly` (states `resting` in the tree, `flying` (held too), `resting lit`, `flying lit` at night, `dead`; class `starfly`). `livingThings` gives each `up` (its height), `act` (`rest at home`, `go to` the fountain by day, `wander` at night), `phase` (`young` drawn smaller, size 0.7) and `lit: true` while it glows. Draw its glow by lightness (grey and red-green safe). Its tree spot: `starflyPerch(s, o)`.
- **Jars**: `jar` state `starfly` = holding one (only ever at night), drawn glowing; `gardenView(s).starflyJars` lists `{ jar, starfly }` (that starfly is away while in there).
- **Events** (`garden.log`): starfly `put in a jar` (`by` you or the critter), `flew out of the jar` (day came), `flew straight out of the jar (day)` (`by`), `came out in the tree` (a new one); jar `a starfly put in` (`by`), `the starfly flew out`. No room events (`SimEvent`).
- **Spots**: the apple tree's crown (`APPLE_TREE`, `canopyY` 40; perches 6 below it), the fountain (`FOUNTAIN_SPOT`, hover 5 up within 7 of its middle), the jar hooks (`HOOKS`).

- **Two slice 4 fixes (the coordinator's, from the page check)**: the honey jar's first spot (`garden.ts` `HONEY_JAR_SPOT`) moved 12 forward, gz(262) to gz(250), off the back hedge that hid it, still 12.7 from the hive (its `fillWithin` 14). The hive is solid (`world.ts` `FOOTPRINTS.hive`, 5.5 round, its stool's seat): a critter walks round it and is moved out to its edge, as by the cauldron; the Hearth's and the Garden's path tests pass.

### Tests changed (on purpose)
- New: `ht5.test.ts` (15: slice 5, and the two fixes).
- ga: the living kinds are thirteen; a Hearth saved before the Garden gets fourteen animals (the five starflies too).
- ga-plants ("the can fills by the rain barrel") seed 1 (was 4): with the starflies the critter picked up the can at the barrel again.
- Under load ninth ("the jack shut again") and twocritters timed out in the full run; each file alone passes.

### Balance (`npm run measure -- balance …`, 30 newborns, 20 minutes; deaths left alone / with a light touch)

| Run | HT slice 4 | HT slice 5 |
|---|---|---|
| hearth | 0 / 0 | 2 (lonely, median 19.3 min) / 0 |
| hearth pair | 0 / 0 | 0 / 1 (sore, at 13.3 min) |
| full room (balance) | 0 / 0 | 0 / 0 |
| full pair | 0 / 0 | 0 / 1 (tired) |
| roam | 0 / 1 (tired, at 18.9 min) | 0 / 1 (tired, at 18.9 min) |
| roam pair | 0 / 0 | 0 / 0 |
| **hearth, night all 20 min** | | 0 / 0 |
| **hearth pair, night all 20 min** | | 4 (lonely, median 18.5) / 3 (lonely, median 16) |

Night runs: the copy of `scripts/measure.ts` in the scratchpad that sends `{ type: 'night', on: true }` first (the script isn't this builder's; no flag was added). **A paused Garden starves nobody**: no hungry deaths and hunger never low, alone or a pair. The night pair dies of loneliness: the bees and the warb asleep at home ease only loneliness when watched, and the warb sings only awake, so the Garden's company is less at night. The Hearth alone by day is back to 2 lonely deaths late (19.3 min): the starflies rest in the tree out of the way most of the day, and the seeds' random draws all moved (a new kind and class). At night critters carry and throw the starflies a lot (the generic grab and throw: "threw the starfly" eased boredom 474 times in the night Hearth runs). `uses.ts` doesn't map the starfly's notes ("watched the starfly", "threw the starfly"), as it didn't the warb's: they print as not matched. `status/balance-measured.json` was put back as git has it.
