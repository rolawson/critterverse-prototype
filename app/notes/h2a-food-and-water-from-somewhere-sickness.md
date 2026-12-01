## H2a: food and water from somewhere, sickness defined once (11/21)

From `research/critters-temperature-time.md` (H2's first half: W1 to W3, TE12, TE13, SK1, SK2, SK5, and X3 for the full room). Branch `h2a-dispensers`, built beside H1 and merged with main (the R1 review fixes) before the end. `npm run measure -- h2` prints the numbers below (about a minute; not part of the full run). **No save version bump**: still 15. Rob's open questions went on their defaults (he said go): the basket is a box that keeps things (TE12), the fountain can't be switched off (W3), X3 is for the full room only, and the urn's refill button is for debugging now.

### Try it (5 minutes)

1. `npm run dev -- --port 5187` (any port but your saved pet's), open `?seed=7`, and drag the strip under the room to its right end. On the stoop: a wooden **bread box** with a round button on top, and a **loaf** beside it. On the low shelf: a wicker **basket** with **0** printed on its tag. Under the high shelf: a stone **fountain**, always splashing.
2. Press the bread box (its icon at the end of the room tools, or tap the box and then its button): "clunk", and the log says a loaf is already out. Feed the loaf to it by hand (drag it to the critter) three times: it gets shorter by a third each bite. When it is gone the box's button stands up again; press it and a whole loaf comes out beside it.
3. Drag the ball onto the basket: it goes in, and the tag says 1. Drag from the basket: the last thing put in comes out in your hand. Put the loaf in the basket and press the box: still a clunk (the loaf is in there).
4. Drag the water urn along to the fountain and let go right beside it. In about 10 seconds of game time the log says "The fountain filled the water urn." The urn's refill icon is gone from the room tools; tick the debug switch to get it back.
5. Load an old full-room save: the apple is the loaf now, where the apple was, and the notice names the bread box, the fountain and the basket.

### What was built

- **The bread box (W2).** Rob presses it (its icon, or its button on the box) or a critter does (push or hit). With no loaf in the room, the loaf comes out 13 steps to its right, whole, and catches the eye. While one exists (out, held, half eaten, or in the basket) it clunks and gives nothing. A press that gave a loaf pays a little fun (boredom -0.08), so a press that then clunks is a **disappointment** (the effort build's rule), the way it learns to wait. Its button stands up when it is ready and is pushed down while a loaf is out (shape, not colour; the button is also blue against grey).
- **Bread replaces the apple in the full room (TE13).** The loaf is `food` to the critter in every state, so every word, habit and instinct for the apple carries over. Three bites (whole, bitten, its last bite), each a third of the apple: hunger -0.15 (the apple was -0.45), upset -0.013, and tiredness -0.05. The third bite finishes it and the box is ready again. Nothing comes back by itself: no plate, no return after 6 s. **The classic room keeps its returning apple** (X3 there would change the oldest numbers for nothing).
- **The fountain (W3).** It fills the urn put within 10 steps of it, on the same level, not held: a drink every 3.3 s, so empty to full in 10 s, then it catches the eye. Watching it eases boredom 0.1 a look (like the lava lamp), heard within 30 steps it makes it a little sleepy, 0.002 a second (like the candle's glow), and both wear thin by the mind's one rule (the sound counts as one go every 10 s). Its sound never keeps it awake. In senses terms it moves by itself and makes a sound, both **only within 30 steps** (`senses.within`, new): from anywhere, an always-moving thing pulled its eyes across the whole room and teaching took 13.3 s with 45 of 330 lessons failing. Biting it is "too splashy" (a yuck). Water is tepid; hot and cold water are H2b's.
- **The basket (TE12, a box that keeps things).** On the low shelf (292), where the critter reaches it from the floor: it can nudge it or chew it (a yuck), not open it. Rob drags a thing onto it and it goes in (anything that can be picked up; not a lit candle; at most 4). What is in it is out of the room for the critter: not seen, not smelled, not reachable. A drag that starts on it takes out the last thing put in, into your hand; from an empty basket you drag the basket. Its tag prints how many things are in it.
- **Sickness, defined once (SK1, SK2, SK5)**: `core/sickness.ts`. A `Sickness` is a name, internal or external, a cause, its effects (how much faster feelings climb, what builds up by itself, its temperature as a share of the way to the hot end, and what it can do: walking speed, doing less, avoiding, sleeping longer, how much feelings, looking about, choices and you count), how it looks, how it ends, what helps, and `spreads` (off for all). **The six low states are the internal ones**, read from `genome.low.states` so the definition can't drift from what runs (low.ts and health.ts still run them; nothing in the sim changed). **Fever is the first external one**: from eating overripe fruit (`wired: false`), its temperature half way to hot, sore and tired climbing 1.5 times as fast, walking at 0.8, for about 3 minutes; cold and rest help. Nothing reads fever yet; its numbers are defaults for H2b to check and move into the genome when it wires the cause.
- **Old saves** (no version bump). On load, a full-room save's apple becomes the loaf (in its place, or at 271 if the room is respread), what it came to expect of the apple it expects of the loaf, and the bread box, the fountain and the basket are added where a new room has them (the basket on the low shelf). The notice says so. A bad `basket` or `fountain` field in a save is refused like any other bad number.
- **The page.** The loaf by its bites, the bread box, the fountain's arcs and rings, the basket's weave and printed count; the box's icon in the room tools (its tooltip says when a press will only clunk), its button on the box, "clunk" floating up; log lines for a press (yours or its), the fountain filling the urn, and the basket. **A fix that touches every room:** a hidden room-tool icon now stays hidden (`.roomtools button.icon` set `display`, which outranked `button[hidden]`), so the urn's icon goes away without the debug switch, and icons for things a room lacks no longer show.
- **The measures' light touch now presses the bread box** when it is hungry and no loaf is out, then holds the loaf out next time (`feedOrPress` in testkit). Without it the light touch would never feed in the full room. The scripted player in the old sections (`teachNoun`, `teachEatByHand`) still only waits for food to come back, so in the full room it can't name or feed the loaf once it is eaten: see below.

### Where each thing sits (defaults, all clear of 235 to 255 for H1's cauldron)

| | Along the room | On | Notes |
|---|---|---|---|
| Bread box | 258 | the stoop (248 to 268) | the loaf comes out at 271, on the floor just past the stoop |
| Loaf | 271 at the start | the floor | was the apple at 58, by the soup |
| Basket | 292 | the low shelf | the critter reaches it from the floor |
| Fountain | 322 | the floor, under the high shelf | fills an urn within 10 |

### What I measured (`npm run measure -- h2`; full room, 30 newborns; on main's code after the merge)

**B4's question: does a hungry newborn learn to press the box and then eat?** Hunger 0.6, no loaf out, death off.

| | Pressed and got a loaf | Presses a minute | Presses while hungry | A loaf it got out, eaten within 30 s | Hungry (low) |
|---|---|---|---|---|---|
| Alone, minutes 0 to 5 | 9 of 30 (first at a median 140 s) | 0.13 then 0.24 | 29% | 13 of 17 | 54% of the time |
| Alone, minutes 5 to 10 | 6 of 30 more often | 0.31 then 0.44 | 16% | 37 of 38 | 88% |
| Taught, then alone 5 minutes | **30 of 30** (first at 3.7 s) | 3.5 then 2.8 | 10% | **214 of 219** | **0%** |

Taught: "bread" and "box" named (point, say, pat), "eat" and "push" by say-and-pat (all four known in 27 of 30), then five rounds of "push box" (pat when the loaf comes out) and "eat bread" (pat at the first bite), hungry and with no loaf out each time: pressed 20, 29, 30, 29, 30 of 30; ate 20, 28, 30, 29, 30 of 30.

**The answer: no, not by itself; yes, once taught, as a habit.** Alone it presses more as time goes on, but less and less when it is hungry: it presses for the box's own small fun, and eats the loaf that comes out because it is there (37 of 38). That is the old gap, a step whose payoff comes later, still open. Taught "push box" then "eat bread", every one of 30 presses and eats by itself afterwards and is never hungry, but it presses three times a minute whether hungry or not (8.5 clunks a pet in 5 minutes, 0.5 disappointments): a pressing habit that happens to feed it, not a plan.

**One loaf, two critters** (both hungry, no loaf out, you press the box once, then 10 minutes together, death off): both ate in 2 of 30 pairs, one only in 14, neither in 14; the one that ate more had 96% of the bites. They pressed the box 0.5 times a pair (0.43 of them clunks) and were disappointed by it 0 times; swats and nips 2.4 a minute a pair. So the loaf mostly goes to whoever gets there, and many untaught pairs don't eat it at all in 10 minutes.

**The fountain**, alone 10 minutes: its eyes on it 16% of the time (0 to 63%), within earshot 13% of the time; it lies down for a rest by the fountain more than anywhere (17% of rests in the twelfth pass's "patted" run), its sound doing what the candle's glow does. Looks at it a minute: 0.13 in minutes 0 to 2, 0.57 in minutes 8 to 10 on main's code (0.05 on the branch before the merge): too few to say whether its look wears thin in play; the test shows the rule works. **The urn put by it: full in a median 10.1 s** (10.1 to 21.5); 3 of 30 were carried off first.

**Teaching time (P4: the same 11 actions as C1a's, alone, from 5 s): 11.4 s, none of 330 failed** (target 9.5 s, which it was). Over 90 seeds it is 10.2 s; with the bread box, the fountain and the basket taken out of the room, 11.5 s; with only the fountain out, 10.6 s. So the 30-seed number sits inside the measure's noise, but I can't call it held. Shaky; re-check with H1 in.

**Harshness** (death on, 20 minutes; reported, not tuned; before is the same loop run on the code before H2a):

| | Before | After |
|---|---|---|
| A newborn alone | 22 of 30 die (lonely 6, scared 3, bored 7, hungry 2, tired 4) | **30 of 30** (hungry 21, scared 5, tired 3, lonely 1), median at 7.2 min (was 13.7) |
| ... but you press the box whenever no loaf is out | | 28 of 30 (hungry 16, scared 5, lonely 7) |
| A pair alone | 42 of 60 (hungry 23) | **60 of 60** (hungry 49, scared 10, tired 1), median 5.9 min |
| A light touch (a pat every 30 s, food held out when hungry, now pressing the box first; soup refilled) | 1 of 30 | 0 of 30 |

**What it showed:** with no food from nowhere, an untaught newborn starves. It isn't only the press: with the box pressed for it every time, 28 of 30 still die, 16 of them hungry. The loaf sits at the far end of the room (271), where the apple sat by the soup (58), and a newborn doesn't go there often enough to eat; then the meal is a third of the apple per bite. The levers, all Rob's call: move the bread box nearer the middle; a bigger loaf; or accept it, since "push box, eat bread" works in three rounds. Hunger is now the thing that kills, in place of loneliness and boredom.

### Every number that moved

**The classic room gives exactly the numbers it did**: the full measure's first 88 lines (left alone, pat and scold, repetitions, obedience, the five-minute session, health, feelings words, the eighth pass up to its old-save lines) are identical. The core tests changed only where the full room is the point; every test whose seed or floor moved says so in its comment, with the 30-seed count. 

**The full room.** Two causes, and every number moved for one or both. (1) **Three new things in the room**: the brain draws a little noise for every present thing, so the random stream shifts and every run takes another course; and the fountain and the box draw it to the far end (past the old wall 3.5% of the time with nothing up high, now 22.6%). (2) **X3: no apple coming back**: hunger, and everything downstream of being hungry (it won't sleep when hungry, so sleeping fell).

| | Before | After | Why |
|---|---|---|---|
| Left alone 20 minutes (thirteenth, `-- balance`, twelfth) | 22 of 30 | 30 of 30, hungry 20 to 21 | X3 |
| Left alone 10 minutes (twelfth) | 6 of 30 | 26 of 30 (hungry 18) | X3 |
| ... patted every 30 s; with the soup refilled too | 7; 1 of 30 | 23; 4 of 30 | X3 |
| ... music at the start | 8 of 30 | 25 of 30 | X3 |
| Fed by hand 5 minutes, then alone 10 (twelfth); then alone 20 (thirteenth) | 1; 3 of 30 | 25; 29 of 30 | X3 |
| A pair alone 20 minutes (`-- c1`) | 42 of 60 | 60 of 60 | X3 |
| Light touch (thirteenth, `-- balance`) | 1 of 30 | 0 of 30 | It presses the box now |
| Pass 15, a firmly wrong "eat", never told, 20 minutes | 9 of 30 die, 339 meals | 27 of 30 (hungry 25), 45 meals | X3 |
| Full room alone 10 minutes: meals; first meal | 16.2 a pet, 26 of 30 ever; 168 s | 3.9, 12 of 30 ever; 147 s | X3 |
| Old pet reloaded, fed itself within 3 minutes; starved 5 minutes first | 17; 6 of 30 | 8; 0 of 30 | Its apple is the loaf at 271, far from it |
| Lying down a minute (tenth; thirteenth's "with the urn", death off) | 8.6 s; 10.3 s | 4.4 s; 2.7 s | A hungry pet won't sleep (the effort build's 0.8 rule), and it stays hungry |
| Teaching 11 actions (P4, `-- c1` and the twelfth's teach) | 9.5 s | 11.4 s, none failed | The new things (see above) |
| Teaching 12 actions, ninth pass | 12.7 s | 12.6 s | |
| The 12-word session, full room | 27 of 30 right, 104 s | 20 of 30, 184 s | The scripted player waits for the apple to come back to name "food"; the eaten loaf doesn't |
| A thing's name in one go, 11 things | 299 of 330 | 289 | A different course |
| "climb" taught | 30 of 30, 12.2 s | 27 of 30, 10.8 s | A different course |
| Teaching with a second critter in the room (`-- c1`) | 10.0; 10.2; 13.5 s | 8.5; 9.4; 12.0 s | A different course |
| Affinity at 20 minutes (`-- c1`, death off) | 0.53, 0.53 | 0.49, 0.63 | A different course |
| R1: past the old wall, nothing up there; the candle up there, ladder in place | 3.5%; 18 of 30 touched it | 22.6%; 23 of 30 | The new things are past the old wall; the ladder is beside them. The done-when (never touched with the ladder away) holds: 0 of 30 |
| Thirteenth: the plant flowered, left alone | 14 of 30 | 0 of 30 | All dead by then |
| Thirteenth: "no candle", minutes 8 to 10 (pass 15's target: under a third of never told) | 0.06 against 0.10 | **0.11 against 0.05**: the target is missed | Never-told pets touch it less now (0.14), so a third of it is lower; a different course |
| Ninth: the candle, early touches (test floor) | 5.2 per 10 pets | 4.8 | The far end takes some of its time |
| Attention, left alone (tenth) | bed 19%, ball 13%, food 13% | bed 14%, ball 11%, fountain 11%, food 5%, bread box 4% | The new things |
| Everything else in the full room (the hand, the platform, the jack, the doll, glimmers, the lamp, corners) | | a few points either way | A different course |

**The balance score** (read from the code): the apple is no longer scored (it isn't in the full room); the loaf, the bread box, the fountain and the basket are, and two new extras: hearing the fountain (tired, quiet) and the loaf coming out of the box and the fountain filling the urn (eye-catches). **The measured balance** (`-- balance`, not committed: HQ regenerates it): left alone 30 of 30 die (was 22), hungry 52.7% of its life low and 36.7% at its worst (was 6.1% and 3.4%), 21 hunger deaths (was 2); the light touch 0 of 30 (was 1). The pictures are not regenerated.

### Tests

`npm test`: 563 (20 new in `core/h2a.test.ts`: one or more for each check above, the basket, an R1 save, one loaf and two critters, and the sickness definitions). `npm run typecheck` and `npm run build` pass. With the measures running in the background, vitest twice reported "Timeout calling onTaskUpdate" after every test passed: machine load, not a test.

### Checked in the browser, and what wasn't

Port 5187, `?seed=7`, in my own tab: the room tools show the bread box's icon and no urn icon; pressing it with the loaf out logs the clunk and "clunk" floats up; the loaf dragged onto the basket goes in (tag 1, "You put the bread in the basket."), and dragged from the basket comes out ("You took the bread out of the basket."); fed by hand it eats a bite at a time; with the loaf gone (set through `window.__critters.state()`), the box's icon pressed: "You pressed the bread box, and out came a loaf of bread.", the loaf whole at 271, the box 'given', the icon's label saying it will only clunk; the urn put by the fountain filled in 10 s of game time ("The fountain filled the water urn."); the bread box's button on the box after a tap; 375 px wide (the room tools wrap to two rows, the text box stays just under the map strip, no sideways scroll); grayscale (each thing and the box's two states read by shape; the basket's count is a printed number); no console errors. **Not checked:** dragging the urn the length of the room by hand (the hidden pane runs the sim at a crawl and the camera follows the critter; I placed it through the state instead), a real phone's touch, Rob's own saved pet.

### Shaky, or for Rob to call

- **Harshness**: see above. The bread box's place (the far end, on the stoop) is a default; nearer the middle is the first lever to try.
- **Teaching time** 11.4 s at 30 seeds against 9.5: within noise at 90 seeds, not proven held.
- **The fountain's look**: whether it wears thin in play isn't shown by 10 minutes of looks (too few, and the two runs disagree).
- **The scripted player** (`teachNoun`, `teachEatByHand`, `careFor`) still waits for food to come back and doesn't press the box, so the old full-room sections that teach "food" after a meal (the 12-word session) undercount. Changing it moves every seed-picked test that uses it; I left it.
- **"no candle"** (pass 15's target) is missed on this course (0.11 against a third of 0.14).
- The basket refuses a lit candle and the furniture silently (the drop puts the thing down where you let go instead).
- The bread box's icon in the room tools doesn't change with its state (its tooltip does); the button on the box does.

### For H2b

- **The plant's fruit** (TE14) is a new kind with its own class (overripe fruit is a different class, so it can learn "no" for it), `food`-like eat rows in `world.ts`, a `smell` in its senses. It comes from the plant (a source, X3), like the loaf from the box: copy `things/bread.ts`.
- **Fever**: `FEVER` in `core/sickness.ts` has the effects; wire its cause in the fruit's eat (`wired: true`), give the critter a sickness state and a clock, read `effects.climbs` where drives rise and `effects.temperature` in H1's body temperature, and move the numbers into the genome (they are defaults now). SK4 (a word for being sick) is H2b's too.
- **Water temperature** (TE18): the fountain's water is tepid; the urn has no temperature yet. H1's heat sense can warm or cool it beside the torch or the ice box.
- The loaf, the bread box and the fountain are in `KINDS`/`CLASSES` after the urn; the basket's contents are `s.basket` (ids), the fountain's fill clock `s.fountain`.

### Where H1 and H2a met (11/21)

The two passes were built side by side; merged, typecheck passed and 7 of 563 tests failed. None was a bug in the game or the save: six were seed-picked runs or counts that moved because the full room now has both passes' things, and one was a test written before H1 existed. No game number or rule changed. Each count below is seeds 1 to 30.

- **The save** (`crywords.test.ts`, "carries on identically after a reload"). It failed before the reload: seed 18's candle is out of sight when "no candle" is said, so nothing was aimed. The save is sound: all 30 seeds carry on identically, and so do 10 seeds reloaded 12 times each over 3 minutes, two critters in the even ones. Back on seed 16 (27 of 30 aim). New `core/meet.test.ts`: one full-room save with the torch lit, the cauldron filling the bowl, a half-eaten loaf, the urn filling at the fountain and the ball in the basket, one critter and two, reloaded three times and checked event for event. It fails if load drops the bowl's fill time or the fountain's progress.
- **An R1 save** (`h2a.test.ts`): expected version 15 because H2a had no H1. The helper now makes a real version 15 save (no torch, cauldron, wall spots or temperatures either), which loads through H1's upgrade to 16 and gets all five new things, the torch on its wall spot and the soup in the middle.
- **An old pet feeds itself** (`eighth.test.ts`): H1's soup at 232 sits beside the bread box (258) and the loaf (271), and the old pet often eats the soup first. Eating the loaf: 5 of 30 (15 on H2a alone). Eating the loaf or the soup: 19 of 30, against 1 of 30 without the urge. The test counts both now.
- **The soup by the lit cauldron** (`heat.test.ts`): seed 1's critter had just eaten from the bowl at the 3-minute mark. It is hot every tick it is full in 30 of 30, on main and on H1 alone, and the test checks every tick now.
- **"hot" settles on the trait** (`heat.test.ts`): 22 of 30 settle on the second hot thing and 29 within 7 goes, the same 29 as on H1 alone. Seed 1 takes 11 goes: it cried, burnt, just before the first "hot", and a word said straight after a cry is paired with the thing and the cry but not the trait (pass 15), so "hot" sticks to the soup. All 6 slow seeds had cried. Seeds 2 to 4 now. TR2's target (two or three hot things) holds in 22 of 30.
- **Boredom from the bed** (`thirteenth.test.ts`): it sees 6 things, not 7. H1 counted the apple at 58; the loaf is at the far end. 1.4 times as fast there, not 1.3.
- **One correction per thing it did** (`wrongword.test.ts`): seed 10's jump after "eat" isn't noted as the word carried out, so the first scolding isn't a correction. 28 of 30 pass (10 and 15 don't), and none fails the second scolding. Seed 11 for 10.

`npm test` 584, `npm run typecheck` and `npm run build` pass. Nothing measured by `npm run measure` was rerun; H2a's measures were already taken on main's code after the merge.

### After the review (11/21)

A fresh-eyes review of H1 and H2a together found two ways to lose a game on reload, and some stale text. Fixed on main; tests in `review-h1h2a.test.ts`.

- **Eaten from the other critter's paws.** When one critter took the last bite of a loaf the other was holding, only the eater let go. The holder held a thing gone from the room, so the save was refused and the page started a newborn (the review's seed 5, tick 1336, with two critters, the bread box pressed and "eat" said). The apple had the same bug before H2a. Now every critter lets go of a thing that is eaten, and a save already caught this way loads with the critter letting go.
- **An old save's soup bowl.** A save from before H1 got the cauldron at 244 but kept its bowl by where the apple was, out of the cauldron's 14 steps, so the bowl never filled again. When the cauldron comes into a save, the bowl now goes where a new room has it (232).
- **Stale text.** The soup's card said "the bowl is empty until you refill it", and the urn's line and card said to refill it with its button, which is debug-only since H2a. They now point to the cauldron and the fountain.
- **Pressing a thing out of the room.** The candle and the jack-in-the-box could be lit or shut while out of the room. Nothing out of the room is pressed now.

`npm test` 588 and `npm run typecheck` pass. No game number changed.
