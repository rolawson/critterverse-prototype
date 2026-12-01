## CN: Caution (11/24, merged into main 11/24)

Rob, 11/24: critters act more on what scares them and loop on the ladder. "Adrenaline + Wariness perhaps can be a single 'thing', Caution. When active, represent symbolically in the sore/scared feeling bars."

**What it does** (`caution.ts`; numbers in `genome.ts`, `caution`; it changes no feeling and no learning, and uses no random numbers while off):

- **Starts** when scared or sore jumps (0.12 within about a second), when a push takes either over its low line (0.7), or at a fall of any size. A high level, or a slow drift, never starts it.
- **What from:** the thing it acted on in the last 3 s; the jack, doll or jambox that startled it; the shelf or platform it fell from or came down from.
- **First 6 s, the jolt:** it moves away, a bit faster (1.25 times). Carrying the thing, it puts it down. Up high, it steps back from the edge and doesn't take the ladder. Asleep, nothing.
- **Then to 20 s in all, wary, fading:** it looks at it less, acts on it less, keeps back, and is less likely to climb back up.
- **Climbing down** from the shelf or platform starts the wary part only. It doesn't wear thin with use. Shown on the scared bar.
- **Ends early:** a need at 0.7 or more that the thing eases wins; a pat ends it; the thing leaving the room ends it. Being asked by word beats it. Repeats wear thin, by the mind's own rule.
- **The mark** (`view/cautionmark.ts`): Rob's yield sign with "!", ink only. Solid in the jolt, outlined while wary. On the small bars, the long bars and the popover, for the feeling that rose. Read aloud: "cautious, 12 seconds left". Nothing drains.
- **Saves:** still version 20. `pet.caution` and its helpers are filled in on load (off) and checked; an older build can't read a save made since.

**Measured** (full room, harm dial 75%, Rob's effect numbers, same seeds; before is FL with main dad897a in). The ladder and same-thing rows ran on the final code; the rest on the first CN commit, which plays the same (the 300 alone, rerun on the final code, came out identical). The dashboard's 30 newborns show 9 dead alone at 20 minutes (3 before): 30 is few, and the 300 say 5.0.

| | before | CN |
|---|---|---|
| 2nd to 8th act after a hurt or scare is on that thing (100 newborns, 15 min) | 33.7% (by chance 16.6%), n 224 | **0.9%** (14.2%), n 170 |
| ... near it, looking at it | 56%, 32% | 9%, 10% |
| Back up the ladder within 10 s / 20 s of coming down | 52.6% / 59.7%, n 350 | **9.8%** / 23.5%, n 183 |
| Taught nonstop (300): half are dead at | 29.7 min | 30.0 min |
| ... dead by 10 / 20 / 40 min, of 30 | 0 / 5.2 / 20.2 | 0 / 5.3 / 20.5 |
| ... falls a critter; up high | 3.2; 60% | 2.8; 59% |
| Alone (300): dead by 10 / 20 / 40 min, of 30 | 1.3 / 5.5 / 15.5 | 0.9 / 5.0 / 13.9 |
| ... falls a critter; up high | 0.55; 5.4% | 0.35; 3.4% |
| Six words (100) | 599 of 600, 6.4 s median (mean 9.4) | 600 of 600, 6.4 s (9.1) |
| Pairs (60): died, of 120; falls; within 30 steps | 49; 70; 46% | 43; 37; 42% |
| One critter, candle kept lit (40): died; burns in 10 min | 11; 3.75 | 5; 3.81 |
| "No" learned from three scoldings (40 seeds) | 40 | 38 |

Time with it on: 6.8% alone (the jolt 1.3%), 9.8% in a pair, 14.1% beside a candle kept lit (HQ's line was about 15%). Starts in 10 minutes alone: 2.6 (climb-down from the shelf 1.1, doll 0.7, jack 0.6, climb-down from the platform 0.2, fall 0.1).

**It is stronger than HQ's aim.** The aim was no more than chance (17%); it comes to about 1%. `look` and `act` soften it. Left as is for Rob's look.

**For Rob to call:**

- **A Snap, a tap and a scolding raise neither scared nor sore today** (a scolding raises upset), so none of them starts it. Nothing was built for Snap. (A Wag starts it since WG.)
- **Small hurts don't start it:** most are about 0.08. Alone, sore starts it only at a fall or a lit flame. `painJolt` is the number.

| Number (`genome.ts`, `caution`) | Default |
|---|---|
| `fearJolt`, `painJolt`: the jump that starts it | 0.12, 0.12 |
| `crossJolt`: the push that counts when it crosses its low line | 0.02 |
| `fleeSec`, `lastsSec`: the jolt, and all of it (0: off) | 6 s, 20 s |
| `flee`, `walk`: pull to move away, walking speed | 1, 1.25 times |
| `look`, `act`, `back`: less looking, less acting, keeping back | 0.5, 0.8, 0.3 |
| `near`: how near it keeps back from | 25 steps |
| `blameSec`: how long after acting on a thing it gets the blame | 3 s |
| `least`: worn thinner than this, it doesn't start | 0.25 |

**Tests changed:** seeds in `h2b.test.ts` and `crywords.test.ts`, and the jack test in `ninth.test.ts` reads 40 seeds, all because play goes differently now. New: `caution.test.ts` (21), `cautionmark.test.ts`.

**Checked:** the mark in the running game at phone and desktop size, solid and outlined, on the small bars, with the low orange bar and without, in color, grayscale and a red-green simulation; the long bars on the phone, solid. **Not seen:** the popover's mark, a real iPhone, and a fall, a bed landing or the moving away itself on screen (tested in the sim).
