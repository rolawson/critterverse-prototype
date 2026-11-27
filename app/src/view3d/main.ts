// The game in 3D, slice 0 (pass 3D, research/3d-prototype.md): does 3D run where Rob plays?
//
// One question, requirement F2: will the browser, and the claude.ai frame the phone copy sits in, draw 3D at all, and
// how fast? So this page has no game in it yet. A ball and a block on a floor, soft light from the upper left with a
// soft shadow, a camera with no perspective that turns a quarter at a time, and a read-out of pictures a second. The
// "+ 20 balls" button loads it up, to see where a phone starts to slow.
//
// What later slices keep from here: the camera (`frame`, `aim`), the light, and the read-out.

import {
  AmbientLight,
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PCFShadowMap,
  Scene,
  SphereGeometry,
  WebGLRenderer,
} from 'three';

const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const canvas = el<HTMLCanvasElement>('stage3d');

/** Say why there is no picture, in place of a blank page. */
function noGo(why: string): void {
  el('nogowhy').textContent = why;
  el('nogo').hidden = false;
  el('readout').hidden = true;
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
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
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
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -11;
  sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 11;
  sun.shadow.camera.bottom = -11;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 40;
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const matte = (colour: string, roughness = 0.92): MeshStandardMaterial => new MeshStandardMaterial({ color: colour, roughness, metalness: 0 });

  // The floor: a thick round slab, and a rug on it.
  const floor = new Mesh(new CylinderGeometry(9, 9, 0.6, 64), matte('#ecd3b0'));
  floor.position.y = -0.3;
  floor.receiveShadow = true;
  scene.add(floor);
  const rug = new Mesh(new CircleGeometry(4.2, 48), matte('#f3e3c8'));
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.01;
  rug.receiveShadow = true;
  scene.add(rug);

  // A block, so a turn is plain to see: it has a tall side and a short side.
  const block = new Mesh(new BoxGeometry(2.4, 1.6, 1.2), matte('#c98a5b'));
  block.position.set(3.4, 0.8, -2.2);
  block.castShadow = true;
  block.receiveShadow = true;
  scene.add(block);

  // The ball: a soft blob with two glossy eyes and a tail nub, so it has a front and a back.
  const ballGeo = new SphereGeometry(1, 40, 28);
  const eyeGeo = new SphereGeometry(0.17, 16, 12);
  const glintGeo = new SphereGeometry(0.055, 8, 6);
  const skin = matte('#f4a57a');
  const blue = matte('#5b8fd6');
  const eyeMat = new MeshStandardMaterial({ color: '#2a1d16', roughness: 0.15 });
  const glintMat = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, emissive: '#ffffff', emissiveIntensity: 0.6 });

  interface Ball {
    group: Group;
    /** Where it stands, and where in its hop it started. */
    x: number;
    z: number;
    phase: number;
    size: number;
  }
  const balls: Ball[] = [];

  function addBall(x: number, z: number, size: number, material: MeshStandardMaterial): void {
    const group = new Group();
    const body = new Mesh(ballGeo, material);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    for (const side of [-1, 1]) {
      const eye = new Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.36, 0.12, 0.9);
      const glint = new Mesh(glintGeo, glintMat);
      glint.position.set(side * 0.36 - 0.05, 0.2, 1.04);
      group.add(eye, glint);
    }
    const tail = new Mesh(new SphereGeometry(0.26, 16, 12), material);
    tail.position.set(0, -0.25, -1.02);
    tail.castShadow = true;
    group.add(tail);
    group.scale.setScalar(size);
    scene.add(group);
    balls.push({ group, x, z, phase: balls.length * 0.37, size });
  }
  addBall(-1.2, 0.6, 1.3, skin);

  // The camera: no perspective, looking down at 30 degrees (requirement B1). `yaw` is which way round it stands.
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const TILT = (30 * Math.PI) / 180;
  const DISTANCE = 30;
  /** How much of the world fits: the floor's width with a little air, whichever way the screen is turned. */
  const SPAN = 21;
  let yaw = Math.PI / 6;
  let yawGoal = yaw;

  function aim(): void {
    const flat = Math.cos(TILT) * DISTANCE;
    camera.position.set(Math.sin(yaw) * flat, Math.sin(TILT) * DISTANCE, Math.cos(yaw) * flat);
    camera.lookAt(0, 1, 0);
  }

  function frame(): void {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    // Fit the floor's width on a tall screen, its height on a wide one.
    const halfW = aspect < 1 ? SPAN / 2 : (SPAN / 2) * aspect * 0.62;
    const halfH = halfW / aspect;
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
  }
  frame();
  aim();
  window.addEventListener('resize', frame);

  el('turnleft').addEventListener('click', () => (yawGoal -= Math.PI / 2));
  el('turnright').addEventListener('click', () => (yawGoal += Math.PI / 2));

  function showCount(): void {
    el('count').textContent = String(balls.length);
    el('countword').textContent = balls.length === 1 ? 'ball' : 'balls';
  }
  el('more').addEventListener('click', () => {
    for (let i = 0; i < 20; i++) {
      // Spread over the floor on a spiral, so they don't pile up.
      const n = balls.length;
      const r = 1.6 + 0.42 * Math.sqrt(n) * 1.9;
      const a = n * 2.399963;
      addBall(Math.cos(a) * Math.min(r, 8), Math.sin(a) * Math.min(r, 8), 0.55, n % 2 ? blue : skin);
    }
    showCount();
    settle();
  });
  el('fewer').addEventListener('click', () => {
    while (balls.length > 1) scene.remove(balls.pop()!.group);
    showCount();
    settle();
  });

  // The read-out. "Lowest" is the slowest half-second since the page (or the last change) settled, so a single
  // hiccup while things load doesn't count against it.
  let frames = 0;
  let since = performance.now();
  let lowest = Infinity;
  let settledAt = performance.now() + 2000;
  function settle(): void {
    lowest = Infinity;
    settledAt = performance.now() + 1500;
    el('low').textContent = '–';
  }
  const gl = renderer.getContext();
  const version = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? 'WebGL 2' : 'WebGL 1';
  const framed = window.self !== window.top ? 'in a frame' : 'own page';

  let last = performance.now();
  renderer.setAnimationLoop((now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;

    // The turn: a smooth swing toward the quarter asked for.
    yaw += (yawGoal - yaw) * Math.min(1, dt * 6);
    aim();

    // Each ball hops, squashing as it lands and stretching as it rises, and looks about.
    for (const b of balls) {
      const hop = Math.abs(Math.sin(t * 2.4 + b.phase));
      const squash = 1 - 0.16 * (1 - hop) + 0.06 * hop;
      b.group.scale.set(b.size * (2 - squash) * 0.5 + b.size * 0.5, b.size * squash, b.size * (2 - squash) * 0.5 + b.size * 0.5);
      b.group.position.set(b.x, b.size * squash + hop * 0.9 * b.size, b.z);
      b.group.rotation.y = Math.sin(t * 0.6 + b.phase) * 0.9;
    }

    renderer.render(scene, camera);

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
      const info = renderer.info.render;
      el('detail').textContent = `${info.triangles.toLocaleString('en-US')} faces · ${version} · ${framed}`;
    }
  });
}

start();
