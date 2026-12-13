/* Florilla Web (learning copy) - the meadow walk, piece one.
   First person trail, picking, basket, pause. */

import { Renderer, perspective, mMul, viewMatrix } from './gl.js';
import { World, CHUNK, EYE, trailX, FLOWER_COLORS, FLOWER_KINDS } from './world.js';
import { Input } from './input.js';
import { Basket } from './basket.js';

const canvas = document.getElementById('scene');
const startScreen = document.getElementById('startScreen');
const pauseScreen = document.getElementById('pauseScreen');
const basketPanel = document.getElementById('basketPanel');
const basketList = document.getElementById('basketList');
const basketTotal = document.getElementById('basketTotal');
const basketCount = document.getElementById('basketCount');
const toastEl = document.getElementById('toast');
const aimLabel = document.getElementById('aimLabel');
const howTo = document.getElementById('howTo');
const pauseNote = document.getElementById('pauseNote');

const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
let reduced = reduceQuery.matches;
reduceQuery.addEventListener('change', (e) => { reduced = e.matches; });

let renderer;
try {
  renderer = new Renderer(canvas);
} catch (err) {
  document.getElementById('bootError').classList.remove('hidden');
  startScreen.classList.add('hidden');
  console.error(err);
}

const basket = new Basket();
const seed = (Math.random() * 1e9) | 0;
let world = null;
let input = null;

const player = {
  x: trailX(0),
  z: 0,
  yaw: 0,
  pitch: -0.09,
  vx: 0,
  vz: 0,
  bobT: 0,
};

const state = {
  mode: 'start',
  time: 0,
  target: null,
  highlight: null,
  anim: null,
  panelOpen: false,
};

const env = {
  fog: [0.962, 0.939, 0.884],
  fogNear: 26,
  fogFar: 145,
  sunDir: normalize([0.44, 0.74, 0.3]),
  sun: [0.3, 0.27, 0.2],
  skyAmb: [0.68, 0.7, 0.62],
  groundAmb: [0.52, 0.5, 0.43],
  wind: reduced ? 0 : 0.34,
};

function normalize(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/* ---------- camera ---------- */

const camera = {
  eye: [player.x, EYE, player.z],
  vp: new Float32Array(16),
  proj: new Float32Array(16),
  fov: 1.12,
};

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.resize(w, h);
  const aspect = w / h;
  camera.fov = aspect < 0.8 ? 1.34 : aspect < 1.2 ? 1.12 : 1.02;
  camera.proj = perspective(camera.fov, aspect, 0.08, 280);
}

function updateCamera() {
  const s = -player.z;
  const c = trailX(s);
  const dx = player.x - c;
  const deck = world ? world.deckAt(s, dx) : 0;
  const speed = Math.hypot(player.vx, player.vz);
  const bobAmp = reduced ? 0 : 0.028 * Math.min(1, speed / 3.4);
  const bob = Math.sin(player.bobT) * bobAmp;
  const sway = reduced ? 0 : Math.cos(player.bobT * 0.5) * bobAmp * 0.35;

  camera.eye = [player.x + sway, EYE + deck + bob, player.z];
  const view = viewMatrix(camera.eye, player.yaw, player.pitch);
  camera.vp = mMul(camera.proj, view);
}

/* ---------- world ---------- */

function buildWorld() {
  world = new World(renderer, seed);
  state.target = null;
  state.highlight = null;
}

function maybeRebuild() {
  const s = -player.z;
  if (Math.floor(s / CHUNK) !== world.chunk) {
    state.anim = null;
    world.build(s);
    state.target = null;
    state.highlight = null;
  }
}

/* ---------- movement ---------- */

function update(dt) {
  state.time += dt;

  if (state.mode === 'start') {
    /* a quiet look around behind the start card */
    if (!reduced) player.yaw = Math.sin(state.time * 0.14) * 0.055;
  }

  const look = input.consumeLook();
  const sens = input.lookScale || 0.0028;
  if (state.mode === 'play' && !state.panelOpen) {
    player.yaw += look.x * sens;
    player.pitch -= look.y * sens;
    player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch));
  }

  const moving = state.mode === 'play' && !state.panelOpen;
  const mv = moving ? input.move : { x: 0, y: 0 };
  const run = moving && input.running;
  const speed = run ? 6.1 : 3.3;

  const fx = Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const rx = Math.cos(player.yaw), rz = Math.sin(player.yaw);
  const tvx = (fx * mv.y + rx * mv.x) * speed;
  const tvz = (fz * mv.y + rz * mv.x) * speed;

  const grip = 1 - Math.exp(-dt * (moving ? 11 : 7));
  player.vx += (tvx - player.vx) * grip;
  player.vz += (tvz - player.vz) * grip;

  player.x += player.vx * dt;
  player.z += player.vz * dt;

  const s = -player.z;
  const c = trailX(s);
  const band = world.bandAt(s);
  let dx = player.x - c;
  if (Math.abs(dx) > band) {
    dx = Math.sign(dx) * band;
    player.x = c + dx;
  }

  const hSpeed = Math.hypot(player.vx, player.vz);
  if (!reduced) player.bobT += hSpeed * dt * 2.9;

  maybeRebuild();
  updateCamera();
  cullIfNeeded();

  if (state.anim) updateAnim(dt);

  if (state.mode === 'play' && !state.panelOpen) {
    if ((state.frame = (state.frame || 0) + 1) % 3 === 0) findTarget();
  }

  world.update(state.time, camera.eye, dt);
}

/* ---------- culling ---------- */

let cullYaw = 99;
let cullKey = '';
let cullPos = [0, 0];

/* Grass that the camera cannot see is left out of the draw. */
function cullIfNeeded() {
  if (!world || !world.cullGrass) return;
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const hFov = 2 * Math.atan(Math.tan(camera.fov / 2) * aspect);
  const arc = Math.min(2.9, hFov + 0.5);
  const key = world.chunk + ':' + window.innerWidth + 'x' + window.innerHeight;
  let turn = Math.abs(player.yaw - cullYaw) % (Math.PI * 2);
  if (turn > Math.PI) turn = Math.PI * 2 - turn;
  const walked = Math.hypot(player.x - cullPos[0], player.z - cullPos[1]);
  if (key !== cullKey || turn > 0.1 || walked > 1.5) {
    cullYaw = player.yaw;
    cullKey = key;
    cullPos = [player.x, player.z];
    world.cullGrass(camera.eye, player.yaw, arc);
  }
}

/* ---------- picking ---------- */

/* Where a point in the meadow lands on the screen, or null if it is behind us. */
function projectToScreen(x, y, z) {
  const m = camera.vp;
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (w < 0.05) return null;
  const nx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w;
  const ny = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
  return {
    x: (nx * 0.5 + 0.5) * window.innerWidth,
    y: (0.5 - ny * 0.5) * window.innerHeight,
  };
}

/* A tap on a flower picks it at once. */
function tapPick(cx, cy) {
  if (state.mode !== 'play' || state.panelOpen || state.anim || !world) return;
  const eye = camera.eye;
  const near = Math.max(46, Math.min(window.innerWidth, window.innerHeight) * 0.12);
  const far = near * 2.2;
  let best = null;
  let bestD = near;
  let hint = null;
  let hintD = far;
  for (const f of world.flowers) {
    if (f.picked) continue;
    const dx = f.x - eye[0], dy = f.y - eye[1], dz = f.z - eye[2];
    const d = Math.hypot(dx, dy, dz);
    if (d > 9) continue;
    const p = projectToScreen(f.x, f.y + 0.34 * f.scale, f.z);
    if (!p) continue;
    const off = Math.hypot(p.x - cx, p.y - cy);
    if (d <= 4.6 && off < bestD) { bestD = off; best = f; }
    else if (off < hintD) { hintD = off; hint = f; }
  }
  if (best) {
    if (state.highlight !== best) clearHighlight();
    state.target = best;
    tryPick();
    return;
  }
  if (hint) showToast('Walk a little closer');
}

function findTarget() {
  const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
  const fx = Math.sin(player.yaw) * cp, fy = sp, fz = -Math.cos(player.yaw) * cp;
  const eye = camera.eye;

  let best = null;
  let bestScore = 0.94;
  const list = world.flowers;
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    if (f.picked) continue;
    const dx = f.x - eye[0];
    const dy = f.y + 0.42 * f.scale - eye[1];
    const dz = f.z - eye[2];
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 4.4 || dist < 0.15) continue;
    const dot = (dx * fx + dy * fy + dz * fz) / dist;
    if (dot < bestScore) continue;
    bestScore = dot;
    best = f;
  }

  if (best !== state.target) {
    clearHighlight();
    state.target = best;
    if (best) {
      const mesh = world.flowerMeshes[best.kind];
      const glow = [0.55 + best.tint[0] * 0.45, 0.55 + best.tint[1] * 0.45, 0.55 + best.tint[2] * 0.45];
      renderer.setInstance(mesh, best.slot, best.x, best.y, best.z, best.scale * 1.12, best.scale * 1.14, best.scale * 1.12, best.yaw, glow);
      renderer.upload(mesh, world.flowerSlot[best.kind]);
      state.highlight = best;
    }
    document.body.classList.toggle('has-target', !!best);
    document.body.classList.toggle('not-ready', !best);
    if (best) {
      aimLabel.textContent = best.colorName + ' ' + best.kind + (input.isTouch ? ' - tap it' : ' - press E');
      aimLabel.classList.add('on');
    } else {
      aimLabel.classList.remove('on');
    }
  }
}

function clearHighlight() {
  const h = state.highlight;
  if (!h) return;
  const mesh = world.flowerMeshes[h.kind];
  renderer.setInstance(mesh, h.slot, h.x, h.y, h.z, h.scale, h.scale, h.scale, h.yaw, h.tint);
  renderer.upload(mesh, world.flowerSlot[h.kind]);
  state.highlight = null;
}

function tryPick() {
  if (state.mode !== 'play' || state.panelOpen || state.anim) return;
  if (!state.target) {
    if (state.mode === 'play') showToast(input.isTouch ? 'Look at a flower first' : 'Look at a flower, then press E');
    return;
  }
  const f = state.target;
  const mesh = world.flowerMeshes[f.kind];
  renderer.setInstance(mesh, f.slot, f.x, f.y, f.z, f.scale, f.scale, f.scale, f.yaw, f.tint);
  f.picked = true;
  world.pickedIds.add(f.id);
  const idx = world.flowers.indexOf(f);
  if (idx >= 0) world.flowers.splice(idx, 1);

  state.anim = { flower: f, t: 0, from: [f.x, f.y, f.z], scale: f.scale };
  state.target = null;
  state.highlight = null;
  document.body.classList.remove('has-target');
  document.body.classList.add('not-ready');
  aimLabel.classList.remove('on');
}

function updateAnim(dt) {
  const a = state.anim;
  a.t += dt / 0.46;
  const f = a.flower;
  const mesh = world.flowerMeshes[f.kind];

  if (a.t >= 1) {
    renderer.setInstance(mesh, f.slot, a.from[0], a.from[1] - 3, a.from[2], 0, 0, 0, f.yaw, f.tint);
    renderer.upload(mesh, world.flowerSlot[f.kind]);
    basket.add({
      kind: f.kind,
      colorName: f.colorName,
      colorHex: '#' + FLOWER_COLORS[f.colorIdx].hex.toString(16).padStart(6, '0'),
      stem: f.stem,
      seed: f.seed,
      pickedAt: Date.now(),
    });
    updateCount(true);
    showToast('Picked a ' + f.colorName + ' ' + f.kind);
    state.anim = null;
    return;
  }

  const t = a.t;
  const e = t * t * (3 - 2 * t);
  const fwd = 0.55, side = 0.26, down = 0.34;
  const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
  const fx = Math.sin(player.yaw) * cp, fy = sp, fz = -Math.cos(player.yaw) * cp;
  const rx = Math.cos(player.yaw), rz = Math.sin(player.yaw);
  const eye = camera.eye;
  const dest = [
    eye[0] + fx * fwd + rx * side,
    eye[1] + fy * fwd - down,
    eye[2] + fz * fwd + rz * side,
  ];
  const px = a.from[0] + (dest[0] - a.from[0]) * e;
  const pz = a.from[2] + (dest[2] - a.from[2]) * e;
  const py = a.from[1] + (dest[1] - a.from[1]) * e + Math.sin(Math.PI * t) * 0.3;
  const sc = a.scale * (1 + Math.sin(Math.PI * t) * 0.25) * (1 - e * 0.9);
  renderer.setInstance(mesh, f.slot, px, py, pz, sc, sc, sc, f.yaw, f.tint);
  renderer.upload(mesh, world.flowerSlot[f.kind]);
}

/* ---------- hud ---------- */

let toastTimer = 0;
function showToast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), 1700);
}

function updateCount(pop) {
  basketCount.textContent = String(basket.count);
  if (pop) {
    basketCount.classList.remove('pop');
    void basketCount.offsetWidth;
    basketCount.classList.add('pop');
  }
}

function renderBasket() {
  const rows = basket.summary();
  basketList.innerHTML = '';
  if (!rows.length) {
    const li = document.createElement('li');
    li.className = 'basket-empty';
    li.textContent = 'No flowers yet. Walk the trail and pick a few.';
    basketList.appendChild(li);
  } else {
    for (const row of rows) {
      const li = document.createElement('li');
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = row.colorHex;
      const name = document.createElement('span');
      name.textContent = row.colorName + ' ' + row.kind;
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = 'x' + row.n;
      li.append(sw, name, num);
      basketList.appendChild(li);
    }
  }
  const kinds = new Set(basket.flowers.map((f) => f.kind));
  basketTotal.textContent = basket.count + (basket.count === 1 ? ' flower' : ' flowers') + ' from ' + kinds.size + (kinds.size === 1 ? ' kind' : ' kinds');
}

/* ---------- screens ---------- */

function setMode(mode) {
  state.mode = mode;
  startScreen.classList.toggle('hidden', mode !== 'start');
  pauseScreen.classList.toggle('hidden', mode !== 'paused');
  document.body.classList.toggle('playing', mode === 'play');
  if (mode !== 'play') {
    state.target = null;
    clearHighlight();
    document.body.classList.remove('has-target');
    aimLabel.classList.remove('on');
    closeBasket();
  }
}

function startGame() {
  setMode('play');
  input.enabled = true;
  updateCount(false);
}

function togglePause() {
  if (state.mode === 'play') {
    setMode('paused');
    if (document.pointerLockElement) document.exitPointerLock();
  } else if (state.mode === 'paused') {
    setMode('play');
  }
}

function openBasket() {
  state.panelOpen = true;
  renderBasket();
  basketPanel.classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}

function closeBasket() {
  state.panelOpen = false;
  basketPanel.classList.add('hidden');
}

/* ---------- boot ---------- */

function boot() {
  resize();
  if (window.innerWidth / window.innerHeight < 0.9) player.pitch = -0.16;
  buildWorld();
  updateCamera();

  input = new Input(canvas, {
    pick: tryPick,
    tap: tapPick,
    pause: togglePause,
    basket: () => (state.panelOpen ? closeBasket() : openBasket()),
  });

  howTo.textContent = input.isTouch
    ? 'Drag anywhere to look around. Use the arrows to walk. Double-tap forward and keep holding to run. Tap a flower to pick it. The pause button is top left.'
    : 'WASD or arrow keys to walk. Drag with the mouse to look, or double-click for mouse lock. Hold Shift to run. Press E to pick a flower. Esc pauses.';
  pauseNote.textContent = input.isTouch
    ? 'Drag to look, arrows to walk, tap Pick for flowers.'
    : 'WASD to walk, drag to look, E to pick.';

  document.getElementById('startBtn').addEventListener('click', startGame);
  document.getElementById('resumeBtn').addEventListener('click', togglePause);
  document.getElementById('pauseBtn').addEventListener('click', togglePause);
  document.getElementById('basketBtn').addEventListener('click', openBasket);
  document.getElementById('basketClose').addEventListener('click', closeBasket);
  document.getElementById('basketDone').addEventListener('click', closeBasket);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && state.mode === 'start') startGame();
    if (e.code === 'Escape' && state.panelOpen) closeBasket();
  });

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 220));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.mode === 'play') togglePause();
  });

  updateCount(false);
  document.body.classList.add('not-ready');
  requestAnimationFrame(frame);
}

/* ---------- loop + frame stats ---------- */

let last = 0;
let cpuSum = 0;
let cpuCount = 0;
let intervalSum = 0;
let intervalCount = 0;
let slowFrames = 0;
const samples = [];

/* About 32 frames a second. The cap keeps a phone cool and the walk smooth. */
const MIN_FRAME_MS = 30;

function drawFrame() {
  renderer.begin(camera, env, state.time);
  world.draw();
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!last) {
    last = now;
    update(0.016);
    drawFrame();
    return;
  }
  if (now - last < MIN_FRAME_MS) return;

  const raw = now - last;
  const dt = Math.min(0.06, raw / 1000);
  last = now;

  const t0 = performance.now();
  update(dt);
  drawFrame();
  const t1 = performance.now();

  if (state.mode === 'play' && !state.panelOpen) {
    intervalSum += raw; intervalCount++;
    cpuSum += t1 - t0; cpuCount++;
    if (t1 - t0 > 16) slowFrames++;
    samples.push(raw);
    if (samples.length > 260) samples.shift();
  }
}

/* A small, honest stats hook for checking frame time. */
window.__florilla = {
  get stats() {
    const avgInterval = intervalCount ? intervalSum / intervalCount : 0;
    const avgCpu = cpuCount ? cpuSum / cpuCount : 0;
    return {
      frames: intervalCount,
      avgFrameMs: +avgInterval.toFixed(2),
      fps: avgInterval ? +(1000 / avgInterval).toFixed(1) : 0,
      avgCpuMs: +avgCpu.toFixed(2),
      slowFrames,
      drawCalls: countDraws(),
      flowersNear: world ? world.flowers.length : 0,
      grassNear: world ? world.counts.grass : 0,
      grassDrawn: world && world.grassDrawn !== undefined ? world.grassDrawn : 0,
      triangles: countTriangles(),
      basket: basket.count,
      chunk: world ? world.chunk : 0,
      bridges: world ? world.bridges.length : 0,
    };
  },
  get player() { return { x: +player.x.toFixed(2), z: +player.z.toFixed(2), s: +(-player.z).toFixed(1) }; },
  resetStats() { intervalSum = 0; intervalCount = 0; cpuSum = 0; cpuCount = 0; slowFrames = 0; samples.length = 0; },
  pick: tryPick,
  start: startGame,
  get world() { return world; },
  walk(s, dx = 0) {
    player.z = -s;
    player.x = trailX(s) + dx;
    player.vx = 0;
    player.vz = 0;
    maybeRebuild();
    updateCamera();
    return { x: player.x, z: player.z };
  },
  look(yaw, pitch = -0.09) {
    player.yaw = yaw;
    player.pitch = pitch;
  },
  seed,
};

function countDraws() {
  if (!world) return 0;
  let n = 0;
  for (const key in world.m) if (world.m[key].used > 0) n++;
  for (const kind of FLOWER_KINDS) if (world.flowerMeshes[kind].used > 0) n++;
  return n;
}

function countTriangles() {
  if (!world) return 0;
  let n = 0;
  for (const key in world.m) {
    const m = world.m[key];
    if (m.used > 0) n += m.count * m.used;
  }
  for (const kind of FLOWER_KINDS) {
    const m = world.flowerMeshes[kind];
    if (m.used > 0) n += m.count * m.used;
  }
  return n / 3 | 0;
}

boot();
