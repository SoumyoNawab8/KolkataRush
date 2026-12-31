// Shops of the hill bazaars: rooms open to the road, with a painted back wall, a counter and what is for sale. Each is
// one bay of a house (see town.js) and is given in its metres: x along the road, y up, z towards the road.

import * as THREE from 'three';
import { STOREY } from './facades.js';
import { SHOP_COLS, SHOP_KINDS, SHOP_ROWS, SHOP_SIGN } from './textures.js';

const DEEP = 1.7; // metres from the pavement to the back wall
const FLOOR = 0.17;
const SIGN = STOREY * SHOP_SIGN; // height of the name board
const WOOL = ['#b3202e', '#e9a63a', '#2a5b9c', '#efe7da', '#2f7a5a', '#6a2f7c', '#d8638c', '#1f2a3a', '#c9b48a'];
const SACK = ['#cbb78c', '#d8c9a4', '#bfa878'];
const GRAIN = ['#e8dcc0', '#c98a2e', '#8c4a22', '#d9c24a', '#7a2a1c'];
const CRATE = ['#9a6f42', '#86603a', '#a87c4c'];
const FRUIT = [['#d8641e', '#e07a2a'], ['#b3221c', '#cf3a24'], ['#4d7a2a', '#6a9a34'], ['#e8c23a', '#d9ac28'], ['#efe9d8', '#dcd2b8'], ['#5a2a4a', '#6d3558']];

/** A part of picture n of the painted sheet, from v0 to v1 counted from the bottom of it. */
export function pane(n, w, h, v0 = 0, v1 = 1) {
  const g = new THREE.PlaneGeometry(w, h);
  const { uv } = g.attributes;
  const [c, r] = [n % SHOP_COLS, Math.floor(n / SHOP_COLS)];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (c + 0.004 + uv.getX(i) * 0.992) / SHOP_COLS, 1 - (r + 1 - (v0 + uv.getY(i) * (v1 - v0))) / SHOP_ROWS);
  return g;
}

const ball = (r) => new THREE.IcosahedronGeometry(r, 0);

/** What stands and hangs in a shop of each kind. b: the lot; w: width; x: middle of the shop. */
const STOCK = {
  /** Groceries: jars along the counter, open sacks before it, strings of packets from the lintel. */
  jar(b, rng, x, w, put) {
    counter(b, x, w, '#6b4a2e');
    for (let i = 0; i < 8; i++) {
      const at = x - w * 0.3 + (i * w * 0.6) / 7;
      put(new THREE.CylinderGeometry(0.075, 0.075, 0.2, 7), rng.pick(['#c9782c', '#d8c08a', '#7a3a22', '#e2b23a', '#a83a2c']), at, FLOOR + 1.01, -0.4);
      put(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 7), rng.pick(['#c62f28', '#2a5b9c', '#2f7a4a']), at, FLOOR + 1.13, -0.4);
    }
    const n = Math.floor((w - 1.4) / 0.5);
    for (let i = 0; i < n; i++) sack(put, rng, x - w / 2 + 0.4 + i * 0.5, 0.34);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) put(new THREE.BoxGeometry(0.13, 0.17, 0.03), rng.pick(['#d8322a', '#f2c21c', '#2a6db0', '#2f8a58', '#e86a2a', '#7a3a8a']), x - w * 0.42 + i * 0.17, 2.34 - k * 0.19, 0.06);
  },

  /** Woollens: a rail of pullovers, shawls over a table, folded heaps. */
  cloth(b, rng, x, w, put) {
    b.box(w - 0.3, 0.03, 0.03, '#b9bdc0', x, 2.24, -0.02);
    const n = Math.floor((w - 0.5) / 0.3);
    for (let i = 0; i < n; i++) if (i < 2 || i > n - 4 || i % 3 === 0) {
      const c = rng.pick(WOOL);
      const at = x - w / 2 + 0.4 + i * 0.3;
      put(new THREE.BoxGeometry(0.27, 0.62, 0.09), c, at, 1.88, -0.02, 0, rng.range(-0.5, 0.5));
      for (const e of [-1, 1]) put(new THREE.BoxGeometry(0.09, 0.56, 0.08), c, at + e * 0.17, 1.86, -0.02, 0, 0, e * 0.14);
      put(new THREE.BoxGeometry(0.28, 0.07, 0.095), rng.pick(WOOL), at, 1.76, -0.02);
    }
    b.box(w * 0.7, 0.05, 0.75, '#7a5230', x, FLOOR + 0.72, 0.12);
    put(new THREE.BoxGeometry(w * 0.71, 0.5, 0.77), rng.pick(['#6a1f2c', '#22365c', '#2c5a44']), x, FLOOR + 0.5, 0.12);
    for (let i = 0; i < 12; i++) put(new THREE.BoxGeometry(0.36, rng.range(0.07, 0.26), 0.28), rng.pick(WOOL), x - w * 0.29 + (i % 6) * w * 0.115, FLOOR + 0.82, i < 6 ? -0.06 : 0.28, 0, rng.range(-0.2, 0.2));
  },

  /** Tea room: tables and stools behind glass, a stack of steamers on the stove by the door. */
  cafe(b, rng, x, w, put) {
    b.put('glass', new THREE.PlaneGeometry(w * 0.58, 1.75), '#ffffff', x - w * 0.18, FLOOR + 1.3, -0.03);
    for (const e of [-0.47, -0.18, 0.11]) b.box(0.06, 2.2, 0.08, '#4a2f1e', x + w * e, FLOOR + 1.1, -0.03);
    b.box(w * 0.58, 0.44, 0.1, '#5a3a24', x - w * 0.18, FLOOR + 0.22, -0.03).box(w * 0.58, 0.05, 0.09, '#4a2f1e', x - w * 0.18, FLOOR + 1.62, -0.02);
    for (const e of [-0.32, -0.04]) {
      b.box(0.7, 0.05, 0.55, '#a8784a', x + w * e, FLOOR + 0.72, -0.8).box(0.07, 0.7, 0.07, '#4a2f1e', x + w * e, FLOOR + 0.36, -0.8);
      for (const d of [-0.5, 0.5]) put(new THREE.CylinderGeometry(0.16, 0.13, 0.44, 7), rng.pick(['#b3202e', '#2a5b9c', '#e9a63a']), x + w * e + d, FLOOR + 0.22, -0.75);
      put(new THREE.CylinderGeometry(0.05, 0.04, 0.1, 6), '#f2f0ea', x + w * e, FLOOR + 0.8, -0.72);
    }
    b.box(0.62, 0.8, 0.5, '#8d9295', x + w * 0.31, FLOOR + 0.4, 0.06);
    for (let i = 0; i < 4; i++) put(new THREE.CylinderGeometry(0.24, 0.24, 0.13, 12), i % 2 ? '#aeb3b6' : '#c4c8ca', x + w * 0.31, FLOOR + 0.88 + i * 0.14, 0.06);
    put(new THREE.ConeGeometry(0.25, 0.12, 12), '#b9bdc0', x + w * 0.31, FLOOR + 1.42, 0.06);
    b.steam(x + w * 0.31, FLOOR + 1.5, 0.06, 0.42);
  },

  /** Vegetables and oranges in sloping crates out on the pavement. */
  fruit(b, rng, x, w, put) {
    const n = Math.max(3, Math.floor((w - 0.3) / 0.62));
    for (let i = 0; i < n; i++) for (const [row, y, z] of [[0, 0.36, 0.42], [1, 0.72, 0.02]]) {
      const at = x - ((n - 1) * 0.62) / 2 + i * 0.62;
      b.box(0.58, 0.16, 0.42, rng.pick(CRATE), at, FLOOR + y, z, 0.42);
      const c = FRUIT[(i * 2 + row * 3) % FRUIT.length];
      for (let k = 0; k < 9; k++) put(ball(0.085), c[k % 2], at - 0.19 + (k % 3) * 0.19, FLOOR + y + 0.14 - Math.floor(k / 3) * 0.055 + 0.03, z - 0.13 + Math.floor(k / 3) * 0.13, k, k * 2, 0);
    }
    b.box(w - 0.4, 0.5, 0.5, '#5b4228', x, FLOOR + 0.25, -0.1);
    b.cyl(0.02, 0.02, 0.4, '#8a8f93', x + w * 0.3, 1.9, 0.2, 5);
    put(new THREE.CylinderGeometry(0.16, 0.1, 0.05, 10), '#b9bdc0', x + w * 0.3, 1.68, 0.2); // the scales
  },

  /** Curios: masks on the wall, brass bowls, scrolls, a row of prayer wheels. */
  curio(b, rng, x, w, put) {
    counter(b, x, w, '#5a2c20');
    for (let i = 0; i < 6; i++) put(new THREE.CylinderGeometry(0.11, 0.06, 0.08, 10), i % 3 ? '#c9983a' : '#8a6a3a', x - w * 0.28 + i * w * 0.112, FLOOR + 0.95, -0.36);
    for (const [i, e] of [-0.42, -0.31, 0.31, 0.42].entries()) {
      put(new THREE.BoxGeometry(0.34, 0.95, 0.02), ['#7a1f2c', '#1f3a6a', '#7a4a1c', '#23563c'][i], x + w * e, 1.72, 0.02);
      put(new THREE.BoxGeometry(0.22, 0.5, 0.03), ['#e2b23a', '#d8c9a4', '#c6322a', '#e9d9a8'][i], x + w * e, 1.78, 0.02);
    }
    for (let i = 0; i < 4; i++) {
      put(new THREE.SphereGeometry(0.15, 8, 6), ['#b3202e', '#2a5b9c', '#2f7a4a', '#c9983a'][i], x - w * 0.18 + i * w * 0.12, 2.02, -0.02, 0, 0, 0);
      put(new THREE.BoxGeometry(0.1, 0.03, 0.06), '#f4f1ea', x - w * 0.18 + i * w * 0.12, 1.96, 0.13);
    }
    for (let i = 0; i < 3; i++) {
      put(new THREE.CylinderGeometry(0.12, 0.12, 0.26, 10), '#c9983a', x - w * 0.34 + i * 0.34, FLOOR + 0.62, 0.32);
      b.cyl(0.015, 0.015, 0.75, '#6b4a2e', x - w * 0.34 + i * 0.34, FLOOR + 0.4, 0.32, 5);
    }
  },

  /** Tea by weight: plywood chests with tin corners, a pyramid of caddies. */
  tea(b, rng, x, w, put) {
    counter(b, x, w, '#2f5a3a');
    for (const [e, y] of [[-0.36, 0.26], [-0.2, 0.26], [-0.28, 0.78], [0.38, 0.26]]) {
      put(new THREE.BoxGeometry(0.52, 0.5, 0.46), '#b08a58', x + w * e, FLOOR + y, 0.3);
      put(new THREE.BoxGeometry(0.54, 0.05, 0.48), '#9ba3a6', x + w * e, FLOOR + y + 0.24, 0.3);
      put(new THREE.BoxGeometry(0.3, 0.2, 0.01), '#1c5a34', x + w * e, FLOOR + y, 0.535);
    }
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4 - r; i++) put(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 8), ['#1c5a34', '#c9a545', '#8e1c2a', '#19418a'][(i + r) % 4], x + w * 0.05 + (i - (3 - r) / 2) * 0.17, FLOOR + 0.99 + r * 0.165, -0.42);
  },

  /** Telephones and photocopies: a glass counter, a poster board out in front. */
  phone(b, rng, x, w, put) {
    b.box(w * 0.66, 0.5, 0.42, '#dfe3e6', x, FLOOR + 0.25, -0.35);
    b.put('glass', new THREE.BoxGeometry(w * 0.66, 0.42, 0.42), '#ffffff', x, FLOOR + 0.71, -0.35);
    for (let i = 0; i < 9; i++) put(new THREE.BoxGeometry(0.09, 0.02, 0.17), rng.pick(['#15171a', '#dfe3e6', '#2a5b9c', '#c62f28']), x - w * 0.28 + i * w * 0.07, FLOOR + 0.62, -0.32, 0.3);
    b.box(0.62, 1.05, 0.04, '#0c7a8c', x + w * 0.36, FLOOR + 0.55, 0.42, -0.16).box(0.5, 0.42, 0.05, '#f2f4f6', x + w * 0.36, FLOOR + 0.72, 0.42, -0.16);
    for (let i = 0; i < 5; i++) put(new THREE.BoxGeometry(0.2, 0.34, 0.02), rng.pick(['#0c7a8c', '#d8322a', '#6a2f7c', '#e9a63a', '#1f63bd']), x - w * 0.4 + i * 0.24, 2.16, 0.04);
  },
};

function counter(b, x, w, color) {
  b.box(w * 0.68, 0.86, 0.42, color, x, FLOOR + 0.43, -0.4).box(w * 0.7, 0.05, 0.48, '#a8845a', x, FLOOR + 0.88, -0.4);
}

function sack(put, rng, x, z) {
  put(new THREE.CylinderGeometry(0.2, 0.18, 0.44, 8), rng.pick(SACK), x, FLOOR + 0.22, z);
  put(new THREE.TorusGeometry(0.19, 0.035, 5, 9), rng.pick(SACK), x, FLOOR + 0.44, z, Math.PI / 2);
  put(new THREE.ConeGeometry(0.18, 0.1, 8), rng.pick(GRAIN), x, FLOOR + 0.48, z);
}

/** One shop, w metres wide, its middle at x. trim: colour of the posts between the shops. */
export function shop(b, rng, x, w, trim) {
  const n = rng.int(0, SHOP_KINDS.length - 1);
  const kind = SHOP_KINDS[n];
  const put = (g, c, ...at) => b.put('small', g, c, ...at);
  const top = STOREY - SIGN;
  // The name board stands proud of the wall on a frame, a little tilted towards the street.
  b.box(w - 0.06, SIGN + 0.06, 0.1, '#2a2522', x, top + SIGN / 2 + 0.12, 0.13, 0.06);
  b.put('shop', pane(n, w - 0.14, SIGN - 0.03, 1 - SHOP_SIGN, 1), '#ffffff', x, top + SIGN / 2 + 0.12, 0.187, 0.06);
  for (const e of [-1, 1]) b.box(0.16, STOREY, 0.22, trim, x + (e * w) / 2, STOREY / 2 + 0.1, 0.03);
  if (kind === 'shut') {
    b.put('shop', pane(n, w - 0.16, top + 0.06, 0, 1 - SHOP_SIGN), '#ffffff', x, top / 2 + 0.17, -0.1);
    b.box(w - 0.16, 0.24, 0.2, '#565f66', x, top + 0.06, -0.02);
    put(new THREE.BoxGeometry(0.1, 0.12, 0.05), '#c9a545', x, FLOOR + 0.1, -0.06);
    b.box(w - 0.2, 0.08, 0.3, '#8f897c', x, FLOOR - 0.02, 0.1);
    return kind;
  }
  // The room.
  b.put('shop', pane(n, w - 0.1, top, 0, 1 - SHOP_SIGN), '#ffffff', x, FLOOR + top / 2, -DEEP);
  for (const e of [-1, 1]) b.box(0.05, top + 0.1, DEEP, '#8a7f69', x + e * (w / 2 - 0.05), FLOOR + top / 2, -DEEP / 2);
  b.box(w - 0.08, 0.06, DEEP + 0.24, '#6a6154', x, FLOOR - 0.01, -DEEP / 2 + 0.12).box(w - 0.08, 0.06, DEEP, '#8f8672', x, FLOOR + top + 0.02, -DEEP / 2);
  b.put('glow', new THREE.BoxGeometry(Math.min(1.2, w * 0.4), 0.05, 0.05), '#d9e6e6', x, FLOOR + top - 0.08, -0.75);
  STOCK[kind](b, rng, x, w, put);
  if (kind !== 'cafe' && rng() < 0.45) b.person(x + rng.range(-0.2, 0.2) * w, FLOOR + 0.02, -0.95);
  // An awning over the pavement: striped cloth or tin, on two iron stays.
  if (rng() < 0.7) {
    const cloth = rng() < 0.55;
    const [c1, c2] = [rng.pick(['#c6322a', '#2a6db0', '#2f8a58', '#d0662c', '#7a2f5c']), '#e9e4d6'];
    const strips = cloth ? Math.max(4, Math.round(w / 0.42)) : 1;
    for (let i = 0; i < strips; i++) {
      const sw = (w - 0.1) / strips;
      const at = x - (w - 0.1) / 2 + (i + 0.5) * sw;
      b.box(sw, 0.03, 1.25, cloth && i % 2 ? c2 : c1, at, STOREY + 0.06, 0.74, 0.3, 0, 0, cloth ? 'paint' : 'tin');
      if (cloth) b.box(sw, 0.17, 0.02, i % 2 ? c2 : c1, at, STOREY - 0.2, 1.33);
    }
    for (const e of [-1, 1]) b.box(0.025, 0.025, 1.24, '#4a4f55', x + e * (w / 2 - 0.12), STOREY - 0.3, 0.68, -0.18);
  }
  return kind;
}
