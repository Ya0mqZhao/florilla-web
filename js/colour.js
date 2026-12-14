/* Florilla Web - colour help.
   Every colour choice gets suggested swatches, a small colour board and a row
   of recent colours. All colours are plain hex strings, so they travel in the
   saved bouquet and in the link. */

const RECENT_KEY = 'florilla-web-colours-v1';
const MAX_RECENT = 12;

export const INK_DARK = '#3a322c';
export const INK_LIGHT = '#fffaf2';

export function hexToRgb(hex) {
  let h = String(hex || '').trim().replace(/^#/, '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return { r: 0, g: 0, b: 0 };
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

export function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}

export function clampi(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function mix(a, b, t) {
  const A = hexToRgb(a); const B = hexToRgb(b);
  return rgbToHex(A.r + (B.r - A.r) * t, A.g + (B.g - A.g) * t, A.b + (B.b - A.b) * t);
}

export function shade(hex, t) { return t < 0 ? mix(hex, '#241d18', -t) : mix(hex, '#fffdf6', t); }

export function luma(hex) {
  const { r, g, b } = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/* words on a chosen colour must stay readable, so the ink flips by lightness */
export function inkOn(hex) { return luma(hex) > 0.58 ? INK_DARK : INK_LIGHT; }

export function withAlpha(hex, a) {
  const { r, g, b } = hexToRgb(hex);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

export function hsvToHex(h, s, v) {
  h = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0; let g = 0; let b = 0;
  if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

export function hexToHsv(hex) {
  const { r, g, b } = hexToRgb(hex);
  const R = r / 255; const G = g / 255; const B = b / 255;
  const max = Math.max(R, G, B); const min = Math.min(R, G, B);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === R) h = 60 * (((G - B) / d) % 6);
    else if (max === G) h = 60 * ((B - R) / d + 2);
    else h = 60 * ((R - G) / d + 4);
  }
  return { h: (h + 360) % 360, s: max ? d / max : 0, v: max };
}

/* ---------- recent colours ---------- */

export function recents() {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((c) => /^#[0-9a-f]{6}$/i.test(c)) : [];
  } catch (err) { return []; }
}

export function rememberColour(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
  const list = recents().filter((c) => c.toLowerCase() !== hex.toLowerCase());
  list.unshift(hex);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, MAX_RECENT))); } catch (err) { /* full storage */ }
}

/* ---------- the colour board ---------- */

let board = null;

function buildBoard() {
  const el = document.createElement('div');
  el.className = 'cb-back hidden';
  el.innerHTML = [
    '<div class="cb-card" role="dialog" aria-modal="true" aria-label="Pick a colour">',
    '  <div class="cb-head"><h2 class="cb-title">Colour</h2><button class="cb-x" type="button" aria-label="Close">&times;</button></div>',
    '  <div class="cb-sw-row" id="cbSwatches"></div>',
    '  <p class="cb-label">Recent</p>',
    '  <div class="cb-sw-row cb-recent" id="cbRecent"></div>',
    '  <div class="cb-more-body">',
    '    <canvas class="cb-area" width="180" height="120" aria-label="Saturation and lightness"></canvas>',
    '    <input class="cb-hue" type="range" min="0" max="359" step="1" aria-label="Hue" />',
    '    <div class="cb-fields">',
    '      <label class="cb-field"><span>Hex</span><input class="cb-hex" type="text" maxlength="7" spellcheck="false" /></label>',
    '      <label class="cb-field"><span>R</span><input class="cb-rgb" data-ch="r" type="number" min="0" max="255" /></label>',
    '      <label class="cb-field"><span>G</span><input class="cb-rgb" data-ch="g" type="number" min="0" max="255" /></label>',
    '      <label class="cb-field"><span>B</span><input class="cb-rgb" data-ch="b" type="number" min="0" max="255" /></label>',
    '      <span class="cb-dot" aria-hidden="true"></span>',
    '    </div>',
    '  </div>',
    '  <button class="cb-done primary wide" type="button">Use this colour</button>',
    '</div>',
  ].join('');
  document.body.appendChild(el);
  return el;
}

export function openColourBoard(opts) {
  if (!board) board = buildBoard();
  const swatches = opts.swatches || [];
  const value = opts.value || swatches[0] || '#f2cdd7';
  const hueCanvas = board.querySelector('#cbSwatches');
  const recentRow = board.querySelector('#cbRecent');
  const area = board.querySelector('.cb-area');
  const actx = area.getContext('2d');
  const hueInput = board.querySelector('.cb-hue');
  const hexInput = board.querySelector('.cb-hex');
  const rgbInputs = Array.from(board.querySelectorAll('.cb-rgb'));
  const dot = board.querySelector('.cb-dot');
  const body = board.querySelector('.cb-more-body');
  const title = board.querySelector('.cb-title');

  let current = value;
  let hsv = hexToHsv(value);
  let expanded = false;

  title.textContent = opts.title || 'Colour';
  body.classList.toggle('open', false);

  function paintArea() {
    const w = area.width; const h = area.height;
    const base = hsvToHex(hsv.h, 1, 1);
    actx.fillStyle = base;
    actx.fillRect(0, 0, w, h);
    const white = actx.createLinearGradient(0, 0, w, 0);
    white.addColorStop(0, 'rgba(255,255,255,1)');
    white.addColorStop(1, 'rgba(255,255,255,0)');
    actx.fillStyle = white;
    actx.fillRect(0, 0, w, h);
    const black = actx.createLinearGradient(0, 0, 0, h);
    black.addColorStop(0, 'rgba(0,0,0,0)');
    black.addColorStop(1, 'rgba(0,0,0,1)');
    actx.fillStyle = black;
    actx.fillRect(0, 0, w, h);
  }

  function syncFromHex(hex, keepHue) {
    current = hex;
    const next = hexToHsv(hex);
    if (keepHue && next.s < 0.04) next.h = hsv.h;
    hsv = next;
    hueInput.value = String(Math.round(hsv.h));
    hexInput.value = hex;
    const rgb = hexToRgb(hex);
    rgbInputs[0].value = rgb.r; rgbInputs[1].value = rgb.g; rgbInputs[2].value = rgb.b;
    dot.style.background = hex;
    paintArea();
  }

  function pick(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
    syncFromHex(hex, true);
  }

  hueCanvas.innerHTML = '';
  for (const c of swatches) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cb-sw';
    b.style.background = c;
    b.setAttribute('aria-label', c);
    b.addEventListener('click', () => { pick(c); });
    hueCanvas.appendChild(b);
  }
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'cb-sw cb-sw-more';
  more.textContent = 'More';
  more.addEventListener('click', () => {
    expanded = !expanded;
    body.classList.toggle('open', expanded);
    more.classList.toggle('on', expanded);
    if (expanded && !body.classList.contains('painted')) {
      body.classList.add('painted');
      paintArea();
    }
  });
  hueCanvas.appendChild(more);

  function paintRecent() {
    recentRow.innerHTML = '';
    const list = recents();
    if (!list.length) {
      const p = document.createElement('span');
      p.className = 'cb-none';
      p.textContent = 'No colours yet';
      recentRow.appendChild(p);
      return;
    }
    for (const c of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cb-sw small';
      b.style.background = c;
      b.setAttribute('aria-label', c);
      b.addEventListener('click', () => { pick(c); });
      recentRow.appendChild(b);
    }
  }

  syncFromHex(current, false);
  paintRecent();

  hueInput.oninput = () => { hsv.h = Number(hueInput.value); current = hsvToHex(hsv.h, Math.max(0.02, hsv.s), hsv.v); syncFromHex(current, false); };

  let painting = false;
  function areaPick(e) {
    const r = area.getBoundingClientRect();
    const x = clampi((e.clientX - r.left) / r.width, 0, 1);
    const y = clampi((e.clientY - r.top) / r.height, 0, 1);
    current = hsvToHex(hsv.h, x, 1 - y);
    syncFromHex(current, false);
  }
  area.addEventListener('pointerdown', (e) => { painting = true; area.setPointerCapture(e.pointerId); areaPick(e); });
  area.addEventListener('pointermove', (e) => { if (painting) areaPick(e); });
  area.addEventListener('pointerup', () => { painting = false; });
  area.addEventListener('pointercancel', () => { painting = false; });

  hexInput.onchange = () => {
    const v = hexInput.value.trim();
    if (/^#?[0-9a-fA-F]{6}$/.test(v)) pick('#' + v.replace('#', '').toLowerCase());
    else hexInput.value = current;
  };
  for (const inp of rgbInputs) {
    inp.oninput = () => {
      const rgb = { r: Number(rgbInputs[0].value) || 0, g: Number(rgbInputs[1].value) || 0, b: Number(rgbInputs[2].value) || 0 };
      current = rgbToHex(rgb.r, rgb.g, rgb.b);
      syncFromHex(current, true);
    };
  }

  function close() {
    board.classList.add('hidden');
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') close(); }

  board.querySelector('.cb-x').onclick = close;
  board.querySelector('.cb-done').onclick = () => {
    rememberColour(current);
    close();
    if (opts.onPick) opts.onPick(current);
  };
  board.addEventListener('pointerdown', (e) => { if (e.target === board) close(); });
  document.addEventListener('keydown', onKey);
  board.classList.remove('hidden');
  /* opening the board with a custom colour shows the fields at once */
  if (!swatches.some((c) => c.toLowerCase() === value.toLowerCase())) {
    expanded = true;
    body.classList.add('open', 'painted');
    paintArea();
    more.classList.add('on');
  }
  return close;
}
