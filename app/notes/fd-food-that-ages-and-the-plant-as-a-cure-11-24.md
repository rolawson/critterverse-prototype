## FD: food that ages, and the plant as a cure (11/24, merged into main 11/24)

Rob, 11/23: "cold bread stays fresher longer before going bad"; "fruit and flower from the plant are superfoods that heal all ailments over time, regardless of their temp. cold fruit stays fresher longer before going overripe"; "hot bread makes critters more happy".

**Try it (3 minutes):** leave a loaf out; after 10 minutes it sinks and cracks, with crumbs round it. Put the next one in the ice box and switch it on: it stays fresh. Frost shows on a loaf while it's cold.

| What | Was | Now (HQ's default) |
|---|---|---|
| Bread going stale | never | after 10 minutes out of the box (`breadStaleSec` 600) |
| A cold loaf (frost on it) | no difference | ages a quarter as fast (`breadColdAges` 0.25) |
| A loaf in the ice box, on | no difference | doesn't age, as a plum doesn't |
| A bite of stale bread | | fills three quarters as much as a fresh one (`breadStaleShare`), eases nothing else, at any warmth; no sickness, no upset; it stays until eaten and still counts as the one loaf out |
| Hot bread, a bite | upset −0.02, boredom −0.03 more | upset −0.06, boredom −0.08 more (`hotBreadCalm`, `hotBreadFun`; HC hadn't done it) |
| A ripe fruit or a flower | only filled; the flower cured only while low | for 60 s after: every feeling −0.002 a second (no lower than 0.3), each low state 0.5% a second nearer its end, a fever passes twice as fast. Quiet. The flower's own cure while low is on top, and it's still bitter while well |
| An overripe fruit | a fever | a fever, no cure |

- **Cold fruit** already kept: the ice box, on, stops its clock (H3). A fruit carries no temperature of its own, so nothing else makes one cold.
- **To the critter** stale bread is still 'food' (no new class), so it can't learn "no" for it.
- **Saves:** still version 20. A loaf's age and the slow cure are filled in on load. The hot bread numbers have new names, so a saved critter gets the new ones.
- **Code:** `things/bread.ts` (`tickBread`, `staleLoaf`), `things/plant.ts` (`tickPlantCure`), `things/affordance.ts` (`staleBite`), `fever.ts`. Tests: `fd.test.ts` (11).
- **Measured** (600 newborns alone, 20 minutes, the same seeds, Rob's numbers and the dial): 108 die, 5.40 of 30 (121, 6.05 before; 108 with bread never going stale). 339 loaves went stale; of 2,664 bites 346 were stale.
- **Tried first and dropped:** stale at 5 minutes, a stale bite 0.1: 157 of 600 died (7.85 of 30). A stale loaf that fills little still keeps the box from giving a fresh one.
- **Checked:** the full tests, the build and the dashboard's tests; the loaf fresh, cold, hot and stale in the running game and on a sheet, in color, grayscale and a red-green simulation (sunken, cracked, crumbs; frost; steam).
