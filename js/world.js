/* Florilla Web - the endless meadow.
   The trail is a curve in trail-space: s runs forward, dx is the offset
   from the centre line. Every chunk is generated from a hash of the seed,
   so a rebuild gives the identical meadow and nothing pops or shuffles. */

import {
  Geo, C, rgb, mixc, shade, flowerGeo, grassGeo, treeGeo, bushGeo, rockGeo,
  fenceGeo, barnGeo, millTowerGeo, millBladesGeo, bridgeGeo, riverGeo,
  hillGeo, beeGeo, FLOWER_KINDS,
} from './geo.js';
import { mIdentity, INSTANCE_FLOATS } from './gl.js';

export const CHUNK = 24;
export const TRAIL_HALF = 1.85;
export const EYE = 1.62;

/* ---------- deterministic randomness ---------- */

function hash3(a, b, c) {
  let h = 2166136261 >>> 0;
  h = Math.imul(h ^ (a >>> 0), 16777619);
  h = Math.imul(h ^ (b >>> 0), 16777619);
  h = Math.imul(h ^ (c >>> 0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return h >>> 0;
}

function rngAt(seed, a, b, c = 0) {
  let s = hash3(hash3(seed, a, b), c, 0x9e3779b9);
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- the trail ---------- */

export function trailX(s) {
  return 7 * Math.sin(s * 0.016) + 3.4 * Math.sin(s * 0.037 + 1.2) + 1.3 * Math.sin(s * 0.083 + 0.4);
}

export function trailSlope(s) {
  return 7 * 0.016 * Math.cos(s * 0.016) + 3.4 * 0.037 * Math.cos(s * 0.037 + 1.2) + 1.3 * 0.083 * Math.cos(s * 0.083 + 0.4);
}

/* The path edge wanders a little, so the trail is not a ruler line. */
export function pathHalf(s) {
  return 1.9 + 0.3 * Math.sin(s * 0.23) + 0.16 * Math.sin(s * 0.71 + 1.1) + 0.09 * Math.sin(s * 1.9);
}

export function groundH(dx, s) {
  const a = Math.abs(dx);
  if (a < 6) {
    /* a very gentle roll on the trail, so the light shifts as you walk */
    const near = 1 - a / 6 * 0.45;
    return (0.028 * Math.sin(s * 0.55 + a * 0.25) + 0.018 * Math.sin(s * 1.7 + a * 0.8)) * near;
  }
  const t = Math.min(1, (a - 6) / 45);
  const wob = 1.35 * Math.sin(s * 0.05 + Math.sign(dx) * 2.1)
    + 0.85 * Math.sin(s * 0.021 + 1.7)
    + 0.5 * Math.sin(s * 0.11 + dx * 0.05);
  return t * t * (1.7 + wob * 0.85) + (a > 60 ? (a - 60) * 0.05 : 0);
}

/* World position from trail coordinates. */
export function toWorld(s, dx) {
  return [trailX(s) + dx, groundH(dx, s), -s];
}

export const FLOWER_COLORS = [
  { name: 'blush', hex: 0xf0aec6 },
  { name: 'rose', hex: 0xe287a1 },
  { name: 'butter', hex: 0xf6dc9b },
  { name: 'cream', hex: 0xfdf4e2 },
  { name: 'lilac', hex: 0xc9b8e0 },
  { name: 'coral', hex: 0xf09c86 },
  { name: 'poppy red', hex: 0xe4716a },
];

const KIND_INFO = {
  tulip: { weight: 22, colors: [0, 1, 2, 5, 3] },
  daisy: { weight: 24, colors: [3, 2, 0, 4] },
  lavender: { weight: 20, colors: [4, 1, 3] },
  poppy: { weight: 13, colors: [6, 5, 1] },
  rose: { weight: 13, colors: [1, 0, 3, 5] },
  peony: { weight: 8, colors: [0, 1, 4, 3] },
};

const KIND_TOTAL = FLOWER_KINDS.reduce((n, k) => n + KIND_INFO[k].weight, 0);

const TREE_TINTS = [rgb(0x9bc386), rgb(0x8bb877), rgb(0xaecf9a), rgb(0x95bd81), rgb(0x86ad72)];
const BLOSSOM_TINT = rgb(0xf0c2ce);
const STONE_TINT = rgb(0xd8d2bc);

function pickKind(r) {
  let t = r() * KIND_TOTAL;
  for (const k of FLOWER_KINDS) {
    t -= KIND_INFO[k].weight;
    if (t <= 0) return k;
  }
  return 'tulip';
}

/* ---------- geometry helpers ---------- */

function addFlex(geo, height, amp) {
  for (let i = 0; i < geo.p.length; i += 3) {
    const y = geo.p[i + 1] / height;
    const t = Math.max(0, Math.min(1, y));
    geo.f[i / 3] = t * t * amp;
  }
  return geo;
}

function emptyGeo() {
  const g = new Geo();
  g.tri([0, -1, 0], [0.02, -1, 0], [0, -1, 0.02], [1, 1, 1]);
  return g.finalize();
}

/* ---------- the world ---------- */

export class World {
  constructor(renderer, seed = 1) {
    this.r = renderer;
    this.seed = seed >>> 0;
    this.chunk = null;
    this.ps = 0;
    this.flowers = [];
    this.beds = [];
    this.bridges = [];
    this.bees = [];
    this.pickedIds = new Set();

    const mesh = (geo, cap) => renderer.mesh(geo, cap);

    this.m = {
      path: mesh(emptyGeo(), 1),
      meadowL: mesh(emptyGeo(), 1),
      meadowR: mesh(emptyGeo(), 1),
      grass: mesh(grassGeo(rngAt(this.seed, 909)), 9000),
      fence: mesh(fenceGeo(), 110),
      tree: mesh(treeGeo(rngAt(this.seed, 17)), 90),
      bush: mesh(bushGeo(rngAt(this.seed, 23)), 40),
      rock: mesh(rockGeo(rngAt(this.seed, 29)), 140),
      barn: mesh(barnGeo(), 6),
      millTower: mesh(millTowerGeo(), 3),
      millBlades: mesh(millBladesGeo(), 3),
      hill: mesh(hillGeo(rngAt(this.seed, 31)), 24),
      bridge: mesh(bridgeGeo(), 3),
      river: mesh(riverGeo(), 3),
      bee: mesh(beeGeo(), 14),
    };

    this.flowerMeshes = {};
    this.flowerSlot = {};
    for (const kind of FLOWER_KINDS) {
      const built = flowerGeo(kind);
      addFlex(built.geo, built.height, 0.035);
      this.flowerMeshes[kind] = mesh(built.geo, 200);
      this.flowerSlot[kind] = 0;
    }
    this.flowerHeight = {};
    for (const kind of FLOWER_KINDS) this.flowerHeight[kind] = flowerGeo(kind).height;

    this.beeData = [];
    this.build(0, true);
  }

  /* s of the bridge nearest a chunk, or null. */
  bridgeForChunk(chunk) {
    return chunk % 6 === 2 ? chunk * CHUNK + 8 : null;
  }

  bridgesNear(chunk) {
    const out = [];
    for (let c = chunk - 2; c <= chunk + 5; c++) {
      const s = this.bridgeForChunk(c);
      if (s !== null) out.push(s);
    }
    return out;
  }

  /* Walkable half width at a trail position. */
  bandAt(s) {
    for (const b of this.bridges) {
      if (Math.abs(s - b) < 6.2) return 1.6;
    }
    return TRAIL_HALF;
  }

  deckAt(s, dx) {
    for (const b of this.bridges) {
      if (Math.abs(s - b) < 6.4 && Math.abs(dx) < 2.15) return 0.17;
    }
    return 0;
  }

  build(ps, force = false) {
    const chunk = Math.floor(ps / CHUNK);
    if (!force && chunk === this.chunk) return false;
    this.chunk = chunk;
    this.ps = ps;
    this.bridges = this.bridgesNear(chunk);
    this.flowers = [];
    this.beds = [];
    this.beeData = [];

    this.buildGround(ps);
    this.buildScenery(ps, chunk);
    this.buildFlowers(ps, chunk);
    this.buildBees(ps);
    this.upload();
    return true;
  }

  /* ---------- ground ---------- */

  buildGround(ps) {
    const step = 2.5;
    const s0 = Math.floor((ps - 60) / step) * step;
    const rows = [];
    for (let i = 0; i < 78; i++) rows.push(s0 + i * step);

    const pathT = [-1, -0.62, -0.22, 0.22, 0.62, 1];
    const meadowExtra = [0, 0.35, 1.2, 3.2, 6.2, 10.5, 17, 26, 40, 58, 82, 112];

    const rough = (s, j) => (rngAt(this.seed, Math.round(s * 2), j, 7)() - 0.5);

    const makeRibbon = (offsetsAt, colorFor, yOff) => {
      const positions = [];
      const colors = [];
      const idx = [];
      const cols = offsetsAt(0).length;
      for (let i = 0; i < rows.length; i++) {
        const s = rows[i];
        const colsDx = offsetsAt(s);
        for (let j = 0; j < colsDx.length; j++) {
          const dx = colsDx[j];
          const x = trailX(s) + dx;
          const y = groundH(dx, s) + yOff;
          positions.push(x, y, -s);
          colors.push(...colorFor(dx, s, j));
        }
      }
      const w = cols;
      for (let i = 0; i < rows.length - 1; i++) {
        for (let j = 0; j < w - 1; j++) {
          const a = i * w + j, b = a + 1, c = a + w, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      return this.finishGround(positions, colors, idx, rows.length, w);
    };

    const pathColor = (dx, s) => {
      const t = Math.abs(dx) / pathHalf(s);
      const base = mixc(rgb(0xe7d9bd), rgb(0xcdb692), t * 0.9);
      const cell = rngAt(this.seed, Math.round(s * 0.7), Math.round(dx * 1.6), 7);
      const n = (cell() - 0.5) * 1.6 + rough(s, Math.round(dx)) * 0.6;
      return shade(base, 1 + n * 0.055);
    };

    const meadowColor = (dx, s) => {
      const a = Math.abs(dx);
      const r = rngAt(this.seed, Math.round(s / 2), Math.round(a), 3);
      let c = C.grass[Math.floor(r() * C.grass.length)];
      const edge = Math.max(0, 1 - Math.min(1, (a - pathHalf(s)) / 2.2));
      c = mixc(c, rgb(0x9cbb8a), edge * 0.3);
      const worn = Math.max(0, 1 - Math.min(1, (a - pathHalf(s)) / 0.55));
      c = mixc(c, rgb(0xd9c8a8), worn * 0.6);
      const rise = Math.min(1, groundH(dx, s) / 4);
      c = mixc(c, rgb(0xc2d7b2), rise * 0.4);
      return shade(c, (1 + (r() - 0.5) * 0.1) * 0.94);
    };

    const pathCols = (s) => pathT.map((t) => t * pathHalf(s));
    const leftCols = (s) => meadowExtra.map((e) => -(pathHalf(s) + e));
    const rightCols = (s) => meadowExtra.map((e) => pathHalf(s) + e).reverse();

    this.r.updateMesh(this.m.path, makeRibbon(pathCols, pathColor, 0.025));
    this.r.updateMesh(this.m.meadowL, makeRibbon(leftCols, meadowColor, 0));
    this.r.updateMesh(this.m.meadowR, makeRibbon(rightCols, meadowColor, 0));
  }

  /* Smooth normals from a height/position grid. */
  finishGround(positions, colors, idx, rows, cols) {
    const n = new Float32Array(positions.length);
    const get = (i, j) => {
      const k = (i * cols + j) * 3;
      return [positions[k], positions[k + 1], positions[k + 2]];
    };
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(rows - 1, i + 1);
        const j0 = Math.max(0, j - 1), j1 = Math.min(cols - 1, j + 1);
        const A = get(i0, j), B = get(i1, j);
        const P0 = get(i, j0), P1 = get(i, j1);
        const tx = [P1[0] - P0[0], P1[1] - P0[1], P1[2] - P0[2]];
        const ts = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
        let nx = tx[1] * ts[2] - tx[2] * ts[1];
        let ny = tx[2] * ts[0] - tx[0] * ts[2];
        let nz = tx[0] * ts[1] - tx[1] * ts[0];
        const len = Math.hypot(nx, ny, nz) || 1;
        if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const k = (i * cols + j) * 3;
        n[k] = nx / len; n[k + 1] = ny / len; n[k + 2] = nz / len;
      }
    }
    /* make every ground triangle face up, so the sky light lands on it */
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = positions[b] - positions[a];
      const uy = positions[b + 1] - positions[a + 1];
      const uz = positions[b + 2] - positions[a + 2];
      const vx = positions[c] - positions[a];
      const vy = positions[c + 1] - positions[a + 1];
      const vz = positions[c + 2] - positions[a + 2];
      const ny = uz * vx - ux * vz;
      if (ny < 0) {
        const tmp = idx[t + 1];
        idx[t + 1] = idx[t + 2];
        idx[t + 2] = tmp;
      }
    }

    return {
      p: new Float32Array(positions),
      n,
      c: new Float32Array(colors),
      f: new Float32Array(positions.length / 3),
      m: new Float32Array(positions.length / 3),
      i: new Uint16Array(idx),
    };
  }

  /* ---------- scenery ---------- */

  set(mesh, i, x, y, z, sx, sy, sz, yaw, tint, spin) {
    this.r.setInstance(mesh, i, x, y, z, sx, sy, sz, yaw || 0, tint);
    if (spin) this.r.setSpin(mesh, i, spin);
  }

  buildScenery(ps, chunk) {
    const R = this.r;
    let gi = 0, fi = 0, ti = 0, bi = 0, ri = 0, bni = 0, hi = 0;
    let bridgeIdx = 0, riverIdx = 0;
    this.millShapes = [];
    this.grassList = [];

    /* bridges and their rivers */
    for (const bs of this.bridges) {
      if (riverIdx < 2) R.setInstance(this.m.river, riverIdx, trailX(bs), 0, -bs, 1, 1, 1, 0);
      if (bridgeIdx < 2) R.setInstance(this.m.bridge, bridgeIdx, trailX(bs), 0.02, -bs, 1, 1, 1, 0);
      riverIdx++; bridgeIdx++;
    }

    const nearRiver = (s) => this.bridges.some((b) => Math.abs(s - b) < 6.5);

    for (let c = chunk - 1; c <= chunk + 4; c++) {
      const r = rngAt(this.seed, c, 5);

      /* grass: fewer tufts, and the ones behind the camera are left out of the draw */
      const grassCount = 1200;
      for (let i = 0; i < grassCount; i++) {
        if (gi >= this.m.grass.capacity) break;
        const s = c * CHUNK + r() * CHUNK;
        if (s < ps - 30 || s > ps + 64) continue;
        if (nearRiver(s)) continue;
        const side = r() < 0.5 ? -1 : 1;
        const dx = side * (pathHalf(s) - 0.45 + Math.pow(r(), 1.5) * 20);
        if (Math.abs(dx) < pathHalf(s) - 0.5) continue;
        const x = trailX(s) + dx;
        const y = groundH(dx, s);
        const sc = 0.85 + r() * 0.75;
        const sy = sc * (0.85 + r() * 0.45);
        const gy = r() * 6.28;
        R.setInstance(this.m.grass, gi++, x, y, -s, sc, sy, sc, gy);
        this.grassList.push({ x, y, z: -s, sx: sc, sy, sz: sc, yaw: gy });
      }

      /* fences: a run on one side, sometimes */
      if (r() < 0.55 && !nearRiver(c * CHUNK + CHUNK / 2)) {
        const side = r() < 0.5 ? -1 : 1;
        const start = c * CHUNK + r() * 8;
        const bays = 4 + Math.floor(r() * 7);
        for (let i = 0; i < bays; i++) {
          if (fi >= this.m.fence.capacity) break;
          const s = start + i * 2.2;
          const dx = side * (pathHalf(s) + 1.15);
          const x = trailX(s) + dx;
          const yaw = Math.atan2(trailSlope(s), -1);
          R.setInstance(this.m.fence, fi++, x, groundH(dx, s), -s, 1, 1, 1, yaw);
        }
      }

      /* trees */
      const trees = 4 + Math.floor(r() * 4);
      for (let i = 0; i < trees; i++) {
        if (ti >= this.m.tree.capacity) break;
        const s = c * CHUNK + r() * CHUNK;
        const side = r() < 0.5 ? -1 : 1;
        const dx = side * (pathHalf(s) + 9 + Math.pow(r(), 0.85) * 24);
        const sc = 0.7 + r() * 0.7;
        const blossom = r() < 0.13;
        const tint = blossom ? BLOSSOM_TINT : TREE_TINTS[Math.floor(r() * TREE_TINTS.length)];
        const sc2 = blossom ? sc * 0.85 : sc;
        R.setInstance(this.m.tree, ti++, trailX(s) + dx, groundH(dx, s), -s, sc2, sc2 * (0.85 + r() * 0.4), sc2, r() * 6.28, tint);
      }

      /* bushes and rocks */
      for (let i = 0; i < 3; i++) {
        if (bi >= this.m.bush.capacity) break;
        const s = c * CHUNK + r() * CHUNK;
        const side = r() < 0.5 ? -1 : 1;
        const dx = side * (4.8 + r() * 12);
        const sc = 0.7 + r() * 0.8;
        R.setInstance(this.m.bush, bi++, trailX(s) + dx, groundH(dx, s), -s, sc, sc, sc, r() * 6.28);
      }
      for (let i = 0; i < 2; i++) {
        if (ri >= this.m.rock.capacity) break;
        const s = c * CHUNK + r() * CHUNK;
        const side = r() < 0.5 ? -1 : 1;
        const dx = side * (6 + r() * 16);
        const sc = 0.6 + r() * 0.9;
        R.setInstance(this.m.rock, ri++, trailX(s) + dx, groundH(dx, s) - 0.05, -s, sc, sc, sc, r() * 6.28);
      }

      /* a few weeds pushing up through the trail itself */
      for (let i = 0; i < 10; i++) {
        if (gi >= this.m.grass.capacity) break;
        const s = c * CHUNK + r() * CHUNK;
        if (nearRiver(s)) continue;
        const side = r() < 0.5 ? -1 : 1;
        const dx = side * (0.5 + r() * (pathHalf(s) - 0.6));
        const sc = 0.42 + r() * 0.4;
        const wy = r() * 6.28;
        const wx = trailX(s) + dx;
        R.setInstance(this.m.grass, gi++, wx, 0, -s, sc, sc * 0.8, sc, wy);
        this.grassList.push({ x: wx, y: 0, z: -s, sx: sc, sy: sc * 0.8, sz: sc, yaw: wy });
      }

      /* small stones and worn patches along the trail itself */
      for (let i = 0; i < 12; i++) {
        if (ri >= this.m.rock.capacity) break;
        const s = c * CHUNK + r() * CHUNK;
        const side = r() < 0.5 ? -1 : 1;
        const dx = side * (0.4 + r() * (pathHalf(s) - 0.3));
        if (nearRiver(s)) continue;
        const sc = 0.1 + r() * 0.2;
        R.setInstance(this.m.rock, ri++, trailX(s) + dx, 0.0, -s, sc, sc * 0.7, sc, r() * 6.28, STONE_TINT);
      }

      /* a barn now and then */
      if (r() < 0.16 && bni < this.m.barn.capacity) {
        const s = c * CHUNK + 6 + r() * 12;
        const side = r() < 0.5 ? -1 : 1;
        const dx = side * (30 + r() * 16);
        const yaw = side > 0 ? -1.35 : 1.35;
        R.setInstance(this.m.barn, bni++, trailX(s) + dx, groundH(dx, s), -s, 1.1, 1.1, 1.1, yaw);
      }

      /* a windmill further off */
      if (r() < 0.16 && this.millShapes.length < 3) {
        const s = c * CHUNK + 4 + r() * 16;
        const side = r() < 0.5 ? -1 : 1;
        const dx = side * (34 + r() * 24);
        const x = trailX(s) + dx, y = groundH(dx, s);
        const yaw = side > 0 ? -1.45 : 1.45;
        this.millShapes.push({ x, y, z: -s, yaw, spin: r() * 6.28 });
      }
    }

        /* hills on the horizon */
    for (let i = 0; i < 24; i++) {
      if (hi >= this.m.hill.capacity) break;
      const rr = rngAt(this.seed, Math.round(ps / CHUNK), i, 44);
      const s = ps - 70 + rr() * 215;
      const side = i % 2 ? 1 : -1;
      const dx = side * (58 + rr() * 44);
      const sx = 18 + rr() * 18, sy = 5 + rr() * 8, sz = 16 + rr() * 16;
      R.setInstance(this.m.hill, hi++, trailX(s) + dx, -sy * 0.2, -s, sx, sy, sz, rr() * 6.28);
    }

    /* windmill towers and their turning blades */
    this.millShapes.forEach((m, i) => {
      if (i >= 3) return;
      R.setInstance(this.m.millTower, i, m.x, m.y, m.z, 1, 1, 1, m.yaw);
      const ox = Math.sin(m.yaw) * 1.55, oz = Math.cos(m.yaw) * 1.55;
      R.setInstance(this.m.millBlades, i, m.x + ox, m.y + 4.55, m.z + oz, 1, 1, 1, m.yaw, null, m.spin);
    });

    this.counts = { grass: gi, fence: fi, tree: ti, bush: bi, rock: ri, barn: bni, hill: hi, bridge: Math.min(bridgeIdx, 3), river: Math.min(riverIdx, 3) };
    this.millCount = Math.min(this.millShapes.length, 3);
  }

  /* ---------- flowers ---------- */

  buildFlowers(ps, chunk) {
    const R = this.r;
    for (const kind of FLOWER_KINDS) this.flowerSlot[kind] = 0;
    this.flowers = [];
    this.beds = [];

    const spawn = (kind, colorIdx, s, dx, scale, id, r) => {
      const slot = this.flowerSlot[kind];
      if (slot >= this.flowerMeshes[kind].capacity) return;
      this.flowerSlot[kind] = slot + 1;
      const tint = shade(rgb(FLOWER_COLORS[colorIdx].hex), 0.94 + r() * 0.12);
      const yaw = r() * 6.28;
      const x = trailX(s) + dx;
      const y = groundH(dx, s);
      R.setInstance(this.flowerMeshes[kind], slot, x, y, -s, scale, scale, scale, yaw, tint);

      const rec = {
        id, kind, colorIdx, colorName: FLOWER_COLORS[colorIdx].name,
        tint, seed: Math.floor(r() * 1e9),
        stem: +(this.flowerHeight[kind] * scale).toFixed(3),
        x, y, z: -s, scale, yaw, slot,
        picked: false,
      };
      if (this.pickedIds.has(id)) {
        rec.picked = true;
        R.setInstance(this.flowerMeshes[kind], slot, x, y - 2, -s, 0, 0, 0, yaw, tint);
      } else {
        this.flowers.push(rec);
      }
    };

    for (let c = chunk; c <= chunk + 4; c++) {
      const r = rngAt(this.seed, c, 11);
      const bedCount = 4 + Math.floor(r() * 2);
      for (let b = 0; b < bedCount; b++) {
        const kind = pickKind(r);
        const info = KIND_INFO[kind];
        const colorIdx = info.colors[Math.floor(r() * info.colors.length)];
        const side = r() < 0.5 ? -1 : 1;
        const bedS = c * CHUNK + 2 + r() * (CHUNK - 4);
        const bedDx = side * (pathHalf(bedS) + 0.55 + Math.pow(r(), 0.8) * 15);
        if (this.bridges.some((bs) => Math.abs(bedS - bs) < 9)) continue;
        this.beds.push({
          s: bedS, dx: bedDx, kind, colorIdx,
          tint: rgb(FLOWER_COLORS[colorIdx].hex),
          x: trailX(bedS) + bedDx, z: -bedS,
        });

        const n = 9 + Math.floor(r() * 6);
        for (let i = 0; i < n; i++) {
          const ang = r() * 6.28;
          const rad = Math.pow(r(), 0.6) * 1.45;
          const s = bedS + Math.sin(ang) * rad * 0.65;
          const dx = bedDx + Math.cos(ang) * rad;
          const altColors = info.colors.filter((ci) => ci !== colorIdx);
          const ci = r() < 0.3 && altColors.length ? altColors[Math.floor(r() * altColors.length)] : colorIdx;
          spawn(kind, ci, s, dx, 0.95 + r() * 0.45, c + ':' + b + ':' + i, r);
        }
      }

      /* a fringe of single flowers right on the trail edge */
      for (let i = 0; i < 11; i++) {
        const s = c * CHUNK + r() * CHUNK;
        if (this.bridges.some((bs) => Math.abs(s - bs) < 8)) continue;
        const kind = pickKind(r);
        const colors = KIND_INFO[kind].colors;
        const ci = colors[Math.floor(r() * colors.length)];
        const side = r() < 0.5 ? -1 : 1;
        const dx = side * (pathHalf(s) + 0.25 + r() * 1.5);
        spawn(kind, ci, s, dx, 0.85 + r() * 0.4, c + ':v:' + i, r);
      }
    }
  }

  /* ---------- bees ---------- */

  buildBees(ps) {
    const near = this.beds
      .filter((b) => b.s > ps - 6 && b.s < ps + 34)
      .slice(0, 4);
    if (!near.length) return;
    for (let i = 0; i < 12; i++) {
      const bed = near[i % near.length];
      const r = rngAt(this.seed, Math.round(bed.s), i, 77);
      const towardPath = -Math.sign(bed.dx) * 0.9;
      this.beeData.push({
        bed,
        cx: bed.x + towardPath + (r() - 0.5) * 1.8,
        cz: bed.z + (r() - 0.5) * 2.2,
        cy: 0.55 + r() * 0.5,
        rad: 0.35 + r() * 0.55,
        phase: r() * 6.28,
        speed: 0.7 + r() * 0.8,
        x: bed.x, z: bed.z, y: 0.7,
        fx: 0, fz: 0,
      });
    }
    this.updateBees(0, [0, -1e9, 0]);
  }

  updateBees(t, eye) {
    const R = this.r;
    const n = Math.min(this.beeData.length, 12);
    for (let i = 0; i < n; i++) {
      const b = this.beeData[i];
      const a = b.phase + t * b.speed;
      let tx = b.cx + Math.cos(a) * b.rad;
      let tz = b.cz + Math.sin(a * 1.3) * b.rad;
      const ty = b.cy + Math.sin(a * 2.1) * 0.12;
      const d = Math.hypot(eye[0] - tx, eye[2] - tz);
      let lift = 0;
      if (d < 7) {
        const push = (7 - d) * 1.25;
        tx += (tx - eye[0]) / (d || 1) * push;
        tz += (tz - eye[2]) / (d || 1) * push;
        lift = (7 - d) * 0.13;
      }
      b.x += (tx - b.x) * 0.08;
      b.z += (tz - b.z) * 0.08;
      b.y += (ty + 0.55 + lift - b.y) * 0.1;
      const yaw = Math.atan2(Math.cos(a), -Math.sin(a));
      R.setInstance(this.m.bee, i, b.x, b.y, b.z, 1, 1, 1, yaw);
    }
    R.upload(this.m.bee, n);
  }

  update(t, eye, dt) {
    /* windmill blades */
    if (this.millShapes) {
      this.millShapes.forEach((m, i) => {
        if (i >= 3) return;
        this.r.setSpin(this.m.millBlades, i, m.spin);
      });
      this.r.upload(this.m.millBlades, Math.min(this.millShapes.length, 3));
    }
    this.updateBees(t, eye);
  }

  upload() {
    const R = this.r;
    const c = this.counts;
    R.upload(this.m.path, 1);
    R.upload(this.m.meadowL, 1);
    R.upload(this.m.meadowR, 1);
    R.upload(this.m.grass, c.grass);
    R.upload(this.m.fence, c.fence);
    R.upload(this.m.tree, c.tree);
    R.upload(this.m.bush, c.bush);
    R.upload(this.m.rock, c.rock);
    R.upload(this.m.barn, c.barn);
    R.upload(this.m.hill, c.hill);
    R.upload(this.m.bridge, c.bridge);
    R.upload(this.m.river, c.river);
    R.upload(this.m.millTower, this.millCount);
    R.upload(this.m.millBlades, this.millCount);
    for (const kind of FLOWER_KINDS) {
      R.upload(this.flowerMeshes[kind], this.flowerSlot[kind]);
    }
  }

  /* Keep only the grass that the camera can see, and draw just that. */
  cullGrass(eye, yaw, arc) {
    const list = this.grassList || [];
    const mesh = this.m.grass;
    const d = mesh.data;
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = Math.sin(yaw);
    const tanHalf = Math.tan(Math.min(1.35, arc * 0.5));
    const S = INSTANCE_FLOATS;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      const dx = g.x - eye[0];
      const dz = g.z - eye[2];
      const far = dx * dx + dz * dz;
      if (far > 4900) continue;
      /* tufts close to the feet are always kept */
      const near = far < 9;
      const fwd = dx * fx + dz * fz;
      if (!near) {
        if (fwd < -2.2) continue;
        const side = dx * rx + dz * rz;
        if (fwd < 2 && Math.abs(side) > 2.6) continue;
        if (fwd > 0 && Math.abs(side) > fwd * tanHalf + 1.2) continue;
      }
      const o = n * S;
      d[o] = g.x; d[o + 1] = g.y; d[o + 2] = g.z;
      d[o + 3] = g.sx; d[o + 4] = g.sy; d[o + 5] = g.sz;
      d[o + 6] = g.yaw;
      d[o + 7] = 1; d[o + 8] = 1; d[o + 9] = 1; d[o + 10] = 0;
      n++;
      if (n >= mesh.capacity) break;
    }
    this.r.upload(mesh, n);
    this.grassDrawn = n;
    return n;
  }

  draw() {
    const R = this.r;
    const order = [
      this.m.path, this.m.meadowL, this.m.meadowR,
      this.m.river, this.m.bridge,
      this.m.hill, this.m.tree, this.m.bush, this.m.rock,
      this.m.barn, this.m.millTower, this.m.millBlades, this.m.fence,
      this.m.grass,
      ...FLOWER_KINDS.map((k) => this.flowerMeshes[k]),
      this.m.bee,
    ];
    for (const mesh of order) R.draw(mesh);
  }
}

export { FLOWER_KINDS };
