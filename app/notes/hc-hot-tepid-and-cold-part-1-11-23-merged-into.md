## HC: hot, tepid and cold, part 1 (11/23, merged into main 11/24)

Rob played on his phone and his two critters were cold, hungry, tired and languid. Read from his play records and his save (30 minutes, two critters), then his save run forward with nobody playing:

- **Cold and hungry was the soup.** His bowl stood under the unlit pot, which kept it full of cold soup (0.1, where the room is 0.5). A bowl moved a body 0.04 and took 160 s or more to wear off; they ate more than one a minute. Cold 67% of the time, 0% with the bowl taken away. Cold, hunger climbs up to 1.5 times as fast.
- **Tired was mostly jumping:** half of it; walking and pushing or hitting about a sixth each. 19 of 20 jumps were at nothing bouncy (each other, the fountain), because a jump on nothing eased boredom as much as the bed's (0.08) and cost the same.
- **Languor** starts at 0.7 and they nod off at 0.6, about 16 s later at that pace. Not changed here.

Rob's answer, 11/23: "unlit pot is tepid. but the fan should make it go cold, just as the torch makes it go hot".

| What | Was | Now |
|---|---|---|
| The pot left alone | cold after 3 minutes, for good | tepid (`potRest`), no heat or cold |
| After the torch | hot 50 s, tepid 2 min | hot 5 min, then tepid (`cauldronCoolHalfSec` 240) |
| Under the turning fan (12 steps) | nothing | cold in 30 s, then 5 min back to tepid; it cools the air as a hot one warms it. Torch and fan both: no change |
| The lit pot's burn | 0.9 | 0.3 |
| Tepid and cold soup | heal as hot does | fill, upset −0.04; cold also tiredness −0.08, boredom +0.05. Only hot heals and mends |
| Food's pull on its body | 0.1 of how far from the middle | 0.04, and nothing while tepid |
| Its body's own pace | 0.00025 a second | 0.0005 |
| The fan on a hot body | about 9 min to the band | about as fast as the torch warms a cold one (`cooledBy`) |
| The ice box, on | cools only what is in it | and the air: −0.15 within 15 steps |
| Holding the bowl at the pot, the urn at the fountain | nothing | fills in 2 s (`heldFillSec`); a full one is swapped for fresh |
| A jump on nothing | effort 1, boredom −0.08 | effort 0.15, boredom −0.02 |
| Bed, trampoline | boredom −0.08, −0.15 | bed −0.2 and upset −0.1, trampoline −0.35; the effort of a hard burst (1 and 1.5), as before |
| Walking | 0.0002 a unit | 0.0001 |

- **Saves are version 20.** A version 19 save's pot is tepid unless it was hotter, and its critters take today's numbers (`RETUNED_V19`), so Rob's own two do.
- **Measured** (harm dial 75%, nobody playing): Rob's save, 12 runs of 15 minutes: cold 67% to 0%, asleep 10% to 10%, tiredness rises 0.63 to 0.33 % a second. 40 newborn pairs, 20 minutes: asleep 11% to 8%, languor 12% to 6%, 43 to 30 of 80 die. Newborns alone, 300, 20 minutes: 52 die (5.2 of 30, inside Rob's 2 to 6; 81 of 300 on the same seeds before). A word every 30 s with care: 0 of 30. Taught nonstop: 21 of 30 (20 before), of falls and soreness as before. Dashboard's 30: 5 alone, 0 light touch.
- **Why his pair doesn't sleep less:** a cold bowl took 0.08 off their tiredness, and they ate one a minute. Tepid pot alone, they slept twice as much (20%); the light jumps bring it back to 10%.
- **The pot kept hot or cold the whole time** with the bowl under it: his pair is hot 64% or cold 55% of the time. That is the torch or fan left on.
- **Not better:** bouncing is still rare (bed 0.5 a minute, trampoline near 0): the trampoline stands away from where they live.
- **Left as it was:** Rob's own numbers in `effects.json` (hot soup fills 0.2, so tepid and cold fill more, 0.3; the trampoline eases upset 0.23), the fountain's water (cold, Rob 11/22), cold water's −0.3 tiredness.
- **Checked:** 825 tests (13 new, `hc.test.ts`), the dashboard's 24; the built game in a browser: the pot cold (ice), hot (steam, embers), and an empty bowl filled in the hand over it. The marks are shapes (steam, ice, embers), not colour. Not seen: the phone, the urn at the fountain on screen (tested in the sim).
- **Fixed on the way:** the urn's card said the fountain's water is tepid; it has been cold since H3. The dashboard's picture of the unlit pot had ice on it.
