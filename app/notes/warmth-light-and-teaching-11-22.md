## Warmth, light and teaching (11/22)

Built on branch `warmth-light-teaching` from Rob's play notes of 11/22 (the second pass in his order for the day). Merged into main 11/22 (see "After landing" below: the torch finding was the check's, and the drawings), on top of the phone controls and the Look Pass. Commits `c9efac2` (the build) and `fb8e3df` (tests and fixes), then main merged in (`ac623d2`, no conflicts: main had only the plan). Save version 18.

### Try it (about 5 minutes)

1. **Cold, then warm (2 minutes).** Watch the temperature line in "Its body and mind". Light the torch and hang it on the wall spot over the cauldron. A critter that comes near warms back to the middle in about 1.5 minutes, and the line says "a warm thing is warming it up". Asleep on the bed, it says "warming up under the bed's blanket".
2. **The cauldron (1 minute).** With the torch over it, steam builds over 30 s. Take the torch away: one wisp and glowing embers, then nothing, then frost after about 3 minutes. Its card and the soup it fills follow: hot, warm, then cold.
3. **Warm bread (1 minute).** Press the bread box and put the loaf by the lit torch. Within a minute it shows a wisp and its card says it is warm. Eaten warm, the log says "warm and cosy".
4. **An empty bowl or urn.** Tap it: the line under the room says where to take it to refill it, for 7 seconds.
5. **"How well is it taught"**, the new fold in the panel: each known word with a mark for how fast it was learned against the test critters (▲ faster, = as fast, ▽ a little slower, ▼ slower, ○ not timed), the words it has wrong or is unsure of, and a "did as told" bar for its last 20 commands, with a line where the test critters are (90%).

### What was built

- **Warm things warm a cold body fast, up to the middle.** Beside anything warm, the body climbs toward the middle (0.5) at up to 0.0012 a second (`heat.warmPerSec`), about five times the plain drift. It goes full speed once the warmth there reaches 0.25 (`warmFull`), slower below. It never pushes past the middle by this route (`warmUpTo`), so it doesn't make a critter hot; the air still does that as before.
- **The bed is a blanket.** Asleep, or resting or sleeping on it, it counts as 0.3 of warmth (`bedBlanket`) on top of the bed's own.
- **The torch reaches further**: 0.55 to 55 steps (was 0.6 to 40). Under it on its wall spot the floor's air is about 0.75 from the torch (0.86 with the candle it lights), and back to the room's air about 50 steps either side. **The candle warms less, nearer**: 0.2 to 20 (was 0.15 to 12).
- **Lights widen sight from the floor**: the lit torch by 0.3 of the room (`heat.torchSight`), the lava lamp by 0.2 (`world.lampSight`), the lit candle by 0.1 (`world.candleSight`), added up, the whole room at most. A light that is held, or not in the room, doesn't count. Pointing, showing and what catches its eye follow this sight (`sightShareNow` in `sight.ts`). Hearing the jambox keeps the old rule (`inEarshot`).
- **The cauldron has a temperature** (`warmth`, 0 to 1, saved). With the torch hung over it, it heats in 30 s (`cauldronHeatSec`); out, it halves every 100 s (`cauldronCoolHalfSec`). Its warmth to the air, its soup (cold + (hot − cold) × warmth) and how it looks follow it. Drawn: full steam lit and hot; out and still hot, two wisps then one; embers under it while it has any warmth; frost when cold. Food and water still cool by half every 90 s.
- **Warm bread.** A loaf from the box is at the room's air. It warms and cools like the soup (by the torch or cauldron; back to the room's air in a couple of minutes). Eaten warm (above the band): upset −0.02 and boredom −0.03 a bite (`warmBreadCalm`, `warmBreadFun`), and its warmth goes into the body as food's does. Cold bread just fills. A wisp shows over a warm loaf, its card says how warm it is, and "hot" works for it as for the soup.
- **The refill hint**: tapping the empty bowl says "Empty: drag it right next to the cauldron and it refills in a few seconds"; the empty urn, "Empty: drag it next to the fountain at the far right to refill it". The refill buttons stay debug-only.
- **"How well is it taught"** (`core/teaching.ts`, `teachingReport`): each known word, what it means and how sure (its strongest link), how many goes (or seconds, for an action) it took to learn against the test critters, the words it has wrong or is unsure of (corrected, torn between two meanings, still learning), and how often it did as told. New counters, all saved: a word's `heardAt` and `learnedIn {goes, sec}`, and the critter's `told` (the last command) and `obeyed` (the last 20 commands: 1 if it started that action within 10 s). A word learned before version 18 says "learned before the count" and isn't timed.
- **The copy for Claude** (`view/cloud.ts`; what it sends and where changed 11/23, see "Play reports"). Only where the page's database exists (the published phone page, once it has the `db` capability): `reports/<critter id>` (name, age, alive, the teaching report) and the save in parts under 200 KB (`saves/latest/parts/<i>`, then `saves/latest` with `{updatedAt, parts, version}`). At most once a minute and only when something changed, and when the page is hidden. One write at a time per document; every error is caught; nothing is written on load. At localhost there is no database, and it does nothing at all.
- **Save version 18.** A version 17 save loads and carries on: the cauldron gets a warmth (lit 1, out 0), the loaf room temperature, the critter its `told` and `obeyed`. A saved genome with the old torch and candle numbers gets today's (only if they equal the old defaults, so a tuned one keeps its own). The loader checks every new field's range.

### Measured

`npm run measure -- wl` is new (six sections; `-- wl cold` and so on runs one). Main is `b8551b4`. 30 newborns unless marked.

| What | Main | This pass | Rob's target |
|---|---|---|---|
| Back from 0.2 into the band: under the lit torch on its wall spot | | **80 s** | about 2 minutes |
| ... asleep on the bed | | **92 s** (awake by it, 132 s) | about 2 minutes |
| ... beside the lit candle | | 116 s | less than the torch |
| ... 40 steps from the wall torch | | 201 s | |
| ... away from every warm thing | | 295 s | slow |
| The floor's air along from the wall torch (with the candle it lights) | | 0.86 under it, 0.69 at 20 steps, 0.55 at 40, 0.50 at 50 | about 0.75, 40 to 50 steps |
| Sight from the floor (of the 230 steps it lives in) | 115 | candle 138, lamp 161, torch 207 (184 with the candle out), all three 229 | torch most, lamp, candle least |
| The cauldron, torch hung over it | hot at once | **full heat after 30 s** | about 30 s |
| The cauldron, torch taken away | cold at once | 1 min 0.65, 3 min 0.29; **frost after 177 s** | about 3 minutes |
| The loaf by the lit torch | | warm after 53 s; not warm 105 s after the torch goes | a couple of minutes |
| Did as told (11 actions taught, each said once) | | **median 90%** (78 to 100) | the norm |
| Cold in an ordinary 20-minute life, alone: share of life below the band | 47.8% | 47.2% | |
| ... a light touch | 18.3% (longest stretch 0.5 min) | 22.0% (2.6 min) | |
| ... alone, the torch lit on its wall spot | 25.6% | 33.9% (died 30 of 30 both) | |
| ... a light touch, the torch lit on its wall spot | 27.3%, died 28 of 30 | 24.3%, died 25 of 30 | |
| Harshness, a newborn alone (`-- h2b`) | died 30 of 30, median 12.0 min | 30 of 30, 12.2 min | |
| Harshness, a pair alone | died 52 of 60 | **57 of 60** (lonely 7 → 11) | |
| Balance (`-- balance`): alone / a light touch | 30 of 30 / 1 of 30 died | 30 of 30 / **0 of 30** | |
| Teaching 11 actions (`-- h1`), the room as it starts | 12.7 s, failed 5 of 330 | the same | |
| ... with the torch lit over the cauldron | 14.0 s, failed 187 of 330 | **failed 330 of 330** | |
| Tests | 618 | 638 (17 in `wl.test.ts`, 3 in `cloud.test.ts`) | |

`-- h2b`'s fruit and fever lines moved by a few hundredths (fevers in the flowering run, 6 pets → 3). In `-- h1`, the air "at the cauldron, the torch over it" reads 0.755 (was 1.10): the measure reads it the moment the torch is hung, and the pot now takes 30 s to heat.

### What it showed

- **In the room as it starts, cold barely changes.** Every fire and light starts out, and left alone the critters have one lit about 1% of the time, so the warmers only help when you use them. Cold soup from the unlit cauldron still drives most of the cold (about half of a lonely life below the band).
- **With the torch lit, a word said without tapping the critter first is taken as the torch's name.** The lit torch now catches its eye from almost anywhere. Teaching 11 actions without tapping it (as `-- h1` does), 10 seeds each: 0 of 110 learned on this branch against 54 on main, every one taken for "lit torch". Tapped first, as the game's hint says: 63 of 110 against 66 on main, none taken for the torch. With the widening off (`torchSight` 0) it is 11 of 110, so the torch's longer reach is part of it too.
- **A pair alone dies a little more** (57 of 60 against 52), more of loneliness. A newborn alone and the balance runs didn't move. I didn't find the cause.
- **The lit room is still harsh**, as on main: a light touch with the torch on its wall spot, 25 of 30 die (28 on main), mostly sore from the heat.

### Calls I made

1. **Warming stops at the middle.** I took "back in the band" as up to 0.5, so a warm thing never makes it hot by itself.
2. **Old saved genomes get today's torch and candle** only when they hold the old defaults exactly; anything else is kept as tuned.
3. **The test critters' norms are fixed numbers** (`NORMS` in `teaching.ts`, from the measures: a thing's name and its own name 1 go, an action 13 s, a feeling 1 go, a cry 3, "hot" 2, a body word 1; did as told 90%), not measured live.
4. **"Did as told" counts 1 if it starts the action within 10 s**, whatever it does it to, and keeps the last 20.
5. **The h1 measure was left as it was.** It doesn't tap the critter before teaching; I report the torch result above instead of changing the measure.

### Checked in the browser

Port 5191, `?seed=7`, desktop and 375 px. The cauldron hot (steam), cooling (embers and one wisp) and cold (frost), and the warm loaf's wisp, each also in grayscale: told apart by shape (steam lines, ember dots, snowflakes), not colour. Tapping the empty bowl showed its hint. The teaching fold at 375 px with a made-up set of words: no sideways scroll; the bar is an outline with a solid fill and a solid line for the norm, with "6 of 8" printed. No console errors. **Not checked:** the urn's hint by tapping (the same code as the bowl's), a red-green simulation filter (no red or green is used: the embers are orange, the frost white and blue), the copy for Claude against a real database (none at localhost), a phone.

### Shaky

- **The torch teaching result above** is Rob's call: keep it (a lit torch is the most striking thing in the room), or make a lit torch catch the eye less.
- **`cloud.ts` has never written to a real database.** It is tested with no database (it does nothing) and for its parts and reports. The first real run is on the phone page, after Rob's go to publish it with the `db` capability.
- The pair's 52 → 57 deaths are not explained.

### After landing (11/22)

- **The lit torch wasn't taking words: the check was showing it.** `-- h1` (and my own check) hung the lit torch over the cauldron and said the first word 2 ticks later. A thing put down where the critter can see it is shown to it, like pointing at it, so that word was about the torch ("lit torch" or "hot"). On main the torch was often out of sight from where the critter stood, so only some seeds saw it shown (187 of 330 failed); with the lights' wider sight every one did (330 of 330). Waiting 30 s after hanging it (the pot heats in that time), 47 of 55 learned untapped (5 seeds, 11 actions), against 50 on main with the same wait; the misses were taken for "sore" (8 against 4), as the torch now heats more of the room. Nothing in the game changed for it, so "Shaky"'s call about the torch above isn't needed, and "What it showed" was wrong about the eye. `-- h1` now waits 30 s before teaching in the warmed room: median 18.0 s, failed 64 of 330 (the room as it starts: 12.7 s, 5 of 330). A test in `wl.test.ts` checks both halves.
- **Drawings, merged with the Look Pass.** The pass's own steam and frost drawings were replaced with the Look Pass's (`drawWisps`, `drawIcicles`): a wisp over a warm loaf; over the cauldron, full steam lit and hot, fewer wisps as it cools, one thin wisp while just warm, ice on its rim when cold, embers under it while it has warmth. A cauldron just lit is still cold soup for a few seconds while it heats, and showed ice over its fire then; now it shows nothing until it steams. The dashboard's lit cauldron is drawn heated.
- Balance (`-- balance`) at this commit: alone 30 of 30 died (median 12.2 min; 21 of loneliness, 7 of hunger), a light touch 0 of 30. Tests 643.
