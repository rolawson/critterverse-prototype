## C2: critters talk to each other (11/22, merged into main 11/22)

Rob, 11/22: "the big bet". The done-when checks are in `research/critters-temperature-time.md`, written before building.

### Try it (about 5 minutes)

Teach the first critter "ball" and "push" (tap the ball, say "ball", pat; let it push, say "push", pat). Add a second critter and leave them by the ball. The log shows words the newcomer learns from the other ("It learned "ball" = the ball"), and in the panel those words are marked as the other's. For "no candle": teach the first "no" as its scold word and "candle", let it burn itself on the lit candle once, then watch the log for "Mo to Bo: no candle" when the other heads for it.

### What was built

- **Hearing (MC4), `core/talk.ts`.** At the end of each tick, each critter hears what the other said this tick, if it is awake and within `social.hearRange` (120 steps). From chatter (its "spot push ball" as it starts something, its echoes, its feelings) it learns only what both attend to: the word for the thing both look at, the action word if both are doing it, and, looking at the speaker, the speaker's name for itself (as the other's name). Each such word only as that kind of word (`hear(..., only)`): the shared look singles the thing out, as a tap does. At `social.hearShare` (0.5) of the learning rate, with nothing left on its mind to answer, since nobody pats. A word it first heard from the other gets `from` (the panel's mark, UI8).
- **No double teaching.** On a tick Rob spoke, what the critters say is their echo of his words, which both heard from him already: it isn't delivered.
- **Telling (MC5).** A critter remembers what hurt it when it touched it, and how the thing was (`social.hurtBy`, set in `effects.ts`). When the other heads for that thing in that state (touching it, or walking over to touch it) and it can see the other, it says "no candle" with its own words (scold word and the thing's word), at most every `warnEverySec` (10 s). Lonely (`feelStrength` at least `callAbove`, 0.5) and not close, it calls the other by the name it has for it, at most every `callEverySec` (20 s). Said to the other, a `said` event carries `to`; the log shows "Mo to Bo: no candle".
- **Taking it in.** If the other knows every word, it takes it as from Rob (`toldByOther`): "no candle" lands as Rob's does (the aim, the spread over every touching action), and its name calls it over to the one who called, not to Rob's hand and not "wait". If not, it learns the word for what it is heading for. A critter still working out a word of its own only learns from it.
- **Affinity (MC3).** A "no" from the other lowers affinity as a swat does (`scoldedByOther`); doing what it was told within `followSec` (8 s: turning away from the thing, or coming close) raises it by twice a meeting (`followedOther`), with a `followed` event ("Bo did what Mo said and left it alone").
- **One critter is unchanged:** `tickTalk` does nothing with fewer than two, and no random numbers are drawn.

### Measured (`node scripts/c2.ts`, 30 newborns, full room, no deaths)

| Check | Result |
|---|---|
| Rob teaches "ball", alone / with a second critter | 30/30, median 5.4 s / 30/30, median 5.7 s |
| Newcomer learns "ball" from hearing alone, 20 min (the first knows "ball" and "push") | 12/30, median 12 min after arriving, 12 hearings; also "push" 5/30; 0 words with a meaning other than the speaker's |
| Same, before each word was limited to the speaker's kind | 0/30 learned "ball" as the ball: 9 took it as "push", others as feelings |
| Newcomer's touches of the lit candle, 10 min (both know "no" and "candle", the first was burned) | 27 with warnings (43 warnings, 25 followed), 85 without |
| Calling, 20 min (the first knows the newcomer's name) | 45 calls, 39 came over; close 53% of the time, 52% without calls. callAbove 0.25 and 0.1: about 60 calls, still 53% |

### What it showed

- Learning by hearing works and is slow, as MC4 asks: about 12 hearings against Rob's one or two with a pat.
- "no candle" from the other is the clearest result: it cuts the newcomer's touches of the lit candle by two thirds.
- Calling brings the other over when it happens, but there's no control for how often it would have come anyway in those 8 seconds, and it is too rare (about two calls in 20 minutes) to change how close they stay or how lonely the caller is (0.39 either way). That check is **not met**.

### Calls I made

- Each word heard from the other only as the kind the speaker means (thing or action). Without it, nothing was learned right. It reads the speaker's meaning, which stands in for "it can see what the other means".
- The other's "no" wears the listener's scold word a little, as an unbacked "no" from Rob does.
- Warnings are about any thing that hurt it by touch, in the state it hurt (the lit candle, the hot cauldron), not only the candle.

### Not built

- Swats doing harm again (MC3a: "C2 may bring the harm back"): left off.
- MC6 to MC11 (the urge to teach, reading faces, words mixing): C3.
- (Dashboard data refreshed at the merge.)
