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

// Inject a wind/trail sway into any built-in material. Displacement grows with
// the square of the distance from `anchorY`, so roots stay put and tips move.
export function addSway(material, timeUniform, { amp = 0.02, anchorY = 0, freq = 1.2, below = false } = {}) {
  material.onBeforeCompile = (shader) => {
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
  };
  return material;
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
