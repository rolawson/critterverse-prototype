## GF: step C, the rules (Rob's 17 play notes on v36, 11/29: "ok please build this and the rest"; `research/gf-step-c.md`)

### What was built (`src/core`; tests in `gfc.test.ts`, 31)
- **Food pulls a hungry critter** (notes 6, 8; Rob: the old damping "doesn't make any sense"). A strong need damps only what doesn't ease it; a thing that eases its strongest need pulls harder: its eye-catches count `1 + brain.needPull × strength` (×2 at the fullest), and its eye's wandering isn't damped on it (`decide.ts` `needCalmFor`, `easesNeed`). What eases a need is read off the thing's own affordances for the actions that serve it (`PULL_NEEDS`): hunger, `eat`; tiredness, `sleep` and `rest` (so a bed, not the fountain's refreshing drink, which first pulled tired critters off their beds). Fear, pain and loneliness are as before.
- **Hungry, it tries what is new to its mouth** (Rob: "hungry critters should obviously try eating when presented with an unfamiliar object"). A new decision input, `is:hungry by a new thing`: hunger above `brain.tryNewAbove` (0.5), the thing it looks at within `brain.tryNewWithin` (20) and of a kind it has never bitten (`pet.tasted`, or in an old save no `expects['eat <kind>']`). Born instinct: it → `eat` 1.2. A bite landing marks the kind tasted (`action.ts`). In 10 seeds, 9 hungry newborns try a ripe tomato set in front of them within 10 s (14 of 20 without the lean, 9 of 20 with neither). A ball is bitten at most a few times. Old saves get the instinct by name (`instinctsNewSince`).
- **Startled, it holds back** (`brain.frightHolds`, 0.05): while a fright or a hurt is still with it (`chem.punishment` above that), neither the pull nor the lean works. Without it, a hungry critter whose doll you squeezed turned straight back to its food and the squeak's fright landed on eating (eleventh.test.ts' doll test).
- **A bug home with food eats a bite** (note 3): its life force fills by `BUG_KEEP.biteMeals` (one meal), and the store gets the food as before (`living/animals.ts` 'carry home').
- **Rotten, and bugs prefer it** (note 12): after overripe, a `rotten` phase (the tomato's `life.phase` and state, and the fruit's state), `TOMATO.fruit.rotSec` / `world.fruitRottenSec` (600 s), then gone. To a critter rotten is overripe (the same class, the same fever). A foraging bug picks an overripe or rotten food in sight first, however far; a rotten one is `BUG_KEEP.rottenMeals` (2) in the store.
- **Ripening** (note 7): ripe 1200 s, overripe 600, rotten 600, for the tomato and the fruit (were 360 / 240 / 120 and 120 / 180). The ice box switched on stops a tomato's clock too (it already stopped the fruit's); switched off, a tomato in it ripens on. The leaf and the flowers never go bad.
- **The cauldron fills a bowl within 24** (note 10; `heat.fillRange`, was 14).
- **The open basket** (notes 9, 11): taken out, a thing lands beside the basket on its level. What is in it stays in the room (`present`) at the basket's spot and level, seen like any thing; a critter's grab takes it out (it is then carrying it) and its bite eats it; bugs don't forage from it; it goes where the basket goes (`living/actions.ts` `tickBasket`). The basket no longer goes in the ice box.
- **Separating and keeping bugs** (note 15): put down by you 40 or more from the mound (`BUG_KEEP.patchFrom`), a bug takes the spot as its `life.patch`: it forages, wanders, rests, digs and flees round it, keeps only to kin there, doesn't eat from the store, and goes home only carrying food, at half pace (`carrySlow`); put down nearer, the patch clears. In the basket a bug stays a rock and drains `basketDrainPerSec` (fades in about 10 minutes); in the ice box switched on, 3× (about 3.3 minutes; off, as the basket). Taken out (by you, or put down by a paw) it runs. A kept bug is still one of the mound's five until it fades.
- **The Move button** (note 13): the pot, the Hearth's plant and the mound (`world.ts` `MOVE_BUTTON`) aren't picked up by `hold`, and `move` sets them down only on open floor (`commands.ts` `moveHeavy`, the gong's `floorFits`). The pot is out of `GRABBABLE`. Rooms with depth only: in the flat rooms the plant is dragged as before.
- **The can's three pours** (note 4): `GARDEN_THINGS.can.pours` (3); each `water` uses one; filled (or topped up) at the fountain or the barrel it has three again; let go, it only sets down (its let-go pour in `living/things.ts` is gone). `water` with the can in your hand pours there and leaves it in your hand. Poured at the fishbowl it tops it up (new); the bowl's top-up button uses one pour, not the whole can.
- **New spots** (note 16, and the fountain): `hearth.ts` (`FOUNTAIN_SPOT`, `URN_SPOT`, `GONG_SPOT`, `PLATFORM_SPOT`, `TRAMPOLINE_SPOT`, `ON_PLATFORM`, `DOLL_SPOT`, `CANDLE_SPOT`, `JACK_SPOT`, `BALL_SPOT`, `FISHBOWL`, `TORCH_POST.at`). The fountain and the urn out on the Garden's west grass (80, 248) and (92, 262) (the urn at the fountain's front right: on its far side, at 64, 248, the apple tree's crown hid it in the front view); nothing roots under a solid thing's footprint (`canRoot`). The lamp and the jambox stand on the platform (`HEARTH_PLATFORM`, its id). The torch's post moved round the fire ring to 115 degrees (front left; at 90 it stood in line with the tripod from the front), still at the ring's edge: further out it would be beyond `heat.lightsWithin` (12) of the cauldron. Seen from the front it still reads as part of the tripod: Rob's call whether it moves out (and how the fire is kept lit then). A thing taken out of the basket lands 6 out, clear of its rim (was 3). A Hearth saved with a thing still at its step-B spot moves it (`load.ts` `stepCSpots`, `OLD_STEP_B_SPOTS`, `OLD_FISHBOWL`, `OLD_TORCH_POST_AT`); one moved elsewhere stays.

### Balance (`npm run measure -- balance …`, 30 newborns, 20 minutes; deaths left alone / with a light touch)

| Run | Before (fountain at half, 9d21cda) | Step C (ec4fa61) |
|---|---|---|
| hearth | 0 / 1 (tired) | 1 (lonely) / 0 |
| hearth pair | 0 / 3 (2 hungry, 1 lonely) | 1 (lonely) / 1 (lonely) |
| full room (balance) | 0 / 0 | 0 / 0 |
| full pair | 0 / 0 | 0 / 1 (tired) |
| roam | 0 / 0 | 0 / 1 (tired) |
| roam pair | 0 / 0 | 0 / 0 |

No one starves now, in any room: the two hungry deaths of the Hearth pair are gone, and hungry is low (above 0.7) for at most 0.3% of a life in any run. The deaths left are single lonely ones in the Hearth and single tired ones with a light touch. Nothing was tuned to these numbers. `status/balance-measured.json` is the full room's run at ec4fa61. (The rules builder's first run, before the urn, torch and basket touch-ups, had Hearth 1 / 2 and Hearth pair 0 / 1: the same few deaths, moving between seeds.)

### Tests changed (on purpose)
- ga-plants, h2b, h3: the longer ripening and the rotten phase; the basket's open top; the can's three pours and no pour on letting go.
- gf: the fountain out in the Garden; the can's three pours; an old save's bowl moves to its new spot.
- hh: the candle off the bed, the fountain behind the fence, the doll, lamp and jambox off the ground.
- balance: `world.fruitRottenSec` is a time, not a feeling.
- eighth: a pet "born before the eating fix" lacks the new lean too. bt: the sleeping critter may lie down with the doll (a shorter sleep), so the trace is read at 12 s. feelings (version 3 save): seed 2, since on 7 the hungry critter, loaded with the new lean, bites what it hasn't tried and no moment is clean enough to teach "hungry". twocritters C1a: 18 seeds, not 12, and 60 s (swats are rarer while food pulls a hungry eye).
- New: `gfc.test.ts` (31 tests).

### Not checked
- In the browser: nothing (the page is the other half of step C).
- `habits.test.ts`'s "wears thin" (20 s limit) and `ninth.test.ts`'s jack (40 s) take 18 s and 28 s alone at 973d16d too, and time out when the whole suite runs on a busy machine; they pass alone.
