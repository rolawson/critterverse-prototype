## H1: hot and cold (11/21)

From `research/critters-temperature-time.md` (TE1 to TE8, TE15 to TE17, TR1 to TR5, X1 for temperature). Branch `h1-hot-cold`. `npm run measure -- h1` prints the heat numbers (about as long as the full run; not part of it). Save version 16. Rob said go on HQ's defaults: one word "hot", the tap decides which sense (TR4); temperature never kills by itself (TE4); Rob lights the torch, a critter never carries it.

### Try it (5 minutes)

1. `npm run dev` on a port that isn't your saved pet's, with `?seed=7`, and scroll the room right to the candle. High on the wall between the candle and the jack, a torch hangs in its ring, unlit.
2. Press the torch button (the last icon in the bar, or tap the torch, then its button). It lights, and lights the candle beside it: the log says "You lit the torch." and "The torch lit the candle.". The candle's button now only blows it out; to light it again, bring the lit torch close.
3. Drag the torch to the second ring, over the cauldron (past the jambox). The cauldron lights ("The cauldron is lit: the torch is close.") and steams. When the bowl beside it is empty, the cauldron fills it after 8 s: hot soup with steam over it. Drag the torch away and the cauldron goes out; the next bowl is cold, with frost on it.
4. Watch the critter's panel: **body heat** is a bar from a blue "cold" end to an orange "hot" end, the plain middle third is comfortable, a thin mark is the very middle, and a tall dark marker is where it is. Under it: the air where it stands and, past the band, which feelings climb faster and slower. It moves slowly (minutes): stand it by the lit cauldron for about 10 minutes and it goes hot (sweat drops and heat lines; with two critters, a card that says "hot").
5. Words: say "hot" at the hot soup, then at the lit torch (tap it, say, Pat). After two different hot things it means hot things ("hot = hot things"). Taught only at the soup, it means the soup. Give it a name first, then, while it is hot, tap it, say "hot", Pat: "hot" is about its own body, and it says "<name> hot" when it feels hot.

### What was built

- **Heat is a sense** (`senses.heat` beside light and sound in `world.ts`): a strength and a range. The lit torch, the lit cauldron, the lit candle and the bed give heat. The air at a spot is the room's own (0.5) plus each source's strength, less the further away by `hypot(along the room, difference in height)`, nothing at its range (`heat.ts`, `airAt`). Not clamped: by the lit cauldron the air is 1.1.
- **Each critter has its own temperature** (`pet.temp`, 0 cold to 1 hot, 0.5 at birth; in the save). Its body goes toward the air where it stands at no more than `bodyPerSec` 0.00025 a second (a quarter of tiredness's own 0.001, the slowest feeling's), full speed while 0.1 or more away. Exercise warms it (a third output of effort, beside tiredness and hunger: 0.001 an effort). Food carries its temperature: eating moves the body by (its warmth − 0.5) × 0.1, so a hot bowl warms it 0.04 and a cold one cools it 0.04.
- **Rob's table (TE3)** changes only how fast each feeling climbs by itself (its own drift, and upset's and soreness's climb once high): ×1 inside the comfortable middle third, straight up to ×1.5 or down to ×0.5 at the ends. Hot: tiredness, upset, soreness and fear faster; hunger, boredom and loneliness slower. Cold: the other way round. What things add or take away is untouched. Fear has no climb of its own, so the table does nothing to it today. **It never kills by itself** (a test holds it at each end for 10 minutes with its feelings kept low: it stays well).
- **The torch (TE7):** on wall spot 1, unlit. Rob lights it and puts it out with its button; nothing else does. Rob can drag it to the other ring, the floor or a shelf (a wall spot is a level of its own, -5 and -6, and only the torch can go there; out of reach from the floor). A critter never picks it up. Lit, it gives light (more than the candle, less than the lava lamp) and the most heat, and burns more than the candle when touched (0.75 against 0.5). It lights a candle that comes within 12 steps of it (once, as it comes close).
- **The cauldron (TE8):** on the floor under wall spot 2 (244). Lit while the lit torch is within 12 steps, never runs out, and fills an empty bowl within 14 steps of it 8 s after it gets there: hot soup (0.9) while lit, cold soup (0.1) while not. The soup bowl moved from beside the apple (71) to beside the cauldron (232). Lit, it burns when touched (0.9).
- **The soup by its warmth (TE17):** hot, as before plus a little fun ("ate the hot soup (warm and cosy)"); tepid, plain ("ate the tepid soup", no calm or sleepiness); cold, refreshing (tiredness −0.08) and a little dull (boredom +0.05). A bowl's warmth halves its gap to the local air every 90 s, so a hot bowl away from the fire is tepid in about 2 minutes; by the lit cauldron it stays hot.
- **Hot and cold as words (TR1 to TR4).** A thing's trait is what shows: a flame is hot, the unlit cauldron cold, a bowl by its soup (`traitOf`). A word can mean a trait, or the critter's own body hot or cold, beside the old kinds. A thing and its trait are not rivals for a word: said at the hot soup, "hot" may mean either, and only another hot thing tells which, so a word mostly about a thing no longer pushes its trait down; once the trait is what stays the same across things, it wins. Tapped and hot, the word is about its own body. The thinking panel shows "hot = hot things", "= the soup", or "= hot things, and feeling hot" for one word with both senses. TR3 (more traits) is not built.
- **What shows (X1):** steam (three wavy rising lines) over a hot bowl and the lit cauldron, frost (six-armed crystals) on a cold bowl and the unlit cauldron; sweat drops and heat lines on a hot critter, a shiver and a snowflake on a cold one, and the card says "hot" or "cold" with its printed mark. All by shape and word, never colour alone.
- **Debug-only:** the candle's light button and the soup's refill button (bar and room) show only with the debug switch on. The commands stay for tests and the measures.
- **Saves.** Version 16 keeps each critter's temperature, its words' trait and body links, each bowl's warmth, the wall spots and the torch on one. An older save loads with every temperature in the middle, the soup tepid, the wall spots in place, and the torch and cauldron added (the new-things notice names them). A save with a thing other than the torch on a wall spot, wall spots that don't match the room, or a temperature outside 0 to 1 is refused.

### What I measured (`npm run measure -- h1`, 30 newborns each, full room)

**Its temperature** (mean of 30; death off):

| | 1 min | 5 min | 10 min | 20 min | Hot / cold of the time |
|---|---|---|---|---|---|
| Held by the lit torch, on the floor | 0.52 | 0.60 | 0.69 | 0.87 | 57% / 0% |
| Held by the lit cauldron | 0.53 | 0.61 | 0.71 | 0.93 | 61% / 0% |
| Held far from both, the torch over the cauldron | 0.51 | 0.52 | 0.53 | 0.53 | 0% / 0% |
| Roaming, the torch over the cauldron | 0.54 | 0.76 | 0.84 | 0.85 | 58% / 0% |
| **Roaming, the room as it starts (torch out)** | 0.51 | 0.42 | 0.25 | 0.20 | 0% / **48%** |
| The same, no exercise heat | 0.50 | 0.37 | 0.19 | 0.15 | 0% / 50% |

Held by a fire it takes about 10 minutes to leave the band. Roaming in the room as it starts, it goes cold: the unlit cauldron keeps filling the bowl with cold soup, it eats about 4 bowls a minute, each cools it 0.04, and its body warms back toward the air at only 0.015 a minute. Exercise warms it a little (0.05 by 20 minutes).

**How fast each feeling climbs in play** (held at an end for 10 minutes, death off, against the middle): at the hot end hungry ×0.62, bored ×0.62, lonely ×0.51, tired ×1.05, upset ×0.91, scared ×1.13; at the cold end hungry ×1.30, bored ×1.13, lonely ×1.16, tired ×0.96. The table's ×1.5 shows fully only on a feeling that climbs mostly by itself (loneliness); tiredness climbs mostly from effort, which the table leaves alone, so hot it climbs only 5% faster.

**Words.** "hot" said in turn at the hot soup, the lit torch, the lit candle and the lit cauldron (tap, say, Pat): about the trait after a median of 2 goes (range 2 to 8), 30 of 30 within 12; it took 2 different hot things in 17, 3 in 3, 4 in 10. Said only at the hot soup 6 times: it means the soup, 30 of 30. Its name taught first, then hot (0.92) and tapped, "hot", Pat: about its own body in 1 go, 30 of 30. (Before it has a name, a tapped word is its name, as always.)

**Teaching (P4's 11 actions, alone, started at 5 s):** 10.3 s, 3 of 330 failed (was 9.5 s, none failed). Not from heat: the same run with every heat effect off (no table, no food or exercise heat, tepid soup when unlit) gives 10.3 s and the same 3 failures. It is the room: the soup moved to the far end and the torch and cauldron are two more things to look at (the full-room teaching of 12 actions is 12.8 s, was 12.7). With a second critter in the room, Pat in the bar: 9.4 s (was 10.0).

**Harshness, death on, 20 minutes** (reported, not tuned):

| | Before H1 | H1 | H1, the torch lit over the cauldron |
|---|---|---|---|
| A newborn alone | 22 of 30 (lonely 6, scared 3, bored 7, hungry 2, tired 4) | **24 of 30** (lonely 14, bored 4, hungry 4, scared 1, tired 1) | **28 of 30, median 4.7 min** (sore 19, lonely 7, tired 2) |
| A pair (60 critters) | 42 of 60 (hungry 23) | **36 of 60** (hungry 17, bored 8, lonely 6, scared 5), median 12.4 min (was 6.6) | **57 of 60, median 4.5 min** (sore 36) |

Where the alone number comes from (the same 30 runs with one piece off): everything heat does switched off, 21 of 30 (so the room's changes alone, the soup at the far end and endless, give about what it was); no cold soup (tepid when unlit), 21; no food heat, 18; no table, 18. So the extra deaths come from going cold on cold soup, then loneliness and boredom climbing faster: lonely deaths 6 to 14.

The lit room is harsh for a plain reason: everything hot is within reach. The torch passing the candle lights it (68 burns from the candle in 30 runs of 5 minutes) and the lit cauldron sits beside the bowl it fills (45 burns); each burn sets soreness's own climb off, and hot it climbs faster. Not tuned.

### Every number that moved

**The classic room gives exactly the numbers it did**: the full measure's first 89 lines (left alone, pat and scold, repetitions, obedience, the five-minute session, health, feelings words, the eighth pass up to its old-save line) are identical. There is no torch or cauldron there, and its body stays in the band.

**The full room**, with the reason for each (`npm run measure`, `-- balance`, `-- c1`, `-- r1`, `thirteenth.ts`, `fifteenth.ts`, measured on this branch before merging main's R1 review fixes):

| | Before | After | Why |
|---|---|---|---|
| A newborn alone 20 minutes (twelfth, balance, thirteenth) | 22 of 30 | 24 of 30 | Cold soup makes it cold, and cold, loneliness climbs up to 1.5× faster (above) |
| Its share of life lonely (above 0.7) / at its worst, alone | 14% / 5.5% | 23.5% / 12% | As above; and the soup now draws it to the far end, away from the doll (attention on the doll 8% to 5%) |
| A light touch, 20 minutes | 1 of 30 | 0 of 30 | Noise |
| Attention, alone 10 minutes (tenth pass) | bed 19%, food 13%, soup 3% | soup 11%, bed 10%, food 6%, cauldron 5%, torch 4% | The soup is endless and at the far end; the two new things take their share |
| The apple, alone 10 minutes | eaten by 26 of 30, 16.2 meals | 18 of 30, 4.5 meals | It eats the endless soup instead (refills: 1.60 bowls a minute, was 1.68 when refilled by hand) |
| Lying down, alone 10 minutes | 8.6 s a minute; bounces on the bed 1.13 | 6.2 s; 0.41 | Cold, tiredness climbs slower, and cold soup takes 0.08 off; the bed is at the other end from the soup |
| Mean loneliness, alone 10 minutes | 0.37 | 0.45 | As above |
| Twelfth pass: alone 10 minutes; patted every 30 s; music at the start | 6; 7; 8 of 30 | 5; 1; 6 of 30 | Hunger deaths fall: the soup never runs out |
| Fed by hand 5 minutes, then alone 10 | 1 of 30 | 0 of 30 | |
| Teaching, P4's 11 actions alone (`-- c1`, twelfth) | 9.5 s, none failed | 10.3 s, 3 of 330 failed | The room, not heat (above) |
| Teaching 12 actions in the full room | 12.7 s | 12.8 s | |
| The 12 words in the full room | 27 of 30 right, 103.8 s | 29 of 30, 115.9 s | A different course |
| Two critters alone 20 minutes (`-- c1`) | 42 of 60, median 6.6 min | 36 of 60, median 12.4 min | Hunger deaths 23 to 17: the endless soup |
| Two critters: mean loneliness at 20 min, alone; with a second | 0.64; 0.49 | 0.81; 0.42 | Cold (above); a pair's company holds |
| An old pet reloaded: fed itself within 3 min | 17 of 30 (starved first: 6) | 12 (2) | The soup isn't beside the apple any more |
| The candle (`fifteenth.ts`): "no candle", touches a minute in minutes 8 to 10 | 0.06 (target under a third of never told, 0.10) | 0.14 (target 0.11) | **Misses the target now.** A different course: never-told pets touch it about as often (0.31 to 0.32); a told pet comes back to the far end for the soup past the candle more. Not tuned |
| The wrong "eat" fixed (`fifteenth.ts`) | median 3 corrections | 3 | |
| `-- r1`: past the old wall (x > 230), nothing up high | 3.5% | 13.7% | The soup and the cauldron are out there now |
| `-- r1`: the candle on the high shelf, the ladder away | never touched | never touched | The done-when holds |
| `-- balance`: the strongest raise of soreness | the lit candle (0.5) | the lit cauldron (0.9) | The score reads the code |

The new things are in the balance score as Torch and Cauldron, and the soup's hot, tepid and cold rows; the soup no longer "empties" (the cauldron refills it). `status/balance-measured.json` and the pictures are not regenerated here.

### Calls I made (defaults, all in `genome.ts`'s `heat`)

- **The body's pace is the brief's "about 4× slower than the slowest feeling", taken literally**: 0.00025 a second, about 10 minutes by a fire to leave the band. This is the one gene that most decides how temperature feels in play; if it should show in a 5-minute session, raise `bodyPerSec`.
- **The unlit cauldron fills the bowl with cold soup** (0.1). This is why a critter in the room as it starts goes cold half the time. If the room should start comfortable, `coldSoup` 0.5 makes it tepid (measured: 21 of 30 die alone, against 24).
- Burns: the torch 0.75, the cauldron 0.9 (more than the candle's 0.5, as the brief asked for the torch; the cauldron's is mine).
- Heat: torch 0.6 to 40 steps, cauldron 0.45 to 25, candle 0.15 to 12, bed 0.12 to 8. The torch on its wall spot (30 up) adds 0.15 to the floor right under it.
- Out of band, the face and the card show hot or cold before a feeling (after asleep and a low state).

### Checked in the browser, and what wasn't

Port 5186, `?seed=7` and a fresh save, 800 wide and 375 wide: lighting the torch lit the candle; dragging the torch into the second ring lit the cauldron and logged it; the empty bowl filled after 8 s ("The cauldron filled the soup bowl: hot soup.") with steam; with the torch away, frost on the cold bowl and the unlit cauldron; two critters, one hot (sweat, heat lines, card "hot") and one cold (shiver, snowflakes, card "cold"); the body heat bar (its marker at 0.921 for 0.92, both ends labelled), its note of which feelings climb faster; at 375 the text box stays just under the map strip and nothing scrolls sideways; the room in grayscale (steam, frost and the cards by shape and word). The temperatures were set by hand from the dev console for the faces. **Not checked:** a real phone's touch on the torch in its ring, Rob's own saved pet loading into H1, the faces after a real 10 minutes by the fire.

### Not done, or shaky

- **The lit room is very harsh** (above): the candle lit by the torch and the lit cauldron beside the bowl are both within reach, and one burn sets soreness climbing. Rob's call whether the cauldron should burn at all, or sit where the bowl is not beside it.
- **The candle lesson's target (`fifteenth.ts`) is missed** in the after run (0.14 against 0.11).
- Steam and frost are drawn only for the soup and the cauldron; the lit torch and candle show by their flames.
- A paused game still takes a drag, but the thing moves only when it resumes (as before H1).
- Up high it is still "above the glow" of every candle; heat uses real distance, light doesn't yet.
- TR3 (more traits) isn't built; a cold word ("cold") works the same way as "hot" but no test teaches it.

### For H2b

- **Water temperature:** the urn's water is a `WorldObject` like the bowl; give it `temp` and it drifts by `tickFoodHeat` and warms or cools by `foodHeat` when drunk (`applyEffect` already does this for any `eat` of a thing with `temp`). The urn by the torch then warms on its own (`airAt`).
- **Fever raising temperature:** `warmBy(me, amount)` in `heat.ts` moves the body; a fever can add a steady amount a tick, or raise the target (`airFor`) while ill. The face already has a `feverish` state in the puppet; `stateOf` would need it before hot.
- **The urn by the torch:** the torch can go on the floor or a shelf beside the urn; `torchNear` is the "a lit torch within 12 steps" test to reuse.
