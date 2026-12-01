## Twelfth pass: feelings that stay, low states and death, throw, the jambox, room controls (11/20)

From `NEXT-PASS.md` (Rob's notes and answers, 11/20), sections 1 to 10, the tenth (exercise) added mid-pass. `npm run measure -- twelfth` prints the new numbers. Save version 11.

### What was built

- **Feelings that stay (section 1).** Upset, sore and scared no longer fade by themselves. Upset and sore climb once they are past 0.3, faster the higher they are. Scared holds. What eases each: scared, a pat or your hand, a cuddle with the doll, sleep, soup; sore, soup (best), resting on the bed; upset, soup, a squeak, the trampoline, climbing, a cuddle, music.
- **Six low states (section 2)**, in place of "ill". Above 0.7 a feeling puts it in its low state; it leaves 20 s after the feeling drops below 0.6 (soup speeds that up). Stupor (hungry): slow, tired, sore, upset, does less. Languor (tired): slow, sleeps longer, looks about less. Depression (bored): tired, feels less, and tries fewer new things. Depression (lonely): does less, sobs. Anger (upset): reckless, and pats, scolds, pointing and your hand count half. Handicapped (sore): slow, tired, upset, scared, does less. Trauma (scared): habits count for less, you count 1.5 times as much, it keeps away from things more, upset, less tired. Each has its look, and the corner meter names them. All the numbers are in the genome (`low.states`).
- **Death (section 3, Rob's rule).** A feeling at 0.95 or more for 3 minutes kills it: it fades into sparkles, and a notice offers a new pet. The clock counts only while the game is in view, and runs back down, twice as fast, while the feeling is below 0.95. The meter shows the life left, and "N s left" when it is dying.
- **Things in the room (section 4).** Soup is medicine (sore −0.25, scared −0.15, upset, and 50% nearer the end of each low state), and its smell catches the eye. A pat also eases tiredness (−0.1) and fear (−0.15), unrewarded, and no longer wakes it. Holding the doll passes the time and tires it a little; it is no longer company. A cuddle no longer makes it sleepy and now eases fear. The squeak eases upset, and the fright it has got used to creeps back in quiet spells (half-life 90 s). The jack's pop raises upset too. The candle's glow makes it drowsy; right by the flame it perks up. Throwing the apple or the ball passes the time; the ball tires it.
- **Throw (section 5)**, a taught action for anything it can pick up. The thing flies the way it faces, rolls, and stays where it stops.
- **What catches the eye (section 6):** a thing dropped (by you or by it), thrown, popped, filled, bounced on, or music starting. Each fades with a 2.5 s half-life.
- **Showing by holding (section 6).** Drag a thing and it moves with your hand; held in its sight (half the room from the floor, all of it from the platform), it counts as shown, like a tap, and fades about 3 s after you let go. The pet can't touch a thing in your hand. Its name said on its own with your hand by a thing makes it come and look at that thing.
- **Room controls (section 7).** The candle, jack, doll, soup and jambox are small pictures with tooltips. A thing's round button shows only after you tap the thing, for 6 s; pressing it takes back the point the tap made. Tap the pet: a Pat button over it.
- **Rest and sleep (section 8).** A short rest pays only once it is tired (above 0.3), anywhere, and makes it a little bored; the bed eases soreness too. Sleep is the way to sleep tiredness off (bed 0.03 a second, doll 0.024, floor 0.018), at least 20 s (was 30), and it calms fear. A rest looks different from sleep: eyes half open, no z's.
- **The jambox (section 9)**, at the far right. You or the pet (a push or a hit) presses it: a short tune plays for a minute (made in the browser, no sound files); pressing again restarts the minute. Within its reach it is too loud (scared +0.01 a second, nothing good); up to 30 steps it is at its best (tiredness −0.004, boredom −0.008, upset −0.006 a second); farther it fades to nothing at the edge of sight. Once it has played more than 3 of the last 10 minutes, more bores and upsets it instead.
- **Exercise (section 10, Rob mid-pass).** Every jump, throw and climb, and pushing or hitting the ball, costs hunger +0.005 and tiredness +0.005 a go, unpunished.
- **The game tells the simulation when it is in view.** A hidden tab: the browser stops the page's frames, so the simulation doesn't run at all while the tab is hidden, and there is no catching up after (each frame steps at most 250 ms). So a hidden pet neither lives on nor dies. In the desktop app's browser pane, when the pane is hidden the page stays "visible" but gets very few frames: the game nearly stops.

What each exercise now costs, in all (one go):

| Action | Eases | Costs |
|---|---|---|
| Jump on the spot | boredom −0.08 | hunger +0.005, tiredness +0.005; tiredness +0.03 more if it eased nothing (that part punished) |
| Bounce on the bed | boredom −0.08, catches the eye | tiredness +0.03 (unpunished), hunger +0.005, tiredness +0.005 |
| Bounce on the trampoline | boredom, upset | sore +0.03, scared (both punished), hunger +0.005, tiredness +0.005 |
| Push the ball / hit it | boredom −0.25 / −0.2 | hunger +0.005, tiredness +0.005; tiredness +0.03 / +0.04 more if it eased nothing |
| Throw the ball | boredom −0.3 | tiredness +0.04 (unpunished), hunger +0.005, tiredness +0.005 |
| Throw the apple / anything else | boredom −0.1 / −0.05 | hunger +0.005, tiredness +0.005 (and +0.02 if it eased nothing, for "anything else") |
| Climb onto the platform | boredom, upset −0.08 | scared +0.03 (punished), hunger +0.005, tiredness +0.005 |

### Defaults I changed, and why

- **Upset and sore climb only above 0.3** (the note says "once triggered they keep rising"). Climbing from any level, with the spec's numbers, killed 30 of 30 newborns left alone, by about 6 minutes.
- **How fast they climb:** 0.15% (upset) and 0.1% (sore) of their level a second, not a fixed amount. At 0.5 that is +0.045 a minute.
- **Loneliness builds slower**: 0.0015 a second (was 0.004). It now holds pets in a low state and can kill them, and at the old rate a newborn hit 0.95 in under 3 minutes.
- **The low states' side effects are about half the spec's** (a hungry pet gets tired +0.001, sore and upset +0.0005 a second), and "does less" is 0.15 for stupor and handicapped. At the spec's size the states fed each other and every pet spiralled.
- **The yucks are a quarter of what they were**: biting a toy 0.025 (was 0.1), the ball 0.04, chewing the bed 0.03, hitting it 0.025, a tummy ache 0.01 (was 0.04, now in the genome). They no longer fade. At half, a newborn just exploring was at upset 0.56 after 5 minutes even when it was fed, and 25 of 30 of those died of upset once left alone. At a quarter, 16 of 30.
- **A pat's tiredness and fear relief is unrewarded.** Rewarded, a calm pat made it squeal and a pat taught more strongly than before.
- **Throw speed 25** (the spec had none; 50 sent things wall to wall). **Sleep at least 20 s** (was 30), and sleep sleeps tiredness off faster, so a nap is short and real.
- **Exercise +0.005 of each a go**, half the suggested 0.01. At 0.01, newborns in the small room tipped into a stupor before two minutes, and a cared-for pet lay down 1 s a minute more.
- **Old saves get today's values** for the numbers whose meaning changed: the three half-lives, loneliness drift, the doll's sleepiness, bed rest, the toy bite, sleep rates and the shortest sleep. A feeling above 0.8 in an old save comes down to 0.8 (just inside its low state), with a notice, so the pet doesn't die the moment it loads.

### What I measured (30 pets, full room)

**Deaths, 10 minutes:**

| Who looks after it | Died | Median | Of |
|---|---|---|---|
| Nobody | 14/30 | 6.8 min | hungry 10, upset 2, scared 2 |
| Nobody, 20 minutes | 30/30 | 10.2 min | lonely 13, hungry 10, upset 5, scared 2 |
| A pat every 30 s | 16/30 | 9.0 min | hungry 10, upset 6 |
| A pat every 30 s, soup refilled | 1/30 | 5.8 min | hungry 1 |
| A light touch: that, and the apple held out when it is hungry | 1/30 | 8.8 min | upset 1 |
| A player who reads the hints: that, and music near it when it is low | 0/30 | | |
| Nobody, music put on once at the start | 12/30 | 6.8 min | hungry 10, scared 2 |
| Fed by hand for 5 minutes, then alone 10 | 16/30 | 11.9 min | upset 16 |

Before tuning (the spec's numbers) the first row was 30/30, median 6.0 minutes. Harsh, plainly: a newborn left alone dies about half the time in 10 minutes, and always in 20. A little care saves nearly all of them. The hardest case is a pet that was fed and then left: what kills it is upset, built up from biting things, that nothing it does by itself takes away.

**Time in each low state, a newborn alone 10 minutes** (mean seconds a pet; pets ever in it): stupor 100 (18), languor 2 (2), depression from boredom 0, depression from loneliness 169 (26), anger 66 (13), handicapped 0, trauma 119 (15). With a light touch: anger 22 (4), trauma 4 (3), the rest nearly nothing.

**Lying down** (target: about half of the tenth pass's 9.9 s a minute):

| | Lying down a minute | Short rests | Asleep | Rests below 0.3 tiredness |
|---|---|---|---|---|
| Tenth pass, newborn alone | 9.9 s | 3.6 s | 6.3 s | 76% (eleventh) |
| Newborn alone | 10.6 s | 1.2 s | 9.4 s | 29% |
| A pat every 30 s | 5.1 s | 0.8 s | 4.3 s | 79% |
| A light touch | 7.0 s | 0.7 s | 6.3 s | 58% |

The pointless rests are mostly gone (1.2 s a minute, from 3.6). But it sleeps more: things tire it now (exercise, holding the doll, the candle's glow, the low states), and a sleep is shorter and more frequent. The target is met only for a pet that is patted. Alone, it lies down as much as before, but asleep rather than resting.

**Exercise** (newborns alone, and with a light touch; exercise off / on): goes a minute 7.0 / 7.5 alone and 6.1 / 6.2 with a light touch, so play didn't drop. Lying down 11.5 / 10.6 alone, 6.0 / 7.0 with a light touch. Deaths alone 19 / 14 (within the noise of 30 pets, about ±3, and pushed a little the other way: hungrier pets eat sooner).

**Teaching (say then pat, full room), against the eleventh pass:**

| | Eleventh | Twelfth |
|---|---|---|
| Median of the 11 actions' medians | 11.0 s | 11.6 s |
| Failed lessons, of 330 | 0 | 5 (hit 1, grab 1, carry 1, drop 2) |
| "throw ball" (ball named first) | | 10.7 s, 0 failed |
| A thing's name in one go (tap, say, pat), all 11 things | | 322/330 |
| 12 words, full room | 97.9 s, 29/30 right | 108.5 s, 30/30 right |
| Five-minute session, classic room | 140.9 s | 147.5 s |

P2 holds: a thing's name takes one go 98% of the time. P4 holds within 5%, with 5 failures where there were none.

**The jambox, pressed by the pet itself:** newborns alone 0.08 presses a minute; 11 of 30 ever pressed it; 17 presses in minutes 0-5 and 1 in minutes 5-10. With a light touch, 9 of 30, 20 then 5. It does not learn to put music on; it tries it early and stops. Not an emergent behaviour yet.

**Could tapping stop pointing? (section 6's test)** Pointing switched off (in that pet's genome only) for every way but the tap; 11 things, 30 pets, a new word each and a pat, up to 3 goes; the pet learned its name by a tap first.

| Way of showing the thing | Named in one go | Within 3 goes | Words on the wrong thing | All 11 named | Time for all 11 |
|---|---|---|---|---|---|
| Tap it (today) | 330/330 | 330/330 | 0 | 30/30 | 38 s |
| Hold it up in front of it | 330/330 | 330/330 | 0 | 30/30 | 47 s |
| Hand on it, say the pet's name | 0/330 | 34/330 | 261 | 0/30 | |
| The same, counted as showing | 317/330 | 322/330 | 7 | 22/30 | 58 s |
| Drop it in front of it (eye-catch only) | 0/330 | 31/330 | 275 | 0/30 | |
| Wait until it looks at it, then say the word | 0/330 | 13/330 | 174 | 0/30 | |

Eye-catches alone can't replace tapping: the word lands on whatever else is in its head, mostly the action. Holding a thing up works as well as a tap, a little slower. Pointing stays; Rob decides.

**Older numbers that moved** (`npm run measure`, every section): anything that leaves a pet alone for minutes now includes low states and deaths, so the old rates fall to zero once pets die. "Fell ill" now means any low state: 30 of 30 left alone fall into one. A newborn bites the wrong thing more (2.8 in its first two minutes, was 2.1). "lonely" as a feeling word is learned by 15 of 30 (was 27; loneliness builds slower, and upset that stays gets in the way). "eat" said to a hungry pet with the apple back: 52 of 90 ate it within 8 s (was 73): more of them eat what they are looking at, often the bed or the ball. "sleep" taught by saying it to a tired pet: 21 of 30 (was 30): a pat no longer wakes a pet that fell asleep before the word, and patting it in its sleep names the thing it is sleeping on. In the full room, newborns find the apple sooner (first meal 84 s, was 138 s).

### Tests

289 tests (was 262). New `twelfth.test.ts` (27): feelings that hold and climb, soup and pats, each low state's rules, death only while in view and its clock running back, eleventh-pass saves (two real ones, made with the eleventh-pass build) loading eased and alive, throw, eye-catches, showing by holding, pointing taken back, the jambox's bands and too-much rule, the pet pressing it, exercise, the same run from the same seed. Older tests moved to the new rules (version 11, the wider room, pain holds, the doll passes the time, the shorter sleep). Word tests in the classic room that leave a pet hungry or scolded for minutes use the eleventh pass's feelings (`oldFeelings()` in testkit): there nothing eases upset, and they are about words. Four seed-picked tests changed seed or threshold, each with the 30-pet number beside it. The test timeout is 20 s (several run minutes of game time).

### Checked in the browser, and what wasn't

- **Checked** (a test server on another port with `?seed=7` and a made-up save, never Rob's): the room, the five icon buttons and their tooltips, the jambox drawn at the far right with notes while it plays, "You pressed the jambox: music!" in the log, a thing's round button appearing only after a tap (the jambox), a pet loaded in stupor, depression and anger (red, steaming, sweating, scowling) with the life bar nearly empty and the states named in the corner; no console errors.
- **Not checked:** the tune's sound (the pane plays no sound to me), death itself on screen (the pane was hidden, so the game barely ran), the sparkles and the "Start again" notice, the rest pose against sleep, dragging to show, phone width, and Rob's own saved pet.

### After the review (11/20)

Rob's on/off buttons, and five fixes from an independent review. Not touched (Rob decides): how harsh the world is, the word-learning drops ("lonely", "sleep", "eat"), the death clock running in sim time at 4x.

- **The jambox is on/off.** A press while it plays turns it off (by you or by the pet's push or hit); it no longer starts again. Log: "You turned the jambox off." / "It turned the jambox off." The overuse log counts only the time it played. **Default I set:** the pet turning it off earns no fun (the `playing jambox` affordances have no drive change), so it isn't rewarded for it.
- **Toggles show their state.** Toolbar: the candle has a wick always and its flame only while lit; the jambox has sound waves only while it plays (`aria-pressed` drives both in CSS). In the room, the jambox badge is a play triangle when off and a stop square while playing. Each toggle keeps one constant `aria-label` ("Candle flame", "Jambox music") with `aria-pressed`; the tooltip says what a press does ("Light the candle" / "Blow the candle out", "Play music for a minute" / "Turn the music off").
- **"Dying" ends with the danger.** `Thinking.dying` is set only while a feeling is at or above the death line (0.95). While the clock is still above 0 but the feeling is under the line, a new `Thinking.recovering` is set, and the corner note says "recovering" (calm fill, no countdown, no hint text). **Default:** recovering shows only in the life note, nothing in the hint.
- **The tune and pausing.** One `syncTune` keeps the tune in step with the game (5 times a second, and on Pause, Resume and visibility): it plays only while the box plays, the game isn't paused or hidden, and the audio is unlocked. Pause silences notes already scheduled. A save loaded with the box playing starts its tune on the player's first touch of the page. A new phrase starts when the last one ends, never on top of it.
- **`shown` fades when the held thing is out of sight**, even while it is still in your hand, so a word said then doesn't name it.
- **`youHold` can't stick.** The page also sends `hold -1` on `lostpointercapture` and whenever a press ends having sent a hold (including a cancelled press and one that ends without a drag).
- **Throw's pointless-effort tiredness is `body.throwTire`** (0.02, as before). Old saves get it from the defaults when they load (`completeGenome` fills any missing number), so no upgrade step was needed.

Tests: 296 (was 289). New `twelfth-review.test.ts` (7): your press turns it off, the pet's press turns it off with no fun, the overuse log stops counting, the candle still toggles, `dying` false under the line while the clock is above 0 (and `recovering`), `shown` fades when the held ball leaves sight, `throwTire` default and old-save fill. No existing test expected a restart.
