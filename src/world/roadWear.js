// The state of the road: cracks, tar repairs, potholes, manholes, gutter grates, rubber and painted words, laid on
// the asphalt as pictures that follow its camber.

import * as THREE from 'three';
import { LAMP_SPACING } from './geometry.js';
import { WEAR } from './textures.js';
import { makeRng } from '../core/rng.js';

const CHUNK = 260;

/** Lays wear on both carriageways between two points. Returns the potholes a wheel can drop into, along the circuit: [{ s, lat, r }]. */
export function roadWear(kit, from, to) {
  const { P, O, half } = kit.track;
  const rng = makeRng(4711);
  const chunks = new Map();
  const holes = [];

  /** One picture, w across and l along the road, turned by yaw. */
  const lay = (name, path, s, lat, w, l, yaw = 0, tone = 1) => {
    if (s < 6 || s > path.length - 6) return;
    const key = Math.floor((path === O ? P.s[path.indexAt(s)] : s) / CHUNK);
    if (!chunks.has(key)) chunks.set(key, { pos: [], nor: [], uv: [], uv1: [], col: [], idx: [] });
    const g = chunks.get(key);
    const t = WEAR.indexOf(name);
    const nx = w > 2 ? Math.ceil(w / 1.6) : 1;
    const nz = l > 4 ? Math.ceil(l / 3) : 1;
    const o = g.pos.length / 3;
    const c = Math.cos(yaw);
    const n = Math.sin(yaw);
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const a = (i / nx - 0.5) * w;
        const b = (j / nz - 0.5) * l;
        const x = Math.max(-half + 0.02, Math.min(half - 0.02, lat + a * c - b * n));
        const z = s + a * n + b * c;
        const p = path.at(z, x);
        // The same three facets as the carriageway itself.
        const k = Math.abs(x) / half;
        const y = k < 0.5 ? 0.08 - 0.06 * k : 0.1 * (1 - k);
        g.pos.push(p.x, p.y + y + 0.006, p.z);
        g.nor.push(0, 1, 0);
        // The player looks along the road: the top of a picture lies further ahead.
        g.uv.push(((t % 4) + i / nx) / 4, 1 - (Math.floor(t / 4) + 1 - j / nz) / 4);
        g.uv1.push(((path === O ? -x : x) + 24) / 48, (path === O ? P.s[p.i] : z) / LAMP_SPACING);
        g.col.push(tone, tone, tone);
      }
    }
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const v = o + j * (nx + 1) + i;
        g.idx.push(v, v + 1, v + nx + 1, v + 1, v + nx + 2, v + nx + 1);
      }
    }
  };

  const LANES = [-5.25, -1.75, 1.75, 5.25];
  for (const path of [P, O]) {
    const end = path === O ? O.s[P.indexAt(to)] : to;
    for (let s = from; s < end; s += 9) {
      const i = path.indexAt(s);
      const deck = path.y[i] > 0.12;
      // Long stretches are in fair repair, others have seen a few monsoons.
      const poor = Math.max(0, 0.5 + 0.5 * Math.sin(s * 0.0081 + (path === O ? 2 : 0)) + 0.4 * Math.sin(s * 0.023) - 0.25);
      const at = () => s + rng() * 9;
      const lane = () => rng.pick(LANES);
      if (rng() < 0.18 + 0.4 * poor) lay('crackLong', path, at(), lane() + rng.range(-1.5, 1.5), 1.6, rng.range(4, 9), rng.range(-0.06, 0.06));
      if (rng() < 0.12 + 0.3 * poor) lay('crackAcross', path, at(), rng.range(-4, 4), rng.range(4, 8), 2.6, rng.range(-0.15, 0.15));
      if (rng() < 0.32 * poor) lay('alligator', path, at(), lane() + rng.pick([-0.8, 0.8]), rng.range(1.2, 2.2), rng.range(2.2, 5));
      if (rng() < 0.05 + 0.12 * poor) lay(rng() < 0.5 ? 'patch' : 'patchOld', path, at(), lane() + rng.range(-0.6, 0.6), rng.range(1.4, 3), rng.range(1.8, 5.5), rng.range(-0.04, 0.04));
      if (rng() < 0.12) lay('oil', path, at(), lane(), rng.range(0.8, 1.7), rng.range(1, 2.6));
      if (rng() < 0.045) lay('skid', path, at(), lane(), 1.9, rng.range(9, 22), rng.range(-0.05, 0.05));
      if (rng() < 0.35) lay('sand', path, at(), rng.pick([-1, 1]) * (half - rng.range(0.4, 0.9)), 1.7, rng.range(3, 7));
      if (deck) continue;
      if (rng() < 0.016) lay('trench', path, at(), 0, half * 2 - 0.1, 1.5);
      if (rng() < 0.075) lay('manhole', path, at(), rng.pick([-3.5, 0, 3.5]) + rng.range(-0.5, 0.5), 0.86, 0.86, rng() * 6);
      if (rng() < 0.2 * poor) {
        const [q, l, r] = [at(), lane() + rng.pick([-1, 1]) * rng.range(0.5, 1.3), rng.range(0.55, 1.05)];
        lay('alligator', path, q, l, r * 3, r * 4);
        lay('pothole', path, q, l, r * 1.6, r * rng.range(1.5, 2.1), rng() * 0.5);
        const lap = kit.track.onto(path === P ? q : P.s[O.indexAt(q)] + q - O.s[O.indexAt(q)], path === P ? 1 : -1);
        if (lap !== null) holes.push({ s: lap, lat: path === P ? l : -l, r: r * 0.62 });
      }
    }
    // Storm drains along both gutters.
    for (let s = from + 7; s < end; s += 24) for (const e of [-1, 1]) lay('grate', path, s, e * (half - 0.27), 0.5, 0.7);
  }
  for (const s of kit.junctions || []) {
    LANES.forEach((l, i) => {
      for (const back of [26, 52]) lay(i === 0 ? 'arrowLeft' : 'arrow', P, s - back, l, 1.5, 4.6);
      const o = O.s[P.indexAt(s)];
      lay(i === 0 ? 'arrowLeft' : 'arrow', O, o + 26, -l, 1.5, 4.6, Math.PI);
    });
    for (const l of [-5.25, -1.75]) lay('dhire', P, s - 78, l, 2.5, 4.4);
    for (const l of [1.75, 5.25]) lay('slow', P, s - 78, l, 2.5, 4.4);
    for (const l of [-1.75, 1.75]) lay('skid', P, s - 17, l + rng.range(-0.3, 0.3), 1.9, rng.range(8, 14));
  }

  for (const [key, g] of chunks) {
    const geo = new THREE.BufferGeometry();
    for (const [name, size, src] of [['position', 3, g.pos], ['normal', 3, g.nor], ['uv', 2, g.uv], ['uv1', 2, g.uv1]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(src, size));
    geo.setIndex(g.idx);
    kit.chunk(geo, kit.mat.wear, key * CHUNK, (key + 1) * CHUNK, { cast: false });
  }
  return holes.sort((a, b) => a.s - b.s);
}
