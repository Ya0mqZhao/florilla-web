/* Florilla Web - the trail.
   A first-person evening walk: a brick path, tulip fields, farms, a windmill,
   a river with a bridge, lamp posts with strings of lights.
   Everything is drawn in code on a 2D canvas, in a light 3D projection, and
   the world is rebuilt in pieces around the walker so it never ends. */

import { KINDS, flowerSprite, drawBloom } from './flowers.js';
import { addToBasket, basketFlowers, flowerSummary, uid, prettyDate } from './store.js';

const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d', { alpha: false });

const aimEl = document.getElementById('aimText');
const aimDot = document.getElementById('aimDot');
const aimPill = document.getElementById('aimPill');
const reticle = document.getElementById('reticle');
const countEl = document.getElementById('basketCount');
const pickBtn = document.getElementById('pickBtn');
const toastEl = document.getElementById('toast');
const startScreen = document.getElementById('startScreen');
const pauseScreen = document.getElementById('pauseScreen');
const pauseNote = document.getElementById('pauseNote');
const basketSheet = document.getElementById('basketSheet');
const basketList = document.getElementById('basketList');
const basketNote = document.getElementById('basketNote');

let W = 0; let H = 0; let dpr = 1; let focal = 800; let horizon = 400;

const cam = { x: 0, z: 0, yaw: 0, pitch: 0, eye: 1.62, bob: 0, bobT: 0 };
const keys = { fwd: false, back: false, left: false, right: false };
const state = { started: false, paused: false, running: false, t: 0, speed: 0 };
let aim = null;
let lastDraw = 0;
let lastFrame = performance.now();
let raf = 0;

const PATH_HALF = 1.45;
const PALETTE = ['#e9884f', '#e6819c', '#f4ecdd', '#f0c95f', '#c191c9'];
const FLOWER_TYPES = ['tulip', 'tulip', 'tulip', 'tulip', 'tulip', 'carnation', 'tulip', 'ranunculus'];

/* ---------- small helpers ---------- */

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function pathX(z) { return 2.6 * Math.sin(z * 0.017) + 1.2 * Math.sin(z * 0.0055 + 1.4); }
function pathSlope(z) { return 2.6 * 0.017 * Math.cos(z * 0.017) + 1.2 * 0.0055 * Math.cos(z * 0.0055 + 1.4); }

/* a point beside the path, `off` metres to the right of the centre line */
function beside(z, off) {
  const s = pathSlope(z);
  const len = Math.hypot(1, s);
  return { x: pathX(z) + off * (1 / len), z: z + off * (-s / len) };
}

/* distance from the centre line, good enough for near things */
function pathOffset(x, z) {
  const s = pathSlope(z);
  const nx = 1 / Math.hypot(1, s);
  const nz = -s / Math.hypot(1, s);
  return (x - pathX(z)) * nx + 0 * nz;
}

function project(wx, wy, wz) {
  const dx = wx - cam.x;
  const dz = wz - cam.z;
  const fx = Math.sin(cam.yaw);
  const fz = -Math.cos(cam.yaw);
  const rx = Math.cos(cam.yaw);
  const rz = Math.sin(cam.yaw);
  const depth = dx * fx + dz * fz;
  if (depth < 0.25) return null;
  const side = dx * rx + dz * rz;
  const k = focal / depth;
  return {
    x: W / 2 + side * k,
    y: horizon - (wy - cam.eye + cam.bob) * k,
    depth,
    k,
  };
}

/* ---------- sky ---------- */

const STARS = [];
for (let i = 0; i < 90; i++) {
  STARS.push({
    az: hash(i * 3.3) * Math.PI * 2,
    el: 0.16 + hash(i * 7.7) * 0.85,
    r: 0.6 + hash(i * 11.1) * 1.2,
    tw: hash(i * 5.5) * Math.PI * 2,
  });
}

function drawSky(t) {
  const g = ctx.createLinearGradient(0, -H * 0.15, 0, horizon + 2);
  g.addColorStop(0, '#7e97bd');
  g.addColorStop(0.32, '#9fb2c9');
  g.addColorStop(0.58, '#d9bfae');
  g.addColorStop(0.82, '#f3cfa4');
  g.addColorStop(1, '#fbe0b6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, Math.max(0, horizon + 2));

  /* the low sun */
  const sunX = W * 0.66 - ((cam.yaw * 0.3) % 1) * W;
  const glow = ctx.createRadialGradient(sunX, horizon - H * 0.02, 0, sunX, horizon - H * 0.02, H * 0.45);
  glow.addColorStop(0, 'rgba(255, 246, 214, 0.85)');
  glow.addColorStop(0.35, 'rgba(255, 226, 178, 0.35)');
  glow.addColorStop(1, 'rgba(255, 220, 170, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, Math.max(0, horizon + 2));

  /* stars, fixed in the sky, fading as the eye drops to the horizon */
  for (const s of STARS) {
    let rel = s.az - cam.yaw;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    if (Math.abs(rel) > 1.1) continue;
    const sx = W / 2 + Math.tan(rel) * focal * 0.55;
    const sy = horizon - s.el * H * 0.62;
    if (sy > horizon - 6 || sy < -20) continue;
    const a = (0.25 + 0.5 * Math.abs(Math.sin(t * 0.6 + s.tw))) * clamp((horizon - sy) / (H * 0.4), 0, 1);
    ctx.fillStyle = 'rgba(255, 250, 236,' + a.toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  /* far hills, three soft bands */
  const bands = [
    { y: horizon - 2, amp: 9, col: 'rgba(163,150,155,0.55)', seed: 0.2 },
    { y: horizon + 2, amp: 15, col: 'rgba(129,131,110,0.6)', seed: 1.7 },
    { y: horizon + 7, amp: 20, col: 'rgba(96,108,78,0.7)', seed: 3.1 },
  ];
  for (const b of bands) {
    ctx.fillStyle = b.col;
    ctx.beginPath();
    ctx.moveTo(-10, H);
    ctx.lineTo(-10, b.y);
    for (let x = -10; x <= W + 10; x += 24) {
      const k = (x - W / 2) * 0.006 + cam.yaw * 2 + b.seed;
      ctx.lineTo(x, b.y - Math.abs(Math.sin(k)) * b.amp - Math.sin(k * 0.7) * b.amp * 0.5);
    }
    ctx.lineTo(W + 10, H);
    ctx.closePath();
    ctx.fill();
  }
}

/* ---------- ground ---------- */

function drawGround() {
  const g = ctx.createLinearGradient(0, horizon - 2, 0, H);
  g.addColorStop(0, '#a9b887');
  g.addColorStop(0.08, '#8ba569');
  g.addColorStop(0.34, '#79965b');
  g.addColorStop(0.7, '#6d8b51');
  g.addColorStop(1, '#5d7c47');
  ctx.fillStyle = g;
  ctx.fillRect(0, Math.max(0, horizon - 2), W, H - Math.max(0, horizon - 2));

  /* haze just under the horizon so far things melt away */
  const haze = ctx.createLinearGradient(0, horizon - 3, 0, horizon + H * 0.15);
  haze.addColorStop(0, 'rgba(233, 214, 184, 0.8)');
  haze.addColorStop(1, 'rgba(233, 214, 184, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizon - 3, W, H * 0.18);
}

/* ---------- rivers ---------- */

function riverBands() {
  const list = [];
  for (let j = -1; j <= 2; j++) {
    const zc = j * 200 + 86;
    list.push({ z: zc, half: 9 });
  }
  return list;
}

function drawRivers(list) {
  for (const r of list) {
    const near = project(pathX(r.z - r.half), 0, r.z - r.half);
    const far = project(pathX(r.z + r.half), 0, r.z + r.half);
    if (!near && !far) continue;
    const zs = [r.z - r.half, r.z - r.half * 0.3, r.z + r.half * 0.3, r.z + r.half];
    for (let i = 0; i < zs.length - 1; i++) {
      const a = zs[i]; const b = zs[i + 1];
      const p1 = project(pathX(a) - 70, 0, a);
      const p2 = project(pathX(a) + 70, 0, a);
      const p3 = project(pathX(b) + 70, 0, b);
      const p4 = project(pathX(b) - 70, 0, b);
      if (!p1 || !p2 || !p3 || !p4) continue;
      const g = ctx.createLinearGradient(0, p1.y, 0, p4.y);
      g.addColorStop(0, '#9db6bd');
      g.addColorStop(0.4, '#87a3b1');
      g.addColorStop(1, '#7b98a8');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y);
      ctx.closePath();
      ctx.fill();
      /* soft light on the water */
      ctx.fillStyle = 'rgba(255, 240, 214, 0.22)';
      ctx.fillRect(p1.x, p1.y, p2.x - p1.x, 2 + (p4.y - p1.y) * 0.08);
    }
  }
}

/* ---------- the path ---------- */

function drawPath(t) {
  const segLen = 2.1;
  const start = Math.floor((cam.z - 88) / segLen);
  const end = Math.floor((cam.z + 88) / segLen);
  const segs = [];
  for (let i = start; i <= end; i++) {
    const z0 = i * segLen;
    const z1 = z0 + segLen;
    const a1 = project(...corner(z0, -PATH_HALF));
    const a2 = project(...corner(z0, PATH_HALF));
    const b1 = project(...corner(z1, -PATH_HALF));
    const b2 = project(...corner(z1, PATH_HALF));
    if (!a1 || !a2 || !b1 || !b2) continue;
    segs.push({ z0, z1, a1, a2, b1, b2, depth: (a1.depth + b1.depth) / 2, i });
  }
  segs.sort((p, q) => q.depth - p.depth);

  for (const s of segs) {
    const tone = hash(s.i * 3.7);
    ctx.fillStyle = tone > 0.66 ? '#c49488' : tone > 0.33 ? '#bf9084' : '#c99b8d';
    ctx.beginPath();
    ctx.moveTo(s.a1.x, s.a1.y);
    ctx.lineTo(s.a2.x, s.a2.y);
    ctx.lineTo(s.b2.x, s.b2.y);
    ctx.lineTo(s.b1.x, s.b1.y);
    ctx.closePath();
    ctx.fill();

    /* the pale worn strip down the middle */
    const m1 = project(...corner(s.z0, -0.75));
    const m2 = project(...corner(s.z0, 0.75));
    const m3 = project(...corner(s.z1, 0.75));
    const m4 = project(...corner(s.z1, -0.75));
    if (m1 && m2 && m3 && m4) {
      ctx.fillStyle = 'rgba(232, 210, 184, 0.5)';
      ctx.beginPath();
      ctx.moveTo(m1.x, m1.y); ctx.lineTo(m2.x, m2.y);
      ctx.lineTo(m3.x, m3.y); ctx.lineTo(m4.x, m4.y);
      ctx.closePath();
      ctx.fill();
    }

    /* brick joints, only near the walker */
    if (s.depth < 26) {
      const alpha = clamp(1 - s.depth / 26, 0.08, 1);
      ctx.strokeStyle = 'rgba(118, 88, 74,' + (0.22 * alpha).toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.7, 0.6 + alpha * 0.8);
      const rows = 5;
      for (let r = 1; r < rows; r++) {
        const zz = s.z0 + (segLen * r) / rows;
        const pL = project(...corner(zz, -PATH_HALF));
        const pR = project(...corner(zz, PATH_HALF));
        if (!pL || !pR) continue;
        ctx.beginPath();
        ctx.moveTo(pL.x, pL.y);
        ctx.lineTo(pR.x, pR.y);
        ctx.stroke();
        /* staggered short joints */
        const cols = 8;
        for (let c = 1; c < cols; c++) {
          const off = -PATH_HALF + (PATH_HALF * 2 * c) / cols + (r % 2 ? (PATH_HALF * 2) / (cols * 2) : 0) - (PATH_HALF / cols);
          const p0 = project(...corner(zz, off));
          const p1 = project(...corner(zz + segLen / rows, off));
          if (!p0 || !p1) continue;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }
      /* a few warmer and greyer bricks for texture */
      for (let b = 0; b < 3; b++) {
        const zz = s.z0 + (segLen * (b + 0.5)) / 3;
        const off = -PATH_HALF + (PATH_HALF * 2 * hash(s.i * 5 + b)) ;
        const q1 = project(...corner(zz, off));
        const q2 = project(...corner(zz, off + 0.5));
        const q3 = project(...corner(zz + segLen / 4, off + 0.5));
        const q4 = project(...corner(zz + segLen / 4, off));
        if (q1 && q2 && q3 && q4) {
          ctx.fillStyle = hash(s.i * 9 + b) > 0.5 ? 'rgba(176, 154, 140, 0.35)' : 'rgba(203, 156, 138, 0.35)';
          ctx.beginPath();
          ctx.moveTo(q1.x, q1.y); ctx.lineTo(q2.x, q2.y); ctx.lineTo(q3.x, q3.y); ctx.lineTo(q4.x, q4.y);
          ctx.closePath();
          ctx.fill();
        }
      }
      /* the soft edge of the path */
      ctx.strokeStyle = 'rgba(120, 110, 82,' + (0.3 * alpha).toFixed(3) + ')';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(s.a1.x, s.a1.y); ctx.lineTo(s.b1.x, s.b1.y);
      ctx.moveTo(s.a2.x, s.a2.y); ctx.lineTo(s.b2.x, s.b2.y);
      ctx.stroke();
    }
  }
}

function corner(z, off) {
  const s = pathSlope(z);
  const len = Math.hypot(1, s);
  return [pathX(z) + off * (1 / len), 0, z + off * (-s / len)];
}

/* ---------- tulips ---------- */

function tulipAt(z, side, row, idx) {
  const block = Math.floor(z / 13) + (side > 0 ? 2 : 0);
  const colour = PALETTE[((block % PALETTE.length) + PALETTE.length) % PALETTE.length];
  const kindSeed = hash(idx * 2.3 + side + row);
  const kind = FLOWER_TYPES[Math.floor(kindSeed * FLOWER_TYPES.length)];
  const off = side * (1.75 + row * 0.52 + hash(idx * 1.7 + side) * 0.2);
  const p = beside(z, off);
  return { x: p.x, z: p.z, colour, kind, h: 0.46 + hash(idx * 5.1 + row) * 0.3, seed: idx + row * 13, block };
}

/* soft beds of colour under the far flowers, so the fields read as bands */
function drawBeds() {
  const block = 13;
  const start = Math.floor((cam.z - 55) / block);
  for (let i = start; i <= start + 9; i++) {
    const mid = project(...corner(i * block + block / 2, 4));
    if (!mid || mid.depth < 14) continue;
    const z0 = i * block;
    const z1 = z0 + block;
    if (z1 > cam.z - 10) continue;
    for (const side of [-1, 1]) {
      const colour = PALETTE[(((i + (side > 0 ? 2 : 0)) % PALETTE.length) + PALETTE.length) % PALETTE.length];
      const a = project(...corner(z0, side * 2.0));
      const b = project(...corner(z0, side * 7.2));
      const c = project(...corner(z1, side * 7.2));
      const d = project(...corner(z1, side * 2.0));
      if (!a || !b || !c || !d) continue;
      ctx.fillStyle = colour;
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function drawTulips(t, thickness) {
  const step = 0.8;
  const base = Math.floor((cam.z - 40) / step);
  const items = [];
  for (let i = 0; i <= 100; i++) {
    const idx = base + i;
    const z = idx * step + 0.4;
    const dist = Math.abs(z - cam.z);
    for (const side of [-1, 1]) {
      const rows = dist > 22 ? 4 : 8;
      for (let row = 0; row < rows; row++) {
        const h = hash(idx * 3.1 + (side > 0 ? 0.5 : 0) + row * 0.7);
        if (h < 0.1) continue;
        items.push(tulipAt(z, side, row, idx * 2 + (side > 0 ? 1 : 0)));
      }
    }
  }
  for (const f of items) {
    const head = project(f.x, f.h, f.z);
    if (!head || head.depth > 72) continue;
    if (head.x < -60 || head.x > W + 60) continue;
    const ground = project(f.x, 0, f.z);
    if (!ground) continue;
    const size = Math.max(1.4, 0.19 * head.k * (0.75 + f.h * 0.5));
    const far = head.depth > 24;
    ctx.globalAlpha = clamp(1.05 - head.depth / 110, 0.5, 1);
    if (!far) {
      ctx.strokeStyle = 'rgba(88, 116, 60, 0.9)';
      ctx.lineWidth = Math.max(0.7, 0.02 * head.k);
      ctx.beginPath();
      ctx.moveTo(ground.x, ground.y + 2);
      ctx.quadraticCurveTo(ground.x - size * 0.2, (ground.y + head.y) / 2, head.x, head.y + size * 0.35);
      ctx.stroke();
    }
    if (far || size < 4) {
      const dy = Math.max(0.9, Math.min(3.2, size * 0.3));
      ctx.fillStyle = f.colour;
      ctx.beginPath();
      ctx.ellipse(head.x, head.y, Math.max(0.9, size * 0.3), dy, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      /* a leaf low on the stem, then the bloom drawn clean at its own size */
      ctx.fillStyle = 'rgba(84, 112, 58, 0.85)';
      ctx.beginPath();
      ctx.ellipse(ground.x + size * 0.3, ground.y - size * 0.55, size * 0.5, size * 0.16, -0.7, 0, Math.PI * 2);
      ctx.fill();
      if (size > 7) {
        ctx.save();
        ctx.translate(head.x, head.y);
        drawBloom(ctx, f.kind, f.colour, size * 0.42, 1 + f.seed * 0.37, 1);
        ctx.restore();
      } else {
        const px = [10, 14, 18, 24, 32, 44][Math.min(5, Math.floor(size / 7))];
        const sprite = flowerSprite(f.kind, f.colour, px);
        ctx.drawImage(sprite, head.x - sprite.width / 2, head.y - sprite.height / 2, sprite.width, sprite.height);
      }
    }
    ctx.globalAlpha = 1;
    /* the flower the reticle is on */
    const d = Math.hypot(head.x - W / 2, head.y - H / 2);
    if (head.depth < 7 && d < Math.min(W, H) * 0.16) {
      if (!aim || d < aim.d) {
        aim = { d, x: head.x, y: head.y, size, colour: f.colour, kind: f.kind, depth: head.depth, f };
      }
    }
  }
  void thickness;
  void t;
}

/* soft patches on the grass so the ground is not one flat colour */
function drawMottle() {
  const step = 4.2;
  const base = Math.floor((cam.z - 20) / step);
  for (let i = 0; i <= 12; i++) {
    const idx = base + i;
    const z = idx * step;
    for (const side of [-1, 1]) {
      const off = side * (2.5 + hash(idx * 5.1 + side) * 16);
      const p = beside(z, off);
      const g = project(p.x, 0, p.z);
      if (!g || g.depth > 26) continue;
      const r = (0.9 + hash(idx * 9.3) * 1.6) * g.k;
      const dark = hash(idx * 2.7 + side) > 0.5;
      ctx.fillStyle = dark ? 'rgba(70, 96, 52, 0.16)' : 'rgba(174, 190, 126, 0.14)';
      ctx.beginPath();
      ctx.ellipse(g.x, g.y, r, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/* small grass tufts beside the path, for near detail */
function drawTufts(t) {
  const step = 0.9;
  const base = Math.floor((cam.z - 12) / step);
  ctx.strokeStyle = 'rgba(78, 106, 54, 0.55)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 26; i++) {
    const idx = base + i;
    const z = idx * step;
    for (const side of [-1, 1]) {
      const off = side * (1.6 + hash(idx * 3.3 + side) * 7.5);
      const p = beside(z, off);
      const g = project(p.x, 0, p.z);
      if (!g || g.depth > 14) continue;
      const hgt = (0.12 + hash(idx * 7.1) * 0.2) * g.k;
      for (let b = 0; b < 3; b++) {
        const sway = Math.sin(t * 1.4 + idx + b) * 0.08 * hgt;
        ctx.beginPath();
        ctx.moveTo(g.x + b * 2, g.y);
        ctx.quadraticCurveTo(g.x + b * 2 + sway, g.y - hgt * 0.6, g.x + b * 2 + sway * 2, g.y - hgt);
        ctx.stroke();
      }
    }
  }
}

/* ---------- farms, windmills, trees ---------- */

function drawBarn(x, z, scaleSeed, t) {
  const p = project(x, 0, z);
  if (!p) return;
  const s = p.k * 1.0;
  if (s < 0.6 || s > 900) return;
  const w = 6.2 * s;
  const h = 3.1 * s;
  const base = p.y;
  ctx.save();
  /* body */
  ctx.fillStyle = '#9e6a58';
  ctx.fillRect(p.x - w / 2, base - h, w, h);
  ctx.fillStyle = 'rgba(70, 44, 36, 0.28)';
  ctx.fillRect(p.x - w / 2, base - h * 0.28, w, h * 0.28);
  /* roof */
  ctx.fillStyle = '#7a5145';
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2 - w * 0.06, base - h);
  ctx.lineTo(p.x, base - h - h * 0.62);
  ctx.lineTo(p.x + w / 2 + w * 0.06, base - h);
  ctx.closePath();
  ctx.fill();
  /* door and a warm window */
  ctx.fillStyle = '#5f4034';
  const dw = w * 0.22;
  ctx.fillRect(p.x - dw / 2, base - h * 0.62, dw, h * 0.62);
  if (h > 26) {
    ctx.fillStyle = 'rgba(255, 214, 150,' + (0.55 + Math.sin(t * 1.2 + scaleSeed) * 0.12).toFixed(3) + ')';
    ctx.fillRect(p.x + w * 0.18, base - h * 0.68, w * 0.12, h * 0.16);
    ctx.strokeStyle = 'rgba(90, 60, 45, 0.5)';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.strokeRect(p.x + w * 0.18, base - h * 0.68, w * 0.12, h * 0.16);
  }
  ctx.restore();
}

function drawWindmill(x, z, t) {
  const p = project(x, 0, z);
  if (!p) return;
  const s = p.k * 1.0;
  const h = 13 * s;
  const w = 4.2 * s;
  ctx.save();
  ctx.fillStyle = '#e8ddc9';
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2, p.y);
  ctx.lineTo(p.x - w / 3.4, p.y - h);
  ctx.lineTo(p.x + w / 3.4, p.y - h);
  ctx.lineTo(p.x + w / 2, p.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(120, 96, 74, 0.28)';
  ctx.beginPath();
  ctx.moveTo(p.x + w * 0.12, p.y);
  ctx.lineTo(p.x + w / 3.6, p.y - h);
  ctx.lineTo(p.x + w / 3.4, p.y - h);
  ctx.lineTo(p.x + w / 2, p.y);
  ctx.closePath();
  ctx.fill();
  /* cap */
  ctx.fillStyle = '#8b6552';
  ctx.beginPath();
  ctx.moveTo(p.x - w / 3.6, p.y - h);
  ctx.quadraticCurveTo(p.x, p.y - h - w * 0.55, p.x + w / 3.6, p.y - h);
  ctx.closePath();
  ctx.fill();
  /* sails */
  const cx = p.x; const cy = p.y - h - w * 0.18;
  const rot = t * 0.5;
  const len = w * 1.65;
  ctx.strokeStyle = '#f6ecd8';
  ctx.lineWidth = Math.max(1.2, w * 0.07);
  for (let i = 0; i < 4; i++) {
    const a = rot + (i * Math.PI) / 2;
    const ex = cx + Math.cos(a) * len;
    const ey = cy + Math.sin(a) * len * 0.92;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(246, 236, 216, 0.5)';
    ctx.lineWidth = Math.max(1.2, w * 0.2);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * len * 0.3, cy + Math.sin(a) * len * 0.28);
    ctx.lineTo(cx + Math.cos(a) * len * 0.92, cy + Math.sin(a) * len * 0.85);
    ctx.stroke();
    ctx.strokeStyle = '#f6ecd8';
    ctx.lineWidth = Math.max(1.2, w * 0.07);
  }
  ctx.fillStyle = '#6f5443';
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(1.5, w * 0.1), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTree(x, z, seed) {
  const p = project(x, 0, z);
  if (!p) return;
  const s = p.k * (0.8 + hash(seed) * 0.5);
  const h = 4.6 * s;
  const w = 3.4 * s;
  ctx.save();
  ctx.fillStyle = '#6b5540';
  ctx.fillRect(p.x - w * 0.06, p.y - h * 0.5, w * 0.12, h * 0.5);
  const tone = hash(seed * 2.7);
  const green = tone > 0.5 ? '#5f7a4c' : '#6d8752';
  ctx.fillStyle = green;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + seed;
    ctx.beginPath();
    ctx.ellipse(p.x + Math.cos(a) * w * 0.22, p.y - h * 0.62 + Math.sin(a) * h * 0.1, w * 0.46, h * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(150, 172, 118, 0.55)';
  ctx.beginPath();
  ctx.ellipse(p.x - w * 0.14, p.y - h * 0.74, w * 0.3, h * 0.16, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* ---------- lamps and strings of lights ---------- */

function lampPosts() {
  const step = 12;
  const base = Math.floor((cam.z - 40) / step);
  const list = [];
  for (let i = 0; i <= 14; i++) {
    const idx = base + i;
    const z = idx * step + 6;
    const side = idx % 2 === 0 ? -1 : 1;
    const p = beside(z, side * 2.55);
    list.push({ x: p.x, z: p.z, side });
  }
  return list;
}

function drawLamp(lamp, t) {
  const p = project(lamp.x, 0, lamp.z);
  if (!p) return;
  const s = p.k;
  const h = 4.3 * s;
  const top = project(lamp.x, 4.3, lamp.z);
  if (!top) return;
  ctx.save();
  ctx.strokeStyle = '#4f4840';
  ctx.lineWidth = Math.max(1.2, 0.07 * s);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(top.x, top.y);
  ctx.stroke();
  /* the lamp head */
  ctx.fillStyle = '#3f3a33';
  ctx.beginPath();
  ctx.ellipse(top.x, top.y, Math.max(2, 0.16 * s), Math.max(2, 0.1 * s), 0, 0, Math.PI * 2);
  ctx.fill();
  const flicker = 0.86 + Math.sin(t * 2.6 + lamp.z) * 0.1;
  const glow = ctx.createRadialGradient(top.x, top.y + 0.12 * s, 0, top.x, top.y + 0.12 * s, 1.5 * s);
  glow.addColorStop(0, 'rgba(255, 232, 168,' + (0.95 * flicker).toFixed(2) + ')');
  glow.addColorStop(0.16, 'rgba(255, 214, 140,' + (0.45 * flicker).toFixed(2) + ')');
  glow.addColorStop(1, 'rgba(255, 200, 120, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(top.x, top.y + 0.12 * s, 1.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 246, 214, 0.95)';
  ctx.beginPath();
  ctx.arc(top.x, top.y + 0.1 * s, Math.max(1.6, 0.075 * s), 0, Math.PI * 2);
  ctx.fill();
  /* the pool of light on the path */
  const pool = project(lamp.x - lamp.side * 1.3, 0, lamp.z);
  if (pool) {
    const g2 = ctx.createRadialGradient(pool.x, pool.y, 0, pool.x, pool.y, 2.6 * s);
    g2.addColorStop(0, 'rgba(255, 219, 150, 0.16)');
    g2.addColorStop(1, 'rgba(255, 219, 150, 0)');
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.ellipse(pool.x, pool.y, 2.6 * s, 0.9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStrings(lamps, t) {
  for (let i = 0; i < lamps.length - 1; i++) {
    const a = lamps[i]; const b = lamps[i + 1];
    if (a.side !== b.side) continue;
    const pa = project(a.x, 4.25, a.z);
    const pb = project(b.x, 4.25, b.z);
    if (!pa || !pb) continue;
    if (pa.depth > 46 && pb.depth > 46) continue;
    ctx.save();
    ctx.strokeStyle = 'rgba(58, 50, 42, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    const midx = (pa.x + pb.x) / 2;
    const midy = (pa.y + pb.y) / 2 + Math.abs(pb.x - pa.x) * 0.1 + 4;
    ctx.quadraticCurveTo(midx, midy, pb.x, pb.y);
    ctx.stroke();
    for (let k = 1; k < 7; k++) {
      const u = k / 7;
      const x = (1 - u) * (1 - u) * pa.x + 2 * (1 - u) * u * midx + u * u * pb.x;
      const y = (1 - u) * (1 - u) * pa.y + 2 * (1 - u) * u * midy + u * u * pb.y;
      const flick = 0.7 + 0.3 * Math.sin(t * 2 + k + i);
      const g = ctx.createRadialGradient(x, y, 0, x, y, 9);
      g.addColorStop(0, 'rgba(255, 238, 186,' + (0.9 * flick).toFixed(2) + ')');
      g.addColorStop(1, 'rgba(255, 220, 150, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 248, 220, 0.95)';
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/* ---------- the bridge ---------- */

function drawBridge(r) {
  const z0 = r.z - r.half - 0.6;
  const z1 = r.z + r.half + 0.6;
  for (let i = 0; i < 26; i++) {
    const za = z0 + ((z1 - z0) * i) / 26;
    const zb = z0 + ((z1 - z0) * (i + 1)) / 26;
    const p1 = project(...corner(za, -2.5));
    const p2 = project(...corner(za, 2.5));
    const p3 = project(...corner(zb, 2.5));
    const p4 = project(...corner(zb, -2.5));
    if (!p1 || !p2 || !p3 || !p4) continue;
    ctx.fillStyle = i % 2 ? '#b08a63' : '#a67f5a';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 64, 44, 0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  /* railings */
  for (const side of [-1, 1]) {
    const a = project(...corner(z0, side * 2.5));
    const b = project(...corner(z1, side * 2.5));
    if (!a || !b) return;
    const ah = project(...corner(z0, side * 2.5));
    ctx.strokeStyle = '#8a6849';
    ctx.lineWidth = Math.max(1.4, 0.05 * a.k);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - 0.95 * a.k);
    ctx.lineTo(b.x, b.y - 0.95 * b.k);
    ctx.stroke();
    const posts = 6;
    for (let i = 0; i <= posts; i++) {
      const zz = z0 + ((z1 - z0) * i) / posts;
      const p = project(...corner(zz, side * 2.5));
      if (!p) continue;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y - 0.95 * p.k);
      ctx.stroke();
    }
    void ah;
  }
}

/* ---------- the whole frame ---------- */

function draw(t) {
  aim = null;
  focal = Math.max(240, Math.min(W * 0.74, H * 1.15));
  horizon = H * 0.5 + cam.pitch * H * 0.8;

  drawSky(t);
  drawGround();

  const rivers = riverBands();
  drawRivers(rivers);
  drawBeds();
  drawPath(t);

  /* the bridge sits on the nearest river */
  for (const r of rivers) {
    if (Math.abs(r.z - cam.z) < 120) drawBridge(r);
  }

  const lamps = lampPosts();
  const items = [];

  /* farms */
  const farmBase = Math.floor((cam.z - 55) / 40);
  for (let i = 0; i <= 4; i++) {
    const idx = farmBase + i;
    const z = idx * 40 + 20;
    const side = idx % 2 ? 1 : -1;
    const off = side * (17 + hash(idx * 13.2) * 14);
    const p = beside(z, off);
    const pr = project(p.x, 0, p.z);
    if (!pr) continue;
    items.push({ depth: pr.depth, draw: () => drawBarn(p.x, p.z, idx, t) });
  }
  /* windmills */
  const millBase = Math.floor((cam.z - 120) / 240);
  for (let i = 0; i <= 2; i++) {
    const idx = millBase + i;
    const z = idx * 240 + 120;
    const side = idx % 2 ? 1 : -1;
    const p = beside(z, side * 33);
    const pr = project(p.x, 0, p.z);
    if (!pr) continue;
    items.push({ depth: pr.depth, draw: () => drawWindmill(p.x, p.z, t) });
  }
  /* trees */
  const treeBase = Math.floor((cam.z - 30) / 14);
  for (let i = 0; i <= 12; i++) {
    const idx = treeBase + i;
    const z = idx * 14 + 5;
    for (const side of [-1, 1]) {
      if (hash(idx * 2.1 + side * 7) < 0.55) continue;
      const off = side * (9 + hash(idx * 4.4 + side) * 26);
      const p = beside(z, off);
      const pr = project(p.x, 0, p.z);
      if (!pr) continue;
      items.push({ depth: pr.depth, draw: () => drawTree(p.x, p.z, idx + side) });
    }
  }
  /* lamps */
  for (const lamp of lamps) {
    const pr = project(lamp.x, 0, lamp.z);
    items.push({ depth: pr ? pr.depth : 0, draw: () => drawLamp(lamp, t) });
  }
  const stringStart = lamps.length - 1;
  items.push({ depth: 5, draw: () => drawStrings(lamps, t) });
  void stringStart;

  items.sort((a, b) => b.depth - a.depth);
  /* far scenery first, then the tulips, then near things */
  for (const it of items) {
    if (it.depth > 26) it.draw();
  }
  drawMottle();
  drawTufts(t);
  drawTulips(t, 0);
  for (const it of items) {
    if (it.depth <= 26) it.draw();
  }

  /* the aim marker: a thin white ring and a small arrow */
  if (aim) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 253, 246, 0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, Math.max(10, aim.size * 0.95), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 253, 246, 0.4)';
    ctx.lineWidth = 4;
    ctx.stroke();
    const ay = aim.y - Math.max(22, aim.size * 1.5);
    ctx.fillStyle = 'rgba(255, 253, 246, 0.95)';
    ctx.beginPath();
    ctx.moveTo(aim.x, ay + 10);
    ctx.lineTo(aim.x - 7, ay);
    ctx.lineTo(aim.x + 7, ay);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* floating sparks */
  for (let i = 0; i < 26; i++) {
    const ph = hash(i * 2.9) * 100;
    const x = ((hash(i * 1.3) * 1.2 - 0.1) * W + Math.sin(t * 0.4 + ph) * 26) % W;
    const y = H * 0.55 + ((hash(i * 5.7) * 0.45 + 0.12) * H + Math.sin(t * 0.5 + ph) * 18) % (H * 0.45);
    const a = 0.18 + 0.5 * Math.abs(Math.sin(t * 0.9 + ph));
    ctx.fillStyle = 'rgba(255, 240, 198,' + a.toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(x, y, 1.2 + hash(i) * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function mixHex(a, b, t) {
  return t < 0 ? a : b;
}

/* ---------- walking ---------- */

function colliders() {
  const list = [];
  const farmBase = Math.floor((cam.z - 55) / 40);
  for (let i = 0; i <= 4; i++) {
    const idx = farmBase + i;
    const z = idx * 40 + 20;
    const side = idx % 2 ? 1 : -1;
    const off = side * (17 + hash(idx * 13.2) * 14);
    const p = beside(z, off);
    list.push({ x: p.x, z: p.z, r: 4.6 });
  }
  const millBase = Math.floor((cam.z - 120) / 240);
  for (let i = 0; i <= 2; i++) {
    const idx = millBase + i;
    const z = idx * 240 + 120;
    const side = idx % 2 ? 1 : -1;
    const p = beside(z, side * 33);
    list.push({ x: p.x, z: p.z, r: 3.2 });
  }
  const treeBase = Math.floor((cam.z - 30) / 14);
  for (let i = 0; i <= 12; i++) {
    const idx = treeBase + i;
    for (const side of [-1, 1]) {
      if (hash(idx * 2.1 + side * 7) < 0.55) continue;
      const z = idx * 14 + 5;
      const off = side * (9 + hash(idx * 4.4 + side) * 26);
      const p = beside(z, off);
      list.push({ x: p.x, z: p.z, r: 1.4 });
    }
  }
  return list;
}

function inWater(x, z) {
  for (const r of riverBands()) {
    if (z > r.z - r.half - 0.4 && z < r.z + r.half + 0.4) {
      if (Math.abs(x - pathX(z)) > 2.3) return true;
    }
  }
  return false;
}

function moveTo(nx, nz) {
  for (const c of colliders()) {
    const dx = nx - c.x;
    const dz = nz - c.z;
    const d = Math.hypot(dx, dz);
    if (d < c.r && d > 0.0001) {
      nx = c.x + (dx / d) * c.r;
      nz = c.z + (dz / d) * c.r;
    }
  }
  if (inWater(nx, nz) && !inWater(cam.x, cam.z)) return;
  cam.x = nx;
  cam.z = nz;
}

function update(dt) {
  if (!state.started || state.paused) return;
  const turn = 1.9 * dt;
  if (keys.left) cam.yaw -= turn;
  if (keys.right) cam.yaw += turn;

  let speed = 0;
  if (keys.fwd) speed += state.running ? 4.4 : 2.05;
  if (keys.back) speed -= 1.5;
  state.speed = speed;

  if (speed) {
    const fx = Math.sin(cam.yaw);
    const fz = -Math.cos(cam.yaw);
    moveTo(cam.x + fx * speed * dt, cam.z + fz * speed * dt);
    cam.bobT += dt * (state.running ? 11 : 7.2);
  } else {
    cam.bobT += dt * 1.2;
  }
  const bobAmp = speed ? (state.running ? 0.055 : 0.035) : 0.008;
  cam.bob = Math.sin(cam.bobT) * bobAmp;
}

/* ---------- aim read-out ---------- */

let lastAimKey = '';
function updateAimText() {
  if (!aim) {
    if (lastAimKey !== 'none') {
      lastAimKey = 'none';
      aimEl.textContent = 'Pick the Flowers';
      aimDot.hidden = true;
      reticle.classList.remove('aiming');
      pickBtn.classList.remove('ready');
    }
    return;
  }
  const name = KIND_LABEL(aim.kind);
  const key = aim.kind + aim.colour;
  if (key !== lastAimKey) {
    lastAimKey = key;
    aimEl.textContent = colourWord(aim.colour) + ' ' + name;
    aimDot.hidden = false;
    aimDot.style.background = aim.colour;
    reticle.classList.add('aiming');
    pickBtn.classList.add('ready');
  }
}

function KIND_LABEL(kind) {
  const k = KINDS.find((x) => x.id === kind);
  const base = k ? k.name : 'Flower';
  return base;
}

/* ---------- picking ---------- */

let toastTimer = 0;
function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), 1900);
}

function refreshCount() {
  countEl.textContent = String(basketFlowers().length);
}

function pick() {
  if (!state.started || state.paused) return;
  if (!aim) {
    toast('Aim at a flower, then pick.');
    return;
  }
  const flower = {
    id: uid(),
    kind: aim.kind,
    colour: aim.colour,
    colourName: colourName(aim.colour),
    picked: Date.now(),
    len: 48 + Math.round(Math.random() * 12),
  };
  addToBasket(flower);
  refreshCount();
  flyToBasket(aim.x, aim.y, aim.colour);
  toast(colourWord(aim.colour) + ' ' + KIND_LABEL(aim.kind) + ' in your basket');
  pulseBasket();
}

function colourWord(hex) {
  const names = {
    '#e9884f': 'Apricot', '#e6819c': 'Pink', '#f4ecdd': 'Ivory', '#f0c95f': 'Yellow', '#c191c9': 'Lilac',
    '#e2624f': 'Red', '#f0b3c4': 'Blush', '#f7dfae': 'Cream', '#a9bde2': 'Blue', '#e9a07c': 'Peach',
  };
  return names[hex] || 'Rose';
}

function colourName(hex) { return colourWord(hex).toLowerCase(); }

function flyToBasket(x, y, colour) {
  const target = document.getElementById('basketPill').getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'flyer';
  const size = 26;
  el.style.left = x - size / 2 + 'px';
  el.style.top = y - size / 2 + 'px';
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  el.style.background = colour;
  el.style.boxShadow = '0 4px 12px rgba(60,40,30,0.28)';
  document.body.appendChild(el);
  requestAnimationFrame(() => {
    el.style.left = target.left + target.width / 2 - 8 + 'px';
    el.style.top = target.top + target.height / 2 - 8 + 'px';
    el.style.width = '16px';
    el.style.height = '16px';
    el.style.opacity = '0.2';
  });
  setTimeout(() => el.remove(), 800);
}

function pulseBasket() {
  const el = document.getElementById('basketPill');
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
}

/* ---------- basket sheet ---------- */

function openBasket() {
  const list = basketFlowers();
  basketList.innerHTML = '';
  if (!list.length) {
    basketNote.textContent = 'The basket is empty. Walk up to a flower and pick it.';
  } else {
    basketNote.textContent = list.length + (list.length === 1 ? ' flower' : ' flowers') + ' saved in this browser.';
    for (const row of flowerSummary(list)) {
      const li = document.createElement('li');
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = row.colour;
      const name = document.createElement('span');
      const k = KINDS.find((x) => x.id === row.kind);
      name.textContent = (k ? k.name : 'Flower') + ' · ' + colourName(row.colour);
      const n = document.createElement('span');
      n.className = 'n';
      n.textContent = '\u00d7 ' + row.n;
      li.append(sw, name, n);
      basketList.appendChild(li);
    }
  }
  basketSheet.classList.remove('hidden');
}

/* ---------- input ---------- */

function bindHold(btn) {
  const dir = btn.dataset.dir;
  let lastDown = 0;
  const on = (e) => {
    e.preventDefault();
    keys[dir] = true;
    btn.classList.add('on');
    if (dir === 'fwd') {
      const now = performance.now();
      if (now - lastDown < 330) state.running = true;
      lastDown = now;
    }
    btn.setPointerCapture && e.pointerId != null && btn.setPointerCapture(e.pointerId);
  };
  const off = (e) => {
    if (e) e.preventDefault();
    keys[dir] = false;
    btn.classList.remove('on');
    if (dir === 'fwd') {
      state.running = false;
      lastDown = 0;
    }
  };
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointercancel', off);
  btn.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && keys[dir]) off(e); });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

function bindLook() {
  let dragging = false;
  let lx = 0; let ly = 0; let id = null;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true; id = e.pointerId; lx = e.clientX; ly = e.clientY;
    canvas.classList.add('dragging');
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== id) return;
    const dx = e.clientX - lx;
    const dy = e.clientY - ly;
    lx = e.clientX; ly = e.clientY;
    cam.yaw += dx * 0.0042;
    cam.pitch = clamp(cam.pitch - dy * 0.0022, -0.2, 0.3);
  });
  const stop = () => { dragging = false; id = null; canvas.classList.remove('dragging'); };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
}

function start() {
  state.started = true;
  startScreen.classList.add('hidden');
  cam.x = pathX(0);
  cam.z = 0;
}

function setPaused(on) {
  if (!state.started) return;
  state.paused = on;
  pauseScreen.classList.toggle('hidden', !on);
  if (on) {
    pauseNote.textContent = 'You have ' + basketFlowers().length + ' flowers in the basket.';
  }
}

/* ---------- frame ---------- */

const MIN_FRAME = 1000 / 32;

function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!state.started || state.paused) return;
  update(dt);
  state.t += dt;
  if (now - lastDraw < MIN_FRAME) return;
  lastDraw = now;
  draw(state.t);
  updateAimText();
}

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  focal = Math.max(240, Math.min(W * 0.74, H * 1.15));
  horizon = H * 0.5;
  if (state.started) draw(state.t);
}

function init() {
  resize();
  cam.x = pathX(0);
  refreshCount();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 220));

  document.getElementById('startBtn').addEventListener('click', start);
  document.getElementById('resumeBtn').addEventListener('click', () => setPaused(false));
  document.getElementById('pauseBtn').addEventListener('click', () => setPaused(!state.paused));
  pickBtn.addEventListener('click', pick);

  for (const btn of document.querySelectorAll('.dbtn')) bindHold(btn);
  bindLook();

  document.getElementById('basketPill').addEventListener('click', openBasket);
  document.getElementById('basketClose').addEventListener('click', () => basketSheet.classList.add('hidden'));
  document.getElementById('basketBack').addEventListener('click', () => basketSheet.classList.add('hidden'));
  basketSheet.addEventListener('click', (e) => { if (e.target === basketSheet) basketSheet.classList.add('hidden'); });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'w') keys.fwd = true;
    if (e.key === 'ArrowDown' || e.key === 's') keys.back = true;
    if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd') keys.right = true;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pick(); }
  });
  document.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'w') keys.fwd = false;
    if (e.key === 'ArrowDown' || e.key === 's') keys.back = false;
    if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd') keys.right = false;
  });

  window.__trail = {
    cam, state, start, pick,
    walk: (s) => { cam.z += s; },
    look: (yaw, pitch) => { cam.yaw = yaw; if (pitch != null) cam.pitch = pitch; },
    tick: (t) => draw(t),
    aimInfo: () => aim && { kind: aim.kind, colour: aim.colour, depth: aim.depth },
    basketCount: () => basketFlowers().length,
    prettyDate,
  };

  /* a first frame so the meadow shows behind the cover */
  state.t = 0;
  draw(0);
  aimPill.dataset.ready = '1';
  raf = requestAnimationFrame(frame);
}

if (!ctx) {
  document.getElementById('noWebgl').classList.remove('hidden');
} else {
  init();
}
