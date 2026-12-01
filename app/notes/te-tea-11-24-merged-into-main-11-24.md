## TE: tea (11/24, merged into main 11/24)

Rob, 11/23: "hot water can be made into very medicinal tea". His calls: a leaf, fruit or flower dropped on hot water is used up with the water and makes tea; the best remedy for soreness; leaves are pulled off the plant, up to 3; plant parts and tea go in the ice box; cold tea soothes soreness a little less but upset and boredom more.

**Try it (4 minutes):** stand the urn by the lit torch until it steams. Tap the plant (leafy or bigger), then the leaf over it: a leaf comes off beside the pot. Drag it onto the urn: dark tea with leaves floating in it. Put it in the ice box, on, for cold tea (frost).

| What | HQ's default |
|---|---|
| Who pulls | you, by the plant's picture buttons (a leaf; the flower while it's out). The critter can't, but it can pick parts up, eat them, throw them, and make tea by putting one down at the hot urn |
| Leaves | once the plant is leafy; up to 3 off it at a time (one kept in the ice box counts); one used up grows back in 2 minutes (`leafGrowsSec` 120); the plant shows a gap for each |
| The flower | one at a time; picked, the plant is spent (it buds again as after fruiting) and any fruit on it falls. Eaten, it is the plant's flower: medicine while low, bitter while well, and the slow cure |
| A leaf eaten raw | hunger −0.05, no cure |
| Leaf and picked flower | don't go bad and have no temperature |
| Hot water | the urn past the hot line (steam), a part put down within 6 steps on the same level (`teaRange`). Every drink left becomes tea. All three parts make the same tea; an overripe fruit makes none |
| Tea, hot or tepid, a drink | soreness −0.6, upset −0.1, boredom −0.05, hunger and fear as water; mends a low state half way (as hot soup); starts the slow cure |
| Cold tea | soreness −0.45, upset −0.2, boredom −0.15; it doesn't refresh as cold water does, and hot tea doesn't tire it as hot water does |
| Once it's tea | the fountain adds nothing, it doesn't water the plant, it stays tea until drunk or spilled |

- **The best remedy:** one drink of hot tea (−0.6) beats everything else in one go, with Rob's own numbers too: cold tea 0.45, the flower while low 0.3, hot soup 0.25.
- **To the critter:** three new sights (leaf, picked flower, tea), each with its own word.
- **Saves:** still version 20. The new things come into a saved room, away on the plant (12 rooms of 1 and 2 critters saved by HC's build loaded and ran on). An older build can't read a save made since.
- **Code:** `things/tea.ts`; `waterByWarmth` in `things/affordance.ts`; the buttons are `iceboxItemSpots` in `render/overlays.ts`; art in `render/garden.ts`. Tests: `te.test.ts` (16).
- **Measured:** 600 newborns alone, 20 minutes: 108 die, 5.40 of 30, each one the same as with FD (6.05 at HC). With nobody to pull a leaf nothing changes. The dashboard's 30: 7 alone, 0 with a light touch (5 and 0 at HC; 30 is few). Not measured: how often a critter makes tea by itself.
- **Checked:** the full tests, the build, the dashboard's tests. In the running game: two leaves and the flower pulled by their buttons, its plum falling, a leaf dragged onto the steaming urn, the log rows. A sheet of every look in color, grayscale and a red-green simulation: tea is darker, with pale leaves floating in it; steam and frost as on water. Not seen: the phone.
