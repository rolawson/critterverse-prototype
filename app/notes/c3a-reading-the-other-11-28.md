## C3a: reading the other (11/28)

Rob's design (research/c3-others.md, "Rob's answers" and "C3a"; MC7, MC10, MC11). Branch `claude/c3-others`. Reading changes nothing yet: catching and comforting are C3b.

**What shows is a rule now.** `faceOf(s, me)` in `src/core/faces.ts` picks the face a critter shows: asleep, then the deepest low state, then a fever, then hot or cold, then the feeling it plainly has (`SHOW_FEELING_ABOVE`, 0.5), else content. It is the page's old `stateOf`, moved unchanged. The flat page's `stateOf` (`view/render/critter.ts`) now just calls it, and `poseFor` uses that, so the flat stage, its cards and the 3D page (`room3d.ts` poses its critters with `poseFor`) all draw what the rules pick. `faces.test.ts` checks 4000 random mixes (feelings, low states, sleep, fever, heat, selected, acting) against a copy of the old function: every face comes up, all the same.

**Learning a face, by lift** (HQ, 11/28, after two co-occurrence rules let the watcher's commonest feeling swamp every face; `tickFaces`, once a tick after the talk, only with two critters alive). While a critter is awake and the other is in sight (`inSight`) and within `social.hearRange`:
- a moment: each time it sees the other show face F (at most once per face every `everySec`) it counts n(F) += 1, and n(F,X) += 1 for each feeling X strong in itself then (`strongAbove`; content when none is), with the same totals over all faces, n(*) and n(*,X);
- a shared cause: if its own X rose by `riseBy` or more within `riseSec` (its levels are kept once a second), that moment adds 2 to n(F,X) and n(*,X);
- a cry from the other (hurt is sore, delighted is content), or a word the watcher knows as a feeling or the delighted cry, while F shows: `cryWeight` to n(F,X) and n(*,X), and as many moments to n(F) and n(*), so the counts stay consistent;
- every count halves every `fadeHalfLifeSec`;
- it reads F as X when n(F) ≥ `minSeen`, n(F,X) ≥ `minBoth` and the lift (n(F,X)/n(F)) / (n(*,X)/n(*)) is `liftAbove` or more and the highest for F (a tie reads as nothing).

| Number (`genome.ts`, `faces`) | Default |
|---|---|
| `learn`: 0 switches it off | 1 |
| `strongAbove`: its own feeling this strong counts | 0.6 (Rob) |
| `everySec`: a face is counted at most this often | 3 s |
| `riseBy`, `riseSec`: a rise this big this recently counts 2 | 0.15, 5 s |
| `cryWeight`: a cry or feeling word counts as this many moments | 3 |
| `fadeHalfLifeSec`: counts halve this often | 900 s |
| `minSeen`, `minBoth`: seen this often, with the feeling this often | 6, 2 |
| `liftAbove`: lift needed to read | 1.5 |

**Saved:** `social.faces` (`seen` counts per face, `all` totals, `at` last counted per face, `past` levels for a rise), checked on load; a save from before has none and loads with an empty table. Still version 20.

**On the card:** the critter section's panel (`view/critterline.ts`, which both pages use) has a row under the liking bars: each face of the other's it has a link for, drawn by the game's puppet in the other's look. Not read yet: faint (30% opacity), no ring. Read: full strength in a dark ring, with the mark of the feeling it reads it as at the top right. Lightness and an outline, not colour. With Aa on, the feeling's word shows under it. The row is made under `#affinity` at run time, so neither page's HTML or the 3D files changed.

**Changes nothing:** a two-critter run (seed 11, 5 minutes, a pat every 30 s) is the same tick by tick, feelings, actions, place and the random stream, with learning on and with `learn` 0. One critter: no table is ever made.

#### Measured (`npm run measure -- faces`: 30 pairs, full room, 20 minutes, Rob's effect numbers, 75% dial; `FACES_SET="liftAbove=2,minSeen=10"` tries other numbers)

"Wrong" means the feeling it reads isn't the other's strongest feeling (content when none shows) most of the times it saw that face. Rules: **A**, content = 1 minus its strongest feeling (eb10881); **B**, content only from the other's words (ef0a843); **C**, lift at 1.5 and 6; **D**, lift at 2 and 10.

| left alone | A | B | C | D |
|---|---|---|---|---|
| faces read per critter (mean) | 3.10 | 1.17 | 0.77 | 0.37 |
| critters reading none (of 60) | 0 | 25 | 30 | 42 |
| read wrong | 27% (51/186) | 57% (40/70) | 50% (23/46) | 50% (11/22) |
| hungry face: as hunger / as else / seen unread | 12 / 21 / n.c. | 15 / 0 / 34 | 9 / 5 / 35 | 8 / 1 / 40 |

| a light touch | A | B | C | D |
|---|---|---|---|---|
| faces read per critter (mean) | 2.70 | 0.40 | 0.20 | 0.07 |
| critters reading none (of 60) | 0 | 38 | 48 | 56 |
| read wrong | 20% (32/162) | 100% (24/24) | 42% (5/12) | 50% (2/4) |
| hungry face: as hunger / as else / seen unread | 0 / 22 / n.c. | 0 / 0 / 37 | 0 / 0 / 37 | 0 / 0 / 37 |

Deaths are 4 alone and 0 with the touch in every run (reading changes nothing). Under C, the scared face is read right most often (4 of 5 alone, 7 of 8 with the touch), and hungry right 9 of 14. Much of what is left "wrong" is the asleep face read as hungry (6 alone): by the measure's yardstick a sleeper's strongest feeling is usually none (sleeping eases its tiredness from showing), so the yardstick, not only the reader, may be off there. Few faces are read at all in 20 minutes: most faces are seen too seldom to pass `minSeen` with a clear lift.

#### Final rule: only feelings are read (HQ, 11/28), lift at 1.5 and 6

Only a face that shows a feeling (`showsFeeling`) is counted or read: content, the seven feelings' faces, and the low states' (as the feeling each is the low state of). Asleep, hot, cold and feverish are seen as what they are, never learned. The measure's yardstick follows: those faces aren't scored, and a low state's truth is its own feeling. `FACES_MIN=60` measures an hour.

| | alone, 20 min | alone, 60 min | light touch, 20 min | light touch, 60 min |
|---|---|---|---|---|
| deaths (60 critters) | 4 | 23 | 0 | 10 |
| faces read per critter (mean) | 0.57 | 0.92 | 0.13 | 0.03 |
| critters reading none | 35 | 32 | 52 | 58 |
| read wrong | 38% (13/34) | 44% (24/55) | 13% (1/8) | 100% (2/2) |
| scared: right / wrong / seen unread / never seen | 4 / 1 / 22 / 33 | 0 / 2 / 25 / 33 | 7 / 1 / 18 / 34 | 0 / 0 / 27 / 33 |
| hungry: right / wrong / seen unread / never seen | 9 / 5 / 35 / 11 | 10 / 5 / 38 / 7 | 0 / 0 / 37 / 23 | 0 / 0 / 42 / 18 |

Reading doesn't catch up with time. Over an hour the counts fade (900 s half-life), a fright's scared face is forgotten (7 read at 20 minutes with care, none at 60), and the faces that keep coming back are the low ones: stupor was read by 22 alone at 60 minutes, 14 of them as tired (it shows with hunger's stupor, but the watcher is often tired then too). With a light touch the other is rarely in a strong feeling for long, so almost nothing reaches `minSeen`.

#### Born reading scared and sore (Rob, 11/28)

A critter is born reading the faces in `faces.innate` (`['scared', 'sore']`) and their low states (trauma, handicapped) as their own feeling (`innateReading`). Those are never counted, never fade and are never learned over, and they come from the genome, so an older save reads them too. Every other face is learned by lift as above, and learned counts now halve every `fadeHalfLifeSec` = 3600 s (was 900). The card's face row shows the innate faces read from the start, while there is another critter. The measure scores only faces the critter saw the other show.

| | alone, 20 min | alone, 60 min | light touch, 20 min | light touch, 60 min |
|---|---|---|---|---|
| deaths (60 critters) | 4 | 23 | 0 | 10 |
| faces read per critter (mean; seen faces only) | 1.07 | 1.45 | 0.52 | 0.58 |
| ... besides the innate ones (mean; critters with none) | 0.58; 34 | 0.97; 26 | 0.02; 59 | 0.07; 57 |
| critters reading none | 18 | 15 | 33 | 31 |
| read wrong | 28% (18/64) | 30% (26/87) | 0% (0/31) | 6% (2/35) |
| scared: right / wrong / seen unread / never seen | 27 / 0 / 0 / 33 | 27 / 0 / 0 / 33 | 26 / 0 / 0 / 34 | 27 / 0 / 0 / 33 |
| hungry: right / wrong / seen unread / never seen | 12 / 7 / 30 / 11 | 22 / 5 / 26 / 7 | 1 / 0 / 36 / 23 | 0 / 1 / 41 / 18 |

With the hour-long half-life, learned reading now grows with time alone (hungry right 12 at 20 minutes, 22 at 60). What is still read wrong is mostly stupor as tired (16 of 24 at 60 minutes alone) and content as sore (4 to 5). With a light touch the other is rarely strongly anything but scared, so little else is learned.

**Not checked:** a real phone; the faces row on a phone-width 3D page; how it reads at 20 minutes in the Hearth or the Garden (only the full room measured). Pair deaths are the same as without C3a by the identical-run test, not by a separate measure.
