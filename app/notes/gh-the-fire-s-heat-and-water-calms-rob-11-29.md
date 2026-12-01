## GH: the fire's heat, and water calms (Rob, 11/29, after playing GF)

Rob: "being near the fire should increase hot. I should be able to adjust that in the dashboard", and "pouring water on critter should decrease scared and upset. I should be able to adjust that in the dashboard".

### The fire's heat
- **Before** (50dad29, the Hearth, a newborn standing still on the floor, every other flame out, the fire lit and full, the pot at its hottest, 60 s): 12 steps from the pot's middle, air 0.73, body 0.50 → 0.53, never hot; 15 steps, air 0.68, body 0.53, not hot; 20 steps, air 0.59, body 0.52, not hot. The air was hot enough: the body just can't follow it. It drifts toward the air at `bodyPerSec` 0.0005 a second at most, 0.03 a minute, and the faster warming by a warm thing (`warmPerSec`) stops at the middle (`warmUpTo`). So no `cauldronHeat` alone could make it hot in a minute.
- **The rule now** (`core/heat.ts`): the cauldron's heat follows its fire (`fireShare`): lit, `cauldronHeat` times 1 fresh down to `fireEmbers` (1/3) as embers, by `fireLeft` (`things/fire.ts`); out, none from the fire. The pot's leftover warmth gives `potWarmShare` (0.15) of it, the larger of the two counting (`cauldronHeatShare`), so the air near it drops to a seventh as the fire goes out and is back to the room's within minutes. A chilled pot still cools the air by all of its cold (HC). And by the lit fire a body warms `fireWarmsPerSec` (0.004) a second faster, at full where the fire's heat is `warmFull` or more, up to the air where it stands (`tickBodyHeat`, `fireWarmthAt`). Away from it, it cools back at the plain pace.
- **The default**: `cauldronHeat` 0.6 (was 0.45), `cauldronRange` 25 as it was. After, the same stand: 12 steps, air 0.81, body 0.76, hot at 37 s (hot strength 0.89); 13 steps, air 0.79, hot at 37 s; 15 steps, air 0.74, body 0.71, hot at 39 s (0.43); 20 steps, air 0.62, body 0.59, not hot; 25, the room's. With the fire half burnt down (5 minutes after lighting, no torch near), only 12 steps goes hot (at 51 s); as embers, nothing does. Lingering longer, it settles at the air (0.81 at 12 steps): Rob's table makes tired, upset, sore and scared climb about 1.2 times as fast there, nothing worse; wandering off, it is back in the band in about 5 minutes (the fan cools it faster).
- **Rob's numbers**: `Cauldron|heat|strength` and `Cauldron|heat|range` (the Temperature tab's "Cauldron, its fire" row, and the cauldron's lit look in By thing) are the fire's heat, and drive the faster warming too (no heat, no faster warming). The three new numbers are in the genome only (`heat.fireEmbers`, `heat.potWarmShare`, `heat.fireWarmsPerSec`).
- `world.ts`: the cauldron's card lines say its heat is its fire's, the embers' share, the faster warming, and the pot's leftover share.

### Water calms
- A pour of the full can on a critter, by you or by another critter, eases its fear and upset by as much as a pat eases each (`chem.patFearRelief` 0.15, `chem.patUpsetRelief` 0.04), besides cooling it as before (`living/can.ts` `pourCalm`, applied as a feeling eased: `applyDriveChanges`, no act compelled).
- Rob's numbers: `Watering can|poured on it|fear|nearby` and `...|distress|nearby` (overrides.ts `NEARBY.pouredOn`), any of the seven addable as for the other nearby effects. balance.ts lists it (counted rare: only when the can is poured on it), so effect-rows.ts and the save take its keys, and `status/looks.mjs` places it on the full can's look in By thing, "Poured on it", with its keys: a nearby effect's keys are shown on a kind the balance doesn't score (`savable`).

### Tests changed (on purpose)
- heat: a minute by the lit pot warms the body at the plain pace plus `fireWarmsPerSec`.
- overrides: the Temperature tab's cauldron test lights the fire (out, the pot at its hottest now gives only `potWarmShare`).
- wl: a minute after the fire is put out, the air at the pot is warmer than the room by no more than the pot's share (was over the room by 0.2).
- balance: `heat.fireEmbers`, `heat.potWarmShare`, `heat.fireWarmsPerSec` are temperature, not a feeling.
- New: `gh.test.ts` (7 tests).

### Balance
(`npm run measure -- balance …`, 30 newborns, 20 minutes; deaths left alone / with a light touch.)

| Run | The fire burning down (50dad29) | GH |
|---|---|---|
| hearth | 0 / 0 | 1 (lonely) / 1 (tired) |
| hearth pair | 1 (lonely) / 1 (lonely) | 1 (bored) / 0 |
| full room (balance) | 0 / 0 | 0 / 0 |
| full pair | 0 / 1 (tired) | 0 / 1 (tired) |
| roam | 0 / 1 (tired) | 0 / 1 (tired) |
| roam pair | 0 / 0 | 0 / 0 |

Only the Hearth starts with the fire lit, so only its rows could move. Still single deaths of the same kinds moving between seeds; none hungry, none sore. The measure doesn't print time spent hot, so it can't say whether the Hearth's one tired death with a light touch comes from the heat (hot speeds tiredness about 1.2 times lingering by the fire). Nothing was tuned. The full room's run is unchanged, 0 / 0, and `status/balance-measured.json` is GH's.

### The Temperature tab
- Its cauldron row is now "Cauldron, its fire" (`status/temperature.mjs`), and its note says how the fire's heat goes: all of it fresh, a third as embers over its 10 minutes, a critter by it warming faster, and only the pot's 15% once it is out.

### The Hearth and the Garden picture (the dashboard)
- Rob: "the dashboard still uses an old 2D image to visualize what objects exist ... perhaps just a second image that has the newer objects?" Under the old room ("The Room"), a second picture, "The Hearth and the Garden" (`pictures.json` id `hearth`), drawn by `status/pictures/draw-hearth.ts` from the 3D page's own scene (`view3d/room3d.ts` `buildRoom`) as a new Hearth game starts: an orthographic camera high in front, the tree's crown hidden and its branches and decks faded. 1440 × 1675, WebP, about 124 KB.
- One spot per kind present (the Garden's tomato plants once), from the 3D page's own tap targets projected into the picture; each kind is named under it on a tick, and the name and the spot open its card. All 29 kinds there have a card, so all are linked, those still on `ON_DASHBOARD_LATER` too (their `later` flag is kept in the data). Pointing at a name lights its spot.
- `status/looks.test.mjs`: one spot per kind present at a new Hearth's start, each box inside the picture with its tick over it; it says to rerun `render.mjs` when a pass adds a Hearth thing.
- The room picture now shows at its own shape (its old CSS stretched it about 44% taller); its spots are percentages and still line up.
