/* Florilla Web - the bouquet builder (piece two).
   Drag blooms, trim stems, turn them, stack them front to back, pick a shape,
   and look at the finished bunch. Everything is kept in localStorage. */

import {
  drawScene, makeView, fitView, toPx, fromPx, handlePoints, stemTip,
  TIE, BLOOM_R, PAPERS, RIBBONS, paperOf, ribbonOf,
} from './bouquet-art.js';
import { shareLink, flowerRecord } from './share.js';

const BASKET_KEY = 'florilla-web-basket-v1';
const BOUQUET_KEY = 'florilla-web-bouquet-v1';
const GALLERY_KEY = 'florilla-web-gallery-v1';
const TAU = Math.PI * 2;

const canvas = document.getElementById('bouquet');
const ctx = canvas.getContext('2d');
const emptyEl = document.getElementById('empty');
const panel = document.getElementById('panel');
const hintEl = document.getElementById('hint');
const selName = document.getElementById('selName');
const countEl = document.getElementById('count');
const selBlock = document.getElementById('selBlock');
const orderSheet = document.getElementById('orderSheet');
const wrapSheet = document.getElementById('wrapSheet');
const orderList = document.getElementById('orderList');
const lookView = document.getElementById('lookView');
const lookCanvas = document.getElementById('lookCanvas');
const lookCtx = lookCanvas.getContext('2d');

const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
let reduced = reduceQuery.matches;
reduceQuery.addEventListener('change', (e) => { reduced = e.matches; });

const state = {
  flowers: [],
  selectedId: null,
  shape: 'round',
  wrap: { paper: null, ribbon: 'cream' },
  editingId: null,
  drag: null,
  pointers: new Map(),
  anim: null,
  deselectOnUp: false,
};

let view = makeView(320, 400);
let dprNow = 1;
let dirty = true;
let saveTimer = 0;

/* ---------- helpers ---------- */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angleOf = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

function readJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    /* a full or blocked storage must not stop the bouquet */
  }
}

function loadBasket() {
  const d = readJSON(BASKET_KEY);
  return d && Array.isArray(d.flowers) ? d.flowers.filter((f) => f && typeof f.kind === 'string') : [];
}

function selected() {
  return state.flowers.find((f) => f.id === state.selectedId) || null;
}

function select(id) {
  if (state.selectedId === id) return;
  state.selectedId = id;
  dirty = true;
  updateSelectionUI();
}

function touched() {
  dirty = true;
  scheduleSave();
}

/* ---------- data ---------- */

function newFlower(b, i) {
  return {
    id: String(b.seed || i) + '-' + i,
    kind: b.kind,
    colorName: b.colorName || 'blush',
    colorHex: b.colorHex || '#f0aec6',
    seed: b.seed || i * 7919 + 13,
    stem: b.stem || 0.4,
    x: 0.12 * (i % 3 - 1),
    y: -0.2 - (i % 4) * 0.05,
    rot: (i % 5 - 2) * 0.08,
    len: 0.62,
  };
}

function normalizeSaved(f, i) {
  return {
    id: String(f.seed || i) + '-' + i,
    kind: f.kind,
    colorName: f.colorName || 'blush',
    colorHex: f.colorHex || '#f0aec6',
    seed: f.seed || i * 7919 + 13,
    stem: f.stem || 0.4,
    x: Number.isFinite(f.x) ? f.x : 0,
    y: Number.isFinite(f.y) ? f.y : -0.3,
    rot: Number.isFinite(f.rot) ? f.rot : 0,
    len: Number.isFinite(f.len) ? f.len : 0.62,
  };
}

function galleryItems() {
  const d = readJSON(GALLERY_KEY);
  return d && Array.isArray(d.items) ? d.items : [];
}

function writeGallery(items) {
  writeJSON(GALLERY_KEY, { v: 1, items });
}

function loadFromGallery(item) {
  state.flowers = item.flowers.filter((f) => f && f.kind).map(normalizeSaved);
  state.shape = item.shape || 'round';
  state.wrap = {
    paper: item.wrap && item.wrap.paper ? item.wrap.paper : null,
    ribbon: (item.wrap && item.wrap.ribbon) || 'cream',
  };
  state.editingId = item.id;
  state.selectedId = state.flowers.length ? state.flowers[state.flowers.length - 1].id : null;
  updateSelectionUI();
}

function loadBouquet() {
  const wanted = new URLSearchParams(location.search).get('id');
  if (wanted) {
    const item = galleryItems().find((x) => x.id === wanted);
    if (item) { loadFromGallery(item); return; }
  }
  const saved = readJSON(BOUQUET_KEY);
  const basket = loadBasket();
  if (saved && Array.isArray(saved.flowers) && saved.flowers.length) {
    state.flowers = saved.flowers.filter((f) => f && f.kind).map(normalizeSaved);
    state.shape = saved.shape || 'round';
    state.wrap = {
      paper: saved.wrap && saved.wrap.paper ? saved.wrap.paper : null,
      ribbon: (saved.wrap && saved.wrap.ribbon) || 'cream',
    };
    /* a flower picked since the last visit joins at the front */
    for (let i = 0; i < basket.length; i++) {
      const b = basket[i];
      if (state.flowers.some((f) => String(f.seed) === String(b.seed))) continue;
      const nf = newFlower(b, state.flowers.length);
      nf.x = 0.2; nf.y = -0.06; nf.rot = 0.18; nf.len = 0.62;
      state.flowers.push(nf);
    }
  } else {
    state.flowers = basket.map(newFlower);
    state.shape = 'round';
    if (state.flowers.length) applyShape('round', true);
  }
  state.selectedId = state.flowers.length ? state.flowers[state.flowers.length - 1].id : null;
  updateSelectionUI();
}

function saveNow() {
  clearTimeout(saveTimer);
  writeJSON(BOUQUET_KEY, {
    v: 2,
    shape: state.shape,
    wrap: { paper: state.wrap.paper, ribbon: state.wrap.ribbon },
    updatedAt: Date.now(),
    flowers: state.flowers.map((f, i) => flowerRecord(f, i)),
  });
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 220);
}

/* ---------- shapes ---------- */

function rngFrom(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function aimAt(x, y) {
  const dx = TIE.x - x;
  const dy = TIE.y - y;
  return { rot: Math.atan2(dx, dy), len: Math.min(2.1, Math.hypot(dx, dy) * 1.02) };
}

function shapeTargets(shape, list) {
  const n = list.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    let x = 0;
    let y = 0;
    let rot = 0;
    let len = 0.6;

    if (shape === 'round') {
      const a = -0.88 + t * 1.76;
      const r = 0.9 + (i % 2 ? 0.08 : 0) - (i % 3 === 0 ? 0.06 : 0);
      x = TIE.x + Math.sin(a) * r * 1.02;
      y = TIE.y - Math.cos(a) * r - 0.02;
      const aim = aimAt(x, y);
      rot = aim.rot; len = aim.len * 1.12;
    } else if (shape === 'loose') {
      const rr = rngFrom(97 + i * 131);
      const a = -1.15 + t * 2.3 + (rr() - 0.5) * 0.45;
      const r = 0.68 + rr() * 0.26;
      x = TIE.x + Math.sin(a) * r * 1.1;
      y = TIE.y - Math.cos(a) * r + 0.02 + (rr() - 0.5) * 0.16;
      const aim = aimAt(x, y);
      rot = aim.rot + (rr() - 0.5) * 0.18;
      len = aim.len * (0.92 + rr() * 0.2);
    } else if (shape === 'tall') {
      x = (t - 0.5) * 0.34 + (i % 2 ? 0.06 : -0.06);
      y = -0.05 - (i % 2) * 0.13 - Math.abs(t - 0.5) * 0.16;
      const aim = aimAt(x, y);
      rot = aim.rot * 0.55;
      len = aim.len * 1.06;
    } else {
      /* one-sided */
      x = 0.1 + t * 0.58;
      y = 0.36 - t * 0.5;
      const aim = aimAt(x, y);
      rot = aim.rot; len = aim.len * 1.1;
    }

    out.push({
      x: clamp(x, -0.72, 0.72),
      y: clamp(y, -0.92, 0.55),
      rot,
      len: clamp(len, 0.3, 1.45),
      depth: Math.hypot(x - TIE.x, y - TIE.y),
    });
  }
  return out;
}

function applyShape(name, instant) {
  state.shape = name;
  markShapeChips();
  if (!state.flowers.length) return;

  const targets = shapeTargets(name, state.flowers);
  const pairs = state.flowers.map((f, i) => ({ f, t: targets[i] }));
  pairs.sort((a, b) => b.t.depth - a.t.depth);
  state.flowers = pairs.map((p) => p.f);

  const keep = state.selectedId;
  state.selectedId = state.flowers.some((f) => f.id === keep) ? keep : (state.flowers[state.flowers.length - 1] || {}).id || null;

  if (instant || reduced) {
    pairs.forEach((p) => {
      p.f.x = p.t.x; p.f.y = p.t.y; p.f.rot = p.t.rot; p.f.len = p.t.len;
    });
    state.anim = null;
    saveNow();
  } else {
    state.anim = {
      t0: performance.now(),
      dur: 460,
      items: pairs.map((p) => ({
        f: p.f,
        from: { x: p.f.x, y: p.f.y, rot: p.f.rot, len: p.f.len },
        to: p.t,
      })),
    };
  }
  dirty = true;
  updateSelectionUI();
}

/* ---------- drawing ---------- */

function resize() {
  const rect = canvas.getBoundingClientRect();
  dprNow = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  canvas.width = Math.round(w * dprNow);
  canvas.height = Math.round(h * dprNow);
  view = makeView(w, h);
  dirty = true;
}

function render(now) {
  if (state.anim) {
    const a = state.anim;
    const raw = (now - a.t0) / a.dur;
    const t = clamp(raw, 0, 1);
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    for (const it of a.items) {
      it.f.x = it.from.x + (it.to.x - it.from.x) * e;
      it.f.y = it.from.y + (it.to.y - it.from.y) * e;
      it.f.rot = it.from.rot + (it.to.rot - it.from.rot) * e;
      it.f.len = it.from.len + (it.to.len - it.from.len) * e;
    }
    dirty = true;
    if (raw >= 1) {
      for (const it of a.items) {
        it.f.x = it.to.x; it.f.y = it.to.y; it.f.rot = it.to.rot; it.f.len = it.to.len;
      }
      state.anim = null;
      saveNow();
    }
  }

  if (dirty) {
    const f = selected();
    drawScene(ctx, state.flowers, view, dprNow, { selected: f, wrap: state.wrap, trimHover: state.drag && state.drag.type === 'trim' });
    dirty = false;
  }
  requestAnimationFrame(render);
}

/* ---------- interaction ---------- */

function localPoint(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function pick(x, y) {
  const f = selected();
  if (f) {
    const hp = handlePoints(view, f);
    if (Math.hypot(hp.rot.x - x, hp.rot.y - y) < 24) return { type: 'rotate', f };
    if (Math.hypot(hp.tip.x - x, hp.tip.y - y) < 24) return { type: 'trim', f };
  }
  for (let i = state.flowers.length - 1; i >= 0; i--) {
    const fl = state.flowers[i];
    const p = toPx(view, fl);
    const r = Math.max(24, (BLOOM_R[fl.kind] || 0.12) * view.s + 8);
    if (Math.hypot(p.x - x, p.y - y) < r) return { type: 'bloom', f: fl };
  }
  return null;
}

function onDown(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  e.preventDefault();
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  const p = localPoint(e);
  state.pointers.set(e.pointerId, p);

  if (state.pointers.size === 2) {
    const pts = [...state.pointers.values()];
    const f = (state.drag && state.drag.f) || selected();
    state.deselectOnUp = false;
    if (f) {
      state.anim = null;
      state.drag = { type: 'twist', f, a0: angleOf(pts[0], pts[1]) };
    }
    return;
  }
  if (state.pointers.size > 2) return;

  const hit = pick(p.x, p.y);
  if (!hit) {
    /* a tap on the paper clears the choice, but a second finger for a twist must not */
    state.drag = null;
    state.deselectOnUp = true;
    return;
  }
  state.deselectOnUp = false;
  select(hit.f.id);
  state.anim = null;
  const d = fromPx(view, p.x, p.y);
  if (hit.type === 'trim') state.drag = { type: 'trim', f: hit.f };
  else if (hit.type === 'rotate') state.drag = { type: 'rotate', f: hit.f };
  else state.drag = { type: 'move', f: hit.f, ox: d.x - hit.f.x, oy: d.y - hit.f.y };
  dirty = true;
}

function onMove(e) {
  const p = localPoint(e);
  if (!state.pointers.has(e.pointerId)) return;
  state.pointers.set(e.pointerId, p);
  const drag = state.drag;
  if (!drag) return;

  if (drag.type === 'twist') {
    const pts = [...state.pointers.values()];
    if (pts.length < 2) return;
    const a = angleOf(pts[0], pts[1]);
    let d = a - drag.a0;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    drag.f.rot += d;
    drag.a0 = a;
    dirty = true;
    scheduleSave();
    return;
  }

  const d = fromPx(view, p.x, p.y);
  if (drag.type === 'move') {
    drag.f.x = clamp(d.x - drag.ox, -0.84, 0.84);
    drag.f.y = clamp(d.y - drag.oy, -0.38, 0.72);
  } else if (drag.type === 'trim') {
    const along = (d.x - drag.f.x) * Math.sin(drag.f.rot) + (d.y - drag.f.y) * Math.cos(drag.f.rot);
    drag.f.len = clamp(along, 0.24, 1.45);
  } else if (drag.type === 'rotate') {
    drag.f.rot = Math.atan2(drag.f.x - d.x, drag.f.y - d.y);
  }
  dirty = true;
  scheduleSave();
}

function onUp(e) {
  state.pointers.delete(e.pointerId);
  if (state.drag && state.drag.type === 'twist' && state.pointers.size < 2) {
    state.drag = null;
    saveNow();
    return;
  }
  if (state.pointers.size === 0) {
    state.drag = null;
    if (state.deselectOnUp) {
      state.deselectOnUp = false;
      state.selectedId = null;
      dirty = true;
      updateSelectionUI();
    }
    saveNow();
  }
}

/* ---------- ui ---------- */

function markShapeChips() {
  document.querySelectorAll('[data-shape]').forEach((b) => {
    b.classList.toggle('on', b.dataset.shape === state.shape);
  });
}

function updateSelectionUI() {
  const f = selected();
  const n = state.flowers.length;
  selName.textContent = f ? (f.colorName + ' ' + f.kind) : 'no flower';
  countEl.textContent = n + (n === 1 ? ' flower' : ' flowers');
  selBlock.classList.toggle('dim', !f);
  dirty = true;
}

function renderOrder() {
  orderList.textContent = '';
  const front = [...state.flowers].reverse();
  if (!front.length) {
    const li = document.createElement('li');
    li.className = 'order-empty';
    li.textContent = 'No flowers yet.';
    orderList.appendChild(li);
    return;
  }
  front.forEach((f) => {
    const li = document.createElement('li');
    li.className = f.id === state.selectedId ? 'on' : '';
    const sw = document.createElement('span');
    sw.className = 'swatch';
    sw.style.background = f.colorHex;
    const name = document.createElement('span');
    name.className = 'order-name';
    name.textContent = f.colorName + ' ' + f.kind;
    const up = document.createElement('button');
    up.type = 'button';
    up.className = 'tiny';
    up.textContent = '\u2191';
    up.setAttribute('aria-label', 'Bring ' + f.colorName + ' ' + f.kind + ' forward');
    up.addEventListener('click', () => moveOrder(f.id, 1));
    const down = document.createElement('button');
    down.type = 'button';
    down.className = 'tiny';
    down.textContent = '\u2193';
    down.setAttribute('aria-label', 'Send ' + f.colorName + ' ' + f.kind + ' back');
    down.addEventListener('click', () => moveOrder(f.id, -1));
    li.append(sw, name, up, down);
    li.addEventListener('click', (e) => {
      if (e.target === up || e.target === down) return;
      select(f.id);
      renderOrder();
    });
    orderList.appendChild(li);
  });
}

function moveOrder(id, dir) {
  const i = state.flowers.findIndex((f) => f.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= state.flowers.length) return;
  const tmp = state.flowers[i];
  state.flowers[i] = state.flowers[j];
  state.flowers[j] = tmp;
  dirty = true;
  saveNow();
  renderOrder();
}

function action(act) {
  const f = selected();
  if (!f) return;
  if (act === 'rotl') f.rot -= 0.14;
  else if (act === 'rotr') f.rot += 0.14;
  else if (act === 'front') { moveOrder(f.id, 1); return; }
  else if (act === 'back') { moveOrder(f.id, -1); return; }
  else if (act === 'longer') f.len = clamp(f.len + 0.08, 0.24, 1.45);
  else if (act === 'shorter') f.len = clamp(f.len - 0.08, 0.24, 1.45);
  state.anim = null;
  dirty = true;
  saveNow();
}

function openOrder() {
  renderOrder();
  orderSheet.classList.remove('hidden');
}

function closeOrder() {
  orderSheet.classList.add('hidden');
}

function sizeLook() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(lookCanvas.clientWidth));
  const h = Math.max(1, Math.round(lookCanvas.clientHeight));
  lookCanvas.width = Math.round(w * dpr);
  lookCanvas.height = Math.round(h * dpr);
  return { w, h, dpr };
}

function drawLook() {
  const { w, h, dpr } = sizeLook();
  drawScene(lookCtx, state.flowers, fitView(w, h, state.flowers), dpr, { clean: true, wrap: state.wrap });
}

function openLook() {
  closeOrder();
  lookView.classList.remove('hidden');
  drawLook();
}

function closeLook() {
  lookView.classList.add('hidden');
}

/* ---------- toast ---------- */

let toastTimer = 0;
function toast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 3600);
}

/* ---------- wrap ---------- */

function markWrapChips() {
  document.querySelectorAll('[data-paper]').forEach((b) => {
    b.classList.toggle('on', (state.wrap.paper || 'none') === b.dataset.paper);
  });
  document.querySelectorAll('[data-ribbon]').forEach((b) => {
    b.classList.toggle('on', state.wrap.ribbon === b.dataset.ribbon);
  });
  const paper = paperOf(state.wrap.paper);
  document.getElementById('paperName').textContent = paper ? paper.name + ' paper' : 'No wrap';
  document.getElementById('paperChip').classList.toggle('on', !!paper);
  document.getElementById('ribbonName').textContent = ribbonOf(state.wrap.ribbon).name + ' ribbon';
}

function setWrap(paper, ribbon) {
  state.wrap = { paper: paper || null, ribbon: ribbon || state.wrap.ribbon };
  markWrapChips();
  dirty = true;
  saveNow();
}

function openWrap() {
  closeOrder();
  markWrapChips();
  wrapSheet.classList.remove('hidden');
}

function closeWrap() {
  wrapSheet.classList.add('hidden');
}

/* ---------- my bouquets ---------- */

function snapshot() {
  return {
    shape: state.shape,
    wrap: { paper: state.wrap.paper, ribbon: state.wrap.ribbon },
    flowers: state.flowers.map((f, i) => flowerRecord(f, i)),
  };
}

function saveToGallery() {
  if (!state.flowers.length) return;
  const items = galleryItems();
  const snap = snapshot();
  if (state.editingId) {
    const i = items.findIndex((x) => x.id === state.editingId);
    if (i >= 0) {
      items[i] = { ...items[i], ...snap, at: Date.now() };
      writeGallery(items);
      toast('Bouquet updated in My bouquets.');
      return;
    }
  }
  const id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  items.push({ id, at: Date.now(), ...snap });
  writeGallery(items);
  state.editingId = id;
  toast('Saved to My bouquets.');
}

/* ---------- a picture of the finished bouquet ---------- */

function pictureCanvas() {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  drawScene(x, state.flowers, fitView(W, H, state.flowers, 1.18), 1, { clean: true, wrap: state.wrap });
  x.setTransform(1, 0, 0, 1, 0, 0);
  const d = new Date();
  let when = '';
  try {
    when = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (err) {
    when = '';
  }
  x.fillStyle = 'rgba(74,65,56,0.42)';
  x.font = '30px Georgia, "Iowan Old Style", serif';
  x.textAlign = 'center';
  x.fillText('Florilla Web' + (when ? ' \u00b7 ' + when : ''), W / 2, H - 58);
  return c;
}

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function savePicture() {
  if (!state.flowers.length) return;
  const c = pictureCanvas();
  const done = (blob) => {
    if (!blob) {
      toast('The picture could not be made.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'florilla-bouquet.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
    toast(isIOS
      ? 'Long-press the picture, then press Save Image.'
      : 'Picture saved to your downloads.');
  };
  if (c.toBlob) c.toBlob(done, 'image/png');
  else done(null);
}

/* ---------- share link ---------- */

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) { /* fall through */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (err) {
    return false;
  }
}

async function shareBouquet() {
  if (!state.flowers.length) return;
  const link = shareLink(snapshot());
  if (navigator.share) {
    try {
      await navigator.share({ title: 'A bouquet from Florilla Web', text: 'A bouquet I made on Florilla Web.', url: link });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  const ok = await copyText(link);
  toast(ok ? 'Link copied. Send it to anyone.' : 'The link could not be copied. Open view.html to see it.');
}

/* ---------- keyboard ---------- */

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (!lookView.classList.contains('hidden')) { closeLook(); return; }
    if (!wrapSheet.classList.contains('hidden')) { closeWrap(); return; }
    if (!orderSheet.classList.contains('hidden')) { closeOrder(); return; }
  }
  if (!lookView.classList.contains('hidden') || !orderSheet.classList.contains('hidden') || !wrapSheet.classList.contains('hidden')) return;
  const f = selected();
  const step = e.shiftKey ? 0.06 : 0.016;
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
    if (!f) return;
    e.preventDefault();
    if (e.code === 'ArrowLeft') f.x -= step;
    if (e.code === 'ArrowRight') f.x += step;
    if (e.code === 'ArrowUp') f.y -= step;
    if (e.code === 'ArrowDown') f.y += step;
    f.x = clamp(f.x, -0.84, 0.84);
    f.y = clamp(f.y, -0.38, 0.72);
    state.anim = null;
    touched();
  } else if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
    if (!f) return;
    e.preventDefault();
    f.rot += e.code === 'BracketLeft' ? -0.1 : 0.1;
    state.anim = null;
    touched();
  } else if (e.code === 'Minus' || e.code === 'Equal') {
    if (!f) return;
    e.preventDefault();
    f.len = clamp(f.len + (e.code === 'Equal' ? 0.07 : -0.07), 0.24, 1.45);
    state.anim = null;
    touched();
  } else if (e.code === 'Tab' || e.code === 'KeyN') {
    if (!state.flowers.length) return;
    e.preventDefault();
    const i = state.flowers.findIndex((x) => x.id === state.selectedId);
    const next = state.flowers[(i + 1) % state.flowers.length];
    select(next.id);
    renderOrder();
  } else if (e.code === 'KeyP') {
    openLook();
  }
});

/* ---------- boot ---------- */

function boot() {
  loadBouquet();
  resize();
  markShapeChips();
  updateSelectionUI();

  hintEl.textContent = isTouch
    ? 'Drag a bloom to move it. Drag the small handle at the stem tip to trim it. Drag the round handle, or twist with two fingers, to turn it.'
    : 'Drag a bloom to move it. Drag the stem tip to trim. Drag the round handle to turn it, or use the arrow keys, [ and ].';

  const isEmpty = state.flowers.length === 0;
  emptyEl.classList.toggle('hidden', !isEmpty);
  panel.classList.toggle('is-empty', isEmpty);
  document.getElementById('lookBtn').disabled = isEmpty;
  document.getElementById('lookBtn2').disabled = isEmpty;
  document.getElementById('orderBtn').disabled = isEmpty;
  document.getElementById('saveGalleryBtn').disabled = isEmpty;
  document.getElementById('savePictureBtn').disabled = isEmpty;
  document.getElementById('shareBtn').disabled = isEmpty;

  document.querySelectorAll('[data-shape]').forEach((b) => {
    b.addEventListener('click', () => {
      markShapeChips();
      applyShape(b.dataset.shape);
    });
  });
  document.querySelectorAll('[data-act]').forEach((b) => {
    b.addEventListener('click', () => action(b.dataset.act));
  });

  markWrapChips();

  document.getElementById('orderBtn').addEventListener('click', openOrder);
  document.getElementById('orderClose').addEventListener('click', closeOrder);
  orderSheet.addEventListener('click', (e) => { if (e.target === orderSheet) closeOrder(); });

  document.getElementById('paperChip').addEventListener('click', openWrap);
  document.getElementById('ribbonChip').addEventListener('click', openWrap);
  document.getElementById('wrapClose').addEventListener('click', closeWrap);
  document.getElementById('wrapDone').addEventListener('click', () => { closeWrap(); toast('Wrapped.'); });
  wrapSheet.addEventListener('click', (e) => { if (e.target === wrapSheet) closeWrap(); });
  document.querySelectorAll('[data-paper]').forEach((b) => {
    b.addEventListener('click', () => setWrap(b.dataset.paper === 'none' ? null : b.dataset.paper));
  });
  document.querySelectorAll('[data-ribbon]').forEach((b) => {
    b.addEventListener('click', () => setWrap(state.wrap.paper, b.dataset.ribbon));
  });

  document.getElementById('saveGalleryBtn').addEventListener('click', saveToGallery);
  document.getElementById('savePictureBtn').addEventListener('click', savePicture);
  document.getElementById('shareBtn').addEventListener('click', shareBouquet);

  document.getElementById('lookBtn').addEventListener('click', openLook);
  document.getElementById('lookBtn2').addEventListener('click', openLook);
  document.getElementById('lookClose').addEventListener('click', closeLook);
  window.addEventListener('resize', () => { resize(); if (!lookView.classList.contains('hidden')) drawLook(); dirty = true; });
  window.addEventListener('orientationchange', () => setTimeout(() => {
    resize();
    if (!lookView.classList.contains('hidden')) drawLook();
  }, 220));
  window.addEventListener('beforeunload', saveNow);

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && e.buttons === 0) return; });

  new ResizeObserver(() => resize()).observe(canvas);

  saveNow();
  requestAnimationFrame(render);
}

/* a small, honest hook for checking the builder */
window.__bouquet = {
  get flowers() {
    return state.flowers.map((f) => ({
      id: f.id, kind: f.kind, x: +f.x.toFixed(3), y: +f.y.toFixed(3),
      rot: +f.rot.toFixed(3), len: +f.len.toFixed(3), color: f.colorHex,
    }));
  },
  get selected() { return state.selectedId; },
  get shape() { return state.shape; },
  get wrap() { return { paper: state.wrap.paper, ribbon: state.wrap.ribbon }; },
  get editing() { return state.editingId; },
  get saved() { return readJSON(BOUQUET_KEY); },
  get gallery() { return galleryItems(); },
  setWrap(paper, ribbon) { setWrap(paper, ribbon); },
  saveGallery() { saveToGallery(); },
  picture() { return pictureCanvas().toDataURL('image/png'); },
  shareLink() { return shareLink(snapshot()); },
  screen(id) {
    const f = state.flowers.find((x) => x.id === id);
    if (!f) return null;
    const hp = handlePoints(view, f);
    const r = canvas.getBoundingClientRect();
    return {
      bloom: { x: hp.bloom.x + r.left, y: hp.bloom.y + r.top },
      tip: { x: hp.tip.x + r.left, y: hp.tip.y + r.top },
      rot: { x: hp.rot.x + r.left, y: hp.rot.y + r.top },
    };
  },
  select(id) { select(id); },
  applyShape(name) { applyShape(name); },
  fill(count) { /* testing helper: no-op */ },
};

boot();
