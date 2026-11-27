// The game in 3D (pass 3D; research/3d-prototype.md). Two views on one page:
//
// The room (slice 2): the live game, run by the same simulation client the flat game uses, drawn as a 3D room that
// turns (room3d.ts). Drag slides along the room, pinch zooms, the two arrows turn a quarter. It keeps its own save
// (it starts from a copy of the flat game's, where this browser has one), so it never writes over the flat game's.
// Looking only, for now: no taps, no words, no bars.
//
// The lab (slices 1a and 1b, C1 and C6): one critter built from its look genes, that turns, with the flat puppet of the
// same genes beside it to compare.
//
// Made-up critters, no simulation, as the flat lab (lab.html) is. Drag the picture to turn it, pinch to zoom, the two
// arrows turn a quarter. "Roll" makes a new critter, "Today's" goes back to today's pet, the two pickers set how it
// feels and what it is doing (slice 1b: every feeling and action the flat puppet has), "Five" stands five rolled
// critters on the floor at about room size (do the genes still show?), "Sight" shows it in grayscale and as a
// red-green colour-blind eye sees it, and "Genes" opens one control for every gene.
//
// Slice 0 (does 3D run on the phone, in the private link?) was answered on 11/27: yes, with no slowing under load. Its
// speed read-out stays.

import { AmbientLight, CircleGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, OrthographicCamera, PCFShadowMap, Scene, WebGLRenderer } from 'three';
import type { SimState } from '../core/index.ts';
import { DEFAULT_LOOK, completeGameLook } from '../core/look.ts';
import type { LookGenes } from '../core/look.ts';
import { GENES, makeRng, rollLook, rollSet } from '../lab/genes.ts';
import { LocalSimClient } from '../view/client.ts';
import { roomToPx } from '../view/render/stage.ts';
import { ACTIONS, LOW_STATES, STATES, drawPuppet } from '../view/puppet.ts';
import type { PuppetAction, PuppetPose, PuppetState } from '../view/puppet.ts';
import { buildCritter } from './critter3d.ts';
import type { Critter3D } from './critter3d.ts';
import { ROOM_DEPTH, buildRoom } from './room3d.ts';
import type { Room3D } from './room3d.ts';

const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const canvas = el<HTMLCanvasElement>('stage3d');
const wrap = el('stagewrap');

/** Say why there is no picture, in place of a blank page. */
function noGo(why: string): void {
  el('nogowhy').textContent = why;
  el('nogo').hidden = false;
  el('readout').hidden = true;
}

// The look being shown is kept in this browser, so a reload (or a new build) comes back to the same critter.
const KEEP = 'critters.lab3d.look';
function kept(): LookGenes {
  try {
    const raw = localStorage.getItem(KEEP);
    if (raw) return completeGameLook(JSON.parse(raw));
  } catch {
    /* no storage here: start from today's pet */
  }
  return { ...DEFAULT_LOOK };
}
function keep(look: LookGenes): void {
  try {
    localStorage.setItem(KEEP, JSON.stringify(look));
  } catch {
    /* no storage here */
  }
}

function start(): void {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    noGo(`The browser said: ${e instanceof Error ? e.message : String(e)}`);
    return;
  }
  // A phone's screen has up to 3 device pixels a point; past 2 the picture costs far more and looks no better.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  scene.background = new Color('#f6ecdd');

  // Soft light (DESIGN.md, "The room's things"): smooth light and shade from the upper left, nothing harsh.
  scene.add(new HemisphereLight('#fff6e6', '#d9b48c', 1.5));
  scene.add(new AmbientLight('#ffffff', 0.35));
  const sun = new DirectionalLight('#fff1dc', 2.2);
  sun.position.set(-7, 12, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -13;
  sun.shadow.camera.right = 13;
  sun.shadow.camera.top = 13;
  sun.shadow.camera.bottom = -13;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 50;
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // The lab's own floor and critters hang off one group, the room off another: only one shows at a time.
  const lab = new Group();
  scene.add(lab);

  const floor = new Mesh(new CylinderGeometry(9, 9, 0.6, 64), new MeshStandardMaterial({ color: '#ecd3b0', roughness: 0.95 }));
  floor.position.y = -0.3;
  floor.receiveShadow = true;
  lab.add(floor);
  const rug = new Mesh(new CircleGeometry(4.2, 48), new MeshStandardMaterial({ color: '#f3e3c8', roughness: 0.95 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.01;
  rug.receiveShadow = true;
  lab.add(rug);

  // The critters: the one being looked at, and (for "Five") a row of rolled ones.
  let look = kept();
  let one: Critter3D = buildCritter(look);
  lab.add(one.group);
  let five: Critter3D[] = [];
  let fiveSeed = 1;
  let grouped = false;
  let feeling: PuppetState = 'content';
  let doing: PuppetAction | null = null;
  // For checking a pose by eye: `?feel=hungry&do=jumping&freeze=0.37` opens on that pose, stopped at that second.
  const asked = new URLSearchParams(location.search);
  const frozen = asked.has('freeze') ? Number(asked.get('freeze')) : NaN;
  if (([...STATES, ...LOW_STATES] as string[]).includes(asked.get('feel') ?? '')) feeling = asked.get('feel') as PuppetState;
  if ((ACTIONS as readonly string[]).includes(asked.get('do') ?? '')) doing = asked.get('do') as PuppetAction;
  const pose = (t: number): PuppetPose => ({ state: feeling, action: doing, time: Number.isFinite(frozen) ? frozen : t });

  function rebuild(): void {
    lab.remove(one.group);
    one.dispose();
    one = buildCritter(look);
    one.group.visible = !grouped;
    lab.add(one.group);
    keep(look);
    drawFlat(performance.now() / 1000);
  }
  function clearFive(): void {
    for (const c of five) {
      lab.remove(c.group);
      c.dispose();
    }
    five = [];
  }
  function standFive(): void {
    clearFive();
    const looks = rollSet(fiveSeed, 5);
    looks.forEach((l, i) => {
      const c = buildCritter(l);
      // In a loose row, some nearer than others, each turned a little its own way.
      c.group.position.set((i - 2) * 2.5, 0, i % 2 === 0 ? 0.9 : -0.9);
      c.group.rotation.y = (i - 2) * 0.25;
      lab.add(c.group);
      five.push(c);
    });
  }

  // The room: the live game. The same client the flat game uses runs the rules; this page only looks.
  type Mode = 'room' | 'lab';
  let mode: Mode = new URLSearchParams(location.search).get('view') === 'lab' ? 'lab' : 'room';
  let room: Room3D | null = null;
  let latest: SimState | null = null;
  let pan = 0;
  let draggedAt = -1e9;
  const ROOM_SAVE = 'critters.3d.save';
  const GAME_SAVE = 'critters.save.v2';
  const read = (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const startGame = (): LocalSimClient => {
    // Its own save first; else a copy of the flat game's (the same pair, where this browser has them); else newborns.
    for (const key of [ROOM_SAVE, GAME_SAVE]) {
      const save = read(key);
      if (!save) continue;
      try {
        return new LocalSimClient(save);
      } catch {
        /* a save this build can't read: try the next */
      }
    }
    const fresh = new LocalSimClient((Date.now() % 1_000_000) | 0);
    // A pair, as the flat game has had since C1a.
    fresh.send({ type: 'add' });
    return fresh;
  };
  const client = startGame();
  let savedAt = 0;
  client.start(
    (f) => {
      latest = f.state;
      const now = performance.now();
      if (now - savedAt > 5000) {
        savedAt = now;
        try {
          localStorage.setItem(ROOM_SAVE, client.save());
        } catch {
          /* no storage here: it lives until the page closes */
        }
      }
    },
    () => {
      try {
        localStorage.removeItem(ROOM_SAVE);
      } catch {
        /* nothing to clear */
      }
    },
  );
  // Its life only counts while the page is showing, as in the flat game.
  document.addEventListener('visibilitychange', () => client.send({ type: 'seen', on: !document.hidden }));

  // The camera: no perspective, looking down at 30 degrees (requirement B1). `yaw` is which way round it stands.
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 260);
  const TILT = (30 * Math.PI) / 180;
  const DISTANCE = 80;
  // (`?turn=` opens it that many quarter turns round, for checking.)
  let yaw = Math.PI / 7 + (Number(asked.get('turn')) || 0) * (Math.PI / 2);
  let yawGoal = yaw;
  let zoom = 1;
  /** How much of the world has to fit: across, and up and down. One critter close up, the row of five, or the room. */
  const SPANS = { one: { w: 4.4, h: 4.6, y: 1.25 }, five: { w: 13.5, h: 6, y: 1.1 }, room: { w: 8.4, h: 10.2, y: 3.4 } };
  let span = SPANS.one;
  const shown = { ...span };
  /** What the camera looks at, along the room and front to back. The lab's critter stands at the middle of the world. */
  const target = { x: 0, z: 0 };

  function aim(): void {
    const flat = Math.cos(TILT) * DISTANCE;
    camera.position.set(target.x + Math.sin(yaw) * flat, shown.y + Math.sin(TILT) * DISTANCE, target.z + Math.cos(yaw) * flat);
    camera.lookAt(target.x, shown.y, target.z);
    // The light and its shadows go where the camera looks, so a long room is lit wherever you are in it.
    sun.position.set(target.x - 7, 12, target.z + 6);
    sun.target.position.set(target.x, 0, target.z);
  }
  function frame(): void {
    const w = wrap.clientWidth || window.innerWidth;
    const h = wrap.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    const halfW = Math.max(shown.w / 2, (shown.h / 2) * aspect) / zoom;
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfW / aspect;
    camera.bottom = -halfW / aspect;
    camera.updateProjectionMatrix();
  }
  frame();
  aim();
  new ResizeObserver(frame).observe(wrap);

  // Turning and zooming: one finger turns, two pinch. The arrows turn a quarter.
  const touches = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    const was = touches.get(e.pointerId);
    if (!was) return;
    if (touches.size === 1) {
      const dx = e.clientX - was.x;
      if (mode === 'lab') {
        yawGoal -= dx * 0.012;
        yaw = yawGoal;
      } else {
        // In the room a drag slides along it, the way the picture moves under the finger.
        // (Whichever way the camera stands: seen from an end, the room runs up the screen, so up and down slide it.)
        const perPixel = (camera.right - camera.left) / (wrap.clientWidth || 1);
        const dy = e.clientY - was.y;
        pan -= perPixel * (dx * Math.cos(yaw) + (dy * Math.sin(yaw)) / Math.sin(TILT));
        draggedAt = performance.now();
      }
    }
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      const [a, b] = [...touches.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const apart = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) zoom = Math.min(3, Math.max(0.6, (zoom * apart) / pinch));
      pinch = apart;
    }
  });
  const lift = (e: PointerEvent): void => {
    touches.delete(e.pointerId);
    pinch = 0;
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom = Math.min(3, Math.max(0.6, zoom * Math.exp(-e.deltaY * 0.0015)));
    },
    { passive: false },
  );
  el('turnleft').addEventListener('click', () => (yawGoal -= Math.PI / 2));
  el('turnright').addEventListener('click', () => (yawGoal += Math.PI / 2));

  // The flat puppet of the same genes, in its corner.
  const flat = el<HTMLCanvasElement>('flat');
  const fctx = flat.getContext('2d')!;
  function drawFlat(t: number): void {
    fctx.clearRect(0, 0, flat.width, flat.height);
    drawPuppet(fctx, look, pose(t), flat.width / 2, flat.height - 12, 0.6 / Math.max(1, look.size));
  }

  // The buttons.
  el('roll').addEventListener('click', () => {
    if (grouped) {
      fiveSeed++;
      standFive();
      return;
    }
    look = rollLook(makeRng((Math.random() * 2 ** 31) | 0));
    rebuild();
    fillGenes();
  });
  el('today').addEventListener('click', () => {
    look = { ...DEFAULT_LOOK };
    rebuild();
    fillGenes();
  });
  // How it feels and what it is doing: every one the flat puppet has.
  const feelingPick = el<HTMLSelectElement>('feeling');
  for (const s of [...STATES, ...LOW_STATES]) feelingPick.add(new Option(s, s));
  feelingPick.value = feeling;
  feelingPick.addEventListener('change', () => (feeling = feelingPick.value as PuppetState));
  const doingPick = el<HTMLSelectElement>('doing');
  doingPick.add(new Option('standing', ''));
  for (const a of ACTIONS) doingPick.add(new Option(a, a));
  doingPick.value = doing ?? '';
  doingPick.addEventListener('change', () => (doing = (doingPick.value || null) as PuppetAction | null));
  el('group').addEventListener('click', () => {
    grouped = !grouped;
    el('group').setAttribute('aria-pressed', String(grouped));
    one.group.visible = !grouped;
    if (grouped) standFive();
    else clearFive();
    span = grouped ? SPANS.five : SPANS.one;
    el('flatbox').hidden = grouped;
    el('roll').textContent = grouped ? 'Roll five' : 'Roll';
  });
  const SIGHTS = [
    ['', 'Sight', 'as it is'],
    ['gray', 'Gray', 'in grayscale'],
    ['deutan', 'Red-green', 'as a red-green colour-blind eye sees it'],
  ] as const;
  let sight = 0;
  const see = (): void => {
    const [cls, label, how] = SIGHTS[sight]!;
    for (const c of [canvas, flat]) {
      c.classList.remove('gray', 'deutan');
      if (cls) c.classList.add(cls);
    }
    el('sight').textContent = label;
    el('sight').setAttribute('aria-label', `How it is seen: ${how}`);
    el('sight').setAttribute('aria-pressed', String(sight !== 0));
  };
  el('sight').addEventListener('click', () => {
    sight = (sight + 1) % SIGHTS.length;
    see();
  });
  // `?see=gray` or `?see=deutan` opens in that view, as the dashboard's preview does.
  sight = Math.max(0, SIGHTS.findIndex(([cls]) => cls !== '' && cls === asked.get('see')));
  if (sight) see();

  // Room or lab.
  function showMode(): void {
    const inLab = mode === 'lab';
    for (const e of document.querySelectorAll<HTMLElement>('.labonly')) e.hidden = !inLab || (e.id === 'genes' && el('genesbtn').getAttribute('aria-expanded') !== 'true') || (e.id === 'flatbox' && grouped);
    lab.visible = inLab;
    if (room) room.group.visible = !inLab;
    el('mode').textContent = inLab ? 'Room' : 'Lab';
    el('mode').setAttribute('aria-label', inLab ? 'Go to the room' : 'Go to the lab');
    span = inLab ? (grouped ? SPANS.five : SPANS.one) : SPANS.room;
    if (inLab) target.x = target.z = 0;
    canvas.setAttribute('aria-label', inLab ? 'A critter drawn in 3D. Drag to turn it.' : 'The room and its critters drawn in 3D. Drag to slide along the room.');
  }
  el('mode').addEventListener('click', () => {
    mode = mode === 'lab' ? 'room' : 'lab';
    showMode();
  });

  // One control for every gene.
  const genes = el('genes');
  let pending = false;
  function changed(): void {
    // A dragged slider fires many times a picture: rebuild once, on the next one.
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      rebuild();
    });
  }
  function fillGenes(): void {
    genes.textContent = '';
    for (const def of GENES) {
      const label = document.createElement('label');
      label.className = 'gene';
      label.title = def.hint;
      const name = document.createElement('span');
      name.textContent = def.label;
      label.append(name);
      const set = (v: string | number): void => {
        (look as unknown as Record<string, string | number>)[def.key] = v;
        changed();
      };
      if (def.kind === 'options') {
        const s = document.createElement('select');
        s.id = `gene-${def.key}`;
        for (const o of def.options) s.add(new Option(o, o, false, look[def.key] === o));
        s.addEventListener('change', () => set(s.value));
        label.append(s);
      } else {
        const i = document.createElement('input');
        i.id = `gene-${def.key}`;
        i.type = def.kind === 'colour' ? 'color' : 'range';
        if (def.kind === 'range') {
          i.min = String(def.min);
          i.max = String(def.max);
          i.step = String(def.step);
        }
        i.value = String(look[def.key]);
        i.addEventListener('input', () => set(def.kind === 'range' ? Number(i.value) : i.value));
        label.append(i);
      }
      genes.append(label);
    }
  }
  fillGenes();
  showMode();
  Object.assign(shown, span);
  el('genesbtn').addEventListener('click', () => {
    genes.hidden = !genes.hidden;
    el('genesbtn').setAttribute('aria-expanded', String(!genes.hidden));
    el('genesbtn').textContent = genes.hidden ? 'Genes ▾' : 'Genes ▴';
  });

  // The read-out. "Lowest" is the slowest half-second since the page settled, so a hiccup while things load doesn't count.
  let frames = 0;
  let since = performance.now();
  let lowest = Infinity;
  const settledAt = performance.now() + 2000;
  let last = performance.now();
  let flatAt = 0;
  renderer.setAnimationLoop((now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;

    // A smooth swing toward the quarter asked for, and toward the close-up or the wide view.
    const ease = Math.min(1, dt * 6);
    yaw += (yawGoal - yaw) * ease;
    shown.w += (span.w - shown.w) * ease;
    shown.h += (span.h - shown.h) * ease;
    shown.y += (span.y - shown.y) * ease;
    frame();
    aim();

    if (mode === 'room') {
      if (latest && (!room || room.state !== latest)) {
        // The first picture of a game, or a new game after a crash: build its room.
        if (room) {
          scene.remove(room.group);
          room.dispose();
        }
        room = buildRoom(latest);
        scene.add(room.group);
        room.update(latest, t, dt, yaw);
        pan = room.focusX();
        // `?at=` (room units along the room) holds the camera there, for checking a place.
        const at = Number(asked.get('at') ?? NaN);
        if (Number.isFinite(at)) {
          pan = roomToPx(at) / 50;
          draggedAt = Infinity;
        }
      }
      if (room && latest) {
        room.update(latest, t, dt, yaw);
        // It follows the first critter along the room, unless you slid it yourself in the last few seconds.
        if (now - draggedAt > 6000) pan += (room.focusX() - pan) * Math.min(1, dt * 1.5);
        pan = Math.min(room.width - 2, Math.max(2, pan));
        target.x = pan;
        target.z = ROOM_DEPTH / 2;
      }
    } else if (grouped) five.forEach((c, i) => c.update(pose(t + i * 0.9)));
    else one.update(pose(t));
    renderer.render(scene, camera);

    // The flat puppet doesn't need every picture: twelve a second is plenty for its breathing.
    if (mode === 'lab' && !grouped && now - flatAt > 80) {
      flatAt = now;
      drawFlat(t);
    }

    frames++;
    if (now - since >= 500) {
      const fps = (frames * 1000) / (now - since);
      frames = 0;
      since = now;
      el('fps').textContent = String(Math.round(fps));
      if (now > settledAt) {
        lowest = Math.min(lowest, fps);
        el('low').textContent = String(Math.round(lowest));
      }
    }
  });
}

start();
