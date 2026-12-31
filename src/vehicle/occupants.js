// The people inside: whoever sits behind the glass of a car, a jeep or a bus. The panes of the vehicles are dark and
// closed, so nobody can really be seen through them. Instead a true head and shoulders, with its face, is pressed almost
// flat and laid on the outside of the pane, darkened as tinted glass would, and cut off where the pane ends.

import { outfit, seat } from '../world/figure.js';

const CELL = 0.03;
const PROUD = 0.012; // metres in front of the glass
const DEEP = 0.05; // what is left of the depth of a body

/**
 * What of a vehicle is seen from one side, as a map of its outermost surface.
 * side: 0 from the front, 1 from its left (+x), -1 from its right. u runs along x or z, v is the height.
 */
function facade(geometry, side) {
  const { position: P, color: C } = geometry.attributes;
  const index = geometry.index;
  const n = index ? index.count : P.count;
  const cells = new Map();
  const at = (i) => (side ? [P.getZ(i), P.getY(i), P.getX(i) * side] : [P.getX(i), P.getY(i), P.getZ(i)]);
  for (let t = 0; t < n; t += 3) {
    const [i, j, k] = [0, 1, 2].map((e) => (index ? index.getX(t + e) : t + e));
    const [a, b, c] = [at(i), at(j), at(k)];
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-7 || Math.max(a[1], b[1], c[1]) < 0.75) continue;
    const glass = [i, j, k].every((e) => C.getZ(e) < 0.03 && C.getZ(e) > C.getX(e) * 1.8);
    // Depth over the plane of the triangle: d = d0 + du * u + dv * v.
    const du = ((b[2] - a[2]) * (c[1] - a[1]) - (c[2] - a[2]) * (b[1] - a[1])) / area;
    const dv = ((c[2] - a[2]) * (b[0] - a[0]) - (b[2] - a[2]) * (c[0] - a[0])) / area;
    const d0 = a[2] - du * a[0] - dv * a[1];
    const [u0, u1] = [Math.min(a[0], b[0], c[0]), Math.max(a[0], b[0], c[0])];
    const [v0, v1] = [Math.min(a[1], b[1], c[1]), Math.max(a[1], b[1], c[1])];
    for (let x = Math.ceil(u0 / CELL); x <= u1 / CELL; x++) for (let y = Math.ceil(v0 / CELL); y <= v1 / CELL; y++) {
      const [u, v] = [x * CELL, y * CELL];
      const w1 = ((u - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (v - a[1])) / area;
      const w2 = ((b[0] - a[0]) * (v - a[1]) - (u - a[0]) * (b[1] - a[1])) / area;
      if (w1 < -1e-4 || w2 < -1e-4 || w1 + w2 > 1.0001) continue;
      const d = d0 + du * u + dv * v;
      if (d < 0) continue;
      const key = x * 10000 + y;
      const old = cells.get(key);
      if (!old || d > old.d) cells.set(key, { d, glass, d0, du, dv });
    }
  }
  /** The pane at a point: its depth there, or null where there is none. */
  return (u, v) => {
    const c = cells.get(Math.round(u / CELL) * 10000 + Math.round(v / CELL));
    return c && c.glass ? c.d0 + c.du * u + c.dv * v : null;
  };
}

/**
 * Heads and shoulders behind the panes of a vehicle, for together().
 *   front: [[x, height of the eyes]...], the first of them drives; flank: [[z, height of the eyes]...] at both sides
 *   pool: kinds of people; full: how many of the side seats are taken
 */
export function occupants(geometry, { front = [], flank = [], pool, rng, full = 0.75, size = 1 }) {
  const out = [];
  const view = {};
  const place = (side, u, eyes, driver) => {
    const pane = (view[side] ??= facade(geometry, side));
    const kind = driver ? rng.pick(pool.filter((k) => k.startsWith('man'))) : rng.pick(pool);
    const p = seat({
      kind, wear: outfit(kind, rng), at: side ? [0, eyes - 0.675 * size, u] : [u, eyes - 0.675 * size, 0], size, upper: true, shade: 0.42, own: rng(),
      // Seen from the side they look ahead, but turned enough to the window for the face to show.
      yaw: side ? side * 0.55 : 0, look: side ? side * rng.range(0, 0.6) : rng.range(-0.15, 0.15),
      hands: driver ? [[0.2, 0.3, 0.4], [-0.2, 0.3, 0.4]] : [[0.12, 0.1, 0.25], [-0.12, 0.1, 0.25]],
    });
    const axis = side ? 0 : 2;
    const { position } = p;
    let most = -Infinity;
    for (let i = 0; i < position.length; i += 3) most = Math.max(most, position[i + axis] * (side || 1));
    const keep = [];
    for (let t = 0; t < position.length / 3; t += 3) {
      const d = [0, 1, 2].map((e) => {
        const i = (t + e) * 3;
        return pane(side ? position[i + 2] : position[i], position[i + 1]);
      });
      if (d.some((v) => v === null)) continue;
      for (let e = 0; e < 3; e++) {
        const i = (t + e) * 3;
        const back = most - position[i + axis] * (side || 1);
        position[i + axis] = (d[e] + PROUD + DEEP * Math.exp(-back * 5) - DEEP * 0.3) * (side || 1);
        keep.push(t + e);
      }
    }
    // Pressed flat, a head can no longer turn: it would come through the glass.
    for (let i = 3; i < p.aRest.length; i += 4) p.aRest[i] = 0;
    const cut = {};
    for (const [name, k] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['aOne', 4], ['aTwo', 4], ['aRest', 4], ['aNod', 4]]) {
      cut[name] = [];
      for (const v of keep) for (let e = 0; e < k; e++) cut[name].push(p[name][v * k + e]);
    }
    if (keep.length) out.push(cut);
  };
  front.forEach(([x, eyes], i) => place(0, x, eyes, i === 0));
  for (const side of [1, -1]) for (const [z, eyes, always] of flank) if (always || rng() < full) place(side, z, eyes, always);
  return out;
}
