// Procedural three-legged locomotion.
//
// Every animal on Senn is triradial, so one rig drives all of them, from a
// knee-high grazer to a 50 m Colossus. Feet stay planted on the terrain; when
// the body has moved far enough from a foot's rest position that leg swings
// forward. Knees come from a two-bone IK solve. No keyframes anywhere.
import * as THREE from 'three';
import { TAU, damp, clamp } from './math.js';
import { setSegment } from './geo.js';

const V3 = THREE.Vector3;
const _hip = new V3(), _knee = new V3(), _dir = new V3(), _bend = new V3(), _home = new V3();

export class Tripod {
  constructor(o) {
    Object.assign(this, {
      bodyHeight: 1, hipRadius: 0.3, hipDrop: 0, stance: 0.6, upper: 0.6, lower: 0.7, thick: 0.08,
      stepLen: 0.4, stepTime: 0.3, stepHeight: 0.2, lead: 0.3, kneeOut: 0.6, foot: 0, geo: null,
      ground: () => 0, material: null, onStep: null,
    }, o);
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.pos = new V3(); this.vel = new V3();
    this.yaw = 0; this.crouch = 0; this.bob = 0;
    const th = this.thick, g = this.geo || {};
    // Limb geometry is unit-height along Y: joint a at -0.5, joint b at +0.5.
    const upperGeo = g.upper || new THREE.CylinderGeometry(th * 0.72, th, 1, 7);
    const lowerGeo = g.lower || new THREE.CylinderGeometry(th * 0.34, th * 0.72, 1, 7);
    const kneeGeo = g.knee || new THREE.SphereGeometry(th * 0.8, 8, 6);
    const footGeo = g.foot || (this.foot ? new THREE.SphereGeometry(this.foot, 10, 6).scale(1, 0.45, 1) : null);
    this.legs = [0, 1, 2].map(() => {
      const leg = {
        foot: new V3(), from: new V3(), to: new V3(), t: 1,
        upper: new THREE.Mesh(upperGeo, this.material), lower: new THREE.Mesh(lowerGeo, this.material),
        knee: new THREE.Mesh(kneeGeo, this.material), pad: footGeo ? new THREE.Mesh(footGeo, this.material) : null,
      };
      for (const m of [leg.upper, leg.lower, leg.knee, leg.pad]) if (m) { m.castShadow = true; this.group.add(m); }
      return leg;
    });
  }

  place(x, z) {
    this.pos.set(x, this.ground(x, z) + this.bodyHeight, z);
    this.vel.set(0, 0, 0);
    this.legs.forEach((l, i) => {
      const a = this.yaw + i * TAU / 3;
      l.foot.set(x + Math.cos(a) * this.stance, 0, z + Math.sin(a) * this.stance);
      l.foot.y = this.ground(l.foot.x, l.foot.z);
      l.t = 1;
    });
    this.update(0);
  }

  // Caller moves this.pos.x/z and sets this.vel; the rig does the rest.
  update(dt) {
    const speed = Math.hypot(this.vel.x, this.vel.z);
    let stepping = 0, worst = -1, worstErr = this.stepLen * this.stepLen;
    this.legs.forEach((l, i) => {
      if (l.t < 1) { stepping++; return; }
      const a = this.yaw + i * TAU / 3;
      _home.set(this.pos.x + Math.cos(a) * this.stance + this.vel.x * this.lead, 0, this.pos.z + Math.sin(a) * this.stance + this.vel.z * this.lead);
      const err = (l.foot.x - _home.x) ** 2 + (l.foot.z - _home.z) ** 2;
      if (err > worstErr) { worstErr = err; worst = i; }
    });
    // one leg at a time, unless something is being left badly behind
    if (worst >= 0 && (stepping === 0 || (stepping === 1 && worstErr > this.stepLen * this.stepLen * 6))) {
      const l = this.legs[worst], a = this.yaw + worst * TAU / 3, over = speed > 0.05 ? this.stepLen * 0.75 / speed : 0;
      l.from.copy(l.foot);
      l.to.set(this.pos.x + Math.cos(a) * this.stance + this.vel.x * (this.lead + over), 0, this.pos.z + Math.sin(a) * this.stance + this.vel.z * (this.lead + over));
      l.to.y = this.ground(l.to.x, l.to.z);
      l.t = 0;
    }
    let footY = 0;
    this.legs.forEach((l, i) => {
      if (l.t < 1) {
        l.t = Math.min(l.t + dt / this.stepTime, 1);
        const e = l.t * l.t * (3 - 2 * l.t);
        l.foot.lerpVectors(l.from, l.to, e);
        l.foot.y += Math.sin(Math.PI * l.t) * this.stepHeight;
        if (l.t >= 1 && this.onStep) this.onStep(l.foot, i);
      }
      footY += l.foot.y / 3;
    });

    const g = this.ground(this.pos.x, this.pos.z);
    const targetY = Math.max(footY, g) + this.bodyHeight * (1 - 0.6 * this.crouch) + this.bob;
    this.pos.y = dt > 0 ? damp(this.pos.y, targetY, 5, dt) : targetY;
    this.body.position.copy(this.pos);
    this.body.rotation.y = -this.yaw;

    const reach = this.upper + this.lower - 0.001;
    this.legs.forEach((l, i) => {
      const a = this.yaw + i * TAU / 3, ox = Math.cos(a), oz = Math.sin(a);
      _hip.set(this.pos.x + ox * this.hipRadius, this.pos.y - this.hipDrop, this.pos.z + oz * this.hipRadius);
      _dir.subVectors(l.foot, _hip);
      const d = clamp(_dir.length(), Math.abs(this.upper - this.lower) + 0.001, reach);
      _dir.normalize();
      const along = (this.upper * this.upper - this.lower * this.lower + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(this.upper * this.upper - along * along, 0));
      _bend.set(ox * this.kneeOut, 1, oz * this.kneeOut);
      _bend.addScaledVector(_dir, -_bend.dot(_dir)).normalize();
      _knee.copy(_hip).addScaledVector(_dir, along).addScaledVector(_bend, h);
      setSegment(l.upper, _hip, _knee);
      _home.copy(_hip).addScaledVector(_dir, d);       // reachable foot position
      setSegment(l.lower, _knee, _home);
      l.knee.position.copy(_knee);
      if (l.pad) { l.pad.position.copy(_home); l.pad.rotation.y = -a; }
    });
  }
}
