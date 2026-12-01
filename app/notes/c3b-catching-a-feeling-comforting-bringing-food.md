## C3b: catching a feeling, comforting, bringing food (11/28)

Rob's design (research/c3-others.md, "Rob's answers" 2 and 3, "C3b"). Branch `claude/c3-others`, on top of C3a and main at b2cf535. The rules are in `src/core/helping.ts`; the numbers are in the genome's `faces` block (`help` 0 switches all of C3b off).

**Catching** ("a little"). At the moments C3a already uses (once per face every `everySec`, awake, the other in sight and within `social.hearRange`; `readMoment`, called from `tickFaces`, now for the innate faces too):
- read as scared: its fear rises `catchShare` × the other's fear;
- read as upset or angry, sore, lonely or hungry (or their low states): its upset rises `catchShare` × the other's strongest feeling (hungry is HQ's call, so feeding can be learned);
- never past `catchCap`; at or past it, nothing;
- read as content: its upset eases `contentEase`.
The rises go through `applyDriveChanges` (harm dial, punishment, the use-counting watcher) under their own notes. What it caught of each feeling is `social.caught`, kept no higher than it now feels.

**Comforting.** A face read as sore, scared, upset, lonely or hungry sets `social.faceCaughtAt`; `bodyOf(other, seenBy)` then pulls its eye `helpCatch`, as a cry pulls `voiceCatch`. A nuzzle (the existing push on the other critter) of one it reads as sore, scared, upset or lonely soothes the other with `soothedByOther` (commands.ts: BT's `applyYou` with the pat's changes at `comfortShare`, so down to `chem.soothedFloor`), and the other likes it `meetRise` more on top of the nuzzle's own. In the same effect the nuzzler's caught feelings ease by what it caught (`reduceDrive`, so a reward). This runs in `applyEffect` before it works out what the go paid (`helpLands`), so the reward, the expectation (`expects`) and NP's unpaid judgement all credit the nuzzle with it.

**Bringing food: what I chose.** 'drop' while it looks at the other critter, holding food (anything whose eat affordance eases hunger: bread, fruit, the Garden's picked fruit), its own hunger under `giveBelow`, both on the floor, is a gift (`GIVE`, resolved in things/affordance.ts). beginAction then sends it over (approach, as for an action that needs contact); halfway through the act it puts the food on the floor half its reach from the other, toward itself (`putOnFloor`, no let-go eye-catch or glimmer), and its caught feelings ease, credited to the give. Otherwise a drop at the other is the plain put-down it always was. The hungry one eats it as any food; eating food the other gave within `giftSec` logs `fed` (by, kind) and raises its liking `meetRise`. No canDo change, no new verb.

| Number (`genome.ts`, `faces`) | Default |
|---|---|
| `help`: 0 switches C3b off | 1 |
| `catchShare` (Rob: a tenth) | 0.1 |
| `catchCap` (Rob: never past the middle) | 0.5 |
| `contentEase` (HQ) | 0.02 |
| `helpCatch`: a needy face's eye-catch (a cry's) | 0.5 |
| `comfortShare` (Rob: half a pat) | 0.5 |
| `giveBelow`: "very hungry" (HQ) | 0.6 |
| `giftSec`: a gift eaten counts this long (HQ) | 60 s |

**Saved:** `social.caught`, `social.faceCaughtAt`, `social.gave`, all optional and checked on load. Still version 20.

**Log.** The effect event carries `helped` ('comfort' or 'give', and the food's `kind`). `logmap.ts` (both pages) draws a comfort as the comforter, the push icon, a heart and the other's portrait; a gift as the drop icon, the food and the other; `fed` as eat, a heart, the food and the giver. Words only with Aa on. A gift's own let-go row is left out.

**Balance and uses.** Six notes join `SIM_NOTES`; their rows are in balance.ts (`c3bExtras`) under "The other critter", listed with "only with two critters in the room" (`every` 0), so the one-critter score doesn't change.

#### Measured (`npm run measure -- c3b`: the same 30 pairs, full room, 20 minutes, Rob's effect numbers, 75% dial; `C3B_SET`, `C3B_MIN` try others)

| | alone, off | alone, on | light touch, off | light touch, on |
|---|---|---|---|---|
| deaths (of 60) | 6 (all hunger) | 3 (all hunger) | 0 | 0 |
| pairs with a death | 5 | 2 | 0 | 0 |
| moments catching fear (critters ever) | 0 | 517 (36) | 0 | 340 (29) |
| moments catching upset (critters ever) | 0 | 638 (23) | 0 | 73 (2) |
| comforts | 0 | 17 | 0 | 0 |
| gifts / gifts eaten | 0 / 0 | 7 / 2 | 0 / 0 | 5 / 2 |

Pair deaths didn't rise (fewer starved alone), so `catchShare` stays 0.1: no weakening was needed. The off column is the run as C3a left it (`help` 0 is identical tick by tick to learning switched off, faces.test.ts); it is 6 deaths alone, not C3a's 4, because main (the Garden, TF) came in since. With a light touch nobody comforts: the other's needy faces rarely last.

**Tests** (`helping.test.ts`): one critter, the same run on and off; catching stops at `catchCap` and does nothing past it; a nuzzle of one read as scared soothes it by half a pat's fear relief and eases the nuzzler's caught fear with a reward; a content one's nuzzle is plain; a needy face catches the eye; a gift is carried over, put down within reach and eaten (`fed`); a very hungry critter's drop is plain; no food or `help` 0, no gift. C3a's identity test now runs with `help` 0.

**Browser** (own dev server, port 5207): a pair saved a moment before a comfort (seed 1, from the measure's setup) loaded on the flat page and on the 3D page: "Critter 2 nuzzled Critter 1 and comforted it" in both logs, the row as icons and portraits with Aa off, in grayscale and a red-green filter; no console errors. A gift was not seen in the browser (tests only).

**`npm run measure -- balance`** (one critter, so C3b doesn't run): left alone 1 of 30 died (hunger), a light touch 0 of 30. Its unmatched notes are the fountain's and the ball's from Rob's effect numbers, none of C3b's.

**Not checked:** a real phone; Rob's play; how it fares in the Hearth or the Garden, or over an hour; whether catching makes a Caution flee from the other (a caught fright goes through the jolt like any fright).
