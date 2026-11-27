// The bridge between the view and the simulation.
//
// The view only ever talks to a SimClient: it sends commands and receives frames.
// Today the simulation runs on the main thread (LocalSimClient). Because the core is
// plain data in, plain data out, a Web Worker version would post the same commands one
// way and the same frames the other, and the rest of the view would not change.
// A desktop wrapper for Steam would load this same page.

import { TICK_HZ, createSim, deserializeWithNotes, inspect, selectedCritter, serialize, step } from '../core/index.ts';
import type { Command, LoadNotes, RoomName, SimEvent, SimState, Thinking } from '../core/index.ts';

export interface Frame {
  /** Read-only by convention. The view never writes to it. */
  state: SimState;
  thinking: Thinking;
  /** Everything that happened since the last frame. */
  events: SimEvent[];
  /** How far we are between the last tick and the next, 0 to 1, for smooth drawing. */
  alpha: number;
  /** True on frames where at least one tick ran. */
  ticked: boolean;
}

export interface SimClient {
  send(command: Command): void;
  /** `onCrash` is told if the simulation ever throws; the client has already started a fresh pet. */
  start(onFrame: (frame: Frame) => void, onCrash?: (error: unknown) => void): void;
  setPaused(paused: boolean): void;
  setSpeed(multiplier: number): void;
  reset(seed: number): void;
  load(save: string): void;
  save(): string;
}

export class LocalSimClient implements SimClient {
  /** What loading the save changed (an old pet given an instinct it was born without). Null for a newborn. */
  readonly loadNotes: LoadNotes | null = null;
  private state: SimState;
  private queue: Command[] = [];
  private paused = false;
  private speed = 1;
  private accumulator = 0;
  private last = 0;

  /** The room a new game here is born into: the full room, unless the page says another (RR: the 3D page's roaming room). */
  private readonly room: RoomName;

  constructor(seedOrSave: number | string, room: RoomName = 'full') {
    this.room = room;
    if (typeof seedOrSave === 'string') {
      const loaded = deserializeWithNotes(seedOrSave);
      this.state = loaded.state;
      this.loadNotes = loaded.notes;
    } else this.state = createSim(seedOrSave, undefined, room);
  }

  send(command: Command): void {
    this.queue.push(command);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  setSpeed(multiplier: number): void {
    this.speed = multiplier;
  }

  reset(seed: number): void {
    this.state = createSim(seed, undefined, this.room);
    this.queue = [];
    this.accumulator = 0;
  }

  /** Carry on from a save (11/23: the kept copy of a pet this browser forgot). Throws, changing nothing, if it can't be read. */
  load(save: string): void {
    this.state = deserializeWithNotes(save).state;
    this.queue = [];
    this.accumulator = 0;
  }

  save(): string {
    return serialize(this.state);
  }

  start(onFrame: (frame: Frame) => void, onCrash?: (error: unknown) => void): void {
    const tickMs = 1000 / TICK_HZ;
    const loop = (now: number): void => {
      // Fixed timestep: real time is chopped into whole ticks. The simulation never sees
      // the frame rate, so it behaves the same on a fast or slow machine.
      const elapsed = this.last === 0 ? 0 : Math.min(250, now - this.last);
      this.last = now;
      const events: SimEvent[] = [];
      let ticked = false;
      let thinking: Thinking;
      try {
        if (!this.paused) {
          this.accumulator += elapsed * this.speed;
          while (this.accumulator >= tickMs) {
            const commands = this.queue;
            this.queue = [];
            for (const e of step(this.state, commands)) events.push(e);
            this.accumulator -= tickMs;
            ticked = true;
          }
        }
        thinking = inspect(this.state, selectedCritter(this.state));
      } catch (error) {
        // A broken save or a simulation bug must never freeze the page: start a newborn and carry on.
        this.reset((Date.now() % 1_000_000) | 0);
        events.length = 0;
        ticked = true;
        thinking = inspect(this.state, selectedCritter(this.state));
        onCrash?.(error);
      }
      // Keep the loop alive even if drawing a frame fails.
      requestAnimationFrame(loop);
      onFrame({
        state: this.state,
        thinking,
        events,
        alpha: this.paused ? 1 : this.accumulator / tickMs,
        ticked,
      });
    };
    requestAnimationFrame(loop);
  }
}
