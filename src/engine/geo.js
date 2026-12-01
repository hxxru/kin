// Procedural-geometry helpers. Every model in the game is built from these.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();

// Move every vertex through fn(p) (mutating p), then rebuild normals.
export function displace(geo, fn) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    _p.fromBufferAttribute(pos, i);
    fn(_p, i);
    pos.setXYZ(i, _p.x, _p.y, _p.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Give a geometry per-vertex colours from fn(position, normal, outColor). Linear RGB.
export function paint(geo, fn) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    _p.fromBufferAttribute(pos, i);
    _n.fromBufferAttribute(nor, i);
    fn(_p, _n, _c);
    col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

export const flat = (geo, r, g, b) => paint(geo, (p, n, c) => c.setRGB(r, g, b));

export function merge(list) {
  const out = mergeGeometries(list, false);
  list.forEach((g) => g.dispose());
  return out;
}

// Several shader patches can be stacked on one built-in material. Each needs a
// distinct cache key, or three.js will share one compiled program between them.
export function chain(material, key, fn) {
  const list = material.userData.patches || (material.userData.patches = []);
  list.push({ key, fn });
  material.onBeforeCompile = (shader) => { for (const p of list) p.fn(shader); };
  material.customProgramCacheKey = () => list.map((p) => p.key).join('|');
  return material;
}

// Wind/trail sway. Displacement grows with the square of the distance from
// `anchorY`, so roots stay put and tips move.
export function addSway(material, timeUniform, { amp = 0.02, anchorY = 0, freq = 1.2, below = false } = {}) {
  return chain(material, `sway:${amp}:${anchorY}:${freq}:${below}`, (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        #ifdef USE_INSTANCING
          vec2 ph = instanceMatrix[3].xz;
        #else
          vec2 ph = modelMatrix[3].xz;
        #endif
        float k = ${below ? 'min' : 'max'}(transformed.y - (${anchorY.toFixed(3)}), 0.0);
        float sw = k * k * ${amp.toFixed(4)};
        transformed.x += sin(uTime * ${freq.toFixed(3)} + ph.x * 0.37 + transformed.y * 0.6) * sw;
        transformed.z += cos(uTime * ${(freq * 0.83).toFixed(3)} + ph.y * 0.41 + transformed.y * 0.5) * sw;
      }`,
    );
  });
}

const NOISE = /* glsl */`
  float kh3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vn(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(kh3(i), kh3(i + vec3(1,0,0)), f.x), mix(kh3(i + vec3(0,1,0)), kh3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(kh3(i + vec3(0,0,1)), kh3(i + vec3(1,0,1)), f.x), mix(kh3(i + vec3(0,1,1)), kh3(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  vec3 kh33(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
  vec2 voro(vec3 x) {
    vec3 i = floor(x), f = fract(x); float d1 = 8.0, d2 = 8.0;
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
      vec3 g = vec3(float(a), float(b), float(c)); vec3 r = g + kh33(i + g) - f; float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
    return vec2(sqrt(d1), sqrt(d2));
  }`;

// Each mode writes a height `h` (for bump) and an albedo `tint` from the
// object-space point `p`, the repurposed uv `vTex`, and `vTop` (normal.y).
const DETAIL = {
  // fibrous bark
  grain: `float n = vn(p * vec3(3.0, 0.45, 3.0)) * 0.6 + vn(p * vec3(9.0, 1.4, 9.0)) * 0.3 + vn(p * 21.0) * 0.1; h = n; tint = vec3(mix(1.0 - DARK, 1.0 + DARK * 0.35, n));`,
  // plates and scales
  cells: `vec2 v = voro(p); float e = smoothstep(0.02, 0.22, v.y - v.x); float n = vn(p * 4.0); h = e * (0.75 + 0.25 * n); tint = vec3(mix(1.0 - DARK, 1.0, e) * (0.88 + 0.24 * n));`,
  // pitted hide or stone
  pores: `float v = voro(p).x; float e = smoothstep(0.12, 0.38, v); float n = vn(p * 2.3) * 0.6 + vn(p * 7.0) * 0.4; h = e * 0.6 + n * 0.4; tint = vec3(mix(1.0 - DARK, 1.0, e) * (0.8 + 0.4 * n));`,
  // canopy shelf: branching veins above, radial gills below. uv = (angle, radius)
  shelf: `float a = vTex.x, r = vTex.y;
    if (vTop > 0.0) {
      float vein = pow(abs(sin(a * 3.14159 * 6.0)), 40.0) * (1.0 - r * 0.4) + pow(abs(sin(a * 3.14159 * 18.0 + r * 3.0)), 16.0) * smoothstep(0.3, 0.85, r) * 0.6;
      float c = voro(p * 2.0).x; h = c * 0.4 + vein; tint = vec3(0.75 + 0.5 * c) + vec3(1.6, 0.25, 1.2) * vein * DARK;
    } else {
      float g = pow(abs(sin(a * 3.14159 * 72.0)), 0.45) * smoothstep(0.04, 0.22, r);
      float ringv = 0.5 + 0.5 * sin(r * 26.0);
      h = g; tint = vec3(mix(0.35, 1.25, g)) * (0.85 + 0.25 * ringv);
    }`,
  // blade: midrib and side veins. uv = (across, along)
  leaf: `float x = abs(vTex.x - 0.5) * 2.0, y = vTex.y; float rib = smoothstep(0.12, 0.02, x);
    float vein = pow(abs(sin((y * 9.0 - x * 2.2) * 3.14159)), 10.0) * (1.0 - rib);
    h = rib + vein * 0.5; tint = vec3(1.0 + 0.9 * rib * DARK + 0.5 * vein * DARK) * (0.85 + 0.3 * vn(p * 6.0));`,
};

// Procedural surface detail for MeshStandardMaterial: albedo variation plus a
// derivative bump, faded out with distance so far objects cost nothing.
export function addDetail(material, { mode = 'grain', scale = 1, bump = 0.02, dark = 0.5, fade = 70 } = {}) {
  const f = (x) => Number(x).toFixed(4);
  return chain(material, `detail:${mode}:${scale}:${bump}:${dark}:${fade}`, (shader) => {
    shader.vertexShader = 'varying vec3 vObj; varying vec2 vTex; varying float vTop;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vObj = position; vTex = uv; vTop = normal.y;');
    shader.fragmentShader = `varying vec3 vObj; varying vec2 vTex; varying float vTop;\nfloat kinH = 0.0; float kinF = 0.0;\n#define DARK ${f(dark)}\n${NOISE}\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        kinF = 1.0 - smoothstep(${f(fade * 0.55)}, ${f(fade)}, length(vViewPosition));
        if (kinF > 0.0) {
          vec3 p = vObj * ${f(scale)}; float h = 0.0; vec3 tint = vec3(1.0);
          ${DETAIL[mode]}
          kinH = h; diffuseColor.rgb *= mix(vec3(1.0), max(tint, vec3(0.0)), kinF);
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (kinF > 0.0) {
          vec3 sp = -vViewPosition; vec3 dpx = dFdx(sp), dpy = dFdy(sp);
          float hx = dFdx(kinH), hy = dFdy(kinH);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
          vec3 nn = abs(det) * normal - ${f(bump)} * kinF * sign(det) * (hx * r1 + hy * r2);
          if (dot(nn, nn) > 1e-20) normal = normalize(nn);
        }`);
  });
}

// Overwrite uv with fn(position) -> [u, v]; the detail shader reads it.
export function setUV(geo, fn) {
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) { _p.fromBufferAttribute(pos, i); const r = fn(_p, i); uv.setXY(i, r[0], r[1]); }
  return geo;
}

// A tube along a smooth curve through `points`, with radius rFn(t).
export function tube(points, rFn, radial = 6, segs = 12) {
  const curve = new THREE.CatmullRomCurve3(points), fr = curve.computeFrenetFrames(segs, false);
  const pos = [], uv = [], idx = [], P = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, r = rFn(t), N = fr.normals[i], B = fr.binormals[i];
    curve.getPointAt(t, P);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r;
      pos.push(P.x + N.x * c + B.x * s, P.y + N.y * c + B.y * s, P.z + N.z * c + B.z * s);
      uv.push(j / radial, t);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Stretch a unit-height, Y-aligned mesh so it spans a -> b.
const _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
export function setSegment(mesh, a, b) {
  _d.subVectors(b, a);
  const len = _d.length() || 1e-4;
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_up, _d.multiplyScalar(1 / len));
  mesh.scale.y = len;
}
