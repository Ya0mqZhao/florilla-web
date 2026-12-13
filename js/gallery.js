/* Florilla Web - My bouquets: every kept bouquet, newest first. */

import { drawScene, fitView } from './bouquet-art.js';

const KEY = 'florilla-web-gallery-v1';
const grid = document.getElementById('grid');
const emptyEl = document.getElementById('empty');
const countEl = document.getElementById('count');

function read() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    return d && Array.isArray(d.items) ? d.items : [];
  } catch (err) {
    return [];
  }
}

function write(items) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, items }));
  } catch (err) {
    /* a full or blocked storage must not stop the page */
  }
}

let toastTimer = 0;
function toast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 3200);
}

function when(ms) {
  try {
    return new Date(ms || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch (err) {
    return 'A bouquet';
  }
}

function drawShot(canvas, item) {
  const flowers = (item.flowers || []).filter((f) => f && f.kind);
  if (!flowers.length) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const r = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width || 220));
  const h = Math.max(1, Math.round(r.height || 275));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  drawScene(canvas.getContext('2d'), flowers, fitView(w, h, flowers, 1.1), dpr, { clean: true, wrap: item.wrap });
}

function card(item) {
  const link = 'bouquet.html?id=' + encodeURIComponent(item.id);
  const el = document.createElement('article');
  el.className = 'card';

  const shot = document.createElement('a');
  shot.className = 'shot';
  shot.href = link;
  shot.setAttribute('aria-label', 'Open this bouquet in the builder');
  const canvas = document.createElement('canvas');
  shot.appendChild(canvas);

  const meta = document.createElement('div');
  meta.className = 'meta';
  const whenEl = document.createElement('p');
  whenEl.className = 'when';
  whenEl.textContent = when(item.at);
  const many = document.createElement('p');
  many.className = 'many';
  const n = (item.flowers || []).length;
  many.textContent = n + (n === 1 ? ' flower' : ' flowers');
  meta.append(whenEl, many);

  const actions = document.createElement('div');
  actions.className = 'card-actions';
  const open = document.createElement('a');
  open.href = link;
  open.textContent = 'Open';
  const del = document.createElement('button');
  del.type = 'button';
  del.textContent = 'Delete';
  del.setAttribute('aria-label', 'Delete this bouquet');
  del.addEventListener('click', () => {
    if (!window.confirm('Delete this bouquet? This cannot be undone.')) return;
    write(read().filter((x) => x.id !== item.id));
    toast('Bouquet deleted.');
    render();
  });
  actions.append(open, del);

  el.append(shot, meta, actions);
  return { el, canvas, item };
}

function render() {
  const items = read().slice().sort((a, b) => (b.at || 0) - (a.at || 0));
  countEl.textContent = items.length + (items.length === 1 ? ' bouquet' : ' bouquets');
  grid.textContent = '';
  emptyEl.classList.toggle('hidden', items.length > 0);
  grid.classList.toggle('hidden', items.length === 0);

  const cards = items.map((item) => {
    const made = card(item);
    grid.appendChild(made.el);
    return made;
  });
  /* the pictures need the final size, so draw them after the layout */
  for (const made of cards) drawShot(made.canvas, made.item);
}

window.addEventListener('resize', () => {
  grid.querySelectorAll('canvas').forEach((c) => {
    const el = c.closest('.card');
    const i = [...grid.children].indexOf(el);
    const items = read().slice().sort((a, b) => (b.at || 0) - (a.at || 0));
    if (items[i]) drawShot(c, items[i]);
  });
});

render();
