## Fifteenth pass: fixing a wrong word, praise and scold words (overnight 11/21)

Built on branch `claude/pass-15-7d26d9` (cut from main at `dfd5f80`) and merged into main on 11/21 (`a6e4f41`), at Rob's ask to finish passes 13 to 15 that night. The plan is `NEXT-PASS.md`, "when a critter learns the wrong word" and "praise and scold words". Rob was asleep, so every open choice took the plan's default, and the calls are listed below.

### Try it (about 5 minutes)

1. **Fix a wrong word (2 minutes).** Type **eat**, Enter, and **Pat** when it jumps, two or three times, so "eat" means jump. Then say **eat** and press **Scold** the moment it jumps. Say **eat** again: it holds still, tilts its head and asks "eat?". Drag the apple to its mouth, say **eat**, and press **Pat** as it eats. That is usually enough: say **eat** and it goes for the apple.
2. **Teach "no" and "good" (2 minutes).** Press **Scold**; the moment it yelps, type **no** and Enter. Three times and "no" is its word for being hurt (the Words panel says so). Three quick pats make it squeal: type **good** straight after, three times. From then on, "good" works a little like Pat and "no" a little like Scold.
3. **"no candle" (1 minute).** When it touches the candle, type **no candle**.
4. The forget × is gone from the Words panel. Tick **debug** there to bring it back.

### What was built

**Part 1: fixing a wrong word** (`107513a`)
- **A scolding right after it acts on a word it knows** (within 3 s, `lang.wrongWordSec`) weakens that word's link to what it did by 35% (`wrongWordDown`). An unsure word drops 60%: old habits stick.
- **Then the word is in doubt** for 120 s (`doubtSec`). Heard in doubt, it asks ("eat?"), acts on it at half strength (`doubtStrength`) and waits for a yes or a no, as for a word it is still learning. A pat when it does the right thing moves the meaning over and settles it. A word in doubt learns only things and actions, never a feeling.
- **Torn or in doubt, it tilts its head.** A word whose second meaning is at least 60% of its first (`tornAt`), or a word in doubt: it holds still for 1 s (`tiltSec`) with its head to one side and a "?", then acts. The Words panel says "not sure now: jump?".
- **The forget × is behind a debug switch** in the Words panel (remembered in the browser).
- **A new card, "How it learns words"**, under the thing cards, shows every number of both parts.
- **A wrong word never kills it by itself**: its urge to bite when hungry and feeding by hand still feed it (measured below).

**Part 2: praise and scold words** (`2582e00`). Rob's call (11/21): they are its words for its two cries.
- **Teaching:** say a word within 6 s of a cry (`yelpWordWindowSec`), with no pat. Each time counts as 47% of a pat's yes (`cryPairShare`), so it knows the word after 3. The pat route still works, now in one go (was two).
- **Hearing it later brings back a little of the feeling:** reward 0.2 for its praise word (`praiseWordReward`, about half a pat's), punishment 0.25 for its scold word (`scoldWordPunishment`), times the word's pull. No feeling changes: loneliness, fear and tiredness still need your hand.
- **It answers like the buttons** for a word already on its mind: "good" means yes, "no" means no. Only a word from before the sentence: in "jump good", "good" doesn't answer "jump". "no" also fixes a known word it just carried out, as the Scold does in part 1.
- **It wears off:** heard with no Pat or Scold within 3 s (`cryBackedSec`), the pull drops 5% (`cryWears`); backed, it gets back half of what it lost (`cryRecovers`). The meaning stays. The log says so once the pull is below half.
- **"no candle":** the punishment lands 0.5 s after the sentence (`scoldAimSec`), so the look comes first, and all of it (`scoldAimSpreads`) reaches every way of touching the candle, as a burn's does. Naming the candle in a scold doesn't call it to the candle.
- **It says them too:** "no!" when hurt, "good!" when delighted, as for any cry word.
- **Save version 13**; a version 12 save loads (tested). `completeGenome` fills the new numbers. All 14 numbers are in the genome and on the "How it learns words" card.

### Calls I made (Rob was asleep)

1. **A spoken "no" (Rob's open call): the plan's default.** "no" scolds only once it is its word for its hurt cry, taught by saying it after the yelp three times. Then, said while it does something, it works like a small Scold: punishment 0.25 for what it is doing, "no" to a word on its mind, and the wrong-word fix. Before that, "no" is an ordinary word, as in What feels off 23. Why: the critter knows no English (Rob's rule), and leaving the feelings alone keeps the Scold button the stronger tool.
2. **Pairing counts 47% of a pat, not "about a third".** A third took 4 or 5 pairings; the target was 3.
3. **A word in doubt learns no feelings.** Without this, 5 of 30 wrong "eat"s drifted to meaning "upset", because scolding upsets it.
4. **Right after a cry, a word mostly about the cry waits only a moment for a pat** (`feelHoldSec`), instead of 20 s of guessing. Otherwise the next Scold landed as an answer to the word, and the next cry never came.
5. **Hearing only "good" or "no" doesn't drop the word it is guessing at**, so "good" can answer it.

### Measured

Main is `dfd5f80`. `node scripts/fifteenth.ts [part]` in `app/`, 30 pets unless marked.

| What | Main | Pass 15 | Target |
|---|---|---|---|
| A firmly wrong "eat" (jump, strength 0.92), fixed with scold and pat | 0 of 30 in 8 corrections | **30 of 30, median 3** (2 scolds, 1 pat), 20 s; then told "eat", eats 89 of 90 | 2 or 3 |
| The same, with the apple shown after the scold | | 30 of 30, median 2, 10 s | |
| Head tilts while fixing | | 2 a pet | |
| "no" and "good" by pairing alone (no pat) | 0 of 30 | **30 of 30 in 3** | 3 |
| "good" after 20 unbacked uses | | 38% of its first pull (0.076 against 0.200); backed 3 times, 0.187 | under 50% |
| Teaching 5 actions with "good" instead of Pat | | 11.1 s against 10.2 s, **8% slower**; failed 2 of 150 by voice, 0 with Pat | within 20% |
| Naming the ball with "good" instead of Pat | | in one go 29 of 30 both ways | |
| Touching the unlit candle, minutes 8 to 10 (90 pets) | never told 0.21 a minute | **"no candle" 0.08** (38%); Scold pressed 0.08; plain "no" 0.17 | under a third |
| Wrong "eat" said whenever hungry, 10 minutes | never told: 8 of 30 die (6 hungry) | 11 of 30 die (6 hungry, 4 tired) | no more hunger deaths |
| P4: teaching 11 actions, median of medians | 9.5 s, none failed | **9.5 s, none failed** | within 12% |
| Section 7 words | "lonely" 20/30, "sleep" 30/30 in 7.2 s, "eat" eaten 65/90 | the same | |
| Near-words, a player who misspells a third of the time | "beddy" 5.1 s, "sleepa" 11.9 s, either way | the same | |
| Balance, 30 newborns, 20 minutes | alone 23 die, light touch 2 | the same | |
| Tests | 431 | 459 (28 new: `wrongword.test.ts`, `crywords.test.ts`) | |

### What it showed

- **A wrong word costs a tired pet, not a hungry one.** Told the wrong "eat" whenever hungry, it jumps instead of eating, so it eats less (284 apples against 400) but no more die hungry. More die tired: 4 against 1 here, 13 against 2 at 60 pets. Main does the same, so this pass didn't cause it. Not fixed. One idea: a worn-out pet refuses tiring commands.
- **"no candle" just misses its target** (38% of never told, target under a third) and does as well as pressing Scold. A plain "no" at the touch helps little (0.17 against 0.21), much less than the Scold button; I didn't look into why.
- **Scolding has a ceiling.** Scolded again and again without soothing, it stops yelping (its upset is near the top), so there is no cry to pair "no" with. The tests calm it first; in play, a pet scolded a lot may need soothing before it can learn "no".
- **Spelling and the other words didn't move:** near-words, section 7's words and teaching times are the same as on main.

### Checked in the browser

Built-in browser, a made-up save with "eat" in doubt and "good" learned: it answered "eat" with "eat?", the Words panel showed "eat · not sure now: jump?" and "good = its cry when delighted (said, it works a little like Pat)", the debug switch showed and hid the ×, the "How it learns words" card listed every number, and the head tilt was drawn (from the game's own drawing, stepped by hand, because the hidden pane paused the game). No console errors. **Not checked:** a real voice, a phone, the tilt at full frame rate.

### Not built

- "no throw ball" while it isn't throwing: aiming at an action it isn't doing needs word order.
- Your typed spelling winning over a mic spelling; "why it thinks that" receipts for a word.
- What feels off 23 (saying "no" after each bounce) not re-measured with a taught "no".
