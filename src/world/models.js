// Every model in the game, generated from code. Builders return geometry
// grouped by material slot; Flora.js and Fauna.js decide where things go and
// how they behave.
import * as THREE from 'three';
import { paint, flat, displace, merge, tube, setUV } from '../engine/geo.js';
import { TAU, lerp, clamp, smoothstep, mulberry32 } from '../engine/math.js';

const V3 = THREE.Vector3;
const v3 = (x, y, z) => new V3(x, y, z);
const UP = new V3(0, 1, 0), _q = new THREE.Quaternion();
const sph = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
// cone with its base at the origin, pointing along `dir`
const spike = (r, len, dir = UP, seg = 5) => {
  const g = new THREE.ConeGeometry(r, len, seg).translate(0, len / 2, 0);
  return g.applyQuaternion(_q.setFromUnitVectors(UP, dir.clone().normalize()));
};
const polar = (a, r, y = 0) => v3(Math.cos(a) * r, y, Math.sin(a) * r);
const lathe = (profile, seg) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0004), y)), seg);
// A limb built at real length L along Y, then normalised to unit height for the rig.
const unitY = (g, L) => g.scale(1, 1 / L, 1);

// ====================================================================== flora

// One lobe of a canopy shelf: near-black above (it absorbs almost everything
// the K-dwarf emits), gilled and teal below. uv carries (angle, radius).
export function shelfLobe(R, rng, seg = 14) {
  const g = new THREE.SphereGeometry(1, seg, Math.max(6, seg >> 2));
  const th = 0.3 + R * 0.05, droop = R * 0.16, ph = rng() * TAU, fine = seg > 20;
  setUV(g, (p) => [Math.atan2(p.z, p.x) / TAU + 0.5, Math.min(Math.hypot(p.x, p.z), 1)]);
  displace(g, (p) => {
    const r2 = p.x * p.x + p.z * p.z, a = Math.atan2(p.z, p.x);
    let ruffle = 1 + 0.07 * Math.sin(a * 5 + ph) + 0.04 * Math.sin(a * 11 + ph * 2);
    if (fine) ruffle += 0.022 * Math.sin(a * 24 + ph * 3) * r2;       // scalloped rim
    p.y = p.y * th - r2 * droop - (fine ? 0.5 * th * smoothstep(0.82, 1, Math.sqrt(r2)) : 0);   // drip edge
    p.x *= R * ruffle; p.z *= R * ruffle;
  });
  return paint(g, (p, n, c) => {
    const r = Math.min(Math.hypot(p.x, p.z) / R, 1), k = r * r;
    if (n.y > 0.05) c.setRGB(lerp(0.028, 0.085, k), lerp(0.013, 0.026, k), lerp(0.042, 0.105, k));
    else c.setRGB(0.07 + 0.09 * r, 0.30 + 0.18 * r, 0.26 + 0.16 * r);
  });
}

function podShape(p, R) {
  const a = Math.atan2(p.z, p.x);
  let s = p.y < 0 ? 1 - 0.5 * Math.pow(-p.y / R, 1.5) : 1;
  s *= 1 + 0.06 * Math.cos(3 * a);
  p.x *= s; p.z *= s; p.y *= p.y < 0 ? 1.45 : 0.9;
}

// A Spire. `hi` adds everything worth walking up to: buttress roots, growth
// rings, bracket shelves, branch struts, and pods that are visibly tiny
// Drifters. Both levels of detail consume `rng` identically so they overlap.
export function buildSpire(seed, hi) {
  const rng = mulberry32(seed), rd = mulberry32(seed + 7919);
  const H = 54 + rng() * 12, trunk = [], canopy = [], glow = [];
  const radius = (y) => 0.22 + 1.15 * (1 - y / H) + 2.3 * Math.exp(-y / 2.6);
  const rows = hi ? 60 : 16, pts = [];
  for (let k = 0; k <= rows; k++) { const y = H * Math.pow(k / rows, 1.7); pts.push([radius(y), y]); }
  const col = lathe(pts, hi ? 28 : 12), bph = rng() * TAU;
  const band = (y) => 0.5 + 0.5 * Math.sin(y * 1.9 + Math.sin(y * 0.3) * 2);
  displace(col, (p) => {       // three buttresses: the body plan shows even here
    const a = Math.atan2(p.z, p.x);
    let f = 1 + 0.42 * Math.cos(3 * a + bph) * Math.exp(-p.y / 7) + 0.04 * Math.sin(a * 7 + p.y * 0.4);
    if (hi) f += 0.05 * Math.pow(band(p.y), 6) + 0.012 * Math.sin(a * 14);   // raised silica rings, shallow flutes
    p.x *= f; p.z *= f;
  });
  const bark = (p, n, c) => {    // pale silica growth bands
    const k = band(p.y) ** 2, moss = Math.exp(-Math.max(p.y, 0) / 4);
    c.setRGB(lerp(0.075, 0.18, k) * (1 - moss * 0.5), lerp(0.06, 0.145, k) + moss * 0.035, lerp(0.07, 0.135, k) + moss * 0.025);
  };
  trunk.push(paint(col, bark));

  if (hi) {
    for (let k = 0; k < 6; k++) {      // roots: three along the buttresses, three between
      const main = k < 3, a = (TAU * (k % 3) - bph) / 3 + (main ? 0 : Math.PI / 3) + (rd() - 0.5) * 0.3;
      const L = main ? 9 + rd() * 3 : 5 + rd() * 2, w = main ? 0.75 : 0.4, side = (rd() - 0.5) * 2.5;
      const P = [polar(a, 1.7, main ? 2.6 : 1.3), polar(a, 3.2, main ? 1.1 : 0.6), polar(a, L * 0.55, 0.35), polar(a + side / L, L * 0.8, 0.12), polar(a + (side * 1.6) / L, L, -0.7)];
      trunk.push(paint(tube(P, (t) => w * (1 - t * 0.85), 7, 14), bark));
    }
    for (let k = 0; k < 9; k++) {      // bracket shelves spiralling up the lower trunk
      const y = 2.5 + k * 1.7 + rd(), a = k * 2.4 + rd(), R = 0.45 + rd() * 0.7, d = radius(y) * (1 + 0.42 * Math.cos(3 * a + bph) * Math.exp(-y / 7)) + R * 0.55;
      canopy.push(shelfLobe(R, rd, 16).translate(Math.cos(a) * d, y, Math.sin(a) * d));
    }
  }

  const levels = 4 + (rng() < 0.5 ? 1 : 0);
  for (let l = 0; l < levels; l++) {
    const f = l / (levels - 1), y = H * 0.40 + f * H * 0.56;
    const R = lerp(14, 5, f) * (0.85 + rng() * 0.3), twist = l * Math.PI / 3 + rng() * 0.4;
    for (let k = 0; k < 3; k++) {
      const a = twist + k * TAU / 3, Rl = R * 0.62;
      const cx = Math.cos(a) * R * 0.5, cz = Math.sin(a) * R * 0.5;
      canopy.push(shelfLobe(Rl, rng, hi ? 36 : 14).translate(cx, y, cz));
      if (hi) {                        // strut carrying the lobe
        const r0 = radius(y - 4);
        trunk.push(paint(tube([polar(a, r0 * 0.6, y - 4.5), polar(a, r0 + Rl * 0.15, y - 2.6), v3(cx * 0.8, y - 0.7, cz * 0.8), v3(cx, y - 0.2, cz)], (t) => 0.42 - 0.2 * t, 6, 8), bark));
      }
      for (let j = 0; j < 3; j++) {    // float pods: unreleased larvae
        const pa = rng() * TAU, pr = Rl * (0.3 + rng() * 0.45), R0 = 0.38 + rng() * 0.3;
        const px = cx + Math.cos(pa) * pr, pz = cz + Math.sin(pa) * pr, top = y - (pr / Rl) ** 2 * Rl * 0.16, py = top - 0.9;
        if (!hi) { glow.push(sph(R0, 6, 4).scale(1, 1.35, 1).translate(px, py, pz)); continue; }
        const bag = sph(R0, 10, 8); displace(bag, (p) => podShape(p, R0));
        glow.push(bag.translate(px, py - 0.25, pz));
        const cap = new THREE.SphereGeometry(R0 * 1.03, 10, 3, 0, TAU, 0, Math.PI * 0.38); displace(cap, (p) => podShape(p, R0 * 1.03));
        trunk.push(flat(cap.translate(px, py - 0.25, pz), 0.05, 0.022, 0.07));
        trunk.push(flat(tube([v3(px, top - 0.05, pz), v3(px + 0.05, py + 0.4, pz), v3(px, py - 0.25 + R0 * 0.8, pz)], () => 0.05, 4, 4), 0.07, 0.06, 0.07));
        for (let q = 0; q < 3; q++) {  // budding tendrils
          const ta = q * TAU / 3 + pa;
          trunk.push(flat(spike(0.03, R0 * 1.1, v3(Math.cos(ta) * 0.25, -1, Math.sin(ta) * 0.25), 4).translate(px + Math.cos(ta) * R0 * 0.25, py - 0.25 - R0 * 1.3, pz + Math.sin(ta) * R0 * 0.25), 0.4, 0.26, 0.2));
        }
      }
      for (let j = 0; j < 2; j++) {    // hanging air-roots
        const la = a + (rng() - 0.5) * 1.6, len = 5 + rng() * 10;
        const lx = cx + Math.cos(la) * Rl * 0.93, lz = cz + Math.sin(la) * Rl * 0.93, ly = y - Rl * 0.15;
        if (!hi) { trunk.push(flat(new THREE.CylinderGeometry(0.06, 0.02, len, 3, 1, true).translate(lx, ly - len / 2, lz), 0.05, 0.075, 0.065)); continue; }
        const sw = 0.25 + rd() * 0.3, sa = rd() * TAU;
        trunk.push(flat(tube([v3(lx, ly, lz), v3(lx + Math.cos(sa) * sw, ly - len * 0.35, lz + Math.sin(sa) * sw), v3(lx - Math.cos(sa) * sw, ly - len * 0.7, lz - Math.sin(sa) * sw), v3(lx, ly - len, lz)], (t) => 0.065 - 0.045 * t, 5, 12), 0.05, 0.075, 0.065));
        for (let q = 1; q <= 3; q++) trunk.push(flat(sph(0.1, 6, 5).translate(lx + (rd() - 0.5) * sw, ly - len * (0.2 + q * 0.22), lz + (rd() - 0.5) * sw), 0.07, 0.13, 0.11));
      }
    }
  }
  return { trunk: merge(trunk), canopy: merge(canopy), glow: merge(glow), H };
}

// Understory blade plant. uv = (across, along) for the leaf shader.
export function buildFrond() {
  const blades = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.PlaneGeometry(0.5, 1, 2, 6).translate(0, 0.5, 0);
    displace(g, (p) => {
      const t = p.y, w = Math.sin(Math.min(t * 1.15 + 0.12, 1) * Math.PI) * 0.9 + 0.1, bend = t * 1.3;
      p.x *= w;
      const fold = Math.abs(p.x) * 0.45;
      p.y = Math.sin(bend) * 1.05 + fold * 0.5;
      p.z = (1 - Math.cos(bend)) * 1.05 + 0.04 - Math.sin(p.x * 22) * 0.012 * t;     // rippled margin
    });
    paint(g, (p, n, c) => { const t = clamp(p.z * 0.9 + p.y * 0.35, 0, 1); c.setRGB(0.3 + t, 0.3 + t, 0.3 + t); });
    blades.push(g.rotateY(k * TAU / 3 + 0.3));
  }
  return merge(blades);
}

// Fiddlehead: a stalk that ends in a tight coil lined with pinnae.
export function buildCoil() {
  const P = [v3(0, 0, 0), v3(0.03, 0.5, 0), v3(-0.02, 1.0, 0)];
  for (let i = 0; i <= 22; i++) {
    const t = i / 22, a = -Math.PI / 2 + t * TAU * 2.1, r = 0.3 * Math.pow(1 - t, 1.3) + 0.02;
    P.push(v3(0.3 + Math.cos(a + Math.PI) * r, 1.3 + Math.sin(a + Math.PI) * r * -1 + 0.0, 0));
  }
  const parts = [paint(tube(P, (t) => 0.04 - 0.028 * t, 5, 30), (p, n, c) => { const k = clamp(p.y / 1.5, 0, 1); c.setRGB(0.35 + k * 0.8, 0.35 + k * 0.8, 0.35 + k * 0.8); })];
  const curve = new THREE.CatmullRomCurve3(P), q = new V3(), tan = new V3();
  for (let i = 0; i < 16; i++) {       // pinnae, alternating sides
    const t = 0.22 + (i / 16) * 0.72; curve.getPointAt(t, q); curve.getTangentAt(t, tan);
    const len = 0.22 * (1 - t) + 0.04, side = i % 2 ? 1 : -1;
    const leaf = new THREE.PlaneGeometry(len * 0.45, len, 1, 1).translate(0, len / 2, 0);
    displace(leaf, (p) => { p.x *= 1 - (p.y / len) ** 2 * 0.9; p.z = (p.y / len) ** 2 * len * 0.3; });
    leaf.applyQuaternion(_q.setFromUnitVectors(UP, v3(-tan.y * 0.6, tan.x * 0.6, side).normalize())).translate(q.x, q.y, q.z);
    parts.push(paint(leaf, (p, n, c) => c.setRGB(1.1, 1.1, 1.1)));
  }
  return merge(parts);
}

// Three scalloped trumpets on one foot.
export function buildTrumpets() {
  const parts = [];
  [0.55, 0.85, 1.15].forEach((h, k) => {
    const pr = [];
    for (let i = 0; i <= 9; i++) { const t = i / 9; pr.push([0.02 + 0.012 * Math.sin(t * 9) + 0.2 * Math.pow(t, 5), t * h]); }
    const g = lathe(pr, 12);
    displace(g, (p) => { const t = p.y / h, a = Math.atan2(p.z, p.x), f = 1 + 0.16 * Math.cos(a * 6) * Math.pow(t, 6); p.x *= f; p.z *= f; p.x += t * t * 0.18; });
    paint(g, (p, n, c) => { const t = Math.pow(clamp(p.y / h, 0, 1), 4); c.setRGB(0.3 + t * 1.3, 0.3 + t * 1.3, 0.3 + t * 1.3); });
    parts.push(g.rotateY(k * TAU / 3));
  });
  return merge(parts);
}

// Lantern: three seamed lobes on collared stalks, over a mat of rhizomorphs.
// Bulb vertex colours are brightness: the light leaks hardest through the seams.
export function buildLantern(rng) {
  const stalk = [], bulb = [], pale = [0.34, 0.32, 0.27];
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3, top = v3(Math.cos(a) * 0.3, 0.72, Math.sin(a) * 0.3);
    stalk.push(flat(tube([v3(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05), v3(Math.cos(a) * 0.1, 0.35, Math.sin(a) * 0.1), v3(Math.cos(a) * 0.24, 0.6, Math.sin(a) * 0.24), top], (t) => 0.05 - 0.026 * t + 0.008 * Math.sin(t * 25), 7, 12), ...pale));
    stalk.push(flat(new THREE.TorusGeometry(0.05, 0.016, 5, 12).rotateX(Math.PI / 2).translate(top.x, top.y + 0.01, top.z), 0.2, 0.19, 0.17));
    const b = sph(0.2, 18, 12);
    displace(b, (p) => {
      const an = Math.atan2(p.z, p.x), seam = Math.pow(Math.abs(Math.cos(1.5 * an)), 12), up = p.y / 0.2;
      const f = (1 + 0.12 * Math.cos(3 * an)) * (1 - 0.1 * seam);
      p.x *= f; p.z *= f; p.y = p.y * 1.3 + (up > 0.8 ? (up - 0.8) * 0.18 : 0);      // nipple
    });
    paint(b, (p, n, c) => { const s = 0.42 + 0.95 * Math.pow(Math.abs(Math.cos(1.5 * Math.atan2(p.z, p.x))), 10); c.setRGB(s, s, s); });
    bulb.push(b.rotateY(-a).translate(top.x, top.y + 0.24, top.z));
    // a bud on a side branch
    const ba = a + 1.0, bp = v3(Math.cos(ba) * 0.2, 0.34, Math.sin(ba) * 0.2);
    stalk.push(flat(tube([v3(Math.cos(a) * 0.1, 0.2, Math.sin(a) * 0.1), v3(Math.cos(ba) * 0.14, 0.28, Math.sin(ba) * 0.14), bp], () => 0.012, 4, 4), ...pale));
    bulb.push(paint(sph(0.045, 8, 6).translate(bp.x, bp.y + 0.03, bp.z), (p, n, c) => c.setRGB(0.6, 0.6, 0.6)));
  }
  stalk.push(flat(sph(0.3, 12, 6).scale(1, 0.22, 1), 0.2, 0.19, 0.17));
  for (let k = 0; k < 9; k++) {        // rhizomorphs spreading into the litter
    const a = k * TAU / 9 + rng() * 0.4, L = 0.5 + rng() * 0.8, w = (rng() - 0.5) * 0.5;
    stalk.push(flat(tube([polar(a, 0.15, 0.04), polar(a + w * 0.4, L * 0.5, 0.035), polar(a + w, L, 0.0)], (t) => 0.03 - 0.022 * t, 4, 6), ...pale));
  }
  return { stalk: merge(stalk), bulb: merge(bulb) };
}

// Sunbowl: ribbed parabolic mirror, a focus organ ringed with anthers, and a
// rosette at the foot.
export function buildSunbowl() {
  const pr = [];
  for (let k = 0; k <= 14; k++) { const r = 0.03 + 0.72 * k / 14; pr.push([r, r * r * 0.85]); }
  const dish = lathe(pr, 36);
  displace(dish, (p) => {
    const a = Math.atan2(p.z, p.x), r = Math.hypot(p.x, p.z) / 0.75;
    p.y += 0.035 * Math.cos(a * 12) * r * r + 0.05 * Math.pow(Math.abs(Math.cos(a * 6)), 8) * r ** 4;   // ribs, pointed rim
  });
  paint(dish, (p, n, c) => {
    const r = Math.hypot(p.x, p.z) / 0.75, rib = Math.pow(Math.abs(Math.sin(Math.atan2(p.z, p.x) * 6)), 10);
    c.setRGB(lerp(1.0, 0.75, r * r) - rib * 0.3, lerp(0.82, 0.3, r * r) - rib * 0.2, lerp(0.5, 0.32, r * r) - rib * 0.1);
  });
  const parts = [dish, flat(sph(0.07, 10, 8).scale(1, 1.3, 1).translate(0, 0.29, 0), 0.25, 0.05, 0.04), flat(new THREE.CylinderGeometry(0.012, 0.016, 0.29, 5).translate(0, 0.145, 0), 0.2, 0.05, 0.04)];
  for (let k = 0; k < 9; k++) {        // anthers standing in the warm spot
    const a = k * TAU / 9;
    parts.push(flat(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 3).translate(0, 0.1, 0).rotateZ(-0.35).rotateY(a).translate(0, 0.02, 0), 0.5, 0.2, 0.1));
    parts.push(flat(sph(0.016, 5, 4).translate(Math.cos(-a) * 0.07 * 1, 0.21, Math.sin(-a) * 0.07), 1.0, 0.75, 0.25));
  }
  const stalk = [tube([v3(0, 0, 0), v3(0.04, 0.4, 0.02), v3(-0.03, 0.85, -0.02), v3(0, 1.2, 0)], (t) => 0.06 - 0.03 * t + 0.012 * Math.pow(Math.sin(t * Math.PI * 3), 8), 7, 16)];
  for (let k = 0; k < 3; k++) {
    const leaf = new THREE.PlaneGeometry(0.22, 0.6, 2, 5).translate(0, 0.3, 0);
    displace(leaf, (p) => { const t = p.y / 0.6; p.x *= Math.sin(Math.min(t + 0.1, 1) * Math.PI); p.z = t * t * 0.3 + Math.abs(p.x) * 0.3; p.y *= 0.6; });
    stalk.push(leaf.rotateX(0.9).rotateY(k * TAU / 3));
  }
  return { dish: merge(parts), stalk: merge(stalk) };
}

// Rootling: a settled Drifter turning into a tree. The bladder, its dark cap
// and its tendrils are all still there if you look.
export function buildRootling(rng) {
  const stalk = [], canopy = [];
  stalk.push(flat(tube([v3(0, 0, 0), v3(0.1, 1.2, 0.03), v3(-0.06, 2.6, -0.04), v3(0.08, 4, 0)], (t) => 0.15 - 0.1 * t + 0.02 * Math.pow(Math.sin(t * Math.PI * 5), 10), 8, 30), 0.11, 0.09, 0.1));
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3;
    canopy.push(shelfLobe(0.95, rng, 28).translate(Math.cos(a) * 0.75, 3.05, Math.sin(a) * 0.75));
    stalk.push(flat(tube([v3(0, 2.6, 0), polar(a, 0.4, 2.85), polar(a, 0.75, 3.0)], () => 0.035, 4, 4), 0.11, 0.09, 0.1));
    // the tendrils that screwed it into the soil, now roots
    const sp = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14, th = a + t * 7; sp.push(v3(Math.cos(a) * (0.12 + t * 0.55) + Math.cos(th) * 0.07, 0.35 - t * 0.55, Math.sin(a) * (0.12 + t * 0.55) + Math.sin(th) * 0.07)); }
    stalk.push(flat(tube(sp, (t) => 0.045 - 0.03 * t, 5, 28), 0.42, 0.28, 0.2));
  }
  const bag = sph(0.55, 22, 14);
  displace(bag, (p) => {
    const a = Math.atan2(p.z, p.x), w = 1 + 0.12 * Math.sin(a * 9 + p.y * 7) + 0.06 * Math.cos(3 * a) + 0.04 * Math.sin(a * 23);
    p.x *= w; p.z *= w; p.y = p.y * 0.5 - 0.1 * Math.abs(Math.sin(a * 4.5)) * (p.y > 0 ? 1 : 0);
  });
  stalk.push(paint(bag.translate(0.12, 4.12, 0), (p, n, c) => { if (n.y > 0.4) c.setRGB(0.07, 0.03, 0.09); else c.setRGB(0.5, 0.26, 0.15); }));
  for (let k = 0; k < 6; k++) {        // dead feeding tendrils
    const a = k * TAU / 6 + 0.5, L = 1.1 + rng() * 0.9;
    stalk.push(flat(tube([v3(0.12 + Math.cos(a) * 0.38, 4.0, Math.sin(a) * 0.38), v3(0.12 + Math.cos(a) * 0.5, 4.0 - L * 0.5, Math.sin(a) * 0.5), v3(0.12 + Math.cos(a + 0.4) * 0.42, 4.0 - L, Math.sin(a + 0.4) * 0.42)], (t) => 0.022 - 0.016 * t, 4, 8), 0.45, 0.3, 0.22));
  }
  return { stalk: merge(stalk), canopy: merge(canopy) };
}

export function buildRock(noise) {
  const g = new THREE.SphereGeometry(1, 18, 12);
  displace(g, (p) => {
    const f = 1 + 0.32 * noise.noise(p.x * 1.3 + p.y, p.z * 1.3 - p.y) + 0.1 * noise.noise(p.x * 4 + 3, p.z * 4 + p.y * 4) + 0.035 * noise.noise(p.x * 11, p.y * 11 + p.z * 11);
    p.multiplyScalar(f); p.y *= 0.62;
  });
  return g;
}

// ====================================================================== fauna

function drifterShape(p) {
  const a = Math.atan2(p.z, p.x);
  let s = p.y < 0 ? 1 - 0.5 * Math.pow(-p.y, 1.5) : 1;
  s *= 1 + 0.055 * Math.cos(3 * a) + 0.012 * Math.cos(9 * a);
  p.x *= s; p.z *= s; p.y *= p.y < 0 ? 1.3 : 0.82;
}

export function buildDrifter(rng) {
  const bladder = displace(new THREE.SphereGeometry(1, 42, 26), drifterShape);
  // dorsal cap of photosynthetic skin, the same pigment as a Spire shelf
  const cap = displace(new THREE.SphereGeometry(1.012, 42, 10, 0, TAU, 0, Math.PI * 0.4), drifterShape);
  const dark = [cap];
  for (let k = 0; k < 3; k++) {        // three ribs running pole to collar
    const a = k * TAU / 3, P = [];
    for (let i = 0; i <= 10; i++) { const th = 0.38 * Math.PI + (i / 10) * 0.56 * Math.PI, q = v3(Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)); drifterShape(q); P.push(q.multiplyScalar(1.012)); }
    dark.push(tube(P, (t) => 0.035 - 0.015 * t, 5, 20));
  }
  // frilled collar
  const fr = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; fr.push([0.5 - 0.1 * t + 0.16 * t * t, -t * 0.42]); }
  const frill = lathe(fr.reverse(), 36);
  displace(frill, (p) => { const t = -p.y / 0.42, a = Math.atan2(p.z, p.x), f = 1 + t * t * (0.16 * Math.sin(a * 9) + 0.06 * Math.sin(a * 27)); p.x *= f; p.z *= f; });
  dark.push(frill.translate(0, -1.14, 0), new THREE.TorusGeometry(0.5, 0.06, 6, 30).rotateX(Math.PI / 2).translate(0, -1.14, 0));

  const tendrils = [], organ = [sph(0.24, 14, 10).translate(0, -0.25, 0)];
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3;
    organ.push(sph(0.1, 10, 8).translate(Math.cos(a) * 0.3, -0.5, Math.sin(a) * 0.3));               // gas glands
    organ.push(tube([v3(0, -0.3, 0), polar(a, 0.2, -0.45), polar(a, 0.3, -0.5)], () => 0.02, 4, 4));
    for (let j = 0; j < 3; j++) {      // feeding tendrils, beaded with sieve combs
      const ta = a + (j - 1) * 0.32, len = 3.2 + rng() * 3.2, x = Math.cos(ta) * 0.45, z = Math.sin(ta) * 0.45;
      tendrils.push(new THREE.CylinderGeometry(0.03, 0.005, len, 4, 14).translate(x, -1.3 - len / 2, z));
      for (let b = 1; b < len / 0.45; b++) {
        const y = -1.3 - b * 0.45, r = 0.03 * (1 - (b * 0.45) / len) + 0.014;
        tendrils.push(sph(r, 4, 3).translate(x, y, z));
        if (b % 2) tendrils.push(new THREE.CylinderGeometry(0.002, 0.004, 0.2, 3).rotateZ(Math.PI / 2).rotateY(ta + b).translate(x, y, z));
      }
    }
    // anchor tendril: short, thick, with the corkscrew that will root it
    const aa = a + Math.PI / 3, P = [];
    for (let i = 0; i <= 26; i++) { const t = i / 26, th = t * 16, r = t > 0.55 ? 0.1 * (1 - (t - 0.55) / 0.45) + 0.02 : 0; P.push(v3(Math.cos(aa) * 0.4 + Math.cos(th) * r, -1.2 - t * 2.4, Math.sin(aa) * 0.4 + Math.sin(th) * r)); }
    tendrils.push(tube(P, (t) => 0.05 - 0.035 * t, 4, 40));
  }
  for (let k = 0; k < 18; k++) {       // nerve ring: sense organs round the equator
    const a = k * TAU / 18, q = v3(Math.cos(a) * 0.985, -0.18, Math.sin(a) * 0.985); drifterShape(q);
    organ.push(sph(0.035, 6, 5).translate(q.x * 1.01, q.y, q.z * 1.01));
  }
  return { bladder, dark: merge(dark), tendrils: merge(tendrils), organ: merge(organ) };
}

// Eye cluster: one main lens and satellites, facing outward along angle a.
function eyes(list, rims, a, R, y, s) {
  const o = polar(a, R, y), side = polar(a + Math.PI / 2, 1, 0);
  list.push(sph(s, 10, 8).translate(o.x, o.y, o.z));
  [[1.5, 0.5, 0.42], [-1.5, 0.5, 0.42], [0.9, -1.1, 0.34], [-0.9, -1.1, 0.34]].forEach(([dx, dy, k]) => list.push(sph(s * k, 6, 5).translate(o.x + side.x * dx * s, o.y + dy * s, o.z + side.z * dx * s)));
  if (rims) rims.push(new THREE.TorusGeometry(s * 1.15, s * 0.3, 5, 14).applyQuaternion(_q.setFromUnitVectors(v3(0, 0, 1), polar(a, 1, 0))).translate(o.x, o.y, o.z));
}

// Jointed limb segment built at true length: a lathe profile [t, r] from joint
// a (t=0) to joint b (t=1), with optional spines along one side.
function limbSeg(L, profile, radial, spines = [], flute = 0) {
  const g = lathe(profile.map(([t, r]) => [r, (t - 0.5) * L]), radial);
  if (flute) displace(g, (p) => { const f = 1 + flute * Math.cos(Math.atan2(p.z, p.x) * 9); p.x *= f; p.z *= f; });
  const parts = [g];
  for (const [t, len, r, lean] of spines) {
    const rr = profile.reduce((best, pr) => (Math.abs(pr[0] - t) < Math.abs(best[0] - t) ? pr : best))[1];
    parts.push(spike(r, len, v3(1, lean, 0)).translate(rr * 0.7, (t - 0.5) * L, 0));
  }
  return unitY(merge(parts), L);
}

export function buildTrivet() {
  const R = 0.42, shell = sph(R, 44, 28);
  displace(shell, (p) => {
    const a = Math.atan2(p.z, p.x), up = p.y / R, f = (1 + 0.16 * Math.cos(3 * a)) * (up > 0 ? 1 + 0.022 * Math.sin(up * 34) : 1 + 0.06 * Math.exp(-up * up * 60));
    p.x *= f; p.z *= f; p.y *= up > 0 ? 0.62 : 0.4;
  });
  paint(shell, (p, n, c) => {
    if (n.y < -0.15) return c.setRGB(0.36, 0.30, 0.25);
    const k = 0.5 + 0.5 * Math.sin((p.y / (R * 0.62)) * 34), stripe = Math.pow(Math.abs(Math.cos(1.5 * Math.atan2(p.z, p.x))), 14);
    c.setRGB(lerp(0.11, 0.2, k) + stripe * 0.12, lerp(0.09, 0.16, k) + stripe * 0.1, lerp(0.16, 0.27, k) + stripe * 0.06);
  });
  const hull = [shell], eye = [];
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 + Math.PI / 3, rims = [];
    eyes(eye, rims, a, 0.37, 0.05, 0.046);       // an eye cluster between each pair of legs: it has no front
    rims.forEach((r) => hull.push(flat(r, 0.05, 0.04, 0.06)));
    const ha = k * TAU / 3, sock = sph(0.085, 10, 8).scale(1, 0.8, 1).translate(Math.cos(ha) * 0.3, -0.06, Math.sin(ha) * 0.3);   // hip sockets
    hull.push(flat(sock, 0.17, 0.14, 0.15));
    for (let j = 0; j < 4; j++) {                // rim bristles
      const ba = a + (j - 1.5) * 0.22;
      hull.push(flat(spike(0.006, 0.12, polar(ba, 1, 0.25), 3).translate(Math.cos(ba) * 0.44, -0.02, Math.sin(ba) * 0.44), 0.4, 0.35, 0.3));
    }
  }
  hull.push(flat(lathe([[0.16, -0.14], [0.11, -0.2], [0.05, -0.24]], 14), 0.3, 0.24, 0.2));   // mouth cone
  // dorsal lobes: leaf-like, packed with Spire pigment
  const sail = [];
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 + Math.PI / 3, L = 0.52, g = new THREE.PlaneGeometry(L, 0.36, 8, 6).rotateX(-Math.PI / 2).translate(L / 2, 0, 0);
    setUV(g, (p) => [p.z / 0.36 + 0.5, p.x / L]);
    displace(g, (p) => { const t = p.x / L, w = Math.sin(Math.min(t * 1.05 + 0.1, 1) * Math.PI); p.z *= w; p.y = 0.12 * t * t - Math.abs(p.z) * 0.35 + Math.sin(p.z * 40) * 0.004; });
    sail.push(g.rotateZ(0.55).translate(0.1, 0.24, 0).rotateY(-a));
  }
  // rasping proboscis, unit length along -Y
  const pp = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; pp.push([0.034 - 0.014 * t + 0.004 * Math.sin(t * 40) + (t > 0.85 ? (t - 0.85) * 0.2 : 0), -t]); }
  const probe = lathe(pp.reverse(), 8);
  const th = 0.055;
  const toes = [sph(0.035, 8, 6).scale(1, 0.6, 1)];
  for (let j = -1; j <= 1; j++) toes.push(spike(0.016, 0.1, v3(Math.cos(j * 0.8), -0.12, Math.sin(j * 0.8))).translate(0.01, 0.005, 0));
  return {
    shell: merge(hull), eyes: merge(eye), sail: merge(sail), probe,
    upper: limbSeg(0.48, [[0, 0.02], [0.04, th * 1.25], [0.14, th * 1.3], [0.35, th * 0.85], [0.75, th * 0.7], [0.93, th * 0.95], [1, th * 0.5]], 10, [[0.82, 0.07, 0.012, 0.6], [0.9, 0.05, 0.01, 0.3]]),
    lower: limbSeg(0.56, [[0, th * 0.5], [0.06, th * 0.9], [0.2, th * 0.6], [0.7, th * 0.4], [0.9, th * 0.5], [1, th * 0.3]], 10, [[0.3, 0.05, 0.008, -0.5], [0.5, 0.04, 0.007, -0.5]]),
    knee: merge([sph(th * 0.9, 10, 8), sph(th * 0.7, 8, 6).scale(1.3, 0.5, 1.3).translate(0, th * 0.6, 0)]),
    foot: merge(toes),
  };
}

export function buildLurcher() {
  const R = 0.42, body = sph(R, 40, 32);
  displace(body, (p) => {
    const a = Math.atan2(p.z, p.x), up = p.y / R;
    const f = (1 + 0.14 * Math.cos(3 * a)) * (up < 0 ? (1 + 0.5 * up) * (1 + 0.05 * Math.sin(up * 26)) : 1);
    p.x *= f; p.z *= f; p.y *= up < 0 ? 2.4 : 0.8;
  });
  paint(body, (p, n, c) => { const k = Math.pow(0.5 + 0.5 * Math.sin(p.y * 22 + Math.atan2(p.z, p.x) * 3), 4); c.setRGB(lerp(0.035, 0.30, k), lerp(0.035, 0.05, k), lerp(0.045, 0.05, k)); });
  const parts = [body], eye = [], bone = [0.3, 0.27, 0.24], dark = [0.04, 0.035, 0.045];
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 + Math.PI / 3, rims = [];
    eyes(eye, rims, a, 0.4, 0.05, 0.07);
    rims.forEach((r) => parts.push(flat(r, ...dark)));
    // raptorial arm: femur out, serrated tibia folded back, the way a mantis holds it
    const arm = [flat(tube([v3(0.18, -0.35, 0), v3(0.42, -0.5, 0), v3(0.62, -0.85, 0)], (t) => 0.06 - 0.02 * t, 6, 6), ...dark), flat(sph(0.055, 8, 6).translate(0.62, -0.85, 0), ...dark),
      flat(tube([v3(0.62, -0.85, 0), v3(0.5, -1.2, 0), v3(0.3, -1.5, 0)], (t) => 0.045 - 0.03 * t, 6, 6), ...bone), flat(spike(0.02, 0.22, v3(-0.7, -1, 0)).translate(0.3, -1.5, 0), ...bone)];
    for (let j = 0; j < 7; j++) { const t = j / 7; arm.push(flat(spike(0.012, 0.09, v3(-1, 0.3, 0), 4).translate(lerp(0.6, 0.32, t) - 0.03, lerp(-0.9, -1.45, t), 0), ...bone)); }
    parts.push(merge(arm).rotateY(-a));
    // dorsal crest fin over each hip
    const ha = k * TAU / 3, fin = new THREE.ConeGeometry(0.12, 0.34, 4).scale(1, 1, 0.18).translate(0, 0.17, 0).rotateZ(-0.5).translate(0.2, 0.24, 0).rotateY(-ha);
    parts.push(flat(fin, 0.3, 0.05, 0.05));
    for (let j = 0; j < 5; j++) {      // sensory bristles
      const ba = a + (j - 2) * 0.3;
      parts.push(flat(spike(0.007, 0.3, polar(ba, 1, -0.2), 3).translate(Math.cos(ba) * 0.4, -0.1, Math.sin(ba) * 0.4), ...bone));
    }
  }
  for (let j = 0; j < 3; j++) parts.push(flat(spike(0.03, 0.16, v3(Math.cos(j * 2.1) * 0.3, -1, Math.sin(j * 2.1) * 0.3)).translate(Math.cos(j * 2.1) * 0.04, -1.0, Math.sin(j * 2.1) * 0.04), ...bone));
  const th = 0.13, sp = (n, a, b, len, lean) => Array.from({ length: n }, (_, i) => [lerp(a, b, i / (n - 1)), len * (1 - i / n * 0.5), 0.016, lean]);
  return {
    body: merge(parts), eyes: merge(eye),
    upper: limbSeg(1.9, [[0, 0.03], [0.03, th * 1.1], [0.1, th * 1.15], [0.3, th * 0.6], [0.85, th * 0.55], [0.96, th * 0.8], [1, th * 0.4]], 10, sp(6, 0.5, 0.92, 0.16, 0.8)),
    lower: limbSeg(2.5, [[0, th * 0.4], [0.04, th * 0.75], [0.15, th * 0.5], [0.8, th * 0.28], [1, th * 0.12]], 10, sp(9, 0.12, 0.8, 0.11, -0.6)),
    knee: merge([sph(th * 0.85, 10, 8), spike(th * 0.4, 0.3, v3(0.2, 1, 0))]),
    foot: merge([spike(0.035, 0.34, v3(0.5, -1, 0)), spike(0.02, 0.16, v3(-0.4, -0.2, 0.9)), spike(0.02, 0.16, v3(-0.4, -0.2, -0.9))]),
  };
}

export function buildColossus(rng, noise) {
  const hull = sph(1, 72, 40), top = (d) => 2.6 * Math.sqrt(Math.max(1 - (d / 13) ** 2, 0)) - 1.8 * Math.exp(-(d * d) / 45);
  displace(hull, (p) => {
    const a = Math.atan2(p.z, p.x), f = 1 + 0.13 * Math.cos(3 * a), eq = Math.exp(-p.y * p.y * 30);
    const lump = 0.05 * noise.fbm(p.x * 3 + 5, p.z * 3 + p.y * 3, 3);
    p.x *= 13 * f * (1 + 0.035 * eq + lump); p.z *= 13 * f * (1 + 0.035 * eq + lump);            // rim flange
    p.y = p.y > 0 ? p.y * 2.6 - 1.8 * Math.exp(-(p.x * p.x + p.z * p.z) / 45) : p.y * 6 * (1 + 0.04 * Math.sin(a * 24));   // dorsal hollow; pleated belly
  });
  paint(hull, (p, nn, c) => {
    const m = noise.fbm(p.x * 0.25, p.z * 0.25 + p.y * 0.3, 3) * 0.5 + 0.5, pleat = 0.5 + 0.5 * Math.sin(Math.atan2(p.z, p.x) * 24);
    if (nn.y < -0.2) c.setRGB(0.22 + 0.12 * pleat, 0.18 + 0.1 * pleat, 0.16 + 0.09 * pleat);
    else c.setRGB(lerp(0.09, 0.22, m * m), lerp(0.08, 0.17, m * m), lerp(0.12, 0.2, m * m));
  });
  const body = [hull], glow = [], hide = [0.2, 0.17, 0.17];
  for (let k = 0; k < 30; k++) {       // spiracles round the rim: it breathes through its edge
    const a = k * TAU / 30, r = 13.3 * (1 + 0.13 * Math.cos(3 * a)), o = polar(a, r, -0.25);
    body.push(flat(new THREE.TorusGeometry(0.42, 0.14, 6, 14).applyQuaternion(_q.setFromUnitVectors(v3(0, 0, 1), polar(a, 1, 0))).translate(o.x, o.y, o.z), 0.3, 0.25, 0.22));
    body.push(flat(sph(0.36, 8, 6).translate(o.x * 0.992, o.y, o.z * 0.992), 0.015, 0.012, 0.015));
  }
  for (let k = 0; k < 27; k++) {       // radiator fins under the belly: 50 m of animal has heat to lose
    const a = k * TAU / 27 + 0.05, len = 6.5, fin = new THREE.BoxGeometry(len, 2.2, 0.16, 6, 3, 1);
    displace(fin, (p) => { const t = p.x / len + 0.5; p.y = (p.y - 1.1) * (0.4 + Math.sin(t * Math.PI) * 0.8) + Math.sin(t * 9) * 0.1; });
    body.push(paint(fin.translate(4 + len / 2, -3.6, 0).rotateY(a), (p, nn, c) => { const d = clamp((-p.y - 3.5) / 2.2, 0, 1); c.setRGB(0.3 + 0.35 * d, 0.14 + 0.05 * d, 0.13); }));
  }
  for (let k = 0; k < 40; k++) {       // encrusting cone-shells on the flanks
    const a = rng() * TAU, d = 9.5 + rng() * 3, y = top(d) + 0.1, s = 0.25 + rng() * 0.55;
    const dir = v3(Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6);
    body.push(flat(new THREE.CylinderGeometry(s * 0.35, s, s * 1.1, 7, 1, true).translate(0, s * 0.5, 0).applyQuaternion(_q.setFromUnitVectors(UP, dir.normalize())).translate(Math.cos(a) * d, y, Math.sin(a) * d), 0.34, 0.3, 0.26));
  }
  for (let k = 0; k < 26; k++) {       // the garden it carries
    const a = rng() * TAU, d = 1 + rng() * 8.5, x = Math.cos(a) * d, z = Math.sin(a) * d, y = top(d) - 0.15;
    if (k < 9) {
      const R = 0.9 + rng() * 1.5;
      body.push(flat(tube([v3(x, y, z), v3(x + 0.15, y + R * 1.2, z), v3(x, y + R * 2.3, z)], (t) => 0.16 - 0.08 * t, 6, 8), 0.1, 0.08, 0.09));
      for (let j = 0; j < 3; j++) { const b = j * TAU / 3 + a; body.push(gardenShelf(R, rng).translate(x + Math.cos(b) * R * 0.7, y + R * 2.3, z + Math.sin(b) * R * 0.7)); }
    } else {
      body.push(flat(tube([v3(x, y, z), v3(x + 0.1, y + 0.6, z + 0.1), v3(x, y + 1.1, z)], (t) => 0.09 - 0.04 * t, 5, 6), 0.34, 0.32, 0.27));
      const b = sph(0.34, 12, 9); displace(b, (p) => { const an = Math.atan2(p.z, p.x), f = (1 + 0.12 * Math.cos(3 * an)) * (1 - 0.1 * Math.pow(Math.abs(Math.cos(1.5 * an)), 12)); p.x *= f; p.z *= f; p.y *= 1.3; });
      glow.push(b.translate(x, y + 1.4, z));
    }
  }
  for (let k = 0; k < 16; k++) {       // creepers trailing off the rim
    const a = rng() * TAU, r = 12.6 * (1 + 0.13 * Math.cos(3 * a)), L = 4 + rng() * 9, w = (rng() - 0.5) * 2;
    body.push(flat(tube([polar(a, r - 1.5, 0.9), polar(a, r + 0.3, 0.2), polar(a + w / r, r + 0.2, -L * 0.5), polar(a, r - 0.3, -L)], (t) => 0.1 - 0.07 * t, 5, 14), 0.05, 0.1, 0.09));
  }
  // browsing trunks: ringed, with a three-fingered tip
  const trunks = [];
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 + Math.PI / 3, x = Math.cos(a) * 5, z = Math.sin(a) * 5, L = 19;
    const pr = [];
    for (let i = 0; i <= 60; i++) { const t = i / 60; pr.push([(0.62 - 0.46 * t) * (1 + 0.1 * Math.pow(Math.abs(Math.sin(t * 60)), 3)), -4 - t * L]); }
    trunks.push(lathe(pr.reverse(), 12).translate(x, 0, z));
    for (let j = 0; j < 3; j++) { const fa = j * TAU / 3; trunks.push(spike(0.11, 0.9, v3(Math.cos(fa) * 0.5, -1, Math.sin(fa) * 0.5), 6).translate(x + Math.cos(fa) * 0.08, -4 - L, z + Math.sin(fa) * 0.08)); }
  }
  // limbs: fluted, hollow-strutted columns
  const th = 2.1, ring = (t) => [[t - 0.012, th * 0.0], [t, 0], [t + 0.012, 0]];
  const up = [[0, 0.4], [0.02, th * 1.15], [0.08, th * 1.2], [0.2, th * 0.82], [0.48, th * 0.74], [0.5, th * 0.86], [0.52, th * 0.74], [0.8, th * 0.7], [0.93, th * 0.95], [1, th * 0.5]];
  const lo = [[0, th * 0.5], [0.05, th * 0.85], [0.18, th * 0.6], [0.4, th * 0.5], [0.42, th * 0.6], [0.44, th * 0.5], [0.82, th * 0.42], [0.9, th * 0.5], [0.96, th * 0.72], [1, th * 0.5]];
  void ring;
  const knee = [sph(th * 0.95, 20, 14)];
  for (let j = 0; j < 3; j++) knee.push(sph(th * 0.8, 12, 8).scale(1, 0.35, 1).translate(0, th * 0.75, 0).rotateZ(0.9).rotateY(j * TAU / 3));
  const foot = [sph(3.0, 20, 10).scale(1, 0.42, 1)];
  for (let j = -1; j <= 1; j++) {
    const fa = j * 0.85, d = v3(Math.cos(fa), 0, Math.sin(fa));
    foot.push(sph(1.2, 12, 8).scale(2.2, 0.75, 1).rotateY(-fa).translate(d.x * 3, -0.2, d.z * 3));
    foot.push(spike(0.5, 1.6, v3(d.x, -0.25, d.z), 7).translate(d.x * 5.2, -0.2, d.z * 5.2));
  }
  void hide;
  return {
    body: merge(body), glow: merge(glow), trunks: merge(trunks),
    upper: limbSeg(22, up, 22, [], 0.06), lower: limbSeg(29, lo, 22, [], 0.06), knee: merge(knee), foot: merge(foot),
  };
}

function gardenShelf(R, rng) {
  const g = sph(1, 14, 6), ph = rng() * TAU;
  displace(g, (p) => { const r2 = p.x * p.x + p.z * p.z, a = Math.atan2(p.z, p.x), f = R * (1 + 0.08 * Math.sin(a * 5 + ph)); p.y = p.y * 0.2 - r2 * R * 0.16; p.x *= f; p.z *= f; });
  return paint(g, (p, n, c) => { if (n.y > 0.05) c.setRGB(0.05, 0.02, 0.07); else c.setRGB(0.03, 0.13, 0.11); });
}
