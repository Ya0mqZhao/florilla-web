/* Florilla Web - the builder.
   Prepare (cut the stems), Arrange (place blooms), Shape (heights, tie,
   orientation) and Wrap (paper, ribbon, colour). A save button keeps the
   bouquet in the gallery and writes an optional letter. */

import { KINDS, KIND_MAP } from './flowers.js';
import {
  drawBunch, drawCard, drawPicture, PAPERS, RIBBONS, BG_SWATCHES, WRAPS,
} from './art.js';
import { openColourBoard, inkOn, shade } from './colour.js';
import { basketFlowers, saveBouquet, updateBouquet, galleryItems, uid } from './store.js';
import { packBouquet, bouquetLink, shareOrCopy } from './link.js';

const TAU = Math.PI * 2;
const canvas = document.getElementById('bunch');
const ctx = canvas.getContext('2d');
const panel = document.getElementById('panel');
const stemCount = document.getElementById('stemCount');
const stageChip = document.getElementById('stageChip');
const stageHint = document.getElementById('stageHint');
const emptyNote = document.getElementById('emptyNote');
const titleEl = document.getElementById('title');
const sheet = document.getElementById('sheet');
const sheetCard = document.getElementById('sheetCard');
const toastEl = document.getElementById('toast');

const params = new URLSearchParams(location.search);
const editId = params.get('id');

const S = {
  flowers: [],
  wrap: { style: 'cone', paper: PAPERS[2].hex, ribbon: RIBBONS[0].hex },
  bg: BG_SWATCHES[0],
  tie: 0.45,
  orientation: 0,
  yaw: -0.35,
  zoom: 1,
  leaves: true,
  thorns: 0,
  tab: 'prepare',
  page: 0,
  selSlot: null,
  traySel: null,
  filterColour: null,
  filterKind: null,
  editingId: editId || null,
  name: '',
  letter: { to: '', from: '', note: '', paper: '#fdf6e8' },
  layoutSeed: 0,
  undo: [],
};

let dpr = 1;
let needsPaint = true;
let cw = 300;
let ch = 300;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/* ---------- slots ---------- */

const SLOTS = (() => {
  const list = [{ angle: -Math.PI / 2, rad: 0.12, hgt: 1 }];
  for (let i = 0; i < 5; i++) list.push({ angle: (i / 5) * TAU - Math.PI / 2, rad: 0.52, hgt: 0.86 + (i % 2) * 0.1 });
  for (let i = 0; i < 9; i++) list.push({ angle: (i / 9) * TAU - Math.PI / 2 + 0.18, rad: 0.96, hgt: 0.58 + (i % 3) * 0.14 });
  return list;
})();

/* ---------- flowers ---------- */

function fromBasket(b, i) {
  return {
    id: 'f' + i + '-' + b.id,
    srcId: b.id,
    kind: b.kind,
    colour: b.colour,
    len: b.len || 52,
    angle: 0,
    rad: 0.3,
    hgt: 0.5,
    slot: null,
  };
}

function fromSaved(f, i) {
  return {
    id: 'f' + i,
    srcId: null,
    kind: f.kind,
    colour: f.colour,
    len: f.len || 52,
    angle: f.angle || 0,
    rad: f.rad == null ? 0.3 : f.rad,
    hgt: f.hgt == null ? 0.5 : f.hgt,
    slot: null,
  };
}

function bunch() {
  return {
    flowers: S.flowers,
    wrap: S.wrap,
    bg: S.bg,
    tie: S.tie,
    orientation: S.orientation,
    yaw: S.yaw,
    zoom: S.zoom,
    leaves: S.leaves,
  };
}

function roleRank(f) {
  const k = KIND_MAP[f.kind];
  return k && k.role === 'focal' ? 0 : 1;
}

function pushUndo() {
  S.undo.push(JSON.stringify(S.flowers));
  if (S.undo.length > 25) S.undo.shift();
}

function autoArrange() {
  if (!S.flowers.length) return;
  pushUndo();
  S.layoutSeed++;
  const order = S.flowers.slice().sort((a, b) => roleRank(a) - roleRank(b));
  order.forEach((f, i) => {
    if (i < SLOTS.length) {
      const s = SLOTS[i];
      const j = hash(S.layoutSeed * 31 + i * 7);
      f.angle = s.angle + (j - 0.5) * 0.22;
      f.rad = clamp(s.rad + (hash(i * 3 + S.layoutSeed) - 0.5) * 0.08, 0.05, 1);
      f.hgt = clamp(s.hgt + (hash(i * 5 + S.layoutSeed) - 0.5) * 0.16, 0, 1);
      f.slot = i;
    } else {
      const j = hash(i * 11 + S.layoutSeed);
      f.angle = j * TAU;
      f.rad = 0.95 + hash(i * 13) * 0.2;
      f.hgt = 0.35 + hash(i * 17) * 0.3;
      f.slot = null;
    }
  });
  afterChange();
}

function placeInSlot(f, i) {
  const s = SLOTS[i];
  f.slot = i;
  f.angle = s.angle;
  f.rad = s.rad;
  f.hgt = s.hgt;
}

function afterChange() {
  needsPaint = true;
  stemCount.textContent = S.flowers.length + (S.flowers.length === 1 ? ' stem' : ' stems');
  stageChip.textContent = S.flowers.length ? S.flowers.length + ' stems' : '';
  emptyNote.classList.toggle('hidden', S.flowers.length > 0);
  renderPanel();
}

/* ---------- drawing ---------- */

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const r = canvas.getBoundingClientRect();
  cw = Math.max(120, r.width);
  ch = Math.max(120, r.height);
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  needsPaint = true;
}

function paint() {
  if (!cw || !ch) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawCard(ctx, cw, ch, S.bg);
  if (S.flowers.length) drawBunch(ctx, cw, ch, bunch());
  else {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#b8a68e';
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(cw / 2, ch * 0.6, Math.min(cw, ch) * 0.16, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  needsPaint = false;
}

function tick() {
  requestAnimationFrame(tick);
  if (needsPaint) paint();
}

/* ---------- panel: prepare ---------- */

function rulerHTML() {
  let out = '<div class="ruler"><span style="left:2%">cm</span>';
  for (let cm = 5; cm <= 60; cm += 5) {
    const left = 3 + (cm / 62) * 95;
    const major = cm % 10 === 0;
    out += '<i class="' + (major ? 'major' : 'minor') + '" style="left:' + left.toFixed(2) + '%"></i>';
    if (major) out += '<span style="left:' + left.toFixed(2) + '%">' + cm + '</span>';
  }
  return out + '</div>';
}

function renderPrepare() {
  const total = S.flowers.length;
  const pageCount = Math.max(1, Math.ceil(total / 4));
  S.page = Math.min(S.page, pageCount - 1);
  const shown = S.flowers.slice(S.page * 4, S.page * 4 + 4);

  let rows = '';
  shown.forEach((f, i) => {
    const width = clamp((f.len / 62) * 100, 12, 100);
    rows += [
      '<div class="stem-row" data-id="' + f.id + '">',
      '  <span class="stem-head" style="background:' + f.colour + '"></span>',
      '  <div class="stem-track" data-drag="' + f.id + '">',
      '    <div class="stem-bar" style="width:' + width.toFixed(1) + '%"></div>',
      '  </div>',
      '  <span class="stem-tag">' + Math.round(f.len) + ' cm</span>',
      '</div>',
    ].join('');
  });
  if (!shown.length) rows = '<p class="panel-note">No stems on the board yet. Pick flowers on the trail first.</p>';

  panel.innerHTML = [
    '<div class="board">',
    rulerHTML(),
    rows,
    '<div class="board-foot">',
    '  <span class="board-count">' + (total ? Math.min(4, total - S.page * 4) + ' of ' + total + ' on the board' : '0 of 0 on the board') + '</span>',
    '  <span class="board-actions">',
    pageCount > 1 ? '<button class="btn tiny" data-act="next4">Next 4</button>' : '',
    total ? '<button class="btn tiny" data-act="clear">Clear</button>' : '',
    '  </span>',
    '</div>',
    '</div>',
    '<div class="chips-row">',
    '  <button class="chip-btn' + (S.leaves ? '' : ' on') + '" data-act="leaves">Leaves ' + (S.leaves ? 'on' : 'off') + '</button>',
    '  <button class="chip-btn' + (S.thorns ? ' on' : '') + '" data-act="thorns">Thorns ' + S.thorns + '</button>',
    '  <button class="chip-btn" data-act="turn">Turn</button>',
    '  <button class="chip-btn" data-act="help">?</button>',
    '</div>',
    '<p class="panel-note">Drag the round end of a stem to shorten it. The tag shows the cut length.</p>',
  ].join('');
  bindPrepare(shown);
}

function bindPrepare(shown) {
  for (const track of panel.querySelectorAll('[data-drag]')) {
    const id = track.dataset.drag;
    const f = S.flowers.find((x) => x.id === id);
    if (!f) continue;
    const bar = track.querySelector('.stem-bar');
    const tag = track.parentElement.querySelector('.stem-tag');
    let dragging = false;
    const setFromEvent = (e) => {
      const r = track.getBoundingClientRect();
      const t = clamp((e.clientX - r.left) / r.width, 0.2, 1);
      f.len = Math.round(clamp(t * 62, 25, 62));
      bar.style.width = t * 100 + '%';
      tag.textContent = f.len + ' cm';
      needsPaint = true;
    };
    track.addEventListener('pointerdown', (e) => {
      dragging = true;
      track.setPointerCapture(e.pointerId);
      setFromEvent(e);
    });
    track.addEventListener('pointermove', (e) => { if (dragging) setFromEvent(e); });
    track.addEventListener('pointerup', () => { dragging = false; });
    track.addEventListener('pointercancel', () => { dragging = false; });
  }
  void shown;
}

/* ---------- panel: arrange ---------- */

function renderArrange() {
  const used = new Set(S.flowers.map((f) => f.slot));
  let slots = '';
  for (let i = 0; i < SLOTS.length; i++) {
    const f = S.flowers.find((x) => x.slot === i);
    slots += '<button class="slot' + (f ? ' filled' : '') + (S.selSlot === i ? ' sel' : '') + '" data-slot="' + i + '" type="button">' +
      (f ? '<span class="dot" style="background:' + f.colour + '"></span>' : '<span class="idx">' + (i + 1) + '</span>') +
      '</button>';
  }
  const free = S.flowers.filter((f) => f.slot == null &&
    (!S.filterColour || f.colour === S.filterColour) &&
    (!S.filterKind || f.kind === S.filterKind));
  let tray = '';
  for (const f of free) {
    tray += '<button class="pick-dot' + (S.traySel === f.id ? ' on' : '') + '" data-tray="' + f.id + '" type="button" style="background:' + f.colour + '" aria-label="' + KIND_MAP[f.kind].name + '"></button>';
  }
  if (!tray) tray = '<span class="panel-note">Every stem is placed.</span>';

  const colours = Array.from(new Set(S.flowers.map((f) => f.colour)));
  const kinds = Array.from(new Set(S.flowers.map((f) => f.kind)));
  let filters = '';
  for (const c of colours) filters += '<button class="f' + (S.filterColour === c ? ' on' : '') + '" data-colour="' + c + '" type="button" style="background:' + c + '" aria-label="Filter by colour"></button>';
  let kindFilters = '';
  for (const k of kinds) kindFilters += '<button class="btn tiny' + (S.filterKind === k ? ' on' : '') + '" data-kind="' + k + '" type="button">' + KIND_MAP[k].name + '</button>';

  panel.innerHTML = [
    '<div class="panel-row between">',
    '  <div class="panel-row">',
    '    <button class="btn tiny" data-act="auto">Auto arrange</button>',
    '    <button class="btn tiny" data-act="undo"' + (S.undo.length ? '' : ' disabled') + '>Undo</button>',
    '  </div>',
    '  <button class="btn tiny" data-act="clearall">Clear all</button>',
    '</div>',
    '<p class="panel-label">Slots</p>',
    '<div class="slot-grid">' + slots + '</div>',
    '<p class="panel-label">Loose stems</p>',
    '<div class="tray">' + tray + '</div>',
    colours.length > 1 ? '<p class="panel-label">Colour</p><div class="filters">' + filters + '</div>' : '',
    kinds.length > 1 ? '<p class="panel-label">Flower</p><div class="chips-row">' + kindFilters + '</div>' : '',
    '<div class="panel-row between" style="margin-top:8px">',
    '  <span class="panel-note">' + S.flowers.length + ' stems in the bunch</span>',
    '  <button class="btn tiny" data-act="remove"' + (S.selSlot == null ? ' disabled' : '') + '>Remove</button>',
    '</div>',
  ].join('');

  for (const el of panel.querySelectorAll('[data-slot]')) {
    el.addEventListener('click', () => {
      const idx = Number(el.dataset.slot);
      const occupant = S.flowers.find((f) => f.slot === idx);
      if (S.traySel) {
        const f = S.flowers.find((x) => x.id === S.traySel);
        if (f) {
          pushUndo();
          if (occupant) occupant.slot = null;
          f.slot = idx;
          placeInSlot(f, idx);
          S.traySel = null;
          afterChange();
        }
        return;
      }
      S.selSlot = S.selSlot === idx ? null : idx;
      if (occupant && S.selSlot != null) S.traySel = occupant.id;
      renderPanel();
    });
  }
  for (const el of panel.querySelectorAll('[data-tray]')) {
    el.addEventListener('click', () => {
      S.traySel = S.traySel === el.dataset.tray ? null : el.dataset.tray;
      const f = S.flowers.find((x) => x.id === S.traySel);
      S.selSlot = f && f.slot != null ? f.slot : null;
      renderPanel();
    });
  }
  for (const el of panel.querySelectorAll('[data-colour]')) {
    el.addEventListener('click', () => {
      S.filterColour = S.filterColour === el.dataset.colour ? null : el.dataset.colour;
      renderPanel();
    });
  }
  for (const el of panel.querySelectorAll('[data-kind]')) {
    el.addEventListener('click', () => {
      S.filterKind = S.filterKind === el.dataset.kind ? null : el.dataset.kind;
      renderPanel();
    });
  }
}

/* ---------- panel: shape ---------- */

function renderShape() {
  let rows = '';
  for (const f of S.flowers) {
    rows += [
      '<div class="stem-line" data-stem="' + f.id + '">',
      '  <span style="width:18px;height:18px;border-radius:50%;background:' + f.colour + '"></span>',
      '  <div class="hgt-bar" style="background:linear-gradient(90deg,' + f.colour + ',' + shade(f.colour, -0.18) + ')"></div>',
      '  <span class="val" style="font-size:11px;color:var(--ink-soft)">' + Math.round((f.hgt == null ? 0.5 : f.hgt) * 100) + '%</span>',
      '</div>',
      '<div class="slider-row" style="grid-template-columns:1fr">',
      '  <input type="range" min="0" max="100" value="' + Math.round((f.hgt == null ? 0.5 : f.hgt) * 100) + '" data-hgt="' + f.id + '" aria-label="Height of this stem" />',
      '</div>',
    ].join('');
  }
  panel.innerHTML = [
    '<p class="panel-label">Stem heights</p>',
    rows || '<p class="panel-note">No stems yet.</p>',
    '<p class="panel-label">The tie</p>',
    '<div class="slider-row"><span>Low</span><input type="range" min="10" max="80" value="' + Math.round(S.tie * 100) + '" data-tie aria-label="Where the bunch is tied" /><span class="val">' + Math.round(S.tie * 100) + '%</span></div>',
    '<p class="panel-label">Orientation</p>',
    '<div class="slider-row"><span>Turn</span><input type="range" min="-180" max="180" value="' + Math.round(S.orientation * 180 / Math.PI) + '" data-orient aria-label="Orientation" /><span class="val">' + Math.round(S.orientation * 180 / Math.PI) + '&deg;</span></div>',
    '<p class="panel-note">Drag the bunch to turn it and check every side.</p>',
  ].join('');

  for (const el of panel.querySelectorAll('[data-hgt]')) {
    el.addEventListener('input', () => {
      const f = S.flowers.find((x) => x.id === el.dataset.hgt);
      if (!f) return;
      f.hgt = Number(el.value) / 100;
      needsPaint = true;
    });
  }
  const tieEl = panel.querySelector('[data-tie]');
  tieEl.addEventListener('input', () => {
    S.tie = Number(tieEl.value) / 100;
    needsPaint = true;
  });
  const orEl = panel.querySelector('[data-orient]');
  orEl.addEventListener('input', () => {
    S.orientation = (Number(orEl.value) / 180) * Math.PI;
    needsPaint = true;
  });
}

/* ---------- panel: wrap ---------- */

function renderWrap() {
  let styles = '';
  for (const w of WRAPS) {
    styles += '<button class="wrap-card' + (S.wrap.style === w.id ? ' on' : '') + '" data-style="' + w.id + '" type="button"><canvas data-prev="' + w.id + '"></canvas><span>' + w.name + '</span></button>';
  }
  let paper = '';
  if (S.wrap.paper) {
    paper += '<button class="sw-btn on" type="button" data-paper="' + S.wrap.paper + '" style="background:' + S.wrap.paper + '" aria-label="Paper colour"></button>';
  }
  paper += '<button class="sw-btn sw-none" type="button" data-nopaper="1" aria-label="No paper">none</button>';
  for (const p of PAPERS) {
    paper += '<button class="sw-btn' + (S.wrap.paper === p.hex ? ' on' : '') + '" type="button" data-paper="' + p.hex + '" style="background:' + p.hex + '" aria-label="' + p.id + ' paper"></button>';
  }
  paper += '<button class="sw-btn sw-more" type="button" data-more="paper">More</button>';

  let ribbon = '';
  for (const r of RIBBONS) {
    ribbon += '<button class="sw-btn' + (S.wrap.ribbon === r.hex ? ' on' : '') + '" type="button" data-ribbon="' + r.hex + '" style="background:' + r.hex + '" aria-label="' + r.id + ' ribbon"></button>';
  }
  ribbon += '<button class="sw-btn sw-more" type="button" data-more="ribbon">More</button>';

  let bgs = '';
  for (const b of BG_SWATCHES) {
    bgs += '<button class="sw-btn' + (S.bg === b ? ' on' : '') + '" type="button" data-bg="' + b + '" style="background:' + b + '" aria-label="Card colour"></button>';
  }
  bgs += '<button class="sw-btn sw-more" type="button" data-more="bg">More</button>';

  panel.innerHTML = [
    '<div class="wrap-styles">' + styles + '</div>',
    '<p class="panel-label">Paper</p>',
    '<div class="sw-row">' + paper + '</div>',
    '<p class="panel-label">Ribbon</p>',
    '<div class="sw-row">' + ribbon + '</div>',
    '<p class="panel-label">Card behind the bouquet</p>',
    '<div class="sw-row">' + bgs + '</div>',
    '<p class="panel-note">' + (S.wrap.style === 'none' ? 'No paper: just the stems.' : 'The paper folds around the stems and opens above the blooms.') + '</p>',
  ].join('');

  for (const el of panel.querySelectorAll('[data-style]')) {
    el.addEventListener('click', () => {
      S.wrap.style = el.dataset.style;
      if (S.wrap.style !== 'none' && !S.wrap.paper) S.wrap.paper = PAPERS[0].hex;
      afterChange();
    });
  }
  for (const el of panel.querySelectorAll('[data-paper]')) {
    el.addEventListener('click', () => {
      S.wrap.paper = el.dataset.paper;
      if (S.wrap.style === 'none') S.wrap.style = 'cone';
      afterChange();
    });
  }
  const noPaper = panel.querySelector('[data-nopaper]');
  if (noPaper) noPaper.addEventListener('click', () => { S.wrap.style = 'none'; afterChange(); });
  for (const el of panel.querySelectorAll('[data-ribbon]')) {
    el.addEventListener('click', () => { S.wrap.ribbon = el.dataset.ribbon; afterChange(); });
  }
  for (const el of panel.querySelectorAll('[data-bg]')) {
    el.addEventListener('click', () => { S.bg = el.dataset.bg; afterChange(); });
  }
  for (const el of panel.querySelectorAll('[data-more]')) {
    el.addEventListener('click', () => {
      const which = el.dataset.more;
      const swatches = which === 'paper' ? PAPERS.map((p) => p.hex) : which === 'ribbon' ? RIBBONS.map((r) => r.hex) : BG_SWATCHES;
      openColourBoard({
        title: which === 'paper' ? 'Paper colour' : which === 'ribbon' ? 'Ribbon colour' : 'Card colour',
        value: which === 'paper' ? (S.wrap.paper || PAPERS[0].hex) : which === 'ribbon' ? S.wrap.ribbon : S.bg,
        swatches,
        onPick: (hex) => {
          if (which === 'paper') { S.wrap.paper = hex; if (S.wrap.style === 'none') S.wrap.style = 'cone'; }
          if (which === 'ribbon') S.wrap.ribbon = hex;
          if (which === 'bg') S.bg = hex;
          afterChange();
        },
      });
    });
  }

  for (const c of panel.querySelectorAll('[data-prev]')) {
    drawStylePreview(c, c.dataset.prev);
  }
}

function drawStylePreview(canvasEl, style) {
  const w = canvasEl.clientWidth || 60;
  const h = 50;
  canvasEl.width = w * 2;
  canvasEl.height = h * 2;
  const c = canvasEl.getContext('2d');
  c.scale(2, 2);
  drawCard(c, w, h, S.bg);
  const mini = bunch();
  drawBunch(c, w, h, { ...mini, flowers: [], wrap: { style, paper: S.wrap.paper || PAPERS[0].hex, ribbon: S.wrap.ribbon }, zoom: 0.8, yaw: 0 });
}

/* ---------- panel router ---------- */

function renderPanel() {
  if (S.tab === 'prepare') renderPrepare();
  else if (S.tab === 'arrange') renderArrange();
  else if (S.tab === 'shape') renderShape();
  else renderWrap();
}

/* ---------- save sheet ---------- */

function openSheet(html) {
  sheetCard.innerHTML = html;
  sheet.classList.remove('hidden');
}

function closeSheet() {
  sheet.classList.add('hidden');
}
window.closeSheet = closeSheet;

function currentLetter() {
  const l = S.letter;
  if (!l.note.trim() && !l.to.trim()) return null;
  return { to: l.to.trim(), from: l.from.trim(), note: l.note.trim(), paper: l.paper };
}

function openSave() {
  if (!S.flowers.length) {
    toast('Pick some flowers first.');
    return;
  }
  const ink = inkOn(S.letter.paper);
  openSheet([
    '<div class="sheet-head"><h2>Send it, or keep it</h2><button class="x" type="button" onclick="closeSheet()" aria-label="Close">&times;</button></div>',
    '<div class="field"><label>Name of the bouquet</label><input id="nameInput" type="text" maxlength="40" value="' + escapeAttr(S.name || 'Bouquet') + '" placeholder="Bouquet" /></div>',
    '<div class="letter-card" id="letterCard" style="background:' + S.letter.paper + ';color:' + ink + '">',
    '  <h3>For ' + escapeHtml(S.letter.to || 'your person') + '</h3>',
    '  <div class="field"><label>Write a letter to your person</label><textarea id="noteInput" maxlength="600" placeholder="A few words for them...">' + escapeHtml(S.letter.note) + '</textarea></div>',
    '  <div class="field"><label>Their name</label><input id="toInput" type="text" maxlength="24" value="' + escapeAttr(S.letter.to) + '" placeholder="Mom" /></div>',
    '  <div class="field"><label>Your name</label><input id="fromInput" type="text" maxlength="24" value="' + escapeAttr(S.letter.from) + '" placeholder="Me" /></div>',
    '  <div class="field"><label>Letter paper</label><div class="sw-row" id="letterSwatches"></div></div>',
    '</div>',
    '<div class="letter-actions">',
    '  <button class="big" type="button" id="keepBtn">Keep in gallery</button>',
    '  <button class="big" type="button" id="shareBtn">Share</button>',
    '  <button class="quiet" type="button" id="linkBtn">Send as a link</button>',
    '  <button class="quiet" type="button" id="pictureBtn">Save picture</button>',
    '</div>',
    '<p class="hint">The letter is optional. The link carries the whole bouquet and the letter, so it needs no account.</p>',
  ].join(''));

  const noteEl = sheetCard.querySelector('#noteInput');
  const toEl = sheetCard.querySelector('#toInput');
  const fromEl = sheetCard.querySelector('#fromInput');
  const nameEl = sheetCard.querySelector('#nameInput');
  const letterCard = sheetCard.querySelector('#letterCard');
  const swatches = sheetCard.querySelector('#letterSwatches');

  const refreshLetterLook = () => {
    letterCard.style.background = S.letter.paper;
    letterCard.style.color = inkOn(S.letter.paper);
    sheetCard.querySelector('h3').textContent = 'For ' + (S.letter.to || 'your person');
  };
  const paintSwatches = () => {
    swatches.innerHTML = '';
    const list = ['#fdf6e8', '#f9e7e4', '#eaf0e2', '#e8eef7', '#f3ecf7', '#fbefd6'];
    for (const c of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sw-btn' + (S.letter.paper === c ? ' on' : '');
      b.style.background = c;
      b.addEventListener('click', () => { S.letter.paper = c; paintSwatches(); refreshLetterLook(); });
      swatches.appendChild(b);
    }
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'sw-btn sw-more';
    more.textContent = 'More';
    more.addEventListener('click', () => openColourBoard({
      title: 'Letter paper', value: S.letter.paper, swatches: list,
      onPick: (hex) => { S.letter.paper = hex; paintSwatches(); refreshLetterLook(); },
    }));
    swatches.appendChild(more);
  };
  paintSwatches();

  noteEl.addEventListener('input', () => { S.letter.note = noteEl.value; });
  toEl.addEventListener('input', () => { S.letter.to = toEl.value; refreshLetterLook(); });
  fromEl.addEventListener('input', () => { S.letter.from = fromEl.value; });
  nameEl.addEventListener('input', () => { S.name = nameEl.value; });

  sheetCard.querySelector('#keepBtn').addEventListener('click', () => {
    const id = saveCurrent(true);
    if (!id) return;
    closeSheet();
    toast('Saved to My bouquets.');
  });

  sheetCard.querySelector('#shareBtn').addEventListener('click', async () => {
    const id = saveCurrent(true);
    if (!id) return;
    const url = makeLink();
    const res = await shareOrCopy(url, 'A bouquet for you', S.letter.note || 'A bouquet from Florilla');
    if (res === 'copied') toast('Link copied. Send it to anyone.');
    else if (res === 'failed') toast('Could not share. Try Send as a link.');
    closeSheet();
  });

  sheetCard.querySelector('#linkBtn').addEventListener('click', async () => {
    const id = saveCurrent(true);
    if (!id) return;
    const url = makeLink();
    const ok = await shareOrCopy(url, 'A bouquet for you', 'A bouquet from Florilla');
    closeSheet();
    toast(ok === 'copied' ? 'Link copied. Send it to anyone.' : ok === 'shared' ? 'Shared.' : 'The link is ready: ' + url.length + ' characters.');
  });

  sheetCard.querySelector('#pictureBtn').addEventListener('click', () => savePicture());
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function escapeAttr(s) { return escapeHtml(s); }

function saveCurrent(fromBasket) {
  const item = {
    id: S.editingId || uid(),
    name: (S.name || 'Bouquet').slice(0, 40),
    date: Date.now(),
    count: S.flowers.length,
    flowers: S.flowers.map((f) => ({
      kind: f.kind, colour: f.colour, len: f.len, angle: f.angle, rad: f.rad, hgt: f.hgt,
    })),
    wrap: { ...S.wrap },
    bg: S.bg,
    tie: S.tie,
    orientation: S.orientation,
    letter: currentLetter(),
  };
  const editing = !!S.editingId;
  if (editing) {
    updateBouquet(item);
  } else {
    item.basketIds = S.flowers.map((f) => f.srcId).filter(Boolean);
    saveBouquet(item);
  }
  S.editingId = item.id;
  S.name = item.name;
  const used = basketFlowers().length;
  void used;
  void fromBasket;
  return item.id;
}

function makeLink() {
  const payload = packBouquet(bunch(), currentLetter());
  return bouquetLink(payload);
}

function savePicture() {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const date = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  drawPicture(c, bunch(), { bg: S.bg, date });
  const url = c.toDataURL('image/png');
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  openSheet([
    '<div class="sheet-head"><h2>Your picture</h2><button class="x" type="button" onclick="closeSheet()" aria-label="Close">&times;</button></div>',
    '<img class="img-preview" alt="The finished bouquet on a card" src="' + url + '" />',
    '<p class="hint">' + (isIOS
      ? 'Long-press the picture, then press Save Image.'
      : 'Press the button to save the picture to your downloads.') + '</p>',
    isIOS ? '' : '<a class="big wide" download="florilla-bouquet.png" href="' + url + '">Save the picture</a>',
    '<button class="quiet wide" type="button" onclick="closeSheet()">Back</button>',
  ].join(''));
}

/* ---------- toast ---------- */

let toastTimer = 0;
function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2200);
}

/* ---------- turning the bunch ---------- */

function bindStage() {
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const pointers = new Map();
  let pinchStart = 0;
  let zoomStart = 1;

  canvas.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);
    if (pointers.size === 1) {
      dragging = true; lastX = e.clientX; lastY = e.clientY;
    } else if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
      zoomStart = S.zoom;
      dragging = false;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchStart > 0) S.zoom = clamp(zoomStart * (d / pinchStart), 0.6, 2.2);
      needsPaint = true;
      return;
    }
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    S.yaw += dx * 0.012;
    S.orientation = clamp(S.orientation + dy * 0.004, -1.2, 1.2);
    needsPaint = true;
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) { dragging = false; pinchStart = 0; }
    if (pointers.size === 1) {
      const [a] = Array.from(pointers.values());
      lastX = a.x; lastY = a.y; dragging = true; pinchStart = 0;
    }
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
}

/* ---------- panel actions that live outside the tab ---------- */

panel.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  if (act === 'next4') { S.page = (S.page + 1) % Math.max(1, Math.ceil(S.flowers.length / 4)); renderPanel(); return; }
  if (act === 'clear') { pushUndo(); S.flowers = []; afterChange(); return; }
  if (act === 'leaves') { S.leaves = !S.leaves; needsPaint = true; renderPanel(); return; }
  if (act === 'thorns') { S.thorns = S.thorns ? 0 : 1; renderPanel(); return; }
  if (act === 'turn') { S.yaw += 0.7; needsPaint = true; return; }
  if (act === 'help') {
    const line = {
      prepare: 'Prepare: drag the round end of each stem to cut it to length.',
      arrange: 'Arrange: tap a loose stem, then tap a slot. Auto arrange makes a florist bunch.',
      shape: 'Shape: set each stem height, where the bunch is tied, and how it turns.',
      wrap: 'Wrap: choose the paper, the ribbon and the card colour.',
    };
    toast(line[S.tab]);
    return;
  }
  if (act === 'auto') { autoArrange(); return; }
  if (act === 'undo') {
    const prev = S.undo.pop();
    if (prev) {
      S.flowers = JSON.parse(prev);
      afterChange();
    }
    return;
  }
  if (act === 'clearall') { pushUndo(); S.flowers = []; S.selSlot = null; afterChange(); return; }
  if (act === 'remove') {
    if (S.selSlot == null) return;
    const f = S.flowers.find((x) => x.slot === S.selSlot);
    if (!f) return;
    pushUndo();
    S.flowers = S.flowers.filter((x) => x !== f);
    S.selSlot = null;
    afterChange();
  }
});

/* ---------- tabs ---------- */

for (const tab of document.querySelectorAll('.tab')) {
  tab.addEventListener('click', () => {
    for (const t of document.querySelectorAll('.tab')) t.classList.toggle('on', t === tab);
    S.tab = tab.dataset.tab;
    stageHint.textContent = S.tab === 'arrange' ? 'Drag to turn · pinch to zoom' : S.tab === 'prepare' ? 'Longer stems stand taller' : 'Drag to turn · pinch to zoom';
    renderPanel();
  });
}

document.getElementById('saveBtn').addEventListener('click', openSave);

sheet.addEventListener('pointerdown', (e) => { if (e.target === sheet) closeSheet(); });

/* ---------- start ---------- */

function startFromEdit(item) {
  S.editingId = item.id;
  S.name = item.name || 'Bouquet';
  S.flowers = item.flowers.map(fromSaved);
  S.wrap = { ...item.wrap };
  S.bg = item.bg || BG_SWATCHES[0];
  S.tie = item.tie || 0.45;
  S.orientation = item.orientation || 0;
  if (item.letter) S.letter = { ...S.letter, ...item.letter };
  titleEl.textContent = item.name || 'Your bouquet';
  if (S.flowers.every((f) => f.slot == null)) autoArrange();
}

function init() {
  resize();
  bindStage();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));

  if (editId) {
    const item = galleryItems().find((b) => b.id === editId);
    if (item) startFromEdit(item);
  }
  if (!S.flowers.length && !S.editingId) {
    S.flowers = basketFlowers().map(fromBasket);
    if (S.flowers.length) autoArrange();
  }

  afterChange();
  titleEl.textContent = S.name || 'Your bouquet';
  requestAnimationFrame(tick);

  window.__bouquet = {
    state: S,
    bunch,
    setTab: (t) => { S.tab = t; renderPanel(); },
    autoArrange,
    save: () => saveCurrent(true),
    picture: () => {
      const c = document.createElement('canvas');
      c.width = 1080; c.height = 1350;
      drawPicture(c, bunch(), { bg: S.bg, date: '14 December 2026' });
      return c.toDataURL('image/png');
    },
    link: () => makeLink(),
    payload: () => packBouquet(bunch(), currentLetter()),
    openSave,
  };
}

init();
