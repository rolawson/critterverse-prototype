// STUB: builder C replaces the body (research/hearth-garden.md, section 11). The signature stays.
import { Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import type { AnimalKind } from './layout.ts';
import { RU } from './space.ts';

/** An animal or its home, its foot (or base) at the group's origin, facing +z. Options: how many fish in the bowl, what a bug carries. */
export function animal(kind: AnimalKind, opts: { fish?: number; carrying?: boolean; seed?: number } = {}): Group {
  void kind; void opts;
  const g = new Group();
  const m = new Mesh(new SphereGeometry(1.5 * RU, 10, 8), new MeshStandardMaterial({ color: '#3aa0a0' }));
  m.position.y = 1.5 * RU;
  g.add(m);
  return g;
}
