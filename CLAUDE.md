# Critterverse (codename Critters)

The game's title is **Critterverse**. **Critters** is the codename; existing notes and the app still use it (Rob, 11/20). Don't rename existing files or the app unless Rob asks.

- Design brief: `DESIGN.md`. Build notes and measurements: `app/NOTES.md`. Run and test from `app/` (`npm run dev`, `npm test`, `npm run measure`).
- Nothing is deployed, published or paid for without Rob's go.
- Rob writes design notes in SideNotes, in the Critters folder. `/crittersync` (a user skill in `~/.claude/skills/crittersync`) shows what changed there since the last check and how each change compares with the game. It reads no other folder and changes nothing.

## Keep the status current

`status/status.json` is the source of truth for the requirements note in Obsidian and the dashboard. **At the end of every build pass, before the last commit, update it and follow the steps in `status/README.md`.** A git hook rebuilds the Obsidian note on each commit; the dashboard needs the upload step in that README.
