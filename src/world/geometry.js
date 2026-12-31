// Geometry helpers: extrude profiles along the road, and merge many primitives into single draw calls.

import * as THREE from 'three';
import { mergeGeometries } from 'three';

export const LAMP_SPACING = 36;

/**
 * Extrudes a cross-section along a path.
 *   profile: array of [lat, height] running left to right (surface faces up / outwards to the left),
 *            or a function (i) => same-length array for sections that change along the way.
 *   lampPath/mirror: supplies the second UV set that lines the lamp light-map up with the lamps.
 */
export function sweep(path, profile, { from = 0, to = path.length, vScale = 1, uScale = 0, mirror = false, skip = null, lampS = path.s } = {}) {
  const i0 = path.indexAt(Math.max(0, from));
  const i1 = Math.min(path.n - 1, path.indexAt(Math.min(path.length, to)) + 1);
  const get = typeof profile === 'function' ? profile : () => profile;
  const cols = get(i0).length;
  const rows = i1 - i0 + 1;
  const vertsPerRow = (cols - 1) * 2;
  const pos = new Float32Array(rows * vertsPerRow * 3);
  const nor = new Float32Array(rows * vertsPerRow * 3);
  const uv = new Float32Array(rows * vertsPerRow * 2);
  const uv1 = new Float32Array(rows * vertsPerRow * 2);
  const index = [];

  let total = 0;
  const p0 = get(i0);
  for (let j = 1; j < cols; j++) total += Math.hypot(p0[j][0] - p0[j - 1][0], p0[j][1] - p0[j - 1][1]);

  let v = 0;
  for (let r = 0; r < rows; r++) {
    const i = i0 + r;
    const p = get(i);
    let run = 0;
    for (let j = 0; j < cols - 1; j++) {
      const [l0, h0] = p[j];
      const [l1, h1] = p[j + 1];
      const len = Math.hypot(l1 - l0, h1 - h0) || 1e-6;
      const nr = -(h1 - h0) / len;
      const nu = len > 1e-4 ? (l1 - l0) / len : 1; // a strip of no width still needs a direction, or it is lit as not-a-number
      for (let e = 0; e < 2; e++) {
        const lat = e ? l1 : l0;
        const h = e ? h1 : h0;
        const o = v * 3;
        pos[o] = path.x[i] + path.rx[i] * lat;
        pos[o + 1] = path.y[i] + h;
        pos[o + 2] = path.z[i] + path.rz[i] * lat;
        nor[o] = path.rx[i] * nr;
        nor[o + 1] = nu;
        nor[o + 2] = path.rz[i] * nr;
        const d = run + e * len;
        uv[v * 2] = uScale ? d / uScale : d / total;
        uv[v * 2 + 1] = path.s[i] / vScale;
        uv1[v * 2] = ((mirror ? -lat : lat) + 24) / 48;
        uv1[v * 2 + 1] = lampS[i] / LAMP_SPACING;
        v++;
      }
      run += len;
      if (r < rows - 1 && !(skip && skip(i))) {
        const a = v - 2;
        const b = v - 1;
        const c = a + vertsPerRow;
        const d = b + vertsPerRow;
        index.push(a, b, c, b, d, c);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  g.setIndex(index);
  return g;
}

const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Collects coloured primitives and merges them into one vertex-coloured geometry. */
export class GeoBuilder {
  constructor() {
    this.list = [];
  }

  add(geometry, color = '#ffffff', matrix = null) {
    let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    }
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.clearGroups();
    if (matrix) g.applyMatrix4(matrix);
    _c.set(color);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) _c.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.list.push(g);
    return this;
  }

  /** Adds with position / euler rotation / scale instead of a matrix. */
  put(geometry, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    return this.add(geometry, color, _m);
  }

  box(w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    return this.put(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz);
  }

  cyl(r0, r1, h, color, x, y, z, seg = 10, rx = 0, ry = 0, rz = 0) {
    return this.put(new THREE.CylinderGeometry(r0, r1, h, seg), color, x, y, z, rx, ry, rz);
  }

  /** Round bar between two points. */
  bar(a, b, r, color, seg = 6, r2 = r) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const d = vb.clone().sub(va);
    const len = d.length();
    _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    _m.compose(va.add(vb).multiplyScalar(0.5), _q, _s.set(1, 1, 1));
    return this.add(new THREE.CylinderGeometry(r2, r, len, seg, 1, true), color, _m);
  }

  get empty() {
    return this.list.length === 0;
  }

  build() {
    const g = mergeGeometries(this.list, false);
    this.list.forEach((x) => x.dispose());
    this.list = [];
    return g;
  }
}

/** Flat quad facing +z with 0..1 UVs, sized w x h, centred on the origin. */
export const quad = (w, h) => new THREE.PlaneGeometry(w, h);
