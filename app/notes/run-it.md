## Run it

```bash
npm run dev
```

Run that inside `app/`, then open http://localhost:5173. First time only, run `npm install` before it.

- `npm test` runs 611 tests (the core's, the naturalist's and the mic's; 27 of them for two critters, `twocritters.test.ts`, 14 for the look genes, `look.test.ts`, 18 for levels, `levels.test.ts`, 20 for H2a, `h2a.test.ts`, and 22 for H2b, `h2b.test.ts`).
- `npm run measure` reprints every number in this note (needs Node 23.6 or newer). `npm run measure -- ninth`, `-- comfort`, `-- teach`, `-- tenth`, `-- hand`, `-- eleventh` or `-- twelfth` runs just one section (`-- twelfth alone`, `-- twelfth teach` or `-- twelfth naming` runs one part of it). `npm run measure -- c1` measures two critters (about 4 minutes; not part of the full run). `npm run measure -- r1` measures the levels (about 30 s; not part of the full run either). `npm run measure -- h2` measures the bread box, the fountain, teaching and harshness (about a minute; not part of the full run). `npm run measure -- h2b` measures the plant's fruit, fever, "no" for overripe fruit, "sick", the urn's warmth, teaching and harshness (about 3 minutes; not part of the full run).
- `npm run measure -- balance hearth --brief` (or `roam`, `full`, add `pair`) prints one line for that room: deaths left alone and with a light touch, with the cause counts, and writes nothing. `-- balance all --brief` runs the six rooms (hearth, hearth pair, full, full pair, roam, roam pair) and prints a six-row table (it takes long). Add `--write` to a brief run of the full room to also write `status/balance-measured.json`. Without `--brief` the run is the full report as before.
- `npm run build` makes a static copy in `dist/` that works from any folder.
- Add `?seed=7` to the address to get the same newborn every time. Without it the pet is saved in the browser and comes back when you reload.
