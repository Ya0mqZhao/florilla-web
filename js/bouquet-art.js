/* Florilla Web - bouquet drawing.
   Everything is drawn on a 2D canvas in design units, so the same picture
   works in the work area and in the clean "look" preview. */

const TAU = Math.PI * 2;

/* older Safari has no roundRect */
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function roundRect(x, y, w, h, r) {
    const rr = Math.min(typeof r === 'number' ? r : 0, Math.abs(w) / 2, Math.abs(h) / 2);
    this.moveTo(x + rr, y);
    this.arcTo(x + w, y, x + w, y + h, rr);
    this.arcTo(x + w, y + h, x, y + h, rr);
    this.arcTo(x, y + h, x, y, rr);
    this.arcTo(x, y, x + w, y, rr);
    this.closePath();
    return this;
  };
}

export const TIE = { x: 0, y: 0.95 };
export const VIEW_W = 1.8;
export const BLOOM_R = {
  tulip: 0.12,
  daisy: 0.125,
  lavender: 0.1,
  poppy: 0.12,
  rose: 0.115,
  peony: 0.14,
};

export function makeView(w, h) {
  const s = Math.min(w, h) / VIEW_W;
  /* the picture sits a little above the middle, so the bunch is centred */
  return { s, cx: w / 2, cy: h / 2 - 0.42 * s, w, h };
}

/* the look preview frames the bunch itself, so it fills the picture on any screen */
export function fitView(w, h, flowers, margin = 1.2) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const f of flowers) {
    const r = (BLOOM_R[f.kind] || 0.12) * 1.12;
    minX = Math.min(minX, f.x - r); maxX = Math.max(maxX, f.x + r);
    minY = Math.min(minY, f.y - r); maxY = Math.max(maxY, f.y + r);
    const tip = stemTip(f);
    minX = Math.min(minX, tip.x - 0.03); maxX = Math.max(maxX, tip.x + 0.03);
    maxY = Math.max(maxY, tip.y + 0.03);
  }
  minX = Math.min(minX, TIE.x - 0.22); maxX = Math.max(maxX, TIE.x + 0.3);
  maxY = Math.max(maxY, TIE.y + 0.2);
  /* room for leaves, the bowed stems and the paper */
  minX -= 0.09; maxX += 0.09; minY -= 0.07; maxY += 0.07;
  const bw = Math.max(0.5, maxX - minX);
  const bh = Math.max(0.5, maxY - minY);
  const s = Math.min(w / (bw * margin), h / (bh * margin));
  return { s, cx: w / 2 - ((minX + maxX) / 2) * s, cy: h / 2 - ((minY + maxY) / 2) * s, w, h };
}

export function toPx(view, p) {
  return { x: view.cx + p.x * view.s, y: view.cy + p.y * view.s };
}

export function fromPx(view, x, y) {
  return { x: (x - view.cx) / view.s, y: (y - view.cy) / view.s };
}

/* ---------- colours ---------- */

function rgbOf(hex) {
  const v = parseInt(String(hex).replace('#', ''), 16) || 0;
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

function css(c, a = 1) {
  return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + a + ')';
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function lighten(hex, t) {
  return css(mix(rgbOf(hex), [1, 1, 1], t));
}

export function shade(hex, t) {
  return css(mix(rgbOf(hex), [0.36, 0.28, 0.26], t));
}

const STEM = ['#7f9a72', '#6f8a63'];
const LEAF = ['#93b07b', '#86a56f'];

/* ---------- blooms (unit radius, centred on 0,0) ---------- */

function petal(ctx, angle, dist, rx, ry, fill, stroke) {
  ctx.save();
  ctx.rotate(angle);
  ctx.translate(dist, 0);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.03;
    ctx.stroke();
  }
  ctx.restore();
}

function bloomTulip(ctx, hex) {
  const cup = (w, h, fill, tilt) => {
    ctx.save();
    ctx.rotate(tilt);
    const g = ctx.createLinearGradient(0, -h, 0, h * 0.6);
    g.addColorStop(0, lighten(hex, 0.26));
    g.addColorStop(1, fill);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-w, h * 0.55);
    ctx.bezierCurveTo(-w * 1.3, -h * 0.1, -w * 0.85, -h, 0, -h);
    ctx.bezierCurveTo(w * 0.85, -h, w * 1.3, -h * 0.1, w, h * 0.55);
    ctx.quadraticCurveTo(0, h * 0.78, -w, h * 0.55);
    ctx.fill();
    ctx.restore();
  };
  cup(0.5, 0.95, shade(hex, 0.05), -0.28);
  cup(0.5, 0.95, shade(hex, 0.05), 0.28);
  cup(0.46, 1.0, hex, 0);
  ctx.fillStyle = 'rgba(255,255,255,0.26)';
  ctx.beginPath();
  ctx.ellipse(-0.14, -0.34, 0.13, 0.3, -0.12, 0, TAU);
  ctx.fill();
}

function bloomDaisy(ctx, hex, seed) {
  const n = 12 + (seed % 3);
  const petalColor = lighten(hex, 0.06);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (seed % 7) * 0.03;
    petal(ctx, a, 0.6, 0.42, 0.17, petalColor, 'rgba(90,70,65,0.07)');
  }
  const c = ctx.createRadialGradient(-0.06, -0.08, 0.02, 0, 0, 0.3);
  c.addColorStop(0, '#f8dc8c');
  c.addColorStop(1, '#e3b451');
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(0, 0, 0.28, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(180,140,60,0.35)';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.02, 0, TAU);
    ctx.fill();
  }
}

function bloomLavender(ctx, hex, seed) {
  const n = 11;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const y = 0.92 - t * 1.55;
    const r = 0.13 + Math.sin(t * Math.PI) * 0.2;
    ctx.fillStyle = i % 2 ? lighten(hex, 0.14) : hex;
    ctx.beginPath();
    ctx.ellipse((i % 2 ? 0.07 : -0.07) * (1 - t * 0.6), y, r, r * 0.9, 0, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = lighten(hex, 0.25);
  ctx.beginPath();
  ctx.arc(0, 1.05, 0.12, 0, TAU);
  ctx.fill();
}

function bloomPoppy(ctx, hex, seed) {
  const n = 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.6;
    ctx.save();
    ctx.rotate(a);
    ctx.translate(0, -0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.62, 0.58, 0, 0, TAU);
    ctx.fillStyle = i % 2 ? hex : lighten(hex, 0.1);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,55,0.08)';
    ctx.lineWidth = 0.04;
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(90,70,60,0.85)';
  ctx.beginPath();
  ctx.arc(0, 0, 0.17, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(250,235,200,0.85)';
  ctx.beginPath();
  ctx.arc(0, 0, 0.07, 0, TAU);
  ctx.fill();
}

function bloomRose(ctx, hex, seed) {
  const rings = [
    { n: 6, d: 0.52, rx: 0.42, ry: 0.36, t: 0.02 },
    { n: 6, d: 0.36, rx: 0.34, ry: 0.3, t: 0.1 },
    { n: 5, d: 0.2, rx: 0.3, ry: 0.26, t: 0.18 },
  ];
  for (const ring of rings) {
    for (let i = 0; i < ring.n; i++) {
      const a = (i / ring.n) * TAU + ring.d + (seed % 5) * 0.02;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(ring.d, 0);
      ctx.beginPath();
      ctx.ellipse(0, 0, ring.rx, ring.ry, 0, 0, TAU);
      ctx.fillStyle = lighten(hex, ring.t);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.fillStyle = shade(hex, 0.18);
  ctx.beginPath();
  ctx.arc(0, 0, 0.17, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.arc(0, 0, 0.26, 0.4, 2.5);
  ctx.stroke();
}

function bloomPeony(ctx, hex, seed) {
  const layers = [
    { n: 8, d: 0.52, r: 0.4, t: 0.02 },
    { n: 7, d: 0.36, r: 0.32, t: 0.1 },
    { n: 6, d: 0.2, r: 0.25, t: 0.18 },
  ];
  for (const l of layers) {
    for (let i = 0; i < l.n; i++) {
      const a = (i / l.n) * TAU + (seed % 9) * 0.02 + l.d;
      ctx.fillStyle = i % 2 ? lighten(hex, l.t) : shade(hex, 0.05);
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * l.d, Math.sin(a) * l.d, l.r, l.r * 0.94, a, 0, TAU);
      ctx.fill();
    }
  }
  ctx.fillStyle = lighten(hex, 0.34);
  ctx.beginPath();
  ctx.arc(0, 0, 0.16, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(200,150,90,0.5)';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0.016, 0, TAU);
    ctx.fill();
  }
}

const BLOOMS = {
  tulip: bloomTulip,
  daisy: bloomDaisy,
  lavender: bloomLavender,
  poppy: bloomPoppy,
  rose: bloomRose,
  peony: bloomPeony,
};

/* ---------- pieces ---------- */

export function stemTip(f) {
  return { x: f.x + Math.sin(f.rot) * f.len, y: f.y + Math.cos(f.rot) * f.len };
}

function drawStem(ctx, f, i) {
  const tip = stemTip(f);
  const mx = (f.x + tip.x) / 2;
  const my = (f.y + tip.y) / 2;
  const nx = Math.cos(f.rot);
  const ny = -Math.sin(f.rot);
  const bend = ((f.seed % 100) / 100 - 0.5) * 0.16;

  ctx.strokeStyle = STEM[i % 2];
  ctx.lineWidth = 0.022;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(f.x, f.y);
  ctx.quadraticCurveTo(mx + nx * bend, my + ny * bend, tip.x, tip.y);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 0.008;
  ctx.beginPath();
  ctx.moveTo(f.x, f.y);
  ctx.quadraticCurveTo(mx + nx * bend - 0.008, my + ny * bend, tip.x, tip.y);
  ctx.stroke();

  /* a leaf or two along the stem */
  const leaves = f.len > 0.55 ? 2 : 1;
  for (let k = 0; k < leaves; k++) {
    const t = 0.34 + k * 0.28;
    const px = f.x + (tip.x - f.x) * t + nx * bend * 0.6;
    const py = f.y + (tip.y - f.y) * t;
    const side = (k % 2 ? 1 : -1) * ((f.seed % 2) ? 1 : -1);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(f.rot + side * 1.15);
    ctx.fillStyle = LEAF[(i + k) % 2];
    ctx.beginPath();
    ctx.ellipse(0.06, 0, 0.075, 0.026, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawTie(ctx) {
  ctx.save();
  ctx.translate(TIE.x, TIE.y);
  ctx.rotate(-0.04);
  const g = ctx.createLinearGradient(0, -0.09, 0, 0.09);
  g.addColorStop(0, '#f3e7d1');
  g.addColorStop(1, '#e2d0b4');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(-0.17, -0.06, 0.34, 0.12, 0.06);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,120,90,0.35)';
  ctx.lineWidth = 0.011;
  ctx.beginPath();
  ctx.moveTo(-0.15, -0.005);
  ctx.lineTo(0.15, -0.005);
  ctx.stroke();
  /* two little twine tails */
  ctx.strokeStyle = 'rgba(176,148,110,0.75)';
  ctx.lineWidth = 0.016;
  ctx.beginPath();
  ctx.moveTo(0.14, 0.03);
  ctx.quadraticCurveTo(0.23, 0.12, 0.18, 0.2);
  ctx.moveTo(0.14, 0.03);
  ctx.quadraticCurveTo(0.25, 0.08, 0.27, 0.16);
  ctx.stroke();
  ctx.restore();
}

/* ---------- wrap: paper and ribbon ---------- */

export const PAPERS = [
  { id: 'blush', name: 'Blush', hex: '#f2cdd7' },
  { id: 'cream', name: 'Cream', hex: '#f7eed9' },
  { id: 'sage', name: 'Sage', hex: '#d6e1c9' },
  { id: 'sky', name: 'Sky', hex: '#d7e4ee' },
  { id: 'lilac', name: 'Lilac', hex: '#e3dbf0' },
];

export const RIBBONS = [
  { id: 'cream', name: 'Cream', hex: '#f2e6cb' },
  { id: 'rose', name: 'Rose', hex: '#e6adbd' },
  { id: 'sage', name: 'Sage', hex: '#adc09b' },
];

export function paperOf(id) {
  return PAPERS.find((p) => p.id === id) || null;
}

export function ribbonOf(id) {
  return RIBBONS.find((r) => r.id === id) || RIBBONS[0];
}

/* the sheet follows the bunch: its width and its top edge come from the blooms */
function wrapShape(flowers) {
  let minX = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const f of flowers) {
    const r = (BLOOM_R[f.kind] || 0.12) * 0.92;
    minX = Math.min(minX, f.x - r);
    maxX = Math.max(maxX, f.x + r);
    maxY = Math.max(maxY, f.y + r);
  }
  const top = Math.max(TIE.y - 0.9, Math.min(TIE.y - 0.24, maxY - 0.12));
  const halfW = Math.min(0.6, Math.max(0.28, ((maxX - minX) / 2) * 0.86 + 0.06));
  const cx = Math.max(-0.3, Math.min(0.3, (minX + maxX) / 2));
  return { cx, top, halfW, left: cx - halfW, right: cx + halfW };
}

/* a cone of paper: the two side points stand up, the middle dips into a fold */
function paperPath(ctx, s, grow) {
  const b = 0.19 + grow;
  const hw = s.halfW + grow * 1.6;
  const hi = s.top - grow * 0.3;
  const tl = s.cx - hw;
  const tr = s.cx + hw;
  const mid = (TIE.y + hi) / 2;
  /* the paper is gathered at the tie, so the ribbon always meets it */
  const bx = TIE.x;
  const topY = hi - 0.1;
  const r = Math.max(0.03, Math.min(0.07, hw * 0.2));
  ctx.beginPath();
  ctx.moveTo(bx - b, TIE.y + 0.01);
  ctx.quadraticCurveTo((bx - b + tl) / 2, mid, tl, topY + r);
  /* round the top corners, like a sheet that is folded back */
  ctx.quadraticCurveTo(tl, topY, tl + r, topY);
  ctx.quadraticCurveTo(s.cx - hw * 0.5, hi + 0.03, s.cx, hi + 0.05);
  ctx.quadraticCurveTo(s.cx + hw * 0.5, hi + 0.03, tr - r, topY);
  ctx.quadraticCurveTo(tr, topY, tr, topY + r);
  ctx.quadraticCurveTo((bx + b + tr) / 2, mid, bx + b, TIE.y + 0.01);
  ctx.closePath();
}

function drawPaper(ctx, flowers, paper) {
  const s = wrapShape(flowers);
  const hi = s.top - 0.1;
  const wide = s.right - s.left;
  ctx.save();

  /* a soft shadow, so the sheet sits above the card */
  paperPath(ctx, s, 0.05);
  ctx.fillStyle = 'rgba(122,96,76,0.035)';
  ctx.fill();
  paperPath(ctx, s, 0.025);
  ctx.fillStyle = 'rgba(122,96,76,0.04)';
  ctx.fill();

  /* the sheet: light on the left, a little deeper on the right */
  paperPath(ctx, s, 0);
  const g = ctx.createLinearGradient(s.left, 0, s.right, 0);
  g.addColorStop(0, shade(paper.hex, 0.04));
  g.addColorStop(0.2, lighten(paper.hex, 0.16));
  g.addColorStop(0.5, paper.hex);
  g.addColorStop(0.8, lighten(paper.hex, 0.07));
  g.addColorStop(1, shade(paper.hex, 0.13));
  ctx.fillStyle = g;
  ctx.fill();

  /* light and shade stay inside the sheet */
  ctx.save();
  paperPath(ctx, s, 0);
  ctx.clip();

  const hl = ctx.createLinearGradient(s.left, 0, s.left + wide * 0.5, 0);
  hl.addColorStop(0, 'rgba(255,255,255,0)');
  hl.addColorStop(0.5, 'rgba(255,255,255,0.2)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hl;
  ctx.fillRect(s.left - 0.1, hi - 0.3, wide + 0.2, (TIE.y - hi) + 0.4);

  /* the shade where the paper gathers under the blooms */
  const press = ctx.createLinearGradient(0, hi - 0.02, 0, hi + 0.32);
  press.addColorStop(0, 'rgba(102,78,62,0.11)');
  press.addColorStop(1, 'rgba(102,78,62,0)');
  ctx.fillStyle = press;
  ctx.fillRect(s.left - 0.1, hi - 0.04, wide + 0.2, 0.38);

  /* the shade where the paper is gripped at the tie */
  const deep = ctx.createLinearGradient(0, TIE.y, 0, TIE.y - 0.34);
  deep.addColorStop(0, 'rgba(102,78,62,0.24)');
  deep.addColorStop(0.5, 'rgba(102,78,62,0.07)');
  deep.addColorStop(1, 'rgba(102,78,62,0)');
  ctx.fillStyle = deep;
  ctx.fillRect(s.left - 0.1, TIE.y - 0.36, wide + 0.2, 0.4);
  ctx.restore();

  /* three creases that fold the sheet around the bunch, all inside the paper */
  ctx.save();
  paperPath(ctx, s, 0);
  ctx.clip();
  for (let i = 1; i <= 3; i++) {
    const topX = TIE.x + (s.left + wide * (i / 4) - TIE.x) * 0.98;
    const bowX = TIE.x + (topX - TIE.x) * 0.1;
    const ctlX = (bowX + topX) / 2 + (topX - TIE.x) * 0.1;
    const ctlY = (TIE.y + hi) / 2 + 0.02;
    const fromY = TIE.y - (TIE.y - hi) * 0.3;
    const fromX = TIE.x + (topX - TIE.x) * 0.36;
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.quadraticCurveTo(ctlX, ctlY, topX, hi - 0.02);
    ctx.strokeStyle = i === 2 ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 0.008;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(fromX + 0.012, fromY);
    ctx.quadraticCurveTo(ctlX + 0.012, ctlY, topX + 0.012, hi - 0.02);
    ctx.strokeStyle = 'rgba(104,80,64,0.05)';
    ctx.lineWidth = 0.014;
    ctx.stroke();
  }
  /* a pale line along the top, like a turned-over edge */
  ctx.beginPath();
  ctx.moveTo(s.left + 0.02, hi - 0.06);
  ctx.quadraticCurveTo(s.cx - s.halfW * 0.5, hi + 0.07, s.cx, hi + 0.09);
  ctx.quadraticCurveTo(s.cx + s.halfW * 0.5, hi + 0.07, s.right - 0.02, hi - 0.06);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 0.012;
  ctx.stroke();
  ctx.restore();

  /* the edge of the sheet */
  paperPath(ctx, s, 0);
  ctx.strokeStyle = 'rgba(118,92,76,0.17)';
  ctx.lineWidth = 0.007;
  ctx.stroke();

  ctx.restore();
  return s;
}

function drawRibbon(ctx, ribbon) {
  ctx.save();
  /* the band hugs the gathered paper, just above the tie */
  ctx.translate(TIE.x, TIE.y - 0.014);
  ctx.rotate(-0.02);
  const w = 0.196;
  const h = 0.047;
  const g = ctx.createLinearGradient(0, -h, 0, h);
  g.addColorStop(0, lighten(ribbon.hex, 0.28));
  g.addColorStop(0.55, ribbon.hex);
  g.addColorStop(1, shade(ribbon.hex, 0.12));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(-w, -h, w * 2, h * 2, h);
  ctx.fill();
  ctx.strokeStyle = shade(ribbon.hex, 0.22);
  ctx.lineWidth = 0.005;
  ctx.stroke();
  /* bow: two small loops and a knot, set on the belly of the paper */
  ctx.fillStyle = lighten(ribbon.hex, 0.14);
  ctx.strokeStyle = shade(ribbon.hex, 0.18);
  ctx.lineWidth = 0.005;
  /* the loops stand above the band, so the bow reads as tied on the paper */
  ctx.save();
  ctx.translate(-0.064, -0.056);
  ctx.rotate(-0.34);
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.058, 0.034, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.translate(0.066, -0.056);
  ctx.rotate(0.34);
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.058, 0.034, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = shade(ribbon.hex, 0.18);
  ctx.beginPath();
  ctx.ellipse(0, -0.05, 0.026, 0.021, 0, 0, TAU);
  ctx.fill();
  /* two short tails below the knot */
  ctx.strokeStyle = ribbon.hex;
  ctx.lineWidth = 0.023;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.012, 0.012);
  ctx.quadraticCurveTo(-0.04, 0.06, -0.07, 0.096);
  ctx.moveTo(0.014, 0.012);
  ctx.quadraticCurveTo(0.045, 0.05, 0.075, 0.082);
  ctx.stroke();
  ctx.restore();
}

function paintBackground(ctx, w, h, clean) {
  const g = ctx.createRadialGradient(w * 0.5, h * 0.22, 0, w * 0.5, h * 0.62, Math.max(w, h) * 0.95);
  if (clean) {
    g.addColorStop(0, '#fdf9f1');
    g.addColorStop(0.55, '#f8efe1');
    g.addColorStop(1, '#f1e2d2');
  } else {
    g.addColorStop(0, '#fdf9f2');
    g.addColorStop(0.6, '#f7edde');
    g.addColorStop(1, '#efe0ce');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const blush = ctx.createRadialGradient(w * 0.5, h * 0.92, 0, w * 0.5, h * 0.92, Math.max(w, h) * 0.55);
  blush.addColorStop(0, 'rgba(236,192,205,0.28)');
  blush.addColorStop(1, 'rgba(236,192,205,0)');
  ctx.fillStyle = blush;
  ctx.fillRect(0, 0, w, h);
}

/* ---------- the whole picture ---------- */

export function drawScene(ctx, flowers, view, dpr, opts = {}) {
  const w = view.w;
  const h = view.h;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  paintBackground(ctx, w, h, !!opts.clean);

  ctx.setTransform(dpr * view.s, 0, 0, dpr * view.s, dpr * view.cx, dpr * view.cy);

  if (flowers.length) {
    /* a soft shadow under the bunch */
    ctx.save();
    ctx.translate(TIE.x, TIE.y + 0.26);
    ctx.scale(1, 0.26);
    const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.55);
    sh.addColorStop(0, 'rgba(140,110,90,0.18)');
    sh.addColorStop(1, 'rgba(140,110,90,0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.arc(0, 0, 0.62, 0, TAU);
    ctx.fill();
    ctx.restore();

    for (let i = 0; i < flowers.length; i++) drawStem(ctx, flowers[i], i);

    /* the wrap hides the stems between the tie and the blooms */
    const paper = opts.wrap && opts.wrap.paper ? paperOf(opts.wrap.paper) : null;
    if (paper) drawPaper(ctx, flowers, paper);
  }

  for (const f of flowers) {
    const radius = BLOOM_R[f.kind] || 0.12;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.rot * 0.6);
    ctx.scale(radius, radius);
    const fn = BLOOMS[f.kind] || bloomRose;
    fn(ctx, f.colorHex || '#f0aec6', f.seed || 1);
    ctx.restore();
  }

  if (flowers.length) {
    const paper = opts.wrap && opts.wrap.paper ? paperOf(opts.wrap.paper) : null;
    if (paper) drawRibbon(ctx, ribbonOf(opts.wrap.ribbon));
    else drawTie(ctx);
  }

  if (opts.selected && !opts.clean) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawHandles(ctx, opts.selected, view, opts.trimHover);
  }
}

export function drawHandles(ctx, f, view, trimHover) {
  /* the same points the pointer uses, so the drawn handle is where it can be grabbed */
  const { bloom, tip, radius, rot: rotPos } = handlePoints(view, f);

  /* selected ring */
  ctx.save();
  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = 'rgba(92,117,84,0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(bloom.x, bloom.y, radius + 9, 0, TAU);
  ctx.stroke();
  ctx.restore();

  /* rotate handle */
  ctx.save();
  ctx.beginPath();
  ctx.arc(rotPos.x, rotPos.y, 14, 0, TAU);
  ctx.fillStyle = 'rgba(255,252,245,0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(92,117,84,0.7)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.strokeStyle = '#5c7554';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(rotPos.x, rotPos.y, 5.5, 0.5, 4.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rotPos.x + 6.4, rotPos.y - 1.4);
  ctx.lineTo(rotPos.x + 3.4, rotPos.y - 4.6);
  ctx.lineTo(rotPos.x + 1.4, rotPos.y - 0.8);
  ctx.closePath();
  ctx.fillStyle = '#5c7554';
  ctx.fill();
  ctx.restore();

  /* trim handle at the stem tip */
  ctx.save();
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 13, 0, TAU);
  ctx.fillStyle = trimHover ? 'rgba(214,236,205,0.98)' : 'rgba(255,252,245,0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(92,117,84,0.75)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.strokeStyle = '#5c7554';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(tip.x - 5, tip.y + 4);
  ctx.lineTo(tip.x + 5, tip.y - 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(tip.x - 5.6, tip.y + 5.2, 2.1, 0, TAU);
  ctx.arc(tip.x + 5.6, tip.y - 5.2, 2.1, 0, TAU);
  ctx.stroke();
  ctx.restore();

  return { bloom, tip, rot: rotPos };
}

export function handlePoints(view, f) {
  const bloom = toPx(view, f);
  const tipPx = toPx(view, stemTip(f));
  const radius = Math.max(18, (BLOOM_R[f.kind] || 0.12) * view.s);
  /* the trim handle sits just below the ribbon, so the ribbon never hides it */
  const tiePx = toPx(view, TIE);
  let tip = tipPx;
  if (Math.hypot(tipPx.x - tiePx.x, tipPx.y - tiePx.y) < 0.22 * view.s + 14) {
    const below = tiePx.y + 0.2 * view.s + 24;
    if (below < view.h - 18) {
      tip = { x: tiePx.x, y: below };
    } else {
      /* a short card: put the handle beside the ribbon instead */
      tip = {
        x: Math.min(view.w - 20, Math.max(20, tiePx.x + 0.32 * view.s)),
        y: Math.min(view.h - 18, tiePx.y + 0.05 * view.s),
      };
    }
  }
  /* keep the turn handle inside the card: try above the stem, else below it */
  const pad = 24;
  const d = radius + 26;
  const ax = -Math.sin(f.rot) * d;
  const ay = -Math.cos(f.rot) * d;
  const inner = (x, y) => x > pad && x < view.w - pad && y > pad && y < view.h - pad;
  let rx = bloom.x + ax;
  let ry = bloom.y + ay;
  if (!inner(rx, ry)) {
    rx = bloom.x - ax;
    ry = bloom.y - ay;
  }
  if (!inner(rx, ry)) {
    rx = Math.min(view.w - pad, Math.max(pad, rx));
    ry = Math.min(view.h - pad, Math.max(pad, ry));
  }
  return { bloom, tip, radius, rot: { x: rx, y: ry } };
}
