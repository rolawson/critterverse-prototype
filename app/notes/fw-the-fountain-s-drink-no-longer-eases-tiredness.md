## FW: the fountain's drink no longer eases tiredness (11/30)

### What Rob saw
In his saved room (the 3D page's `rob-save-0659`, a pair, 2 hours left alone with his effect numbers and the harm dial), critter 0 drank from the endless fountain about once a minute (a drink every 54 s). The fountain never runs dry and its drink took the urn's cold-water refreshing (`tiredness -waterRefresh`, 0.3), so its tiredness stayed near zero (mean 13%) and it was asleep 0% of the two hours. Critter 1 (hunger 18, tired 32, asleep 11%) hardly drank from it. Rob: "Yes, take it off".

### The test
`gf.test.ts` ("a critter drinks from it..."): the expected drives no longer have `tiredness`, `a.drives.tiredness` is undefined, and five drinks leave a tired critter's tiredness where it was (0.7) while hunger still eases and the critter cools. `thirteenth.test.ts` and `h2b.test.ts` are about the urn's water (`waterByWarmth`, unchanged) and did not change.
Found by running everything: `feelings.test.ts` "a version 3 save still loads" is seed-bound (its comment already records two seed moves). On seed 2 it is now tired when "hungry" is taught, so no moment is clean; it passed on HEAD. Moved to seed 4 (3 and 5 fail too). Nothing else relied on the fountain's refreshing.

### The change
`core/world.ts` (the fountain's `eat`): dropped `tiredness: -g.world.waterRefresh`. Its drink still eases hunger by half the urn's (`FOUNTAIN_FILL_TIMES`), calms distress and fear, and cools the critter (`effects.ts`). The urn's cold water (`things/affordance.ts` `waterByWarmth`) is unchanged; `world.waterRefresh` stays for it. The drink's log note still reads "(cold and refreshing)"; left as it was.

### Measured (`npm run measure`, before and after on this branch; full output kept out of the repo)
Rows that move, full room, a newborn left alone 10 minutes: time lying down 3.0 to 5.7 s a minute (asleep 1.6 to 3.6 s), sleeps 0.13 to 0.30 a minute, mean tired at the end 0.18 to 0.26, median tiredness at a rest 0.21 to 0.31, share of rests below 0.3 tired 65% to 48%; where it lies down: bed up (14% to 19%). Same on the other rows (the pair, light touch, the player who reads the hints), and the roaming-room pair rows (lying down 2.3 to 5.2 s a minute). Deaths: 0 of 30 in every run, as before. About 85 other lines changed by a digit or two (teaching, burn and fright rates, the platform): the new trajectories, not rules that changed. `status/balance-measured.json` was also rerun (`-- balance`), so it now holds main's numbers as of a7dcd05 plus this change, not only FW's: 0 deaths alone and with a light touch.

### Rob's room, 3 seeds x 7,200 s, both critters (script in the scratchpad; the 3D page's own load and `step()` with effects.json and the dial)
| | tired | asleep | drinks | deaths |
|---|---|---|---|---|
| critter 0 before | 13% | 0% | one about every 54 s | none |
| critter 0 after | 31% (30, 30, 34) | 4.7% | about every 65 s (55 an hour) | seed 3: died of tiredness at 5,055 s (2 "dying" warnings) |
| critter 1 before | 32% | 11% | rare | none |
| critter 1 after | 32% | 12.5% | 1 in 2 hours | none |
Critter 0 after: hunger 9.6, bored 5.4, pain 0.8 (before 7, 7, 5), and it now sleeps, mostly by the can and the bed at the bed-and-fountain corner (537 s of sleep by the can, 180 by the bed, 46 at the fountain over the three runs). It still drinks about as often, but now only for hunger.

### What was not checked
Only one room, one save, 3 seeds: the death is 1 of 6 critter runs, a close call for Rob to weigh (levers: how fast it tires, how soon it sleeps tired). The 3D page itself was not opened, and nothing on the phone or the links was rebuilt. The Vercel and phone copies and the 3D link were not touched.
