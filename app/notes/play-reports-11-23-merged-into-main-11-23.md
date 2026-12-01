## Play reports (11/23, merged into main 11/23)

Rob, 11/23: other players say critters die too fast, and nothing from their play was ever recorded. The warmth pass's phone reports were built for Rob's own phone, kept one slot per critter number (a new game starts at 0 again, so the next critter wrote over a dead one, and players over each other), and were never switched on. Nothing in `app/src/core` changed, so the measured balance stands and was not run again.

### Try it (about 3 minutes)

1. Open the panel's last fold, "Play reports". It says what is kept. Press "Copy play report".
2. When a critter dies, the notice has "Copy play report" beside "Start a new pet".
3. `node scripts/read-lives.ts <file or folder>` in `app/` prints what the reports say.

### What was built

- **One record per critter life** (`view/lives.ts`), under its own random id, written beside the save (`critters.lives.v1`). It has: the builds played (commit, "+" if files had changed, the day, and a mark for the tuned effect numbers), when, how long it lived, what it died of and how the record ended (died, new pet, crash, lost), seconds in each low state, the first low state, close calls, bites, hand feeds, pats, scoldings, lines said to it, words learned, falls, and its seven feelings every 15 s with the running counts of lines, pats and bites (at most 120 rows: past that every other row goes and the gap doubles). **Counts only: no name, no words, nothing said.** The newest 60 lives stay in the browser.
- A life is marked `odd` if the page was sped up or the debug switch was on, and `midLife` if the critter was already alive when its record began. The reader sets both aside.
- **Sending** (`view/cloud.ts`), where the page has a database and knows the viewer's id: `lives/<player>` and `lives/<player>/life/<life>`, at most once a minute, when the page is hidden, and when a critter dies. What could not be sent goes the next time. Rob (the owner) is on without asking and also sends `reports/<life>` (name, words, how well taught) and each browser's save; nobody else sends those. Anyone else is asked once ("Send them" or "No thanks") and can change it in the fold. Nothing is sent before a yes.
- **Who can send** (the platform's rule, db.d.ts 0.2.98): the owner; a person invited as an Editor; and, on a Team or Enterprise plan, members at Contributor or above. Everyone else may only look, and gets "This page isn't allowed to send them from here". "Copy play report" is their way: the newest three lives as text, on the clipboard, or selected in a box where the page may not use it. An Editor can also publish over the game, so don't make testers Editors for this.

### How it is switched on

On since 11/23 (Rob: "Yes, merge and turn on"), version 8 of the phone copy, built at `8874b2a`. A later publish that leaves `capabilities` out keeps it; `{}` would switch it off. Changing what the page may do needs Rob's go. It is published with `capabilities: { db: DB_RULES, user: {} }` (`DB_RULES` is in `cloud.ts`: everything is the owner's alone, except that each player writes and reads their own `lives/<id>`). Then list `lives` once, and once more at a lower level, which must show nothing of anyone else's. To read: list `lives` for the players, then each `lives/<player>/life`, saved to a folder (`out_dir`), then `read-lives.ts` on it.

### Checked, and not

- 714 tests pass on top of `e2e11a0` (19 more: 13 in `lives.test.ts`, 6 more in `cloud.test.ts`, which has a stand-in database that keeps the rules). The game runs the same with the recorder as without (the save is identical after 2 minutes).
- In the browser, the built page with a stand-in database, at `15961f0` (before H3): asked, said yes, sent; a death sent at once, on the same record after a reload; the next pet on a record of its own; refused; the owner's page; no database; at phone width.
- On the real database (11/23): a Contributor's write to another player's lives, and to `reports`, is refused; `lives` and `saves` were empty.
- **Rob's first plays (11/23, iPhone, the Claude app and Safari):** two lives under his one id, read back from the real database with `read-lives.ts`.
- **Fixed after them (11/23):** (1) a record didn't say where it was played. It now has `where` ("iPhone Safari", "iPhone app": `whereFrom` in `lives.ts`, from the browser's own name for itself, nothing finer), and a record already kept in a browser is filled in the next time it plays there. (2) Rob's save copies from two browsers shared `saves/latest` and wrote over each other. Each browser now has its own (`saves/<browser>`, a random id kept with the records; the document says where). The old `saves/latest` is left as it was and nothing writes to it. 717 tests.
- **On Rob's phone (11/23):** the Claude app says "iPhone app" and Safari "iPhone Safari".
- **Not:** copying to the clipboard on iPhone inside the claude.ai frame (the box is the fallback); H3's build in the browser; anyone but a stand-in player.

### Critters an app forgot, and real meals (11/23, merged into main 11/23)

- **The Claude app on iPhone keeps nothing between openings.** Rob closed it and reopened the game: a newborn. Safari kept its critter across two builds. Why the app forgets isn't known; the game can't make it keep anything. **Safari can forget too:** at 11:29 the same day Rob's Safari page opened with no save, and was given its 10:45 copy (read from the records: the same browser id, a new room, the old record left open, which only bringing back does). No played time was lost. At 11:42 the Claude app got both its critters back, from its 10:59 copy.
- **Bringing them back** (`cloud.ts`, `main.ts`). Where the page opened with no save of its own and the viewer is the owner, it looks in `saves` for the newest copy from the same kind of place (`where`), joins its parts (and refuses them if they don't add up), and finds its records. If the newborn hasn't been touched, the kept critters take its place at once and a notice says from when. If it has, the page asks: "Bring them back" or "Keep this newborn". New pet stops the offer. The browser takes over the copy's slot and its records carry on, so nothing is counted twice (`Lives.rejoin`). A copy with nobody alive, or that this build can't read, is left alone.
- Nothing is sent while it looks (10 s at most; a later answer is still offered), and an untouched newborn's save is never copied in its first 3 minutes, so it can't stand in for a real game.
- **The owner's only**: nobody else's save is sent or read. Others who play in an app that forgets still start again. Their records don't: what was sent stays, what wasn't is lost with the app's storage.
- **Meals.** `eats` counts every try (the fountain, "too splashy to drink", is the favourite: 19 of 26 tries in one run). `meals` counts those that took hunger down by 0.02 or more, and is the last number in each row; `noFoodSec` is the time with no loaf, apple or fruit out and the bowl empty. Records from before have neither, and the reader leaves them out.
- Checked: 722 of 723 tests pass on `1019b85`. The other (twocritters, "a pair left alone for 10 minutes ... every second's save loads") ran out of its 120 s twice with the Mac overloaded (load 170 to 230, another session's runs); this branch changes nothing in `src/core`. To be run again before the merge; in the browser, the built page with a stand-in database: two critters forgotten and brought back with the same records and slot, and asked when the newborn had been patted. Rob's real copy from 10:57 loads and runs in this build. **Not:** the Claude app itself. (Rob's copy from before this fix doesn't name its records, so his two app critters start new ones, marked `midLife`.)
