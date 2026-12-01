## GF: the cauldron's fire burns on its own; water and air douse it; the torch on its stone; the can holds six (Rob, 11/29)

Rob: "torch: ... it should light the fire under the cauldron, and that fire should go out over time. the fire can be doused by water or air. that would be the natural way to do this right? if so, build that." And: "double the water can's capacity."

### What was built (`src/core`; tests in `gfc.test.ts`)
- **The fire** (`things/fire.ts`): a lit torch coming within `heat.lightsWithin` (12) lights the cauldron's fire, as it lights a candle (once, as it comes close: put out with the torch still there, it stays out until the torch goes and comes back). Lit, it burns `heat.cauldronBurnSec` (new, 600 s, half a 20-minute day) and goes out; a lit torch kept near keeps it full. `fireLeft(s, o)`: 0 out, 1 fresh, falling evenly. Saved as `burnsOutAt` (a tick) on the cauldron; a save with the cauldron lit and no `burnsOutAt` gets a full fire (`load.ts`). A new Hearth starts with the fire lit and full (`lit: true` on its room thing, `sim.ts`). The pot's own warmth is as before: it heats while lit, cools slowly after.
- **Douse**: a pour on the cauldron puts its own fire out (`living/can.ts`), not the torch. The turning fan within its wind's reach (`world.fanBlowRange`, `fan.ts` `fanBlowsOn`) blows it out, and it can't be lit under the wind. The `fire` event has `why?: 'burnt out' | 'doused' | 'blown out'` for the cauldron going out (no new event type).
- **The torch** (`hearth.ts` `TORCH_STONE` = `STONES[0]`, `torchSpot()`): on top of the front-right standing stone, about (240, 158), a wall spot 22 high (the stone's height). The iron post is gone from the fire ring's solid shape. `TORCH_POST` stays exported only because `mock3d/layout.ts` and `mock3d/hearth.ts` still draw the post (not this builder's files); `OLD_TORCH_POSTS` (45 and 115 degrees, r 11) is where an old save's torch moves from. `torchPostSpot` and `OLD_TORCH_POST_AT` are gone.
- **What the lit torch reaches there** (only while Rob has lit it; it starts out): its heat (`torchRange` 55) reached the cauldron, the soup, the fan, the goldfish and the gong at the post; at the stone it reaches the lamp, the platform, the jambox, the houseplant and the Garden basket. Its light (`torchLightRange` 32, the sleep share) and plant light (`LIGHTS.lampWithin` 30) reached the cauldron and soup at the post, and reach nothing at the stone. Neither spot reaches the bed, so its sleep in the dark is unchanged.
- **The can** holds `GARDEN_THINGS.can.pours` 6 (was 3).
- **Watering** (the coordinator's add, 11/29): a pour within `WETNESS.wetsWithin` of the Hearth's houseplant waters it as the urn does (`s.plant.wateredUntil`, `world.plantWaterSec`). The `poured` event has `watered` (optional in the type, always sent): the ids of what took water, the beds' planted spots and the houseplant. `wet` is `watered` not being empty. Nothing takes root in a pot yet (`canRoot`); a pour at a pot reaches a planted thing standing there by distance, and a potted dayflower takes no water (it keeps without).
- **Two step C fixes found on the way**: the urn at (92, 262) stood 10.4 from the fountain's rim, past `fountainFillRange` (10), and never filled: now (90, 260) (and (92, 262) joins `OLD_URN_SPOTS`). The basket's "6 out" tests said under 6: now 6 at most.
- **NOTES.md itself**: at b1566e2 this file was 459 MB, the step C balance table pasted between every character. Rebuilt: the file before it, with the table once, where it belongs.

### Balance (`npm run measure -- balance …`, 30 newborns, 20 minutes; deaths left alone / with a light touch)

| Run | Step C (ec4fa61) | The fire burning down |
|---|---|---|
| hearth | 1 (lonely) / 0 | 0 / 0 |
| hearth pair | 1 (lonely) / 1 (lonely) | 1 (lonely) / 1 (lonely) |
| full room (balance) | 0 / 0 | 0 / 0 |
| full pair | 0 / 1 (tired) | 0 / 1 (tired) |
| roam | 0 / 1 (tired) | 0 / 1 (tired) |
| roam pair | 0 / 0 | 0 / 0 |

No hungry deaths anywhere; hungry is never low (above 0.7). Only the Hearth starts with the fire lit, so only its rows could move: the one lonely death left alone in the Hearth is gone, the pair's stay. Nothing was tuned. `status/balance-measured.json` was put back as it was (the full room's run is unchanged, 0 / 0).

### Tests changed (on purpose)
- gf, heat, hh, wl: the cauldron's fire burns on when the torch goes (it went out with it); a pour douses the cauldron, not the torch; the torch is lit and carried to the cauldron to light it; wl's cooling pot and save tests put the fire out first, as a pour would.
- gfc, gf, ga-plants: the can's six pours. gfc: the torch on its stone (was the post at 90, already failing at 115). gfc's ball test puts the fire out first: with the pot lit, the hot soup kept the hungry eye from the ball for the whole 90 s.
- hh: the torch's height and wall spot are the stone's; the cauldron lifted off the ring stays lit, burning down.
- balance: `heat.cauldronBurnSec` is a time, not a feeling.

### Open for Rob
- ~~Lifted off the fire ring, the pot keeps its fire.~~ Rob, 11/29: "Yes, put it out". Where there is a fire ring (a solid that holds the cauldron), the pot's fire goes out as it leaves the ring (`why: 'lifted off'`, a wisp of smoke on the page), and off the ring a lit torch can't light it (`things/fire.ts` `onItsFire`; test in `gfc.test.ts`). Balance unchanged (nobody in the measure moves the pot): Hearth 0/0, Hearth pair 1/1 (lonely), full room 0/0.
- A critter never carries the torch (only nudges it), so in practice Rob carries it to the cauldron.
- The new Hearth's pot starts tepid with its fire lit, and is hot in about 30 s.
