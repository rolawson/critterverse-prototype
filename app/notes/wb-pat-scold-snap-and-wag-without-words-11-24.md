## WB: Pat, Scold, Snap and Wag without words (11/24)

Rob, 11/24: "can you mockup ways Snap, Wag, Pat, and Scold might look with clearer icons and without words". Three rounds of mockups (his grades for the old ones: Pat B, Scold A-, Snap C, Wag D; no lightning for a scold), then "Build with Scold B".

| Button | Drawing | What it says |
|---|---|---|
| Pat | a hand stroking a heart | |
| Scold | a stop hand with an exclamation mark beside it | |
| Snap | a paw and a sparkle | "come to this": a Snap that works is the call "come" (a plain tap is "look at this", so not an eye) |
| Wag | the same paw with a bar through it | "don't touch this": the lesson is on touching it, not on looking (so not a crossed eye) |

- **In the room** (`drawPill`, `overlays.ts`): 36 by 36 page pixels each, a 28 pixel drawing and no word (66 by 28 before). A tap counts within 44 by 44. Blue round Pat and Snap, orange round Scold and Wag, as before, and never the color alone.
- **Everywhere else** they show (the Actions tray, the hint, the log, "How it chose") the same drawings, from `icons.ts`. In the tray they are 38 pixels with no word. The names are kept for screen readers.
- The sentences under Aa still say "press Pat".
- **Checked:** the drawings at 20 to 90 pixels, and the buttons in gray and under deutan and protan simulation; in the running game at 375 by 812, Pat, Scold and Snap tapped and answered. Wag's button was seen in place; its tap is held by `gestures.test.ts`. Not seen on a real phone.
