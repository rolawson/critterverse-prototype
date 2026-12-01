## RR: the roaming room, slice 1 (Rob, 11/27: "the most important thing to me is getting to an actual roaming 3D world")

Not merged: on `claude/roaming-room`, cut from `claude/3d-prototype`. The plan, the floor plan and what is left: `research/3d-prototype.md`, "What the roaming room's first slice decided".

- **Depth in the rules** (`core/place.ts`, and helpers at the top of `core/room.ts`). A thing, a critter's body and a caution's source can have a `z` (0 at the back wall, growing toward the front), `homeZ` beside `homeX`, and the state a `structureZ` beside `structure`. All optional, and only a room with `depth` in its `RoomDef` ever writes them (`setDepth` writes nothing elsewhere). The rule: ask `apart(a, b)`, never `Math.abs(a.x - b.x)`; at no depth they are the same number to the last bit. Signed "which side" tests, `facing`, rolls, throws, nudges and shoves stay along the room.
- **Signatures that changed.** `standSpot` returns a `Spot`; `walkToward(s, me, x, z?)`; `inSight`, `inEarshot`, `farness`, `gestureChances`, `rollGesture`, `quietForSleep`, `whyNoSleep`, `lulledAt`, `sleepLine` and `thingNearHand` take a `Spot` (or still a number, for a place along the room: `asSpot`); `soothedAt` a `Spot`; `warmthAt` and `airAt` a last `z`; `moveThing`, `holdByHand` and `movePiece` a last `z`; the `move`, `hold`, `piece` and `hand` commands an optional `z`; `newObject` and `newborn` a last `z`; `groundAt(s, x, z)`; `underWindow(room, x, z)` and the new `windowAt`. New in caution: `sourceSpot` (was `sourceX`) and `fleeFrom`; `awayFrom` is kept.
- **The room** is `ROOMS.roam` (`RoomName` is now `'classic' | 'full' | 'roam'`): 180 by 120, `matZ`, `structureZ`, `sideWindows`, `petZ`, and a `z` on every thing. `LocalSimClient(seedOrSave, room = 'full')` starts and resets in the room it is given; the flat page passes none.
- **Saves.** No new version. A save of a room with no depth is refused if anything in it has a `z`; a roaming save needs each `z` inside the floor and a `structureZ`. Old saves load as they did.
- **The 3D page** (`view3d/room3d.ts`, `view3d/main.ts`): no lanes; `Z()` maps the rules' depth; the high shelf stands on legs when it is out from the wall; the camera's `pan` is a spot; `floorAt` puts the finger's line on the floor for a drag; `surfaces()` gives the lines a dragged thing can go up on. Its save is `critters.3d.roam.save`.

**Checked.** `rr.test.ts` (28): the helper is exact at no depth; the full and classic rooms never get a depth however they are played with, nor in a save; the floor plan's distances (bed beyond the jambox's range and inside the candle's glow and the fountain's lull, soup inside the cauldron's fill range, doll far from the candle, lamp far from the bed, bed away from a window, plant under one); walking is a straight line to the exact spot; a live run of 120 s stays inside the walls and really moves in depth; putting down, holding, shelves; saves round-trip and bad depths are refused; sight is a round; the ladder. The flat game: every test that was there passes unchanged, and `npm run measure -- balance` gives the same numbers as before the change.

**Not measured.** The balance in the roaming room: nothing in `measure.ts` runs it yet.

### RR: after Rob's ten minutes in it (11/27: "The roaming room DOES feel like roaming.")

His nine notes and what each became: `research/3d-prototype.md`, "After Rob's ten minutes in the roaming room". Not merged; on `claude/roaming-room`.

- **The room** (`ROOMS.roam`): both windows are 18 wide (back `[72, 90]`, left end wall `z: [75, 93]`). The cauldron is at depth 8 and the soup at (137, 13): at depth 14 a torch on the wall spot above it could never light it (`lightsWithin` is 12).
- **`goesWith(s, o)`** in `core/reach.ts`: what a carried thing would do something with if put down near enough now, each with the sim's own distance (`{ id, range, does }`). Nothing in the sim reads it. Urn and fountain, urn and plant, empty bowl and cauldron, a lit torch and an unlit candle or the cauldron, a tea part and a brewable urn; both ways round. Left out on purpose: the doll and the bed (`dollMeetsBed`), which pays once and isn't one of the four `does`.
- **Carrying** (`view3d/main.ts`, `landFor`): the landing spot is worked out on every move from the finger's line, shifted by where on the thing it was taken. A top it can go up on first (the line through its top's rectangle; a wall spot only for the torch, and only while the back wall faces the camera), else the floor inside the walls; with the finger past a wall it is drawn up the wall and falls straight down from there. Food over a critter and a thing over the ice box are judged by where the thing is drawn. `room.landing` draws the mark; `Surface3D` has `half`, `foot` and `wall`.
- **Rings and links** (`view3d/room3d.ts`, `showTogether`): a thin blue ring of `range` round each `goesWith` thing while carrying, thick with a second ring inside when the landing spot is in it (and on the same level, except for lighting, which the rules judge by distance alone); a row of dots for each pair in `togethers`, not for the thing in the hand.
- **Move button**: `handles()` includes the floating platform. A tap on a piece or the platform opens Move (`aria-label="Move it"`); then a drag anywhere moves it both ways by as much as the finger moves, `piece` with `x` and `z` (the platform: `hold`, then `move` on release); the pill `#movepill` shows while it is armed. A plain drag on a piece slides the floor.
- **Ice box and plant buttons**: `view3d/items3d.ts`, one button per thing in the ice box (`icebox`, `put: false`) and the plant's pull button, placed by `placeTaps`.
- **For checking**: with `?at=` or `?deep=` the camera now stays put after a carry too (`held`).

**Checked.** `rr.test.ts` is 37 (one for the cauldron, ten for `goesWith`). In the browser pane at phone size, with made-up finger events: a lit torch carried to the cauldron (thin ring, then thick and double inside it; the cauldron lit and the bowl refilled when put down), up the wall and onto a wall spot (the mark round the ring), bread into the ice box and out again by its button, the stoop moved both ways with Move and the pill showing; the same in grayscale and red-green; the windows from the front and the end.

**Not checked.** A real finger on a phone. The plant's pull button (a new game has no leaves yet). Feeding by carrying after the change. The link's twinkle moving (the hidden pane draws about once a second).

**Seen, not changed (rules).** Moving the stoop leaves what stood on it behind, as in the flat game (only shelves take things along). Things and critters still pass through each other and the stoop.

### RR: the rules lane (11/27, after Rob tried the page fixes: "Tried it, go on")

What was decided and measured: `research/3d-prototype.md`, "What the roaming room's rules lane decided". Not merged; on `claude/roaming-room`.

- **Only in a room with depth.** `npm run measure -- balance` prints what it did (left alone 9/30, median 15.2 min); the flat game's tests pass.
- **`FOOTPRINTS`** (`world.ts`): which things are solid and how big. The bed and the trampoline also have a `top`: `groundAt` (`room.ts`) returns it, so `pet.up` and `heightOf` put a critter and a thing on top. `stoopAt` is the old stoop-only ground.
- **`steer` / `inTheWay`** (`movement.ts`): walking round, from `walkToward`. `pet.round` is the side it chose, optional, tolerant of old saves. `standSpot` stands at a solid thing's edge plus `STAND_GAP`, capped at reach.
- **`rollOverFloor`** (`movement.ts`): a rolling thing both ways (`vz`), walls, mat edges, footprints. `rolling(o)` and `stopRolling(o)` (`room.ts`) are how to ask and stop; don't test `vx` alone in new code.
- **The flick**: `move` takes `vx`, `vz`; `flickOf` in `movement.ts` caps at `FLICK_MAX`, only `ROLLS` kinds; `movedBy = BY_YOU` so `landed` pays nobody. The page (`view3d/main.ts`): `Grab.trail`, `flickOf`, `FLICK_WINDOW_MS` 100, `FLICK_LEAST` 12.
- **The page** (`room3d.ts`): in a depth room a critter on the floor is drawn at `pet.up` (`stepUp`, eased with a small hop).
- **`npm run measure -- balance roam`**: the balance measure in the roaming room; prints, writes nothing. Left alone 6/30 died (median 9.5 min), a light touch 0/30. Before this change: 5/30.
- **`window.critters3d`** (dev server only, `view3d/main.ts`): `state()`, `sent`, `send(command)`, `at(id, critter?)`. The Browser pane, hidden, runs the game but only draws when a screenshot is taken: take one before reading `at`.
- Full `npm test`: 1021 of 1023; `ninth.test.ts` and `habits.test.ts` timed out with the machine busy and pass alone (30/30).

### RR: two fixes after Rob tried version 13 (11/27)

- "the doll goes right through the bed": two causes. The page's `spread` (`room3d.ts`) steps two things at one spot apart for looks, which pushed the doll off the back of the bed; a thing on a stand-on is left where the rules have it now (`standOnUnder` in `room.ts`). And the bed's top was an oval, so its corners were floor; its top is a rectangle now (`box` in `FOOTPRINTS`; walked round, it is still an oval). A thing on the bed is drawn on the mattress (`MATTRESS_OVER`); a critter still sinks in a little.
- "when I select the text box, the console extends its height way up (even on mac)": the picture was kept short for a phone keyboard in any narrow window. Now only on a touch screen (`(pointer: coarse)`, `fitTyping` in `view3d/main.ts`). Checked at 800 wide with a mouse: the picture keeps its height. Not re-checked on a phone.
- Is 3D at parity with the flat game? No: `research/3d-prototype.md`, "Is 3D at parity (11/27)".

### RR part 4: parity with the flat game (11/27: "plan the parity work, delegate as needed, and execute")

What was decided, checked and left: `research/3d-prototype.md`, "What the parity work decided". Not merged; on `claude/roaming-room`.

- **The shell** (`view3d/shell3d.ts`): what `main.ts` gives the parts. A new part is a file with a `mount(shell)`, called at the end of `start()` in `main.ts`. Parts don't reach into `main.ts`.
- **The parts**: `talk3d.ts` (+ `.css`), `critter3d-fold.ts` (+ `.css`), `records3d.ts` (+ `.css`). Each copies the rules it needs from the flat `style.css`, scoped under its own block (`#lane-critter`, `#lane-records`), so the two fold looks can't fight.
- **The side panel**: `#side`, `.maincol`, `body.sideopen`, `#more` in `three.css` and `3d.html`. `body > *` rules became `.maincol > *`.
- `main.ts`'s talk section is now only `sayToPet` and `fitTyping`; the rest is in `talk3d.ts`. `shell.setPaused` stops the jambox's tune too.
- Start over uses the browser's own confirm box, as the flat game does: in the Browser pane, set `window.confirm = () => true` first.
- `npm run measure -- balance roam pair`: a second newborn beside each; prints, writes nothing.
- Full `npm test`: 1021 of 1023; `ninth.test.ts` and `habits.test.ts` time out with the machine busy and pass alone (30/30).
