// Track geometry: turns a track definition into sampled centre-lines the whole game queries.
//
// Two dual-carriageway paths are derived from one "axis" spline:
//   P = the player's carriageway (left side, India drives on the left)
//   O = the oncoming carriageway
// Axis points are [x, z, half the distance between the carriageways, height, arc length in the survey].
//
// Conventions: y is up, heading h means forward = (sin h, cos h) in (x, z), and "lat" is metres to the
// RIGHT of a path's centre-line when facing the direction of the race.

import * as THREE from 'three';

const STEP = 3; // metres between samples
const CELL = 64; // metres per cell of the lookup grid

/** Moving average that leaves the ends alone. */
function soften(a, r) {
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
    this.finishS = this.sOf(def.finishS);
    this.length = this.P.length;
    this.gateS = this.P.project(...def.gate).s;
    this.checkpoints = def.checkpoints.map((c) => ({
      name: c.name,
      s: c.at === 'gate' ? this.gateS : this.sOf(c.at),
    }));
    this.landmarks = def.landmarks.map((l) => {
      const s = l.at === 'gate' ? this.gateS : l.at === 'finish' ? this.finishS : this.sOf(l.at);
      const p = this.P.at(s);
      return { ...l, s, x: p.x, z: p.z };
    });
  }

  /** Race progress 0..1 for a given arc length. */
  progress(s) {
    return THREE.MathUtils.clamp((s - this.startS) / (this.finishS - this.startS), 0, 1);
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
