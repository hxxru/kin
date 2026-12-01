// Sky, star, gas giant and the light they throw.
//
// Senn is a tidally locked moon, so the giant Oro never moves in the sky. The
// star circles overhead once per orbit and passes *behind* Oro every morning:
// a total eclipse, every single day. Oro's phase follows from the same
// geometry and sets how bright the night is.
import * as THREE from 'three';
import { smoothstep, lerp, TAU, mulberry32 } from '../engine/math.js';

const V3 = THREE.Vector3;
const C = (r, g, b) => new THREE.Color(r, g, b);
const PLANET_R = 0.19;            // angular radius of Oro, radians (~11 degrees)
const PLANET_DIST = 3000;

const PAL = {
  zenDay: C(0.06, 0.24, 0.40), zenLow: C(0.07, 0.09, 0.25),
  horDay: C(0.42, 0.50, 0.46), horLow: C(0.80, 0.33, 0.13),
  zenNight: C(0.004, 0.010, 0.026), horNight: C(0.012, 0.034, 0.048),
  zenEcl: C(0.010, 0.018, 0.055), horEcl: C(0.26, 0.11, 0.075),
  sunHigh: C(1.0, 0.80, 0.60), sunLow: C(1.0, 0.42, 0.17),
};

export class Sky {
  constructor(ctx) {
    this.ctx = ctx;
    this.cycle = 720;       // seconds per orbit
    this.u = 0.02;          // orbit phase 0..1; sunrise at 0, eclipse ~0.083, sunset at 0.5
    this.timeScale = 1;

    const elev = Math.PI / 6;
    this.H = new V3(0.22, 0, -0.975).normalize();      // compass bearing of Oro
    this.planetDir = new V3().copy(this.H).multiplyScalar(Math.cos(elev)).add(new V3(0, Math.sin(elev), 0));

    this.state = {
      sunDir: new V3(0, 1, 0), planetDir: this.planetDir,
      dayF: 1, eclipse: 0, light: 1, dark: 0, glow: 0, phase: 0, tag: 'day',
      zenith: C(0, 0, 0), horizon: C(0, 0, 0), sunColor: C(1, 1, 1),
    };

    // --- dome
    this.skyU = {
      uZenith: { value: C(0, 0, 0) }, uHorizon: { value: C(0, 0, 0) },
      uSunDir: { value: new V3() }, uSunColor: { value: C(1, 1, 1) },
      uPlanetDir: { value: this.planetDir }, uPlanetR: { value: PLANET_R },
      uHalo: { value: 1 }, uSunVis: { value: 1 },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(7000, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */`
          precision highp float;
          uniform vec3 uZenith, uHorizon, uSunDir, uSunColor, uPlanetDir;
          uniform float uPlanetR, uHalo, uSunVis;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float h = clamp(d.y, 0.0, 1.0);
            vec3 col = mix(uHorizon, uZenith, pow(h + 1e-4, 0.42));
            float sd = max(dot(d, uSunDir), 0.0);
            col += uSunColor * pow(sd, 5.0) * 0.22 * uHalo * (1.0 - h * 0.5);
            col += uSunColor * pow(sd, 90.0) * 0.55 * uHalo;
            float sa = length(cross(d, uSunDir));
            float disc = (1.0 - smoothstep(0.0150, 0.0170, sa)) * step(0.0, dot(d, uSunDir));
            float ap = acos(clamp(dot(d, uPlanetDir), -1.0, 1.0));
            float clear = smoothstep(uPlanetR - 0.003, uPlanetR + 0.001, ap);
            col += uSunColor * disc * 14.0 * clear * uSunVis;
            gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
          }`,
      }),
    );
    this.dome.frustumCulled = false;
    ctx.scene.add(this.dome);

    // --- stars
    const rng = mulberry32(99);
    const sp = new Float32Array(1800 * 3), sc = new Float32Array(1800 * 3);
    for (let i = 0; i < 1800; i++) {
      const y = rng() * 1.02 - 0.02, a = rng() * TAU, r = Math.sqrt(1 - y * y);
      sp.set([Math.cos(a) * r * 5500, y * 5500, Math.sin(a) * r * 5500], i * 3);
      const b = Math.pow(rng(), 4) * 1.3 + 0.14, w = rng();
      sc.set([b * lerp(1, 0.75, w), b * 0.9, b * lerp(0.7, 1, w)], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({
      size: 2.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0,
      depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    }));
    this.stars.renderOrder = -3; this.stars.frustumCulled = false;
    ctx.scene.add(this.stars);

    // --- Oro
    this.planetU = { uSunDir: { value: new V3() }, uDark: { value: 0 }, uEclipse: { value: 0 }, uTime: ctx.time };
    this.planet = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET_DIST * Math.tan(PLANET_R), 96, 48),
      new THREE.ShaderMaterial({
        uniforms: this.planetU, transparent: true, fog: false,
        vertexShader: `varying vec3 vN; varying vec3 vO; varying vec3 vV; void main(){ vO = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - modelMatrix[3].xyz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */`
          precision highp float;
          uniform vec3 uSunDir; uniform float uDark, uEclipse, uTime;
          varying vec3 vN; varying vec3 vO; varying vec3 vV;
          void main() {
            float lat = vO.y, lon = atan(vO.z, vO.x + 1e-5);
            float t = uTime * 0.004;
            float w = sin(lat * 9.0 + sin(lon * 3.0 + t * 3.0) * 0.25) * 0.5
                    + sin(lat * 23.0 + sin(lon * 5.0 - t * 5.0 + lat * 6.0) * 0.5) * 0.3
                    + sin(lat * 51.0 + lon * 2.0 + t * 9.0) * 0.12;
            vec3 a = vec3(0.80, 0.62, 0.44), b = vec3(0.42, 0.26, 0.22), c = vec3(0.86, 0.80, 0.70);
            vec3 band = mix(a, b, smoothstep(-0.5, 0.5, w));
            band = mix(band, c, smoothstep(0.35, 0.8, sin(lat * 14.0 + 1.0)) * 0.55);
            // one long-lived storm
            vec2 sv = vec2((lon - 0.8 - t) * 1.0, (lat + 0.32) * 2.6);
            band = mix(band, vec3(0.75, 0.30, 0.18), smoothstep(0.16, 0.05, length(sv)));
            band *= 1.0 - 0.45 * abs(lat) * abs(lat);
            float ndl = dot(vN, uSunDir);
            float lit = smoothstep(-0.08, 0.30, ndl);
            vec3 v = normalize(vV);
            float rim = pow(clamp(1.0 - dot(vN, v), 0.0, 1.0), 2.5);
            vec3 col = band * lit * 1.15;
            col += vec3(0.50, 0.42, 0.34) * rim * lit * 0.5;                 // limb haze
            col += vec3(0.010, 0.014, 0.022) * uDark;                       // faint night side
            // starlight refracted through the whole limb during an eclipse
            float ring = pow(rim, 4.0) * uEclipse;
            col += vec3(3.2, 0.9, 0.35) * ring * 3.0;
            float alpha = clamp(max(lit, max(uDark, 0.16 + 0.25 * rim)) + ring, 0.0, 1.0);
            gl_FragColor = vec4(max(col, vec3(0.0)), alpha);
          }`,
      }),
    );
    this.planet.renderOrder = -2; this.planet.frustumCulled = false;

    // Ring plane = the moon's orbital plane, seen a few degrees off edge-on.
    const pathNormal = new V3().crossVectors(this.H, new V3(0, 1, 0)).normalize();
    const ringNormal = pathNormal.clone().applyAxisAngle(this.planetDir, 0.5)
      .multiplyScalar(Math.cos(0.11)).addScaledVector(this.planetDir, -Math.sin(0.11)).normalize();
    this.planet.quaternion.setFromUnitVectors(new V3(0, 1, 0), ringNormal);
    const R = PLANET_DIST * Math.tan(PLANET_R);
    this.ringU = { uInner: { value: R * 1.35 }, uOuter: { value: R * 2.45 }, uBright: { value: 1 } };
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(R * 1.35, R * 2.45, 128, 1).rotateX(Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: this.ringU, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false,
        vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */`
          uniform float uInner, uOuter, uBright; varying vec3 vP;
          void main() {
            float t = (length(vP.xz) - uInner) / (uOuter - uInner);
            float a = 0.55 + 0.28 * sin(t * 31.0) + 0.17 * sin(t * 67.0 + 1.3);
            a *= smoothstep(0.0, 0.04, t) * smoothstep(1.0, 0.93, t);
            a *= 1.0 - 0.92 * smoothstep(0.04, 0.0, abs(t - 0.58));      // gap cleared by a shepherd moon
            a *= 0.45 + 0.55 * smoothstep(0.1, 0.5, t);
            gl_FragColor = vec4(mix(vec3(0.80, 0.62, 0.46), vec3(0.95, 0.86, 0.74), t) * uBright, a * 0.8);
          }`,
      }),
    );
    ring.renderOrder = -1; ring.frustumCulled = false;
    this.planet.add(ring);
    ctx.scene.add(this.planet);

    // --- lights
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sh = this.sun.shadow;
    sh.mapSize.set(2048, 2048);
    sh.camera.left = -95; sh.camera.right = 95; sh.camera.top = 95; sh.camera.bottom = -95;
    sh.camera.near = 10; sh.camera.far = 600;
    sh.bias = -0.0006; sh.normalBias = 0.6;
    ctx.scene.add(this.sun, this.sun.target);

    this.shine = new THREE.DirectionalLight(0x8fb4e6, 0);     // planetshine
    this.shine.position.copy(this.planetDir);
    ctx.scene.add(this.shine);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x1a1214, 0.5);
    ctx.scene.add(this.hemi);

    ctx.scene.fog = new THREE.FogExp2(0x000000, 0.0045);
    this.update(0);
  }

  // Seconds until the next eclipse begins (first contact).
  timeToEclipse() {
    const start = (30 - (PLANET_R * 180) / Math.PI - 1) / 360;
    let d = start - this.u;
    if (d < 0) d += 1;
    return d * this.cycle;
  }

  update(dt) {
    this.u = (this.u + (dt * this.timeScale) / this.cycle) % 1;
    const s = this.state, a = this.u * TAU;
    s.sunDir.copy(this.H).multiplyScalar(Math.cos(a)).add(new V3(0, Math.sin(a), 0));
    const elev = s.sunDir.y;
    s.dayF = smoothstep(-0.1, 0.12, elev);
    const ang = s.sunDir.angleTo(this.planetDir);
    s.eclipse = 1 - smoothstep(PLANET_R - 0.014, PLANET_R + 0.02, ang);
    s.light = s.dayF * (1 - s.eclipse * 0.97);
    s.dark = 1 - s.light;
    s.glow = smoothstep(0.45, 0.9, s.dark);
    s.phase = (1 - s.sunDir.dot(this.planetDir)) * 0.5;
    s.tag = s.eclipse > 0.6 ? 'eclipse' : s.dayF < 0.35 ? 'night' : 'day';

    const low = 1 - smoothstep(0, 0.45, elev);
    const shine = s.phase * (1 - s.dayF);
    s.zenith.copy(PAL.zenNight).lerp(C(0, 0, 0).copy(PAL.zenDay).lerp(PAL.zenLow, low), s.dayF).lerp(PAL.zenEcl, s.eclipse * s.dayF);
    s.horizon.copy(PAL.horNight).lerp(C(0, 0, 0).copy(PAL.horDay).lerp(PAL.horLow, low), s.dayF).lerp(PAL.horEcl, s.eclipse * s.dayF);
    s.zenith.r += 0.004 * shine; s.zenith.g += 0.008 * shine; s.zenith.b += 0.016 * shine;
    s.horizon.r += 0.008 * shine; s.horizon.g += 0.018 * shine; s.horizon.b += 0.028 * shine;
    s.sunColor.copy(PAL.sunHigh).lerp(PAL.sunLow, low);

    const cam = this.ctx.camera.position;
    this.dome.position.copy(cam);
    this.stars.position.copy(cam);
    this.planet.position.copy(cam).addScaledVector(this.planetDir, PLANET_DIST);

    this.skyU.uZenith.value.copy(s.zenith);
    this.skyU.uHorizon.value.copy(s.horizon);
    this.skyU.uSunDir.value.copy(s.sunDir);
    this.skyU.uSunColor.value.copy(s.sunColor);
    this.skyU.uHalo.value = s.light;
    this.skyU.uSunVis.value = smoothstep(-0.03, 0.0, elev);
    this.stars.material.opacity = Math.pow(s.dark, 3) * (s.tag === 'eclipse' ? 0.7 : 1);
    this.planetU.uSunDir.value.copy(s.sunDir);
    this.planetU.uDark.value = s.dark;
    this.planetU.uEclipse.value = s.eclipse * s.dayF;
    this.ringU.uBright.value = lerp(0.6, 0.95, s.dark);

    const focus = this.ctx.player ? this.ctx.player.pos : cam;
    this.sun.color.copy(s.sunColor);
    this.sun.intensity = 3.4 * s.light;
    this.sun.target.position.copy(focus);
    // keep the shadow frustum from going grazing at dawn/dusk
    const ld = new V3(s.sunDir.x, Math.max(s.sunDir.y, 0.12), s.sunDir.z).normalize();
    this.sun.position.copy(focus).addScaledVector(ld, 260);
    this.shine.intensity = 1.0 * shine;
    this.shine.position.copy(this.planetDir);

    this.hemi.color.copy(s.zenith).lerp(s.horizon, 0.5).multiplyScalar(lerp(6, 2.2, s.light));
    this.hemi.color.r += 0.03 * s.eclipse; // limb-ring light
    this.hemi.intensity = lerp(0.5, 1.5, s.light);
    this.hemi.groundColor.copy(s.sunColor).multiplyScalar(0.16 * s.light).add({ r: 0.012, g: 0.014, b: 0.018 });

    const fog = this.ctx.scene.fog;
    fog.color.copy(s.horizon).lerp(s.zenith, 0.3).multiplyScalar(0.85);
    fog.density = lerp(0.0034, 0.0052, s.dark);
  }
}
