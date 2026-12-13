/* Florilla Web - controls.
   Desktop: WASD / arrows, mouse drag (or pointer lock), Shift, E.
   Phone: a D-pad, drag anywhere to look, double-tap forward to run. */

export class Input {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.on = handlers;
    this.keys = new Set();
    this.pad = { fwd: 0, back: 0, left: 0, right: 0 };
    this.look = { x: 0, y: 0 };
    this.run = false;
    this.enabled = false;
    this.locked = false;

    this.isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    document.body.classList.toggle('touch', this.isTouch);

    this.dragId = null;
    this.lastX = 0;
    this.lastY = 0;
    this.lastForward = 0;
    this.runLatch = false;

    this.bindKeys();
    this.bindLook();
    this.bindPad();
    this.bindButtons();
  }

  bindKeys() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (e.repeat) {
        if (this.isMoveKey(code)) e.preventDefault();
        return;
      }
      if (code === 'Escape' || code === 'KeyP') {
        this.on.pause && this.on.pause();
        return;
      }
      if (code === 'KeyE') {
        this.on.pick && this.on.pick();
        return;
      }
      if (code === 'KeyB') {
        this.on.basket && this.on.basket();
        return;
      }
      if (this.isMoveKey(code) || code === 'Space') e.preventDefault();
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.runLatch = false;
      this.pad = { fwd: 0, back: 0, left: 0, right: 0 };
      document.querySelectorAll('.dpad-btn.on').forEach((b) => b.classList.remove('on'));
    });
  }

  isMoveKey(code) {
    return code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD'
      || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight';
  }

  bindLook() {
    const c = this.canvas;

    c.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this.dragId !== null) return;
      this.dragId = e.pointerId;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.downX = e.clientX;
      this.downY = e.clientY;
      this.downT = performance.now();
      this.moved = 0;
      try { c.setPointerCapture && c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });

    c.addEventListener('pointermove', (e) => {
      const sens = e.pointerType === 'mouse' ? 0.0026 : 0.0042;
      if (this.locked) {
        this.look.x += e.movementX || 0;
        this.look.y += e.movementY || 0;
        this.lookScale = sens;
        return;
      }
      if (e.pointerId !== this.dragId) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.look.x += dx;
      this.look.y += dy;
      this.lookScale = sens;
      this.moved += Math.abs(dx) + Math.abs(dy);
    });

    /* a short touch that does not drag is a tap: it can pick a flower */
    c.addEventListener('pointerup', (e) => {
      if (e.pointerId !== this.dragId) return;
      const quick = performance.now() - (this.downT || 0) < 520;
      const still = (this.moved || 0) < 11;
      this.dragId = null;
      if (quick && still && this.on.tap) this.on.tap(e.clientX, e.clientY);
    });
    c.addEventListener('pointercancel', (e) => {
      if (e.pointerId === this.dragId) this.dragId = null;
    });

    /* pointer lock is a bonus on desktop, drag look always works */
    c.addEventListener('dblclick', () => {
      if (this.isTouch) return;
      if (document.pointerLockElement === c) document.exitPointerLock();
      else if (c.requestPointerLock) c.requestPointerLock();
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === c;
      c.classList.toggle('locked', this.locked);
      if (this.locked) this.dragId = null;
    });
  }

  bindPad() {
    const buttons = document.querySelectorAll('.dpad-btn');
    buttons.forEach((btn) => {
      const dir = btn.dataset.dir;
      const down = (e) => {
        e.preventDefault();
        this.pad[dir] = 1;
        btn.classList.add('on');
        if (dir === 'fwd') {
          const now = performance.now();
          if (now - this.lastForward < 340) this.runLatch = true;
          this.lastForward = now;
        }
        try { btn.setPointerCapture && btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      };
      const up = (e) => {
        e.preventDefault();
        this.pad[dir] = 0;
        btn.classList.remove('on');
        if (dir === 'fwd') this.runLatch = false;
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', (e) => {
        if (e.buttons === 0) return;
        this.pad[dir] = 0;
        btn.classList.remove('on');
      });
    });
  }

  bindButtons() {
    const pick = document.getElementById('pickBtn');
    if (pick) {
      pick.addEventListener('click', (e) => {
        e.preventDefault();
        this.on.pick && this.on.pick();
      });
    }
  }

  /* movement in local space: y forward, x right */
  get move() {
    let y = this.pad.fwd - this.pad.back;
    let x = this.pad.right - this.pad.left;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }

  get running() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.runLatch;
  }

  consumeLook() {
    const l = this.look;
    this.look = { x: 0, y: 0 };
    return l;
  }
}
