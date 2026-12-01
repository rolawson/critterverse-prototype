## C3c: teaching each other (11/28)

Rob's answer 4 (research/c3-others.md): the urge to teach shows on the card only, never past the middle, never kills, no low state. Rules in `core/talk.ts`, numbers in the genome's `social` block, the yes's learning in `language.ts` (`yesFromOther`).

- **The urge** (`social.urge`, saved, optional): builds `urgePerSec` while both are awake and within `closeRange`, capped at `urgeCap`. Not one of the seven feelings: it moves no feeling, has no low state, can't kill.
- **Teaching** (in `tellOther`, after "no candle" and the lonely call): urge at `teachAbove` or more, at most every `teachEverySec`, the other awake, in sight, within `hearRange`, looking at a thing (not the critter, not nothing) it has a known word for: it says that word to the other (`said` with `taught`). C2 does the rest: the pupil learns the name of what it looks at at `hearShare`, or, knowing the word, takes it as from you. It names whatever the other looks at, words the other has too (MC7).
- **The yes**: within `followSec`, the pupil says the word, or heads for or touches the thing in the teacher's sight. The teacher's urge eases `urgeEase` and both likings rise (`followedOther`). Close, it also nuzzles the other (`touchOther`, the ordinary nuzzle: company and liking) and the pupil gets `yesShare` of a pat for that word, for that thing only (`yesFromOther`: a pat's confirm, with the thing taken as present). Event `yes` (`nuzzled`).
- **Card** (`critterline.ts`, both pages): under the liking, its portrait, the speech mark, the other's portrait, an outline track 0 to 1 with a mark at the middle (where it stops), the number. "urge to teach" only with Aa on.
- **Log** (`logmap.ts`): a teaching is the speech mark and the learn star, the word, the thing, the pupil; a yes close is the push icon and a heart, apart the star and a heart, then the word, the thing, the pupil.

| gene | value |
|---|---|
| `urgeCap` (Rob: the middle) | 0.5 |
| `urgePerSec` (HQ) | 0.002 (about 75 s close to `teachAbove`, 4 min to the cap) |
| `urgeEase` (HQ) | 0.1 |
| `teachAbove` (HQ) | 0.15 |
| `teachEverySec` (0 switches teaching off) | 12 s |
| `yesShare` (Rob: half a pat) | 0.5 |

#### Measured (`npm run measure -- c3c`: 30 seeds, full room, 75% dial; the first critter taught 4 nouns alone, tap, say, Pat, before the second arrives; then 20 minutes)

| | alone, off | alone, on | light touch, off | light touch, on |
|---|---|---|---|---|
| the 4 words the second knows (of 120) | 0 | 19 | 0 | 25 |
| pairs by 0 / 1 / 2 / 3 / 4 words | 30/0/0/0/0 | 12/17/1/0/0 | 30/0/0/0/0 | 9/17/4/0/0 |
| teachings (by the second) | 0 | 268 (76) | 0 | 318 (111) |
| yeses (nuzzled) | 0 | 208 (108) | 0 | 258 (143) |
| deaths of 60 | 5 (hunger) | 5 (hunger) | 0 | 0 |

Deaths didn't rise. With teaching off, hearing alone (C2's chatter) gave the second none of the 4 in 20 minutes. The first kept all 4 throughout. The second teaches the words back once it has them.

**Tests** (`teach.test.ts`, 13): one critter, the same run on and off; the urge builds only awake and close, stops at the cap, moves no feeling; a teaching word only to a pupil awake, looking at a thing the teacher has a word for, within hearing, with the urge up, not within `teachEverySec`; it teaches a word the pupil already knows; a followed teaching gives the yes, eases the urge, raises both likings; with the yes the pupil's link grows more than hearing alone; saying the word counts; apart, no nuzzle and no half pat; not followed in time, forgotten; a pair run is deterministic; a save keeps the urge. C3a's identity test now also runs with `teachEverySec` 0. `logmap.test.ts` has the new rows.

**Browser** (own dev server, port 5211, stopped after): a pair save with the urge up on the flat page and the 3D page: the urge track on the card, a teaching row ("Critter 1 taught Critter 2 'dimi': the doll") and yes rows in both logs; grayscale and a red-green (deuteranopia) filter on the flat card; 375 px with Aa off and on, no sideways scroll; no console errors.

**Not checked:** the nuzzle is a log row and a liking/company change, not a drawn body movement (the teacher doesn't walk over or animate a nuzzle); a real phone; Rob's play; the Hearth or Garden, or an hour. Under the full suite while measures run, `habits`, `ninth` (jack) and `twocritters` (affinity) time out; each passes alone with a long limit.
