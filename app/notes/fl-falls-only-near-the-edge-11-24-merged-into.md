## FL: falls only near the edge (11/24, merged into main 11/24)

Rob, 11/23: players' critters die too fast, worst while being taught; "before we do falls". Falls off the high shelf were what killed taught critters.

**What changed (save version unchanged; old saves load and get the new pulls; numbers in `genome.ts`, `world`):**

- **A fall only by an edge:** within `edgeNear` of an end of the high shelf or the platform, at the chances there were (1% a second, 6 times that busy). Elsewhere up there, never. It goes over the end it is by. The ladder slips as before (no end to it, so no edge).
- **It senses the edge** (a new brain input, `at edge`) and the scare is short: up to `edgeFearMax` in all, quiet, all given back once it steps away, gets down or falls (`pet.edgeScare`), so it can't pile up.
- **Stepping back:** up high, by an edge, `leave` means step back (it was shut up there). An inborn pull to it, 0.9. A word for `leave` does it too.
- **The lesson sticks to that place:** two new inputs, `on floating platform` and `on high shelf` (the ladder is the shelf's). A fall's punishment (`chem.fallLesson`) reaches only those. It still cries out and frowns. Before, it taught every height, and the floor it landed on.
- **The bed** lets a quarter of a fall land (within `bedCatch` of its middle, not in your hand). The pouf can join in `landOn`.
- **The high shelf is 26 wide** (was 20), as long as the wall and the platform beside it allow. A shelf the player put against the wall comes in on load. The platform stays 28: it climbs onto the middle and never came near its ends.
- **Hungry, it comes down** (an inborn pull, 0.6; not in HQ's design). See below.

**Staying high, worked out first (HQ's point 5).** Up there boredom falls 0.03 a second and nothing calls it down (-0.6 against coming down), so staying outpaid falls 2 to 9 times. With no falls in the middle, staying costs nothing at all: left alone, time up high went from 6% to 15%, and they starved up there (7.6 of 30 dead by 20 minutes; 5.9 before, on TU alone). So hunger now calls it down. What is left: while taught it's up high 60% of the time (41% before), and one stayed 37 minutes. Why that one stayed wasn't checked (an earlier version of this note said it was hand-fed there: a guess).

**Measured** (full room, harm dial 75%, Rob's effect numbers, same seeds 1 to 300; before is main dad897a, with TP in; `node scripts/fl.ts`). The stand-in player teaches twelve words nonstop and cares 25 s after a feeling goes low.

| | before | FL |
|---|---|---|
| Taught nonstop: half are dead at | 15.6 min | **29.7 min** |
| ... dead by 10 / 20 / 40 min, of 30 | 0.6 / 24.2 / 28.8 | 0 / 5.2 / 20.2 |
| ... falls a critter (high shelf, platform, ladder) | 9.1 | 3.2 over twice the life |
| ... up high / near an edge, of its life | 41% / 17% | 60% / 6% |
| Alone: half are dead at | just over 40 min | 39.2 min |
| ... dead by 10 / 20 / 40 min, of 30 (Rob's target: 2 to 6 by 20) | 1.9 / 5.2 / 14.2 | 1.3 / **5.5** / 15.5 |
| ... falls a critter | 2.7 | 0.5 |
| ... up high | 6.5% | 5.4% |
| Six words, a critter on its own, n = 100 | 599 of 600, 6.6 s median (push 7.6, jump 7.7, come 12.9) | 599 of 600, 6.4 s (push 9.8, jump 5.4, come 13.7) |

Alone, FL changes nothing worth the name: they starve, as before. Taught, what kills now is soreness (11.7 of 30 in 40 minutes, 21.9 before) and boredom (8.5, 6.9 before). Soreness has no natural healing: that is the soothing pass.

**Defaults for Rob to check:**

| Number | Default |
|---|---|
| `edgeNear`, how near an end counts as the edge | 4 steps |
| `edgeClear`, how much further it steps back | 1.5 |
| `edgeScarePerSec`, `edgeFearMax`, `edgeEasePerSec` | 0.05 a second, to 0.25, then 0.1 a second back |
| Pull to step back at an edge | 0.9 |
| Pull to come down when hungry (0.4 left 6.3 of 30 dead alone) | 0.6 |
| `bedFallShare`, how much of a fall lands on the bed; `bedCatch` | a quarter; 8 steps |
| The high shelf's width | 26 (20) |
| Fall chance near the edge | as it was: 1% a second, 6 times busy |
| The ladder | slips as it did, anywhere on it |

**Rules I chose where HQ's design was open:** the scare teaches nothing (quiet, as a stranger's is); a fall's lesson leaves out the thing it was looking at; the fall chance itself is not cut.

**Not seen, or shaky:** the fall and the bed are tested in the sim, not watched on screen; the longer shelf was looked at in the running game (the page in grayscale and a red-green simulation too, without the shelf in frame). Nothing new is drawn. A pair is measured under CN.
