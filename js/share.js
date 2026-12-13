/* Florilla Web - the share link and the gallery picture.
   A whole bouquet goes into the part after the # of the link, so a link works
   with no account and no server. Each flower needs 10 bytes, the header 2. */

export const KINDS = ['rose', 'daisy', 'lavender', 'poppy', 'tulip', 'peony'];
export const SHAPES = ['round', 'loose', 'tall', 'onesided'];
export const PAPER_IDS = ['none', 'blush', 'cream', 'sage', 'sky', 'lilac'];
export const RIBBON_IDS = ['cream', 'rose', 'sage'];

const VERSION = 1;
const PER_FLOWER = 10;
const HEADER = 2;

function q(v, min, max) {
  const n = Number(v);
  const x = Number.isFinite(n) ? n : min;
  return Math.max(0, Math.min(255, Math.round(((x - min) / (max - min)) * 255)));
}

function unq(b, min, max) {
  return min + (b / 255) * (max - min);
}

export function encodeBouquet(bouquet) {
  const shape = Math.max(0, SHAPES.indexOf(bouquet.shape));
  const paper = Math.max(0, PAPER_IDS.indexOf(bouquet.wrap && bouquet.wrap.paper ? bouquet.wrap.paper : 'none'));
  const ribbon = Math.max(0, RIBBON_IDS.indexOf(bouquet.wrap ? bouquet.wrap.ribbon : 'cream'));
  const bytes = [VERSION, shape * 21 + paper * 3 + ribbon];
  for (const f of bouquet.flowers) {
    const v = parseInt(String(f.colorHex || '#f0aec6').replace('#', ''), 16) || 0;
    bytes.push(
      Math.max(0, KINDS.indexOf(f.kind)),
      (v >> 16) & 255, (v >> 8) & 255, v & 255,
      (Number(f.seed) || 0) & 255,
      q(f.x, -0.9, 0.9), q(f.y, -1, 0.8), q(f.rot, -Math.PI, Math.PI),
      q(f.len, 0.2, 1.5), q(f.stem, 0.2, 0.7),
    );
  }
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeBouquet(text) {
  if (!text || typeof text !== 'string') return null;
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  let raw = '';
  try {
    raw = atob(b64 + '==='.slice(0, (4 - (b64.length % 4)) % 4));
  } catch (err) {
    return null;
  }
  if (raw.length < HEADER || (raw.length - HEADER) % PER_FLOWER !== 0) return null;
  const bytes = [];
  for (let i = 0; i < raw.length; i++) bytes.push(raw.charCodeAt(i));
  if (bytes[0] !== VERSION) return null;
  const head = bytes[1];
  const shape = SHAPES[Math.floor(head / 21)] || 'round';
  const paper = PAPER_IDS[Math.floor((head % 21) / 3)] || 'none';
  const ribbon = RIBBON_IDS[head % 3] || 'cream';
  const flowers = [];
  for (let i = HEADER; i < bytes.length; i += PER_FLOWER) {
    const kind = KINDS[bytes[i]];
    if (!kind) return null;
    const r = bytes[i + 1], g = bytes[i + 2], b = bytes[i + 3];
    const hex = '#' + [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('');
    flowers.push({
      kind,
      colorHex: hex,
      colorName: kind,
      seed: bytes[i + 4],
      x: unq(bytes[i + 5], -0.9, 0.9),
      y: unq(bytes[i + 6], -1, 0.8),
      rot: unq(bytes[i + 7], -Math.PI, Math.PI),
      len: unq(bytes[i + 8], 0.2, 1.5),
      stem: unq(bytes[i + 9], 0.2, 0.7),
    });
  }
  return { shape, wrap: { paper: paper === 'none' ? null : paper, ribbon }, flowers };
}

/* view.html next to this page, with the bouquet after the # */
export function shareLink(bouquet) {
  const base = location.href.split('#')[0].replace(/[^/]*$/, '') + 'view.html';
  return base + '#' + encodeBouquet(bouquet);
}

export function flowerRecord(f, i) {
  return {
    kind: f.kind,
    colorName: f.colorName,
    colorHex: f.colorHex,
    seed: f.seed,
    stem: +Number(f.stem || 0.4).toFixed(4),
    x: +Number(f.x || 0).toFixed(4),
    y: +Number(f.y || 0).toFixed(4),
    rot: +Number(f.rot || 0).toFixed(4),
    len: +Number(f.len || 0.6).toFixed(4),
    stack: i,
  };
}
