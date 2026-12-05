## Mic spelling (11/20)

I wrote: the mic spells pet words differently each time ("beddy" as "betty", "beddie", "baddie"), so each spelling became its own word. View layer only (`soundalike.ts`, `voice.ts`, the `onSaid` handler); nothing in `core` changed.

- **Matches every word the pet has met**, not only known ones. Before, a word still being taught ("beddy") wasn't a target, so "betty" and "beddie" each became a half-learned word. With two met words on one sound key, the known one wins, then the most heard; a tie changes nothing.
- **`soundKey` folds two more things**: a t between vowels is a d, count kept ("betty", "bettie", "beddie" are "beddy"); and the ending "-a/-ah/-uh/-er/-ar" is one ending, for words of 4+ letters with a stem of 3+ letters and a vowel ("sleeper", "sleepah" are "sleepa"). Doubled letters, vowels, b/p and "-ee" stay apart (a prototype that folded them turned "body" into "potty" and "buddy" into "beddy").
- **Recogniser bias**: where the browser has `SpeechRecognitionPhrase` (experimental in Chrome) the pet's met words are set as `recognition.phrases` each time a session starts. Feature-detected and in try/catch; not tested against a real browser that has it.
- Typed input is never corrected. The log line "The mic wrote X. Taken as Y." is kept.
- Checked with a stand-in recogniser (taught "beddy", fed "betty" with "beddie" as an alternative: log said Taken as "beddy", no second word). No real voice.

### Mic spelling, second go (11/20, after my testing)

- **Long words**: a heard word of 7+ letters that is a letter or two off (1 per 5 letters) exactly one met word, with the same first three letters, is taken as that word ("honeycrest" is "honeycrisp"). Short words are never stretched, and two close matches change nothing.
- **Half a phrase**: if the whole utterance isn't a met word by itself and is the start or end of exactly one met phrase ("wake" or "up" for "wake up"), or another guess is a met phrase, the phrase is used. A met "wake" of its own is left alone.
- **Still open: "bad" for "bed".** If the pet has met both, no spelling rule can tell them apart. That is the critter's own guessing (part 2, `NEXT-PASS.md`).
