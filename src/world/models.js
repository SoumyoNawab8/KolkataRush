// Unpacks the Blender-made models (tools/blender) into three.js geometry, one part per material.

import * as THREE from 'three';
import * as BUILT from './models.data.js';
import * as GROWN from './trees.data.js';

export function unpack({ head, data }) {
  const bin = atob(data);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const models = {};
  for (const [name, { lo, size, parts }] of Object.entries(head)) {
    models[name] = parts.map(([material, nv, ni, p, n, c, t, x]) => {
      const pos = Float32Array.from(new Uint16Array(buf.buffer, p, nv * 3), (v, i) => lo[i % 3] + (v / 65535) * size);
      const nor = Float32Array.from(new Int8Array(buf.buffer, n, nv * 3), (v) => v / 127);
      const col = Float32Array.from(new Uint8Array(buf.buffer, c, nv * 3), (v) => (v / 255) ** 2);
      const uv = Float32Array.from(new Int16Array(buf.buffer, t, nv * 2), (v) => v / 1024);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(buf.buffer, x, ni) : new Uint16Array(buf.buffer, x, ni), 1));
      return { material, geometry: g };
    });
  }
  return models;
}

let cache = null;

/** Parts of one model with the game's materials filled in. Material slots are named in Blender. */
export function model(name, mat) {
  cache ??= { ...unpack(BUILT), ...unpack(GROWN) };
  return cache[name].map(({ material, geometry }) => {
    const facade = material.startsWith('facade_');
    const m = facade ? mat.walls[material.slice(7)] : mat[material];
    if (!m) throw new Error(`Model ${name} uses an unknown material: ${material}`);
    const solid = !['glow', 'glass', 'sigR', 'sigA', 'sigG'].includes(material);
    return { geometry, material: m, cast: solid, receive: solid };
  });
}
