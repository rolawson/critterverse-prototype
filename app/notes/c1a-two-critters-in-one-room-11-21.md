## C1a: two critters in one room (11/21)

From `research/critters-temperature-time.md` (C1, first part: the sim and a working screen; MC1 to MC3, MC9, UI1 to UI5, UI7, UI9). Branch `c1-two-critters`. `npm run measure -- c1` prints the numbers below (about 4 minutes; it is not part of the full run, so the one-critter numbers above it stay exactly as they were). Save version 14.

### Try it (5 minutes)

1. `npm run dev`, open the page with `?seed=7` on a port that isn't your saved pet's, and press **Add a critter**. A second, smaller critter with five ear petals (and a bluer coat) arrives beside the first. The button switches off: two is the most.
2. **Tap the new one.** A double ring goes round its feet, its name ("Critter 2" for now) shows over it, and Pat and Scold appear on either side of it. Say a name ("Pip"), then press the Pat beside it (or "Pat Critter 2" in the bar). Both learn it: the log says "Pip learned its name" and "Critter 1 learned "Pip" is Pip's name".
3. Tap the first one and name it the same way. The bar now says "Pat Mo" and "Scold Mo"; the panel says "What Mo is thinking" and, under it, how much each likes the other ("Mo → Pip: a stranger to it (0.12)").
4. Say **"mo jump"**. Mo tries things for "jump"; Pip only overhears it (it doesn't echo it or act on it). Words without a name in front reach both.
5. Leave them a few minutes. They come to each other, nuzzle and sometimes swat or nip; the affinity lines climb. Each log line starts with who it is about ("Pip: Mo!", "Mo nuzzled Pip.").

### What was built

- **Each critter is its own record** (`s.critters`, at most two): its genes, body, mind, words and feelings, and now `social.affinity`. The room (things, plant, urn, music, glimmers) stays on the room, and its numbers come from the first critter's genes (`worldGenome`). Every part of a tick runs for each living critter in turn, so with one critter the order is what it always was. Every event says which critter it happened to (`who`). Part 1 (b768275) did only this, with one critter.
- **Add a critter** (UI9): a newborn with no words and the first one's genes, smaller (0.85) and with five ear petals where the first has three (or three, if the first has five), so the two are told apart by shape. It arrives 25 steps from the first, facing it. A dead critter's place can be taken; an empty room can't.
- **Each sees the other as one thing** (MC2): the class "critter", made fresh from where the other is and what it is doing (it moves while the other walks, and catches the eye when the other speaks or cries). It can look at it, come to it, nuzzle it (push), swat it (hit) or nip it (eat), and follow it (come, while it moves). It can't pick it up, and it stands beside it, not on top of it. The other is never one of the room's things, so saves and the room's rules don't change.
- **Names in one go** (MC2): tap a critter, say a name, pat. The tapped one learns it as its own name. The other, if it can see the tapped one, takes the tap as a point at "the other critter", hears the word, and the pat it sees counts as "yes" for it too: it learns the name as the other's, with no reward of its own. It also learns the other's name the slow way, by hearing it while looking at the other.
- **Affinity, one number each way** (MC3): starts at 0.1; close (within 30 steps) it rises 0.003 a second of what is left; each meeting or nuzzle adds 0.05 of what is left (both ways); a swat or a nip takes 0.15 off the swatted one's; apart, anything above 0.1 fades back by half every 10 minutes (a low one stays low until they spend time together). Close to one it hardly knows (under 0.3) it gets a little scared, at most 0.01 a second, to no more than 0.25; close to one it likes, its loneliness builds up slower, by 60% of the build-up at full affinity. **C2's hooks** are `followedOther` (affinity rises most when it does what the other told it) and `scoldedByOther` (it likes the other less), in `others.ts`; nothing calls them yet.
- **A swat or a nip** shoves the other 6 steps and wakes it. **Rob, 11/21: it does no harm for now** (it was 0.1 sore and 0.15 scared, a punishment for whatever the swatted one was doing; see the pair left alone below). C2 may bring the harm back once critters can tell each other no.
- **Who gets what** (MC9): one critter is always selected, the first at the start and then the last one tapped (and the other, if the selected one dies). Pat and Scold go only to it. Spoken words reach both. A name in front aims the words: if the first word is a critter's name for the other ("mo eat" to Pip), it only overhears them. It still hears and learns from them, but they call for nothing, leave nothing on its mind and make no echo.
- **The screen** (UI1 to UI5, UI7, UI9; panel layout (a)): tap a critter to select it (the tap still means "the next word is about you", once). With two, the selected one has a double ring at its feet in dark ink and its name on a dark tag over it (over its speech bubble while it talks); the small strip under the room shows the first as a dot and the second as a diamond, the selected one ringed. Pat and Scold show beside the critter you tap for 6 s, and beside the selected one while a word is on its mind (so a pat can land the moment it does the thing). The bar's buttons say who ("Pat Mo"). Each critter speaks in its own bubble; each log line starts with its name ("Mo: no candle", "You: ball"). The panel follows the selected critter and shows the affinity each way. Feeding by hand goes to the critter you hold the food out to. The death notice waits for the last critter; the camera follows the selected one.
- **Saves:** version 14 keeps the critters as a list. A version 13 save (and every older one, the fixtures included) loads as a room with one critter, selected; the other critter's class is a new instinct for it ("hear:critter"), as with any new thing. A save naming three critters, the same id twice, two critters holding one thing, or the other critter as a room thing is refused.
- **The balance score** counts one critter's room: the other critter isn't in it yet (`SCORED_KINDS` in `balance.ts`), so the dashboard's score and grid are unchanged.

### One critter: no number moved

Before and after, on the same scripts: `npm run measure` (all of it), `npm run measure -- balance`, `node scripts/thirteenth.ts` and `node scripts/fifteenth.ts` print exactly the same output (the balance file differs only in its commit stamp), and the balance score is identical. Same seed, same run with two critters too (a test).

### Two critters, measured (`npm run measure -- c1`; full room, 30 pairs, the second added at 5 s)

| | |
|---|---|
| Affinity, first for the second, left alone (death off): 0, 1, 2, 5, 10, 15, 20 min | 0.10, 0.18, 0.20, 0.28, 0.46, 0.54, 0.55 (range at 20 min 0.01 to 0.97) |
| Affinity, second for the first | 0.10, 0.19, 0.20, 0.30, 0.39, 0.47, 0.47 (0.00 to 0.96) |
| Close (within 30 steps) | 44% of the time |
| To each other, a minute a pair | came to 0.97, nuzzled 0.75, nipped 0.78, swatted 0.34 |
| Fear, its first 2 minutes: alone; with a stranger in the room | 0.268; 0.275 |
| Fear the stranger rule itself added, a pet: first 2 minutes; minutes 15 to 20 | 0.100 (all 30); 0.000 (only 1 pet still hardly knew the other) |
| Loneliness climbing a minute, after minute 5: alone; apart from the other; close to one it likes (0.5 or more) | 0.090; 0.090; 0.055 (23 of 30 pets were ever there) |
| Mean loneliness at 2, 5, 10, 15, 20 min: alone; with a second | 0.34, 0.34, 0.38, 0.50, 0.55; 0.37, 0.36, 0.35, 0.44, 0.51 |
| A name in one go (tap the second, say "pip", pat it) | it knows its name 30/30; the first knows it as the other's 30/30 |
| Teaching the first its 11 actions (P4), median of medians: alone (started at 5 s) | 9.5 s, none of 330 failed |
| ... a second critter in the room, Pat in the bar | 9.1 s, none failed |
| ... Pat beside the moving critter, 0.2 s more to land it | 11.2 s, none failed |
| ... Pat beside the moving critter, 0.5 s more | 13.6 s, 31 of 330 failed |
| ... alone, the pat 0.5 s late (for comparison) | 13.7 s, 37 failed |
| The pair left alone 20 minutes, swats hurting as first built | 47 of 60 die; every pair loses one or both, 17 both; median at 6.4 min; hungry 18, bored 8, scared 8, sore 8, lonely 4, tired 1 |
| The pair left alone 20 minutes, swats harmless (Rob's call), before the review fixes | 28 of 60 (18 of 30 pairs; hungry 13, scared 7, lonely 5, bored 2, tired 1) |
| **The pair left alone 20 minutes, the game on main now** (swats harmless, review fixes in) | **41 of 60** (25 of 30 pairs lose one or both, 16 both; median at 6.5 min; hungry 24, bored 6, lonely 5, scared 4, tired 2). One alone: 19 of 30. |
| ... no stranger fear (for comparison) | 48 of 60 |
| A newborn alone 20 minutes (section 12, unchanged) | 19 of 30 |

### What it showed

- **Teaching time holds with a second critter in the room** (9.1 s, against 9.5 alone). Pat beside the critter costs only the time it takes to hit a moving button: at 0.2 s more it is 11.2 s, none failed; at 0.5 s more, 13.6 s and some short actions (drop) are over before the pat lands, exactly as a pat 0.5 s late does alone. So the bar's Pat stays the quick one (Rob's reason for keeping it).
- **Two left alone die faster than one** (47 of 60, against 19 of 30 alone): it is the swats. Newborns try every action on what they look at, the other critter included, so they swat and nip each other about once a minute a pair, and a swat's soreness keeps climbing once set off. With swats that hurt nothing, 28 of 60, about the same as alone. **Rob's call (11/21): swats and nips do no harm for now**, so `social.swatHurt` and `swatScare` are 0. A pair left alone lost 28 of 60 with that alone; with the review fixes below as well, **41 of 60** (68%, against 63% for one alone). Measured on main after merging both, `npm run measure -- c1`.
- **The stranger's fright is small.** It adds 0.1 fear a pet in its first 2 minutes and none by minutes 15 to 20, once they know each other; the deaths above don't depend on it (48 of 60 without it).
- **A liked critter close by slows loneliness by 40%** (0.055 a minute against 0.090), as intended; over 20 minutes the pair are a little less lonely than one alone (0.51 against 0.55).

### Calls I made (defaults, all in `genome.ts`'s `social`, none tuned)

- Push is "nuzzle" (company for both, a meeting); hit is a swat and eat a nip (both shove the other; harmless for now, Rob 11/21). A swat's fright lowers the swatted one's affinity; nothing else the other does (a thrown ball, the music it puts on) counts as a fright it caused yet.
- The numbers above, chosen to sit beside your hand's: a meeting eases loneliness 0.05 and a nuzzle 0.12, only while lonelier than 0.4.
- The second critter's look: 0.85 the size, five ear petals, and a blue coat as an extra (not the only difference).
- Unnamed, they are "Critter 1" and "Critter 2" on screen. With one critter, the page looks as before: no ring, no name tag, "Pat" and "Scold", "What it's thinking".
- Pat and Scold also show beside the selected critter while a word is on its mind, not only for 6 s after a tap (a tap would stop a critter that is trying things, so the buttons have to be there without one).
- The selected ring and name only show with two critters. The attention ring (what it looks at) shows only for the selected one.

### After the review (11/21, six small commits after the code split)

A review of C1a found these; each is fixed, with a test in `twocritters.test.ts` that fails without it. A one-critter room is untouched: `npm run measure`, `-- balance`, `thirteenth.ts` and `fifteenth.ts` came out identical.

- Both critters could hold one thing (24 of 40 seeds within 10 minutes), and the page then refused its own save and started a newborn. Now `canDo` refuses grab, carry, throw and eat on what the other holds, the effects skip it if the other took it a moment before, and your hand takes the food from the other's mouth. A save the page refuses is kept under `critters.save.v2.refused` and the page says so. The test runs 12 pairs for 10 minutes and loads a save every second.
- A critter added in a dead one's place is a stranger (the survivor's affinity back to `affinityStart`, and it forgets the word it had for the dead one's name), and the look comes from the default genome (size 0.85, blue coat, or the default look if the survivor is the blue one; ear petals always differ).
- A save whose critter ids don't go up is refused. A critter pressing the jambox wakes a sleeper as "the other critter", not "you". The bar's Pat and Scold go to whoever is selected when they act. The ring, name tag, "Pat Mo", the affinity line and the minimap ring count living critters.
- A squeak the critter makes itself (it pushes the doll) now reaches both, as your squeeze does. This one moved the pair's numbers (`-- c1`, 30 pairs, before then after all the fixes): the first's fear in its first 2 minutes with a stranger in the room 0.275 to 0.368; its loneliness at 20 minutes 0.51 to 0.33; the pair left alone 20 minutes with death on, 47 of 60 critters died to 58 (both died in 17 pairs, then 28), "scared" deaths 8 to 23. Of that, the holding fix alone moved deaths 47 to 51; the squeak took them from 51 to 58. The name in one go (30/30) and the teaching times (median 9.1 s with Pat in the bar) hold. (Those were measured with swats still hurting. **On main, with swats harmless and every fix in: 41 of 60**, hungry 24: a critter can no longer eat the food the other holds, and the pair goes hungry more often. Teaching with Pat in the bar: 10.0 s, failed 1/330.) So a pair is about as harsh as one alone, a little worse.

### Not done, or shaky

- C1b: every state by shape or pose (X2), faces, the lab's look; UI6 (b) and (c), UI8; MC4 to MC8, MC10, MC11.
- Two critters at the same spot (both at the ball) overlap, and a tap goes to the nearer middle; in grayscale the two coats are close in lightness, so it is the petals and the size that tell them apart.
- Their bubbles can overlap when they stand close.
- A one-critter save loads; a two-critter save from the page was checked by test, not by reloading the page.
- The death notice for two, the camera following the selected one and feeding a chosen critter by hand were not tried in the browser.
