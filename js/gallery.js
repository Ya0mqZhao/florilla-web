/* Florilla Web - the gallery. Every kept bouquet, newest first, drawn from its
   own flowers. Tap a card to open it, edit it, share it, or delete it. */

import { galleryItems, deleteBouquet, updateBouquet, prettyDate } from './store.js';
import { drawBunch, drawCard, BG_SWATCHES, PAPERS } from './art.js';
import { KIND_MAP } from './flowers.js';
import { packBouquet, bouquetLink, copyText } from './link.js';

const grid = document.getElementById('grid');
const emptyEl = document.getElementById('empty');
const countEl = document.getElementById('gCount');
const sheet = document.getElementById('cardSheet');
const cardBody = document.getElementById('cardBody');
const toastEl = document.getElementById('toast');

const dpr = Math.min(2, window.devicePixelRatio || 1);

function bunchOf(item) {
  return {
    flowers: item.flowers,
    wrap: item.wrap,
    bg: item.bg,
    tie: item.tie || 0.45,
    orientation: item.orientation || 0,
    yaw: -0.3,
    zoom: 1,
  };
}

function paintThumb(canvasEl, item) {
  const w = canvasEl.clientWidth || 160;
  const h = canvasEl.clientHeight || 200;
  canvasEl.width = Math.round(w * dpr);
  canvasEl.height = Math.round(h * dpr);
  const c = canvasEl.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawCard(c, w, h, item.bg || '#f8f1e4');
  drawBunch(c, w, h, bunchOf(item));
}

function flowersOf(item) {
  const map = new Map();
  for (const f of item.flowers) {
    const key = f.kind + '|' + f.colour;
    const row = map.get(key);
    if (row) row.n++;
    else map.set(key, { kind: f.kind, colour: f.colour, n: 1 });
  }
  return Array.from(map.values()).sort((a, b) => b.n - a.n);
}

function render() {
  const items = galleryItems().sort((a, b) => b.date - a.date);
  countEl.textContent = items.length + (items.length === 1 ? ' kept' : ' kept');
  emptyEl.classList.toggle('hidden', items.length > 0);
  grid.innerHTML = '';

  for (const item of items) {
    const card = document.createElement('article');
    card.className = 'g-card';
    card.innerHTML = [
      '<canvas class="thumb" aria-label="' + escapeAttr(item.name) + '"></canvas>',
      '<div class="meta">',
      '  <h2>' + escapeHtml(item.name) + '</h2>',
      '  <p class="sub">' + prettyDate(item.date) + ' · ' + item.flowers.length + ' stems</p>',
      item.letter && item.letter.note ? '<p class="note">' + escapeHtml(item.letter.note) + '</p>' : '',
      '</div>',
      '<div class="sw-row"></div>',
    ].join('');

    const swRow = card.querySelector('.sw-row');
    for (const b of BG_SWATCHES.slice(0, 6)) {
      const s = document.createElement('button');
      s.type = 'button';
      s.className = 'sw' + (item.bg === b ? ' on' : '');
      s.style.background = b;
      s.setAttribute('aria-label', 'Card colour');
      s.addEventListener('click', (e) => {
        e.stopPropagation();
        item.bg = b;
        updateBouquet(item);
        paintThumb(card.querySelector('canvas'), item);
        for (const el of swRow.children) el.classList.remove('on');
        s.classList.add('on');
        toast('Card colour saved.');
      });
      swRow.appendChild(s);
    }

    card.addEventListener('click', () => openCard(item));
    grid.appendChild(card);
    const thumb = card.querySelector('canvas');
    requestAnimationFrame(() => paintThumb(thumb, item));
  }
}

function openCard(item) {
  cardBody.innerHTML = [
    '<div class="sheet-head"><div><h2>' + escapeHtml(item.name) + '</h2><span class="sub" style="font-size:12px;color:var(--ink-soft)">' + prettyDate(item.date) + '</span></div>',
    '<button class="x" type="button" id="closeCard" aria-label="Close">&times;</button></div>',
    '<canvas id="bigThumb" style="width:100%;aspect-ratio:4/5;border-radius:16px;display:block"></canvas>',
    item.letter && item.letter.note ? '<p class="hint" style="font-family:var(--serif);font-size:15px;color:#5f5346">"' + escapeHtml(item.letter.note) + '"</p>' : '',
    '<p class="panel-label">Flowers</p>',
    '<ul class="flower-lines">' + flowersOf(item).map((row) => '<li><span class="sw" style="background:' + row.colour + '"></span>' + (KIND_MAP[row.kind] ? KIND_MAP[row.kind].name : 'Flower') + ' <span class="n">× ' + row.n + '</span></li>').join('') + '</ul>',
    '<p class="panel-label">Paper and card</p>',
    '<p class="hint">' + paperName(item.wrap && item.wrap.paper) + ' · ribbon ' + (item.wrap && item.wrap.ribbon ? item.wrap.ribbon : 'none') + '</p>',
    '<div class="sheet-actions">',
    '  <a class="big" href="bouquet.html?id=' + item.id + '">Open and edit</a>',
    '  <button class="quiet" type="button" id="shareOne">Share link</button>',
    '  <button class="quiet delete" type="button" id="deleteOne">Delete</button>',
    '</div>',
    '<p class="hint">A bouquet you delete takes its flowers with it. They do not go back to the basket.</p>',
  ].join('');
  sheet.classList.remove('hidden');
  requestAnimationFrame(() => {
    const c = document.getElementById('bigThumb');
    if (c) paintThumb(c, item);
  });

  document.getElementById('closeCard').addEventListener('click', () => sheet.classList.add('hidden'));
  document.getElementById('deleteOne').addEventListener('click', () => {
    deleteBouquet(item.id);
    sheet.classList.add('hidden');
    render();
    toast('Bouquet deleted.');
  });
  document.getElementById('shareOne').addEventListener('click', async () => {
    const url = bouquetLink(packBouquet(bunchOf(item), item.letter));
    if (navigator.share) {
      try {
        await navigator.share({ title: item.name, text: 'A bouquet from Florilla', url });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    const ok = await copyText(url);
    toast(ok ? 'Link copied. Send it to anyone.' : 'Could not copy the link.');
  });
}

function paperName(hex) {
  const p = PAPERS.find((x) => x.hex === hex);
  if (!p) return hex ? 'Custom paper' : 'No paper';
  return p.id.charAt(0).toUpperCase() + p.id.slice(1) + ' paper';
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function escapeAttr(s) { return escapeHtml(s); }

let toastTimer = 0;
function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2000);
}

sheet.addEventListener('pointerdown', (e) => { if (e.target === sheet) sheet.classList.add('hidden'); });
window.addEventListener('resize', render);

render();
window.__gallery = { render };
