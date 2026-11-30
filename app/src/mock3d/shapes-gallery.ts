// The HT shapes gallery (app/shapes.html): every shape from ht-shapes.ts in every state, day and night side by side, each
// with its draw cost. Look only. URL: ?see=deutan|gray (the red-green and grey views), ?still=1 (no motion, for screenshots
// at a fixed moment: &t= seconds).

import { Box3, CircleGeometry, Color, DirectionalLight, Group, HemisphereLight, Matrix4, Mesh, MeshStandardMaterial, OrthographicCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three';
import type { Object3D } from 'three';
import { animal } from './animals.ts';
import {
  CANDLE_LANTERN,
  FEEDER,
  STARFLY_JAR,
  apple,
  blurWarb,
  bounceStool,
  brassicaHead,
  brassicaLeaf,
  candleLantern,
  cornCob,
  datulip,
  flapStarfly,
  flickerCandle,
  flutterBee,
  flyingBee,
  glowStarfly,
  honey,
  honeyJar,
  hoveringWarb,
  instanced,
  leafPlatform,
  ownStarLight,
  poseDatulip,
  poseLeaf,
  potRose,
  spinDayflower,
  spinningDayflower,
  starfly,
  starflyJar,
  stoolSeat,
  sweetMelon,
  warbFeeder,
} from './ht-shapes.ts';
import { APPLE_SPOTS, appleTree, plant, produce, wrap } from './plants.ts';
import { RU, nightHooks } from './space.ts';
import { mushroomStool } from './whimsy.ts';

const asked = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setScissorTest(true);
renderer.autoClear = false;

const scene = new Scene();
const DAY = { sky: '#bfe0f5', hemiSky: '#eaf4ff', hemiGround: '#d6c08e', hemi: 1.45, sun: '#fff0d4', sunI: 2.5 };
const NIGHT = { sky: '#1b2340', hemiSky: '#53609a', hemiGround: '#272c44', hemi: 0.55, sun: '#a9bcff', sunI: 0.55 };
const hemi = new HemisphereLight(DAY.hemiSky, DAY.hemiGround, DAY.hemi);
// Soft light from the upper left, as the mock-up and the game.
const sun = new DirectionalLight(DAY.sun, DAY.sunI);
sun.position.set(-18, 34, 14);
scene.add(hemi, sun);

function light(night: boolean): void {
  const L = night ? NIGHT : DAY;
  hemi.color.set(L.hemiSky);
  hemi.groundColor.set(L.hemiGround);
  hemi.intensity = L.hemi;
  sun.color.set(L.sun);
  sun.intensity = L.sunI;
  for (const h of nightHooks) h(night);
}

// Grounds under the shapes: grass (the Garden, the courtyard), the Hearth's floor, or the crown's dark green behind (the leaf).
const GROUNDS = {
  grass: new MeshStandardMaterial({ color: '#86a85c', roughness: 1 }),
  floor: new MeshStandardMaterial({ color: '#c49a6c', roughness: 0.95 }),
  crown: new MeshStandardMaterial({ color: '#5b8c45', roughness: 0.9 }),
};
const ground = new Mesh(new CircleGeometry(1, 40), GROUNDS.grass);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

interface Cell {
  title: string;
  state: string;
  make: () => Object3D;
  anim?: (o: Object3D, t: number, night: boolean) => void;
  ground?: keyof typeof GROUNDS | 'none';
  /** How far below the shape's origin the ground lies (room units; a hanging thing's or the leaf's). */
  below?: number;
}
interface Live extends Cell {
  obj: Object3D;
  el: HTMLElement;
  view: HTMLElement;
  centre: Vector3;
  size: Vector3;
  cost: HTMLElement;
}

const hang = (g: Group, h: number): Group => {
  const o = new Group();
  g.position.y = -h * RU;
  o.add(g);
  return o;
};

const SECTIONS: { name: string; cells: Cell[] }[] = [
  {
    name: '1. The leaf (the floating platform)',
    cells: [
      { title: 'Leaf', state: 'empty, bobbing', make: () => leafPlatform(), anim: (o, t) => poseLeaf(o as Group, t), below: 19.2 },
      { title: 'Leaf', state: 'a critter at its right end: tips toward it', make: () => leafPlatform(), anim: (o, t) => poseLeaf(o as Group, t, { x: 11, z: 0 }), below: 19.2 },
      { title: 'Leaf', state: 'over the crown (dark green)', make: () => leafPlatform(), anim: (o, t) => poseLeaf(o as Group, t), ground: 'crown', below: 19.2 },
    ],
  },
  {
    name: '2. The mushroom stool',
    cells: [
      { title: 'Stool', state: 'at rest; a dot marks its seat', make: () => withSeat(mushroomStool(1)), ground: 'floor' },
      { title: 'Stool', state: 'bouncing: squash and spring back', make: () => withSeat(mushroomStool(1)), anim: (o, t) => bounceStool(o.children[0] as Group, t % 1.8), ground: 'floor' },
    ],
  },
  {
    name: '3, 4. The two lanterns',
    cells: [
      { title: 'Candle lantern', state: 'lit: flame flickers', make: () => candleLantern(true), anim: (o, t) => flickerCandle(o as Group, t), ground: 'floor' },
      { title: 'Candle lantern', state: 'unlit', make: () => candleLantern(false), ground: 'floor' },
      { title: 'Candle lantern', state: 'lit, hanging from a hook', make: () => hang(candleLantern(true), CANDLE_LANTERN.hang), anim: (o, t) => flickerCandle(o.children[0] as Group, t, 2), below: 14 },
      { title: 'Starfly jar', state: 'empty: a plain corked jar', make: () => starflyJar(false), ground: 'floor' },
      { title: 'Starfly jar', state: 'with a starfly: swells and fades at night', make: () => ownStarLight(starflyJar(true)), anim: (o, t, n) => glowStarfly(o as Group, t, 0, n), ground: 'floor' },
      { title: 'Starfly jar', state: 'with a starfly, hanging', make: () => hang(starflyJar(true), STARFLY_JAR.hang), anim: (o, t, n) => glowStarfly(o.children[0] as Group, t, 1, n), below: 16 },
      {
        title: 'Side by side',
        state: 'candle lantern, starfly jar',
        make: () => {
          const g = new Group();
          const a = candleLantern(true);
          a.position.x = -2.6 * RU;
          const b = ownStarLight(starflyJar(true));
          b.position.x = 2.6 * RU;
          g.add(a, b);
          return g;
        },
        anim: (o, t, n) => {
          flickerCandle(o.children[0] as Group, t);
          glowStarfly(o.children[1] as Group, t, 0, n);
        },
        ground: 'floor',
      },
    ],
  },
  {
    name: '5. The sweet melon',
    cells: [
      { title: 'Melon', state: 'whole, on its vine', make: () => sweetMelon('vine') },
      { title: 'Melon', state: 'whole, picked', make: () => sweetMelon('whole') },
      { title: 'Melon', state: 'cracked: 3 eats left', make: () => sweetMelon(3) },
      { title: 'Melon', state: '2 eats left', make: () => sweetMelon(2) },
      { title: 'Melon', state: '1 eat left', make: () => sweetMelon(1) },
      { title: 'Melon', state: 'all eaten: rinds', make: () => sweetMelon(0) },
    ],
  },
  {
    name: '6. Apples',
    cells: [
      { title: 'Apples, fallen', state: 'unripe, ripe, overripe', make: () => row([apple('unripe'), apple('ripe'), apple('overripe')], 7) },
      { title: 'Apples, on the tree', state: 'unripe, ripe (the tree’s lighter shape)', make: () => row([apple('unripe', 'tree'), apple('ripe', 'tree')], 6) },
      { title: 'Apple tree', state: 'bare, 20 apples instanced at its own spots (4 low)', make: () => treeWithInstancedApples() },
    ],
  },
  {
    name: '7. Roses',
    cells: [
      { title: 'Rose bush', state: 'buds', make: () => plant('rosebush', 'buds') },
      { title: 'Rose bush', state: 'bloom', make: () => plant('rosebush', 'bloom') },
      { title: 'Picked rose', state: 'three kinds: pale full, mid, dark open', make: () => row([0, 1, 2].map((k) => produceRose(k)), 5) },
      { title: 'Rose in a pot', state: 'three kinds', make: () => row([0, 1, 2].map((k) => potRose(k)), 6), ground: 'floor' },
    ],
  },
  {
    name: '8. Corn',
    cells: [
      { title: 'Corn', state: 'sprout, young, tall, with cobs', make: () => row(['sprout', 'young', 'tall', 'cobs'].map((s) => plant('corn', s)), 8) },
      { title: 'Cob', state: '4, 3, 2, 1 bites left, then the bare core', make: () => row(([4, 3, 2, 1, 0] as const).map((b) => cornCob(b)), 4, true) },
    ],
  },
  {
    name: '9. Brassica',
    cells: [
      { title: 'Brassica', state: 'leaves; 2 picked; 4 picked', make: () => row(['leaves', 'leaves-2', 'leaves-4'].map((s) => plant('brassica', s)), 13) },
      { title: 'Brassica', state: 'head; head picked; flowering', make: () => row(['head', 'cut', 'flowering'].map((s) => plant('brassica', s)), 13) },
      { title: 'Picked', state: 'a leaf, a head', make: () => row([brassicaLeaf(), brassicaHead()], 7) },
    ],
  },
  {
    name: '10. The datulip',
    cells: [{ title: 'Datulip', state: 'day: a closed tulip; night: the pale datura', make: () => datulip(), anim: (o, _t, n) => poseDatulip(o as Group, n ? 1 : 0) }],
  },
  {
    name: '11. The bee, the hive, the honey',
    cells: [
      { title: 'Spotted bee', state: 'flying: wings flutter', make: () => flyingBee(), anim: (o, t) => flutterBee(o as Group, t), ground: 'none' },
      { title: 'Spotted bee', state: 'landed: wings still', make: () => flyingBee(), anim: (o, t) => flutterBee(o as Group, t, false) },
      { title: 'Bees', state: '16 instanced, wings fluttering', make: () => swarm('bee', 16), anim: (o, t) => swarmAnim(o, t), ground: 'none' },
      { title: 'Hive', state: 'with its honey jar beside it (3 of 6)', make: () => row([animal('hive'), honeyJar(3)], 9) },
      { title: 'Honey jar', state: '0 (empty), 1, 2, 3', make: () => row([0, 1, 2, 3].map((n) => honeyJar(n)), 4.6), ground: 'floor' },
      { title: 'Honey jar', state: '4, 5, 6 (full)', make: () => row([4, 5, 6].map((n) => honeyJar(n)), 4.6), ground: 'floor' },
      { title: 'A honey', state: 'one, to carry: a bit of comb', make: () => honey(), ground: 'floor' },
    ],
  },
  {
    name: '12. The humming warb and its nest',
    cells: [
      { title: 'Warb', state: 'hovering: wing blur shimmers', make: () => hoveringWarb(), anim: (o, t) => blurWarb(o as Group, t), ground: 'none' },
      { title: 'Warb', state: 'perched', make: () => hoveringWarb(), anim: (o, t) => blurWarb(o as Group, t, false) },
      { title: 'Nest', state: '0, 1, 2, 3 eggs', make: () => row([0, 1, 2, 3].map((n) => animal('nest', { eggs: n })), 7.5) },
    ],
  },
  {
    name: '13. The warb feeder',
    cells: [
      { title: 'Feeder', state: 'empty', make: () => hang(warbFeeder('empty'), 0), below: FEEDER.drop + 3, ground: 'none' },
      { title: 'Feeder', state: 'food in it', make: () => hang(warbFeeder('food'), 0), below: FEEDER.drop + 3, ground: 'none' },
      { title: 'Feeder', state: 'nectar: a quarter, half, full', make: () => row([0.25, 0.5, 1].map((l) => warbFeeder('nectar', l)), 6.5), below: FEEDER.drop + 3, ground: 'none' },
    ],
  },
  {
    name: '14. The starfly',
    cells: [
      { title: 'Starfly', state: 'resting: still; its light swells at night only', make: () => ownStarLight(starfly()), anim: (o, t, n) => glowStarfly(o as Group, t, 0, n) },
      { title: 'Starfly', state: 'flying', make: () => ownStarLight(starfly()), anim: (o, t, n) => {
          flapStarfly(o as Group, t, true);
          glowStarfly(o as Group, t, 2, n);
        }, ground: 'none' },
      { title: 'Starflies', state: '12 instanced, each light its own beat', make: () => swarm('starfly', 12), anim: (o, t, n) => swarmAnim(o, t, n), ground: 'none' },
    ],
  },
  {
    name: '15. The dayflower spin',
    cells: [{ title: 'Dayflower', state: 'spins slowly by day; still at night', make: () => spinningDayflower(), anim: (o, t, n) => spinDayflower(o as Group, t, n) }],
  },
];

// ---------- Small helpers for the cells ----------

function withSeat(stool: Group): Group {
  const g = new Group();
  g.add(stool);
  const dot = new Mesh(new CircleGeometry(0.5 * RU, 12), new MeshStandardMaterial({ color: '#1a3a6a' }));
  dot.rotation.x = -Math.PI / 2;
  dot.position.y = stoolSeat(stool) * RU + 0.02;
  dot.name = 'seat';
  g.add(dot);
  return g;
}
function row(items: Object3D[], gap: number, lay = false): Group {
  const g = new Group();
  items.forEach((o, i) => {
    // (Long things lying along x go side by side down the view instead.)
    const at = (i - (items.length - 1) / 2) * gap * RU;
    if (lay) o.position.set(at * 0.4, 0, at);
    else o.position.x = at;
    g.add(o);
  });
  return g;
}
function produceRose(kind: number): Object3D {
  return produce('rose', 'picked', kind);
}
function treeWithInstancedApples(): Group {
  const g = wrap(appleTree(false));
  const spots = APPLE_SPOTS;
  for (const state of ['ripe', 'unripe'] as const) {
    const list = spots.filter((s) => s.state === state);
    const inst = instanced(apple(state, 'tree'), list.length);
    list.forEach((s, i) => inst.set(i, new Matrix4().compose(new Vector3(s.x * RU, s.y * RU, s.z * RU), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), s.turn), new Vector3(1, 1, 1))));
    g.add(inst.group);
  }
  return g;
}
type Swarm = ReturnType<typeof instanced> & { kind: 'bee' | 'starfly'; spots: Vector3[] };
function swarm(kind: 'bee' | 'starfly', n: number): Group {
  const inst = instanced(kind === 'bee' ? flyingBee() : starfly(), n) as Swarm;
  inst.kind = kind;
  inst.spots = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    inst.spots.push(new Vector3(Math.cos(a) * (kind === 'bee' ? 7 : 11) * RU, (2 + (i % 4) * 2.5) * RU, Math.sin(a) * 5 * RU));
  }
  inst.group.userData.swarm = inst;
  swarmAnim(inst.group, 0, false);
  return inst.group;
}
function swarmAnim(o: Object3D, t: number, night = false): void {
  const s = o.userData.swarm as Swarm;
  const m = new Matrix4();
  const local = new Matrix4();
  s.spots.forEach((p, i) => {
    m.compose(p, new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), i * 0.9), new Vector3(1, 1, 1));
    s.set(i, m);
    if (s.kind === 'bee') s.setPart('wings', i, m, local.makeScale(1, 0.35 + 0.65 * Math.abs(Math.sin(t * 40 + i)), 1));
    else {
      const a = Math.sin(t * 34 + i) * 0.55;
      s.setPart('wingL', i, m, local.makeRotationZ(-a));
      s.setPart('wingR', i, m, local.makeRotationZ(a));
      const k = 0.5 - 0.5 * Math.cos((t / 4) * Math.PI * 2 + i * 1.7);
      s.setPart('light', i, m, local.makeScale(night ? 0.45 + 0.9 * k : 0.9, night ? 0.45 + 0.9 * k : 0.9, night ? 0.45 + 0.9 * k : 0.9));
    }
  });
}

// ---------- Build the page ----------

const grid = document.getElementById('grid')!;
// (?only=3 shows one section; ?big=1 draws the cells larger, for looking closely.)
const only = Number(asked.get('only')) || 0;
if (asked.get('big') === '1') {
  document.documentElement.style.setProperty('--cell', '560px');
  document.documentElement.style.setProperty('--view', '400px');
}
const live: Live[] = [];
for (const sec of SECTIONS) {
  if (only && !sec.name.split(/[.,]/).map((x) => x.trim()).includes(String(only))) continue;
  const h = document.createElement('h2');
  h.textContent = sec.name;
  grid.appendChild(h);
  const r = document.createElement('div');
  r.className = 'row';
  grid.appendChild(r);
  for (const c of sec.cells) {
    const el = document.createElement('div');
    el.className = 'cell';
    el.innerHTML = `<div class="view"><span class="tag d">day</span><span class="tag n">night</span></div><div class="cap"><b></b><span></span><br /><small></small></div>`;
    el.querySelector('b')!.textContent = c.title;
    el.querySelector('span:not(.tag)')!.textContent = c.state;
    r.appendChild(el);
    const obj = c.make();
    obj.visible = false;
    scene.add(obj);
    c.anim?.(obj, 0, false);
    obj.updateMatrixWorld(true);
    const box = new Box3().setFromObject(obj);
    const centre = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    live.push({ ...c, obj, el, view: el.querySelector('.view')!, centre, size, cost: el.querySelector('small')! });
  }
}

// ---------- Drawing ----------

const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 200);
const look = new Vector3(-0.32, 0.5, 1).normalize();

/** The half height that fits the shape in a view this wide for its height. */
function halfFor(c: Live, aspect: number): number {
  return Math.max((Math.hypot(c.size.x, c.size.z) * 0.56) / aspect, c.size.y * 0.66, 0.25);
}
function frame(c: Live, aspect: number): void {
  const half = halfFor(c, aspect);
  camera.left = -half * aspect;
  camera.right = half * aspect;
  camera.top = half;
  camera.bottom = -half;
  camera.position.copy(c.centre).addScaledVector(look, 60);
  camera.lookAt(c.centre);
  camera.updateProjectionMatrix();
}

function show(c: Live, night: boolean, t: number): void {
  c.obj.visible = true;
  c.anim?.(c.obj, t, night);
  const g = c.ground ?? 'grass';
  ground.visible = g !== 'none';
  if (g !== 'none') ground.material = GROUNDS[g];
  ground.position.set(c.centre.x, -(c.below ?? 0) * RU, c.centre.z);
  ground.scale.setScalar(Math.max(c.size.x, c.size.z, c.size.y) * 3);
}

/** What one shape costs to draw, by day and by night: the renderer's own count with only that shape showing. */
function measure(c: Live): string {
  const out: string[] = [];
  for (const night of [false, true]) {
    light(night);
    c.obj.visible = true;
    c.anim?.(c.obj, 0, night);
    ground.visible = false;
    frame(c, 1);
    renderer.setViewport(0, 0, 4, 4);
    renderer.setScissor(0, 0, 4, 4);
    renderer.render(scene, camera);
    out.push(`${renderer.info.render.calls} draws, ${(renderer.info.render.triangles / 1000).toFixed(1)}k tris`);
    c.obj.visible = false;
  }
  return out[0] === out[1] ? out[0]! : `day ${out[0]}; night ${out[1]}`;
}
for (const c of live) c.cost.textContent = measure(c);
(window as unknown as { htCosts?: unknown }).htCosts = live.map((c) => ({ title: c.title, state: c.state, cost: c.cost.textContent }));

let still = asked.get('still') === '1';
const fixedT = Number(asked.get('t')) || 1.3;
const stillBtn = document.getElementById('still')!;
stillBtn.setAttribute('aria-pressed', String(still));
stillBtn.addEventListener('click', () => {
  still = !still;
  stillBtn.setAttribute('aria-pressed', String(still));
});

function setSee(see: string): void {
  document.documentElement.className = see === 'normal' ? '' : see;
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-see]')) b.setAttribute('aria-pressed', String(b.dataset.see === see));
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-see]')) b.addEventListener('click', () => setSee(b.dataset.see!));
setSee(['deutan', 'gray'].includes(asked.get('see') ?? '') ? asked.get('see')! : 'normal');

const sky = { day: new Color(DAY.sky), night: new Color(NIGHT.sky) };
const t0 = performance.now();
function draw(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) renderer.setSize(w, h, false);
  renderer.setScissor(0, 0, w, h);
  renderer.setViewport(0, 0, w, h);
  renderer.setClearColor('#efe6d6', 0);
  renderer.clear();
  const t = still ? fixedT : (performance.now() - t0) / 1000;
  for (const night of [false, true]) {
    light(night);
    for (const c of live) {
      const r = c.view.getBoundingClientRect();
      if (r.bottom < 0 || r.top > h || r.width < 4) continue;
      const half = r.width / 2;
      const x = r.left + (night ? half : 0);
      renderer.setViewport(x, h - r.bottom, half, r.height);
      renderer.setScissor(x, h - r.bottom, half, r.height);
      renderer.setClearColor(night ? sky.night : sky.day, 1);
      renderer.clear();
      show(c, night, t);
      frame(c, half / r.height);
      renderer.render(scene, camera);
      c.obj.visible = false;
    }
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
