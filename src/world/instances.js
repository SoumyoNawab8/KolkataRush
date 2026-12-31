// Instanced scenery. Placements are split into chunks along the track so whole stretches of
// road can be frustum-culled or hidden by distance, and thinned out by the quality setting.

import * as THREE from 'three';
import { makeRng } from '../core/rng.js';

const CHUNK = 260; // metres of track per chunk
export const AROUND = 130; // metres that stay drawn on the side the camera looks away from

export class InstanceBatcher {
  constructor(scene) {
    this.scene = scene;
    this.kinds = new Map();
    this.chunks = [];
    this.forest = null; // trees are looked after by forest.js
    this.clear = null; // (x, z) => true where nothing may stand
  }

  /**
   * parts: [{ geometry, material, cast, receive }]
   * range: 'far' things (buildings) stay visible longer than 'near' things (street furniture), and those longer than
   *        'fine' ones (goods in a shop window)
   * thin:  whether low quality settings may drop some of them
   * keep:  remember where each one stands and which instance draws it, so that it can break
   */
  define(name, parts, { range = 'near', thin = false, keep = false } = {}) {
    this.kinds.set(name, { parts, range, thin, keep, items: [] });
  }

  /** barrier: may stand where everything else has to keep clear. */
  add(name, matrix, s, { color = null, facade = null, barrier = false } = {}) {
    if (!barrier && this.clear?.(matrix.elements[12], matrix.elements[14])) return;
    if (this.forest?.has(name)) return void this.forest.add(name, matrix, s);
    this.kinds.get(name).items.push({ m: matrix.clone(), s, color, facade });
  }

  build() {
    const rng = makeRng(99);
    for (const [name, kind] of this.kinds) {
      const groups = new Map();
      for (const it of kind.items) {
        const c = Math.floor(it.s / CHUNK);
        if (!groups.has(c)) groups.set(c, []);
        groups.get(c).push(it);
      }
      for (const [c, items] of groups) {
        // Shuffled so that lowering mesh.count thins a chunk evenly.
        for (let i = items.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [items[i], items[j]] = [items[j], items[i]];
        }
        for (const part of kind.parts) {
          let geometry = part.geometry;
          if (items[0].facade) {
            geometry = geometry.clone();
            const off = new Float32Array(items.length * 2);
            items.forEach((it, i) => off.set(it.facade, i * 2));
            geometry.setAttribute('aFacade', new THREE.InstancedBufferAttribute(off, 2));
          }
          const mesh = new THREE.InstancedMesh(geometry, part.material, items.length);
          mesh.name = name;
          items.forEach((it, i) => {
            mesh.setMatrixAt(i, it.m);
            if (it.color && part.tint !== false) mesh.setColorAt(i, it.color);
          });
          mesh.castShadow = part.cast ?? true;
          mesh.receiveShadow = part.receive ?? true;
          mesh.computeBoundingSphere();
          mesh.matrixAutoUpdate = false;
          this.scene.add(mesh);
          if (kind.keep) items.forEach((it, i) => (it.refs ||= []).push({ mesh, i }));
          this.chunks.push({ mesh, total: items.length, from: c * CHUNK, to: (c + 1) * CHUNK, range: kind.range, thin: kind.thin });
        }
      }
      if (kind.keep) kind.placed = kind.items;
      kind.items = [];
    }
  }

  setDensity(d) {
    for (const c of this.chunks) if (c.thin) c.mesh.count = Math.max(1, Math.round(c.total * d));
  }

  /** s: metres along the player's carriageway. on, back: whether the camera sees the road that way. */
  update(s, near, far, { on, back }) {
    for (const c of this.chunks) {
      const reach = c.range === 'far' ? far : c.range === 'fine' ? near * 0.4 : near;
      c.mesh.visible = c.to > s - (back ? reach : AROUND) && c.from < s + (on ? reach : AROUND);
    }
  }
}
