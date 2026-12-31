// A road that runs from one place to another, up and down a mountain: the counterpart of the circuit in track.js.
//
// There is one carriageway, one-way for the day of the race, and no laps. The race line C is the road itself, measured from the
// line the race starts at, so that s = 0 at the line, negative on the grid. The road may pass over or under itself:
// a car is always looked for close to where it was a moment ago, never by its place on the plan alone.

import * as THREE from 'three';
import { CAMBER, CELL, GRID, Path, soften, squeeze, STEP } from './track.js';

const { clamp } = THREE.MathUtils;

/** Looks a number up in a table of [s, value], sorted by s, with soft corners. */
export function table(rows) {
  return (s) => {
    if (s <= rows[0][0]) return rows[0][1];
    for (let i = 1; i < rows.length; i++) {
      if (s > rows[i][0]) continue;
      const [a, u] = rows[i - 1];
      const [b, v] = rows[i];
      const t = (s - a) / (b - a);
      return u + (v - u) * t * t * (3 - 2 * t);
    }
    return rows.at(-1)[1];
  };
}

/** The road seen from the line: arc lengths start there. */
class Leg {
  constructor(path, half) {
    this.path = path;
    this.half = half;
    this.line = 0;
  }

  at(s, lat = 0, out = {}) {
    const ps = clamp(s + this.line, 0, this.path.length - 0.01);
    this.path.at(ps, lat, out);
    out.ps = ps;
    out.dir = 1;
    out.turn = null;
    return out;
  }

  project(x, z, hint = -1, out = {}) {
    const p = this.path;
    let best = 0;
    let bd = Infinity;
    const a = hint < 0 ? 0 : Math.max(0, hint - 14);
    const b = hint < 0 ? p.n - 1 : Math.min(p.n - 1, hint + 14);
    for (let i = a; i <= b; i++) {
      const d = (p.x[i] - x) ** 2 + (p.z[i] - z) ** 2;
      if (d < bd) [bd, best] = [d, i];
    }
    const [dx, dz] = [x - p.x[best], z - p.z[best]];
    const wide = squeeze({ k: p.k[best] }, dx * p.rx[best] + dz * p.rz[best]);
    const s = clamp(p.s[best] + (dx * p.tx[best] + dz * p.tz[best]) / wide, 0, p.length - 0.01) - this.line;
    this.at(s, 0, out);
    out.lat = (x - out.x) * out.rx + (z - out.z) * out.rz;
    out.s = s;
    out.hint = best;
    return out;
  }

  camber(x, z, lat) {
    return CAMBER * Math.max(0, 1 - Math.abs(lat) / this.half);
  }
}

export class OpenTrack {
  constructor(def) {
    this.def = def;
    this.open = true;
    this.hills = true; // gradients count in full
    this.half = def.roadHalf;
    const curve = new THREE.CatmullRomCurve3(def.line.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    curve.arcLengthDivisions = def.line.length * 12;
    const length = curve.getLength();
    const n = Math.floor(length / STEP) + 1;
    const pts = curve.getSpacedPoints(n - 1);
    const height = table(def.heights);
    const xs = Float32Array.from(pts, (p) => p.x);
    const zs = Float32Array.from(pts, (p) => p.z);
    let ys = Float32Array.from(pts, (_, i) => height((i * length) / (n - 1)));
    for (let pass = 0; pass < 3; pass++) ys = soften(ys, 7);
    this.P = this.O = this.axis = new Path(xs, zs, ys);
    this.length = this.P.length;
    this.ref = this.P.s;
    this.turns = [];
    this.gateS = 0;
    this.grid = -GRID;
    this.laps = 1;
    this.C = new Leg(this.P, this.half);
    this.#index();
    this.setRoute(Object.keys(def.routes)[0]);
  }

  /** Which stretch of the road the race is run over: a key of def.routes. */
  setRoute(key) {
    const { def, P } = this;
    this.route = def.routes[key] ? key : Object.keys(def.routes)[0];
    const { from, to } = def.routes[this.route];
    this.startS = from;
    this.finishS = to;
    this.C.line = from;
    this.lap = this.goal = to - from;
    this.joints = { line: from };
    this.span = [P.indexAt(from), P.indexAt(to)]; // the samples that belong on the map
    const within = (l) => l.at > from + 60 && l.at < to - 60;
    this.checkpoints = def.checkpoints.filter(within).map((c) => ({ name: c.name, s: c.at - from, ps: c.at, dir: 1 }));
    this.landmarks = def.landmarks.filter((l) => l.at >= from - 60 && l.at <= to).map((l) => {
      const p = P.at(l.at);
      return { ...l, s: l.at, x: p.x, z: p.z };
    });
  }

  setLaps() {
    this.laps = 1;
  }

  lapOf() {
    return 1;
  }

  progress(s) {
    return clamp(s / this.lap, 0, 1);
  }

  onto(ps) {
    return ps - this.C.line;
  }

  gap(a, b) {
    return b - a;
  }

  turnAt() {
    return null;
  }

  sOf(ref) {
    return ref;
  }

  #index() {
    this.cells = new Map();
    const { P } = this;
    for (let i = 0; i < P.n; i++) {
      const key = `${Math.floor(P.x[i] / CELL)},${Math.floor(P.z[i] / CELL)}`;
      if (!this.cells.has(key)) this.cells.set(key, []);
      this.cells.get(key).push(i);
    }
  }

  /** Samples of the road within about 64 m of a place. */
  around(x, z, visit) {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of this.cells.get(`${cx + a},${cz + b}`) || []) visit(i);
  }

  /** Distance on the plan from a point to the nearest edge of the road, negative on it. Exact up to about 60 m. */
  clearance(x, z, out = null) {
    const { P } = this;
    let bd = Infinity;
    this.around(x, z, (i) => {
      const d = (x - P.x[i]) ** 2 + (z - P.z[i]) ** 2;
      if (d >= bd) return;
      bd = d;
      if (out) Object.assign(out, { path: P, i });
    });
    return bd === Infinity ? 1e3 : Math.sqrt(bd) - this.half;
  }
}
