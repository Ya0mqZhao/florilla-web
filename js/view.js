/* Florilla Web - the page behind a shared link.
   The bouquet and the letter travel in the # part of the link, so this page
   needs no server and no account. The letter opens first, then the bouquet. */

import { unpackBouquet } from './link.js';
import { drawBunch, drawCard } from './art.js';
import { inkOn, shade } from './colour.js';

const payload = location.hash ? location.hash.slice(1) : '';
const data = payload ? unpackBouquet(payload) : null;

const letterStage = document.getElementById('letterStage');
const artStage = document.getElementById('artStage');
const canvas = document.getElementById('art');
const ctx = canvas.getContext('2d');
const bad = document.getElementById('bad');
const forName = document.getElementById('forName');
const letterBody = document.getElementById('letterBody');
const letterFrom = document.getElementById('letterFrom');
const letterEl = document.getElementById('letter');
const readBtn = document.getElementById('readBtn');
const openBtn = document.getElementById('openBtn');

const dpr = Math.min(2, window.devicePixelRatio || 1);

function bunch() {
  return {
    flowers: data.flowers,
    wrap: data.wrap,
    bg: data.bg,
    tie: data.tie,
    orientation: data.orientation,
    yaw: -0.3,
    zoom: 1,
  };
}

function sizeCanvas() {
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawCard(ctx, w, h, data.bg || '#f4ecdd');
  drawBunch(ctx, w, h, bunch());
}

function showBouquet() {
  letterStage.classList.add('hidden');
  artStage.classList.remove('hidden');
  requestAnimationFrame(sizeCanvas);
}

function showLetter() {
  artStage.classList.add('hidden');
  letterStage.classList.remove('hidden');
  letterEl.style.animation = 'none';
  void letterEl.offsetWidth;
  letterEl.style.animation = '';
}

function open() {
  if (!data) {
    bad.classList.remove('hidden');
    document.getElementById('bad');
    return;
  }
  document.body.style.background = data.bg || '#f4ecdd';
  const letter = data.letter && (data.letter.note || data.letter.to);
  if (letter) {
    letterStage.classList.remove('hidden');
    forName.textContent = 'For ' + (data.letter.to || 'you');
    letterBody.textContent = data.letter.note || '';
    letterFrom.textContent = data.letter.from ? '— ' + data.letter.from : '';
    const paper = data.letter.paper || '#fdf6e8';
    letterEl.style.background = paper;
    letterEl.style.color = inkOn(paper);
    letterEl.style.boxShadow = '0 22px 50px rgba(60, 45, 32, 0.22), inset 0 0 0 1px ' + shade(paper, -0.08);
    openBtn.addEventListener('click', showBouquet);
    readBtn.addEventListener('click', showLetter);
    /* a gentle swipe up also moves on */
    let y0 = null;
    letterEl.addEventListener('pointerdown', (e) => { y0 = e.clientY; });
    letterEl.addEventListener('pointerup', (e) => {
      if (y0 != null && y0 - e.clientY > 55) showBouquet();
      y0 = null;
    });
  } else {
    readBtn.classList.add('hidden');
    showBouquet();
  }
  window.addEventListener('resize', () => {
    if (!artStage.classList.contains('hidden')) sizeCanvas();
  });
  window.__view = { showBouquet, showLetter, data };
}

open();
