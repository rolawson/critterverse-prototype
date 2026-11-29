// The gate in the Hearth's fence (GF, research/gf-garden-finish.md section 5): open, shut or locked, saved as the gate
// thing's state, open to start with. Open, the fence's gap is a gap (fences.ts `fencesOf`); shut or locked, nobody
// crosses, critters and shuffle bugs alike (bugs no longer climb the fence: Rob, 11/29, "Gate should block shufflebugs
// from climbing over"). You open, shut, lock and unlock it with its two picture buttons; a critter at a shut gate can
// push it open (classes.ts 'shut gate', learned as it learns any push), but a locked one's latch is up out of its reach.

import type { Critter, SimEvent, SimState, WorldObject } from '../types.ts';
import { setState } from '../room.ts';
import { noteLiving } from './state.ts';

export type GateState = 'open' | 'shut' | 'locked';

/** The gate, if the room has one. */
export function gateOf(s: SimState): WorldObject | undefined {
  return s.objects.find((o) => o.kind === 'gate');
}

function setGate(s: SimState, g: WorldObject, to: GateState, by: 'you' | number, ev: SimEvent[]): void {
  const was = g.state;
  if (was === to) return;
  setState(g, to);
  noteLiving(s, g, to === 'open' ? 'opened' : to === 'shut' ? (was === 'locked' ? 'unlocked' : 'shut') : 'locked', by);
  ev.push({ type: 'gate', tick: s.tick, state: to, by, ...(typeof by === 'number' ? { who: by } : {}) });
}

/** Your buttons: open (unlocking it if need be: you can reach the latch), shut, lock (shut too), unlock (still shut). */
export function gateCommand(s: SimState, act: 'open' | 'shut' | 'lock' | 'unlock', ev: SimEvent[]): void {
  const g = gateOf(s);
  if (!g) return;
  if (act === 'open') setGate(s, g, 'open', 'you', ev);
  else if (act === 'shut') {
    if (g.state === 'open') setGate(s, g, 'shut', 'you', ev);
  } else if (act === 'lock') setGate(s, g, 'locked', 'you', ev);
  else if (g.state === 'locked') setGate(s, g, 'shut', 'you', ev);
}

/** A critter pushed the shut gate (physical 'gate'): it swings open, unless it is locked. */
export function pushGate(s: SimState, me: Critter, g: WorldObject, ev: SimEvent[]): void {
  if (g.kind !== 'gate' || g.state !== 'shut') return;
  setGate(s, g, 'open', me.id, ev);
}
