## WG: Wag backs it off (11/24, merged into main 11/24)

Rob, 11/24: "wagging didn't seem to do much when i tapped the cauldron. the critters literally gathered as close to the cauldron as they could and kept touching it." Then "Yes, back away", and "Only the tuned one".

**What was wrong:** Wag worked, but weakly. It taught the tuned critter not to touch the thing, for that look of it only (the lit pot and the cold pot are two lessons). One Wag held touching back by 0.08, 0.04 a minute later, against 0.22 of noise in every choice. Nothing in it said "move off", and a Snap's "come" went on after it. Caution didn't help: a Wag raised neither scared nor sore.

**What it does now** (`toldOff` in `caution.ts`, `wagged` in `commands.ts`): the lesson is as it was. As well, a Wag starts a Caution about that thing, in the tuned critter only.

- **First 6 s:** it moves away, a bit faster, as after a jolt. Carrying the thing, it puts it down. It also keeps off things within 25 steps of it or on its far side, so it doesn't walk back past it.
- **Then to 40 s in all, wary, fading:** it looks at it and acts on it less and keeps back. By the thing, so the pot lit, cold or boiling is the same pot.
- **A Wag cancels** a Snap's "come" and any word still going with the thing.
- **No wearing thin.** Caution after a hurt does, by the mind's own rule; this is you telling it.
- **As before:** a need at 0.7 or more that the thing eases wins, being asked by word wins, a pat ends it, and asleep or out of its sight a Wag does nothing.
- **The mark:** the yield sign on the scared bar, though scared isn't raised. No feeling changes.
- **Saves:** no new field. `pet.caution` with neither `fear` nor `pain` is one from a Wag.

**Measured** (200 runs each, 1 minute, a newborn put 9 steps from the cauldron, the thing tapped first; before is the same code with `toldSec` 0; "near" is within 15 steps):

| | before | WG |
|---|---|---|
| One Wag: near it in the first 6 s | 45% | **5%** |
| ... in the first 15 s | 34% | 14% |
| ... how far off 5 s later | 27 steps | 59 steps |
| ... touches a minute | 0.40 | 0.28 |
| Six Wags, 10 s apart: near it, by quarter minute | 35, 14, 8, 9% | 9, 1, 0, 4% |
| ... touches a minute | 0.27 | 0.10 |
| Rob's save (hungry 0.64, soup 3 steps from the pot), one Wag: near in 6 s; 15 s | 41%; 49% | 19%; 41% |
| ... six Wags, by quarter minute | 48, 32, 21, 32% | 20, 13, 5, 27% |

Nothing done, the newborn touches the pot 0.49 times a minute; tapped and not wagged at, 0.75. The other critter is unchanged (it stays near 23 to 27% of the time), as Rob chose. In Rob's save it comes back for the soup beside the pot after the 6 s. 20 s or 40 s in all made almost no difference there. Six Wags hold "leave" back by 0.013 (touching by 0.22), so the lesson doesn't teach it to stay.

**For Rob to call:** 40 s (`genome.ts`, `caution.toldSec`; 0: off); the sign on the scared bar when it isn't scared.

**Checked:** in the running game at phone size, a newborn at the plant, Wag tapped: it walked off, "cautious, 40 seconds left" on the scared bar with the solid sign. **Not seen:** a real phone, and the outlined sign after a Wag (the same drawing as CN's). New tests: 8 in `caution.test.ts`. A critter that is never wagged at plays exactly as before.
