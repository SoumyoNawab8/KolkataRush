// The mountain itself: a road cut into a slope, with the hill to its right and the valley to its left.
//
// Close to the road the ground is made of strips swept along it, wall, bank and shoulder, which fit it exactly. Beyond
// them lies a coarse height field. It is worked out from the road: every stretch of road says how the hill rises on one
// side of it and falls on the other, and the nearest stretches count most.

import * as THREE from 'three';
import { table } from '../../core/openTrack.js';
import { sweep } from '../geometry.js';
import { ASPHALT_TILE } from './textures.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

const PIECE = 200; // metres of road to one mesh
const TILE = 192; // metres to one piece of hillside near the road
const FINE = 6; // metres between its points
const COARSE = 24;
const SKIRT = 9;
const REACH = 13; // how far the strips run out beyond the walls and ledges
export const SEA = -205; // height of the mist in the valley

/** Smooth noise, -1..1. */
export function noise2(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const u = (x - ix) ** 2 * (3 - 2 * (x - ix));
  const v = (z - iz) ** 2 * (3 - 2 * (z - iz));
  const h = (a, b) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  return lerp(lerp(h(ix, iz), h(ix + 1, iz), u), lerp(h(ix, iz + 1), h(ix + 1, iz + 1), u), v);
}
const rough = (x, z) => noise2(x / 95, z / 95) * 0.62 + noise2(x / 41 + 7, z / 41) * 0.28 + noise2(x / 17, z / 17 + 3) * 0.1;

/** A window along the road: 1 between a and b, fading over f metres. */
export const span = (s, a, b, f = 40) => smoothstep(s, a - f, a) * (1 - smoothstep(s, b, b + f));

export class Ground {
  /**
   * plan: { marks, rail: [[s, lat]...], railFrom, tea(s), garden(s), town(s), ledge(s, side) }
   *   ledge: metres of level ground beside the road, for houses and platforms.
   */
  constructor(track, plan) {
    this.track = track;
    this.plan = plan;
    const { P, half } = track;
    this.railLat = table(plan.rail);
    const n = P.n;
    // side 0 is the right, the hill; side 1 the left, the valley.
    this.edge = [new Float32Array(n), new Float32Array(n)]; // where the asphalt ends
    this.ledge = [new Float32Array(n), new Float32Array(n)];
    this.room = [new Float32Array(n).fill(99), new Float32Array(n).fill(99)]; // free ground before another stretch of road
    this.next = [new Float32Array(n), new Float32Array(n)]; // how much higher or lower that one lies
    for (let i = 0; i < n; i++) {
      const s = P.s[i];
      const l = s > plan.railFrom ? this.railLat(s) : 0;
      this.edge[0][i] = half + 1.5 + 2.2 * smoothstep(l, 2.5, 6.4);
      this.edge[1][i] = half + 1.5 + 2.2 * smoothstep(-l, 2.5, 6.4);
    }
    this.#neighbours();
    for (let i = 0; i < n; i++) {
      for (const side of [0, 1]) {
        // On the inside of a bend a ledge may not reach the middle of the circle.
        const inner = P.k[i] * (side ? 1 : -1) > 0 ? 0.62 / Math.abs(P.k[i]) : 99;
        const most = Math.min(inner, this.room[side][i]) - this.edge[side][i] - 1;
        this.ledge[side][i] = Math.max(0, Math.min(plan.ledge(P.s[i], side), most));
      }
    }
    for (const side of [0, 1]) this.ledge[side] = settle(this.ledge[side], 4);
    this.marks = [];
    for (let i = 0; i < n; i += 4) this.marks.push(i);
    this.near = {};
  }

  /** Where one stretch of road runs close beside another, as in the spiral. */
  #neighbours() {
    const { P, half } = this.track;
    for (let i = 0; i < P.n; i++) {
      this.track.around(P.x[i], P.z[i], (j) => {
        if (Math.abs(P.s[i] - P.s[j]) < 90) return;
        const dx = P.x[j] - P.x[i];
        const dz = P.z[j] - P.z[i];
        if (Math.abs(dx * P.tx[i] + dz * P.tz[i]) > 5) return;
        const lat = dx * P.rx[i] + dz * P.rz[i];
        const side = lat > 0 ? 0 : 1;
        const free = Math.max(half + 1, Math.abs(lat) - half - 2.4);
        if (free < this.room[side][i]) {
          this.room[side][i] = free;
          this.next[side][i] = P.y[j] - P.y[i];
        }
      });
    }
  }

  /** Whether the road crosses over or under itself here. */
  crossing(s) {
    const { over, under } = this.plan.marks;
    return Math.abs(s - over) < 13 || Math.abs(s - under) < 15;
  }

  /** Cross-section on one side: [distance from the middle of the road, height], first the wall, then the slope. */
  section(i, side) {
    const { P } = this.track;
    const { plan } = this;
    const s = P.s[i];
    const e = this.edge[side][i];
    const b = e + this.ledge[side][i];
    const n = noise2(s / 14, side * 9 + 0.5);
    const tea = plan.tea(s);
    const garden = side ? 0 : plan.garden(s);
    const blend = (a, c, k) => a.map(([l, h], j) => [lerp(l, c[j][0], k), lerp(h, c[j][1], k)]);
    let pts;
    if (!side) {
      const w = 2.7 + n * 0.7 + Math.min(1.4, this.ledge[0][i] * 0.12);
      const wild = [[b + 0.3, 0], [b + 0.5, w], [b + 0.95, w + 0.08], [b + 3, w + 1.4], [b + 5.6, w + 2.6], [b + 8, w + 3.5], [b + 10.5, w + 3.9], [b + REACH, w + 2.4]];
      const bluff = [[b + 0.4, 0], [b + 1 + n * 0.35, 3.5], [b + 1.9 + n * 0.6, 7 + n], [b + 3.6, 8.3 + n], [b + 5.6, 9.2 + n], [b + 8, 10.2 + n], [b + 10.5, 10.6 + n], [b + REACH, 9 + n]];
      const lawn = [[b + 0.35, 0], [b + 0.4, 0.5], [b + 0.85, 0.5], [b + 3, 0.75], [b + 5.6, 1.05], [b + 8, 1.3], [b + 10.5, 1.4], [b + REACH, 0.4]];
      pts = blend(blend(wild, bluff, tea), lawn, garden);
    } else {
      const deep = this.ledge[1][i] > 1 ? 1 : 0;
      const wild = [[b, 0], [b + 0.45, -0.12], [b + 0.8, -0.7], [b + 3, -2.7 + n * 0.4], [b + 5.6, -5 + n * 0.5], [b + 8, -7.2], [b + 10.5, -9], [b + REACH, -12.5]];
      const steps = [[b, 0], [b + 0.9, -0.06], [b + 1.15, -1.5], [b + 3.9, -1.7], [b + 4.2, -3.2], [b + 7.1, -3.4], [b + 7.4, -4.9], [b + REACH, -10.5]];
      const quay = [[b, 0], [b + 0.12, -5.6], [b + 0.5, -5.7], [b + 3, -7], [b + 5.6, -8.4], [b + 8, -9.8], [b + 10.5, -11.2], [b + REACH, -14.5]];
      pts = deep ? quay : blend(wild, steps, tea);
    }
    // Where the road crosses itself, and next to another stretch of it: straight walls, no slopes.
    const { over } = plan.marks;
    const dam = Math.abs(s - over) < 62;
    const lim = this.room[side][i];
    if (dam || (lim < b + 11 && this.next[side][i] < -1.5)) {
      const drop = dam ? -Math.max(5, 11.5 - Math.abs(s - over) * 0.1) : this.next[side][i] - 0.5;
      pts = pts.map(([l], j) => [j === 0 ? b : j === 1 ? b + 0.25 : Math.max(b + 0.3, Math.min(l, lim)), j === 0 ? 0 : drop - Math.max(0, j - 4) * 0.4]);
    } else if (lim < b + 11) {
      const up = this.next[side][i];
      pts = pts.map(([l, h]) => [Math.min(l, lim), Math.min(h, Math.max(0.05, up - 0.4))]);
    }
    return pts;
  }

  /** Height of the open hillside at a place. */
  open(x, z, out = {}) {
    const { P } = this.track;
    const { plan } = this;
    let sum = 0;
    let all = 0;
    let best = Infinity;
    let tea = 0;
    for (const i of this.marks) {
      const dx = x - P.x[i];
      const dz = z - P.z[i];
      const d2 = dx * dx + dz * dz;
      const d = Math.sqrt(d2) + 0.01;
      const c = (dx * P.rx[i] + dz * P.rz[i]) / d;
      const side = c > 0 ? 0 : 1;
      const w = 1 / (d2 + 160) ** 2;
      const s = P.s[i];
      const t = plan.tea(s);
      const from = this.edge[side][i] + this.ledge[side][i] + 8;
      const far = Math.max(0, d - from);
      let h;
      if (side) h = -lerp(this.ledge[1][i] > 1 ? 9.8 : 7.2, 6.2, t) - 185 * (1 - Math.exp(-far / 300));
      else {
        const g = plan.garden(s);
        h = lerp(lerp(6.2, 10.2, t), 1.3, g) + lerp(120 * (1 - Math.exp(-far / 190)), 0, g);
      }
      sum += w * (P.y[i] + h * Math.min(1, Math.abs(c) * 1.25));
      tea += w * t;
      all += w;
      if (d2 < best) best = d2;
    }
    best = Math.sqrt(best);
    let h = sum / all + rough(x, z) * Math.min(26, Math.max(0, best - 24) * 0.2);
    // The ridges end somewhere, and what is behind them sinks below the mist.
    h = lerp(h, SEA - 160, smoothstep(best, 330, 760));
    out.tea = tea / all;
    out.away = best;
    return (out.h = h);
  }

  /** The same, kept below the road and its strips. */
  field(x, z, out = {}) {
    let h = this.open(x, z, out);
    if (out.away > 60) return h;
    const { P } = this.track;
    this.track.around(x, z, (i) => {
      const dx = x - P.x[i];
      const dz = z - P.z[i];
      if (Math.abs(dx * P.tx[i] + dz * P.tz[i]) > 3.5) return;
      const lat = dx * P.rx[i] + dz * P.rz[i];
      const side = lat > 0 ? 0 : 1;
      if (Math.abs(lat) > this.edge[side][i] + this.ledge[side][i] + 5.6) return;
      h = Math.min(h, P.y[i] - (side ? 13 : 2.6));
    });
    return (out.h = h);
  }

  /** Height of whatever ground one would stand on at metres along the road and metres to its right. */
  height(s, lat) {
    const { P } = this.track;
    const i = P.indexAt(s);
    const side = lat > 0 ? 0 : 1;
    const d = Math.abs(lat);
    const y = P.y[i];
    const flat = this.edge[side][i] + this.ledge[side][i];
    if (d <= flat) return y;
    if (d < flat + 9.5) {
      const pts = this.section(i, side);
      for (let j = 1; j < pts.length; j++) {
        if (d > pts[j][0]) continue;
        const [a, u] = pts[j - 1];
        const [b, v] = pts[j];
        return y + (b - a < 1e-3 ? v : lerp(u, v, clamp((d - a) / (b - a), 0, 1)));
      }
    }
    const p = P.at(s, lat, this.near);
    return this.field(p.x, p.z);
  }

  build(kit, mat) {
    this.#strips(kit, mat);
    this.#hillside(kit, mat);
  }

  #strips(kit, mat) {
    const { P, half } = this.track;
    const { plan } = this;
    const cover = (geometry, look) => {
      const n = geometry.attributes.position.count;
      const c = new Float32Array(n * 3);
      const at = geometry.attributes.position;
      const per = n / this.rows;
      for (let i = 0; i < n; i++) c.set(look(Math.floor(i / per), at.getX(i), at.getZ(i)), i * 3);
      geometry.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return geometry;
    };
    for (let from = 0; from < P.length; from += PIECE) {
      const to = Math.min(P.length, from + PIECE);
      const i0 = P.indexAt(from);
      const i1 = Math.min(P.n - 1, P.indexAt(to) + 1);
      this.rows = i1 - i0 + 1;
      const put = (g, m, cast = false) => kit.chunk(g, m, from, to, { cast });
      put(sweep(P, [[-half, 0], [-half / 2, 0.04], [0, 0.08], [half / 2, 0.04], [half, 0]], { from, to, vScale: ASPHALT_TILE }), mat.road);
      const sides = [0, 1].map((side) => {
        const all = [];
        for (let i = i0; i <= i1; i++) all.push(this.section(i, side));
        return all;
      });
      for (const side of [0, 1]) {
        const flip = side ? (l) => l.map(([d, h]) => [-d, h]).reverse() : (l) => l;
        const cross = (i) => this.crossing(P.s[i]);
        const e = (i) => this.edge[side][i];
        // Rough asphalt out to the wall, and beyond it whatever ledge there is.
        put(sweep(P, (i) => flip([[half, 0], [e(i) + this.ledge[side][i] + 0.45, 0.02]]), { from, to, vScale: 6, uScale: 6 }), mat.apron);
        const wall = (i) => flip(sides[side][i - i0].slice(0, 3));
        const isRock = (i) => !side && plan.tea(P.s[i]) > 0.5;
        const [a, b] = [i0, i1].map(isRock);
        if (a || b) put(sweep(P, wall, { from, to, vScale: 8, uScale: 8, skip: (i) => cross(i) || !isRock(i) }), mat.rock, true);
        if (!a || !b) put(sweep(P, wall, { from, to, vScale: 4, uScale: 4, skip: (i) => cross(i) || isRock(i) }), mat.stone, true);
        const slope = sweep(P, (i) => flip(sides[side][i - i0].slice(2)), { from, to, vScale: 7, uScale: 7, skip: cross });
        put(cover(slope, (r) => {
          const s = P.s[i0 + r];
          const g = side ? 0 : plan.garden(s);
          return [1 + g * 0.5, 0.05, side ? plan.tea(s) * 0.55 : plan.tea(s) * 0.25];
        }), mat.ground);
      }
    }
  }

  #hillside(kit, mat) {
    const { P } = this.track;
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < P.n; i++) {
      x0 = Math.min(x0, P.x[i]);
      x1 = Math.max(x1, P.x[i]);
      z0 = Math.min(z0, P.z[i]);
      z1 = Math.max(z1, P.z[i]);
    }
    const M = 860;
    [x0, z0] = [x0 - M, z0 - M].map((v) => Math.floor(v / TILE) * TILE);
    const out = {};
    for (let tx = x0; tx < x1 + M; tx += TILE) {
      for (let tz = z0; tz < z1 + M; tz += TILE) {
        // How far the tile is from the road.
        const [cx, cz] = [tx + TILE / 2, tz + TILE / 2];
        let best = Infinity;
        for (const i of this.marks) {
          const d = (Math.max(0, Math.abs(P.x[i] - cx) - TILE / 2)) ** 2 + (Math.max(0, Math.abs(P.z[i] - cz) - TILE / 2)) ** 2;
          best = Math.min(best, d);
        }
        best = Math.sqrt(best);
        if (best > 760) continue;
        const step = best < 46 ? FINE : COARSE;
        kit.mesh(this.#tile(tx, tz, step, out), mat.ground).matrixAutoUpdate = false;
      }
    }
  }

  #tile(tx, tz, step, out) {
    const n = TILE / step + 1;
    const m = n + 2; // a skirt all round hides the seams between fine and coarse tiles
    const pos = new Float32Array(m * m * 3);
    const nor = new Float32Array(m * m * 3);
    const uv = new Float32Array(m * m * 2);
    const col = new Float32Array(m * m * 3);
    const h = new Float32Array((n + 2) * (n + 2));
    const tea = new Float32Array((n + 2) * (n + 2));
    const away = new Float32Array((n + 2) * (n + 2));
    for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) {
      const k = a * m + b;
      h[k] = this.field(tx + (a - 1) * step, tz + (b - 1) * step, out);
      tea[k] = out.tea;
      away[k] = out.away;
    }
    const at = (a, b) => h[clamp(a, 0, m - 1) * m + clamp(b, 0, m - 1)];
    for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) {
      const k = a * m + b;
      const [ia, ib] = [clamp(a, 1, m - 2), clamp(b, 1, m - 2)];
      const skirt = ia !== a || ib !== b;
      const x = tx + (ia - 1) * step;
      const z = tz + (ib - 1) * step;
      pos.set([x, h[ia * m + ib] - (skirt ? SKIRT : 0), z], k * 3);
      const gx = (at(ia - 1, ib) - at(ia + 1, ib)) / (2 * step);
      const gz = (at(ia, ib - 1) - at(ia, ib + 1)) / (2 * step);
      const l = Math.hypot(gx, 1, gz);
      nor.set([gx / l, 1 / l, gz / l], k * 3);
      uv.set([x / 7, z / 7], k * 2);
      const steep = Math.hypot(gx, gz);
      const near = 1 - smoothstep(away[k], 150, 300);
      col.set([0.92 + 0.16 * noise2(x / 60, z / 60), smoothstep(steep, 1.1, 2) * 0.7, smoothstep(tea[k] + noise2(x / 80 + 3, z / 80) * 0.35, 0.42, 0.62) * (0.35 + 0.65 * near)], k * 3);
    }
    const idx = [];
    for (let a = 0; a < m - 1; a++) for (let b = 0; b < m - 1; b++) {
      const k = a * m + b;
      idx.push(k, k + 1, k + m, k + 1, k + m + 1, k + m);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
  }
}

/** Smooths a list, never letting it rise above what it was. */
function settle(v, r) {
  const low = v.map((_, i) => {
    let m = Infinity;
    for (let j = Math.max(0, i - r); j <= Math.min(v.length - 1, i + r); j++) m = Math.min(m, v[j]);
    return m;
  });
  return low.map((_, i) => {
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, i - r); j <= Math.min(v.length - 1, i + r); j++) (sum += low[j]), n++;
    return sum / n;
  });
}
