## TP: taps, Snaps and grabbing by distance; not competing (11/24)

Rob, 11/24: "critters still walk directly up to any object I merely tap". TU had left a lone critter's tap as it was and only nudged the tuned one, and its tests counted the other critter. His rules: a tap is significantly weaker than a Snap; a grab (tap and hold) causes no looking at all; both work by distance; neither works out of line of sight; neither works every time unless it's really close; fewer critters doing the same thing at once, food most of all.

**What changed** (numbers in `genome.ts`; save version still 20, `brain.drawn` filled in on load):

| What | Was | Now |
|---|---|---|
| A tap | always seen, full pull | a roll (`gesture.ts` `rollGesture`): it goes 45% within 12 steps, falling in a line to 5% at the edge of its sight (`tapGoNear/Far`); else it looks for about 3 s, 95% to 20% (`tapSeeNear/Far`), else it takes no notice. Behind its back, 0.6 of that (`tapBehind`) |
| A Snap | always comes | it comes 100% within 12 steps, to 15% at the edge of its sight (`snapComeNear/Far`); else a look, down to 50%. Heard, so facing doesn't matter |
| Out of its sight, or asleep | Snap woke it | neither does anything, and the Snap and Wag buttons don't show |
| Sight | a set share of the room | the same, and the lights move it out, so a gesture as far off works better with them on |
| The same gesture again within about 2 s | a new one | the same one, not rolled again; pressing Snap over and over tries again about every 2 s. One already coming isn't put off by another |
| Pressing 0.4 s or more without moving | a tap | a grab: nothing is tapped (`GRAB_MS` in `main.ts`). A press beside a thing is a tap when the finger lifts |
| A thing in your hand | its moving and being held up drew the eye | no critter sees it, or your hand carrying it, or it being set down (`unnoticedInHand`). Say its name, or an action word while it sees you holding it, and it does. A Snap for it stands while you carry it; a tap is taken back |
| A word with a tap | | as before, in full (`spokenTo`), whether or not it noticed the tap, so naming is untouched |
| What the other critter has (`crowd.ts`) | no difference | pulls 0.5 less on its eye and is 0.4 less worth touching (`takenEye`, `takenDo`), for the one further from it. Not for `SHARED` things (fountain, lamp, jambox, hand, critter, torch, cauldron, platform, fan, plant), not when told; in full at 0.3 of its worst feeling, gone by 0.7 (`takenCalm`, `takenDesperate`), so a hungry one competes. When one sets off, the other, walking to the same thing from further off, thinks again |

**Measured** (Rob's effect numbers and the 75% dial; main 24b90c3 against this; walks up within 10 s, the tap sent with your hand as on screen):

| | nothing | tap, main | tap, now | Snap, main | Snap, now |
|---|---|---|---|---|---|
| One critter, 15 to 25 steps off: goes to within 12 | 60% | 98% | 69% | 100% | 95% |
| ... 30 to 60 | 51% | 99% | 51% | 100% | 84% |
| ... 70 to 110 | 10% | 96% | 30% | 98% | 32% |
| Two critters, 15 to 25 | 53% | 88% | 73% | 100% | 97% |
| ... 30 to 60 | 51% | 87% | 53% | 99% | 84% |
| ... 70 to 110 | 28% | 65% | 19% | 99% | 45% |
| Out of its sight | 1% | 2% | 3% | 3% | 2% |

"Nothing" is how often it wanders there anyway, on main (40 to 170 tries a cell, so a cell is good to 5 to 15 points). Out of its sight is the lone critter.

| | main | now |
|---|---|---|
| Carried to and fro in view: eyes on it or your hand (one critter; two) | 88%; 61% | 0.1%; 0.1% |
| ... looked at within 5 s of being set down | 100%; 99% | 16%; 18% (8% and 22% with nothing carried) |
| Two, left alone 15 min, 24 pairs: at the same thing, of the time both are busy | 16.5% | 5.8% |
| ... with things dropped between them | 25.8% | 9.1% |
| ... doing the same to it | 2.7%; 3.1% | 0.8%; 1.2% |
| Both at the same food, times in 15 min | 18.0; 10.8 | 9.6; 9.0 |
| Two, left alone 20 min, 300 pairs: died | 209 of 600 | 191 of 600 (not a real difference) |
| Name "ball" (alone; with a second) | 5.7 s; 5.7 s | 5.7 s; 5.7 s |
| Teach "push" (alone; with a second), n = 150 | 11.5 s, 8 failed; 11.9 s, 7 failed | 11.5 s, 8 failed; 12.9 s, 5 failed |
| Hungry newborn, bread 60 steps off, eats within 20 s: nothing; tap; Snap | 35%; 72%; 56% | 35%; 40%; 48% |
| A newborn left alone 20 min, 6 seeds | | exactly the same, to the last random number |

**Shaky, or for Rob:**

- **Tapping bread no longer feeds it** (72% to 40% within 20 s; Snap 48%). Handing it over works every time.
- A Snap that isn't answered shows nothing on screen.
- "Out of line of sight" is the game's sight: distance (and lights, and being up high). Nothing blocks a view, and what's behind it isn't out of sight, only easier to miss when tapped.
- Yielding at 0.8 and 0.6 with no easing for hunger cut contests to 6.5 but 238 of 600 died (209 on main), so it was softened.
- Not built: each critter's own pace and curiosity. Both still start with the same genes.
- Tests changed on purpose: pointing draws the eye less than Snap (`sim`); more seeds or another (`wl`, `health`; the rates are in the tests); the critter kept off the urn (`te`); a save split in two parts (`cloud`: the save passed 150,000 characters).
