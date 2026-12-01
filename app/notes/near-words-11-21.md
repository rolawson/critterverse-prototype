## Near-words (11/21)

The critter's half of the mic fix (Rob, 11/20: "bad" heard for "bed" when it has met both). The slim version of `NEXT-PASS.md` "the critter hears a near-word as a word it knows". Core only (`language.ts`); the mic fixer `soundalike.ts` is untouched.

- **When:** a word it doesn't know (never met, or met but not known) is one sound off exactly one word it does know. One sound off (`oneSoundOff`): one vowel swapped, same length ("bad"/"bed"; "baddie"/"beddy" once a trailing "-ie" counts as "-y"), or one letter more or less when the longer word has 7+ letters ("bedtimes"/"bedtime"). Single words only, no phrases.
- **It guesses:** it says "bed?" and acts on "bed" at half strength (`genome.lang.nearStrength`, 0.5, scales what the word calls the brain for). The heard word is not learned, and "bed" is not taught anything by the guess.
- **A pat means yes:** the spelling is added to the known word's `alsoSpelled`, and the heard word's own half-learned entry is dropped. From then on `unitsOfCased` hears "bad" plainly as "bed": no question, and it teaches "bed" as an ordinary hearing. The pat adds no echo.
- **A scold means no:** the spelling goes in the known word's `keptApart`, and "bad" is learned as a word of its own, as before.
- **Never:** a word it already knows is never guessed at (two known words are never mixed up); two known words both one sound off give no guess; a spelling it was told is a different word gives no guess at that word again. One guess per sentence.
- **Teaching a word one vowel off a known one asks first** ("buddy" after "beddy" is asked as "beddy?"). A scold lets it in, after which the two are kept apart. That is the intended trade.
- **Save:** optional `alsoSpelled`, `keptApart` on a word and `near` on `lang.pending`, checked in the `sim.ts` validator. No version bump; old saves load as they were (`completeGenome` fills `nearStrength`).
- **Tests:** `nearword.test.ts`, 12 tests; whole suite 327 passing. Only a stand-in typed player: **no real voice tried**.
- **Not built:** your typed spelling replacing a mic spelling; a misspelling measure; the "wrong word" fix. _(The wrong-word fix and the misspelling measure came in the fifteenth pass, below.)_
