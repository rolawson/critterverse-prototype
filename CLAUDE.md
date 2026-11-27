# Critterverse (codename Critters)

The game's title is **Critterverse**. **Critters** is the codename; existing notes and the app still use it (Rob, 11/20). Don't rename existing files or the app unless Rob asks.

- Design brief: `DESIGN.md`. Build notes and measurements: `app/NOTES.md`. Run and test from `app/` (`npm run dev`, `npm test`, `npm run measure`).
- Nothing is deployed, published or paid for without Rob's go.
- Rob writes design notes in SideNotes, in the Critters folder. `/crittersync` (a user skill in `~/.claude/skills/crittersync`) shows what changed there since the last check and how each change compares with the game. It reads no other folder and changes nothing.

## Phone copies: republish after every merge into main

Standing go from Rob (11/22): after every merge into `main` that Claude does, republish the phone copy as the last step, without asking. Build in `app/` (`npm run build`), then Artifact-publish `app/dist/index.html` plus its `assets/` files to the existing private link, setting the previous build's asset paths to `null`. Steps, the link and the quirks are in the memory note `phone-build-artifact`. Say in one line that it went up. This covers only that private link and the Vercel copy below: GitHub, Pages and anything else public still need Rob's go. Skip it if the build or tests fail, and say so.

**The Vercel copy too** (standing go from Rob, 11/24: "Yes, keep it current"). It's the one where the mic works: [a private test copy], behind the Vercel login. After the same merges, deploy the same build there as a **preview** and point that address at it; steps in the memory note `phone-mic-plan`. Never `--prod`: that address is public. Afterwards check, signed out, that the page and its script both redirect to the Vercel login; if either doesn't, say so at once. Say in one line that it went up.

**The 3D test link** (standing go from Rob, 11/27: "Yes, every time"). The 3D prototype (pass 3D) has its own private link, [private link]. After a 3D slice is built and checked, publish `app/dist/3d.html` there without asking (steps in the memory note `three-d-prototype`) and say in one line that it went up. This covers only that private link.

## The harm dial

On a phone, Rob sets it in the game's own Harm dial fold, for that browser. When he names a number for the shared dial ("set the shared dial to 60", or "apply the dial" with a number), follow "Set the shared dial" in `status/README.md`. Only on his word, never on a timer.

## Keep the status current

`status/status.json` is the source of truth for the requirements note in Obsidian and the dashboard. **At the end of every build pass, before the last commit, update it and follow the steps in `status/README.md`.** A git hook rebuilds the Obsidian note from `main` each time a branch moves. The dashboard needs the upload step in that README, and a Stop hook holds the session that moved `main` until it's done.

**The roadmap (Rob, 11/23).** Add a pass to `roadmap` in `status/status.json` when it's planned, name its `branch` when work starts, and begin its build commits with its id and a colon (`BT: ...`) or list them in its `commits`. Never type where it's merged: git says that. It's the only roadmap; don't start another. **Ruthless prioritization (Rob, 11/26):** its to-do items are always in one priority order, first is next, with no "can wait" or "after X"; reviewing the roadmap is never an item; things done at the same time are one item. Rules in `status/README.md`.

**Rob's roadmap order (RC, 11/27).** As the first step of every session in this project, read the dashboard's saved roadmap order: ArtifactData `get`, the `dashboardUrl` in `status/status.json`, `collection` `data`, `doc_id` `roadmap-order`. If there is one, apply it as "Apply Rob's roadmap order" in `status/README.md` says, without asking (his tap on the dashboard is the go), and tell him in one line. If there is none, say nothing. A session without the Artifact tools skips this.
