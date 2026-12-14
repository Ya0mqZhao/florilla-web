/* Florilla Web - flower shapes.
   Six kinds, each drawn from code. The trail uses small cached sprites, the
   builder draws the same shapes larger. */

import { shade, mix, hexToRgb, withAlpha } from './colour.js';

export const KINDS = [
  { id: 'tulip', name: 'Tulip', hex: '#e88f6a', role: 'focal' },
  { id: 'carnation', name: 'Carnation', hex: '#e6819c', role: 'focal' },
  { id: 'ranunculus', name: 'Ranunculus', hex: '#efa9a0', role: 'focal' },
  { id: 'rose', name: 'Rose', hex: '#d97b8e', role: 'focal' },
  { id: 'cosmos', name: 'Cosmos', hex: '#f0c7d3', role: 'filler' },
  { id: 'daisy', name: 'Daisy', hex: '#f6f0e3', role: 'filler' },
];

export const KIND_MAP = Object.fromEntries(KINDS.map((k) => [k.id, k]));

export function kindName(id) {
  return (KIND_MAP[id] || { name: 'Flower' }).name;
}

/* the colours a flower can have on the trail */
export const FLOWER_COLOURS = [
  '#e9884f', '#e6819c', '#f6efe2', '#f0cc6a', '#c191c9',
  '#e2624f', '#f0b3c4', '#f7dfae', '#a9bde2', '#e9a07c',
];

export function petalCount(seed) {
  return 5 + Math.floor(((seed || 1) * 7919) % 4);
}

/* ---------- one bloom, centred on 0,0, radius r ---------- */

export function drawBloom(ctx, kind, colour, r, seed = 1, detail = 1) {
  const dark = shade(colour, -0.24);
  const mid = shade(colour, -0.1);
  const light = shade(colour, 0.24);

  ctx.save();
  ctx.translate(0, 0);

  if (kind === 'tulip') {
    /* a green cup at the base, then the petals above it */
    ctx.fillStyle = '#6b8750';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.62, r * 0.3, r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.moveTo(-r * 0.58, r * 0.5);
    ctx.bezierCurveTo(-r * 0.9, -r * 0.34, -r * 0.5, -r * 1.06, 0, -r * 1.0);
    ctx.bezierCurveTo(r * 0.5, -r * 1.06, r * 0.9, -r * 0.34, r * 0.58, r * 0.5);
    ctx.bezierCurveTo(r * 0.26, r * 0.74, -r * 0.26, r * 0.74, -r * 0.58, r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.ellipse(-r * 0.24, -r * 0.34, r * 0.24, r * 0.5, -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(r * 0.34, r * 0.12, r * 0.2, r * 0.46, 0.28, 0, Math.PI * 2);
    ctx.fill();
    /* a soft notch at the top of the cup */
    ctx.fillStyle = withAlpha(dark, 0.35);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.92, r * 0.22, r * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = withAlpha(dark, 0.5);
    ctx.beginPath();
    ctx.moveTo(-r * 0.16, -r * 0.86);
    ctx.bezierCurveTo(-r * 0.05, -r * 0.2, -r * 0.1, r * 0.3, -r * 0.2, r * 0.6);
    ctx.bezierCurveTo(-r * 0.02, r * 0.3, -r * 0.02, -r * 0.2, -r * 0.16, -r * 0.86);
    ctx.fill();
  } else if (kind === 'carnation') {
    const rings = detail > 0.6 ? 3 : 2;
    for (let ring = rings; ring >= 0; ring--) {
      const rr = r * (0.42 + ring * 0.2);
      const n = detail > 0.6 ? 7 + ring * 2 : 5;
      ctx.fillStyle = ring === 0 ? light : ring === rings ? dark : mid;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring * 0.5 + seed;
        const px = Math.cos(a) * rr * 0.52;
        const py = Math.sin(a) * rr * 0.52;
        ctx.beginPath();
        ctx.ellipse(px, py, rr * 0.5, rr * 0.42, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = withAlpha('#fff8ef', 0.5);
    ctx.beginPath();
    ctx.arc(-r * 0.12, -r * 0.16, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'ranunculus') {
    const rings = detail > 0.6 ? 4 : 2;
    for (let ring = rings; ring >= 0; ring--) {
      const rr = r * (0.3 + ring * 0.17);
      const n = 8 + ring * 2;
      ctx.fillStyle = ring % 2 === 0 ? light : mix(colour, dark, 0.4);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring * 1.1;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * rr, Math.sin(a) * rr, rr * 0.44, rr * 0.34, a + Math.PI / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = withAlpha('#fff6ea', 0.55);
    ctx.beginPath();
    ctx.arc(-r * 0.1, -r * 0.1, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'rose') {
    ctx.fillStyle = mid;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = r * 0.86;
      ctx.ellipse(Math.cos(a) * rr * 0.5, Math.sin(a) * rr * 0.5, rr * 0.56, rr * 0.42, a, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.strokeStyle = withAlpha(dark, 0.85);
    ctx.lineWidth = Math.max(0.6, r * 0.085);
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const rr = r * (0.62 - i * 0.18);
      ctx.beginPath();
      ctx.arc(-r * 0.04, -r * 0.04, rr, -0.4 + i * 0.5, Math.PI * 1.7 + i * 0.5);
      ctx.stroke();
    }
    ctx.fillStyle = withAlpha(light, 0.5);
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, -r * 0.34, r * 0.26, r * 0.18, -0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'cosmos') {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + seed * 0.3;
      ctx.fillStyle = i % 2 ? light : mid;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52, r * 0.42, r * 0.24, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e9c25f';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = withAlpha('#8c6a2c', 0.6);
    ctx.beginPath();
    ctx.arc(r * 0.06, r * 0.04, r * 0.08, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + seed * 0.7;
      ctx.fillStyle = i % 2 ? light : colour;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.44, r * 0.13, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e7bd4f';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  if (detail > 0.6) {
    ctx.fillStyle = withAlpha('#fffaf4', 0.18);
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.4, r * 0.3, r * 0.16, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- stems and leaves ---------- */

export function stemColour(kind) {
  if (kind === 'tulip') return '#7c9a5c';
  if (kind === 'daisy') return '#8aa367';
  return '#6d8b53';
}

export function drawLeaf(ctx, x, y, len, angle, colour, side = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.3, -len * 0.36 * side, len * 0.8, -len * 0.3 * side, len, 0);
  ctx.bezierCurveTo(len * 0.8, len * 0.24 * side, len * 0.3, len * 0.2 * side, 0, 0);
  ctx.fill();
  ctx.strokeStyle = withAlpha('#3f5730', 0.35);
  ctx.lineWidth = Math.max(0.5, len * 0.03);
  ctx.beginPath();
  ctx.moveTo(len * 0.08, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.03 * side, len * 0.92, 0);
  ctx.stroke();
  ctx.restore();
}

/* a whole cut flower on a stem, from the tie point (x,y) upwards */
export function drawStemFlower(ctx, kind, colour, x, y, length, seed, bloomR) {
  const top = y - length;
  const green = stemColour(kind);
  ctx.save();
  ctx.strokeStyle = green;
  ctx.lineWidth = Math.max(1, bloomR * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + bloomR * 0.16, y - length * 0.5, x, top);
  ctx.stroke();
  drawLeaf(ctx, x + bloomR * 0.1, y - length * 0.42, bloomR * 1.5, -0.5, shade(green, 0.1), -1);
  drawLeaf(ctx, x - bloomR * 0.06, y - length * 0.75, bloomR * 1.15, 0.4, green, 1);
  ctx.translate(x, top);
  drawBloom(ctx, kind, colour, bloomR, seed, 1);
  ctx.restore();
}

/* ---------- cached sprites for the trail ---------- */

const spriteCache = new Map();

export function flowerSprite(kind, colour, px) {
  const key = kind + colour + px;
  const hit = spriteCache.get(key);
  if (hit) return hit;
  const pad = 3;
  const c = document.createElement('canvas');
  c.width = px + pad * 2;
  c.height = px + pad * 2;
  const ctx = c.getContext('2d');
  ctx.translate(c.width / 2, c.height / 2);
  drawBloom(ctx, kind, colour, px / 2, 1, px > 22 ? 1 : 0.5);
  spriteCache.set(key, c);
  return c;
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function tintOf(hex) {
  return hexToRgb(hex);
}
