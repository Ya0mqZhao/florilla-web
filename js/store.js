/* Florilla Web - everything that is kept in the browser.
   The basket travels between pages, the gallery is the inventory, and a
   bouquet that is kept or given away takes its flowers out of the basket. */

export const BASKET_KEY = 'florilla-web-basket-v2';
export const GALLERY_KEY = 'florilla-web-gallery-v2';
export const DRAFT_KEY = 'florilla-web-draft-v2';

export function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const v = JSON.parse(raw);
    return v == null ? fallback : v;
  } catch (err) { return fallback; }
}

export function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (err) { return false; }
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ---------- basket ---------- */

export function basketFlowers() {
  const d = readJSON(BASKET_KEY, { flowers: [] });
  const list = Array.isArray(d.flowers) ? d.flowers : [];
  return list.filter((f) => f && typeof f.kind === 'string' && typeof f.colour === 'string');
}

export function addToBasket(flower) {
  const list = basketFlowers();
  list.push(flower);
  writeJSON(BASKET_KEY, { v: 2, flowers: list });
  return list.length;
}

export function basketCount() {
  return basketFlowers().length;
}

export function removeFromBasket(ids) {
  const drop = new Set(ids);
  const list = basketFlowers().filter((f) => !drop.has(f.id));
  writeJSON(BASKET_KEY, { v: 2, flowers: list });
  return list;
}

/* ---------- gallery ---------- */

export function galleryItems() {
  const list = readJSON(GALLERY_KEY, []);
  return Array.isArray(list) ? list.filter((b) => b && b.id && Array.isArray(b.flowers)) : [];
}

export function saveBouquet(item) {
  const list = galleryItems().filter((b) => b.id !== item.id);
  list.unshift(item);
  writeJSON(GALLERY_KEY, list);
  if (item.takeFromBasket !== false && Array.isArray(item.basketIds)) {
    removeFromBasket(item.basketIds);
  }
  return item.id;
}

export function updateBouquet(item) {
  const list = galleryItems().map((b) => (b.id === item.id ? item : b));
  writeJSON(GALLERY_KEY, list);
  return item.id;
}

export function deleteBouquet(id) {
  const list = galleryItems().filter((b) => b.id !== id);
  writeJSON(GALLERY_KEY, list);
  return list;
}

/* a short, human flower list for a card */
export function flowerSummary(flowers) {
  const map = new Map();
  for (const f of flowers) {
    const key = f.kind + '|' + f.colour;
    const row = map.get(key);
    if (row) row.n++;
    else map.set(key, { kind: f.kind, colour: f.colour, n: 1 });
  }
  return Array.from(map.values()).sort((a, b) => b.n - a.n);
}

export function prettyDate(ts) {
  const d = new Date(ts || Date.now());
  try {
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch (err) { return d.toDateString(); }
}
