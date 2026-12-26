// 3D views of the NFC lock. The board is exported from the project's KiCad file and the
// printed parts from its STL files (see README, "3D models").
// Markup: <div data-viewer="board" data-explode="0"> with a poster <img> inside.
import * as THREE from 'three';
import { GLTFLoader } from './../vendor/three/GLTFLoader.js';
import { RoomEnvironment } from './../vendor/three/RoomEnvironment.js';
import { MeshoptDecoder } from './../vendor/three/meshopt_decoder.module.js';

const MODELS = new URL('../models/', import.meta.url);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
const load = file => {
  if (!cache.has(file)) cache.set(file, loader.loadAsync(new URL(file, MODELS).href).then(g => g.scene));
  return cache.get(file);
};

// Board centre and long edge in KiCad's export, in metres.
const CENTRE = [0.141, 0, 0.08675];
const LONG_EDGE = 0.0985;
const MM = 0.001;

// How far each layer moves (mm) when the board is pulled apart.
const LAYERS = [
  { label: 'Components', y: 40, match: n => /^(D[2-5]|R\d|BZ1|M1|C1|J\d|RED|esp32)/.test(n) },
  { label: 'Silkscreen', y: 25, match: n => n === 'silkscreen_top' },
  { label: 'Solder mask', y: 13, match: n => n === 'soldermask_top' },
  { label: 'Copper', y: 1, match: n => /^(copper|pad|via)$/.test(n) },
  { label: 'FR-4 core', y: -13, match: n => n === 'PCB' },
  { label: 'Back side', y: -26, match: n => /_bottom$/.test(n) || n === 'D1' },
];
const LED = { D1: 0xf4f4ff, D2: 0xffc21a, D3: 0x2fd46a, 'RED-POWER-STATUS1': 0xff3b26 };

function box(w, h, d, color, metal, rough, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w * MM, h * MM, d * MM),
    new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough }));
  m.position.set(x * MM, y * MM, z * MM);
  return m;
}

// KiCad has no 3D model for the ESP32 DevKit, so this is a simplified one, on its real footprint.
function esp32() {
  const g = new THREE.Group();
  g.name = 'esp32';
  g.add(box(28, 1.6, 51.5, 0x15181b, 0.1, 0.5, 0, 4.2, 0));
  g.add(box(2.5, 2.6, 48, 0x111111, 0, 0.7, -11.43, 2.1, 0), box(2.5, 2.6, 48, 0x111111, 0, 0.7, 11.43, 2.1, 0));
  g.add(box(18, 0.8, 25.5, 0x1d2023, 0.1, 0.5, 0, 5.4, -13));
  g.add(box(16, 2.4, 17.6, 0xc9ccce, 0.9, 0.32, 0, 6.6, -10));
  for (let i = 0; i < 4; i++) g.add(box(14, 0.12, 0.7, 0xc9974c, 0.8, 0.4, 0, 5.85, -24.6 + i * 1.5));
  g.add(box(7.6, 2.7, 5.6, 0xd5d8da, 0.9, 0.3, 0, 6.3, 23.6));
  g.add(box(4, 1.8, 3, 0xd8d8d8, 0.7, 0.4, -9, 5.8, 21), box(4, 1.8, 3, 0xd8d8d8, 0.7, 0.4, 9, 5.8, 21));
  g.add(box(5, 1, 5, 0x0b0b0b, 0.1, 0.4, 3, 5.4, 8), box(3.5, 1.5, 6.5, 0x0b0b0b, 0.1, 0.4, -5, 5.6, 12));
  const pin = new THREE.MeshStandardMaterial({ color: 0xd9b765, metalness: 0.9, roughness: 0.35 });
  const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.64 * MM, 1.6 * MM, 0.64 * MM), pin, 38);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 38; i++) pins.setMatrixAt(i, m4.makeTranslation((i < 19 ? -11.43 : 11.43) * MM, 5.4 * MM, (-22.86 + (i % 19) * 2.54) * MM));
  g.add(pins);
  g.position.set(0.1373, 0.0016, 0.0853);
  return g;
}

function dressBoard(src) {
  const board = src.clone(true);
  board.traverse(o => {
    if (!o.isMesh) return;
    let name = o.name;
    for (let p = o; p && p !== board; p = p.parent) if (LAYERS.some(l => l.match(p.name))) name = p.name;
    const old = o.material, c = old.color, hsl = c.getHSL({});
    const m = o.material = new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide });
    if (/^soldermask/.test(name)) {
      m.color.set(0x0a4a29); m.transparent = true; m.opacity = 0.84; m.roughness = 0.5; m.metalness = 0.05;
      m.depthWrite = false; o.renderOrder = 1;
    } else if (/^silkscreen/.test(name)) { m.color.set(0xf6f3e8); m.roughness = 0.8; o.renderOrder = 2; }
    else if (/^(pad|via)$/.test(name)) { m.color.set(0xe8b95a); m.metalness = 0.95; m.roughness = 0.3; }
    else if (name === 'copper') { m.color.set(0xd98a4e); m.metalness = 0.95; m.roughness = 0.35; }
    else if (name === 'PCB') { m.color.set(0xb3a46a); m.roughness = 0.75; }
    else if (LED[name] && hsl.s > 0.5) { m.color.set(LED[name]); m.emissive.set(LED[name]); m.emissiveIntensity = 0.45; m.roughness = 0.25; }
    else { const metal = hsl.s < 0.35 && hsl.l > 0.3; m.metalness = metal ? 0.85 : 0; m.roughness = metal ? 0.35 : 0.5; }
  });
  board.add(esp32());
  board.position.set(-CENTRE[0], -CENTRE[1], -CENTRE[2]);
  const holder = new THREE.Group();
  holder.add(board);
  holder.scale.setScalar(1 / LONG_EDGE);
  holder.rotation.y = -Math.PI / 2; // the name on the silkscreen reads left to right
  const groups = LAYERS.map(l => ({ ...l, nodes: [] }));
  (function sort(o) {
    for (const c of o.children) {
      const g = c.name && groups.find(l => l.match(c.name));
      if (g) g.nodes.push({ n: c, y0: c.position.y }); else sort(c);
    }
  })(board);
  return { holder, groups };
}

function dressPrint(src) {
  const part = src.clone(true);
  part.traverse(o => { if (o.isMesh) o.material = new THREE.MeshStandardMaterial({ color: 0xdf9a4a, roughness: 0.62, flatShading: true }); });
  const b = new THREE.Box3().setFromObject(part), size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  part.position.sub(c);
  const holder = new THREE.Group();
  holder.add(part);
  holder.scale.setScalar(1 / Math.max(size.x, size.y, size.z));
  holder.rotation.x = -Math.PI / 2; // STL files are Z-up
  const up = new THREE.Group();
  up.add(holder);
  return { holder: up, groups: [] };
}

const VIEWS = {
  board: { file: 'nfc-lock-pcb.glb', dress: dressBoard, tilt: 0.98, yaw: -0.3, zoom: 1.14 },
  layers: { file: 'nfc-lock-pcb.glb', dress: dressBoard, tilt: 0.45, yaw: -0.5, zoom: 0.86, explode: 1 },
  lock: { file: 'sliding-lock.glb', dress: dressPrint, tilt: 0.75, yaw: -0.6, zoom: 0.92 },
  bracket: { file: 'servo-bracket.glb', dress: dressPrint, tilt: 0.7, yaw: -0.6, zoom: 0.85 },
};

export async function mount(el) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, failIfMajorPerformanceCaveat: true }); // no real GPU: keep the still picture
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight(0xfff1dc, 2.2); key.position.set(-1.5, 2.5, 2.5);
  const rim = new THREE.DirectionalLight(0xe3b168, 1.6); rim.position.set(2.5, 0.6, -1.5);
  scene.add(key, rim);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
  const yawG = new THREE.Group(), tiltG = new THREE.Group();
  yawG.add(tiltG); scene.add(yawG);

  const labels = LAYERS.map(l => {
    const s = document.createElement('span');
    s.className = 'layer-tag'; s.textContent = l.label; s.setAttribute('aria-hidden', 'true');
    return s;
  });

  let current, view, built = new Map();
  let yaw = 0, tilt = 1, explode = 0, zoom = 1;           // eased values
  let dragYaw = 0, dragTilt = 0, velocity = 0, dragging = false;
  let t = 0, last = 0, raf = 0, visible = false, W = 0, H = 0;
  let slow = 0, lite = false;

  async function show(name) {
    const v = VIEWS[name];
    view = v;
    const id = v.dress === dressBoard ? 'board' : name;
    if (!built.has(id)) built.set(id, v.dress(await load(v.file)));
    if (view !== v) return;                                // another tab was picked while loading
    const next = built.get(id);
    if (current !== next) {
      if (current) tiltG.remove(current.holder);
      tiltG.add(next.holder); current = next;
      yaw = v.yaw - 0.8; zoom = v.zoom * 0.9; tilt = v.tilt;
      if (!v.explode) explode = 0;
    }
    dragYaw = dragTilt = velocity = 0;
    if (reduced.matches || lite) { yaw = v.yaw; tilt = v.tilt; zoom = v.zoom; explode = v.explode || 0; }
    wake();
  }

  const corner = new THREE.Vector3();
  function placeLabels() {
    const on = explode > 0.6 && current.groups.length;
    el.classList.toggle('is-exploded', !!on);
    if (!on) return;
    LAYERS.forEach((l, i) => {
      let x = Infinity, y = 0;
      for (const [cx, cz] of [[-0.5, -0.41], [0.5, -0.41], [-0.5, 0.41], [0.5, 0.41]]) {
        corner.set(cx, l.y * MM / LONG_EDGE * explode, cz);
        tiltG.localToWorld(corner).project(camera);
        const px = (corner.x + 1) / 2 * W;
        if (px < x) { x = px; y = (1 - corner.y) / 2 * H; }
      }
      const s = labels[i];
      s.style.transform = `translateY(${y.toFixed(1)}px)`;
      s.style.width = `${Math.max(0, x - 6).toFixed(1)}px`;
    });
  }

  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const gap = last ? now - last : 0;
    const dt = gap ? Math.min(gap / 1000, 0.05) : 0.016;
    // Weak GPU: first draw fewer pixels, then stop the idle motion.
    slow = gap > 60 ? slow + gap : 0;
    if (slow > 800 && !lite) {
      slow = 0;
      if (renderer.getPixelRatio() > 0.75) { renderer.setPixelRatio(0.75); resize(); } else lite = true;
    }
    last = now;
    const still = reduced.matches || lite;
    if (current) {
      if (!still && !dragging) t += dt;
      if (!dragging) { dragYaw += velocity * dt; velocity *= Math.exp(-3 * dt); }
      const k = still ? 1 : 1 - Math.exp(-4.5 * dt);
      const sway = still ? 0 : Math.sin(t * 0.45) * 0.38;
      yaw += (view.yaw + sway - yaw) * k;
      tilt += (view.tilt - tilt) * k;
      zoom += (view.zoom - zoom) * k;
      explode += ((view.explode || 0) - explode) * k;
      yawG.rotation.y = yaw + dragYaw;
      tiltG.rotation.x = tilt + dragTilt;
      yawG.position.y = still ? 0 : Math.sin(t * 0.9) * 0.018;
      const narrow = W < 560;
      yawG.position.x = explode * (narrow ? 0.16 : 0.1);
      yawG.scale.setScalar(zoom * (narrow ? 1 - 0.2 * explode : 1));
      for (const g of current.groups) for (const { n, y0 } of g.nodes) n.position.y = y0 + g.y * MM * explode;
      yawG.updateMatrixWorld(true);
      placeLabels();
      renderer.render(scene, camera);
      if (!el.classList.contains('is-live')) el.classList.add('is-live');
    }
    if (!still || dragging) wake();
  }
  const wake = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };

  function resize() {
    W = el.clientWidth; H = el.clientHeight;
    if (!W || !H) return;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    // Fit about 1.2 units across and 1.0 down, whichever is tighter.
    const f = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.z = Math.max(1.0 / (2 * f), 1.2 / (2 * f * camera.aspect)) + 0.35;
    camera.updateProjectionMatrix();
    wake();
  }

  let px = 0, py = 0, pt = 0;
  canvas.addEventListener('pointerdown', e => {
    dragging = true; px = e.clientX; py = e.clientY; pt = e.timeStamp; velocity = 0;
    canvas.setPointerCapture(e.pointerId); wake();
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = (e.clientX - px) * 0.008, dy = (e.clientY - py) * 0.006;
    velocity = dx / Math.max((e.timeStamp - pt) / 1000, 0.008);
    velocity = Math.max(-6, Math.min(6, velocity));
    dragYaw += dx; dragTilt = Math.max(-1.6, Math.min(1.2, dragTilt + dy));
    px = e.clientX; py = e.clientY; pt = e.timeStamp;
  });
  const drop = () => { dragging = false; wake(); };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);
  el.addEventListener('keydown', e => {
    const step = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] }[e.key];
    if (!step) return;
    e.preventDefault();
    dragYaw += step[0]; dragTilt = Math.max(-1.6, Math.min(1.2, dragTilt + step[1])); wake();
  });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); el.classList.remove('is-live'); });

  el.append(canvas, ...labels);
  new ResizeObserver(resize).observe(el);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; wake(); }, { rootMargin: '80px' }).observe(el);
  document.addEventListener('visibilitychange', wake);
  reduced.addEventListener('change', wake);
  resize();
  await show(el.dataset.viewer);
  return { show };
}
