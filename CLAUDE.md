# Critterverse (codename Critters)

The game's title is **Critterverse**. **Critters** is the codename; existing notes and the app still use it (Rob, 11/20). Don't rename existing files or the app unless Rob asks.

- World bible (the source of truth for the world: continent, biomes, isles, names; Rob, 11/28): `WORLD.md`.
- Design brief: `DESIGN.md`. Build notes and measurements: `app/notes/README.md`, an index of one file per pass (read only the file you need). Run and test from `app/` (`npm run dev`, `npm test`, `npm run measure`).
- Nothing is deployed, published or paid for without Rob's go.
- Rob writes design notes in SideNotes, in the Critters folder. `/crittersync` (a user skill in `~/.claude/skills/crittersync`) shows what changed there since the last check and how each change compares with the game. It reads no other folder and changes nothing.

## Delegate the build (Rob, 11/27)

"From here on, make sure to delegate to agents with different models/efforts as needed", and "are you properly answering my questions before developing?" So, in every session here:

1. **Answer his notes first.** Every question and note gets an answer before any building, and building waits for his go.
2. **Split before you build.** Before a build that edits more than two files, write the split, one line per part: the part, the agent, its model and effort, and a rough token count. Do this in the same message that asks for his go, or before the first edit once you have it.
3. **Hand out what isn't judgment.** This chat keeps design calls, rules changes that one mind has to hold, the briefs and the checking. Everything else goes to the project agents (`.claude/agents/`), whose model and effort are fixed in their files:
   - `critter-sweeper` (Sonnet, medium): tests after a rules change, numbers and layout tables, the same edit across many call sites, renames.
   - `critter-builder` (Opus, medium): a feature from a clear brief in its own files, such as a drawing, a 3D shape or a panel.
   - `critter-lookup` (Haiku, low): read-only lookups.
   Parts that share files go to one agent. Briefs stay narrow: the files, the exact list, and what done looks like.
4. **Check their work** in this chat before calling it done.
5. **Keep the cost down (Rob, 11/30: "cut the fat").** HT used about 4M tokens against a 2.1M estimate, mostly from every builder re-reading the same big files. So:
   - Estimate a build as the number of builders times about 300k for Opus and 200k for Sonnet, plus about 250k for this chat.
   - Give each builder a brief of about 5k tokens: the spots, the functions to use and the line ranges to read. Builders read the notes index and their pass's file, never the old notes whole, and only line ranges of big source files.
   - One builder per slice for its rules and page together, unless the slice is big, and one builder at a time, so tests and balance runs don't time out on a busy Mac.
   - Check cheaply. While working: only the tests for the files touched. Once at the end of a pass: the whole `npm test` and `npm run measure -- balance all --brief`. In the browser: at most three small screenshots, the rest read through `window.critters3d`.
   - No red-green or grey checks (Rob, 11/30). The design rule still holds: nothing told apart by colour alone.

A hook (`.claude/hooks/delegate-reminder.sh`, run on every message Rob sends) repeats rules 1 to 3 to the model, so they hold however long the chat gets.

## Phone copies: republish after every merge into main

Standing go from Rob (11/22): after every merge into `main` that Claude does, republish the phone copy as the last step, without asking. Build in `app/` (`npm run build`), then Artifact-publish `app/dist/index.html` plus its `assets/` files to the existing private link, setting the previous build's asset paths to `null`. Steps, the link and the quirks are in the memory note `phone-build-artifact`. Say in one line that it went up. This covers only that private link and the Vercel copy below: GitHub, Pages and anything else public still need Rob's go. Skip it if the build or tests fail, and say so.

**Rob's sound choices first (pass SQ, 11/29).** What he sets in the Sound fold (quieter, less often, off) is kept in the database of the link he set it on: the phone link and the 3D link each have their own (the 3D link since 11/29, v34). Before building the copies, read both: ArtifactData `get` on each link, `collection` `sound`, `doc_id` `tweaks`, with `out_dir`. Take the one with the newer `at`. If that `at` is newer than `tweaksUpdated` in `app/sounds.json`, run `node scripts/apply-sound-tweaks.ts <that file>` in `app/` (it prints what changed), commit only `app/sounds.json` on `main` (`SQ: Rob's sound choices from the game, set <updatedAt>`), and build from that. Nothing there, or nothing newer: build as it is.

**The Vercel copy too** (standing go from Rob, 11/24: "Yes, keep it current"). It's the one where the mic works: [a private test copy], behind the Vercel login. After the same merges, deploy the same build there as a **preview** and point that address at it; steps in the memory note `phone-mic-plan`. Never `--prod`: that address is public. Afterwards check, signed out, that the page and its script both redirect to the Vercel login; if either doesn't, say so at once. Say in one line that it went up.

**The 3D test link** (standing go from Rob, 11/27: "Yes, every time"). The 3D prototype (pass 3D) has its own private link, [private link]. After a 3D slice is built and checked, publish `app/dist/3d.html` there without asking (steps in the memory note `three-d-prototype`) and say in one line that it went up. This covers only that private link.

## The harm dial

On a phone, Rob sets it in the game's own Harm dial fold, for that browser. When he names a number for the shared dial ("set the shared dial to 60", or "apply the dial" with a number), follow "Set the shared dial" in `status/README.md`. Only on his word, never on a timer.

## Keep the status current

`status/status.json` is the source of truth for the requirements note in Obsidian and the dashboard. **At the end of every build pass, before the last commit, update it and follow the steps in `status/README.md`.** A git hook rebuilds the Obsidian note from `main` each time a branch moves. The dashboard needs the upload step in that README, and a Stop hook holds the session that moved `main` until it's done.

**The roadmap (Rob, 11/23).** Add a pass to `roadmap` in `status/status.json` when it's planned, name its `branch` when work starts, and begin its build commits with its id and a colon (`BT: ...`) or list them in its `commits`. Never type where it's merged: git says that. It's the only roadmap; don't start another. **Ruthless prioritization (Rob, 11/26):** its to-do items are always in one priority order, first is next, with no "can wait" or "after X"; reviewing the roadmap is never an item; things done at the same time are one item. Rules in `status/README.md`.

**Rob's roadmap order (RC, 11/27).** As the first step of every session in this project, read the dashboard's saved roadmap order: ArtifactData `get`, the `dashboardUrl` in `status/status.json`, `collection` `data`, `doc_id` `roadmap-order`. If there is one, apply it as "Apply Rob's roadmap order" in `status/README.md` says, without asking (his tap on the dashboard is the go), and tell him in one line. If there is none, say nothing. A session without the Artifact tools skips this.
