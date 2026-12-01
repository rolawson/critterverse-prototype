## Review

An independent read-only review of the core (11/19) found no determinism or save/load faults in normal use, and one real bug: a save made by an older build, missing a newer genome number, turned word links into "not a number". Fixed, with tests:
- Loading fills missing genome numbers from the defaults and refuses a save whose shape is wrong.
- If the simulation ever throws, the page starts a newborn instead of freezing.
- Pointing after you've started typing now counts.
- The last few numbers that were written into the logic moved into the genome or the world data.
- Accented words are one word however they were typed.

A second review, of the afternoon's changes, found four small bugs in the new rules. All fixed, with tests where a test could pin them:
- A pat that came a moment late was credited to the right action, but the next guess was then let off as if it had been patted.
- A scold marked the wrong action as "tried" when it came just as the pet switched.
- With "wake up" and "up" both known, "please wake up" was split in the wrong place.
- With its memory full, a new sentence could push out its own first word to make room for its last.

It also raised three things I agreed with and changed: loading now checks every field of a save, a new command lets go of the thing the last word was about (so "push" said straight after naming the pet isn't taken as a second name), and a half-learned lump like "push ball" is dropped once it knows "ball".

A third review, of the health loop, found three small bugs. None showed with the default numbers; all are fixed, with tests:
- A pet whose genes had the "ill below" and "well above" levels the wrong way round would flip between ill and well every tick.
- "Was that meal worth it?" was judged by the reward, which depends on the pet's genes, instead of by how hungry it was.
- A meal that followed a click on the food could be logged as "fed itself, without being told". The pet now remembers whether you had a hand in each choice.

Also from that review: a save with a health level out of range is refused, and the hint for an ill pet no longer says "give it a minute" while it is still too hungry to mend.
