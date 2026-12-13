/* Florilla Web - the basket. Saved in localStorage so a reload keeps it. */

const KEY = 'florilla-web-basket-v1';

export class Basket {
  constructor() {
    this.flowers = [];
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.flowers)) {
        this.flowers = parsed.flowers.filter(isFlower);
      }
    } catch (err) {
      this.flowers = [];
    }
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ v: 1, flowers: this.flowers }));
    } catch (err) {
      /* a full or blocked storage must not stop the walk */
    }
  }

  add(flower) {
    this.flowers.push(flower);
    this.save();
  }

  get count() {
    return this.flowers.length;
  }

  summary() {
    const map = new Map();
    for (const f of this.flowers) {
      const key = f.kind + '|' + f.colorName;
      const row = map.get(key);
      if (row) row.n++;
      else map.set(key, { kind: f.kind, colorName: f.colorName, colorHex: f.colorHex, n: 1 });
    }
    return Array.from(map.values()).sort((a, b) => b.n - a.n || a.kind.localeCompare(b.kind));
  }
}

/* The data piece two (the bouquet builder) will use. */
function isFlower(f) {
  return f && typeof f.kind === 'string' && typeof f.colorName === 'string';
}
