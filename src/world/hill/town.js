// Houses, shops and wires of the hill towns: Ghum, the scattered places below it, and Darjeeling.
//
// Every house is put together from walls, shop fronts, balconies and a tin roof, and all houses of one stretch of road
// are merged into one mesh per material.

import * as THREE from 'three';
import { GeoBuilder } from '../geometry.js';
import { dish } from '../streetLife.js';
import { BAY, CLAPBOARD, COLONIAL, CONCRETE, DOOR, Facade, GALLERY, IRON, PLASTERED, RUBBLE, state, STOREY, TIMBER } from './facades.js';
import { pane, shop } from './shops.js';
import { SHOP_KINDS, SHOP_SIGN } from './textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const PIECE = 130;

/**
 * The ways of building along the road, as often as one meets them: style of the upper floors, paints that have been
 * out in the rain for some years, what the ground floor is made of where there is no shop, and how likely the front
 * is a closed veranda (gallery), a bay window or a flat roof.
 */
const PALE = ['#e8e6df', '#dfe5e6', '#cfdde2', '#e6dfcc', '#d3ddd0', '#e3d3cb'];
const WAYS = [
  { often: 0.24, style: PLASTERED, paint: [...PALE, '#c9b27e', '#a9c0bb', '#c59a8a', '#b9c3a4', '#8fa9bb', '#b8766a'], base: RUBBLE, gallery: 0.3, bow: 0.25, flat: 0.3 },
  { often: 0.24, style: CLAPBOARD, paint: ['#f1efe8', '#dfe8ea', '#c6dade', '#e9e3d0', '#cfdccb', '#a8c4c4'], base: RUBBLE, gallery: 0.25, bow: 0.55, flat: 0 },
  { often: 0.2, style: TIMBER, paint: ['#f0e6da', '#d8cbbd', '#e2c4a8', '#c9b9a9'], base: RUBBLE, gallery: 0.12, bow: 0.2, flat: 0, across: 0.8 },
  { often: 0.2, style: CONCRETE, paint: [...PALE, '#d8b9a4', '#b7c8ce', '#d6c58f', '#c7a0a0', '#9fb8a4'], base: CONCRETE, gallery: 0.45, bow: 0, flat: 0.75 },
  { often: 0.06, style: COLONIAL, paint: ['#f4f2ea', '#efe9d8'], base: COLONIAL, gallery: 0.15, bow: 0.5, flat: 0, roof: ['#8c2f26', '#7d3a2c', '#4b6a52'] },
  { often: 0.06, style: IRON, paint: ['#dfe2e0', '#b9c9c4', '#c9b8a0', '#9fb4c0'], base: IRON, gallery: 0, bow: 0, flat: 0, low: true },
];
export const COLONIAL_HOUSE = WAYS[4];
const wayOf = (rng) => {
  let k = rng();
  return WAYS.find((w) => (k -= w.often) < 0) || WAYS[0];
};
const TIN = ['#86392f', '#9ba3a6', '#4c7259', '#4a6c8c', '#a8aeb0', '#7d4334', '#64858a', '#b0a89a', '#8b8f8e', '#7a5b48'];
const TRIM = ['#f0eee6', '#7a4a2c', '#3f7f86', '#6f3a34', '#3a6650', '#4a6a86'];
const CLOTH = ['#c6322a', '#e0a92c', '#2a6db0', '#2f8a58', '#e5e1d6', '#d0662c'];

/** Merges what is built along the road, by stretch and material. */
export class Works {
  constructor(kit, mats) {
    this.kit = kit;
    this.mats = mats;
    this.lots = new Map();
    this.lines = new Map();
    this.smoke = []; // chimneys and cooking pots: [x, y, z, size]
  }

  /** The builder for one material at arc length s. */
  at(s, name) {
    const key = `${Math.floor(s / PIECE)}:${name}`;
    if (!this.lots.has(key)) this.lots.set(key, new GeoBuilder());
    return this.lots.get(key);
  }

  /** A length of wire. */
  push(a, b, s) {
    const key = Math.floor(s / PIECE);
    if (!this.lines.has(key)) this.lines.set(key, []);
    this.lines.get(key).push(a.x, a.y, a.z, b.x, b.y, b.z);
  }

  /** Wire between two poles, hanging by sag metres. */
  wire(a, b, s, sag = 0.7) {
    let last = a;
    for (let i = 1; i <= 6; i++) {
      const f = i / 6;
      const p = V().lerpVectors(a, b, f);
      p.y -= sag * 4 * f * (1 - f);
      this.push(last, p, s);
      last = p;
    }
  }

  build() {
    const { kit } = this;
    for (const [key, b] of this.lots) {
      if (!b.list.length) continue;
      const [n, name] = key.split(':');
      // Goods and odds and ends, and the trimmings of a wall: nobody misses them from afar.
      const small = name === 'small';
      const fine = small || name === 'trim';
      kit.chunk(b.build(), fine ? this.mats.paint : this.mats[name] || kit.mat[name], n * PIECE, (+n + 1) * PIECE, { cast: name !== 'glow' && name !== 'glass' && !small });
      kit.inst.chunks.at(-1).mesh.name = `town ${name}`;
      if (fine) kit.inst.chunks.at(-1).range = 'fine';
    }
    for (const [n, list] of this.lines) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
      const mesh = new THREE.LineSegments(g, this.mats.wire);
      mesh.matrixAutoUpdate = false;
      kit.scene.add(mesh);
      kit.inst.chunks.push({ mesh, total: 1, from: n * PIECE, to: (n + 1) * PIECE, range: 'near', thin: false });
    }
  }
}

/** Four walls, w along the road, d deep, their front at z = 0. Floors below `open` have no front: a shop is there. */
function walls(w, d, storeys, rng, { style, base = style, open = 0, gallery = false }) {
  const f = new Facade();
  const by = (n) => (n ? style : base);
  const [l, r] = [-w / 2, w / 2];
  const doors = Math.floor(rng() * Math.max(1, Math.round(w / BAY)));
  f.wall([l, 0], [r, 0], open, storeys, by, (n, i) => (n ? (gallery ? DOOR : state(rng, { blank: 0.06 })) : i === doors ? DOOR : state(rng, { blank: 0.1 })));
  f.wall([r, 0], [r, -d], 0, storeys, by, () => state(rng, { blank: 0.62 }));
  f.wall([r, -d], [l, -d], 0, storeys, by, () => state(rng, { blank: 0.4 }));
  f.wall([l, -d], [l, 0], 0, storeys, by, () => state(rng, { blank: 0.62 }));
  return f.build();
}

/** What stands out from a front between two floors, wide by deep, with windows on its three sides. */
function bow(wide, deep, floors, rng, style) {
  const f = new Facade();
  const [l, r] = [-wide / 2, wide / 2];
  const pick = () => state(rng);
  f.wall([l, deep], [r, deep], 0, floors, style, pick);
  f.wall([r, deep], [r, 0], 0, floors, style, pick);
  f.wall([l, 0], [l, deep], 0, floors, style, pick);
  return f.build();
}

/** Boards sawn to a row of points, hanging from the eaves: w wide, their upper edge at y = 0. */
function fringe(w, deep = 0.2) {
  const n = Math.max(3, Math.round(w / 0.26));
  const pos = [];
  const idx = [];
  for (let i = 0; i < n; i++) {
    const [a, b] = [-w / 2 + (i * w) / n, -w / 2 + ((i + 1) * w) / n];
    const k = pos.length / 3;
    pos.push(a, 0, 0, b, 0, 0, b, -deep * 0.45, 0, (a + b) / 2, -deep, 0, a, -deep * 0.45, 0);
    idx.push(k, k + 4, k + 3, k, k + 3, k + 2, k, k + 2, k + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  return g;
}

/** One sheet of corrugated iron, w wide and l long up the slope, lying flat; texture in metres. */
function sheet(w, l) {
  const g = new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2);
  const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 2, (uv.getY(i) * l) / 3);
  return g;
}

/** Collects pieces given in a house's own metres: x along the road, y up, z towards the road. */
export function lot(works, s, matrix) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const put = (name, geometry, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    m.compose(V(x, y, z), q.setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)).premultiply(matrix);
    works.at(s, name).add(geometry, color, m);
    geometry.dispose();
  };
  const spot = V();
  const b = {
    put,
    /** Something steams here. */
    steam(x, y, z, size) {
      spot.set(x, y, z).applyMatrix4(matrix);
      works.smoke.push([spot.x, spot.y, spot.z, size]);
    },
    /** Somebody stands here, looking at the road: keeping the shop. */
    person(x, y, z) {
      spot.set(x, y, z).applyMatrix4(matrix);
      works.kit.crowd.add(spot.x, spot.y, spot.z, Math.atan2(matrix.elements[8], matrix.elements[10]), s, { calm: true, scale: 0.98 });
    },
    box(w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0, name = 'paint') {
      put(name, new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz);
      return b;
    },
    cyl(r0, r1, h, color, x, y, z, seg = 8, name = 'paint') {
      put(name, new THREE.CylinderGeometry(r0, r1, h, seg), color, x, y, z);
      return b;
    },
  };
  return b;
}

/** Matrix of a lot whose front is lat metres from the middle of the road, facing it. */
export function facing(track, s, lat, lift = 0) {
  const p = track.P.at(s, lat);
  const yaw = p.heading + (lat > 0 ? Math.PI / 2 : -Math.PI / 2);
  return new THREE.Matrix4().compose(V(p.x, p.y + lift, p.z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), V(1, 1, 1));
}

/** Two slopes of tin over w by d, its ridge along the road unless across is set. */
export function tinRoof(b, w, d, y, color, { rise = 1.5, over = 0.45, across = false, z = -d / 2, x = 0, gable = '#8b6a4a' } = {}) {
  const [run, len] = across ? [w, d] : [d, w];
  const half = run / 2 + over;
  const slope = Math.atan2(rise, run / 2);
  const l = half / Math.cos(slope);
  for (const s of [-1, 1]) {
    const g = sheet(len + over * 2, l);
    g.rotateX(s * slope);
    g.translate(0, rise / 2 - over * Math.tan(slope) * 0.5, s * half * 0.5);
    if (across) g.rotateY(Math.PI / 2);
    b.put('tin', g, color, x, y, z);
  }
  b.box(across ? 0.26 : len + over * 2, 0.08, across ? len + over * 2 : 0.26, color, x, y + rise + 0.02, z, 0, 0, 0, 'tin');
  // Boarded gable ends.
  const tri = new THREE.Shape([new THREE.Vector2(-run / 2, 0), new THREE.Vector2(run / 2, 0), new THREE.Vector2(0, rise)]);
  for (const s of [-1, 1]) {
    const g = new THREE.ShapeGeometry(tri);
    if (s < 0) g.rotateY(Math.PI);
    g.translate(0, 0, s * len / 2);
    if (!across) g.rotateY(Math.PI / 2);
    b.put('paint', g, gable, x, y, z);
  }
}

const DISH = dish().build();

/** Everything that is screwed to a house: hoods over the windows, pipes, meters, blade signs, dishes and chimneys. */
function fittings(b, rng, { w, d, h, storeys, shops, flat, trim, hoods }) {
  const put = (g, c, ...at) => b.put('small', g, c, ...at);
  const bays = Math.max(1, Math.round(w / BAY));
  if (hoods) for (let f = shops ? 1 : 0; f < storeys; f++) for (let i = 0; i < bays; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / bays;
    b.box((w / bays) * 0.6, 0.05, 0.42, trim, x, 0.18 + f * STOREY + 2.46, 0.2, 0.26, 0, 0, 'trim');
    b.box((w / bays) * 0.58, 0.07, 0.14, '#e4e0d4', x, 0.18 + f * STOREY + 0.72, 0.06, 0, 0, 0, 'trim');
  }
  // Rain pipe down one corner, a bundle of water hoses along the foot of the wall, the meter with its cables.
  const side = rng() < 0.5 ? -1 : 1;
  b.cyl(0.055, 0.055, h, '#7d8488', side * (w / 2 - 0.12), h / 2 + 0.2, 0.09, 6, 'trim');
  for (let i = 0; i < 3; i++) put(new THREE.CylinderGeometry(0.022, 0.022, w, 5).rotateZ(Math.PI / 2), i % 2 ? '#2a2d30' : '#8d9498', 0, 0.06 + i * 0.05, 0.16 + (i % 2) * 0.05);
  put(new THREE.BoxGeometry(0.32, 0.42, 0.16), '#8f9699', -side * (w / 2 - 0.4), STOREY + 0.75, 0.1);
  put(new THREE.BoxGeometry(0.05, h - STOREY + 0.3, 0.05), '#15171a', -side * (w / 2 - 0.4), (h + STOREY) / 2 + 0.7, 0.05);
  // What is left over of every cable ever laid to the house hangs beside the meter in a coil.
  if (rng() < 0.6) for (let i = 0; i < 3; i++) put(new THREE.TorusGeometry(0.17 + i * 0.025, 0.018, 4, 11), '#17191c', -side * (w / 2 - 0.85), STOREY + 0.5 - i * 0.03, 0.08 + i * 0.03, 0, 0, i);
  // A bulb over the door.
  if (!shops) {
    b.box(0.05, 0.05, 0.34, '#3a3f44', side * w * 0.12, 2.72, 0.17);
    put(new THREE.ConeGeometry(0.16, 0.12, 9, 1, true), '#4e6a5a', side * w * 0.12, 2.7, 0.34);
    b.put('glow', new THREE.IcosahedronGeometry(0.065, 1), '#ffc27a', side * w * 0.12, 2.62, 0.34);
  }
  if (shops && storeys > 1 && rng() < 0.55) {
    // A board across the pavement, to be read from up and down the road.
    let n = rng.int(0, SHOP_KINDS.length - 1);
    if (SHOP_KINDS[n] === 'shut') n--;
    const x = side * w * 0.3;
    b.box(0.08, 0.66, 1.42, '#2a2522', x, STOREY + 1.72, 0.95);
    for (const e of [-1, 1]) b.put('shop', pane(n, 1.36, 0.6, 1 - SHOP_SIGN, 1), '#ffffff', x + e * 0.045, STOREY + 1.72, 0.95, 0, (e * Math.PI) / 2);
    b.box(0.03, 0.03, 1.6, '#3a3f44', x, STOREY + 2.12, 0.8);
  }
  if (rng() < 0.4) b.put('small', DISH.clone().scale(0.62, 0.62, 0.62), '#c6cacd', side * w * 0.3, flat ? h + 0.95 : h + 0.3, flat ? -0.5 : 0.35, 0, rng.range(-0.6, 0.6));
  if (rng() < 0.45) {
    b.cyl(0.09, 0.09, 1.5, '#5b5f62', -side * w * 0.28, h + 1.6, -d * 0.35, 7).cyl(0.2, 0.2, 0.05, '#4a4e52', -side * w * 0.28, h + 2.42, -d * 0.35, 8);
    if (rng() < 0.6) b.steam(-side * w * 0.28, h + 2.5, -d * 0.35, 1);
  }
  if (shops && rng() < 0.5) for (let i = 0; i < 9; i++) b.put('glow', new THREE.IcosahedronGeometry(0.045, 0), ['#ffd08a', '#ff8a5a', '#8ad0ff', '#a8f0a0'][i % 4], -w / 2 + ((i + 0.5) * w) / 9, STOREY - 0.12 - 0.12 * Math.sin(((i % 3) / 2) * Math.PI), 0.3);
}

/** One house. foot: how far its base goes down the slope behind it. */
export function house(works, s, lat, rng, { w = 8, d = 8, storeys = 2, shops = true, foot = 0, way = wayOf(rng), flat = rng() < way.flat, plaster = rng.pick(way.paint), roof = rng.pick(way.roof || TIN) } = {}) {
  const { track } = works.kit;
  if (way.low) storeys = Math.min(storeys, 2);
  const at = facing(track, s, lat);
  const b = lot(works, s, at);
  const h = storeys * STOREY;
  const trim = rng.pick(TRIM);
  const upper = storeys > 1;
  const gallery = upper && rng() < way.gallery;
  const out = gallery ? 0.95 : 0; // how far the upper floors reach over the pavement
  // The road slopes, floors do not: the base makes up for it.
  b.put('stone', new THREE.BoxGeometry(w + 0.2, foot + 1.6, d + 0.1), '#ffffff', 0, -foot / 2 - 0.62, -d / 2);
  b.put('wall', walls(w, d, storeys, rng, { style: way.style, base: shops ? way.style : way.base, open: shops ? 1 : 0, gallery }), plaster, 0, 0.18, 0);
  b.box(w + 0.24, 0.18, d + 0.24 + out, trim, 0, h + 0.2, (out - d) / 2);
  if (shops) {
    const n = Math.max(1, Math.round(w / 3.8));
    for (let i = 0; i < n; i++) shop(b, rng, -w / 2 + ((i + 0.5) * w) / n, w / n, trim);
    // Light from the shops lies on the pavement before them.
    works.kit.inst.add('spill', new THREE.Matrix4().makeScale(w * 1.35, 1, 5).setPosition(0, 0.05, 1.2).premultiply(at), s, { barrier: true });
  }
  fittings(b, rng, { w, d, h, storeys, shops, flat, trim, hoods: !gallery && way.style !== CONCRETE && way.style !== COLONIAL && rng() < 0.6 });
  if (gallery) {
    b.put('wall', bow(w, out, storeys - 1, rng, way.style === CONCRETE && rng() < 0.4 ? CONCRETE : GALLERY), rng() < 0.5 ? plaster : rng.pick(PALE), 0, 0.18 + STOREY, 0);
    b.box(w, 0.14, out, '#a9a294', 0, 0.12 + STOREY, out / 2);
    for (let x = -w / 2 + 0.3; x < w / 2; x += (w - 0.6) / Math.max(2, Math.round(w / 2.4)) - 1e-3) b.box(0.09, 0.09, 1.1, trim, x, STOREY - 0.22, 0.42, -0.72);
  } else if (upper && rng() < way.bow) {
    // A bay window under its own little roof.
    const wide = Math.min(2.6, w * 0.4);
    const x = (rng() < 0.5 ? -1 : 1) * w * 0.22;
    const f = rng.int(1, storeys - 1);
    const y = 0.18 + f * STOREY;
    b.put('wall', bow(wide, 0.8, 1, rng, GALLERY), rng.pick(PALE), x, y, 0);
    b.box(wide + 0.1, 0.12, 0.86, trim, x, y - 0.03, 0.4).box(wide + 0.36, 0.06, 1.15, roof, x, y + STOREY + 0.06, 0.45, 0.24, 0, 0, 'tin');
    b.put('trim', fringe(wide + 0.3, 0.16), trim, x, y + STOREY - 0.05, 1.0);
  }
  // Balconies with painted railings.
  if (!gallery) for (let f = 1; f < storeys; f++) {
    if (rng() < 0.55) continue;
    const y = 0.18 + f * STOREY;
    const bw = rng() < 0.6 ? w : w * 0.55;
    b.box(bw, 0.12, 1.1, rng.pick(['#b9b4a8', '#8a4a48', '#a9a498']), 0, y, 0.55);
    b.box(bw, 0.07, 0.06, trim, 0, y + 0.95, 1.05);
    b.box(bw, 0.05, 0.05, trim, 0, y + 0.52, 1.05);
    for (let x = -bw / 2; x <= bw / 2 + 0.01; x += bw / Math.max(3, Math.round(bw / 0.9))) b.box(0.05, 0.95, 0.05, trim, x, y + 0.48, 1.05);
    for (let x = -bw / 2 + 0.15; x < bw / 2; x += 0.15) b.box(0.018, 0.9, 0.018, trim, x, y + 0.48, 1.05, 0, 0, 0, 'trim');
    if (rng() < 0.4) for (let k = 0; k < 4; k++) b.box(0.55, 0.75, 0.03, rng.pick(CLOTH), -bw / 3 + k * 0.7, y + 0.6, 1.12); // washing
    // Geraniums and ferns in pots along the edge, as on every balcony up here.
    if (rng() < 0.75) for (let x = -bw / 2 + 0.3; x < bw / 2 - 0.1; x += rng.range(0.42, 0.8)) {
      b.put('small', new THREE.CylinderGeometry(0.12, 0.085, 0.2, 7), rng.pick(['#a4583a', '#8f4a30', '#d8d4c8']), x, y + 0.17, 0.92);
      b.put('bush', new THREE.IcosahedronGeometry(rng.range(0.13, 0.21), 0), rng.pick(['#7fae4a', '#a8c45a', '#6a9a44', '#d8507a', '#e06a4a']), x, y + 0.4, 0.92);
    }
  }
  if (rng() < 0.45 || way.style === COLONIAL) b.put('trim', fringe(w + 0.24), rng() < 0.6 ? '#f0eee6' : trim, 0, h + 0.13, out + 0.14);
  if (flat) {
    b.box(w, 0.7, 0.14, trim, 0, h + 0.6, out);
    for (const x of [-w / 2, w / 2]) b.box(0.14, 0.7, d, trim, x, h + 0.6, -d / 2);
    b.cyl(0.62, 0.66, 1.3, '#15171a', w * 0.24, h + 1.25, -d * 0.6, 12);
    // Bars left standing for the storey that may come one day.
    for (const x of [-w / 2 + 0.3, 0, w / 2 - 0.3]) b.box(0.05, 1.3, 0.05, '#6b4a34', x, h + 1.3, -0.3);
  } else tinRoof(b, w, d + out, h + 0.28, roof, { rise: rng.range(1.3, 2.3), across: rng() < (way.across ?? 0.4), z: (out - d) / 2, gable: way.style === TIMBER ? '#6e4c36' : way.style === CLAPBOARD || way.style === COLONIAL ? '#dcd8cc' : '#8b6a4a' });
  return h;
}

/** A row of houses from a to b along one side. */
export function row(works, a, b, side, rng, { skip = () => false, tall = [2, 4], shops = 0.85, setback = 0.2, gap = [0.2, 1.4], depth = [7, 9] } = {}) {
  const { ground, kit } = works;
  const { P } = kit.track;
  for (let s = a; s < b;) {
    const w = rng.range(5.5, 10.5);
    const at = s + w / 2;
    s += w + rng.range(...gap);
    const i = P.indexAt(at);
    const k = side > 0 ? 0 : 1;
    const ledge = ground.ledge[k][i];
    if (skip(at) || ledge < 5.5) continue;
    const d = Math.min(ledge - setback - 0.2, rng.range(...depth));
    house(works, at, side * (ground.edge[k][i] + setback), rng, { w, d, storeys: rng.int(...tall), shops: rng() < shops, foot: side < 0 ? 7 : 0 });
  }
}

/** Poles along the road with wires from one to the next, more of them the nearer the bazaar. */
export function poles(works, from, to, lat, rng, { step = 32, wires = 4, lamps = () => false } = {}) {
  const { kit, ground } = works;
  const { P } = kit.track;
  let last = null;
  for (let s = from; s < to; s += step * rng.range(0.85, 1.12)) {
    const l = lat(s);
    if (l === null) {
      last = null;
      continue;
    }
    const p = P.at(s, l);
    const y = ground.height(s, l);
    kit.place('hill_pole', p.x, y, p.z, p.heading, s, 1);
    const top = [-0.75, -0.3, 0.3, 0.75].map((x) => V(p.x + Math.cos(p.heading) * x, y + 8.25, p.z - Math.sin(p.heading) * x));
    if (last) for (let i = 0; i < wires; i++) works.wire(last[i % 4].clone().setY(last[i % 4].y - Math.floor(i / 4) * 0.7), top[i % 4].clone().setY(top[i % 4].y - Math.floor(i / 4) * 0.7), s, rng.range(0.4, 1.1));
    last = top;
    if (lamps(s)) lampAt(kit, s, l, y, p, true);
  }
}

/** A street lamp beside the road, its arm reaching over it. hung: it is screwed to a power pole and needs no post of its own. */
export function lampAt(kit, s, lat, y, p = kit.track.P.at(s, lat), hung = false) {
  const yaw = p.heading + (lat > 0 ? 0 : Math.PI); // the arm points along the model's +x, which is the driver's left
  kit.place('hill_lamp', p.x, y, p.z, yaw, s, 1);
  if (!hung) kit.place('lamp_post', p.x, y, p.z, yaw, s, 1);
  const x = p.x + Math.cos(yaw) * 2.1;
  const z = p.z - Math.sin(yaw) * 2.1;
  kit.halos.push(V(x, y + 6.55, z));
  kit.lampSpots.push({ s, p: V(x, y + 6.5, z), side: 0 });
  // The pool of light under it lies as the road does.
  const { P } = kit.track;
  const l = lat - Math.sign(lat) * 2.1;
  const [a, b, c, d] = [P.at(s - 4, l), P.at(s + 4, l), P.at(s, l - 3), P.at(s, l + 3)].map((q) => V(q.x, q.y, q.z));
  const along = b.sub(a).normalize();
  const over = d.sub(c).normalize();
  const up = V().crossVectors(along, over).normalize();
  if (up.y < 0) up.negate();
  const right = V().crossVectors(up, along).normalize();
  const m = new THREE.Matrix4().makeBasis(right.multiplyScalar(13), up, along.multiplyScalar(19));
  const q = P.at(s, l);
  kit.inst.add('pool', m.setPosition(q.x + up.x * 0.1, q.y + 0.1, q.z + up.z * 0.1), s, { barrier: true });
}
