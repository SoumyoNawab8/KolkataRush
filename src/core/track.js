// Track geometry: turns a track definition into sampled centre-lines the whole game queries.
//
// Two dual-carriageway paths are derived from one "axis" spline:
//   P = the player's carriageway (left side, India drives on the left)
//   O = the oncoming carriageway
// Axis points are [x, z, half the distance between the carriageways, height, arc length in the survey].
//
// The race runs on a third path made of these two:
//   C = the circuit: out along P, round a U-turn through the median, home along O, round another one, and on again
// Its arc length is what the race is measured in. The scenery is laid out along P; every place on the circuit knows
// how far along P it lies (ps), and whether the race runs that way there (dir: 1), back (-1) or across (0).
//
// Conventions: y is up, heading h means forward = (sin h, cos h) in (x, z), and "lat" is metres to the
// RIGHT of a path's centre-line when facing the direction of the race.

import * as THREE from 'three';

export const STEP = 3; // metres between samples
export const CELL = 64; // metres per cell of the lookup grid
const ARC = 1.5; // metres between samples in a U-turn
export const GRID = 8; // metres from the player's place on the grid to the line
export const CAMBER = 0.08; // how much higher the middle of a carriageway is than its edges
const { clamp, euclideanModulo: mod } = THREE.MathUtils;

/** Moving average that leaves the ends alone. */
export function soften(a, r) {
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) {
    const w = Math.min(r, i, a.length - 1 - i);
    let sum = 0;
    for (let k = -w; k <= w; k++) sum += a[i + k];
    out[i] = sum / (w * 2 + 1);
  }
  return out;
}

export class Path {
  constructor(xs, zs, ys) {
    const n = (this.n = xs.length);
    this.x = xs;
    this.z = zs;
    this.y = ys;
    this.tx = new Float32Array(n);
    this.tz = new Float32Array(n);
    this.rx = new Float32Array(n); // right vector
    this.rz = new Float32Array(n);
    this.s = new Float32Array(n); // arc length
    this.k = new Float32Array(n); // signed curvature, + = left-hand bend
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      const dx = xs[b] - xs[a];
      const dz = zs[b] - zs[a];
      const l = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / l;
      this.tz[i] = dz / l;
      this.rx[i] = -dz / l;
      this.rz[i] = dx / l;
      if (i) this.s[i] = this.s[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
    }
    for (let i = 1; i < n - 1; i++) {
      const h0 = Math.atan2(this.tx[i - 1], this.tz[i - 1]);
      const h1 = Math.atan2(this.tx[i + 1], this.tz[i + 1]);
      let d = h1 - h0;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      this.k[i] = d / (this.s[i + 1] - this.s[i - 1]);
    }
    this.length = this.s[n - 1];
  }

  /** Index of the sample at or before arc length s. */
  indexAt(s) {
    let lo = 0;
    let hi = this.n - 2;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (this.s[m] <= s) lo = m;
      else hi = m - 1;
    }
    return lo;
  }

  /** World position and heading at arc length s, offset sideways by lat. */
  at(s, lat = 0, out = {}) {
    const i = this.indexAt(s);
    const f = (s - this.s[i]) / (this.s[i + 1] - this.s[i]);
    const j = i + 1;
    const mix = (a) => a[i] + (a[j] - a[i]) * f;
    const rx = mix(this.rx);
    const rz = mix(this.rz);
    out.x = mix(this.x) + rx * lat;
    out.z = mix(this.z) + rz * lat;
    out.y = mix(this.y);
    out.rx = rx;
    out.rz = rz;
    out.heading = Math.atan2(rz, -rx);
    out.slope = (this.y[j] - this.y[i]) / (this.s[j] - this.s[i]);
    out.k = mix(this.k);
    out.i = i;
    return out;
  }

  /** Projects a world point on to the path, searching around sample index `hint`. */
  project(x, z, hint = -1, out = {}) {
    let best = 0;
    let bd = Infinity;
    const a = hint < 0 ? 0 : Math.max(0, hint - 14);
    const b = hint < 0 ? this.n - 1 : Math.min(this.n - 1, hint + 14);
    for (let i = a; i <= b; i++) {
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    const along = (x - this.x[best]) * this.tx[best] + (z - this.z[best]) * this.tz[best];
    const s = THREE.MathUtils.clamp(this.s[best] + along, 0, this.length - 0.01);
    this.at(s, 0, out);
    out.lat = (x - out.x) * out.rx + (z - out.z) * out.rz;
    out.s = s;
    out.hint = best;
    return out;
  }
}

/** On the inside of a hairpin things are closer together than its centre-line makes them: real metres per metre of it. */
export const squeeze = ({ k }, lat) => Math.max(0.25, 1 + k * lat);

/** The circuit. Arc lengths run on from lap to lap: any s will do, before the first line or after the last. */
class Loop extends Path {
  /** points: [x, z, y, ps, dir, turn] all the way round, without repeating the first one. */
  constructor(points, half) {
    const closed = [...points, points[0]];
    const col = (k) => Float32Array.from(closed, (p) => p[k]);
    super(col(0), col(1), col(2));
    this.half = half;
    this.ps = col(3);
    this.dir = col(4);
    this.turn = closed.map((p) => p[5]);
    // The two ends are one and the same place.
    const n = this.n - 1;
    const heading = (i) => Math.atan2(this.tx[i], this.tz[i]);
    const dx = this.x[1] - this.x[n - 1];
    const dz = this.z[1] - this.z[n - 1];
    const l = Math.hypot(dx, dz);
    for (const i of [0, n]) [this.tx[i], this.tz[i], this.rx[i], this.rz[i]] = [dx / l, dz / l, -dz / l, dx / l];
    const d = heading(1) - heading(n - 1);
    this.k[0] = this.k[n] = Math.atan2(Math.sin(d), Math.cos(d)) / (this.s[1] + this.length - this.s[n - 1]);
  }

  at(s, lat = 0, out = {}) {
    s = mod(s, this.length);
    super.at(s, lat, out);
    const { i } = out;
    const f = (s - this.s[i]) / (this.s[i + 1] - this.s[i]);
    out.ps = this.ps[i] + (this.ps[i + 1] - this.ps[i]) * f;
    out.dir = this.dir[i] + (this.dir[i + 1] - this.dir[i]) * f;
    out.turn = this.turn[i];
    return out;
  }

  /** near: an arc length known to be close by, so that the answer comes out in the same lap. */
  project(x, z, hint = -1, out = {}, near = 0) {
    const n = this.n - 1;
    let best = 0;
    let bd = Infinity;
    for (let q = hint < 0 ? 0 : hint - 14, end = hint < 0 ? n - 1 : hint + 14; q <= end; q++) {
      const i = mod(q, n);
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    const [dx, dz] = [x - this.x[best], z - this.z[best]];
    // Towards the middle of a tight bend the same step covers more of the centre-line.
    const wide = squeeze({ k: this.k[best] }, dx * this.rx[best] + dz * this.rz[best]);
    const s = this.s[best] + (dx * this.tx[best] + dz * this.tz[best]) / wide;
    this.at(s, 0, out);
    out.lat = (x - out.x) * out.rx + (z - out.z) * out.rz;
    out.s = s + Math.round((near - s) / this.length) * this.length;
    out.hint = best;
    return out;
  }

  /** Height of the asphalt above the level of its edges. A U-turn crosses both carriageways and the flat gap between them. */
  camber(x, z, lat, turn) {
    const off = turn ? Math.abs(Math.abs((x - turn.x) * turn.rx + (z - turn.z) * turn.rz) - turn.radius) : Math.abs(lat);
    return CAMBER * Math.max(0, 1 - off / this.half);
  }
}

export class Track {
  constructor(def) {
    this.def = def;
    this.half = def.roadHalf;

    const curve = new THREE.CatmullRomCurve3(
      def.axis.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      false,
      'centripetal'
    );
    curve.arcLengthDivisions = def.axis.length * 160;
    const length = curve.getLength();
    const n = Math.floor(length / STEP) + 1;
    const pts = curve.getSpacedPoints(n - 1);
    const du = length / (n - 1);

    const col = () => new Float32Array(n);
    const ax = col(), az = col();
    let y = col(), sep = col();
    this.ref = col(); // survey arc length of every sample, for looking up mapped features
    for (let i = 0; i < n; i++) {
      ax[i] = pts[i].x;
      az[i] = pts[i].z;
      const t = curve.getUtoTmapping(i / (n - 1)) * (def.axis.length - 1);
      const k = Math.min(def.axis.length - 2, Math.floor(t));
      const mix = (j) => def.axis[k][j] + (def.axis[k + 1][j] - def.axis[k][j]) * (t - k);
      sep[i] = mix(2);
      y[i] = mix(3);
      this.ref[i] = mix(4);
    }
    for (let pass = 0; pass < 3; pass++) {
      y = soften(y, 5);
      sep = soften(sep, 5);
    }
    this.axis = new Path(ax, az, y);

    const side = (sign) => {
      const x = col(), z = col();
      for (let i = 0; i < n; i++) {
        x[i] = ax[i] + this.axis.rx[i] * sep[i] * sign;
        z[i] = az[i] + this.axis.rz[i] * sep[i] * sign;
      }
      return new Path(x, z, y);
    };
    this.P = side(-1);
    this.O = side(1);
    this.#index();

    this.startS = this.sOf(def.startS);
    this.finishS = this.sOf(def.finishS); // the far end
    this.length = this.P.length;
    this.gateS = this.P.project(...def.gate).s;
    this.#circuit(def.turns);
    this.lap = this.C.length;
    this.grid = -GRID; // where the player starts, before the line
    this.setLaps(1);
    // s counts from the line at the start of each lap, ps along P.
    this.checkpoints = def.checkpoints.map((c) => {
      const [far] = this.turns;
      if (c.at === 'turn') return { name: c.name, s: far.s, ps: far.ps, dir: 0 };
      const ps = c.at === 'gate' ? this.gateS : this.sOf(c.at);
      const dir = c.home ? -1 : 1;
      return { name: c.name, s: this.onto(ps, dir), ps, dir };
    });
    this.landmarks = def.landmarks.map((l) => {
      const s = l.at === 'gate' ? this.gateS : this.sOf(l.at);
      const p = this.P.at(s);
      return { ...l, s, x: p.x, z: p.z };
    });
  }

  /** Joins the two carriageways into a circuit. turns: { far, home }, where the median is crossed, in survey metres. */
  #circuit({ far, home }) {
    const { P, O, axis } = this;
    const line = this.startS + GRID;
    const points = [];
    const turn = (ref, sign) => {
      const i = P.indexAt(this.sOf(ref) + STEP / 2);
      const radius = Math.hypot(P.x[i] - axis.x[i], P.z[i] - axis.z[i]);
      return { i, ps: P.s[i], sign, radius, x: axis.x[i], z: axis.z[i], tx: axis.tx[i] * sign, tz: axis.tz[i] * sign, rx: axis.rx[i], rz: axis.rz[i] };
    };
    const ends = (this.turns = [turn(far, 1), turn(home, -1)]);
    const round = (t) => {
      const n = Math.ceil((Math.PI * t.radius) / ARC);
      for (let k = 1; k < n; k++) {
        const a = (Math.PI * k) / n;
        const [across, on] = [-Math.cos(a) * t.radius * t.sign, Math.sin(a) * t.radius];
        points.push([t.x + t.rx * across + t.tx * on, t.z + t.rz * across + t.tz * on, axis.y[t.i], t.ps + on * t.sign, Math.cos(a) * t.sign, t]);
      }
    };
    const on = (path, i, dir) => points.push([path.x[i], path.z[i], path.y[i], P.s[i], dir, null]);
    const first = P.at(line);
    points.push([first.x, first.z, first.y, line, 1, null]);
    const next = P.indexAt(line) + 1;
    for (let i = P.s[next] - line < 1 ? next + 1 : next; i <= ends[0].i; i++) on(P, i, 1);
    round(ends[0]);
    const back = points.length;
    for (let i = ends[0].i; i >= ends[1].i; i--) on(O, i, -1);
    round(ends[1]);
    const last = points.length;
    for (let i = ends[1].i; line - P.s[i] > 1; i++) on(P, i, 1);
    this.C = new Loop(points, this.half);
    this.joints = { line, back: this.C.s[back], last: this.C.s[last] };
    // The middle of each U-turn, measured along the circuit.
    ends[0].s = this.C.s[back] - (Math.PI * ends[0].radius) / 2;
    ends[1].s = this.C.s[last] - (Math.PI * ends[1].radius) / 2;
  }

  /** Place on the circuit beside arc length ps of P, on the way out (dir 1) or back (-1). Null beyond the U-turns. */
  onto(ps, dir) {
    const { P, O, turns: [far, home], joints: { line, back, last } } = this;
    if (ps > far.ps || ps < home.ps) return null;
    if (dir > 0) return ps >= line ? ps - line : last + ps - home.ps;
    const i = P.indexAt(ps);
    const f = (ps - P.s[i]) / (P.s[i + 1] - P.s[i]);
    return back + O.s[far.i] - (O.s[i] + (O.s[i + 1] - O.s[i]) * f);
  }

  /** How far it is from a to b along the circuit: the short way round, negative when b lies behind. */
  gap(a, b) {
    return mod(b - a + this.lap / 2, this.lap) - this.lap / 2;
  }

  /** The U-turn whose tarmac covers a world point, or null. margin: metres around it. */
  turnAt(x, z, margin = 0) {
    return this.turns.find((t) => {
      const [dx, dz] = [x - t.x, z - t.z];
      const on = dx * t.tx + dz * t.tz;
      return on > -Math.min(margin, 0.5) && Math.hypot(dx, dz) < t.radius + this.half + margin;
    }) || null;
  }

  setLaps(n) {
    this.laps = n;
    this.goal = n * this.lap;
  }

  /** The lap that race distance s falls in, from 1. */
  lapOf(s) {
    return clamp(Math.floor(s / this.lap) + 1, 1, this.laps);
  }

  /** Progress 0..1 through the present lap. */
  progress(s) {
    return clamp(s / this.lap - (this.lapOf(s) - 1), 0, 1);
  }

  /** Player arc length for an arc length measured in the map survey. */
  sOf(ref) {
    let i = 0;
    let j = this.ref.length - 1;
    while (j - i > 1) {
      const m = (i + j) >> 1;
      if (this.ref[m] <= ref) i = m;
      else j = m;
    }
    const f = (ref - this.ref[i]) / (this.ref[j] - this.ref[i]);
    return this.P.s[i] + (this.P.s[j] - this.P.s[i]) * f;
  }

  /** Grid of road samples, so distance queries stay cheap however many props ask. */
  #index() {
    this.cells = new Map();
    for (const p of [this.P, this.O]) {
      for (let i = 0; i < p.n; i++) {
        const key = `${Math.floor(p.x[i] / CELL)},${Math.floor(p.z[i] / CELL)}`;
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(p, i);
      }
    }
  }

  /**
   * Distance from a world point to the nearest edge of either carriageway (negative = on the road).
   * Exact up to about 60 m; anything further away just reports a large number.
   */
  clearance(x, z, out = null) {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    let bd = Infinity;
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        const c = this.cells.get(`${cx + a},${cz + b}`);
        if (!c) continue;
        for (let k = 0; k < c.length; k += 2) {
          const p = c[k];
          const i = c[k + 1];
          const dx = x - p.x[i];
          const dz = z - p.z[i];
          const along = Math.min(STEP / 2, Math.max(-STEP / 2, dx * p.tx[i] + dz * p.tz[i]));
          const d = dx * dx + dz * dz - 2 * along * (dx * p.tx[i] + dz * p.tz[i]) + along * along;
          if (d < bd) {
            bd = d;
            if (out) {
              out.path = p;
              out.i = i;
            }
          }
        }
      }
    }
    return bd === Infinity ? 1e3 : Math.sqrt(Math.max(0, bd)) - this.half;
  }
}
