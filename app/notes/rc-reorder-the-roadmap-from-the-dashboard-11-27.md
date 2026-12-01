## RC: reorder the roadmap from the dashboard (11/27)

Rob, 11/26: controls in the dashboard to refine the roadmap, item 1; "Yes, don't wait" for the dial branch.

### Try it (2 minutes, on the phone)
On the dashboard, Building it, Roadmap: tap ↓ on Affinity, ✕ on any item, then "Put back". The boxed line says your order is saved and the next Critters session puts it on main. "Back to the roadmap's order" undoes everything.

### What was built
- ↑ ↓ ✕ on each item still to build (`status/dashboard/index.html`). A tap redraws at once and saves one shared row, `data/roadmap-order`, one write at a time, newest wins. Dropped items show under "Dropped" with "Put back", which returns one to where it was in the roadmap.
- `status/apply-order.mjs` puts a saved row into `status.json`: only the items still to build move, into the places they held; items added since he saved keep their place after the one they follow; a dropped one moves to `roadmapDropped` (notes kept) with a line in `outOfScope`.
- CLAUDE.md: every session in the project reads the row first and applies it (status/README.md, "Apply Rob's roadmap order"), then deletes it pinned to the version it read, so a move made meanwhile isn't lost.
- `status/dashboard/preview.html` keeps the row in the browser (`?store=clear`, `?fail=1`, `?nodb=1`).

### Checked
- `node --test status/apply-order.test.mjs`: moves, items added since, drops, bad rows, the command, and that the page's `arrange()` is the same as the script's.
- In the preview: a move, a drop, put back, undo; seven quick taps end with the screen and the saved row alike; a refused save snaps back with "Couldn't save that…"; no saving at all says so. Light, dark with the deutan simulation, and gray at 375 px: no sideways scroll, buttons 34 px, the next three marked by a rule and a heading, not color.

### Not checked
- On the hosted dashboard: the `roadmap_order` dataset record is made when RC goes on main (a store `set` of `datasets/roadmap_order` with `source: {kind: "store", path: "data/roadmap-order"}`), and whether the hosted page refreshes the saved row live after a save (the page keeps showing his order either way).
- A session actually applying a row from the start of a new chat.
