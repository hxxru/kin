// Keyboard + mouse. Uses pointer lock when the browser grants it and falls
// back to drag-to-look when it does not (embedded frames, some touchpads).
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();   // edge-triggered, cleared each frame
    this.dx = 0; this.dy = 0;
    this.mouseDown = false; this.rightDown = false;
    this.locked = false;
    this.dragLook = false;
    this.enabled = false;

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab') e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseDown = false; });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mouseup', (e) => { if (e.button === 2) this.rightDown = false; });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 2) this.rightDown = true;
      if (e.button !== 0) return;
      this.mouseDown = true;
      if (this.enabled && !this.locked && !this.dragLook) this.lock();
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouseDown = false; });
    window.addEventListener('mousemove', (e) => {
      if (this.locked || (this.dragLook && this.mouseDown)) {
        this.dx += e.movementX || 0;
        this.dy += e.movementY || 0;
      }
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
    });
    document.addEventListener('pointerlockerror', () => { this.dragLook = true; });
  }

  lock() {
    if (this.locked) return;
    try {
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => { this.dragLook = true; });
    } catch { this.dragLook = true; }
  }

  unlock() { if (this.locked) document.exitPointerLock(); }

  down(code) { return this.keys.has(code); }
  hit(code) { return this.pressed.has(code); }

  endFrame() { this.pressed.clear(); this.dx = 0; this.dy = 0; }
}
