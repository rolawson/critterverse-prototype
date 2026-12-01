## H3: the ice box, cold water, the fan bot, and the room as a house (11/22, merged into main 11/23)

Rob's notes of 11/22, planned in `research/critters-temperature-time.md` ("H3"). His two calls: the ice box is his alone (the critter can't open it), and the areas run bedroom, lounge, hearth, play area, left to right.

### Try it (about 5 minutes)

Open a saved critter: the room is relaid as a house and a notice says so (its save becomes version 19, which builds from before H3 can't read). Drag the loaf onto the ice box (the grey chest on the low shelf), tap the ice box: a button with the loaf's picture shows above it and the power switch beside it. Switch it on (frost and a snowflake on the lid), press the loaf's button: the loaf comes out on the floor beside it. Tap the fan bot (the orb hanging in the air over the hearth), press its button: on (its eyes light, cold air falls from it), press again: flying (it tilts and goes along the room). Fly it over the lit torch and the torch goes out.

### What was built

- **The ice box (IB1 to IB9), `core/things/icebox.ts`.** The basket of H2a, renamed (`RENAMED.classes.basket`): holds 3 (`world.iceboxHolds`, was 4), off or on (its power button). On, soup and water in it go to cold (`heat.iceboxCold` 0.1) with a half-life of 17 s, so cold in about 30 s; off, they go toward the room's air as on the floor. A plum kept while it's on stops ageing (its `fellAt` moves on with the clock) and carries on where it left off. Soup can go in now (bowl and all). A loaf in it isn't out in the room, so the bread box makes another: the full room has four loaves, one out and three spare. Each kept thing has its own button above the open ice box (its picture and name); a press takes it out onto the floor beside the box. The critter can't open it (Rob): it can nudge it or chew it, as before.
- **Cold water (WA1 to WA3).** The fountain fills the urn cold (`heat.fountainWater` 0.1, was tepid 0.5); it goes tepid toward the room's air in about 2 minutes, the ice box makes it cold again, the lit cauldron or torch hot.
- **Sleeping by the fountain (WA3).** The lamp's rule turned round, as a sound number (`Sound.lulls`, `world.fountainLullRange` 30): within it, the critter goes to sleep by itself at 0.8 of its usual line (`body.lullSleepShare`) and sleep rests it ×1.25 (`body.lullSleepTimes`). A light or a window still stops it. The bed is inside the lull.
- **The fan bot (TE11), `core/things/fan.ts`, `view/render/fan.ts`.** An orb with two propellers on a new level, `AIR` (24 px up, out of reach). One button cycles off, on, flying. Turning, it cools the air below it (`heat.fanCold` 0.5 within `heat.fanRange` 45: the floor right under it reads cold, so a feverish critter there cools faster); flying, it goes 6 steps a second to the end of the room and back; within 10 steps it blows out a lit candle or the lit torch (a `blownOut` event), not the cauldron. Rob can drag it along the room; it stays in the air.
- **The room as a house.** Bedroom (bed, candle), lounge (fountain, plant, the urn, the torch on the wall ring at 85), hearth (cauldron, soup, bread box on the stoop, the ice box on the low shelf), play area (trampoline, ball, jack, doll, the platform), the high shelf at the right with the lamp and jambox and the ladder beside it, the fan in the air over the hearth. The room is 340 wide as before; the structure moved (stoop 155, low shelf 180, ladder 309, high shelf 322, wall rings 85 and 130).
- **Saves.** Version 19. A version 18 save: the basket becomes the off ice box with what it held (a fourth thing goes on the floor beside it), the fountain's water default moves to cold, and a full room is relaid in the new places (the "house" notice; critters back on the floor, a sleeper moved to the bed). Each missing thing is added (the fan, three spare loaves, more plums) and the notice names only what is new.
- **The pictures** (`status/pictures/`) draw each kind once; 49 pictures, with the ice box on and off and the fan bot in each state.

### Measured

`npm run measure -- h3` (30 newborns, full room, death off):

| Check | Result |
|---|---|
| A little tired (0.54) put in the bed, by the fountain / the lull taken out | dropped off at median 0.7 s / 7.0 s; slept 20 s either way and woke rested; asleep 12.7% / 13.4% of 10 minutes |
| Tired (0.75) put in the bed, by the fountain / the lull taken out | dropped off at 0.9 s either way; slept 30 s either way; asleep 14.5% / 14.0% |
| A fever held under the fan bot, on / off | lasts 120 s / 180 s; its temperature peaks at 0.75 either way |

On the floor, no bed in the room, left free (a scratch run on 11/23, 30 newborns, the game's own numbers):

| Where it starts | A little tired (0.54) | Tired (0.75) | Tiredness eases, asleep |
|---|---|---|---|
| By the fountain | 0.5 s | 0.5 s | 0.0365 a second |
| By the fountain, the lull taken out | 7.6 s | 0.5 s | 0.029 |
| Elsewhere (at 150) | 11.8 s | 5.9 s | 0.029 |

(It walks up to the fountain and sleeps there, at 29 to 34. A test that pins it in place never lets it arrive, so it never sleeps: that was the test.)

The ice box's numbers are in `h3.test.ts` (soup and water cold in about 30 s, a plum kept 20 minutes comes out as it went in, a fourth thing refused, the water tepid in about 2 minutes).

`npm run measure -- h2b`, main against this branch (with Rob's 26 effect changes in both):

| Check | main | H3 |
|---|---|---|
| A newborn alone 20 minutes, death on | 24 of 30 die (lonely 12, hungry 10, bored 2) | 24 of 30 (hungry 19, lonely 3, bored 1, tired 1) |
| A pair alone 20 minutes | 39 of 60 (hungry 29, bored 6, lonely 4) | 50 of 60 (hungry 40, lonely 5, tired 4, bored 1) |
| Fevers in those runs | 0 and 1 | 5 and 3 |
| The plant's first fruit falls (the room as it starts) | median 19.8 min | 9.9 min |
| Teaching time (P4, 11 actions × 30) | 12.7 s | 11.8 s |

Which part of H3 does it isn't known. Two scratch runs (the same 30 seeds, pairs, 20 minutes) point opposite ways, so neither the layout nor the lull can be blamed:

| Pair deaths of 60 | H3 as built | the lull taken out | the old layout |
|---|---|---|---|
| with Rob's effect changes (as in the table above) | 50 | 42 | 43 |
| without them (the game's own numbers) | 45 | 54 | 47 |

For a newborn alone the same variants give 24, 25, 23 (with) and 26, 26, 30 (without). The gaps between variants are about the size of chance at 60 critters (one standard deviation of a difference is about 5, more since a pair's two deaths aren't independent). The 50 against main's 39 is a bit over two of those: likely real, not certain. The newborn alone dies as often as on main, but of hunger nearly twice as often (19, was 10) and of loneliness less (3, was 12).

### What it showed

- The lull works where it can: a little tired, the critter drops off at once in the bed by the fountain (0.7 s, against 7 s). It doesn't make sleep longer or deeper in practice: sleeps last 20 to 60 s by the genome's limits, and a newborn's first sleep hits the 20 s floor fully rested either way.
- The fan bot is a real fever cure: held under it, a fever lasts two thirds as long (120 s against 180).
- The new layout puts the plant under a window (it stands at 54, the window is 42 to 58; on main it stood at 97, under none), so it fruits twice as early (the first plum at 10 minutes, was 20); with five plums a fruiting can leave more on the floor, so a newborn alone now meets a fever in 20 minutes (5 fevers in 30 runs, was 0).
- Left alone, a pair starves more often (50 of 60, was 39; why isn't known, see above). Not tuned: Rob's call, with the bread box question from H2a.

### Calls I made

- The ice box starts off, and cools only what is in it (a closed box).
- A thing taken out lands on the floor beside the ice box, on the room's wider side if a wall is in the way.
- A kept loaf cools but eats as tepid (only soup and water have cold effects); a plum has no temperature and only stops ageing.
- The fan bot's button cycles off, on, flying; it doesn't put out the cauldron (its fire is under a pot); it starts off, over the hearth.
- Old saves are relaid in the new places, with a notice, rather than keeping their old spots.
- The lull is the lamp's rule turned round (0.8 of the line, ×1.25 rest), as planned.

### Checked in the browser

An old save loads with the house notice. The loaf dragged onto the ice box goes in (its count shows 1); the ice box's switch turns it frosty; the loaf's button takes it out beside the box. The fan bot's button goes on (eyes lit, cold air falling, its button now an arrow), then flying (tilted, speed lines, going left); dragged, it stays in the air and keeps flying. Its stop button and the ice box's off switch were pressed on 11/23. Phone width reads; no console errors. Not tried in the browser (tests only): the fan bot blowing out the torch or candle, cold soup and water, the kept plum. The notice's wording was changed after it was last seen on screen.

### Shaky

- The pair's harshness and the fevers moved with the layout; 60 runs is not many.
- The old mechanics tests run in the old layout (`preH3Layout` in `testkit.ts`), so they still test what they were written for; H3's layout has its own tests in `h3.test.ts`.

### Not built

- The pouf and the mirror (LT1, LT2): later, not placed.
