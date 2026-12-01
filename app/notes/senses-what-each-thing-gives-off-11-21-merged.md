## Senses: what each thing gives off (11/21, merged into main 11/21)

Rob, 11/21: "systematize some of these object properties, such as glow, motion, and sound", so it is plain why a thing has the effect it does, and a new thing is easy to add. Before this, light, sound, smell and motion were rules written for one thing each (the candle, the lamp, the jambox, the soup, the flower), in six places.

### What was built

- **One set of properties, `senses`, on each thing's state in `world.ts`**, beside its actions. Each works the same for every thing that has it:
  - `moves`: it moves by itself. It catches the eye like anything moving (+0.3, `brain.movementPull`).
  - `light`: it catches the eye itself (`glow`). Within `range` steps, other things catch the eye up to `lights` more, the nearer the more; rest and sleep ease tiredness at `restShare` of the rate; and it won't go to sleep there by itself.
  - `sound`: it catches the eye (`pull`), and it won't go to sleep by itself within `keepsAwake` steps.
  - `smell`, `colour`: they catch the eye this much.
- **The sim reads it, not the kind:** `visibility`, `lightPull`, `restShare` and `whyNoSleep` in `sim.ts` no longer name the candle, lamp or jambox. A new thing with a light gets all of it by saying `light: …`.
- **The info card and the dashboard come from it too.** Each card says what the thing gives off in one wording ("gives off light: …", "moves by itself (its blobs rise and fall) …", "makes a sound …"). On the dashboard, "Everything that catches its eye" has a Sense column and is grouped by sense: motion, light, sound, smell, colour, nearness, you.
- Moments (dropped, thrown, popped, switched on, a squeak) stay moments, fading. Each now says which sense it is about.
- New gene `world.musicDrawsEye`, 0, as before: the playing jambox's steady pull, so it can be tuned.
- Its own commit first, with play unchanged: 12 seeded runs, with lights, music, soup and pats, ended in exactly the same states as on main.

**What each thing gives off now:**

| Thing, state | Moves by itself | Light: glow / lights others / range / rest | Sound: pull / keeps awake | Smell | Colour |
|---|---|---|---|---|---|
| Lava lamp, on | yes (+0.3, new) | 0.15 / +0.35 / 35 steps / 33% | | | |
| Candle, lit | | 0.3 / +0.25 / 30 steps / 50% | | | |
| Jambox, playing | | | 0 / 30 steps | | |
| Soup, full | | | | 0.1 | |
| Plant, in flower | | | | | 0.08 |

### Two changes Rob approved (11/21), in a second commit

- **The lava lamp's blobs count as moving.** On, it now catches the eye 0.45 (0.3 moving + 0.15 glow), the most of anything that stays that way, just above the candle flame (0.3) and a moving thing (0.3).
- **In sight, not looking: half the comfort.** A thing whose comfort is in looking at it (the plant, the lava lamp) now gives `brain.seenShare` (0.5) of a look's comfort a second while its eyes are on it and it is doing something else (`tickSeen` in `sim.ts`). A proper look still gives all of it. Before, only the "look" action counted, and its eyes were on the plant 6 times as long as it looked. Like the hand's comfort, it is a reward, so it learns where to look (and, a little, whatever it was doing then).

### Measured (30 newborns, full room, 20 minutes)

| | Main | This branch |
|---|---|---|
| Left alone: died | 23 (lonely 10, hungry 6, scared 3, bored 3, tired 1) | 19 (bored 7, lonely 4, hungry 3, tired 3, scared 2) |
| Left alone: lived, on average | 12.1 min | 15.0 min |
| Left alone: lonely (above 0.7), share of its life | 26.4% | 12.7% |
| Left alone: loneliness eased, per pet | 0.48 (plant looks 0.22) | 1.12 (plant in sight 0.68, plant looks 0.19) |
| Left alone: eyes on the plant / looking at it | 5.3% / 0.9% of waking time | 6.1% / 0.9% |
| Left alone: eyes on the lava lamp while on | 3.1% | 5.0% |
| Light touch: died | 2 (tired) | 1 (bored) |
| Balance scores (the code's) | hungry 58, tired 16, bored 32, lonely 39, upset 70, sore 6, scared 25 | the same |
| Tests | 459 | 466 (7 new: `senses.test.ts`) |

### What it showed

- **Loneliness is no longer the main killer.** The plant in sight eases more than everything else together. Pets now live longer, and boredom takes more of them (7, was 3). Still 19 of 30, far from the target of 2 to 6.
- **A lonely pet still doesn't look at the plant on purpose.** While lonely it looked 0% of the time; the comfort comes from its eyes resting there anyway.
- **The balance score didn't move**, because it scores each feeling by its strongest ease, and the doll-sleep row is still loneliness's strongest.

### Calls I made

- **The candle's flicker isn't counted as moving**, only as its glow (0.3, as before). Counted as moving too, the candle would be 0.6 and outrank the lamp. Rob's call.
- **The playing jambox's sound catches no eye** (0, as before), but the knob is there now.
- **The hand keeps its own rule**: full comfort while its eyes are on it, whatever it does, and only while lonelier than 0.4.
- **A window is still a room rule**, not a thing with a light: it keeps it awake nearby, nothing else.

### Not built

- The plant doesn't catch the eye more as it grows (only its flower's colour counts).
- `senses` on the hand, the bed, the ball and the rest: none of them give anything off today.
- The view's light pools are still drawn per thing (they use the same ranges).
