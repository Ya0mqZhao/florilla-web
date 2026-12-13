/* Florilla Web - view.html: show a bouquet that came in the link itself. */

import { drawScene, fitView } from './bouquet-art.js';
import { decodeBouquet } from './share.js';

const canvas = document.getElementById('art');
const ctx = canvas.getContext('2d');
const bad = document.getElementById('bad');

let bouquet = decodeBouquet(location.hash.replace(/^#/, ''));

function paint() {
  if (!bouquet || !bouquet.flowers.length) {
    bad.classList.remove('hidden');
    canvas.style.visibility = 'hidden';
    return;
  }
  bad.classList.add('hidden');
  canvas.style.visibility = 'visible';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(window.innerWidth));
  const h = Math.max(1, Math.round(window.innerHeight));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  /* keep room at the bottom for the button, but paint the paper over the whole screen */
  const v = fitView(w, Math.max(220, h - 96), bouquet.flowers, 1.24);
  drawScene(ctx, bouquet.flowers, { ...v, h }, dpr, { clean: true, wrap: bouquet.wrap });
}

window.addEventListener('resize', paint);
window.addEventListener('hashchange', () => {
  bouquet = decodeBouquet(location.hash.replace(/^#/, ''));
  paint();
});

paint();
