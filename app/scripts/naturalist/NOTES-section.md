<!-- Drafted 2026-11-19 by the naturalist session, for the main session to merge into app/NOTES.md. Nothing in NOTES.md was edited. -->

## The naturalist (first version, 11/19)

A language model that sits **beside** the pet. It reads the pet's event log and writes short field notes on what the pet learned and why. It changes nothing in the pet: the brain still has no language model in it.

**Run it**

```bash
npm run naturalist -- --seed 4 --dry-run
```

That plays a four-minute scripted session (teach "apple", "eat", "ball" and its name, hand-feed it, scold it once), prints the timeline, and prints the exact prompt. It calls nothing.

- `--via claude` writes real notes with the `claude` command-line tool on the Claude Code login. No API key is used.
- With `ANTHROPIC_API_KEY` set and no `--dry-run`, it calls the API instead (billed to that key; needs `npm i -D @anthropic-ai/sdk` first, which is not installed).
- `--events log.json` reads a log from a file instead of playing a session. `--save-events log.json` writes one.
- `--model NAME` picks the model. The default is the small one. `--out notes.md` saves the notes with the timeline under them.

**How it works, in plain words**

1. **Digest** (plain code, `src/naturalist/digest.ts`). About 400 raw events become about 100 lines a person can read: word heard and the pet's guess, pat or scold and what the pet was in the middle of, word learned, ate, fed itself without being told, fell ill, cried out. Ticks become clock times. Same events in, same lines out.
2. **Notes** (the model, prompt in `src/naturalist/prompt.ts`). The model gets the timeline and must quote a timeline line under every claim. It is told to claim only what the log shows.
3. **Receipt check** (plain code again). Every quoted line is looked up in the timeline. A quote that is not there is listed, and so is any paragraph with no quote under it.

**What the first real run showed** (seed 4, small model, saved in `scripts/naturalist/example-notes.md`)

- All 13 quoted lines were real.
- The model missed the one odd thing in the session: the pat that taught "eat" landed while the pet was biting the ball. It wrote "nothing odd" with no quote, and the check flagged that paragraph.
- So the receipts can be trusted and the reading of them cannot yet. The check proves a quote exists. It does not prove the quote supports the claim.

**Not done**

- No "export log" button in the browser, so a real play session cannot be fed in yet. The `--events` path is tested only on a log the script saved itself.
- The API path has never been run (no paid call was made, and the SDK is not installed).
- The log does not record what the player pointed at, tapped or called. The notes are told not to guess. Adding those to the log would need a change in the core.
- Only one seed and one small model tried. Not tried: a larger model, a session where the pet falls ill, or one with feelings words.

**Tests:** 18 for the digest, the log reader, the receipt check and the prompt (`src/naturalist/digest.test.ts`), run by `npm test` with the rest. They use a hand-written log, so retuning the brain does not move them. The files live in `src/naturalist/` and not `scripts/` because `npm test` only looks in `src/`.
