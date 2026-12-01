## What's in the box

| Piece | Where | What it is |
|---|---|---|
| Genome | `src/core/genome.ts` | Every tunable number: drive rates, learning rates, instincts, appearance |
| Body | `src/core/chemistry.ts` | Five drives plus reward and punishment, as chemicals |
| World | `src/core/world.ts` | Three objects as data: what each gives off when acted on |
| Brain | `src/core/brain.ts` | Attention layer, decision layer, the learning rule |
| Language | `src/core/language.ts` | Word-to-thing links, hearing, pointing |
| Loop | `src/core/sim.ts` | `createSim(seed)` and `step(state, commands)` |
| Readout | `src/core/inspect.ts` | The "what it's thinking" summary |
| Scripted player | `src/core/testkit.ts` | Teaches like a person would, for tests and measurements |
| View | `src/view/` | Canvas room, text box, thinking panel |

The core never touches the browser. It is type-checked on its own with no browser types (`tsconfig.core.json`), so that stays true.
