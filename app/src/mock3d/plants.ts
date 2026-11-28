// STUB: builder C replaces the bodies (research/hearth-garden.md, section 11). The signatures stay.
import { ConeGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import type { PlantKind, ProduceKind } from './layout.ts';
import { RU } from './space.ts';

/** A plant of a kind at one of its stages (layout.ts PLANT_STAGES), its foot at the group's origin. `seed` varies it a little. */
export function plant(kind: PlantKind, stage: string, seed = 0): Group {
  void kind; void stage; void seed;
  const g = new Group();
  const m = new Mesh(new ConeGeometry(3 * RU, 10 * RU, 8), new MeshStandardMaterial({ color: '#6a9a4a' }));
  m.position.y = 5 * RU;
  g.add(m);
  return g;
}

/** A loose thing: picked, fallen, or in the basket (an apple, a tomato, a cob, a seed bag, a rose, a honey jar...). */
export function produce(kind: ProduceKind, stage: string, seed = 0): Group {
  void kind; void stage; void seed;
  const g = new Group();
  const m = new Mesh(new SphereGeometry(1.6 * RU, 10, 8), new MeshStandardMaterial({ color: '#d08040' }));
  m.position.y = 1.6 * RU;
  g.add(m);
  return g;
}
