/* Florilla Web - the bouquet picture.
   A spiral hand-tied bunch drawn in code: blooms on real 3D spots, a paper
   cone that folds into a fan, creases, a soft highlight and a ribbon tied in a
   bow. The same drawing makes the work area, the look view and the picture. */

import { drawBloom, drawLeaf } from './flowers.js';
import { shade, mix, inkOn, withAlpha } from './colour.js';

export const PAPERS = [
  { id: 'kraft', hex: '#b98a63' },
  { id: 'cream', hex: '#f4e9d2' },
  { id: 'blush', hex: '#f0c3cd' },
  { id: 'sage', hex: '#c8d5b6' },
  { id: 'sky', hex: '#c6d9ea' },
  { id: 'lilac', hex: '#ddd0ea' },
  { id: 'rose', hex: '#b5647a' },
  { id: 'salmon', hex: '#eea98f' },
  { id: 'slate', hex: '#9aa7ae' },
];

export const RIBBONS = [
  { id: 'rose', hex: '#dfa3b3' },
  { id: 'ivory', hex: '#f2e8d4' },
  { id: 'teal', hex: '#7fa9a2' },
  { id: 'sage', hex: '#a9bd97' },
  { id: 'blue', hex: '#9db6d8' },
  { id: 'lilac', hex: '#c3b2d8' },
  { id: 'gold', hex: '#d8b571' },
  { id: 'peach', hex: '#efbaa1' },
  { id: 'plum', hex: '#8c6a86' },
];

export const BG_SWATCHES = ['#f8f1e4', '#f7e6e2', '#eef1e4', '#e9eef5', '#f3ecf5', '#e4efe9', '#fbf4d9', '#efe6dc'];

export const WRAPS = [
  { id: 'none', name: 'No paper' },
  { id: 'cone', name: 'Quick cone' },
  { id: 'fold', name: 'Fold it yourself' },
  { id: 'fan', name: 'Fan wrap' },
];

const TAU = Math.PI * 2;

export function emptyBunch() {
  return {
    flowers: [],
    wrap: { style: 'cone', paper: PAPERS[2].hex, ribbon: RIBBONS[0].hex },
    bg: BG_SWATCHES[0],
    tie: 0.45,
    orientation: 0,
    yaw: 0,
    zoom: 1,
  };
}

/* where a flower sits in the bunch, in art units (the tie is 0,0) */
export function flowerSpot(f) {
  const r = 0.06 + (f.rad == null ? 0.35 : f.rad) * 0.46;
  /* a longer stem lifts its bloom, so the cut length shows in the bunch */
  const stem = ((f.len || 52) - 30) / 30;
  const y = 0.6 + stem * 0.1 + (f.hgt == null ? 0.5 : f.hgt) * 0.44;
  return { x: Math.cos(f.angle || 0) * r, z: Math.sin(f.angle || 0) * r, y };
}

function viewFor(w, h, zoom) {
  const s = Math.min(w / 1.7, h / 2.55) * (zoom || 1);
  return { s, cx: w / 2, cy: h * 0.62 };
}

export function drawCard(ctx, w, h, bg) {
  ctx.save();
  ctx.fillStyle = bg || '#f8f1e4';
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w * 0.32, h * 0.18, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
  g.addColorStop(0, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(70,54,40,0.06)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/* ---------- stems ---------- */

function drawStems(ctx, bunch, view, yaw) {
  const tieY = (0.45 - bunch.tie) * 0.5;
  for (const f of bunch.flowers) {
    const p = flowerSpot(f);
    const ca = Math.cos(yaw); const sa = Math.sin(yaw);
    const X = p.x * ca - p.z * sa;
    const Z = p.x * sa + p.z * ca;
    const depth = 1 / (1 + Z * 0.3);
    const x0 = view.cx + X * view.s;
    const y0 = view.cy + tieY * view.s;
    const bx = view.cx + X * view.s * depth;
    const by = view.cy - (p.y + tieY) * view.s * depth;
    const green = f.kind === 'tulip' ? '#7d9a5d' : '#6f8c55';
    ctx.strokeStyle = mix(green, '#3f5232', (Z + 0.5) * 0.35);
    ctx.lineWidth = Math.max(1.2, view.s * 0.009 * depth);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0 + view.s * 0.42);
    ctx.quadraticCurveTo(x0 + (bx - x0) * 0.4, (y0 + by) / 2, bx, by + view.s * 0.04);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,245,220,0.22)';
    ctx.lineWidth = Math.max(0.6, view.s * 0.003);
    ctx.stroke();
  }
}

/* ---------- paper ---------- */

function crease(ctx, x1, y1, x2, y2, colour, alpha, width) {
  ctx.strokeStyle = withAlpha(colour, alpha);
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function paperCone(ctx, view, bunch, style) {
  const s = view.s;
  const base = bunch.wrap.paper || PAPERS[0].hex;
  const light = shade(base, 0.34);
  const dark = shade(base, -0.3);
  const mid = base;
  const top = view.cy - 0.46 * s;
  const dip = view.cy - 0.02 * s;
  const bottom = view.cy + (0.35 - (bunch.tie - 0.45) * 0.4) * s;
  const half = 0.46 * s;
  const cx = view.cx;

  ctx.save();

  /* the front sheet: a cone gathered at the tie, with a V at the top */
  const path = new Path2D();
  path.moveTo(cx - 0.035 * s, bottom);
  path.quadraticCurveTo(cx - 0.32 * s, bottom - 0.28 * s, cx - half, top + 0.14 * s);
  path.quadraticCurveTo(cx - half - 0.03 * s, top - 0.02 * s, cx - half + 0.06 * s, top - 0.015 * s);
  if (style === 'fold') {
    path.lineTo(cx - 0.12 * s, dip + 0.06 * s);
    path.lineTo(cx + 0.02 * s, top + 0.2 * s);
    path.lineTo(cx + 0.13 * s, dip + 0.08 * s);
    path.lineTo(cx + half - 0.06 * s, top - 0.015 * s);
  } else if (style === 'fan') {
    path.lineTo(cx - 0.36 * s, top + 0.1 * s);
    path.lineTo(cx - 0.27 * s, dip + 0.02 * s);
    path.lineTo(cx - 0.15 * s, top + 0.18 * s);
    path.lineTo(cx - 0.02 * s, dip);
    path.lineTo(cx + 0.1 * s, top + 0.18 * s);
    path.lineTo(cx + 0.22 * s, dip + 0.04 * s);
    path.lineTo(cx + 0.33 * s, top + 0.12 * s);
    path.lineTo(cx + half - 0.06 * s, top - 0.015 * s);
  } else {
    path.lineTo(cx - 0.22 * s, top + 0.2 * s);
    path.lineTo(cx, dip);
    path.lineTo(cx + 0.22 * s, top + 0.2 * s);
    path.lineTo(cx + half - 0.06 * s, top - 0.015 * s);
  }
  path.quadraticCurveTo(cx + half + 0.03 * s, top - 0.02 * s, cx + half, top + 0.14 * s);
  path.quadraticCurveTo(cx + 0.32 * s, bottom - 0.28 * s, cx + 0.035 * s, bottom);
  path.quadraticCurveTo(cx, bottom + 0.03 * s, cx - 0.035 * s, bottom);
  path.closePath();

  /* the shadow the paper casts on the stems behind it */
  ctx.save();
  ctx.filter = 'blur(' + Math.max(2, s * 0.02) + 'px)';
  ctx.fillStyle = 'rgba(48,36,28,0.3)';
  ctx.translate(s * 0.012, s * 0.014);
  ctx.fill(path);
  ctx.restore();

  const grad = ctx.createLinearGradient(cx - half, top, cx + half, bottom);
  grad.addColorStop(0, light);
  grad.addColorStop(0.34, mid);
  grad.addColorStop(0.72, mix(mid, dark, 0.55));
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.fill(path);

  /* creases fan out from the tie */
  ctx.save();
  ctx.clip(path);
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.16;
    ctx.strokeStyle = withAlpha(i % 2 ? dark : light, 0.34);
    ctx.lineWidth = Math.max(0.8, s * 0.005);
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * 0.03 * s, bottom);
    ctx.quadraticCurveTo(cx + Math.sin(a) * 0.26 * s, (bottom + top) / 2, cx + Math.sin(a * 1.5) * half * 0.96, top);
    ctx.stroke();
  }
  /* the folded top line: a pale turned-over edge */
  ctx.strokeStyle = withAlpha(light, 0.75);
  ctx.lineWidth = Math.max(1, s * 0.006);
  ctx.beginPath();
  ctx.moveTo(cx - half + 0.04 * s, top + 0.02 * s);
  ctx.lineTo(cx - 0.24 * s, top + 0.22 * s);
  ctx.stroke();

  /* a soft sheen across the belly of the cone */
  const sheen = ctx.createRadialGradient(cx - half * 0.4, bottom - 0.3 * s, 0, cx - half * 0.4, bottom - 0.3 * s, half * 0.9);
  sheen.addColorStop(0, 'rgba(255,252,242,0.3)');
  sheen.addColorStop(1, 'rgba(255,252,242,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(cx - half, top, half * 2, bottom - top + s * 0.1);

  /* a darker gather where the paper is pinched */
  const gather = ctx.createLinearGradient(0, bottom, 0, bottom - 0.28 * s);
  gather.addColorStop(0, withAlpha(dark, 0.55));
  gather.addColorStop(1, withAlpha(dark, 0));
  ctx.fillStyle = gather;
  ctx.fillRect(cx - half, bottom - 0.28 * s, half * 2, 0.3 * s);

  if (style === 'fan') {
    for (let i = -6; i <= 6; i++) {
      const a = (i / 6) * 0.62;
      ctx.strokeStyle = withAlpha(i % 2 ? dark : light, i % 2 ? 0.3 : 0.22);
      ctx.lineWidth = Math.max(1, s * 0.006);
      ctx.beginPath();
      ctx.moveTo(cx, bottom);
      ctx.lineTo(cx + Math.sin(a) * half * 1.06, top - Math.cos(a) * 0.02 * s);
      ctx.stroke();
    }
  }

  if (style === 'fold') {
    /* two side flaps with tape: the joint runs down the middle */
    crease(ctx, cx + 0.01 * s, bottom + 0.01 * s, cx + 0.02 * s, top + 0.04 * s, light, 0.5, Math.max(1, s * 0.008));
    for (let i = 0; i < 2; i++) {
      const ty = top + (0.1 + i * 0.1) * s;
      ctx.save();
      ctx.translate(cx + 0.02 * s, ty);
      ctx.rotate(-0.12);
      ctx.fillStyle = 'rgba(255,255,248,0.5)';
      ctx.fillRect(-0.075 * s, -0.026 * s, 0.15 * s, 0.052 * s);
      ctx.strokeStyle = 'rgba(120,104,86,0.18)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-0.075 * s, -0.026 * s, 0.15 * s, 0.052 * s);
      ctx.restore();
    }
    /* folded-down corners show the pale inside */
    ctx.fillStyle = withAlpha(light, 0.85);
    ctx.beginPath();
    ctx.moveTo(cx - half, top + 0.12 * s);
    ctx.lineTo(cx - 0.3 * s, top + 0.02 * s);
    ctx.lineTo(cx - 0.28 * s, top + 0.16 * s);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + half, top + 0.12 * s);
    ctx.lineTo(cx + 0.3 * s, top + 0.02 * s);
    ctx.lineTo(cx + 0.28 * s, top + 0.16 * s);
    ctx.closePath();
    ctx.fill();
  }

  /* the outline of the paper, kept soft */
  ctx.strokeStyle = withAlpha(dark, 0.35);
  ctx.lineWidth = Math.max(0.8, s * 0.0035);
  ctx.stroke(path);
  ctx.restore();
  ctx.restore();
}

/* the back of the paper, seen between the blooms */
function paperBack(ctx, view, bunch, style) {
  const s = view.s;
  const base = bunch.wrap.paper || PAPERS[0].hex;
  const mid = mix(base, '#ffffff', 0.16);
  const dark = shade(base, -0.2);
  const cx = view.cx;
  const top = view.cy - 0.72 * s;
  const bottom = view.cy + 0.1 * s;
  const half = 0.6 * s;
  const points = style === 'fan' ? 9 : style === 'fold' ? 4 : 5;

  ctx.save();
  const path = new Path2D();
  path.moveTo(cx, bottom);
  path.lineTo(cx - half, top + 0.16 * s);
  for (let i = 0; i <= points; i++) {
    const t = i / points;
    const x = cx - half + t * half * 2;
    const peak = i % 2 === 0 ? top - 0.06 * s : top + 0.1 * s;
    path.lineTo(x, peak);
  }
  path.lineTo(cx + half, top + 0.16 * s);
  path.closePath();
  ctx.fillStyle = mix(mid, dark, 0.12);
  ctx.fill(path);
  ctx.clip(path);
  for (let i = -5; i <= 5; i++) {
    ctx.strokeStyle = withAlpha(i % 2 ? dark : '#fffdf5', 0.18);
    ctx.lineWidth = Math.max(1, s * 0.004);
    ctx.beginPath();
    ctx.moveTo(cx, bottom);
    ctx.lineTo(cx + (i / 5) * half * 0.9, top - 0.04 * s);
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------- ribbon ---------- */

function drawBow(ctx, view, bunch) {
  const s = view.s;
  const base = bunch.wrap.ribbon || RIBBONS[0].hex;
  const light = shade(base, 0.3);
  const dark = shade(base, -0.32);
  const cx = view.cx;
  const y = view.cy + (0.35 - (bunch.tie - 0.45) * 0.4) * s;
  const loopW = 0.15 * s;
  const loopH = 0.085 * s;

  ctx.save();
  /* the band around the paper */
  const band = ctx.createLinearGradient(cx - 0.09 * s, y, cx + 0.09 * s, y);
  band.addColorStop(0, light);
  band.addColorStop(0.55, base);
  band.addColorStop(1, dark);
  ctx.fillStyle = band;
  ctx.beginPath();
  ctx.ellipse(cx, y - 0.012 * s, 0.088 * s, 0.036 * s, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = withAlpha(dark, 0.25);
  ctx.beginPath();
  ctx.ellipse(cx, y + 0.012 * s, 0.082 * s, 0.026 * s, 0, 0, TAU);
  ctx.fill();

  /* two tails */
  ctx.fillStyle = mix(base, dark, 0.25);
  ctx.beginPath();
  ctx.moveTo(cx - 0.02 * s, y + 0.02 * s);
  ctx.quadraticCurveTo(cx - 0.06 * s, y + 0.1 * s, cx - 0.085 * s, y + 0.17 * s);
  ctx.lineTo(cx - 0.035 * s, y + 0.16 * s);
  ctx.lineTo(cx - 0.045 * s, y + 0.19 * s);
  ctx.lineTo(cx + 0.015 * s, y + 0.09 * s);
  ctx.quadraticCurveTo(cx + 0.02 * s, y + 0.04 * s, cx - 0.02 * s, y + 0.02 * s);
  ctx.fill();
  ctx.fillStyle = withAlpha(base, 0.95);
  ctx.beginPath();
  ctx.moveTo(cx + 0.015 * s, y + 0.02 * s);
  ctx.quadraticCurveTo(cx + 0.06 * s, y + 0.1 * s, cx + 0.08 * s, y + 0.18 * s);
  ctx.lineTo(cx + 0.03 * s, y + 0.165 * s);
  ctx.lineTo(cx + 0.04 * s, y + 0.2 * s);
  ctx.lineTo(cx - 0.01 * s, y + 0.09 * s);
  ctx.closePath();
  ctx.fill();

  /* two loops */
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + dir * 0.018 * s, y - 0.045 * s);
    ctx.beginPath();
    ctx.moveTo(0, 0.02 * s);
    ctx.bezierCurveTo(dir * loopW * 0.5, -loopH * 1.5, dir * loopW * 1.25, -loopH * 0.9, dir * loopW * 0.85, loopH * 0.05);
    ctx.bezierCurveTo(dir * loopW * 0.6, loopH * 0.5, dir * loopW * 0.15, loopH * 0.4, 0, 0.02 * s);
    const g = ctx.createLinearGradient(0, -loopH, dir * loopW, loopH);
    g.addColorStop(0, dir < 0 ? light : base);
    g.addColorStop(1, dir < 0 ? base : dark);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = withAlpha(dark, 0.3);
    ctx.lineWidth = Math.max(0.6, s * 0.0022);
    ctx.stroke();
    ctx.restore();
  }

  /* the knot */
  const knot = ctx.createRadialGradient(cx - 0.012 * s, y - 0.062 * s, 0, cx, y - 0.045 * s, 0.05 * s);
  knot.addColorStop(0, light);
  knot.addColorStop(1, mix(base, dark, 0.3));
  ctx.fillStyle = knot;
  ctx.beginPath();
  ctx.ellipse(cx, y - 0.045 * s, 0.036 * s, 0.03 * s, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/* ---------- the whole picture ---------- */

export function drawBunch(ctx, w, h, bunch, opts = {}) {
  const view = viewFor(w, h, bunch.zoom || 1);
  const yaw = (bunch.yaw || 0) + (opts.turn || 0);
  const s = view.s;

  ctx.save();

  /* soft shadow under the stems */
  ctx.save();
  const ground = ctx.createRadialGradient(view.cx, view.cy + 0.5 * s, 0, view.cx, view.cy + 0.5 * s, 0.7 * s);
  ground.addColorStop(0, 'rgba(80,64,48,0.16)');
  ground.addColorStop(1, 'rgba(80,64,48,0)');
  ctx.fillStyle = ground;
  ctx.fillRect(view.cx - s, view.cy, s * 2, s * 0.9);
  ctx.restore();

  if (bunch.wrap.style !== 'none' && bunch.wrap.paper) paperBack(ctx, view, bunch, bunch.wrap.style);
  drawStems(ctx, bunch, view, yaw);

  /* blooms, far ones first so near ones sit in front */
  const placed = bunch.flowers.map((f) => {
    const p = flowerSpot(f);
    const ca = Math.cos(yaw); const sa = Math.sin(yaw);
    const X = p.x * ca - p.z * sa;
    const Z = p.x * sa + p.z * ca;
    return { f, X, Z, y: p.y };
  }).sort((a, b) => b.Z - a.Z);

  for (const item of placed) {
    const depth = 1 / (1 + item.Z * 0.3);
    const x = view.cx + item.X * s * depth;
    const y = view.cy - item.y * s * depth;
    const r = s * 0.13 * depth * (0.84 + (item.f.hgt == null ? 0.5 : item.f.hgt) * 0.3);
    ctx.save();
    ctx.translate(x, y);
    /* a soft shade on the blooms that sit behind */
    if (item.Z > 0.16) {
      ctx.globalAlpha = 0.94;
    }
    drawBloom(ctx, item.f.kind, item.f.colour, r, 1 + item.f.rad * 3, s > 90 ? 1 : 0.5);
    ctx.restore();
    /* a leaf tucked under a near bloom */
    if (item.Z < 0.05 && s > 60) {
      drawLeaf(ctx, x - r * 0.7, y + r * 0.6, r * 1.5, 0.5, withAlpha('#5f7c48', 0.92), 1);
    }
  }

  if (bunch.wrap.style !== 'none' && bunch.wrap.paper) {
    paperCone(ctx, view, bunch, bunch.wrap.style);
    drawBow(ctx, view, bunch);
  }

  ctx.restore();
}

/* the picture on a pastel card, ready to save */
export function drawPicture(canvas, bunch, opts = {}) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  const bg = opts.bg || bunch.bg || '#f8f1e4';
  drawCard(ctx, w, h, bg);
  const scale = w / 1080;
  ctx.save();
  ctx.translate(w * 0.5, h * 0.46);
  ctx.scale(scale, scale);
  ctx.translate(-w * 0.5 / scale, -h * 0.46 / scale);
  drawBunch(ctx, w / scale, h / scale, bunch);
  ctx.restore();

  const ink = inkOn(bg);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = withAlpha(ink, 0.86);
  ctx.font = w > 900 ? '600 34px "Iowan Old Style", Palatino, Georgia, serif' : '600 22px Georgia, serif';
  ctx.fillText('Florilla', w / 2, h - 88 * scale);
  ctx.font = '400 20px -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = withAlpha(ink, 0.5);
  ctx.fillText(opts.date || '', w / 2, h - 54 * scale);
  ctx.restore();
  return canvas;
}
