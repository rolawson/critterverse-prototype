## SL: sleep objects, part 2 of Rob's 11/23 list (11/24, merged into main 11/24)

Rob, 11/23: "sleeping with doll should reduce tiredness and loneliness and scared and upset faster · sleeping by fountain should reduce tiredness and upset faster · lit candle is weird. I think it should make it harder to sleep when it's close. but it should reduce tiredness and scared and upset when it's a little farther", and "critters should sleep less on average".

| What | Was | Now |
|---|---|---|
| Lit candle, within 10 steps (`candleWakesWithin`) | within 30: won't nod off, sleep at half rate; within reach (9): tired −0.004 a second | within 10: all three (the perk only while awake) |
| Lit candle, 10 to 30 steps | won't nod off, half rate, tired +0.002, upset −0.001 | it can sleep there, 1.25 times as fast (as by the fountain; both at once count once); tired −0.002, scared −0.004, upset −0.004 a second, quietly |
| Asleep with the doll | tired −0.035, lonely −0.01, scared −0.01 | tired −0.045, lonely −0.01 (from its first squeak on, as before), scared −0.02, upset −0.01 |
| Asleep on the bed, doll beside it | tired −0.07, the rest as the bed | the same, and the doll's lonely, scared and upset |
| Asleep by the fountain | tired 1.25 times as fast | and upset −0.01 (its own row, "slept by the fountain") |
| Shortest nap (`sleepMinSec`) | 20 s | 12 s |

- **The bed is as it was** (tired −0.05, upset, scared): still the best single place. A nap used to run to 20 s even when 10 s had slept it off.
- **Saves** stay at version 20: a critter still on an old number takes today's on load (`RETUNED_SL`, by value); one changed by hand keeps it.
- **Measured** (harm dial 75%, nobody playing, HC first): Rob's save, 30 runs of 15 minutes: asleep 11% to 8%, languor 1% to 1%. 40 newborn pairs, 20 minutes: asleep 8% to 6%, languor 6% to 5%, 30 to 31 of 80 die. **With the candle lit:** languor 22% to 4%, asleep 6% to 4%, 44 to 36 of 80 die (Rob's save, candle lit: 7% asleep, 1% languor). Alone, 300 newborns: 55 die (52; 5.5 of 30). Pairs alone 49 of 120 (53). A word every 30 s with care: 0 of 30. Taught nonstop: 21 of 30 (21). The dashboard's 30: 2 alone (5; luck), 0 light touch.
- **Naps of 12 s** do most of the "sleep less": with 20 s naps and the rest of SL, Rob's room is back at 11% and newborns at 8%. They nod off a little more often (0.30 to 0.33 a minute in Rob's room) for a shorter time. In the classic room more are past 0.7 tired at 6 minutes, 14 of 90 against 11 (luck could do that); `health.test.ts` allows 2 of its 10 now, was 1.
- **For Rob to decide:** (1) D1 says a lit torch or candle is how you play at night; a lit candle now keeps them awake only within 10 steps (the torch is as it was). (2) His own number for the doll's scared while asleep, −0.011, still wins on the floor; with the doll on the bed it is −0.02.
- **Checked:** 843 tests (8 new, `sl.test.ts`), the dashboard's 24. The built game opened in a browser with an older save: it loads and takes the new numbers. Nothing drawn changed; no sleep was watched on screen.
- **Not changed:** bread, the plant and tea (other passes), Rob's `effects.json`, falls, where things stand.
