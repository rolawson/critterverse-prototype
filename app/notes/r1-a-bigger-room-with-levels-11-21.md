## R1: a bigger room with levels (11/21)

From `research/critters-temperature-time.md` (R1, RL1 to RL4). Branch `r1-levels`. `npm run measure -- r1` prints the levels numbers (about 30 s; not part of the full run). Save version 15. Rob's two open questions went on their defaults (he said go): one wider room (RL1), and Rob can drag the stoop, the ladder and the shelves (RL4).

### Try it (5 minutes)

1. `npm run dev` on a port that isn't your saved pet's, with `?seed=7`, and drag the strip under the room (or the floor) to its right end. Past the jambox there is a new stretch: a low wooden step (the stoop), a low shelf, a ladder leaning on a high shelf, and high on the wall two iron brackets with empty rings (the wall spots; H1's torch goes in one).
2. Drag the soup bowl up onto the high shelf and let go over its board. Wait: a hungry critter walks to the ladder, climbs it (about 2 s), walks along the shelf and eats. The log says "It ate the soup".
3. Drag the ladder away along the floor. It stands against the wall, a little shorter, plainly not reaching. A critter on the ladder as you take it falls ("It fell off the ladder!"): a small knock. A critter up on the shelf can only hop down now, which is a knock too.
4. Drag the candle up there with the ladder away: it can look at it, never touch it. Put the ladder back at the shelf's end and it can again.
5. Drag a shelf: what is on it goes along, a critter up there too. Drag the stoop under a thing or a critter: it stands a little higher.

### What was built

- **A place is a spot along the room and a level, everywhere in the sim.** A thing's `on` and a critter's `perch` say what it is on: the floor (-1), the floating platform (its id, as before), the high shelf (-2), the low shelf (-3), or, for a critter, the ladder (-4). `surfaceOf` turns any of them into one surface (a middle, a half-width, a height in room units), so the platform is one kind of high surface and the shelves are others: walking along the top, putting a thing down up there, a nudge never pushing it off, a ball rolling off the end, and a thing riding along when its surface is dragged all go through the same code. The stoop is part of the floor: on it a thing or a critter stands 2.5 higher, and that is all. Each critter keeps `up`, how high it stands (its level's height; on the ladder, how far it has climbed), which the page draws.
- **The structure is part of the room, not things** (`s.structure`; `ROOMS.full.structure` in `world.ts`). The brain has no new inputs: it doesn't see the ladder or a shelf, it sees what is on them, and walking and reaching go through them. To touch a thing on the high shelf it walks to the foot of the ladder, climbs it, walks along the shelf and acts; its action waits while it climbs, and it makes no new decision on the ladder. Its old input "on platform" now means "up high" (the platform, the high shelf or the ladder), so "descend" works up there too: down the ladder if it stands at the shelf, or a hop down if not.
- **Height matters (RL3).** Up on the high shelf (or the ladder) it sees the whole room and everything counts as near, exactly as on the platform; it is above the candle's glow; being up there eases boredom as the platform does (0.03 a second). It may fall off the high shelf by the platform's chance (1% a second, six times that while it jumps, pushes or hits), and slip off the ladder by the same 1% a second. Moving the ladder while it is on it makes it fall. **A fall from the ladder or the high shelf, or a hop down without the ladder, is a small knock: sore +0.1, scared +0.12** (the platform's fall stays as it was: sore +0.2, scared +0.25, upset +0.15). A thing on the high shelf is out of reach from the floor unless the ladder stands under it or within 4 of either end. A thing on the low shelf is in reach from the floor; the critter can't stand on the low shelf.
- **Rob drags the stoop, the ladder and the shelves (RL4)**: press one and drag it along the room (the pointer shows a grab hand over one). Things can be dropped on either shelf, as on the platform. The bed, the trampoline and the platform can't go up.
- **Saves.** Version 15 keeps the structure and each critter's `up` and `ladder`. A version 14 save (and every older one) loads with the structure where a new room has it and everything at its old place: on the floor, or on the platform's level. Nothing saved can stand on or under the new structure, which is all past the old wall. A save on the ladder or up on the high shelf loads and carries on identically (a test). A save in two places at once (on the ladder but not climbing, on the low shelf, on a shelf the room doesn't have) is refused.

### The room, and where each piece sits (defaults)

| | Along the room | Each side | Height |
|---|---|---|---|
| The full room | 0 to 340 (was 230; walls 5 in) | | |
| Wall spot 1 | 176, between the candle (167) and the jack (185): the torch can light the candle | | 30 |
| Wall spot 2 | 244, over the floor where H1's cauldron can go | | 30 |
| Stoop | 258 (248 to 268): H2's bread box can sit on it | 10 | 2.5 |
| Low shelf | 292 (283 to 301): H2's basket | 9 | 9 |
| Ladder | 309, 3 short of the high shelf's left end | 2 | its top 22 |
| High shelf | 322 (312 to 332) | 10 | 22 (the platform's top is 19.2) |

The floor at 230 to 248 and 270 to 283, and under the shelves, is free for the cauldron, the fountain and (H3) the ice box. The critter climbs at 11 a second (2 s up), and climbing tires it as walking the same distance does.

**What sight and the newcomer are reckoned on.** Three rules took a share of the room's width: how far it sees from the floor (`sightShare`, 0.5 each side), how far off the music still reaches it, and which side of the first a second critter arrives on. A wider room would have changed each by itself, so each is now a share of `livedSpan`, the room's width before R1 (230 in the full room, 100 in the classic). It sees exactly as far as it did.

### What I measured (`npm run measure -- r1`; full room, 30 newborns alone 10 minutes, death off)

| Up on the high shelf at the start | Touched it up there | Up the ladder, a minute | On the high shelf | On the ladder | Knocks, a minute |
|---|---|---|---|---|---|
| **The candle, the ladder moved away (done when: never)** | **0 of 30** (0 touches) | 0 | 0% | 0% | 0 |
| The lit candle, the ladder away | 0 of 30 | 0 | 0% | 0% | 0 |
| The candle, the ladder in place | 18 of 30 (46 touches; the first at a median 0.2 min) | 0.10 (18 of 30 ever) | 2.8% | 0.56% | 0.057 |
| The soup, the ladder in place | 23 of 30 (135; median 0.9 min) | 0.18 (23 of 30) | 5.4% | 1.32% | 0.080 |
| The ball, the ladder in place | 27 of 30 (34; median 0.2 min) | 0.10 (27 of 30) | 3.2% | 0.53% | 0.053 |
| Nothing up there (the room as it is) | | 0 | 0% | 0% | 0 |

It stands on the stoop 0.3% to 1.4% of the time, and spends 3.5% of its time past the old wall with nothing up there (up to 15% with the soup up high). So the ladder works for a newborn with no teaching: a thing up there is reached in most runs, often in the first minute. Nobody taught it to climb the ladder: it climbs because it wants the thing.

### Every number that moved

**The classic room (most tests, and the first sections of `npm run measure`) gives exactly the numbers it did**: the full measure's first 87 lines (left alone, pat and scold, repetitions, obedience, the five-minute session, health, feelings words, the eighth pass up to its old-save line, which is the full room) are identical before and after. The core tests changed only where expected: the save version (15), the full room's width (340), the right wall in one drag test (335), and one C1a swat test, which now allows for soreness climbing by itself in the tick of the swat (5e-5).

**The full room.** Everything in it that moved, moved because the room is wider and so each run takes a different course; nothing else in the rules changed for a room with nothing up high. To check that, I ran the same scripts on this branch with the full room set back to 230 and no structure: every output came out identical to before R1 (the full `npm run measure`, `-- balance`, `-- c1`, `thirteenth.ts` and `fifteenth.ts`). So the new code (levels, `up`, the ladder's rules, `livedSpan`) changes nothing by itself; only the extra floor does. With 340:

| | Before | After | Why |
|---|---|---|---|
| Teaching the first its 11 actions (P4, `-- c1`, alone) | 9.5 s, none failed | **9.5 s, none failed** (identical, every action) | Teaching happens in the old part of the room |
| Teaching 12 actions in the full room (ninth pass) | 12.7 s | 12.7 s (identical) | |
| The 12-word session, full room | 108.0 s, 27 of 30 right | 103.8 s, 27 of 30 | A different course |
| **A newborn left alone 20 minutes** (thirteenth section 1, and the balance measure) | **19 of 30 die** (hungry 3, scared 2, bored 7, tired 3, lonely 4) | **22 of 30** (hungry 2, scared 3, bored 7, tired 4, lonely 6) | Reported, not tuned. Within the run-to-run noise of 30 pets (about ±3): the same script's other left-alone runs moved both ways (`thirteenth.ts`: loneliness at 0.001 a second 14 to 11, at 0.0007 11 to 9, disappointment as upset 18 to 17, death after 6 minutes 16 to 18). It does wander into the bare new stretch about 3.5% of the time, where it sees fewer things and is further from the doll, the bed and the food, so a small real rise can't be ruled out. |
| Fed by hand 5 minutes, then alone 20 (thirteenth section 1) | 7 of 30 | 3 of 30 | The other way: noise |
| A newborn alone 10 minutes (twelfth pass) | 5 of 30 | 6 of 30 | As above |
| ... patted every 30 s; and with the soup refilled too | 9; 3 of 30 | 7; 1 of 30 | A different course |
| ... music put on at the start | 5 of 30 | 8 of 30 | A different course (all hungry) |
| Fell ill, alone 10 minutes (ninth, tenth, eleventh) | 27 of 30 | 29 of 30 | |
| The platform, alone 10 minutes: climbs a minute; time up there | 0.09; 2.0% | 0.07; 1.6% | Further from it on average |
| The platform with the ball, doll and soup up there: time up there; a stay | 2.8%; 17.3 s | 4.8%; 30.7 s | A different course; small numbers |
| The candle (ninth): touches a minute, never told, minutes 8 to 10 | 0.22 | 0.31 | Noise; "no candle" 0.09 to 0.06 (`fifteenth.ts`) |
| Two critters left alone 20 minutes (`-- c1`) | 41 of 60 die | 42 of 60 | |
| Two critters: mean loneliness at 20 min, alone; with a second | 0.55; 0.34 | 0.64; 0.49 | A different course |
| Everything else in the full room (attention shares, naming by eye, the jack, the doll, sleep) | | a few points either way | A different course |

**The balance score** (read from the code) moves for two feelings, because the knock is a new source, counted like the platform's fall, once a minute: scared 25 to 22 ("too hard"), and tiredness 16 to 15 ("too easy": the knock's fright wakes it a little, as every fright does). Sore stays at 6. The measured balance (`-- balance`) is the left-alone run above: 19 to 22 of 30. `status/balance-measured.json` and the pictures are not regenerated here (HQ does that after merging C1b and R1).

### Not done, or shaky

- **The platform's fall and the knock differ** (sore +0.2, scared +0.25 and upset +0.15, against +0.1 and +0.12). I left the platform's alone so its numbers don't move. Say if every fall should be one knock.
- **Sight and reach look along the room only.** A thing on the high shelf right above it counts as near; height doesn't add to distance. H1's heat "by distance and level" will need a real distance (`heightOf` and `pet.up` give the levels).
- **Up high it is "above the glow"** of every lit candle, even one on the shelf beside it (the platform had the same rule). H1's heat should replace this.
- Two critters on the high shelf (20 wide) overlap, as they do anywhere. On a phone, the name tag of a critter up on the high shelf can sit under the meter in the corner.
- A critter that hops down from the high shelf logs "It fell off the high shelf!" (the event says `from: 'high shelf'` for both).
- The ladder's slip chance is the platform's 1% a second; a climb takes about 2 s, so about 1 climb in 50 ends in a knock.
- Two small edits in C1b's files, to merge with care: `render/critter.ts` and `render/overlays.ts` each take the critter's height from `standPx(me)` (one line each), and in `main.ts` two log lines name the shelf and what it fell off.
- **Checked in the browser** (port 5185, a made-up save): the structure drawn at both widths; a critter climbing the ladder, stepping onto the shelf and eating the soup there; dragging the ladder away (a critter up there hopped down with a knock) and the high shelf (the critter, the candle and the bowl rode along); dropping the bowl onto the low shelf; 375 px wide; grayscale (each piece is told apart by its shape and height); no console errors. **Not checked:** the knock's yelp and frown up close, touch on a real phone, Rob's own saved pet.

### For H1 and H2

- **Wall spots** are `ROOMS.full.wallSpots` (176 and 244) at `WALL_SPOT_HEIGHT` (30): not in the save, not draggable, and nothing can be put there yet. H1 decides whether a thing on a wall spot gets its own level (a new surface id, as the shelves have) or a field; out of reach from the floor either way, so the torch is safe there. The first is between the candle and the jack, so "it lights a candle close by" works with the candle where it starts.
- **Heat by distance and level:** every thing's height is `heightOf(s, o)`, every critter's `pet.up`; along the room is `x`. The platform is 19.2 up, the high shelf 22, the low shelf 9, the stoop 2.5, the wall spots 30.
- **The basket on a shelf (H2):** a `move` command with `onto: LOW_SHELF` (or `HIGH_SHELF`) puts any thing that can go up on a shelf, and `canGoOnPlatform` says which can (a new kind can, unless it is furniture). On the low shelf the critter reaches it from the floor; on the high shelf only by the ladder.
- **A new thing that should be reachable only by climbing** goes on the high shelf; nothing new is needed for the critter to climb to it.

### After the review (11/21)

A read-only review of R1 found two ways ordinary play wrote a save the game then refused, and four smaller things. All fixed on main, each with a test; `npm test` 543.
- **Up high it picked up things it can't carry** (the soup, the lamp, the jambox, the plant, when on the high shelf or the platform with it). `canDo`'s up-high branch returned before the "can it be carried" check. Leaving the soup on the high shelf for a newborn wrote a refused save in 9 of 30 runs (lamp 3, jambox 3, plant 1; the platform had it before R1, 2 to 4 of 30). Now 0 of 30 for each: it never holds them.
- **It could fall asleep on the high shelf** (two critters: one drops the doll up there while the other walks over to sleep by it). It now never climbs the ladder to sleep, and a sleep that would start off the floor ends instead.
- **A safety net in the loader:** a save holding a thing that can't be carried, or asleep off the floor, is now put right (it lets go; it wakes) rather than refused.
- On the ladder, a decision now waits until it is off it, as this section says (a word or a pat used to start a new action mid-climb).
- Up high, music reaches it from the whole room again (it had become the old room's width).
- A critter that died on the ladder lies at its foot when the ladder moves, rather than floating.
- **On a phone, a quick swipe over the stoop, a shelf or the ladder scrolls the room**, as on the empty floor. To move a piece, hold it a moment (0.3 s) first. A mouse drags at once, as before.
- The levels numbers after the fixes (`-- r1`): unchanged but for the soup case (it can no longer carry the bowl off, so it spends 6.6% of the time up there, was 5.4%).
