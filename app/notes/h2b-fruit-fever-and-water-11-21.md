## H2b: fruit, fever and water (11/21)

From `research/critters-temperature-time.md` (H2's second half: TE14, TE18, SK3, SK4, and SK1 and SK5 for fever). Branch `h2b-fruit-fever`, on main after the H1/H2a review fixes. `npm run measure -- h2b` prints the numbers below (about 3 minutes; not part of the full run). **Save version 17.** Rob said go on HQ's defaults: after stage 9 the plant starts again from the bud; overripe fruit is its own class, told apart by shape and smell; a fever hurts only through feelings (TE4) and doesn't spread (SK5); "sick" is taught by tapping it while it has a fever; water cooler than tepid waits for H3's ice box.

### Try it (5 minutes)

1. `npm run dev -- --port 5188` (any port but your saved pet's), open `?seed=7`, and press the speed button to 4×. The plant (the pot by the window) flowers at about 16 minutes of game time and grows its first plum about 1.5 minutes later, so at 4× that is about 4 to 5 real minutes. While you wait, do step 4.
2. Watch the plant: one blue plum hangs on it, then two. One drops to the right of the pot ("A ripe fruit fell from the plant."), then the other to the left, and the flower goes: a bare stalk with a dry tip ("The flower is over: the plant will bud again."). A few minutes later it is a bud again.
3. Leave a fallen plum alone about 2 minutes of game time: it slumps, wrinkles, goes dark with brown spots, its leaf curls, and flies and stink lines rise from it ("A fruit has gone overripe: wrinkled, with flies over it."). If the critter eats it, the log says "It has a fever: it feels hot and achy. Rest, away from the fire, helps.", its face sways with spiral eyes and a thermometer, and the panel's body heat says "fever, about N s left". Give it a name first, then while it has the fever, tap it, say "sick", Pat: "sick" is about its own body, and it says "<name> sick" when it feels it. To stop it eating overripe fruit, press Scold as it bites one.
4. Water: light the torch and hang it over the cauldron (H1's step 3), then drag the water urn beside the lit cauldron. In about a minute of game time steam rises from it: warm water, which makes it a little sleepy. Drag it away and the steam stops after about 1.5 minutes. Put it by the fountain and it fills with tepid water: no mark, it only fills.

### What was built

- **The plant fruits (TE14).** After the flower it grows a plum (90 s of plain growth), a second (60 s), drops one to the right of the pot (60 s), drops the other to the left and the flower goes ("spent", 60 s), and after 120 s more it is a bud again, so it flowers again about 7 minutes later. One fruiting is about 13 minutes; the first flower takes about 16. Window and watering speed it all up as before. To the critter a plant with fruit on it is still the plant in flower (the flower still cures and is still bitter when well); eating the flower cuts it back to a sprout, as before, and the fruit still on it is lost. **It grows only by day:** `growsNow` in `things/fruit.ts` is the one place D1 sets; for now it is always day. Two fruit are in the full room, away until the plant drops them (the loaf's pattern: things come from somewhere, X3). The classic room has none.
- **The fruit, ripe and overripe.** Fallen, a plum is ripe for 120 s: it fills more than a whole loaf (hunger -0.55, upset -0.04) and its colour catches the eye. Then it is overripe for 180 s: a different class to the critter, so it can learn "no" for it apart from ripe fruit; it fills less (-0.3), it smells (0.12), and eaten, it brings on a fever. Then it is gone (rotted away), ready to be the plant's next fruit. It can be carried, thrown, fed by hand and put in the basket (where it keeps ripening: see Shaky).
- **Fever (SK3), wired.** `core/fever.ts`. Its numbers moved from `sickness.ts` into the genome (`sick.fever`). It lasts 180 s of its own clock; the clock runs twice as fast while it rests or sleeps, half as fast in hot air (by a fire) and 1.5 times as fast in cold air. While it lasts, its body warms toward half way from the middle to hot (0.75) at 0.005 a second; once over, it gives that warmth back, never below the air. Sore and tired climb 1.5 times as fast by themselves, it aches a little (pain +0.0005 a second), walks at 0.8 and does a little less. It hurts only through those feelings (TE4: a fever never kills by itself) and doesn't spread (SK5). A second overripe fruit while feverish starts the clock again. Its face is the puppet's feverish one (swaying, spiral eyes, a thermometer), after the six low states and asleep, before hot and cold.
- **"sick" (SK4).** The body words are now hot, cold and sick (`BODY_FEELS`). Tapped while feverish, say a word and Pat: it means its own body feeling sick, and it says it when it feels it. Hot and cold keep their "one word, two senses" pairing with the trait; sick has no trait.
- **Water hot, tepid or cold (TE18).** The urn's water has a warmth like the soup bowl. The fountain gives tepid water (0.5). By the lit torch or the lit cauldron it warms (steam over it), and away from heat it drifts back to the air (half way every 90 s, as the soup). Drinking it: **tepid only fills** (hunger -0.38 and a little calm; it used to ease tiredness 0.3 too), **cold eases tiredness** as well (-0.3, frost on it), **warm makes it a little sleepy** (tiredness +0.05, unpunished, as hot soup does). A drink fills more than a bowl of soup (0.3) and less than a whole loaf (0.45), as before. Nothing in the room makes water cold yet (H3). The urn's warmth moves the body like food does (H1), so tepid water warms a cold critter a little.
- **Saves.** Version 17 keeps the fever's clock and its warmth, each fruit's fallen time, and the urn's warmth. An older save loads with no fever, the urn tepid, every word with a link for "sick", and the two fruit added (the new-things notice names the fruit once). A save with a fallen time on anything but a fruit, a fruit out with none, or a fever out of range is refused.
- **The page.** The plum hanging on the plant, a bare stalk when spent; a fallen plum ripe (round, smooth, shiny, a green leaf) or overripe (slumped and wider, a wrinkled outline, creases and spots, a bent stalk and a dead leaf, flies, stink lines): by shape first, darker too, never colour alone. Steam or frost on the urn. Log lines for each fruiting stage, a fruit falling, going overripe and rotting away, and a fever starting and ending. The panel's body-heat note says how long the fever has left and whether resting or the heat is changing that. The info cards say what each does.
- **The balance score** reads the fever (it aches; sore and tired climbing faster is listed, not counted), cold and warm water, and the fruit at its real rate (twice a fruiting, not once a minute).

### What I measured (`npm run measure -- h2b`; full room, 30 newborns each)

**How often the plant fruits, and how often a newborn eats overripe fruit** (alone, death off):

| | Fruit fell, a pet | First at (median) | Eaten ripe | Eaten overripe | Rotted away | Had a fever |
|---|---|---|---|---|---|---|
| The room as it starts, 20 minutes | 1.03 | 19.8 min | 0 | 0 | 0.13 | 0 of 30 |
| ... 40 minutes | 3.80 | 19.8 min | 0 | 0 | 3.67 | 0 of 30 |
| The plant in flower at the start, 20 minutes | 1.57 | 3.5 min | 0.53 | 0.27 | 0.20 | 6 of 30 (feverish 2.8% of the time) |

So in the 20 minutes the harshness test lasts, the first fruit lands only at the very end, and **a newborn left alone never gets a fever** (the harshness runs below count none). Over 40 minutes nearly every fruit rots where it fell (3.67 of 3.80): a newborn rarely goes to it. With the plant already in flower, about one fruit in three is eaten and one in five of those overripe.

**How long a fever lasts** (caught at 5 s, death off):

| | Lasts (median) | Temperature peaks at | As it ends: sore, tired | A well one the same way |
|---|---|---|---|---|
| Roaming | 160 s (150 to 180) | 0.75 | 0.06, 0.35 | 0.03, 0.38 |
| Resting | 90 s | 0.74 | 0.05, 0.21 | 0.00, 0.16 |
| By the fire | 360 s | 0.87 | 1.00, 1.00 | 1.00, 1.00 |

Resting halves it; by the fire it lasts twice as long, but the fire's burns are what hurt there (a well critter held there is just as sore). Roaming, it rests some of the time, so 160 s, not 180. Its own cost is small: sore and tired end a few hundredths higher than a well one's.

**Teaching "no" for the overripe fruit** (an overripe and a ripe fruit by the plant, each put back 20 s after it is eaten, hungry every minute, 10 minutes, death off; target: under a third of never told by minutes 8 to 10, 0.53):

| | Overripe eaten, minutes 1-2 → 8-10 (a minute) | Ripe eaten | Fevers a pet |
|---|---|---|---|
| Never told | 0.82 → 1.58 | 0.80 → 1.39 | 1.23 |
| Scold pressed at each bite | 0.50 → **0.38** | 0.70 → 1.12 | 1.43 |
| "no rotten" said at each bite ("no" taught as its scold word first, pass 15) | 0.47 → 0.90 | 0.48 → 1.21 | 1.10 |

**Scold works** (0.38, under the target) and leaves ripe fruit nearly alone (1.12 against 1.39). **"no rotten" doesn't** (0.90): the word "rotten" is learned (30 of 30) and the spoken "no" pulls a little, but it fades by minute 8. Fevers don't fall with Scold: the bites it still takes are spread out, so each is a new fever, where a never-told pet eats several inside one fever.

**"sick"**: learned in 1 go, 30 of 30.

**The urn by the lit cauldron**: steam after a median 0.95 min, 0.85 warm after 3 minutes there; moved away, the steam stops after 1.6 min and it is back near the room's air after 4.2 min.

**Teaching time (P4, the same 11 actions, alone): 12.7 s, 4 of 330 failed**, exactly main's (the same 330 lessons; target 9.5 s, missed on main since H1 and H2a met).

**Harshness** (death on, 20 minutes; reported, not tuned):

| | Main | H2b |
|---|---|---|
| A newborn alone | 28 of 30 (lonely 20, hungry 6, tired 1, bored 1), median 12.0 min | 29 of 30 (lonely 21, hungry 7, tired 1), median 11.7 min; fevers 0 |
| A pair alone | 49 of 60 (hungry 27, lonely 8, scared 8, bored 3, tired 3), median 7.6 min | 48 of 60 (hungry 30, scared 6, lonely 6, tired 4, bored 2), median 8.3 min; fevers 0 |

### Every number that moved

**The classic room gives exactly the numbers it did**: the full measure's first 88 lines are identical. **Teaching time is identical** everywhere it is measured (`-- h2b`, `-- h2`, the full run's teach lines).

**The full room: one cause.** Tepid water no longer eases tiredness (TE18: "tepid only fills"). Before, each of the urn's three drinks eased tiredness 0.3, and the fountain refills it. To prove it is the only cause, I ran the same seeds on a copy of this branch with that one line put back (tepid water easing tiredness again, everything else of H2b in: the fruit, the fever, the urn's warmth): `-- h2` came out **identical to main, line for line**, harshness included; `-- h1` the same but for a few body temperatures a thousandth apart, `-- r1` but for one share a tenth of a point apart, `-- c1` the same deaths (49 of 60) with every affinity and loneliness within 0.01; `fifteenth.ts` the same but for two touch rates 0.01 apart; `thirteenth.ts` (run through section 8, the plant; the sections after it are death off) the same deaths in every 20-minute run, the plant's flowering included, with a few seconds of sleep and low states apart, but one fewer in its 25-minute run (fed 5 minutes, then alone 20: the fruit is out for its last 5 minutes); and the full run identical but for five lines, none of them a death count (a few decisions in the hand's test, a second of boredom's low in the 20-minute run, one fewer thing named within 3 goes by eye and look). Those last differences are the rest of H2b: the urn's warmth now moves the body when it drinks (H1's food rule, a hair), and the first fruit landing at 19.8 minutes of a 20-minute run. So the fruit, the plant's cycling past the flower and the fever move nothing else in 20 minutes: the two fruit start away, a thing that is away draws no noise from the random stream, and no newborn alone eats one. With the drink no longer easing tiredness it stays tired longer, lies down a little more and takes a different course, and every full-room number moves a little for that.

| | Main | H2b | Why |
|---|---|---|---|
| Alone 20 minutes (twelfth, thirteenth, `-- balance`, `-- h1`, `-- h2`) | 28 of 30 | 29 of 30 (lonely 21, hungry 7) | Tepid water: tired longer, a different course |
| Alone 10 minutes (twelfth) | 4 of 30 (hungry 3) | 6 of 30 (hungry 5); languor 62 s a pet in 21 (was 50 s in 17); tired at the end 0.48 (was 0.39) | Tepid water |
| ... music at the start | 6 of 30 | 7 of 30 | Tepid water |
| Fed by hand 5 minutes, then alone 10 | 4 of 30 | 3 of 30 | Tepid water |
| A pair alone 20 minutes (`-- c1`, `-- h1`, `-- h2`) | 49 of 60 | 48 of 60 | Tepid water |
| `-- h1`: the torch lit over the cauldron, alone | 30 of 30 (sore 15) | 28 of 30 (sore 13) | Tepid water |
| `-- h1`: roaming, the room as it starts: cold | 56.8% of the time; 0.357 at 5 min | 49.7%; 0.399 | Tepid water (put back, 56.8% and 0.357 again): a different course |
| Lying down a minute, alone 10 minutes (tenth) | 6.1 s | 6.2 s | Tepid water |
| `-- balance`, left alone: low (above 0.7) / worst | hungry 15.2% / 7.3%, bored 17.6% / 10.6%, scared 6.9% / 0.3% | hungry 16.9% / 8.6%, bored 11.8% / 6.9%, scared 8.2% / 0.8% | Tepid water |
| Light touch (`-- balance`) | 0 of 30 | 0 of 30 | |
| `-- h2`, B4: alone, the first press that got a loaf | median 73.7 s (16 of 30) | 139.8 s (17 of 30) | A different course |
| `-- r1`: the candle on the high shelf, the ladder in place | touched by 14 of 30 | 18 of 30 | A different course; the done-when (never with the ladder away) holds, 0 of 30 |
| An old pet, starved 5 minutes, reloaded: fed itself within 3 minutes | 1 of 30 | 0 of 30 | A different course |
| A thing's name in one go, 11 things | 290 of 330 | 287 | A different course |
| "sleep" taught | 27 of 30, 8.9 s | 28 of 30, 9.6 s | A different course |
| The 12-word session, full room | 24 of 30, 180 s | 25 of 30, 182 s | A different course |
| Attention, alone (tenth) | fountain 6% | fountain 8% | A different course |
| Everything else in the full room (the candle and jack lessons, the doll, the lamp, the platform, the hand, `-- c1`'s affinity and fear) | | a few points either way | A different course |
| Thirteenth: left alone 20 minutes, each of its variants (no disappointment; disappointment as upset; loneliness 0.001 a second; 0.0007; death after 6 minutes at its worst; section 15 off) | 30, 29, 21, 18, 25, 29 of 30 | 28, 28, 25, 18, 26, 29 | Tepid water |
| Thirteenth: a light touch (each of its versions) | 1 of 30 (bored) | 0 of 30 | Tepid water |
| Thirteenth: fed by hand 5 minutes, then alone 20 | 28 of 30 | 27 of 30 | **The fruit**: this run is 25 minutes, and the first fruit lands at 19.8 (with tepid water put back, still 27) |
| Thirteenth: the plant flowered, left alone | 6 of 30 | 4 of 30 | Tepid water: dead sooner |
| Fifteenth: a firmly wrong "eat", never told, 10 minutes | 11 of 30 die, 54 meals | 11 of 30, 28 meals | Tepid water (put back: 54 again) |
| ... told "eat" (meaning jump) whenever hungry | 22 of 30 (tired 15), 11 meals | 22 of 30 (tired 13), 7 meals | Tepid water |
| Fifteenth: "no candle", minutes 8 to 10, against a third of never told | 0.11 against 0.09: missed | 0.16 against 0.10: missed | Tepid water |
| Fifteenth: fixing a firmly wrong "eat" | median 3 corrections, 30 of 30 | the same | |

**The balance score** (read from the code): the fruit (ripe fills 0.55, twice a fruiting), the overripe fruit (fills 0.3, and the fever), cold water (eases tiredness 0.3) and warm water (sleepy 0.05) are new rows; tepid water no longer eases tiredness; "a fever: it aches" comes round once a fruit, and the fever's faster sore and tired are listed, not counted. **The measured balance** (`-- balance`, not committed: HQ regenerates it) is in the table above.

### Tests

`npm test`: 611 (22 new in `core/h2b.test.ts`, one or more for each check above: the fruiting stages and their timing, growing only by day, ripe then overripe then gone, how each shows, how much each fills, a newborn eating an overripe fruit and falling sick in play, the fever's warmth, its climbs, aches and pace, rest and the fire, defined once and not spreading, "sick" learned and said, water tepid, warm by the cauldron and cooling, what each warmth does, a save round trip with a fever under way, fruit on the plant, an overripe fruit and a warm urn, a version 16 save, and the refused saves; and one in `view/render/critter.test.ts` for the feverish face). `meet.test.ts`'s everything-going save now has the plant about to drop its fruit, an overripe fruit and a fever. `npm run typecheck` and `npm run build` pass.

### Checked in the browser, and what wasn't

Port 5188, `?seed=7`, in my own tab, with the states set through `window.__critters.state()`: the plant with two plums hanging, the spent plant's bare stalk, a ripe plum, an overripe one (slumped, wrinkled, spots, dead leaf, flies, stink lines), the warm urn with steam over it; all of them told apart in grayscale. The feverish face (spiral eyes, thermometer) and the panel's "fever, about N s left"; the log line when a fruit goes overripe. At 375 px: no sideways scroll, the text box sits just under the map strip. No console errors. **Not checked:** waiting the 20 minutes for a real first fruit (the hidden pane runs the sim at a crawl), a real phone, Rob's own saved pet.

### Shaky, or for Rob to call

- **Overripe fruit barely matters to a newborn alone**: the first fruit falls at 19.8 minutes and most rot untouched. If Rob wants fever to be part of early play, the plant could start further on, or fruit sooner. A default, not tuned.
- **Spoken "no" doesn't teach "no rotten"** (0.90 against the 0.53 target); Scold does. Same shape as pass 15's "no candle", which just missed.
- **A fruit in the basket keeps its clock**: it can go overripe and rot away in there (it disappears from the basket). Simple, but Rob may want the basket to keep it.
- **Water cools only to the room's air** (tepid): nothing makes it cold until H3. Cold water's row is built and tested by setting the urn cold.
- **Teaching time** is 12.7 s against 9.5, as on main: H2b didn't move it, but the miss is still there (since H1 and H2a met).
- The fever's numbers are HQ's defaults (180 s, rest ×2, by a fire ×0.5, half way to hot, climbs ×1.5). Untuned.

### For C2, D1 and H3

- **D1 (day and night):** `growsNow(s)` in `core/things/fruit.ts` is the only switch; `tickPlant` returns early when it is false, which stops growing and fruiting both. The fruit's ripe-to-overripe clock (`tickFruit`) runs regardless.
- **H3 (cold things):** water and soup already have a cold row each (`waterByWarmth`, `soupByWarmth` in `things/affordance.ts`); a cold source only needs a negative `senses.heat` and `airAt` does the rest (the urn and the bowl drift to it). The fever's pace already reads cold air (`coolTimes` 1.5, in `sick.fever`), and `sickness.ts` lists "cold: a cool spot" as a help, waiting for the fan and the ice box.
- **C2 (talking to each other):** "sick" is a body word like hot and cold (`BODY_FEELS`, the `body` links); a critter can say "<name> sick". The fever doesn't spread (`spreads: false` in `sickness.ts`); if a later pass wants it to, that is the one flag.

### After the review (11/21)

A fresh-eyes review of H2b found one way to lose a game on reload, and a root cause behind it and two oddities. Fixed on main; tests in `review-h2b.test.ts`.

- **The root cause.** An action found its thing again by class on every tick. Before H2b each class had one thing, so that was always the same thing. The plant's two plums share a class, and a plum changes class as it ripens and rots, so a go could slide onto the other plum partway through.
- **The lost game.** A critter picking up a plum that went overripe as it reached could take the other, ripe plum out of your hand. The save then had a thing in its paws and in your hand at once, which the loader refuses (a newborn on reload). The window was narrow: you had to be dragging the other plum through a save.
- **The oddities.** A plum going overripe mid-throw landed as "threw the thing" (boredom eased, nothing thrown: the one unmatched use in `measure -- balance`), or made the other plum jump across the room into the throw; eating could eat the other plum from across the room. And "the fruit" always meant the room's first plum, so with the second at its feet and the first far off, it walked to the far one, and its eye was drawn by the far one's distance.
- **The fix.** Each go remembers the thing it began on (`pet.target`, saved, so a reload carries on exactly). While that thing is still there and still the class it is attending to, that is the thing; once it is gone, or has ripened or rotted into something else, the go has nothing (and picking up, carrying or throwing nothing ends the go). "The fruit" means the one it holds, else the nearest. With one thing of a class, as every other thing is, this is exactly what it did before: all 611 earlier tests pass unchanged. A grab never takes what is in your hand, and a save whose remembered thing an upgrade took out forgets it rather than being refused.

`npm test` 618, `npm run typecheck` pass; the review's fuzz (30 seeds × 30,000 ticks, every command, saves checked every 50 ticks) finds nothing. No game number changed outside the fruit.
