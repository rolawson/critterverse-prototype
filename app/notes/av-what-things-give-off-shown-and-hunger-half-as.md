## AV: what things give off, shown, and hunger half as fast (Rob, 11/27: "Yes, go")

Rob, after playing 3D on the Vercel copy: the "ambient visuals" help him "understand the range of influence a particular object has", and the fan's cool air, the doll's squeak and the fountain's sound were missing. And "critters dying is likely due to hunger, which may simply rise too fast".

**What each thing shows**, to the rules' own distance and only while the rules apply it (`givesOffAll` in `core/reach.ts`; `givesOff` keeps RS's three kinds for its old callers; nothing in the sim reads either). One shape per sense, never colour alone:

| Thing | Sense | Shape | Range (steps) |
|---|---|---|---|
| Jambox, playing | sound (music) | waves and notes, as before | as far as it sees in the dark |
| Fountain | sound (water) | low soft waves, no notes | `fountainSoundRange` 30 (its lull, also 30, is for sleeping by it) |
| Doll | sound (squeak) | one burst of three waves, 1.2 s after a squeak | to the farther wall: every living critter hears a squeak |
| Lava lamp, candle, torch, lit | light | four-point sparkles | `lampLightRange` 35, `candleLightRange` 30, `torchLightRange` 32 |
| Candle, torch, lit; cauldron hot; bed always | warmth | rising chevrons | `candleRange` 20, `torchRange` 55, `cauldronRange` 25, `bedRange` 8 |
| Fan bot on or flying; ice box on; cauldron chilled | cold | six-armed snowflakes drifting out and down | `fanRange` 45, `iceboxChillRange` 15, `cauldronRange` 25 |
| Fan bot on or flying | wind | streaks with a curl at the end | `fanBlowRange` 10 (where it blows out a flame) |
| Full soup, overripe fruit | smell | curls, as before | 25 (the picture's own: smell has no range in the sim) |

Built by a critter-builder agent (Opus, medium effort, about 157k tokens) from a narrow brief; the fountain's waves were made larger and stronger after the browser check (at room distance they vanished). New tests: `core/reach-av.test.ts` (9). In 3D each sheet is sized to the thing's longest range.

**Quieter, after Rob's look (11/27):** "a little too busy all the time. they should be more subtle. very translucent, with fading animations. seeing the fountain's constant soundwaves all the time is distracting." Left alone, a thing's marks now only breathe: a soft swell every 9 s (shown for 3.6 s, sine squared, at most 0.26 strong), then nothing, each thing on its own clock (`breathOf` in `view/render/reach.ts`). A tap, or the thing starting, shows its reach plainly (0.8) for 3 s, then it eases back. The squeak's burst is at 0.6. Checked in the Browser pane: at rest the room is quiet, a breath is barely there, a tap on the fountain shows its whole reach.

**Hunger**: `"Build-up|hunger": 0.002` in `app/effects.json` (the dashboard edit mode's own key; the gene's 0.004 is untouched, so the tests that pin it stand). At the 75% dial, nothing to its worst in about 11 minutes, not 5.5. Measured, 30 newborns, 20 minutes, left alone (a light touch in brackets):

| | Before | After |
|---|---|---|
| Flat room, one | 9 died, median 15.2 min (0) | 2 died, median 18.8 min (0) |
| Roaming room, one | 6 died, median 9.5 min (0) | 1 died, median 15.5 min (0) |
| Roaming room, a pair | 8 died, median 11 min (1) | 8 died, median 15.5 min (0) |

A pair left alone still dies of hunger, later: two share one room's food. That is a food-supply question (the bread box, the plant's fruit), not the build-up; Rob's call.

**Checked** in the Browser pane at phone size: the play corner (fan's wind and cold, a squeak wave, the jambox, the lamp), the bed corner (fountain's waves, the candle's sparkles and warmth), the kitchen in the red-green view (ice box snowflakes, soup curls), no console errors. **Not seen**: the cauldron hot or chilled, the overripe fruit, the bed's small warmth, the squeak's whole burst, a real phone. Full `npm test`: 1030 of 1032, the usual two timeouts (`ninth`, `habits`) pass alone.

**Three more reach keys (Rob, 11/27: "Yes, add them")**, by a critter-sweeper agent (Sonnet, medium, about 115k tokens): `rangeOf(kind, what, given)` and `rangeKey` in `core/overrides.ts` (`nearRangeOf` now wraps it, keys unchanged). `Fan bot|wind|range` (how far it blows out a flame: `things/fan.ts`, `givesOffAll`, the fan's description), `Fountain|lull|range` (how far it lulls to sleep: the fountain's `lulls` sense, `balance.ts`), `Soup|smell|range` and `Fruit|smell|range` (how far the smell is drawn; picture-only, the sim has no smell range). Rows in `effect-rows.ts`, so `/__effects` lists them and a save keeps them within 0 to 230. Tests: `core/reach-keys.test.ts` (4). **Not yet on the dashboard page**: the page puts an edit field only where `status/looks.mjs` attaches one (a `sense` on an effect line, as for the fountain's and jambox's `nearby` range, or a stat like Light in By thing), so these three have no field yet; they can be set in `app/effects.json`.

**The three fields on the dashboard (Rob, 11/27: "Yes, add fields")**, by a critter-builder agent (Opus, medium, about 133k tokens): in By thing, after Light, with the same plain bar on one shared distance scale (the largest of light, lull, wind and smell; the light's bars don't change): the fountain's "Lulls to sleep" (30), the fan bot's "Blows out a flame" (10, on and flying), the full soup's and the overripe fruit's "Smell drawn" (25, its tooltip says it is only how far the picture draws it). `status/looks.mjs` gives each look `lull_range`, `wind_range`, `smell_range` and a `*_sense` edit control; in edit mode the number becomes the existing `senseEditor`, as the Temperature tab does. The bar stays at the game's number while the value is stepped, and `build.mjs` shows game values (it doesn't load overrides); the saved value shows in the edit control. Checked in the Browser pane on the worktree's dev server: the fountain's and the fan's fields in edit mode, phone width (no sideways scroll) and grayscale; nothing saved. **At the merge:** the hosted dashboard page needs `dashboard/page-doc.json` rebuilt and set at `files/index.html` (status/README.md, step 4 of "At the end of every build pass").
