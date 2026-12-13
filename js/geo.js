/* Florilla Web - low-poly geometry builders.
   Everything is flat-shaded, vertex-coloured and merged into one buffer
   per kind, so the whole meadow stays at a handful of draw calls. */

import { point, mIdentity, mMul, mTranslate, mScale, mRotX, mRotY, mRotZ } from './gl.js';

const TAU = Math.PI * 2;

export function rgb(hex) {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

export function shade(c, k) {
  return [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
}

export function mixc(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export const WHITE = [1, 1, 1];

export class Geo {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.f = [];
    this.m = [];
    this.i = [];
  }

  /* a, b, c: [x,y,z]. flex: [fa, fb, fc] wind bend amount. part: bloom tint mask. */
  tri(a, b, c, color, part = 0, flex = null) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const base = this.p.length / 3;
    const fa = flex ? flex[0] : 0, fb = flex ? flex[1] : 0, fc = flex ? flex[2] : 0;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.c.push(color[0], color[1], color[2], color[0], color[1], color[2], color[0], color[1], color[2]);
    this.f.push(fa, fb, fc);
    this.m.push(part, part, part);
    this.i.push(base, base + 1, base + 2);
  }

  quad(a, b, c, d, color, part = 0, flex = null) {
    this.tri(a, b, c, color, part, flex);
    this.tri(a, c, d, color, part, flex);
  }

  finalize() {
    return {
      p: new Float32Array(this.p),
      n: new Float32Array(this.n),
      c: new Float32Array(this.c),
      f: new Float32Array(this.f),
      m: new Float32Array(this.m),
      i: new Uint16Array(this.i),
    };
  }
}

/* ---------- primitives ---------- */

export function box(g, w, h, d, m, color, part = 0) {
  const x = w / 2, y = h / 2, z = d / 2;
  const P = (px, py, pz) => point(m, px, py, pz);
  const v000 = P(-x, -y, -z), v100 = P(x, -y, -z), v110 = P(x, y, -z), v010 = P(-x, y, -z);
  const v001 = P(-x, -y, z), v101 = P(x, -y, z), v111 = P(x, y, z), v011 = P(-x, y, z);
  g.quad(v000, v100, v110, v010, color, part);
  g.quad(v101, v001, v011, v111, color, part);
  g.quad(v001, v000, v010, v011, color, part);
  g.quad(v100, v101, v111, v110, color, part);
  g.quad(v010, v110, v111, v011, color, part);
  g.quad(v001, v101, v100, v000, color, part);
}

export function cylinder(g, rBottom, rTop, h, seg, m, color, part = 0, capTop = true, capBottom = true) {
  const base = point(m, 0, 0, 0);
  const top = point(m, 0, h, 0);
  for (let s = 0; s < seg; s++) {
    const a0 = (s / seg) * TAU, a1 = ((s + 1) / seg) * TAU;
    const b0 = point(m, Math.cos(a0) * rBottom, 0, Math.sin(a0) * rBottom);
    const b1 = point(m, Math.cos(a1) * rBottom, 0, Math.sin(a1) * rBottom);
    const t0 = point(m, Math.cos(a0) * rTop, h, Math.sin(a0) * rTop);
    const t1 = point(m, Math.cos(a1) * rTop, h, Math.sin(a1) * rTop);
    g.quad(b0, b1, t1, t0, color, part);
    if (capTop) g.tri(top, t0, t1, color, part);
    if (capBottom) g.tri(base, b1, b0, color, part);
  }
}

export function cone(g, r, h, seg, m, color, part = 0) {
  const apex = point(m, 0, h, 0);
  for (let s = 0; s < seg; s++) {
    const a0 = (s / seg) * TAU, a1 = ((s + 1) / seg) * TAU;
    const b0 = point(m, Math.cos(a0) * r, 0, Math.sin(a0) * r);
    const b1 = point(m, Math.cos(a1) * r, 0, Math.sin(a1) * r);
    g.tri(b0, b1, apex, color, part);
    g.tri(point(m, 0, 0, 0), b1, b0, color, part);
  }
}

export function blob(g, r, seg, rings, m, color, part = 0) {
  for (let j = 0; j < rings; j++) {
    const t0 = j / rings, t1 = (j + 1) / rings;
    const p0 = Math.PI * t0, p1 = Math.PI * t1;
    const r0 = Math.sin(p0) * r, y0 = Math.cos(p0) * r;
    const r1 = Math.sin(p1) * r, y1 = Math.cos(p1) * r;
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * TAU, a1 = ((s + 1) / seg) * TAU;
      const A = point(m, Math.cos(a0) * r0, y0, Math.sin(a0) * r0);
      const B = point(m, Math.cos(a1) * r0, y0, Math.sin(a1) * r0);
      const C = point(m, Math.cos(a1) * r1, y1, Math.sin(a1) * r1);
      const D = point(m, Math.cos(a0) * r1, y1, Math.sin(a0) * r1);
      g.quad(A, B, C, D, color, part);
    }
  }
}

/* Gable roof: ridge runs along z, base at y = 0. */
export function prism(g, w, h, d, m, color) {
  const x = w / 2, z = d / 2;
  const P = (px, py, pz) => point(m, px, py, pz);
  const l0 = P(-x, 0, -z), l1 = P(-x, 0, z), r0 = P(x, 0, -z), r1 = P(x, 0, z);
  const t0 = P(0, h, -z), t1 = P(0, h, z);
  g.quad(l0, l1, t1, t0, color);
  g.quad(r1, r0, t0, t1, color);
  g.tri(l0, t0, r0, color);
  g.tri(l1, r1, t1, color);
}

/* A flat card with a gentle taper, used for grass blades and petals. */
export function blade(g, w, h, m, color, part = 0, flex = 0.1) {
  const b0 = point(m, -w / 2, 0, 0);
  const b1 = point(m, w / 2, 0, 0);
  const t0 = point(m, -w * 0.12, h, 0.02);
  const t1 = point(m, w * 0.12, h, 0.02);
  g.tri(b0, b1, t1, color, part, [0, 0, flex]);
  g.tri(b0, t1, t0, color, part, [0, flex, flex]);
}

/* ---------- little scenery pieces ---------- */

export const C = {
  stem: rgb(0x86a06b),
  stemDark: rgb(0x74905f),
  leaf: rgb(0x93b07b),
  grass: [rgb(0x9dc383), rgb(0x8fb675), rgb(0xafcd95), rgb(0x83aa69), rgb(0xbdd6a4)],
  trunk: rgb(0xc3a184),
  foliage: [rgb(0x9ec389), rgb(0x8fb87a), rgb(0xaed29a)],
  fence: rgb(0xf1e7d1),
  fenceShade: rgb(0xe6d9bf),
  barnWall: rgb(0xf5e9d3),
  barnRoof: rgb(0xdfa794),
  barnDoor: rgb(0xc39474),
  rock: rgb(0xcbc9b8),
  bush: rgb(0x9fbd8b),
  wood: rgb(0xd8bd9c),
  woodDark: rgb(0xc6a887),
  water: rgb(0xaad2dc),
  bee: rgb(0xe8c264),
  beeDark: rgb(0x6b5a45),
  wing: rgb(0xf6f1e4),
  hill: [rgb(0xc6d9b6), rgb(0xd4e2c5), rgb(0xbcd1ac)],
};

/* One fence bay: a post plus two rails, 2.2 long, along +z. */
export function fenceGeo() {
  const g = new Geo();
  box(g, 0.12, 1.0, 0.12, mTranslate(0, 0.5, -1.1), C.fence);
  box(g, 0.07, 0.12, 2.2, mTranslate(0, 0.78, 0), C.fenceShade);
  box(g, 0.07, 0.1, 2.2, mTranslate(0, 0.44, 0), C.fence);
  return g.finalize();
}

export function treeGeo(rng) {
  const g = new Geo();
  const h = 1.4 + rng() * 0.8;
  cylinder(g, 0.17, 0.12, h, 5, mIdentity(), C.trunk, 0, false, false);
  const tiers = 3;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const rad = (1.15 - t * 0.42) * (0.85 + rng() * 0.3);
    const y = h * 0.72 + t * 0.78;
    const m = mMul(
      mTranslate((rng() - 0.5) * 0.55, y, (rng() - 0.5) * 0.55),
      mScale(1, 0.78 + rng() * 0.1, 1),
    );
    blob(g, rad, 7, 4, m, WHITE, 1);
  }
  return g.finalize();
}

export function bushGeo(rng) {
  const g = new Geo();
  const n = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < n; i++) {
    const r = 0.24 + rng() * 0.18;
    blob(g, r, 6, 4, mMul(mTranslate((rng() - 0.5) * 0.7, r * 0.65, (rng() - 0.5) * 0.7), mScale(1, 0.78, 1)), C.bush);
  }
  return g.finalize();
}

export function rockGeo(rng) {
  const g = new Geo();
  blob(g, 0.3 + rng() * 0.25, 5, 3, mScale(1.2, 0.62, 1), C.rock);
  return g.finalize();
}

export function barnGeo() {
  const g = new Geo();
  box(g, 3.6, 2.4, 5.0, mTranslate(0, 1.2, 0), C.barnWall);
  prism(g, 4.1, 1.5, 5.4, mTranslate(0, 2.4, 0), C.barnRoof);
  box(g, 1.2, 1.6, 0.12, mTranslate(0, 0.8, 2.52), C.barnDoor);
  box(g, 0.55, 0.5, 0.1, mTranslate(-1.1, 1.75, 2.53), rgb(0xfaf3e4));
  box(g, 0.55, 0.5, 0.1, mTranslate(1.1, 1.75, 2.53), rgb(0xfaf3e4));
  box(g, 0.55, 0.5, 0.1, mTranslate(-1.1, 1.75, -2.53), rgb(0xfaf3e4));
  return g.finalize();
}

export function millTowerGeo() {
  const g = new Geo();
  cylinder(g, 1.5, 0.85, 5.2, 6, mIdentity(), C.barnWall, 0, false, false);
  cone(g, 1.15, 1.0, 6, mTranslate(0, 5.2, 0), C.barnRoof);
  box(g, 0.9, 1.5, 0.1, mTranslate(0, 0.75, 1.42), C.barnDoor);
  box(g, 0.5, 0.45, 0.1, mTranslate(0, 3.3, 1.1), rgb(0xfaf3e4));
  return g.finalize();
}

export function millBladesGeo() {
  const g = new Geo();
  box(g, 0.3, 0.3, 0.35, mIdentity(), C.woodDark);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const arm = mMul(mRotZ(a), mTranslate(0, 1.7, 0));
    box(g, 0.12, 3.0, 0.1, arm, C.wood);
    box(g, 1.0, 2.1, 0.06, mMul(mRotZ(a), mTranslate(0.55, 2.0, 0)), rgb(0xf6ecd8));
  }
  /* face the blades along +z */
  return g.finalize();
}

export function bridgeGeo() {
  const g = new Geo();
  const span = 13;
  /* a solid deck with plank lines on top, so no ground shows through */
  box(g, 4.6, 0.24, span, mTranslate(0, 0, 0), C.woodDark);
  for (let i = 0; i < 14; i++) {
    const z = -span / 2 + 0.46 + i * (span - 0.92) / 13;
    box(g, 4.5, 0.05, 0.82, mTranslate(0, 0.145, z), i % 2 ? C.wood : C.woodDark);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 6; i++) {
      const z = -span / 2 + i * (span / 6);
      box(g, 0.17, 1.0, 0.17, mTranslate(side * 2.1, 0.62, z), C.woodDark);
    }
    box(g, 0.13, 0.15, span, mTranslate(side * 2.1, 1.1, 0), C.wood);
    box(g, 0.11, 0.1, span, mTranslate(side * 2.1, 0.55, 0), C.woodDark);
  }
  return g.finalize();
}

export function riverGeo() {
  const g = new Geo();
  /* a wide, gently banded water strip crossing the trail */
  const W = 180, D = 12;
  const c0 = C.water, c1 = mixc(C.water, rgb(0xcfe7e9), 0.55);
  const m = mTranslate(0, 0.05, 0);
  const P = (x, z) => point(m, x, 0, z);
  const cols = 18, rows = 3;
  for (let ix = 0; ix < cols; ix++) {
    const x0 = -W / 2 + (ix / cols) * W, x1 = -W / 2 + ((ix + 1) / cols) * W;
    for (let iz = 0; iz < rows; iz++) {
      const z0 = -D / 2 + (iz / rows) * D, z1 = -D / 2 + ((iz + 1) / rows) * D;
      g.quad(P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1), iz === 1 ? c1 : c0);
    }
  }
  /* soft sandy banks */
  box(g, W, 0.34, 1.1, mTranslate(0, 0.03, D / 2 + 0.4), rgb(0xe3d5ba));
  box(g, W, 0.34, 1.1, mTranslate(0, 0.03, -D / 2 - 0.4), rgb(0xe3d5ba));
  return g.finalize();
}

export function hillGeo(rng) {
  const g = new Geo();
  blob(g, 1, 7, 4, mScale(1, 1, 1), C.hill[Math.floor(rng() * 3)]);
  return g.finalize();
}

export function beeGeo() {
  const g = new Geo();
  blob(g, 0.055, 5, 3, mScale(1.3, 1, 1), C.bee);
  blob(g, 0.04, 5, 2, mMul(mTranslate(0.05, 0, 0), mScale(0.6, 1.05, 1.02)), C.beeDark);
  box(g, 0.11, 0.008, 0.06, mMul(mTranslate(-0.01, 0.05, 0.03), mRotX(-0.5)), C.wing);
  return g.finalize();
}

/* ---------- grass ---------- */

export function grassGeo(rng) {
  const g = new Geo();
  /* six blades read as a tuft and cost a third less than nine */
  const blades = 6;
  for (let i = 0; i < blades; i++) {
    const h = 0.14 + rng() * 0.22;
    const w = 0.022 + rng() * 0.018;
    const yaw = rng() * TAU;
    const tilt = (rng() - 0.5) * 0.8;
    const col = C.grass[Math.floor(rng() * C.grass.length)];
    const spread = 0.34;
    const m = mMul(
      mTranslate((rng() - 0.5) * spread, 0, (rng() - 0.5) * spread),
      mMul(mRotY(yaw), mRotX(tilt)),
    );
    blade(g, w, h, m, col, 0, h * 0.26);
  }
  return g.finalize();
}

/* ---------- flowers ---------- */

export const FLOWER_KINDS = ['tulip', 'daisy', 'lavender', 'poppy', 'rose', 'peony'];

function petalRing(g, count, dist, y, size, flat, color, part = 1, tilt = 0.35) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU;
    const m = mMul(
      mRotY(a),
      mMul(mTranslate(dist, y, 0), mMul(mRotZ(-tilt), mMul(mRotX(0.22), mScale(size, size * flat, size)))),
    );
    blob(g, 1, 5, 2, m, color, part);
  }
}

function stemAndLeaves(g, h) {
  cylinder(g, 0.022, 0.016, h, 4, mIdentity(), C.stemDark, 0, false, false);
  const leaf = (side) => {
    const m = mMul(mRotY(side * 0.8), mMul(mTranslate(0, h * 0.35, 0), mMul(mRotZ(side * 0.9), mScale(0.11, 0.3, 0.03))));
    blob(g, 1, 4, 2, m, C.leaf);
  };
  leaf(1);
  leaf(-1);
}

export function flowerGeo(kind) {
  const g = new Geo();
  let height = 0.4;
  if (kind === 'tulip') {
    height = 0.46;
    stemAndLeaves(g, height);
    const y = height - 0.14;
    cylinder(g, 0.068, 0.108, 0.19, 5, mTranslate(0, y, 0), WHITE, 1, false, true);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.4;
      const m = mMul(mRotY(a), mMul(mTranslate(0.09, y + 0.095, 0), mMul(mRotZ(-0.5), mScale(0.072, 0.13, 0.045))));
      blob(g, 1, 5, 2, m, WHITE, 1);
    }
  } else if (kind === 'daisy') {
    height = 0.34;
    stemAndLeaves(g, height);
    const y = height;
    petalRing(g, 11, 0.062, y - 0.012, 0.058, 0.22, WHITE, 1, 0.28);
    cylinder(g, 0.032, 0.038, 0.028, 8, mTranslate(0, y, 0), rgb(0xf2c85f), 0, true, false);
  } else if (kind === 'lavender') {
    height = 0.56;
    cylinder(g, 0.014, 0.01, height, 4, mIdentity(), C.stemDark, 0, false, false);
    for (let i = 0; i < 8; i++) {
      const t = i / 8;
      const y = height - 0.26 + t * 0.26;
      const r = 0.045 * (1 - t * 0.45);
      const a = i * 1.9;
      const m = mMul(mRotY(a), mTranslate(0.02 + Math.cos(a) * 0.022, y, Math.sin(a) * 0.022));
      blob(g, r, 5, 3, mMul(m, mScale(1, 1.25, 1)), WHITE, 1);
    }
    for (let i = 0; i < 3; i++) {
      const m = mMul(mRotY(i * 2.1), mMul(mTranslate(0, 0.12 + i * 0.05, 0), mMul(mRotZ(1.2), mScale(0.03, 0.16, 0.02))));
      blob(g, 1, 4, 2, m, C.leaf);
    }
  } else if (kind === 'poppy') {
    height = 0.44;
    stemAndLeaves(g, height);
    const y = height - 0.02;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.3;
      const m = mMul(mRotY(a), mMul(mTranslate(0.088, y, 0), mScale(0.09, 0.024, 0.08)));
      blob(g, 1, 5, 2, m, WHITE, 1);
    }
    blob(g, 0.03, 6, 3, mTranslate(0, y + 0.008, 0), rgb(0x7a6157));
  } else if (kind === 'rose') {
    height = 0.5;
    stemAndLeaves(g, height);
    const y = height - 0.05;
    petalRing(g, 6, 0.074, y - 0.02, 0.064, 0.55, WHITE, 1, 0.5);
    petalRing(g, 6, 0.051, y + 0.03, 0.054, 0.6, WHITE, 1, 0.6);
    petalRing(g, 4, 0.027, y + 0.07, 0.038, 0.7, WHITE, 1, 0.7);
    blob(g, 0.034, 5, 3, mMul(mTranslate(0, y + 0.092, 0), mScale(1, 0.8, 1)), WHITE, 1);
  } else if (kind === 'peony') {
    height = 0.48;
    stemAndLeaves(g, height);
    const y = height - 0.04;
    petalRing(g, 7, 0.1, y, 0.085, 0.5, WHITE, 1, 0.45);
    petalRing(g, 6, 0.072, y + 0.05, 0.072, 0.55, WHITE, 1, 0.55);
    petalRing(g, 5, 0.042, y + 0.095, 0.05, 0.6, WHITE, 1, 0.7);
    blob(g, 0.042, 6, 3, mMul(mTranslate(0, y + 0.12, 0), mScale(1, 0.8, 1)), WHITE, 1);
  }
  return { geo: g.finalize(), height };
}
