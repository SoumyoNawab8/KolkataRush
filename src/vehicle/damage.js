// What a race does to the car. Blows add up in four zones; the zones decide which lamps go out, how much
// power is left and which way the steering pulls. The bodywork itself is dented vertex by vertex.

import * as THREE from 'three';

/** How much of the car a blow of the given force (0..1) uses up: scrapes hardly count, a few real crashes are the end of it. */
export const wear = (force) => 0.1 * force ** 1.7;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Damage {
  constructor() {
    this.frail = 1; // how much a blow counts: less in a longer race
    this.reset();
  }

  reset() {
    Object.assign(this, { front: 0, rear: 0, left: 0, right: 0, headL: true, headR: true, tailL: true, tailR: true, wing: true, mirrorL: true, mirrorR: true, crack: 0, hits: 0, strain: 0, burnt: false });
  }

  /** 0 as new. At 1 the car is finished: it catches fire and blows up. */
  get total() {
    return Math.min(1, this.strain);
  }

  get power() {
    return 1 - 0.42 * clamp((Math.max(this.front, this.rear) - 0.35) / 0.65, 0, 1);
  }

  /** Positive pulls to the right, like steering. */
  get pull() {
    return clamp((this.right - this.left) * 0.09 + (this.headR ? 0 : 0.02) - (this.headL ? 0 : 0.02), -0.1, 0.1);
  }

  /** How badly the engine is overheating, 0..1. */
  get smoke() {
    return clamp((Math.max(this.front, this.rear) * 0.6 + this.total * 0.7 - 0.5) / 0.6, 0, 1);
  }

  /** x, z: where the car was struck, in its own metres (+x is its left). Returns how hard it was, 0..1. */
  hit(x, z, impact) {
    const force = clamp((impact - 2.4) / 27, 0, 1) ** 1.15; // a scrape costs little, a crash a lot
    if (force <= 0) return 0;
    this.hits++;
    this.strain += wear(force) * this.frail;
    const end = clamp((Math.abs(z) - 0.9) / 1.2, 0, 1);
    const flank = clamp(Math.abs(x) / 0.9, 0, 1) * (1 - end * 0.6);
    const add = (k, v) => (this[k] = Math.min(1, this[k] + v * Math.sqrt(this.frail)));
    add(z > 0 ? 'front' : 'rear', force * end * 1.05);
    add(x > 0 ? 'left' : 'right', force * flank * 1.05);
    if (end > 0.4) {
      const lamps = z > 0 ? 'head' : 'tail';
      if (force > 0.2 && x > -0.35) this[`${lamps}L`] = false;
      if (force > 0.2 && x < 0.35) this[`${lamps}R`] = false;
    }
    if (force > 0.12 && flank > 0.4 && z > -0.6) this[x > 0 ? 'mirrorL' : 'mirrorR'] = false;
    if (this.rear > 0.42) this.wing = false;
    if (force > 0.22 && z > -0.5) this.crack = Math.min(1, this.crack + force * 0.9);
    return force;
  }
}

/** Soot: what fire leaves of a car's paint. Call with false to have it as new. */
export function char(paint, on) {
  paint.userData.fresh ??= { roughness: paint.roughness, metalness: paint.metalness, clearcoatRoughness: paint.clearcoatRoughness, envMapIntensity: paint.envMapIntensity };
  Object.assign(paint, on ? { roughness: 0.96, metalness: 0, clearcoatRoughness: 1, envMapIntensity: 0.25 } : paint.userData.fresh);
  // Never quite zero while there was any: that would call for another shader.
  if (paint.clearcoat > 0) paint.clearcoat = on ? 0.02 : 1;
}

/** Dents a set of meshes in place, and can put them back as they were. */
export class Panels {
  /** meshes: those marked scuff carry a colour attribute that wears down to primer. */
  constructor(meshes) {
    this.parts = meshes.map((mesh) => {
      const g = mesh.geometry;
      const n = g.attributes.position.count;
      const scuff = !!mesh.userData.scuff;
      if (scuff) {
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
        mesh.material.vertexColors = true;
      }
      return { g, scuff, pos: g.attributes.position.array.slice(), nor: g.attributes.normal.array.slice() };
    });
    this.dirty = false;
  }

  dent(x, y, z, force) {
    this.dirty = true;
    const r = 0.5 + force * 0.75;
    const depth = 0.05 + force * 0.34;
    // Pushed towards the middle of the car.
    const to = new THREE.Vector3(-x, (0.55 - y) * 0.4, z > 1 ? -1.6 : z < -1 ? 1.6 : -z * 0.2).normalize();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    for (const p of this.parts) {
      const pos = p.g.attributes.position.array;
      const nor = p.g.attributes.normal.array;
      const col = p.scuff ? p.g.attributes.color.array : null;
      const index = p.g.index?.array;
      const moved = new Uint8Array(pos.length / 3);
      let any = false;
      for (let i = 0; i < pos.length; i += 3) {
        const [ox, oy, oz] = [p.pos[i], p.pos[i + 1], p.pos[i + 2]];
        const d = Math.hypot(ox - x, (oy - y) * 0.8, oz - z);
        if (d > r) continue;
        const k = (1 - d / r) ** 1.4;
        // Metal folds: a coarse crumple that depends only on where the point was, so panels stay joined.
        const fold = Math.sin(ox * 23 + oz * 17) * Math.sin(oy * 29 + oz * 11) * 0.045 * force * Math.min(1, k * 2);
        const push = depth * k;
        for (let c = 0; c < 3; c++) {
          const axis = c === 0 ? to.x : c === 1 ? to.y : to.z;
          const v = pos[i + c] + axis * push + p.nor[i + c] * fold;
          pos[i + c] = clamp(v, p.pos[i + c] - 0.42, p.pos[i + c] + 0.42);
        }
        if (col) {
          const wear = clamp(k * (0.35 + force) * (0.6 + 0.7 * Math.abs(Math.sin(ox * 61 + oy * 97) * Math.sin(oz * 53 + oy * 41))) * 1.5 - 0.3, 0, 0.85);
          for (let c = 0; c < 3; c++) col[i + c] = Math.min(col[i + c], 1 - wear * [0.72, 0.74, 0.74][c]);
        }
        moved[i / 3] = 1;
        any = true;
      }
      if (!any) continue;
      // Creases catch the light: faces that moved get their own flat normal, mixed with the old one.
      const count = index ? index.length : pos.length / 3;
      const at = (k) => (index ? index[k] : k);
      for (let t = 0; t < count; t += 3) {
        const [a, b, c] = [at(t), at(t + 1), at(t + 2)];
        if (!(moved[a] || moved[b] || moved[c])) continue;
        e1.set(pos[b * 3] - pos[a * 3], pos[b * 3 + 1] - pos[a * 3 + 1], pos[b * 3 + 2] - pos[a * 3 + 2]);
        e2.set(pos[c * 3] - pos[a * 3], pos[c * 3 + 1] - pos[a * 3 + 1], pos[c * 3 + 2] - pos[a * 3 + 2]);
        e1.cross(e2);
        const l = e1.length();
        if (l < 1e-9) continue;
        e1.multiplyScalar(1 / l);
        for (const q of [a, b, c]) {
          const j = q * 3;
          const flip = e1.x * p.nor[j] + e1.y * p.nor[j + 1] + e1.z * p.nor[j + 2] < -0.2 ? -1 : 1;
          const m = 0.55;
          const nx = nor[j] * (1 - m) + e1.x * flip * m;
          const ny = nor[j + 1] * (1 - m) + e1.y * flip * m;
          const nz = nor[j + 2] * (1 - m) + e1.z * flip * m;
          const s = 1 / (Math.hypot(nx, ny, nz) || 1);
          nor[j] = nx * s;
          nor[j + 1] = ny * s;
          nor[j + 2] = nz * s;
        }
      }
      p.g.attributes.position.needsUpdate = true;
      p.g.attributes.normal.needsUpdate = true;
      if (col) p.g.attributes.color.needsUpdate = true;
    }
  }

  restore() {
    if (!this.dirty) return;
    this.dirty = false;
    for (const p of this.parts) {
      p.g.attributes.position.array.set(p.pos);
      p.g.attributes.normal.array.set(p.nor);
      p.g.attributes.position.needsUpdate = p.g.attributes.normal.needsUpdate = true;
      if (p.scuff) {
        p.g.attributes.color.array.fill(1);
        p.g.attributes.color.needsUpdate = true;
      }
    }
  }
}
