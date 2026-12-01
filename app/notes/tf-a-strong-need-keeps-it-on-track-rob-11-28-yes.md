## TF: a strong need keeps it on track (Rob, 11/28: "Yes, build")

Rob asked whether narrowing focus belongs to tiredness alone. It doesn't, so NP's `tiredFocus`, and the narrow patch after it (hunger 0.6 to 0.9 loosening the tired focus, f3d86e1), are replaced by one rule (`decide.ts`, `strongestFeeling`, `needCalm`, `strength`, `focusedInputs`).

- **Any strong need** (hungry, tired, scared, sore, lonely: `FOCUS_NEEDS`) makes it less distractible. Awake, what catches its eye (near, moving, giving off, just happening, a tap) and where its eye wanders by chance count for 1 − `needFocus` × how strong its strongest need is. Your words aren't damped.
- **The strongest need decides, and it keeps to what helped that need.** Damping the eye-catchers alone wasn't enough. It lets what it learned for every feeling count for more, the bed's pull included when it is starving. In the Hearth that left 16 of 90 dying, against 5 with the next step. So, only for scoring where it looks, the strongest need's learned pulls (its feeling's inputs to the attention tract) count in full and every other feeling's count for the same 1 − `needFocus` × strength. A critter hungrier than it is tired keeps to where it learned food is, not the bed. Learning still sees every feeling as it is (`attentionInputs` is unchanged), and nothing pulls it to any thing. What it keeps to is only what it learned.
- **Boredom works the other way.** Bored more than it needs anything, the eye-catchers count for 1 + `boredWiden` × how strong its boredom is, so it is drawn to the new.
- **Upset is neither.** Its low state (anger: reduced discernment) already does its part.
- **Rob's "Reduced States" note, where it bears on attention.** Scared that has become trauma is "reduced habit", so fear no longer keeps it on track. Bored that has become depression is "reduced looking, increased habit", so boredom no longer widens its eye and keeps it on track like a need instead. Both follow his note over the plain rule.
- **Strong means strong** (differs from the brief, which kept NP's straight line from 0). Below `strongFrom` nothing changes. From there to 1, the focus or the widening grows in a straight line. With a straight line from 0, a newborn's everyday hunger (0.15), loneliness (0.3) and boredom (0.4) were always narrowing or widening its eye. Flat pairs lost 16 of 120, against 8 with the rule off, and ten teaching tests broke. From 0.4, flat pairs lose 8 of 120 and roaming pairs 5.

| Number (`genome.ts`, `brain`) | Default |
|---|---|
| `needFocus`: how much less the eye-catchers and the other feelings' pulls count, at a need's fullest (was `tiredFocus`) | 0.6 (0: off) |
| `boredWiden`: how much more the eye-catchers count, at boredom's fullest | 0.5 (0: off) |
| `strongFrom`: a feeling is strong from here up | 0.4 |

An old save's `tiredFocus` is ignored, and the new numbers load as the defaults.

**Never its name, however far the name wore (`language.ts`).** `pairsWithCry` refused a word that was its name, or still carried a little of it (`who[SELF] > quietBelow`). A scolding could wear a name below that, and then the old name could become the scold word. Now a word remembers it was once its name (`wasName`, saved; old saves load without it), and an old name never pairs with a cry. A new bt test scolds a name below `quietBelow` and twelve times more, on three seeds. It failed before the fix and passes now.

### Measured (Rob's effect numbers, 75% dial, left alone, 20 minutes)

"Before" here is the branch with the narrow patch and the name fix. "Main" is the brief's figures.

| | main | before | TF |
|---|---|---|---|
| The Hearth, 90 seeds (`deaths.ts`) | 23 | 15 | **7** (rule off: 7) |
| `balance` (flat), of 30 | 1 | 0 | 1 |
| `balance pair` | 4 | 5 | 5 |
| `balance roam` | 0 | 0 | 1 |
| `balance roam pair` | 1 | 2 | 2 |
| `balance hearth` | 8 | 6 | 2 |
| `balance hearth pair` | 1 | 7 | 6 |
| NP rates, pairs, 60 seeds (120 critters): flat / roaming | | | 8 / 5 (rule off: 8 / 9) |

No balance run with a light touch got worse by more than one (0 or 1 of 30 in each).

NP's rates (`scripts/np.ts rates`, 30 seeds), before then after. Failed eat tries a minute: flat 1.06 / 1.03, roaming 0.96 / 1.03, roaming pair 1.03 / 1.05, flat pair 1.05 / 1.05. Meals: 0.65 / 0.61, 0.68 / 0.73, 0.63 / 0.68, 0.59 / 0.60. Bounces: 0.10 / 0.09, 0.08 / 0.08, 0.06 / 0.07, 0.07 / 0.09. Died: 0 / 1, 0 / 1, 3 / 2 of 60, 6 / 6 of 60. Tired and awake, its eye on what eased tiredness before: 38% / 34% flat, 33% / 32% roaming.

BT's measures (`scripts/bt.ts all`, 30 seeds) are the same, give or take one. Fix C1 fixed in one round went from 26 to 28. "No eat fountain" started eating in 7 of 30, from 6.

Starving with no food, 40 seeds: 3 die of tiredness first (2 before).

### Tests changed (on purpose)

- `np.test.ts`: NP 3's tests rewritten for the rule: strength from `strongFrom`; every need; the strongest decides and upset doesn't count; hungrier than tired keeps to hunger's pulls; boredom widens; trauma and depression; both numbers 0 switch it off.
- `bt.test.ts`: the new name test. "A feeling word tapped once": the name is no lower afterwards, rather than unchanged to six places (it says its own name in between, which firms it a little).
- `feelings.test.ts`: the calm pet has `needFocus` and `boredWiden` off. The version 3 save uses seed 7, not 5. On 5 and 6, very hungry with no food about, it drops off to sleep as "hungry" is said, and the word lands on sleeping.
- `twocritters.test.ts`, swats and nips: twelve seeds, not six. A strong need keeps its eye off the other critter, so they meet less.
- `health.test.ts`, the stupor: seed 4, not 3 (3 now dies of tiredness first).
- `uses.test.ts`, in play: seed 9 added. In their first five minutes, seeds 1 to 5 now eat the soup, not the bread.

**Not checked:** taught critters over a long play (only BT's scripted rows); the Garden branch; a real phone; anything on screen (nothing drawn changed). The machine had a load average of 200 to 570 throughout, so timings are slow, and the timeouts in the full suite were rerun alone.
