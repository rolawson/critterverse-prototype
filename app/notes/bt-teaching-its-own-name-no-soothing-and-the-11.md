## BT: teaching: its own name, "no", soothing, and the 11/22 fixes (Rob, 11/28: "Build all of these parts. Use Opus only")

Rob, 11/25: a wrong name can't be unlearned, a new one takes dozens of pats and it goes back to the old one; "no" couldn't be taught as a scold, it took it for a cry or a hurt. Rob, 11/23: being taught soothes lonely, bored, tired, scared and upset, never sore; a pat soothes sore, lonely, bored, scared and upset, and stops easing tired; a scold eases tired; a teaching floor is good; no built-in pull to the bed. And the 11/22 plan (`research/teaching-plan.md`): scold then pat, two words for one thing, "sleep" taught while it sleeps, none of which was built. Built in one pass on `claude/bt-teaching` (cut from LK). Code: `language.ts` (most of it), `commands.ts` (soothing, the scold word, a word asleep), `cries.ts` (the scold opens the guess), `sleep.ts` (`wordWhileAsleep`), `learning.ts` (eyes shut asleep), `balance.ts` (the rows), `view/wordsui.ts` (both pages). Measure: `node scripts/bt.ts name|unname|no|sleep|synonym|fix|all [seeds]` (new; `BT_SET="lang.renameShare=0.5"` tries other numbers); the taught-nonstop row is `node scripts/fl.ts taught 120`. Tests: `core/bt.test.ts` (20).

### What it does now

1. **Its own name.** Said to it plainly (no tap, no "Name it"), its name is answered, not relearned against the moment: before BT each time you said it the name wore a little (10 says took a fresh name from about 0.7 to 0.33, no longer known), and drifted toward whatever it was doing. Tapped while it plainly feels something, a word counts toward its name at half the tap (`renameShare`; before, none: the word went to the feeling alone). Said tapped again within 60 s (`renameWithinSec`), a word is taken as its name whatever it feels, as before it had one: you are insisting (feelings muted, the tap kept until the Pat, the word waits for the Pat even if it was taken for a feeling). A Pat that firms up a name takes that rise off every other word for itself (`nameTakesOver`): one name at a time, so the new one overtakes and the old one doesn't come back. A Scold within 3 s (`wrongWordSec`) of it answering to its name weakens the name by `wrongWordDown` (35%), with no doubt (a name in doubt would be relearned as a thing or an action). A feeling word tapped once still goes to the feeling in one go (the hint's "tap, feeling, say, Pat"); tapped again a minute or more later it is still the feeling.
2. **"no" as a scold.** A word said within 2 s (`scoldPairSec`) before the Scold button counts toward its scold word (its word for the hurt cry, which is what makes "no" work as a scolding) at `cryPairShare` a go, as a word said straight after the cry does. Everything else the word was taken for gets the scolding's "no, not that" (`denyDown`) and fades: never a feeling, a thing, an action or the other cry. A word it knows for something else, or one in doubt, is left to the scolding's usual meaning. **On screen (both pages, the Words list):** a scold word shows as the Scold button's icon with "its scold word (like Scold)", a praise word as the Pat button's icon with "its praise word (like Pat)"; before, both showed the cry mark and "cry: hurt", which is what read as "its word for a hurt". Told apart by shape and the printed words, not colour.
3. **The 11/22 plan, as written.** Change 3, scold then pat: a scolding that puts a word in doubt also starts the guess at once (`guessSec`, marked `byScold`), and not back at what it was scolded for (`triedStep`), so the next Pat on the right act is the "yes"; a second scolding of the same act leaves the word alone, in the Scold path and the "no" word's path (`sameScoldedAct`). Change 2, two words for one thing: a Pat cuts a word another word already means by `mutualExclusivityPat` 0.3 (the plan said 0.35: at 0.35 "eat" sat just under known in 16 of 30, at 0.3 in 1), hearing alone by the full 0.9, a word in doubt by 0.9, a word said after a cry by 0.9. Change 1, "sleep" taught asleep: a word said while it sleeps that isn't one it knows for something to do (or "wake up") stirs it and it sleeps on; 2 inside 15 s (`wordsToWake`, `wordWakeWindowSec`) wake it, and it gets up (no thinking again over it). Asleep it doesn't go off guessing; a Pat while it sleeps is about sleeping, in full. Asleep its eyes are shut: what it lay down on is no longer refreshed in its mind (`research/teaching-three-words.md` section 4), so the word isn't taken for the bed. The plan's stir picture (an ear flick and a "mm" bubble) is not built: a word that only stirs it shows nothing yet. Plan rows not measured: S3 and S4 (both sleep words, both orders), Y2 to Y8, C2 to C7.
4. **Soothing.** A pat soothes sore and bored too (`patSoreRelief`, `patBoredomRelief`) and no longer tired (`patTirednessRelief` 0, was 0.1). Anything said to it (not words aimed at the other critter) soothes bored, tired, scared and upset besides lonely (`voice*Relief`), never sore. A scolding eases tired (`scoldTirednessRelief`). All quiet, like the old pat's tired and fear, and each no lower than the teaching floor `soothedFloor` 0.3 (and nothing at all below it), except loneliness, whose easing is the pat's and the voice's reward, as it was. "Floor": HQ's 11/23 plan said "floors so nothing is soothed to zero", so it is how low soothing brings a feeling, not a cap on rises. Easing lands in full at any harm dial; the scolding's upset still goes through it. Edit mode keeps working: the new feelings are ordinary `You|a pat|…`, `You|a scolding|…`, `You|your voice (anything you say)|…` keys; the floor applies to Rob's numbers too. No pull to the bed was added.

Saves: still version 20. New optional fields `pet.wordsAsleep`, a word's `tapped`, the guess's `byScold`, each checked on load. A saved critter keeps its name and words; one still on `patTirednessRelief` 0.1 takes 0 (`RETUNED_BT`); missing numbers come from the default genome.

| Number (`genome.ts`) | Default (HQ's, for Rob to check) |
|---|---|
| `lang.renameShare`: tapped while feeling, a word's share toward its name | 0.5 (was 0) |
| `lang.renameWithinSec`: said tapped again within, it is its name | 60 s |
| `lang.nameTakesOver`: a name's rise taken off the old name | 1 (all of it) |
| `lang.mutualExclusivityPat`: a Pat's cut for a word another means | 0.3 (hearing stays 0.9) |
| `lang.scoldPairSec`: a word this soon before Scold counts toward the scold word | 2 s (at `cryPairShare` 0.47 a go) |
| `body.wordsToWake`, `body.wordWakeWindowSec`: words asleep that wake it | 2 within 15 s |
| `chem.patTirednessRelief` | 0 (was 0.1) |
| `chem.patSoreRelief`, `chem.patBoredomRelief` | 0.08, 0.05 |
| `chem.voiceBoredomRelief`, `voiceTirednessRelief`, `voiceFearRelief`, `voiceUpsetRelief` | 0.04, 0.03, 0.03, 0.03 (loneliness 0.04 as before) |
| `chem.scoldTirednessRelief` | 0.05 |
| `chem.soothedFloor`: the teaching floor | 0.3 |

`voiceTirednessRelief` was 0.01 at first: taught nonstop, with a pat no longer easing tired, 3 of 30 died of tiredness by 10 minutes (one jumping on the bed at tiredness 1.0 without ever sleeping); at 0.03 none did. The pat used to hide this: taught nonstop, a pat every few seconds held tiredness near 0.

### Measured (Rob's effect numbers, 75% dial; before = this branch at 2e2fc53, in a copy)

`node scripts/bt.ts all 30` (newborns in the full room, deaths off, nobody caring):

| | before | BT |
|---|---|---|
| A new name: named "mochi" by tap, called by it 10 times; tap, "pip", Pat: rounds until "pip" is its name | 1 (30 of 30), but only because the 10 calls had worn "mochi" to 0.33, no longer known | **2 at most** (30 of 30), "mochi" still known until the takeover |
| ... still "pip" 10 minutes later; ever back to "mochi" | 30; 0 | 30; 0 |
| "mochi" then Scold: rounds until it isn't its name | 1 (worn already) | 2 |
| "no" then Scold: its scold word within 15 rounds | **0 of 30**; "no" lands on an action (hit 28, rest 26, eat 16 …) | **30 of 30, median 3**; never anywhere else |
| S1: "sleep" said asleep, Pat, up to 4 goes | 0 of 30 | **30 of 30**, median 11 s |
| S2: a new word asleep: asleep after the first; woke on the second (5 s on) | 23; 28 | 30; 30 |
| S2b: "jupi" it knows for jump, said asleep, wakes on the first | 30 | 30 |
| Y1: knows "nibble"; "eat" fed by hand with a Pat, 10 rounds | 0 of 30 ("eat" goes to the food) | **29 of 30, median 1 round**, "nibble" still known in 29 |
| C1: "eat" meant jump; scold the jump, Pat when it next eats by itself (no re-saying, no feeding) | 0 in 1 round (30 within 3, saying "eat" again each round) | **26 in 1 round**, 29 within 3; 4.0 s scold to pat |

Taught nonstop with care (`node scripts/fl.ts taught 120`, 40 minutes, twelve words, cared for 25 s after a feeling goes low):

| | before | BT |
|---|---|---|
| Half are dead at | 29.8 min | **more than 40** |
| Dead by 10 / 20 / 40 min, of 30 | 0 / 4.5 / 21.8 | **0 / 0 / 0** |
| Died of (of 30) | boredom 14.0, sore 7.1 (3.8 up high), upset 0.8 | none |
| Falls a critter; up high | 2.28; 46% | 0.70; 58% |
| Words known | 8.34 | 8.36 |

`npm run measure -- balance` (one critter, flat, left alone 20 minutes): 1 of 30 died, of hunger (1 on this branch before); `-- balance roam`: 0 of 30 (0); `-- balance roam pair`: 2 of 30, of hunger (2). A light touch: none died in any.

**Not measured:** the plan's rows S3, S4 (both sleep words taught asleep, each order), Y2 to Y8 (words only, a stray pat making a second meaning, nouns and feelings with two words, pulling two apart), C2 to C7; a pair being taught; "Name it" for a rename (only tapping).

### Tests changed (behaviour BT changes on purpose)

- `thirteenth.test.ts`, a pat eases upset: starts at 0.5, was 0.2 (under the teaching floor a pat no longer soothes it); to 3 places (upset climbs a hair by itself at 0.5).
- `twelfth.test.ts`, a pat and a sleeping pet: a pat no longer eases tiredness (the test now says it stays).
- `em.test.ts`: the game's own numbers (a pat 0 tiredness, 0.08 sore, 0.05 bored; a scolding 0.05 tired; the voice's four new ones), the keys (no pat tiredness row; the new rows), and 12 rows in `balance.ts` for you (was 6).
- `crywords.test.ts`, a praise or scold word changes no feeling but the voice's: the voice now soothes bored, tired, scared and upset too.
- `wrongword.test.ts`: seed 7 for 6 in two tests. Soothing changes the run; on seed 6 the jump told "eat" started over 3 s before the scolding, so it isn't a correction (15 of seeds 1 to 16 pass).
- `balance.test.ts`: `body.wordsToWake` and `body.wordWakeWindowSec` registered as not changing a feeling.

Full `npm test`: 1096 of 1097, the usual timeout (`ninth`'s jack, and `habits` on an earlier run) passes alone. **Not checked:** the Words list's new icons on screen (either page), a real phone, a pair taught, play longer than 40 minutes.

### BT fixes (11/28)

Rob, 11/28, after BT on his phone: "scold word is slowly working but wont commit" and "there doesn't seem to be a pat word at all"; his go: "do those fixes in opus only". Measured first in the 3D page: "no" then Scold was known after 3 goes at 0.587 and still 0.587 after 10 (once known, the word is a marker and never went on its mind, so the Scold had nothing to pair); a word known for anything else was never converted; and Pat, then "good", six rounds, made "good" the action it was doing (rest, 0.94), never the delighted cry. Code: `language.ts` (`pairScoldWord`, new `pairsWithCry`, `pairToCry`, `settleCry`, `moving`, `countGo`; `hear`), `commands.ts` (Pat and Scold), `genome.ts`, `types.ts`, `load.ts`. Measure: `node scripts/bt.ts firm|move|praise|jump|noeat [seeds]` (new rows). Tests: 12 new in `core/bt.test.ts`.

1. **The scold word keeps firming.** A Scold now looks at the last thing said to it (`lang.lastSaid`, said within `scoldPairSec`), not at the words still on its mind, so its scold word counts a go every time, and climbs toward 1. One saying, one go: the Scold uses it up. In a sentence that holds its scold word, only that word counts ("no eat": "eat" is what is being scolded).
2. **A word known for something else moves over.** Said alone, then Scold, `moveFromGoes` (3) goes running (each within `moveWithinSec`, 20 s, of the last): from the third go on it counts toward the scold word, and its old meaning falls as for any paired word (the scolding's "no, not that", then `confirmDown`). The first two goes are what they always were, so one word-then-Scold on a word it carried out is still the correction (weakened by `wrongWordDown`, in doubt, guessing). While it moves, the old meaning doesn't push the new one down (without this, each hearing of the word in between undid the go). Once it is the scold word it is out of doubt and says so ("no!"). Never its name, nor a name a scolding has just worn below known (scolded, its name becomes no word); never its praise word.
3. **The window** `scoldPairSec` is 3 s (was 2). A saved critter still on 2 takes 3 (`RETUNED_BT`).
4. **The pat word.** A word said within `patPairSec` (3 s) after a Pat counts toward its praise word at `cryPairShare` a go, as one before a Scold does toward the scold word, and firms the same way. It is settled: not learned as what it is doing, not on its mind, so the next Pat (the start of the next round) confirms nothing. Not when you tap, call or point, nor asleep (a word then is about sleeping), not a word still on its mind, and **not after a Pat that answered a word**: that Pat ended a lesson, and the next word is the next lesson (the first build paired every word after any Pat, and `feelings.test.ts` caught it: "ball" taught with a Pat, then "push" straight after, went to the praise). Word-then-Pat is unchanged. A word it knows for an action, said after a Pat, is the command, never moved over (the brief asked both for this and for known words to move with repeats: for actions they conflict, and the command is the safer reading, or "eat" said again after each Pat in a lesson would turn into "good"). A word known for a thing or a feeling moves over with repeats as in 2; never its name.
5. **"no eat fountain"** is no longer "eat". In a sentence with its scold word, an action word is heard and learned from as before, but the call it would make is put back as it was (as the thing's name already was), and it isn't counted as a command for the teaching report. Where the lesson lands is unchanged.

Also: a word said straight after one of its cries no longer pairs with the cry when it is its own name said plainly (before, a name said after each scolding drifted toward the scold word).

Saves: still version 20. New optional fields `lang.lastSaid`, `lang.patAnswered` and a word's `moveGoes`, each checked on load.

| Number (`genome.ts`) | Default |
|---|---|
| `lang.scoldPairSec`: a word this soon before Scold counts toward the scold word | 3 s (was 2) |
| `lang.patPairSec`: a word this soon after a Pat counts toward the praise word | 3 s |
| `lang.moveFromGoes`: a word known for something else moves over from this go | 3 |
| `lang.moveWithinSec`: goes count as running within this of the last | 20 s |

#### Measured (`node scripts/bt.ts <row> 30`, newborns in the full room, deaths off, Rob's effect numbers, 75% dial; before = 77b1a30, in a copy)

| | before | BT fixes |
|---|---|---|
| "no" then Scold: go it became its scold word; strength after 10 goes (median, lowest to highest) | go 3; **0.592** (0.538 to 0.674) | go 3; **0.951** (0.943 to 0.970) |
| "no" known first for jump, then "no", Scold: its scold word within 15 goes | **0 of 30** (stays an action, unsure: look, jump, rest …) | **30 of 30**, median 5 goes (most 5) |
| "no" known first for hungry (tapped), the same | **0 of 30** (29 still hungry) | **30 of 30**, median 4 (most 5) |
| Pat, then "good", 10 rounds 2 to 4 s apart: its praise word; strength after 10 | **0 of 30**; 0 | **30 of 30**, median round 3; 0.950 |
| ... "good" ever leaning to an action or a thing (known, or over 0.3) | **30 of 30** (push, jump, come, carry, eat …) | **0 of 30** |
| "jump", Pat when it jumps, then silence: learned; rounds | 30 of 30, median 1 (most 3) | 30 of 30, median 1 (most 3) |
| "no eat fountain", all three known, hunger 0.15: started eating within 5 s | **28 of 30** | **6 of 30** |
| ... the same after "no" alone; "eat" alone; nothing said | 5; 28; 4 | 5; 28; 4 |

The BT rows (name, unname, no, sleep S1 to S2b, synonym Y1, fix C1) are the same before and after, to the count.

Taught nonstop with care (`node scripts/fl.ts taught 120`, 40 minutes): unchanged from BT, to the figure: dead by 10 / 20 / 40 min 0 / 0 / 0 of 30, half dead at more than 40, falls 0.70 a critter, up high 58.4%, words known 8.36.

#### Tests changed (on purpose)

- `bt.test.ts`: 12 new (scold word firms past 0.85; 3 s window and the retune; "no" learned for jumping moves over in at most 6 goes after one correction; a feeling word moves over, a name never; goes too far apart start over; Pat-then-"good" at 2 to 4 s is the praise word within 4 rounds and nothing else; the paired word isn't on its mind; "jump" by Pat still learned and a word after that Pat is the next lesson; Pat then a known command is the command; a known thing word moves over with repeats, a name never; "no eat" makes no call; saves). No existing test changed.

Full `npm test`: 1101 of 1109 with the machine heavily loaded (load average over 80); the 8 that failed were timeouts (`eighth`, `health`, `habits`, `tenth`, `twocritters`, `ninth`'s jack) and all pass alone. **Not checked:** a real phone; the 3D page (it runs the same rules); the mic; a pair taught; the left-alone balance (`npm run measure -- balance`, not rerun: nothing here runs without you teaching). On screen (flat page, dev server): Pat, "good", four rounds 2 to 3 s apart: the Words list shows "good" with the Pat drawing and "its praise word (like Pat)", also in grayscale and under a red-green filter (one dark drawing and printed words; nothing told apart by colour).
