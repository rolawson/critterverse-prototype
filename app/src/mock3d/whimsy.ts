// STUB: a builder replaces the bodies (research/hearth-garden.md, section 12a). Signatures stay. Room units, scaled by RU
// inside; each shape's foot or base is at its group's origin and it faces +z, unless the line says otherwise.
import { Group } from 'three';

/** A slide: its foot at the origin, running back along -z for `run` and rising to `drop` at its top. */
export function slide(run: number, drop: number): Group { void run; void drop; return new Group(); }
/** A bouncing mushroom stool (about 6 high). */
export function mushroomStool(seed = 0): Group { void seed; return new Group(); }
/** A jar lantern: the origin is where it hangs from; the jar hangs about 4 below. Glows at night (it adds its own night hook). */
export function jarLantern(seed = 0): Group { void seed; return new Group(); }
/** A gong in a little wooden frame (about 14 high). */
export function gong(): Group { return new Group(); }
/** A pulley: a post `high` tall with a wheel at the top and a rope down to a basket hanging at about half height. */
export function pulley(high: number): Group { void high; return new Group(); }
/** A round root-cellar hatch flush with the floor, a ring handle, propped a little open. */
export function cellarHatch(): Group { return new Group(); }
/** A rain barrel with a rain chain of little cups hanging above it, `chain` high. */
export function rainBarrel(chain: number): Group { void chain; return new Group(); }
