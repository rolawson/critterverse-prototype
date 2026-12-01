## GF: step B, the rules (loud, the gong, foraging; Rob, 11/29)

### Loud: one rule for loud things (`core/louds.ts` data, `core/loud.ts` the rule)

- Each loud thing carries `{reach, close, strength}`. Distance is by `apart`, from the thing's rim (`rimOf`).
- Within `close`: the sound's fright lands, and a sleeper wakes.
- Within `reach`: the eye-catch (`pet.heard`, fading at the squeak's half-life) and, awake, the perk (tiredness eases), both scaled by nearness, 1 at the thing to 0 at the edge. A sleeper beyond `close` sleeps on.
- Every hearer gets used to each source (`usedTo` and `getUsedTo`), as the mind's one rule says. TF damps the eye-catch as it damps every look.
- Nothing makes a critter come.

| Sound | reach | close | Extras |
|---|---|---|---|
| The doll's squeak | 80 | 20 | its comfort (loneliness and upset), scaled by nearness |
| The jack's pop, heard by the others | 60 | 15 | none; the one popping it keeps the jack's own rows, once |
| The gong | 160 | 15 | fright 0.3, tiredness up to −0.05 |

### The gong

- A thing, kind and class `gong`, in the Hearth only, at `GONG_SPOT` (210, 131). Its footprint is `WHIMSY_HALF.gong` round.
- It is out of `whimsySolids`. `WHIMSY.gong` is kept only as an alias for the mock-up, and the page should drop it.
- Heavy: not grabbable. The Move button sends `{type:'moveGong', x, z}`. It lands only where `floorFits` passes: clear floor, no solid and no other floor thing within its radius. Otherwise nothing moves.
- Ringing it:
  - `{type:'ring', id?}` rings it, by you;
  - a critter hitting it rings it too, with boredom −0.1 (`GONG_FUN`) for the one hitting;
  - a second ring within 3 s (`againSec`) adds nothing (`rangAt` on the object, saved).
- Events: `{type:'rang', tick, id, by}` (by is `'you'` or the critter's id), and `{type:'gongMoved', tick, id, x, z}`.
- An old Hearth save gets the gong as an added thing.

### The shuffle bugs forage

- When the mound is whole, the store is under `storeMost` and a bug sees no food, `FORAGE.chance` (0.8) of its wanders head for a random spot over one of the Garden's beds. The spot is clamped to its range of 100 from the mound.
- `FORAGE.overripeOnPlant`: an overripe tomato still hanging counts as food up high. A bug climbs to it and carries it down, picking it off its plant. Ripe and unripe ones it leaves.
- This was needed because the mound's beds are 104 or more away and the bugs' sight is 32. Without it they carried nothing, before or after.

Measured (the Hearth left alone, 12 newborns, 60 minutes, per 20 minutes):

| | Before (step A) | After |
|---|---|---|
| Meals carried home | 0.03 (a seed head) | 1.39 |
| Fruit taken | 0 | 1.25 (0.97 overripe, 0.25 ripe fallen, 0.03 unripe fallen) |
| Seeds and blooms | 0.06 | 0.08 seeds, no blooms |
| Bread | 0 | 0.06 |
| Tomatoes that ripened | 5.0 | 4.5 |
| Eggs | 0 | 0 |

They don't strip the beds, and no eggs come yet (the store rarely reaches `layAt` 4).

### Two step-A fixes

- **Critters inside the fountain.** `standSpot` now keeps a critter its body's gap outside a thing's footprint. Walking keeps off footprints (`keepOffThings`). At the end of every tick `keepOutOfThings` puts back any critter found inside one, so a newborn, a load or a carry can't leave one there.
- **The fishbowl's stump on the ball.** `bowlFits` (`floorFits`) refuses a spot where a present floor thing without a footprint lies within the stump's radius. It refuses; it doesn't nudge.

### Balance (`npm run measure -- balance …`, 30 newborns, 20 minutes; deaths)

| Run | Step A, alone | Step B, alone | Step A, light touch | Step B, light touch |
|---|---|---|---|---|
| hearth | 1 (hunger) | 0 | 0 | 0 |
| hearth pair | 0 | 0 | 0 | 0 |
| full room (balance) | 0 | 0 | 0 | 0 |
| full pair | 0 | 0 | 0 | 0 |
| roam | 0 | 0 | 0 | 0 |
| roam pair | 0 | 0 | 0 | 0 |

The flat room's balance holds: no run lost or gained a death, though the squeak no longer reaches across the room. (The script heads the `hearth pair` and `roam pair` runs "full room", as it did in step A.)

### Tests changed (on purpose)

- caution, eleventh, habits, thirteenth: the squeak tests put the doll by the critter (`dollBy` in testkit), since the squeak no longer reaches across the room.
- twocritters C1a: both critters are kept upset (0.7) so they swat. The room-wide squeak was what used to set them off.
- New: `gfb.test.ts` (16 tests).

### The fountain drink at half (Rob, 11/29: "halve the fountain number")
A drink from the fountain eases hunger `FOUNTAIN_FILL_TIMES` (0.5) of a drink of water's `waterFill`; its calm, soothing, tiredness and cold are as before (`core/world.ts`). At 9d21cda, deaths left alone / with a light touch: Hearth 0 / 1 (tired), Hearth pair 0 / 3 (2 hungry, 1 lonely), full room 0 / 0, full pair 0 / 0, roam 0 / 0, roam pair 0 / 0. It barely moved them: critters drink there about 1.2 times a minute (each easing hunger about 0.07 in play), and eat the tomatoes and bugs they find. The next lever, if Rob wants hunger to bite: no fill at all. His other play notes on v36 are answered in `research/gf-step-c.md` (step C).
