/* Florilla Web - the link. The whole bouquet and the letter live after the
   # sign, packed into bytes and written as a URL-safe string. No account, no
   server, no database. */

const V = 3;
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const KIND_IDS = ['tulip', 'carnation', 'ranunculus', 'rose', 'cosmos', 'daisy'];
const STYLES = ['none', 'cone', 'fold', 'fan'];

function bytesToB64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += B64[a >> 2];
    out += B64[((a & 3) << 4) | ((b || 0) >> 4)];
    if (b === undefined) break;
    out += B64[((b & 15) << 2) | ((c || 0) >> 6)];
    if (c === undefined) break;
    out += B64[c & 63];
  }
  return out;
}

function b64ToBytes(str) {
  const clean = String(str || '').replace(/[^A-Za-z0-9\-_]/g, '');
  const out = [];
  let acc = 0; let bits = 0;
  for (const ch of clean) {
    const v = B64.indexOf(ch);
    if (v < 0) continue;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 255);
    }
  }
  return new Uint8Array(out);
}

function Writer() {
  this.b = [];
}
Writer.prototype.byte = function (v) { this.b.push((v | 0) & 255); };
Writer.prototype.rgb = function (hex) {
  const h = String(hex || '#000000').replace('#', '');
  const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
  const n = parseInt(full.slice(0, 6), 16) || 0;
  this.byte(n >> 16); this.byte((n >> 8) & 255); this.byte(n & 255);
};
Writer.prototype.text = function (text) {
  const bytes = new TextEncoder().encode(String(text || '').slice(0, 900));
  this.byte(Math.min(255, bytes.length >> 8));
  this.byte(bytes.length & 255);
  for (const b of bytes) this.byte(b);
};
Writer.prototype.done = function () { return new Uint8Array(this.b); };

function Reader(bytes) { this.b = bytes; this.i = 0; }
Reader.prototype.byte = function () { return this.i < this.b.length ? this.b[this.i++] : 0; };
Reader.prototype.rgb = function () {
  const r = this.byte(); const g = this.byte(); const b = this.byte();
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
};
Reader.prototype.text = function () {
  const hi = this.byte(); const lo = this.byte();
  const n = (hi << 8) | lo;
  const slice = this.b.slice(this.i, this.i + n);
  this.i += n;
  try { return new TextDecoder().decode(slice); } catch (err) { return ''; }
};

export function packBouquet(bunch, letter) {
  const w = new Writer();
  w.byte(V);
  w.byte(bunch.flowers.length);
  for (const f of bunch.flowers) {
    w.byte(Math.max(0, KIND_IDS.indexOf(f.kind)));
    w.rgb(f.colour);
    w.byte(Math.round((f.len || 52) - 20));
    w.byte(Math.round(((f.angle || 0) * 180 / Math.PI + 360) % 360 / 1.42));
    w.byte(Math.round((f.rad || 0) * 255));
    w.byte(Math.round((f.hgt || 0) * 255));
  }
  w.byte(STYLES.indexOf(bunch.wrap.style) < 0 ? 1 : STYLES.indexOf(bunch.wrap.style));
  w.byte(bunch.wrap.paper ? 1 : 0);
  if (bunch.wrap.paper) w.rgb(bunch.wrap.paper);
  w.rgb(bunch.wrap.ribbon || '#f2e6cb');
  w.rgb(bunch.bg || '#f7efe3');
  w.byte(Math.round((bunch.tie || 0.45) * 255));
  w.byte(Math.round(((bunch.orientation || 0) + 1) * 127));
  w.byte(letter ? 1 : 0);
  if (letter) {
    w.rgb(letter.paper || '#fdf6e8');
    w.text(letter.to || '');
    w.text(letter.from || '');
    w.text(letter.note || '');
    w.byte(Math.round((letter.size || 1) * 40));
  }
  return bytesToB64(w.done());
}

export function unpackBouquet(str) {
  try {
    const r = new Reader(b64ToBytes(str));
    const v = r.byte();
    if (v < 2 || v > 9) return null;
    const n = r.byte();
    if (n < 1 || n > 60) return null;
    const flowers = [];
    for (let i = 0; i < n; i++) {
      const k = r.byte();
      const colour = r.rgb();
      const len = 20 + r.byte();
      const angle = (r.byte() * 1.42) * Math.PI / 180;
      const rad = r.byte() / 255;
      const hgt = r.byte() / 255;
      flowers.push({ id: 'v' + i, kind: KIND_IDS[k] || 'tulip', colour, len, angle, rad, hgt });
    }
    const styleIdx = r.byte();
    const hasPaper = r.byte();
    const paper = hasPaper ? r.rgb() : null;
    const ribbon = r.rgb();
    const bg = r.rgb();
    const tie = r.byte() / 255;
    const orientation = r.byte() / 127 - 1;
    const hasLetter = r.byte();
    let letter = null;
    if (hasLetter) {
      const lpaper = r.rgb();
      const to = r.text();
      const from = r.text();
      const note = r.text();
      letter = { paper: lpaper, to, from, note };
    }
    return {
      flowers,
      wrap: { style: STYLES[styleIdx] || 'cone', paper, ribbon },
      bg,
      tie: tie || 0.45,
      orientation: Number.isFinite(orientation) ? orientation : 0,
      letter,
    };
  } catch (err) {
    return null;
  }
}

export function bouquetLink(payload) {
  const base = location.origin + location.pathname.replace(/[^/]*$/, '') + 'view.html';
  return base + '#' + payload;
}

export function shareOrCopy(url, shareTitle, shareText) {
  if (navigator.share) {
    return navigator.share({ title: shareTitle, text: shareText, url }).then(() => 'shared').catch((err) => {
      if (err && err.name === 'AbortError') return 'cancel';
      return copyText(url) ? 'copied' : 'failed';
    });
  }
  return Promise.resolve(copyText(url) ? 'copied' : 'failed');
}

export function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => legacyCopy(text));
  }
  return legacyCopy(text);
}

function legacyCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (err) { return false; }
}
