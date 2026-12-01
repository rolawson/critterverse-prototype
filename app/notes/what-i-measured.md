## What I measured

Scripted player, 30 pets, default genome.

**Words**

| | Result |
|---|---|
| A thing's name: click it, say it, pat | 1 go, every time |
| A thing's name with no pat: click it, say it, again | 2 goes, every time |
| Its own name: Call, say it, pat | 1 go, every time |
| An action: say the word, pat when it does it | 1 say, all 8 actions, 30 of 30 pets each |
| Time from saying an action word to it being known | median 6 to 15 seconds by action (eat is the slowest), longest 21 |
| An action with no pat: type it each time it does the thing | median 3 to 6 goes by action. Not possible for eat, which it no longer does unprompted |
| Learned as the wrong thing | 0 of 240 (say then pat), 1 of 150 (no pat) |
| First word known | 11 seconds into play |
| First action word known | 24 seconds |
| Its name known | 30 seconds |
| All 12 words (3 things, 8 actions, its name) | 2 minutes 15 seconds, in 30 of 30 sessions |

Before the second pass the same rows read: 3 goes for a thing, a median of 4 for an action, first word at 23 seconds, first action word at 67.

**Responding**

| | Result |
|---|---|
| Hears its word for ball while looking elsewhere, and looks | 169 of 169 |
| Hears its word for push, and pushes | 180 of 180 |
| Hears "push ball", and pushes the ball | 179 of 180 |
| Says "push ball" itself in the next few seconds | 157 of 180 |

**Pat, scold and the world**

| | Result |
|---|---|
| Jumping, untouched | 15% of choices |
| Jumping, patted each time | 46% |
| Pushing, untouched | 16% |
| Pushing, scolded each time | 2% |
| Bites of things that aren't food, nobody teaching | 0.2 per pet in minutes 0 to 2, none in minutes 8 to 10 (it is wary now) |

**By hand, in the browser, first pass (seed 7):** "ball" learned at 0:29 on the third try, "push" at 1:02 on the fourth, "push ball" obeyed at 1:28 with the pet saying "push ball" back. Pat, scold, forget, save-and-reload and a phone-width layout all checked.

**By hand, in the browser, second pass (seeds 7 and 11):** "ball" with one say and one pat. "spot" as its name with Call, one say and one pat; it turned to face the screen. "lie down" as one word, learned as rest with one pat. "push" said out of the blue: it tried rest, jump, eat, leave, hit, look, come and then push (the unlucky order, about 14 seconds), and one pat taught it. "spot push ball" obeyed. Phone-width layout checked with the fourth button. No console errors.

**Tuning history.** First build: names failed 25 times in 90 and the pet obeyed a known word about half the time. After the pointing rule, the effort cost, and making a known word call at full volume: no failures, 97% or better.
