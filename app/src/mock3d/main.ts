// The Hearth and the Garden mock-up page (research/hearth-garden.md, section 11). Look only: no game runs.
// URL: ?view=whole|hearth|garden &yaw= &pitch= (radians) &zoom= &night=1 &labels=0 &roof=0 &see=deutan|gray

import {
  BoxGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PCFShadowMap,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Material, Object3D } from 'three';
import { LABELS, LEVELS, PLACE } from './layout.ts';
import { at, nightHooks, roofs, RU, tall } from './space.ts';
import { buildHearth } from './hearth.ts';
import { buildGarden } from './garden.ts';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const asked = new URLSearchParams(location.search);

const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;

const scene = new Scene();
const DAY = { sky: '#bfe0f5', hemiSky: '#eaf4ff', hemiGround: '#d6c08e', hemi: 1.45, sun: '#fff0d4', sunI: 2.5 };
const NIGHT = { sky: '#1b2340', hemiSky: '#53609a', hemiGround: '#272c44', hemi: 0.55, sun: '#a9bcff', sunI: 0.55 };

const hemi = new HemisphereLight(DAY.hemiSky, DAY.hemiGround, DAY.hemi);
scene.add(hemi);
// Soft light from the upper left (DESIGN.md, "The room's things"); its shadow covers the whole place.
const sun = new DirectionalLight(DAY.sun, DAY.sunI);
const centre = at(PLACE.width / 2, PLACE.depth / 2);
sun.position.copy(centre).add(new Vector3(-18, 34, 14));
sun.target.position.copy(centre);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const reach = 30 * 1.4;
Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 170 });
sun.shadow.radius = 4;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

// The diorama's base: earth and rock under the whole place. The Hearth's floor and the Garden's ground sit on top (y 0).
const base = new Mesh(
  new BoxGeometry((PLACE.width + 8) * RU, 12 * RU, (PLACE.depth + 8) * RU),
  new MeshStandardMaterial({ color: '#9a7d5e', roughness: 0.95 }),
);
base.position.copy(at(PLACE.width / 2, PLACE.depth / 2, -6.2));
base.receiveShadow = true;
scene.add(base);

scene.add(buildHearth());
// (The fountain stands in the Hearth now, with today's things: HH.)
scene.add(buildGarden({ noFountain: true }));

// ---------- Camera: orthographic, turning round a point, as the game's 3D page ----------

const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
const VIEWS = {
  whole: { x: 126, z: 160, y: 10, half: 37 },
  hearth: { x: 126, z: 84, y: LEVELS.landing, half: 19 },
  garden: { x: 126, z: 244, y: 6, half: 23 },
} as const;
type ViewName = keyof typeof VIEWS;
const target = new Vector3();
let half = 37;
let yaw = Number(asked.get('yaw')) || 0;
let pitch = Math.min(1.45, Math.max(0.2, Number(asked.get('pitch')) || 0.62));
let zoom = Math.min(4, Math.max(0.5, Number(asked.get('zoom')) || 1));

function setView(name: ViewName): void {
  const v = VIEWS[name];
  target.copy(at(v.x, v.z, v.y));
  half = v.half;
  for (const b of document.querySelectorAll<HTMLButtonElement>('#bar [data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === name));
}
const firstView = (asked.get('view') ?? 'whole') as ViewName;
setView(firstView in VIEWS ? firstView : 'whole');

function placeCamera(): void {
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  const aspect = w / h;
  // On a tall phone screen the place's width decides; on a wide one its height.
  const halfH = Math.max(half / zoom, half / zoom / aspect * 0.9);
  camera.left = -halfH * aspect;
  camera.right = halfH * aspect;
  camera.top = halfH;
  camera.bottom = -halfH;
  camera.updateProjectionMatrix();
  const d = 150;
  camera.position.set(
    target.x + d * Math.cos(pitch) * Math.sin(yaw),
    target.y + d * Math.sin(pitch),
    target.z + d * Math.cos(pitch) * Math.cos(yaw),
  );
  camera.lookAt(target);
}

function resize(): void {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  placeCamera();
}
window.addEventListener('resize', resize);
resize();

// Drag to turn; two fingers to pinch and slide; the wheel zooms.
const pointers = new Map<number, { x: number; y: number }>();
let pinch = 0;
let mid = { x: 0, y: 0 };
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture?.(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) [pinch, mid] = twoFingers();
});
canvas.addEventListener('pointermove', (e) => {
  const was = pointers.get(e.pointerId);
  if (!was) return;
  if (pointers.size === 1) {
    yaw -= (e.clientX - was.x) * 0.008;
    pitch = Math.min(1.45, Math.max(0.2, pitch + (e.clientY - was.y) * 0.006));
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [apart, now] = twoFingers();
    if (pinch > 0) zoom = Math.min(4, Math.max(0.5, (zoom * apart) / pinch));
    // Slide the point it turns round, along the ground, by how far the fingers' middle moved.
    const per = (camera.top - camera.bottom) / (canvas.clientHeight || 1);
    const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const back = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    target.addScaledVector(right, -(now.x - mid.x) * per).addScaledVector(back, -(now.y - mid.y) * per / Math.max(0.3, Math.sin(pitch)));
    pinch = apart;
    mid = now;
  }
});
const lift = (e: PointerEvent): void => {
  pointers.delete(e.pointerId);
  pinch = 0;
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoom = Math.min(4, Math.max(0.5, zoom * Math.exp(-e.deltaY * 0.0015)));
}, { passive: false });
function twoFingers(): [number, { x: number; y: number }] {
  const [a, b] = [...pointers.values()];
  return [Math.hypot(a.x - b.x, a.y - b.y), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }];
}

// ---------- Buttons ----------

for (const b of document.querySelectorAll<HTMLButtonElement>('#bar [data-view]')) {
  b.addEventListener('click', () => {
    setView(b.dataset.view as ViewName);
    zoom = 1;
  });
}

let night = false;
function setNight(on: boolean): void {
  night = on;
  const t = on ? NIGHT : DAY;
  scene.background = new Color(t.sky);
  document.body.style.background = t.sky;
  hemi.color.set(t.hemiSky);
  hemi.groundColor.set(t.hemiGround);
  hemi.intensity = t.hemi;
  sun.color.set(t.sun);
  sun.intensity = t.sunI;
  // At night the moon comes from the other side, higher.
  sun.position.copy(centre).add(on ? new Vector3(16, 40, -6) : new Vector3(-18, 34, 14));
  for (const f of nightHooks) f(on);
  document.getElementById('night')!.setAttribute('aria-pressed', String(on));
}
document.getElementById('night')!.addEventListener('click', () => setNight(!night));
setNight(asked.get('night') === '1');

// The tree's crown is the courtyard's roof and starts shown; the Roof button cuts it away to show the bedroom.
let roofOn = asked.get('roof') !== '0';
function setRoof(on: boolean): void {
  roofOn = on;
  for (const r of roofs) r.visible = on;
  document.getElementById('roof')!.setAttribute('aria-pressed', String(on));
}
document.getElementById('roof')!.addEventListener('click', () => setRoof(!roofOn));
setRoof(roofOn);

const labelBox = document.getElementById('labels')!;
const labelEls = LABELS.map((l) => {
  const el = document.createElement('div');
  el.className = 'lab';
  el.innerHTML = `<b></b><span></span>`;
  el.querySelector('b')!.textContent = l.text;
  el.querySelector('span')!.textContent = l.sub;
  labelBox.appendChild(el);
  return { el, spot: at(l.x, l.z, l.y) };
});
let labelsOn = asked.get('labels') !== '0';
function setLabels(on: boolean): void {
  labelsOn = on;
  labelBox.style.display = on ? '' : 'none';
  document.getElementById('labelsBtn')!.setAttribute('aria-pressed', String(on));
}
document.getElementById('labelsBtn')!.addEventListener('click', () => setLabels(!labelsOn));
setLabels(labelsOn);

const SEEING = ['normal', 'deutan', 'gray'] as const;
let seeing = Math.max(0, SEEING.indexOf((asked.get('see') ?? 'normal') as (typeof SEEING)[number]));
function setSeeing(i: number): void {
  seeing = i % SEEING.length;
  canvas.className = SEEING[seeing] === 'normal' ? '' : SEEING[seeing];
  const b = document.getElementById('see')!;
  b.textContent = `Seeing: ${SEEING[seeing] === 'deutan' ? 'red-green' : SEEING[seeing]}`;
}
document.getElementById('see')!.addEventListener('click', () => setSeeing(seeing + 1));
setSeeing(seeing);

// ---------- Fading what stands between the camera and the middle of the view ----------

const faded = new Set<Material>();
function fadeBetween(): void {
  for (const m of faded) {
    m.opacity = 1;
    m.transparent = false;
  }
  faded.clear();
  const toCam = camera.position.clone().sub(target).normalize();
  const p = new Vector3();
  for (const o of tall) {
    // Shapes share their materials with every copy; give a tall thing its own before fading it.
    if (!o.userData.ownMaterials) {
      o.traverse((c: Object3D) => {
        const mesh = c as Mesh;
        if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => m.clone()) : mesh.material.clone();
      });
      o.userData.ownMaterials = true;
    }
    o.getWorldPosition(p);
    const rel = p.clone().sub(target);
    const along = rel.dot(toCam);
    const off = rel.addScaledVector(toCam, -along).length();
    const radius = (o.userData.fadeRadius as number | undefined) ?? 4;
    if (along > 2 && off < radius) {
      o.traverse((c: Object3D) => {
        const mat = (c as Mesh).material as Material | Material[] | undefined;
        for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
          m.transparent = true;
          m.opacity = 0.28;
          faded.add(m);
        }
      });
    }
  }
}

// ---------- Drawing, and the phone's numbers ----------

const stats = document.getElementById('stats')!;
let frames = 0;
let since = performance.now();
const v = new Vector3();
function frame(): void {
  placeCamera();
  fadeBetween();
  renderer.render(scene, camera);
  frames++;
  const now = performance.now();
  if (now - since > 1000) {
    const info = renderer.info.render;
    stats.textContent = `${Math.round((frames * 1000) / (now - since))} fps · ${info.calls} draws · ${Math.round(info.triangles / 1000)}k tris`;
    frames = 0;
    since = now;
  }
  if (labelsOn) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    for (const l of labelEls) {
      v.copy(l.spot).project(camera);
      const show = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      l.el.style.display = show ? '' : 'none';
      if (show) l.el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -100%)`;
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// For checking from the console or a test: the scene and the camera's settings.
(window as unknown as { mock: unknown }).mock = { scene, camera, renderer, setView, setNight, setRoof, get yaw() { return yaw; }, set yaw(n: number) { yaw = n; }, get pitch() { return pitch; }, set pitch(n: number) { pitch = n; }, get zoom() { return zoom; }, set zoom(n: number) { zoom = n; } };
