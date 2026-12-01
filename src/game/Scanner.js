// Aim-and-hold scanner. Targeting is an angular test against each organism's
// bounding sphere (or vertical capsule for tall things), which is cheap and
// forgiving at range.
import * as THREE from 'three';
import { clamp } from '../engine/math.js';

const _f = new THREE.Vector3(), _v = new THREE.Vector3();

export class Scanner {
  constructor(ctx, input) {
    this.ctx = ctx; this.input = input;
    this.target = null; this.aim = new THREE.Vector3(); this.progress = 0; this.done = null; this.result = null;
    this.screen = { x: 0, y: 0, r: 0, visible: false };
  }

  find() {
    const cam = this.ctx.camera, c = cam.position;
    cam.getWorldDirection(_f);
    const fh = Math.hypot(_f.x, _f.z);
    let best = null, bestScore = Infinity;
    for (const e of this.ctx.entities) {
      if (e.active === false) continue;
      const p = e.position, dx = p.x - c.x, dz = p.z - c.z, hd = Math.hypot(dx, dz);
      if (hd > e.range) continue;
      let py = p.y;
      if (e.height) py = clamp(c.y + (fh > 1e-3 ? (_f.y / fh) * hd : 0), p.y, p.y + e.height);
      const dy = py - c.y, dist = Math.hypot(hd, dy);
      if (dist > e.range || dist < 0.01) continue;
      const cos = (dx * _f.x + dy * _f.y + dz * _f.z) / dist;
      if (cos < 0.6) continue;
      const lim = Math.atan(e.radius / dist) + 0.018, ang = Math.acos(Math.min(cos, 1));
      if (ang > lim) continue;
      const score = ang / lim + dist * 0.004;
      if (score < bestScore) { bestScore = score; best = e; this.aim.set(p.x, py, p.z); this.dist = dist; }
    }
    return best;
  }

  tags(e) { return [...e.tags(), this.ctx.sky.state.tag]; }

  update(dt) {
    const { ctx, input } = this, active = ctx.started && !ctx.ui.codexOpen;
    const t = active ? this.find() : null;
    if (t !== this.target) { this.target = t; this.progress = 0; this.done = null; this.result = null; }
    const holding = active && (input.down('KeyE') || (input.mouseDown && (input.locked || !input.dragLook)));
    if (!holding) this.done = null;
    this.scanning = false;
    if (t && holding && this.done !== t) {
      this.scanning = true;
      this.progress += dt / 1.1;
      if (this.progress >= 1) {
        this.progress = 0; this.done = t;
        const res = ctx.codex.observe(t.species, this.tags(t));
        this.result = res.fresh.length ? 'new' : 'none';
        ctx.events.emit('scan', { entity: t, res });
      }
    } else if (!holding) this.progress = Math.max(this.progress - dt * 2, 0);

    const s = this.screen;
    s.visible = false;
    if (t) {
      _v.copy(this.aim).project(ctx.camera);
      if (_v.z < 1) {
        s.visible = true;
        s.x = (_v.x * 0.5 + 0.5) * window.innerWidth; s.y = (-_v.y * 0.5 + 0.5) * window.innerHeight;
        const f = window.innerHeight / (2 * Math.tan((ctx.camera.fov * Math.PI) / 360));
        s.r = clamp((t.radius / this.dist) * f, 18, window.innerHeight * 0.4);
      }
    }
  }
}
