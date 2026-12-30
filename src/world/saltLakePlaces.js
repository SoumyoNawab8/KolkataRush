// The road from Technopolis to Nicco Park, modelled from what stands there: the walls and gatehouses of Sector V,
// the bend by the canal with its pump houses, the two metro stations over the road, the Nabadiganta flyover past the
// curved offices, Nalban station, and the park's entrance with everything that is sold in front of it.
// Shops, banks and companies carry invented or slightly altered names.

import * as THREE from 'three';
import { GeoBuilder, LAMP_SPACING, sweep } from './geometry.js';
import { BENGALI_FONT, SIGN_FONT, textPanel } from './textures.js';
import { GROUND_Y } from './kit.js';
import { Site, overDeck, powerLine, prism, siteFence } from './places.js';
import { makeRng } from '../core/rng.js';

const PATH = 0.2; // height of the footpath
const M = () => new THREE.Matrix4();

// ------------------------------------------------------------------ helpers

/** Lat, seen from the player's carriageway, of a point beyond one kerb or the other. */
const beyond = (kit, s, side, lat) => (side === 'left' ? -(kit.track.half + lat) : kit.track.half * 3 + 0.64 + kit.medianGap[kit.track.P.indexAt(s)] + lat);

/** Building site beside the road whose front (+z) looks at the traffic. lat: metres from the kerb. */
const facing = (kit, s, side, lat, opts = {}) => new Site(kit, s, beyond(kit, s, side, lat), { yaw: side === 'left' ? -Math.PI / 2 : Math.PI / 2, ...opts });

/** Collects world-space geometry along the road and hands it over in stretches, one mesh per material. */
class Strip {
  constructor(kit) {
    this.kit = kit;
    this.sets = new Map();
  }

  /** Pen that draws in the frame of matrix m, into the stretch around s. */
  pen(mat, s, m) {
    const key = `${mat}:${Math.floor(s / 160)}`;
    if (!this.sets.has(key)) this.sets.set(key, new GeoBuilder());
    const b = this.sets.get(key);
    return {
      add: (g, c, local = null) => b.add(local ? g.applyMatrix4(local) : g, c, m),
      box: (w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0) => b.add(new THREE.BoxGeometry(w, h, d).applyMatrix4(M().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)), c, m),
      cyl: (r0, r1, h, c, x, y, z, seg = 10) => b.add(new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z), c, m),
      bar: (p, q, r, c, seg = 5) => {
        const t = new GeoBuilder().bar(p, q, r, c, seg);
        b.add(t.list[0], c, m);
      },
    };
  }

  /** Steps along one side of the road and calls draw(pen, k, s) with +z towards the traffic and x along it. */
  along(from, to, side, lat, step, draw, { y = GROUND_Y, clear = 0.4 } = {}) {
    const { kit } = this;
    const { P, O, half } = kit.track;
    const path = side === 'left' ? P : O;
    let k = 0;
    for (let s = from; s < to; s += step, k++) {
      const i = P.indexAt(s);
      const at = path === O ? O.s[i] : s;
      const l = (side === 'left' ? -1 : 1) * (half + lat);
      const p = path.at(at, l);
      if (P.y[i] > 0.12 || (side === 'left' ? kit.openL : kit.openR)(i) || (lat > 5 && kit.onStreet(p.x, p.z)) || (clear && kit.isBlocked(p.x, p.z, clear))) continue;
      const m = kit.matrix(at, l, { path, y, yaw: side === 'left' ? -Math.PI / 2 : Math.PI / 2 });
      draw((mat) => this.pen(mat, s, m), k, s);
    }
  }

  done() {
    for (const [key, b] of this.sets) {
      if (b.empty) continue;
      const [mat, k] = key.split(':');
      this.kit.chunk(b.build(), this.kit.mat[mat], k * 160 - 200, k * 160 + 360, { cast: mat !== 'glow' });
    }
  }
}

/** Texture painted by hand on a canvas. */
function painted(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Painted picture on a wall, lit like the wall itself. */
function picture(kit, g, map, w, h, x, y, z, ry = 0, { transparent = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.86, transparent, alphaTest: transparent ? 0.3 : 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  kit.chunk(new THREE.PlaneGeometry(w, h).rotateY(ry).translate(x, y, z).applyMatrix4(g.matrix), m, g.s - g.reach, g.s + g.reach);
}

const letters = (g, text, size, x, y, color, { bengali = false, weight = 700, max = undefined, align = 'center' } = {}) => {
  g.font = `${weight} ${size}px ${bengali ? BENGALI_FONT : SIGN_FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text, x, y, max);
};

// ------------------------------------------------------------------ walls and fences

const WALLS = {
  /** White panels with a raised orange field, banded pillars and black railings on a scalloped top. */
  garden: [3.2, (on, k) => {
    const b = on('trim');
    b.box(3.2, 1.5, 0.2, '#b9a28c', 0, 0.75, 0);
    b.box(2.1, 0.8, 0.06, '#8f4f36', 0, 0.85, 0.12);
    b.box(1.8, 0.55, 0.05, '#a8694c', 0, 0.85, 0.15);
    b.box(3.2, 0.12, 0.3, '#8f4f36', 0, 0.06, 0);
    b.box(0.42, 2.1, 0.42, '#a2624a', 1.6, 1.05, 0);
    for (const y of [0.35, 0.95, 1.55]) b.box(0.45, 0.16, 0.45, '#8f4f36', 1.6, y, 0);
    b.box(0.54, 0.12, 0.54, '#7c4532', 1.6, 2.13, 0);
    for (let i = 0; i < 11; i++) {
      const x = -1.35 + i * 0.27;
      const h = 0.72 - 0.34 * Math.cos((x / 1.45) * (Math.PI / 2));
      on('paint').box(0.03, h, 0.03, '#1c1d1f', x, 1.5 + h / 2, 0);
    }
    on('paint').box(2.8, 0.04, 0.04, '#1c1d1f', 0, 1.82, 0);
    return k;
  }],
  /** Rough wall washed in brick red, stained from the ground up, with low black railings. */
  weathered: [3.6, (on, k) => {
    const b = on('trim');
    b.box(3.6, 1.7, 0.22, ['#9c8378', '#917a70', '#a48c81'][k % 3], 0, 0.85, 0);
    b.box(3.6, 0.45, 0.24, '#665850', 0, 0.22, 0);
    b.box(0.7 + (k % 4) * 0.3, 0.6, 0.235, '#85706a', -0.8 + (k % 5) * 0.4, 0.7, 0);
    b.box(3.6, 0.1, 0.34, '#7d6d66', 0, 1.74, 0);
    b.box(0.36, 1.95, 0.36, '#8f776d', 1.8, 0.97, 0);
    const r = on('paint');
    for (let i = 0; i < 9; i++) r.box(0.03, 0.55, 0.03, '#1c1d1f', -1.5 + i * 0.36, 2.02, 0);
    r.box(3.6, 0.04, 0.04, '#1c1d1f', 0, 2.24, 0);
  }],
  /** White panels between blue pillars, by the flyover. */
  blueWhite: [3.4, (on) => {
    const b = on('trim');
    b.box(3.4, 2.3, 0.18, '#eceae4', 0, 1.15, 0);
    b.box(0.5, 2.5, 0.32, '#2a5fae', 1.7, 1.25, 0);
    b.box(3.4, 0.16, 0.3, '#2a5fae', 0, 2.32, 0);
    b.box(3.4, 0.3, 0.22, '#8d8a84', 0, 0.15, 0);
  }],
  pink: [4, (on, k) => {
    const b = on('trim');
    b.box(4, 1.9, 0.18, k % 3 ? '#dcb9ac' : '#d6b1a4', 0, 0.95, 0);
    b.box(0.34, 2.05, 0.34, '#cfa698', 2, 1.02, 0);
    b.box(4, 0.1, 0.3, '#c99f91', 0, 1.95, 0);
    b.box(4, 0.35, 0.22, '#a98a80', 0, 0.17, 0);
  }],
  /** Boundary wall painted in fields of teal and red with white figures. */
  mural: [3.6, (on, k) => {
    const b = on('trim');
    const [bg, fg] = [['#1f7f83', '#f0c83a'], ['#b7372c', '#f3eee0'], ['#2b8f8a', '#f3eee0'], ['#c4532b', '#1f6f78']][k % 4];
    b.box(3.6, 2.1, 0.2, bg, 0, 1.05, 0);
    b.box(3.6, 0.12, 0.3, '#e8e2d2', 0, 2.14, 0);
    b.box(3.6, 0.1, 0.22, fg, 0, 0.32, 0);
    for (let i = 0; i < 5; i++) b.add(new THREE.CircleGeometry(0.17, 10).translate(-1.4 + i * 0.7, 1.72, 0.105), fg);
    // Dancers in the manner of folk scrolls.
    for (const x of [-0.95, 0, 0.95]) {
      const lean = ((k + Math.round(x * 2)) % 3) * 0.16 - 0.16;
      b.add(new THREE.CircleGeometry(0.13, 12).translate(x + lean, 1.38, 0.106), fg);
      b.add(new THREE.CircleGeometry(0.36, 3, Math.PI / 2).translate(x, 0.82, 0.106), fg);
      for (const e of [-1, 1]) b.box(0.42, 0.055, 0.01, fg, x + e * 0.26 + lean, 1.16, 0.105, 0, 0, e * 0.7);
    }
  }],
  stone: [3, (on, k) => {
    const b = on('trim');
    b.box(3, 1.35, 0.32, '#8f9089', 0, 0.67, 0);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) {
      const c = ['#9b9c94', '#84867f', '#a5a59b', '#7b7d77'][(i * 7 + r * 3 + k) % 4];
      b.box(0.56, 0.29, 0.1, c, -1.2 + i * 0.6 + (r % 2 ? 0.14 : -0.06), 0.18 + r * 0.33, 0.16);
    }
    b.box(3, 0.1, 0.42, '#6f716c', 0, 1.4, 0);
    const r = on('paint');
    for (let i = 0; i < 12; i++) r.box(0.03, 0.85, 0.03, '#17181a', -1.4 + i * 0.25, 1.85, 0);
    for (const y of [1.55, 2.2]) r.box(3, 0.045, 0.045, '#17181a', 0, y, 0);
  }],
  /** White wall with grey framed panels, a dark diamond in each, and barbed wire on forked posts. */
  diamond: [2.8, (on) => {
    const b = on('trim');
    b.box(2.8, 2.3, 0.2, '#dfe0e2', 0, 1.15, 0);
    b.box(2.8, 0.2, 0.26, '#4d5662', 0, 2.3, 0);
    b.box(0.2, 2.3, 0.26, '#4d5662', 1.4, 1.15, 0);
    b.add(new THREE.CircleGeometry(0.62, 4).scale(1.05, 1.2, 1).translate(0, 1.2, 0.112), '#55585a');
    b.add(new THREE.CircleGeometry(0.56, 4).scale(1.05, 1.2, 1).translate(0, 1.2, 0.118), '#6d6f70');
    const r = on('paint');
    for (const e of [-1, 1]) {
      r.bar([1.4, 2.2, 0], [1.4, 2.75, e * 0.35], 0.03, '#6d7173');
      for (const t of [0.4, 0.95]) r.bar([-1.4, 2.2 + 0.55 * t, e * 0.35 * t], [1.4, 2.2 + 0.55 * t, e * 0.35 * t], 0.012, '#84898c', 3);
    }
  }],
  /** Old brick wall, half of it lost under creepers. */
  brick: [3, (on, k) => {
    const b = on('trim');
    b.box(3, 1.9, 0.24, k % 4 ? '#93776a' : '#b0a294', 0, 0.95, 0);
    for (let r = 0; r < 7; r++) b.box(3, 0.025, 0.26, '#74594e', 0, 0.22 + r * 0.25, 0);
    b.box(3, 0.1, 0.34, '#8d7f70', 0, 1.94, 0);
    const n = [6, 0, 9, 3, 8][k % 5];
    for (let i = 0; i < n; i++) {
      const c = ['#37562a', '#456a33', '#2f4a25', '#577a3c'][(i + k) % 4];
      b.add(new THREE.IcosahedronGeometry(0.42 + ((i * 13 + k) % 5) * 0.07, 0).scale(1.15, 0.8, 0.45).translate(-1.4 + ((i * 7 + k * 3) % 11) * 0.27, 0.6 + ((i * 5 + k) % 7) * 0.24, 0.14), c);
    }
  }],
  iron: [3, (on) => {
    on('trim').box(3, 0.55, 0.28, '#cfc7b4', 0, 0.27, 0);
    const r = on('paint');
    for (let i = 0; i < 14; i++) r.box(0.035, 1.6, 0.035, '#16171a', -1.4 + i * 0.215, 1.35, 0);
    for (const y of [0.75, 1.95]) r.box(3, 0.05, 0.05, '#16171a', 0, y, 0);
    r.box(0.1, 1.9, 0.1, '#16171a', 1.5, 1.4, 0);
  }],
  /** Low beige wall with coloured rails above. */
  rails: [3, (on, k) => {
    const b = on('trim');
    b.box(3, 0.85, 0.24, '#d8c9a6', 0, 0.42, 0);
    b.box(0.3, 1.5, 0.3, '#cdbb93', 1.5, 0.75, 0);
    const c = ['#2f6fb3', '#c8452f', '#e0b32a', '#3b8a4d'][k % 4];
    for (const y of [1, 1.2, 1.4]) on('paint').box(3, 0.06, 0.06, c, 0, y, 0);
  }],
  /** Coral-pink wall behind the food stalls. */
  coral: [3.4, (on) => {
    const b = on('trim');
    b.box(3.4, 2.2, 0.2, '#d98a78', 0, 1.1, 0);
    b.box(3.4, 0.14, 0.32, '#efe6da', 0, 2.24, 0);
    b.box(0.3, 2.3, 0.32, '#c97764', 1.7, 1.15, 0);
  }],
};

/** One of the walls above, unbroken except for streets and what stands in its way. */
function wall(strip, kind, from, to, side, lat) {
  const [step, draw] = WALLS[kind];
  strip.along(from, to, side, lat, step, draw);
  strip.kit.walls.push([from, to, lat, side === 'left' ? -1 : 1]);
}

// ------------------------------------------------------------------ shops

const AWNINGS = ['#1f5fa8', '#c2402e', '#d8a126', '#2f7d4c', '#e6e1d2'];

/**
 * Shops with flats above, in a row along x. units: [width, sign text, sign colour, text colour, bengali?].
 * Upper floors have grilled windows, balconies, air conditioners, pipes and washing.
 */
function shopHouse(g, { x = 0, z = 0, d = 11, floors = 3, wall: tone = '#e4dccb', units, trim = '#b9ad98', seed = 1, bare = false }) {
  const rng = makeRng(seed);
  const b = g.on('trim');
  const p = g.on('paint');
  const glass = g.on('facadeRing');
  const W = units.reduce((a, u) => a + u[0], 0);
  const high = 3.3;
  const H = 3.7 + (floors - 1) * high;
  b.box(W, H, d, tone, x, H / 2, z - d / 2);
  b.box(W + 0.5, 0.18, d + 1, trim, x, 3.7, z - d / 2 + 0.4);
  b.box(W + 0.3, 0.9, 0.16, tone, x, H + 0.45, z);
  b.box(W + 0.3, 0.9, 0.16, tone, x, H + 0.45, z - d);
  for (const e of [-1, 1]) b.box(0.16, 0.9, d, tone, x + (e * W) / 2, H + 0.45, z - d / 2);
  let left = x - W / 2;
  for (const [w, text, bg, fg, bengali] of units) {
    const cx = left + w / 2;
    // Open front with shelves and goods, a rolled shutter above, or the shutter down.
    if (rng() < 0.8) {
      p.box(w - 0.5, 2.5, 0.1, '#2a2520', cx, 1.35, z + 0.02);
      for (const y of [0.75, 1.35, 1.95]) {
        p.box(w - 0.7, 0.05, 0.3, '#6e4e35', cx, y, z + 0.12);
        for (let q = left + 0.5; q < left + w - 0.5; q += 0.34) p.box(0.24, rng.range(0.16, 0.4), 0.2, rng.pick(['#c8452f', '#e0b32a', '#3b8a4d', '#2f6fb3', '#e9e4d6', '#8c4a8f', '#d98a78']), q, y + 0.17, z + 0.13);
      }
      p.box(w - 0.8, 0.95, 0.6, '#8a6a4a', cx, 0.6, z + 0.6);
      p.box(w - 0.7, 0.05, 0.72, '#cfc6b2', cx, 1.1, z + 0.6);
    } else {
      p.box(w - 0.4, 2.7, 0.08, '#7f8a8f', cx, 1.45, z + 0.03);
      for (let y = 0.2; y < 2.8; y += 0.16) p.box(w - 0.4, 0.03, 0.05, '#667176', cx, y, z + 0.08);
    }
    b.box(0.28, 3.6, 0.3, trim, left, 1.8, z + 0.08);
    if (text) g.sign(textPanel(1024, Math.round((1024 * 0.95) / (w - 0.2)), { bg, border: fg, items: [{ text, bengali, size: Math.min(210, (1024 * 0.55) / (w - 0.2)), y: 0.54, color: fg, max: 0.9 }] }), w - 0.2, 0.95, cx, 3.28, z + 0.42);
    p.box(w - 0.2, 0.95, 0.24, '#51565a', cx, 3.28, z + 0.28);
    if (rng() < 0.6) p.box(w - 0.3, 0.05, 1.5, rng.pick(AWNINGS), cx, 2.62, z + 1.05, 0.26);
    left += w;
  }
  b.box(0.28, 3.6, 0.3, trim, left, 1.8, z + 0.08);
  for (let f = 1; f < floors; f++) {
    const y = 3.7 + (f - 1) * high;
    b.box(W + 0.12, 0.14, 0.2, trim, x, y + high - 0.05, z + 0.06);
    const n = Math.max(2, Math.round(W / 3.4));
    for (let i = 0; i < n; i++) {
      const cx = x - W / 2 + ((i + 0.5) * W) / n;
      if (bare) {
        p.box(W / n - 0.5, high - 0.6, 0.06, '#4a4440', cx, y + high / 2, z + 0.03);
        continue;
      }
      glass.box(1.5, 1.35, 0.06, '#4f5d60', cx, y + 1.75, z + 0.03);
      b.box(1.75, 0.1, 0.5, trim, cx, y + 2.55, z + 0.24);
      for (let q = 0; q < 6; q++) p.box(0.025, 1.35, 0.03, '#4a4d4f', cx - 0.65 + q * 0.26, y + 1.75, z + 0.12);
      for (const v of [1.3, 1.75, 2.2]) p.box(1.5, 0.025, 0.03, '#4a4d4f', cx, y + v, z + 0.12);
      const k = rng();
      if (k < 0.34) {
        b.box(2.6, 0.12, 1.15, trim, cx, y + 0.08, z + 0.57);
        for (let q = 0; q <= 10; q++) p.box(0.03, 0.95, 0.03, '#5a6a72', cx - 1.25 + q * 0.25, y + 0.6, z + 1.1);
        p.box(2.6, 0.06, 0.06, '#5a6a72', cx, y + 1.08, z + 1.1);
        for (let q = 0; q < 3; q++) p.box(0.5, 0.75, 0.02, rng.pick(['#c94f7c', '#e8e2d0', '#4776b5', '#d9a92f', '#4b8a5a']), cx - 0.8 + q * 0.75, y + 0.75, z + 1.14);
      } else if (k < 0.7) {
        p.box(0.85, 0.58, 0.32, '#dfe0dc', cx + 1.25, y + 0.85, z + 0.2);
        p.cyl(0.2, 0.2, 0.02, '#8b9092', cx + 1.15, y + 0.85, z + 0.37, 12, Math.PI / 2);
      }
    }
  }
  for (const e of [-1, 1]) p.box(0.1, H, 0.1, '#6b6f70', x + e * (W / 2 - 0.25), H / 2, z + 0.12);
  p.cyl(0.75, 0.75, 1.4, '#1e1f21', x + W * 0.28, H + 0.85, z - d * 0.6, 14);
  b.box(3, 2.4, 3, tone, x - W * 0.25, H + 1.2, z - d * 0.65);
  g.block(x, z - d / 2, Math.max(W, d) * 0.55);
  return H;
}

/** The corner of shops across from the gold tower, with its unfinished frame wrapped in tarpaulin. */
function sectorShops(kit, s) {
  const g = facing(kit, s, 'right', 11, { reach: 260 });
  shopHouse(g, { x: 14, floors: 4, wall: '#ddd8cc', seed: 3, units: [[5, 'HOT CHIPPY', '#c9221c', '#ffffff'], [5.4, 'মিষ্টি মহল', '#f4e3bd', '#8c2019', true], [4, 'MEDI PLUS', '#1c7a4b', '#ffffff']] });
  const H = shopHouse(g, { x: -1.6, floors: 2, wall: '#eadfc8', seed: 5, trim: '#c7823c', units: [[8.6, 'CRISPINA', '#e87a1d', '#fff6de'], [6, 'BIRYANI KOTHI', '#5b1a12', '#f3c34a']] });
  // Hoarding on the lower roof.
  const m = g.on('metal');
  for (let i = 0; i < 5; i++) m.bar([-7 + i * 2.7, H, -3], [-7 + i * 2.7, H + 5.6, -3], 0.07, '#7c8588', 5);
  m.box(12, 4.4, 0.12, '#5e676a', -1.6, H + 3.6, -2.9);
  g.sign(textPanel(1024, 376, { bg: '#0f6d8c', border: '#ffffff', items: [{ text: 'পাহাড়ের চা', bengali: true, size: 150, y: 0.34, color: '#ffe08a' }, { text: 'TISTA GOLD TEA', size: 104, y: 0.75 }] }), 11.6, 4.2, -1.6, H + 3.6, -2.8);
  // Concrete frame, five floors, with red and blue sheets tied over its sides.
  const b = g.on('trim');
  const p = g.on('paint');
  for (let f = 0; f <= 5; f++) {
    if (f) b.box(12, 0.24, 12, '#a7a298', -17, f * 3.2, -6);
    for (const x of [-22.4, -17, -11.6]) for (const z of [-0.6, -6, -11.4]) b.box(0.42, f < 5 ? 3.2 : 1.1, 0.42, '#9c978c', x, f * 3.2 + (f < 5 ? 1.6 : 0.55), z);
  }
  for (const [x, y, w, h, c] of [[-20, 4.9, 5, 3, '#c23a2c'], [-14.4, 8.1, 5.4, 3, '#2a5fae'], [-19.6, 11.3, 5.4, 3, '#2a5fae'], [-14.2, 14.4, 5, 2.8, '#c23a2c'], [-14.6, 1.8, 5.4, 2.6, '#2f7d9c']]) p.box(w, h, 0.05, c, x, y, -0.3, 0.03);
  g.block(-17, -6, 9);
  g.done();
}

/** Two-storey works behind the walls: metal-clad gatehouse with a barrel-roofed shed. */
function worksGate(kit, s) {
  const g = facing(kit, s, 'left', 9.5, { reach: 200 });
  const b = g.on('trim');
  const p = g.on('paint');
  b.box(9, 4.6, 6, '#aeb5b8', -8, 2.3, -3);
  for (let x = -12.3; x < -3.5; x += 0.35) b.box(0.07, 4.4, 0.05, '#929a9e', x, 2.3, 0.02);
  g.on('facadeRing').box(5.5, 1.5, 0.08, '#4d6670', -8, 2, 0.05);
  b.box(10, 0.4, 7.4, '#5e676b', -8, 4.8, -2.6);
  // Sliding gate in green.
  p.box(8.4, 2.3, 0.1, '#2f8a51', 1.4, 1.25, 0);
  for (let x = -2.6; x < 5.6; x += 0.42) p.box(0.07, 2.4, 0.16, '#246c40', x, 1.3, 0);
  for (const x of [-3, 5.8]) b.box(0.7, 3.4, 0.7, '#9aa2a5', x, 1.7, 0);
  b.box(9.6, 1.5, 0.3, '#eceeec', 1.4, 4.1, 0);
  g.sign(textPanel(1024, 150, { bg: '#eef1ee', items: [{ text: 'SNEIDER ELECTRIC', size: 108, y: 0.54, color: '#2c9a4b', max: 0.92 }] }), 9.2, 1.35, 1.4, 4.1, 0.17);
  g.block(-2, -3, 8);
  g.block(1.4, 5.5, 5); // keeps the entrance clear of palms
  g.done();
}

/** Gate of a residential complex on the right: cream piers, a flat arch and the round water tank behind it. */
function residentsGate(kit, s) {
  const g = facing(kit, s, 'right', 8.5, { reach: 240 });
  const b = g.on('trim');
  for (const e of [-1, 1]) {
    b.box(1.5, 5, 1.5, '#ead9b4', e * 4.6, 2.5, 0);
    b.box(1.9, 0.3, 1.9, '#a9402f', e * 4.6, 5.1, 0);
    b.box(1.54, 0.3, 1.54, '#a9402f', e * 4.6, 1.2, 0);
  }
  b.box(11.4, 1.35, 1.1, '#ead9b4', 0, 5.9, 0);
  g.sign(textPanel(1024, 116, { bg: '#7e2a20', items: [{ text: 'সীমান্ত আবাসন', bengali: true, size: 66, x: 0.26, max: 0.42 }, { text: 'BORDER GUARDS RESIDENTIAL COMPLEX', size: 58, x: 0.73, y: 0.54, max: 0.48 }] }), 10.4, 1.15, 0, 5.9, 0.57);
  const p = g.on('paint');
  for (const e of [-1, 1]) for (let i = 0; i < 12; i++) p.box(0.05, 2.5, 0.05, '#28476e', e * (0.3 + i * 0.32), 1.4, 0);
  for (const y of [0.5, 2.6]) p.box(7.6, 0.08, 0.08, '#28476e', 0, y, 0);
  b.box(3, 2.9, 2.6, '#e4d6b8', -8.6, 1.45, -0.6);
  b.box(3.6, 0.2, 3.2, '#a9402f', -8.6, 3, -0.6);
  // The inverted cone of the overhead tank, sky blue on a slender shaft.
  b.add(new THREE.CylinderGeometry(1.5, 1.9, 17, 20).translate(13, 8.5, -26), '#cfd6d6');
  b.add(new THREE.CylinderGeometry(6.4, 1.6, 6.2, 32).translate(13, 20, -26), '#5b9fc9');
  b.add(new THREE.CylinderGeometry(6.4, 6.4, 1.5, 32).translate(13, 23.8, -26), '#6fb0d6');
  b.add(new THREE.CylinderGeometry(0.4, 6.5, 1.7, 32).translate(13, 25.4, -26), '#4d8fb8');
  g.block(13, -26, 7);
  g.block(0, 2, 6);
  g.done();
}

// ------------------------------------------------------------------ the bend by the canal

/** White alpona ornament on the blue of a pump house. */
const alpona = () => painted(512, 512, (g) => {
  g.fillStyle = '#4fa6d8';
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = g.fillStyle = '#f7f8f4';
  g.lineWidth = 7;
  g.translate(256, 256);
  for (let r = 0; r < 3; r++) {
    const n = [8, 12, 16][r];
    for (let i = 0; i < n; i++) {
      g.save();
      g.rotate((i / n) * Math.PI * 2);
      g.translate(0, -(58 + r * 62));
      g.beginPath();
      g.moveTo(0, 26);
      g.bezierCurveTo(-26, 4, -14, -26, 0, -34);
      g.bezierCurveTo(14, -26, 26, 4, 0, 26);
      r === 1 ? g.fill() : g.stroke();
      g.restore();
    }
    g.beginPath();
    g.arc(0, 0, 30 + r * 64, 0, 7);
    g.stroke();
  }
  g.beginPath();
  g.arc(0, 0, 16, 0, 7);
  g.fill();
  for (let i = 0; i < 4; i++) {
    g.rotate(Math.PI / 2);
    for (let k = 0; k < 5; k++) {
      g.beginPath();
      g.arc(176 + k * 15, 176 + ((k * 37) % 40), 9 - k, 0, 7);
      g.stroke();
    }
  }
});

/** Pump house of the canal department: sky blue with white ornament and a steel shutter. */
function pumpHouse(kit, s, tex, { side = 'right', lat = 9, w = 6.5, h = 4.2, d = 5, tank = false } = {}) {
  const g = facing(kit, s, side, lat);
  const b = g.on('trim');
  b.box(w, h, d, '#4fa6d8', 0, h / 2, -d / 2);
  b.box(w + 0.8, 0.22, d + 0.8, '#eef0ea', 0, h + 0.1, -d / 2);
  b.box(w + 0.04, 0.5, d + 0.04, '#2f6f9c', 0, 0.25, -d / 2);
  if (tank) b.cyl(0.62, 0.7, 1.3, '#1f5fc0', w * 0.2, h + 0.85, -d / 2, 18);
  const p = g.on('paint');
  p.box(w * 0.34, h * 0.68, 0.08, '#8e979b', w * 0.26, h * 0.36, 0.03);
  for (let y = 0.2; y < h * 0.68; y += 0.17) p.box(w * 0.34, 0.03, 0.05, '#727c81', w * 0.26, y, 0.07);
  const q = Math.min(h * 0.8, w * 0.46);
  picture(kit, g, tex, q, q, -w * 0.22, h * 0.52, 0.02);
  for (const e of [-1, 1]) picture(kit, g, tex, q, q, (e * w) / 2 + e * 0.02, h * 0.52, -d / 2, (e * Math.PI) / 2);
  g.block(0, -d / 2, Math.max(w, d) * 0.62);
  g.done();
}

/** Leaning yellow and grey post with a clock at its head. */
function clockPost(kit, s, lat, tall = 7.4) {
  const g = new Site(kit, s, lat, { y: PATH });
  const b = g.on('paint');
  const lean = 0.24;
  const at = (y) => y * lean - tall * lean * 0.5;
  for (let i = 0; i < 9; i++) {
    const [y0, y1] = [(i * tall) / 9, ((i + 1) * tall) / 9];
    b.add(prism([[-0.62, -0.22], [0.62, -0.22], [0.62, 0.22], [-0.62, 0.22]], 0, y1 - y0).applyMatrix4(M().makeShear(lean, 0, 0, 0, 0, 0).setPosition(at(y0), y0, 0)), i % 2 ? '#e5b522' : '#7d8285');
  }
  b.box(1.9, 0.5, 1.2, '#a9a69c', at(0), 0.2, 0);
  for (const e of [-1, 1]) {
    b.put(new THREE.CylinderGeometry(0.74, 0.74, 0.1, 24), '#24272a', at(tall), tall + 0.55, e * 0.26, Math.PI / 2);
    b.put(new THREE.CylinderGeometry(0.64, 0.64, 0.1, 24), '#f3f1e8', at(tall), tall + 0.55, e * 0.29, Math.PI / 2);
    b.box(0.06, 0.45, 0.02, '#15171a', at(tall), tall + 0.75, e * 0.35);
    b.box(0.34, 0.06, 0.02, '#15171a', at(tall) + 0.14, tall + 0.55, e * 0.35);
  }
  g.done();
}

/** Yellow and black barriers, blue metro sheets, a site office and pipes on the inside of the bend. */
function bendWorks(kit, strip, from, to) {
  metroHoarding(kit, strip, from, to + 76);
  const g = facing(kit, (from + to) / 2, 'left', 15);
  const b = g.on('trim');
  b.box(6.2, 2.6, 2.5, '#e8ebec', 0, 1.6, 0);
  b.box(6.3, 0.5, 2.6, '#2a66b1', 0, 2.7, 0);
  for (const x of [-1.8, 1.8]) g.on('facadeRing').box(1.2, 0.9, 0.05, '#4c6470', x, 1.7, 1.27);
  for (const e of [-1, 1]) for (const z of [-0.9, 0.9]) b.box(0.3, 0.3, 0.3, '#77736b', e * 2.8, 0.15, z);
  // Lengths of concrete pipe, one of them on end.
  for (const [x, z, y] of [[8, 0, 0.75], [8, 1.7, 0.75], [8, 0.85, 2.1]]) {
    b.put(new THREE.CylinderGeometry(0.78, 0.78, 2.6, 20, 1, true), '#b4afa4', x, y, z, 0, 0, Math.PI / 2);
    b.put(new THREE.RingGeometry(0.6, 0.78, 20), '#a29d92', x - 1.3, y, z, 0, -Math.PI / 2);
    b.put(new THREE.CircleGeometry(0.6, 20), '#26241f', x - 1.28, y, z, 0, -Math.PI / 2);
  }
  g.block(3, 0, 6);
  g.done();
}

/** Switchyard: gantries strung with insulators, transformers and their fences. */
function substation(kit, strip, s, lat) {
  const g = facing(kit, s, 'left', lat, { reach: 240 });
  const m = g.on('metal');
  const p = g.on('paint');
  const steel = '#9aa2a4';
  const post = (x, z, h) => {
    for (const [a, c] of [[-0.35, -0.35], [0.35, -0.35], [0.35, 0.35], [-0.35, 0.35]]) m.bar([x + a, 0, z + c], [x + a * 0.6, h, z + c * 0.6], 0.05, steel, 4);
    for (let y = 0; y < h - 0.8; y += 1.1) {
      m.bar([x - 0.33, y, z + 0.33], [x + 0.33, y + 1.1, z + 0.33], 0.028, steel, 4);
      m.bar([x + 0.33, y, z - 0.33], [x - 0.33, y + 1.1, z - 0.33], 0.028, steel, 4);
    }
  };
  for (const z of [-4, -17, -30]) {
    for (const x of [-22, -7, 8, 23]) post(x, z, 11.5);
    for (const [y, o] of [[10.6, 0.3], [11.5, 0.3], [10.6, -0.3], [11.5, -0.3]]) m.bar([-22, y, z + o], [23, y, z + o], 0.05, steel, 4);
    for (let x = -22; x < 23; x += 1.5) m.bar([x, 10.6, z + 0.3], [x + 1.5, 11.5, z + 0.3], 0.03, steel, 4);
    for (let x = -19; x < 23; x += 5) {
      for (let q = 0; q < 7; q++) p.cyl(0.14, 0.14, 0.06, '#7a4a34', x, 10.4 - q * 0.17, z, 8);
      if (z > -30) m.bar([x, 9.1, z], [x, 9.1, z - 13], 0.02, '#4a4d4f', 3);
      m.bar([x, 9.1, z], [x, 3.4, z - 2.4], 0.02, '#4a4d4f', 3);
    }
  }
  for (const x of [-14, 0.5, 15.5]) {
    p.box(4.4, 2.6, 3, '#6d7f86', x, 1.9, -10);
    for (let i = 0; i < 9; i++) p.box(0.14, 2.1, 1, '#5b6c73', x - 1.9 + i * 0.47, 1.9, -8);
    p.cyl(0.5, 0.5, 3.2, '#6d7f86', x, 3.9, -10.6, 14, 0, 0, Math.PI / 2);
    for (const e of [-1.2, 0, 1.2]) for (let q = 0; q < 5; q++) p.cyl(0.13, 0.17, 0.16, '#7a4a34', x + e, 3.3 + q * 0.19, -9.4, 8);
    g.on('trim').box(5.6, 0.6, 4.6, '#a8a49a', x, 0.3, -9.6);
  }
  for (const x of [-16, 0, 16]) g.block(x, -16, 14);
  g.done();
  wall(strip, 'rails', s - 42, s + 40, 'left', 7.2);
}

/** Truss across both carriageways with advertising boards on it. */
function adGantry(kit, s, boards) {
  const g = new Site(kit, s, 0, { y: 0 });
  const { half } = kit.track;
  const m = g.on('metal');
  const L = half + 1.6;
  const R = -beyond(kit, s, 'right', 1.6);
  for (const x of [L, R]) {
    g.on('paint').cyl(0.34, 0.4, 7, '#39424a', x, 3.4, 0, 14);
    g.on('trim').box(1.4, 0.9, 1.4, '#a8a49a', x, 0.35, 0);
  }
  for (const y of [6.3, 7.4]) for (const z of [-0.5, 0.5]) m.bar([L, y, z], [R, y, z], 0.08, '#4b555c', 6);
  for (let x = R, k = 0; x < L; x += 1.5, k++) for (const z of [-0.5, 0.5]) m.bar([x, k % 2 ? 6.3 : 7.4, z], [Math.min(L, x + 1.5), k % 2 ? 7.4 : 6.3, z], 0.04, '#4b555c', 4);
  boards.forEach(([x, w, h, opts], i) => {
    g.on('paint').box(w + 0.3, h + 0.3, 0.2, '#2e353b', x, 6.4 + h / 2, -0.75);
    g.sign(textPanel(1024, Math.round((1024 * h) / w), opts), w, h, x, 6.4 + h / 2, -0.87, Math.PI);
    g.on('paint').box(w, h, 0.1, ['#c8452f', '#2f6fb3', '#e0b32a'][i % 3], x, 6.4 + h / 2, -0.62);
  });
  g.done();
}

// ------------------------------------------------------------------ metro

/** Pale ribbed panels along the parapets of the viaduct. */
const ribbed = () => {
  const map = painted(64, 8, (g) => {
    const shade = g.createLinearGradient(0, 0, 64, 0);
    for (const [at, c] of [[0, '#83847f'], [0.18, '#c9c8c2'], [0.62, '#bdbcb6'], [0.85, '#9a9a95'], [1, '#83847f']]) shade.addColorStop(at, c);
    g.fillStyle = shade;
    g.fillRect(0, 0, 64, 8);
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.center.set(0.5, 0.5);
  map.rotation = Math.PI / 2;
  map.repeat.set(1, 28);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.75 });
};
const sheet = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.25 });

/** Plain pale wall that closes IT Centre towards the oncoming traffic, with the name of the station above the road. */
function stationFront(kit, line, m, bn, en) {
  const { P } = kit.track;
  const ends = [-1, 1].map((e) => ({ e, p: line.at(m + e * 70.7) }));
  for (const q of ends) q.s = P.project(q.p.x, q.p.z).s;
  const { e, p, s } = ends[0].s < ends[1].s ? ends[0] : ends[1];
  const at = M().makeRotationY(p.heading + (e < 0 ? Math.PI : 0)).setPosition(p.x, p.y, p.z);
  const b = new GeoBuilder();
  b.box(19.6, 6.4, 0.5, '#d3d3cf', 0, -4.1, 0);
  for (const x of [-7.3, 7.3]) b.box(5, 5.2, 0.5, '#c6c7c4', x, 1.7, 0);
  for (const x of [-9.8, 9.8]) b.box(0.7, 11.8, 1.1, '#dcdcd8', x, -1.4, 0);
  for (const y of [-5.9, -2.3, -0.95]) b.box(19.6, 0.07, 0.54, '#a9aaa7', 0, y, 0);
  for (const x of [-4.9, 0, 4.9]) b.box(0.07, 6.4, 0.54, '#a9aaa7', x, -4.1, 0);
  kit.chunk(b.build().applyMatrix4(at), kit.mat.trim, s - 420, s + 160, { cast: true });
  const board = textPanel(1024, 150, { bg: '#d9d9d5', items: [{ text: bn, bengali: true, size: 88, x: 0.27, max: 0.44, color: '#3a2f33' }, { text: en, size: 84, x: 0.76, y: 0.54, max: 0.4, color: '#3a2f33' }] });
  kit.chunk(new THREE.PlaneGeometry(13, 1.9).translate(0, -4.1, 0.3).applyMatrix4(at), kit.signMaterial(board, { boost: 0.7 }), s - 420, s + 160, { receive: false });
}

/** Plain white walls with small square windows along the concourse, salmon where the stairs come up. */
function stationWalls(kit, line, m) {
  const { P } = kit.track;
  for (let d = -65; d <= 65; d += 10) {
    const p = line.at(Math.min(line.length - 1, Math.max(0, m + d)));
    const s = P.project(p.x, p.z).s;
    const at = M().makeRotationY(p.heading).setPosition(p.x, p.y, p.z);
    const b = new GeoBuilder();
    for (const e of [-1, 1]) {
      const warm = Math.abs(d) > 40;
      b.box(0.16, 6.7, 10.06, '#e9e8e4', e * 9.58, -3.55, 0);
      if (warm) b.box(0.06, 2.9, 10.06, '#dfa07c', e * 9.67, -3.6, 0);
      b.box(0.1, 0.12, 10.06, '#b9b8b3', e * 9.68, -6.75, 0);
      b.box(0.06, 0.05, 10.06, '#c4c3be', e * 9.67, -1.75, 0);
      for (const z of [-2.5, 2.5]) {
        b.box(0.1, 1.7, 1.9, '#f3f2ee', e * 9.68, -3.5, z);
        b.box(0.12, 1.5, 1.7, '#4b555a', e * 9.69, -3.5, z);
        b.box(0.14, 1.5, 0.07, '#d9dad6', e * 9.69, -3.5, z);
        b.box(0.14, 0.07, 1.7, '#d9dad6', e * 9.69, -3.5, z);
      }
    }
    kit.chunk(b.build().applyMatrix4(at), kit.mat.trim, s - 300, s + 200, { cast: false });
  }
}

/** Brown gateway of the office tower: two pillars, a deep beam with the name standing on it, a green sliding gate and a tiled drive. */
function towerGate(kit, s) {
  const g = facing(kit, s, 'left', 6.4, { reach: 200 });
  const b = g.on('trim');
  const p = g.on('paint');
  for (const x of [-6, 6]) {
    b.box(0.9, 7, 0.9, '#8f4a35', x, 3.5, 0);
    for (const y of [1.2, 2.6, 4, 5.4]) b.box(0.94, 0.06, 0.94, '#6f3a2a', x, y, 0);
  }
  b.box(13.8, 0.75, 1.1, '#7d5238', 0, 6.9, 0);
  b.box(0.8, 3, 0.8, '#8f4a35', 1.8, 1.5, 0.3);
  g.sign(textPanel(128, 128, { bg: '#1d1e20', items: [{ text: 'GATE', size: 38, y: 0.32 }, { text: '3', size: 60, y: 0.7 }] }), 0.6, 0.6, 1.8, 2.2, 0.72);
  const name = painted(1024, 160, (c, w, h) => {
    letters(c, 'Wabel', 170, w * 0.27, h * 0.54, '#2b2b5c', { max: w * 0.5 });
    letters(c, 'TOWER-I', 112, w * 0.75, h * 0.6, '#55565c', { max: w * 0.44 });
  });
  picture(kit, g, name, 9.6, 1.5, 0, 8.05, 0.1, 0, { transparent: true });
  // The gate pushed aside, bars stepped like a stair.
  for (let i = 0; i < 6; i++) {
    p.box(5 - i * 0.55, 0.07, 0.07, '#1f6f56', -3.6 + i * 0.27, 2.1 - i * 0.32, 0.3);
    p.box(0.07, 2.1 - i * 0.32, 0.07, '#d8b04a', -1.1, (2.1 - i * 0.32) / 2, 0.3);
    p.box(0.07, 2.1, 0.07, '#1c4d42', -6 + i * 0.95, 1.05, 0.3);
  }
  b.box(11, 0.08, 9, '#b39a8a', 0, 0.06, -4.4);
  for (let x = -5; x < 5.4; x += 1.1) b.box(0.06, 0.09, 9, '#94796b', x, 0.07, -4.4);
  // Porter's lodge with a tiled roof.
  b.box(5, 3, 4, '#e6dfd0', 9.4, 1.5, -2.6);
  b.box(5.8, 0.3, 4.8, '#8a4a38', 9.4, 3.15, -2.6);
  g.on('facadeRing').box(3, 1.3, 0.08, '#3f4a4c', 9.4, 1.7, -0.55);
  g.block(0, 0, 7);
  g.block(9.4, -2.6, 3.4);
  g.done();
}

/** Light blue sheets with the contractor's board, right at the edge of the road where the metro is being finished. */
function metroHoarding(kit, strip, from, to) {
  const art = new THREE.MeshStandardMaterial({ map: textPanel(768, 460, { bg: '#5aa6d8', items: [{ text: 'HAMMER SUPPLIERS & CO. LTD.', size: 44, y: 0.13, color: '#14264e' }, { text: 'City Metro Railway', size: 62, y: 0.4, color: '#a3231c' }, { text: 'Orange Line Works', size: 54, y: 0.58, color: '#a3231c' }, { text: 'METRO RAILWAY WORK IN PROGRESS', size: 38, y: 0.86, color: '#f4f8fa' }] }), roughness: 0.6 });
  const b = new GeoBuilder();
  strip.along(from, to, 'left', 0.75, 3, (on, k, s) => {
    const p = on('paint');
    p.box(3, 2.1, 0.05, k % 3 ? '#4f9ed3' : '#5aa9da', 0, 1.05, 0, (((k * 7) % 5) - 2) * 0.012);
    for (const x of [-1.45, 1.45]) p.box(0.07, 2.3, 0.09, '#6e7a80', x, 1.15, -0.04);
    p.box(2.96, 0.1, 0.06, '#3f9a5d', 0, 1.78, 0.01);
    const m = kit.matrix(s, -kit.track.half - 0.75, { y: PATH, yaw: -Math.PI / 2 });
    b.add(new THREE.PlaneGeometry(2.7, 1.62).translate(0, 1.02, 0.045), '#ffffff', m);
  }, { y: PATH, clear: 0 });
  if (!b.empty) kit.chunk(b.build(), art, from - 160, to + 60, { receive: false });
}

/** White fins of rising height on a dark plinth, set up on the verge before the station. */
function finSculpture(kit, s) {
  const g = facing(kit, s, 'left', 6);
  const b = g.on('trim');
  b.box(7.4, 0.9, 1.7, '#26282b', 0, 0.45, 0);
  b.box(7, 0.35, 1.3, '#17191b', 0, 1.05, 0);
  for (let i = 0; i < 10; i++) b.box(0.34, 5.2 - i * 0.13, 0.9, i % 2 ? '#e9e9ee' : '#f4f3f2', 3 - i * 0.66, 3.8 - i * 0.065, 0);
  for (let i = 0; i < 9; i++) b.box(0.06, 4.6 - i * 0.13, 0.5, '#9d8f9c', 2.67 - i * 0.66, 3.5 - i * 0.065, 0);
  g.block(0, 0, 4.4);
  g.done();
}

/** Mural of a sun, a face and turning wheels on the end wall of a station. */
const sunMural = () => painted(512, 512, (g, w, h) => {
  g.fillStyle = '#e7dcc4';
  g.fillRect(0, 0, w, h);
  const tones = ['#d9772b', '#23457c', '#e3ab3a', '#a63a2a', '#4d8f97', '#f1e6cf'];
  for (let k = 0; k < 9; k++) {
    g.beginPath();
    g.moveTo(k * 70 - 60, h);
    g.bezierCurveTo(k * 60 - 90, 330, k * 80 + 40, 260, k * 66 - 40, 0);
    g.lineWidth = 34 - k * 2;
    g.strokeStyle = tones[k % 5];
    g.stroke();
  }
  for (const [x, y, r] of [[330, 150, 118], [150, 350, 92], [400, 410, 74], [90, 110, 58]]) {
    for (let q = 0; q < 6; q++) {
      g.beginPath();
      g.arc(x, y, r * (1 - q / 6.5), 0, 7);
      g.fillStyle = tones[(q + (r % 5)) % 6];
      g.fill();
    }
    g.lineWidth = 5;
    g.strokeStyle = '#2b2430';
    for (let a = 0; a < 16; a++) {
      g.beginPath();
      g.moveTo(x + Math.cos(a * 0.3927) * r * 0.55, y + Math.sin(a * 0.3927) * r * 0.55);
      g.lineTo(x + Math.cos(a * 0.3927) * r * 0.95, y + Math.sin(a * 0.3927) * r * 0.95);
      g.stroke();
    }
  }
});

/** Both metro lines beyond Technopolis and their three stations. Returns the two decks. */
export function saltLakeMetro(kit, { metro, stations, line2, stations2 }) {
  // The new survey repeats a little of the finished track; it starts where the bare piers end.
  const on = metro.findIndex((p) => p[0] < -3530);
  let skipped = 0;
  for (let i = 1; i <= on; i++) skipped += Math.hypot(metro[i][0] - metro[i - 1][0], metro[i][1] - metro[i - 1][1]);
  const orange = kit.viaduct(metro.slice(on), { stations: stations.map((q) => ({ ...q, m: q.m - skipped })), face: ribbed(), pier: 'pier_cap' });
  stationFront(kit, orange, stations[0].m - skipped, 'আইটি সেন্টার', 'IT CENTRE');
  stationFront(kit, orange, stations[1].m - skipped, 'নলবন', 'NALBON');
  for (const q of stations) stationWalls(kit, orange, q.m - skipped);
  const green = kit.viaduct(line2, { stations: stations2, face: ribbed(), pier: 'pier_cap' });
  for (const q of stations2) stationWalls(kit, green, q.m);
  return { orange, green };
}

/** Where the line crosses from one side of the road to the other on a dark steel truss, streaked with yellow primer. */
function trussSpan(kit, line, x, z, long = 52) {
  const mid = line.project(x, z).s;
  const p = line.at(mid);
  const s = kit.track.P.project(p.x, p.z).s;
  const m = M().makeRotationY(p.heading).setPosition(p.x, p.y, p.z);
  const b = new GeoBuilder();
  const n = 8;
  const bay = long / n;
  for (const e of [-1, 1]) {
    const X = e * 4.9;
    for (const y of [-1.9, 4.4]) for (let i = 0; i < n; i++) b.box(0.5, 0.55, bay + 0.02, (i * 5 + (y > 0) + e) % 4 === 0 ? '#b98a2a' : '#363b3f', X, y, -long / 2 + (i + 0.5) * bay);
    for (let i = 0; i <= n; i++) {
      const z0 = -long / 2 + i * bay;
      b.box(0.42, 6.3, 0.42, i % 3 === 1 ? '#a97f2c' : '#3d4347', X, 1.25, z0);
      if (i < n) b.bar([X, i % 2 ? 4.4 : -1.9, z0], [X, i % 2 ? -1.9 : 4.4, z0 + bay], 0.2, i % 3 ? '#363b3f' : '#8d6f31', 4);
    }
  }
  for (let i = 0; i <= n; i++) b.box(9.8, 0.4, 0.4, '#363b3f', 0, 4.4, -long / 2 + i * bay);
  for (let i = 0; i < n; i++) for (const e of [-1, 1]) b.bar([-4.9 * e, 4.4, -long / 2 + i * bay], [4.9 * e, 4.4, -long / 2 + (i + 1) * bay], 0.1, '#454b4f', 4);
  kit.chunk(b.build().applyMatrix4(m), kit.mat.paint, s - 260, s + 260, { cast: true });
}

/** Enclosed footbridge across the road, x0 to x1 in metres left of the player's path. */
function footbridge(g, x0, x1, y, { glass = '#4a86b5', frame = '#e9ebe6', z = 0 } = {}) {
  const b = g.on('trim');
  const len = Math.abs(x1 - x0);
  const mid = (x0 + x1) / 2;
  b.box(len, 0.4, 3.6, frame, mid, y, z);
  b.box(len, 0.3, 3.9, '#3a78ad', mid, y + 3.05, z);
  for (const e of [-1, 1]) {
    b.box(len, 0.9, 0.12, frame, mid, y + 0.5, z + e * 1.75);
    g.on('facadeRing').box(len, 1.9, 0.06, glass, mid, y + 1.95, z + e * 1.72);
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 2) b.box(0.14, 2.1, 0.14, frame, x, y + 1.95, z + e * 1.75);
  }
}

/** Covered stair from the footpath up to a station: blue frame under a barrel roof. dir: +1 climbs in the driving direction. */
function stationStair(kit, s, side, dir, { lat = 9, rise = 5.8 } = {}) {
  const g = facing(kit, s, side, lat);
  const t = g.on('trim');
  const m = g.on('metal');
  const run = 11;
  const e = side === 'left' ? -dir : dir; // local x of the driving direction depends on the side faced
  const steps = 18;
  for (let i = 0; i < steps; i++) t.box(run / steps + 0.02, 0.32, 3, '#b9b3a8', e * (-run / 2 + ((i + 0.5) * run) / steps), 0.1 + (i * rise) / steps, 0);
  const slope = Math.atan2(rise, run) * e;
  const long = Math.hypot(run, rise);
  for (const z of [-1.6, 1.6]) {
    t.box(long, 1.1, 0.12, '#e8eae6', 0, rise / 2 + 0.55, z, 0, 0, slope);
    g.on('facadeRing').box(long, 1.3, 0.05, '#5b93b8', 0, rise / 2 + 1.75, z, 0, 0, slope);
    for (let i = 0; i <= 6; i++) t.box(0.13, 2.7, 0.13, '#1f5fa8', e * (-run / 2 + (i * run) / 6), (i * rise) / 6 + 1.35, z);
  }
  m.add(new THREE.CylinderGeometry(2, 2, long + 1, 24).scale(0.42, 1, 1), '#2b6cb2', M().makeRotationZ(slope - Math.PI / 2).setPosition(0, rise / 2 + 2.5, 0));
  // Landing at the head of the stairs, on columns.
  t.box(5, 0.4, 4, '#cfcabd', e * (run / 2 + 2.5), rise, 0);
  for (const z of [-1.5, 1.5]) t.box(0.5, rise, 0.5, '#d8d4c8', e * (run / 2 + 4), rise / 2, z);
  g.block(0, 0, 7);
  g.done();
  return g;
}

/** What belongs to IT Centre and Salt Lake Sector V stations at road level. */
function twinStations(kit, strip, a, b) {
  const { track } = kit;
  overDeck(kit, a - 52, a + 54, 0.88, 'deck_pale');
  const link = new Site(kit, (a + b) / 2, 0, { y: 0, reach: 260 });
  footbridge(link, -(beyond(kit, link.s, 'right', 4)), 15, 6.9);
  link.done();
  // Mosaic column beside the far carriageway, and a blue barrel roof at the western end.
  const g = facing(kit, b - 38, 'right', 3.2);
  const t = g.on('trim');
  const tones = ['#2f77a8', '#e0a92c', '#c5472f', '#efe9da', '#3e8a6a', '#7a4f93'];
  t.box(2.2, 6, 2.2, '#d9d3c6', 0, 3, 0);
  for (let y = 0; y < 14; y++) for (let x = 0; x < 6; x++) for (const f of [0, 1]) {
    const c = tones[(x * x + y * 2 + ((x * y) % 3) + f) % 6];
    if (f) t.box(0.05, 0.37, 0.32, c, 1.12, 0.5 + y * 0.39, -0.9 + x * 0.36);
    else t.box(0.32, 0.37, 0.05, c, -0.9 + x * 0.36, 0.5 + y * 0.39, 1.12);
  }
  g.block(0, 0, 2.6);
  g.done();
  stationStair(kit, b + 46, 'right', -1, { lat: 6.5 });
  stationStair(kit, a - 44, 'left', 1, { lat: 7 });
  const board = facing(kit, b + 70, 'right', 9, { y: 0 });
  board.on('paint').box(9.4, 2.6, 0.3, '#33383c', 0, 9, 0);
  for (const e of [-1, 1]) {
    board.sign(textPanel(1024, 270, { bg: '#f2c21b', border: '#1c2c55', items: [{ text: 'সল্টলেক সেক্টর ৫', bengali: true, size: 84, y: 0.24, color: '#1c2c55' }, { text: 'SALT LAKE SECTOR V', size: 88, y: 0.55, color: '#1c2c55' }, { text: 'with BANDHU BANK', size: 46, y: 0.83, color: '#a8231c' }] }), 9, 2.36, 0, 9, e * 0.17, e < 0 ? Math.PI : 0);
    board.on('metal').bar([e * 3.6, 0, 0], [e * 3.6, 7.8, 0], 0.16, '#8d979c', 8);
  }
  board.block(0, 0, 3);
  board.done();
  // Cream railings before the station, rust-brown ones below it, along the footpath.
  strip.along(a - 96, a + 60, 'left', 0.7, 2.4, (on, k, s) => {
    const c = s < a + 12 ? '#e3d7ac' : '#7b4632';
    const p = on('paint');
    for (const y of [0.3, 1]) p.box(2.4, 0.055, 0.055, c, 0, y, 0);
    for (let i = 0; i < 8; i++) p.box(0.035, 0.7, 0.035, c, -1.05 + i * 0.3, 0.65, 0);
    p.box(0.09, 1.1, 0.09, c, 1.2, 0.55, 0);
  }, { y: PATH, clear: 0 });
  // The red water main beside it.
  strip.along(a - 30, a + 50, 'left', 5.4, 4, (on) => on('paint').add(new THREE.CylinderGeometry(0.2, 0.2, 4.02, 12).rotateZ(Math.PI / 2).translate(0, 0.5, 0), '#a92f24'), { clear: 0 });
  return track;
}

/** Nalban station over the median: stairs on both sides, a glazed bridge, and the works that are still going on around it. */
function nalbanStation(kit, strip, s) {
  overDeck(kit, s - 58, s + 60, 0.88, 'deck_pale');
  stationStair(kit, s - 46, 'left', 1, { lat: 7 });
  stationStair(kit, s + 50, 'left', -1, { lat: 7 });
  stationStair(kit, s - 40, 'right', 1, { lat: 7 });
  stationStair(kit, s + 46, 'right', -1, { lat: 7 });
  const link = new Site(kit, s + 24, 0, { y: 0, reach: 260 });
  footbridge(link, -beyond(kit, s, 'right', 10), kit.track.half + 12, 6.4, { glass: '#3f88c4' });
  link.done();
  // White entrance hall: dark ribbon windows along the road, a mural on the end that faces the traffic, steel-framed link to the station.
  const g = facing(kit, s + 8, 'left', 24);
  const b = g.on('trim');
  b.box(24, 9.4, 9, '#eceeec', 0, 4.7, -4.5);
  for (const [y, w] of [[2.4, 21], [5.2, 21], [7.9, 14]]) {
    g.on('facadeRing').box(w, 1.35, 0.1, '#5d6c70', (w - 21) / 2, y, 0.03);
    for (let x = 0; x <= w; x += 2.625) b.box(0.12, 1.35, 0.16, '#dfe2e0', (w - 21) / 2 - w / 2 + x, y, 0.05);
  }
  for (const y of [3.75, 6.6]) b.box(24.1, 0.07, 0.12, '#b9bdbb', 0, y, 0.03);
  b.box(24.5, 0.35, 9.5, '#d9dcda', 0, 9.5, -4.5);
  picture(kit, g, sunMural(), 6.4, 8.8, -12.06, 4.6, -4.2, -Math.PI / 2);
  const steel = g.on('paint');
  for (const z of [0, 14]) for (const y of [4.9, 7.6]) steel.box(0.24, 0.3, 15, '#3f464a', -7 + (z ? 3 : 0), y, 7.5);
  for (let k = 0; k < 7; k++) for (const x of [-7, -4]) steel.bar([x, k % 2 ? 7.6 : 4.9, k * 2.1], [x, k % 2 ? 4.9 : 7.6, k * 2.1 + 2.1], 0.09, '#4b5357', 4);
  g.on('facadeRing').box(2.8, 2.3, 14.6, '#6f8086', -5.5, 6.25, 7.4);
  g.sign(textPanel(1024, 120, { bg: '#5b3b46', items: [{ text: 'নলবন', bengali: true, size: 74, x: 0.2 }, { text: 'नलबन', bengali: true, size: 74, x: 0.46 }, { text: 'NALBON', size: 84, x: 0.76, y: 0.54 }] }), 9, 1.05, 6, 7.95, 0.14);
  g.block(0, -4.5, 13);
  g.done();
  // Cream railings on both kerbs.
  for (const side of ['left', 'right']) strip.along(s - 76, s + 84, side, 0.6, 2.4, (on) => {
    const p = on('paint');
    for (const y of [0.4, 0.95]) p.box(2.4, 0.06, 0.06, '#e6d9b2', 0, y, 0);
    for (let i = 0; i < 6; i++) p.box(0.035, 0.6, 0.035, '#e6d9b2', -1 + i * 0.4, 0.68, 0);
    p.box(0.1, 1.15, 0.1, '#d8c896', 1.2, 0.57, 0);
  }, { y: PATH, clear: 0 });
}

// ------------------------------------------------------------------ the flyover

/** Blue pipe rails on the parapets, striped caps on the middle blocks and ropes of lights round the lamp posts. */
function flyoverTrim(kit, strip) {
  const { P, O, half } = kit.track;
  for (let s = 6; s < P.length - 6; s += 3) {
    const i = P.indexAt(s);
    if (s < kit.track.sOf(7000) || P.y[i] < 0.3) continue;
    const slope = Math.atan2(P.at(s + 1.5).y - P.at(s - 1.5).y, 3);
    for (const [path, sign] of [[P, -1], [O, 1]]) {
      const at = path === O ? O.s[i] : s;
      const p = strip.pen('paint', s, kit.matrix(at, sign * (half + 0.62), { path }));
      p.box(0.09, 0.09, 3.04, '#2a6cb8', 0, 1.42, 0, -slope);
      p.box(0.07, 0.44, 0.07, '#2a6cb8', 0, 1.2, 0);
    }
    const mid = strip.pen('paint', s, kit.matrix(s, half + 0.32 + kit.medianGap[i] / 2));
    for (let k = 0; k < 4; k++) mid.box(0.56, 0.04, 0.76, k % 2 ? '#f1f1ec' : '#8a8f92', 0, 0.98, -1.1 + k * 0.75, -slope);
  }
  for (let k = 1; k * LAMP_SPACING < P.length; k++) {
    const s = k * LAMP_SPACING;
    const i = P.indexAt(s);
    if (s < kit.track.sOf(7000) || P.y[i] < 0.3) continue;
    const g = strip.pen('glow', s, kit.matrix(s, half + 0.32 + kit.medianGap[i] / 2));
    for (let q = 0; q < 46; q++) {
      const a = q * 0.75;
      g.box(0.035, 0.05, 0.035, q % 2 ? '#7db4ff' : '#e8f0ff', Math.cos(a) * 0.17, 1.4 + q * 0.14, Math.sin(a) * 0.17);
    }
  }
}

/** The curved offices beside the flyover: garden, lattice pergola and the glass tower with brown bands. */
function campus(kit, strip, from, to, clear) {
  // The road is up on the flyover here, so the fence cannot use the footpath frame.
  const { P, half } = kit.track;
  for (let s = from; s < to; s += s < clear ? 3.4 : 3) {
    const p = P.at(s, -half - 17);
    if (kit.onStreet(p.x, p.z) || kit.isBlocked(p.x, p.z, 0.4)) continue;
    const m = kit.matrix(s, -half - 17, { y: GROUND_Y, yaw: -Math.PI / 2 });
    WALLS[s < clear ? 'blueWhite' : 'iron'][1]((mat) => strip.pen(mat, s, m));
  }
  const g = facing(kit, (clear + to) / 2 + 12, 'left', 27, { reach: 260 });
  const b = g.on('trim');
  for (let x = -15; x <= 15; x += 5) for (const z of [-2.4, 2.4]) b.box(0.4, 3.4, 0.4, '#e9e3d2', x, 1.7, z);
  for (const z of [-2.4, 2.4]) b.box(32, 0.3, 0.34, '#e9e3d2', 0, 3.5, z);
  for (let x = -15.6; x <= 15.7; x += 0.8) b.box(0.12, 0.24, 6.4, '#d8cfb8', x, 3.75, 0);
  for (const x of [-10, 0, 10]) g.block(x, 0, 4);
  g.done();
}

// ------------------------------------------------------------------ on to the park

/** Police barricade: red and blue panel on striped posts. */
function barricades(strip, list) {
  const { kit } = strip;
  for (const [s, lat, turn = 0] of list) {
    const p = strip.pen('paint', s, kit.matrix(s, lat, { yaw: turn, y: 0.08 }));
    for (const x of [-1.1, 1.1]) {
      for (let k = 0; k < 6; k++) p.box(0.07, 0.24, 0.07, k % 2 ? '#f3f3ee' : '#c92d22', x, 0.12 + k * 0.24, 0);
      p.box(0.07, 0.07, 0.8, '#c92d22', x, 0.04, 0);
    }
    p.box(2.1, 0.44, 0.04, '#c92d22', 0, 1.1, 0);
    p.box(2.1, 0.44, 0.04, '#1d3f92', 0, 0.62, 0);
    for (const y of [1.1, 0.62]) p.box(1.4, 0.13, 0.05, '#f3f3ee', 0, y, 0);
  }
}

/** Steel crowd barriers side by side: blue frames, grey bars, a notice on every other one. */
function steelBarriers(strip, from, to, lat) {
  const { kit } = strip;
  for (let s = from, k = 0; s < to; s += 2.4, k++) {
    const p = strip.pen('paint', s, kit.matrix(s, lat, { yaw: -Math.PI / 2 + (((k * 5) % 7) - 3) * 0.03, y: PATH }));
    const c = k % 3 ? '#9aa1a5' : '#2f7fb8';
    for (const x of [-1.05, 1.05]) {
      p.box(0.05, 1.15, 0.05, c, x, 0.6, 0);
      p.box(0.05, 0.05, 0.6, c, x, 0.04, 0);
    }
    for (const y of [0.22, 1.15]) p.box(2.1, 0.05, 0.05, c, 0, y, 0);
    if (k % 2) {
      p.box(1.7, 0.62, 0.03, '#f1f2ef', 0, 0.72, 0);
      for (const e of [-1, 1]) for (const [w, y] of [[1.2, 0.84], [0.7, 0.62]]) p.box(w, 0.1, 0.01, '#c23327', 0, y, e * 0.02);
    } else for (let x = -0.9; x < 1; x += 0.18) p.box(0.025, 0.92, 0.025, c, x, 0.68, 0);
  }
}

/** Beige railing on both edges of the median, below the station. */
function medianRailings(strip, from, to) {
  const { kit } = strip;
  const { half } = kit.track;
  for (let s = from; s < to; s += 3) {
    const gap = kit.medianGap[kit.track.P.indexAt(s)];
    for (const lat of [half + 0.75, half + gap - 0.1]) {
      const p = strip.pen('paint', s, kit.matrix(s, lat, { yaw: Math.PI / 2, y: PATH }));
      p.box(0.09, 1.5, 0.09, '#a99c85', 1.5, 0.75, 0);
      for (const y of [0.25, 1.35]) p.box(3, 0.055, 0.055, '#b8ab93', 0, y, 0);
      for (let x = -1.38; x < 1.4; x += 0.23) p.box(0.03, 1.12, 0.03, '#b8ab93', x, 0.8, 0);
    }
  }
}

/** Threads of small lights hung on the metro piers beside the road. */
function fairyLights(kit, strip, from, to) {
  const { half } = kit.track;
  const rng = makeRng(31);
  for (let s = from; s < to; s += 1.7) {
    const g = strip.pen('glow', s, kit.matrix(s, half + 1 + rng() * 1.4, { y: 0 }));
    const drop = rng.range(1.2, 3.4);
    for (let y = 0; y < drop; y += 0.3) g.box(0.03, 0.03, 0.03, rng() < 0.7 ? '#ffdf9a' : '#9fc4ff', 0, 7.6 - y, 0);
  }
}

/** Food stalls under tarpaulins with their benches, burners and customers' bikes. */
function foodStalls(kit, from, to) {
  const { P } = kit.track;
  const rng = makeRng(64);
  const names = [['চা', true], ['ROLL CORNER', false], ['ঘুগনি আলুরদম', true], ['MOMO & CHOW', false], ['ফুচকা', true], ['লুচি তরকারি', true], ['JUICE', false], ['বিরিয়ানি', true]];
  let k = 0;
  for (let s = from; s < to; s += 5.4, k++) {
    if (kit.openL(P.indexAt(s))) continue;
    const g = facing(kit, s, 'left', 7.4, { reach: 130 });
    const p = g.on('paint');
    const sheetTone = ['#2a62ad', '#d9a21f', '#2c7f9e', '#c9452f', '#3a8a4c'][k % 5];
    for (const x of [-2.2, 2.2]) for (const [z, h] of [[-1.4, 2.7], [1.5, 2.3]]) p.bar([x, 0, z], [x, h, z], 0.045, '#9b7b4e', 5);
    p.box(5, 0.05, 3.6, sheetTone, 0, 2.55, 0.1, 0.13, 0, rng.range(-0.04, 0.04));
    p.box(4.8, 0.4, 0.03, sheetTone, 0, 2.12, 1.86);
    for (const [w, h, d, c, x, y, z] of [[4.2, 0.9, 0.9, rng.pick(['#8c5a36', '#b7bcbd', '#3d6b8f']), 0, 0.45, 0.7], [4.3, 0.05, 1, '#c7c2b4', 0, 0.92, 0.7], [4.4, 2, 0.05, rng.pick(['#d8cfb8', '#7f9aa8']), 0, 1.1, -1.4], [2, 0.08, 0.35, '#8c6a42', -1, 0.45, 2.3], [2, 0.08, 0.35, '#8c6a42', 1.4, 0.45, 2.3]]) p.box(w, h, d, c, x, y, z);
    for (const x of [-1.8, -0.2, 0.6, 2.2]) p.box(0.06, 0.42, 0.3, '#6e5030', x, 0.21, 2.3);
    for (let i = 0; i < 9; i++) {
      const r = rng.range(0.08, 0.22);
      p.cyl(r, r * 0.85, rng.range(0.12, 0.34), rng.pick(['#c9cdd0', '#b5813f', '#e4e1d6', '#c8452f', '#3b8a4d']), -1.9 + i * 0.46, 1.08, 0.65 + rng.range(-0.2, 0.2), 12);
    }
    const [text, bengali] = names[k % names.length];
    g.sign(textPanel(512, 100, { bg: ['#b3231c', '#f2c230', '#1d7440', '#1c5fb0'][k % 4], items: [{ text, bengali, size: 68, y: 0.54, color: k % 4 === 1 ? '#3b1c10' : '#ffffff' }] }), 2.9, 0.56, 0, 2.05, 1.9);
    g.block(0, 0, 2.6);
    g.done();
  }
}

/** Colourful waves in the manner of the mural at the park's entrance. */
const waves = (logo) => painted(1024, 1024, (g, w, h) => {
  g.fillStyle = '#143c78';
  g.fillRect(0, 0, w, h);
  const tones = ['#e8478b', '#f59fbe', '#1d9bd1', '#7fd0e6', '#2fa85a', '#a8d84c', '#f6c62e', '#f08a24', '#5a3d99', '#17306b'];
  for (let k = 0; k < 15; k++) {
    g.beginPath();
    const y0 = (k / 15) * h * 1.25 - 140;
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y0 + Math.sin(x * 0.0075 + k * 0.85) * 88 + Math.sin(x * 0.017 + k * 1.9) * 30);
    g.lineTo(w, h);
    g.fillStyle = tones[(k * 3) % tones.length];
    g.fill();
    g.lineWidth = 9;
    g.strokeStyle = 'rgba(255,255,255,.75)';
    g.stroke();
  }
  for (let i = 0; i < 26; i++) {
    g.beginPath();
    g.arc((i * 211) % w, (i * 137) % h, 10 + ((i * 7) % 26), 0, 7);
    g.fillStyle = tones[(i * 7) % tones.length];
    g.fill();
    g.lineWidth = 5;
    g.stroke();
  }
  if (!logo) return;
  // The name in fat graffiti letters, each its own colour and tilt.
  const line = (text, y, size, step) => [...text].forEach((c, i) => {
    g.save();
    g.translate(w / 2 + (i - (text.length - 1) / 2) * step, y + (i % 2 ? 14 : -14));
    g.rotate((i % 2 ? 1 : -1) * 0.07);
    g.font = `900 ${size}px ${SIGN_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    for (const [lw, c2] of [[62, '#101c3c'], [34, '#ffffff']]) {
      g.lineWidth = lw;
      g.strokeStyle = c2;
      g.strokeText(c, 0, 0);
    }
    g.fillStyle = ['#e5322d', '#f7b71d', '#1d8fd0', '#2fa85a', '#e8478b'][i % 5];
    g.fillText(c, 0, 0);
    g.restore();
  });
  line('NIKKO', 380, 270, 178);
  line('PARK', 680, 270, 196);
});

/** Umbrella and cart of a street vendor. */
function vendor(p, x, z, kind, tones) {
  if (kind === 'ice') {
    p.box(1.7, 0.85, 0.85, tones[0], x, 0.85, z);
    p.box(1.74, 0.1, 0.9, '#f3f4f1', x, 1.3, z);
    p.box(1.2, 0.3, 0.02, '#f3f4f1', x, 0.9, z + 0.44);
    p.box(0.8, 0.12, 0.03, tones[1], x, 0.9, z + 0.45);
    for (const e of [-0.6, 0.6]) p.cyl(0.32, 0.32, 0.06, '#1b1c1e', x + e, 0.32, z + 0.46, 14, Math.PI / 2);
  } else {
    p.box(1.8, 0.8, 1, '#8c5f38', x, 0.4, z);
    for (let i = 0; i < 12; i++) p.cyl(0.13, 0.13, 0.2, tones[i % 2], x - 0.75 + (i % 6) * 0.3, 0.92, z - 0.25 + Math.floor(i / 6) * 0.45, 9);
  }
  p.bar([x + 0.2, 0.8, z], [x + 0.2, 2.35, z], 0.03, '#d9d9d2', 5);
  const n = 12;
  for (let i = 0; i < n; i++) p.add(new THREE.ConeGeometry(1.45, 0.5, 2, 1, true, (i / n) * Math.PI * 2, (Math.PI * 2) / n).translate(x + 0.2, 2.45, z), i % 2 ? tones[0] : tones[1]);
  for (let i = 0; i < n; i++) p.add(new THREE.ConeGeometry(1.44, 0.48, 2, 1, true, (i / n) * Math.PI * 2, (Math.PI * 2) / n).scale(-1, 1, 1).translate(x + 0.2, 2.44, z), i % 2 ? tones[1] : tones[0]);
}

/** Entrance of the amusement park: stepped white fins round the mural, ticket halls, the domed pavilion and the traders outside. */
function parkGate(kit, s) {
  const g = facing(kit, s, 'left', 25, { reach: 340 });
  const b = g.on('trim');
  const p = g.on('paint');
  const [white, shade, hole] = ['#f2f1ec', '#d9d8d1', '#8e9294'];

  // Fins step down from the middle on either side, their faces pierced by a lattice.
  for (const e of [-1, 1]) {
    [[6.9, 15.6, 2.6, 4.4], [9.2, 13.2, 2, 3.6], [11.1, 10.8, 1.8, 2.9], [12.8, 8.4, 1.6, 2.3], [14.3, 6, 1.4, 1.8]].forEach(([x, h, w, d], i) => {
      b.box(w - 0.12, h, d, white, e * x, h / 2, -d / 2 + 0.9);
      b.box(w, 0.3, d + 0.2, shade, e * x, h + 0.05, -d / 2 + 0.9);
      const [nx, step] = [Math.max(2, Math.floor((w - 0.5) / 0.52)), 0.62];
      for (let y = 3.4; y < h - 0.9; y += step) for (let k = 0; k < nx; k++) b.add(new THREE.CircleGeometry(0.2, 4).translate(e * x + (k - (nx - 1) / 2) * 0.52, y, 0.912 + i * 0.0005), hole);
    });
  }
  b.box(11.4, 13.4, 1.6, white, 0, 6.7, -1.4);
  b.box(12, 0.5, 2.2, shade, 0, 13.6, -1.2);
  picture(kit, g, waves(true), 10.6, 7.6, 0, 9.2, -0.57);
  for (const e of [-1, 1]) b.box(0.4, 8, 0.4, shade, e * 5.5, 9.2, -0.5);
  // Arched lattice over the brown shutter.
  b.box(10.4, 0.35, 0.5, shade, 0, 5.2, -0.5);
  p.add(new THREE.CircleGeometry(4.5, 28, 0, Math.PI).scale(1, 0.38, 1).translate(0, 3.45, -0.57), '#6f7376');
  for (let i = -7; i <= 7; i++) {
    const h = 1.68 * Math.sqrt(Math.max(0, 1 - (i / 7.6) ** 2));
    b.box(0.09, h, 0.12, white, i * 0.58, 3.45 + h / 2, -0.52);
  }
  for (const y of [3.85, 4.3, 4.75]) b.box(9 * Math.sqrt(Math.max(0, 1 - ((y - 3.45) / 1.72) ** 2)), 0.08, 0.12, white, 0, y, -0.52);
  p.box(9, 3.4, 0.12, '#74462c', 0, 1.7, -0.55);
  for (let y = 0.15; y < 3.4; y += 0.2) p.box(9, 0.04, 0.06, '#5c3621', 0, y, -0.47);

  // Low white walls with red-lined arches, pennants on top.
  for (const e of [-1, 1]) for (let i = 0; i < 6; i++) {
    const x = e * (17.2 + i * 3.6);
    b.box(3.6, 3, 0.4, white, x, 1.5, -1);
    b.box(3.7, 0.2, 0.6, '#c8352c', x, 3.05, -1);
    const arch = new THREE.Shape().moveTo(-1.2, 0).lineTo(1.2, 0).lineTo(1.2, 1.3);
    arch.absarc(0, 1.3, 1.2, 0, Math.PI, false);
    const inner = new THREE.Shape().moveTo(-1.02, 0).lineTo(1.02, 0).lineTo(1.02, 1.3);
    inner.absarc(0, 1.3, 1.02, 0, Math.PI, false);
    p.add(new THREE.ShapeGeometry(arch, 10).translate(x, 0.15, -0.785), '#c8352c');
    p.add(new THREE.ShapeGeometry(inner, 10).translate(x, 0.15, -0.77), i % 2 ? '#e4ecee' : '#dfe9d8');
    p.bar([x + 1.8, 3.1, -1], [x + 1.8, 5.6, -1], 0.035, '#c9cdd0', 5);
    p.add(new THREE.CircleGeometry(0.62, 3).scale(1.2, 0.5, 1).translate(x + 1.1, 5.2, -1), ['#e5322d', '#f7b71d', '#1d8fd0', '#2fa85a'][i % 4]);
    p.add(new THREE.CircleGeometry(0.62, 3).scale(1.2, 0.5, 1).rotateY(Math.PI).translate(x + 1.1, 5.2, -1.01), ['#e5322d', '#f7b71d', '#1d8fd0', '#2fa85a'][i % 4]);
  }
  // Ticket counters under grey canopies.
  for (const [x, text] of [[-20, 'TICKET COUNTER'], [20, 'MAY I HELP YOU'], [28.6, 'ENQUIRY']]) {
    b.box(6.4, 3.1, 2.8, '#e9e7df', x, 1.55, 1.2);
    b.box(7.4, 0.22, 4.6, '#7f8688', x, 3.3, 1.9);
    for (const k of [-1.9, 0, 1.9]) {
      p.box(1.3, 1.1, 0.06, '#26323a', x + k, 1.75, 2.62);
      p.box(1.4, 0.07, 0.4, '#8f9698', x + k, 1.15, 2.75);
    }
    for (const k of [-3.4, 3.4]) p.bar([x + k, 0, 4], [x + k, 3.2, 4], 0.05, '#8f9698', 6);
    g.sign(textPanel(1024, 130, { bg: text === 'MAY I HELP YOU' ? '#1c4fa0' : '#c8352c', items: [{ text, size: 92, y: 0.54 }] }), 5.4, 0.69, x, 3.75, 4.1);
    b.box(5.6, 0.8, 0.1, '#51565a', x, 3.75, 4);
  }

  // Cube painted all over with waves.
  const cube = waves(false);
  b.box(10, 8.4, 10, '#e9e7df', 41, 4.2, -6);
  picture(kit, g, cube, 10, 8.4, 41, 4.2, -0.98);
  picture(kit, g, cube, 10, 8.4, 35.98, 4.2, -6, -Math.PI / 2);
  picture(kit, g, cube, 10, 8.4, 46.02, 4.2, -6, Math.PI / 2);

  // Round pavilion: zigzag rim in red, green and white below a stepped silver dome.
  const [cx, cz] = [-46, -8];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.cyl(0.24, 0.24, 4.4, '#f2f1ec', cx + Math.cos(a) * 7, 2.2, cz + Math.sin(a) * 7, 10);
  }
  b.cyl(4.6, 4.6, 4.2, '#dfe6e8', cx, 2.1, cz, 28);
  b.cyl(7.8, 7.8, 0.9, '#f4f3ee', cx, 4.7, cz, 36);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    p.put(new THREE.CircleGeometry(0.72, 3, -Math.PI / 2), ['#d3302a', '#2c8f4a', '#f7f6f0'][i % 3], cx + Math.sin(a) * 7.86, 4.75, cz + Math.cos(a) * 7.86, 0, a);
  }
  const dome = [[7.5, 5.15], [7.3, 6], [5.9, 6.4], [5.7, 7.3], [4.3, 7.7], [4.1, 8.6], [2.7, 9], [2.4, 10], [1.2, 10.6], [0.5, 12.4], [0.05, 13]].map(([r, y]) => new THREE.Vector2(r, y));
  g.on('metal').add(new THREE.LatheGeometry(dome, 36).translate(cx, 0, cz), '#c3c9cd');
  p.put(new THREE.SphereGeometry(0.42, 12, 8), '#d3302a', cx, 13.2, cz);
  p.cyl(0.02, 0.28, 1.6, '#1d5fb3', cx, 14.3, cz, 10);

  // Blue shed and a couple of yellow and orange shops towards the bus stop.
  b.box(16, 5, 9, '#2f73b8', -64, 2.5, -8);
  for (let x = -71.6; x < -56.3; x += 0.6) b.box(0.12, 4.8, 0.08, '#275f9a', x, 2.5, -3.46);
  p.add(prism([[-72.4, -13], [-55.6, -13], [-55.6, -3], [-72.4, -3]], 5, [5.2, 5.2, 7, 7]), '#8d989d');
  [[-52, '#f0bd2c', 'COOL POINT', '#c22b23'], [-57.4, '#ea7f2a', 'ফুড কর্নার', '#ffffff'], [-62.8, '#f0bd2c', 'TOYS & GIFTS', '#1c4fa0']].forEach(([x, tone, text, fg]) => {
    b.box(5, 3.4, 4, tone, x, 1.7, 0);
    p.box(4.2, 1.6, 0.06, '#2a2520', x, 1.6, 2.02);
    for (let i = 0; i < 11; i++) p.box(0.26, 0.3 + (i % 3) * 0.1, 0.12, ['#c8452f', '#e9e4d6', '#2f6fb3', '#3b8a4d'][i % 4], x - 1.8 + i * 0.36, 1.05, 2.1);
    p.box(5.2, 0.06, 1.5, '#e9e4d6', x, 2.7, 2.7, 0.2);
    g.sign(textPanel(768, 110, { bg: tone, items: [{ text, bengali: /[^\x00-\x7f]/.test(text), size: 78, y: 0.54, color: fg }] }), 4.6, 0.66, x, 3.1, 2.06);
  });

  // Hawkers between the slip road and the wall.
  const tones = [['#d3302a', '#f7f6f0'], ['#1d5fb3', '#f6c62e'], ['#2c8f4a', '#f7f6f0'], ['#e8478b', '#f7f6f0'], ['#f08a24', '#1d5fb3']];
  const rng = makeRng(17);
  for (let i = 0; i < 17; i++) {
    const x = -34 + i * 4.3 + rng.range(-0.8, 0.8);
    if (Math.abs(x) < 6) continue;
    vendor(p, x, 6.2 + rng.range(-0.8, 0.8), i % 4 === 1 ? 'ice' : 'cart', i % 4 === 1 ? ['#1d6fc0', '#d3302a'] : tones[i % 5]);
  }
  for (const x of [-38, -14, 13, 34]) {
    p.bar([x, 0, 7.6], [x, 2.6, 7.6], 0.05, '#7c8588', 6);
    p.box(0.75, 0.95, 0.35, '#f0c020', x, 2.5, 7.6);
  }
  b.box(120, 0.1, 13, '#bdb4a5', -6, 0.03, 4); // paved forecourt
  for (const x of [-64, -46, -28, -14, 0, 14, 28, 41]) g.block(x, -4, 10);
  for (let x = -66; x < 50; x += 6) g.block(x, 5, 3.4);
  g.done();
  return g;
}

/** The white timber-framed coaster and the water slides that rise above the trees inside. */
function rides(kit, s) {
  const g = facing(kit, s, 'left', 95, { reach: 420 });
  const p = g.on('paint');
  const m = g.on('metal');
  const high = (t) => 4 + 13 * Math.max(0, Math.sin(t * Math.PI * 2 * 2.5 + 1.2)) ** 1.4 * (1 - t * 0.45) + 2.5;
  const at = (t) => {
    const a = t * Math.PI * 2;
    return [Math.cos(a) * 52, high(t), Math.sin(a) * 20 - 24];
  };
  const n = 120;
  for (let i = 0; i < n; i++) {
    const [a, b] = [at(i / n), at((i + 1) / n)];
    const l = Math.hypot(a[0], (a[2] + 24) * 2.6) || 1;
    const [nx, nz] = [a[0] / l, ((a[2] + 24) * 2.6) / l];
    for (const e of [-0.7, 0.7]) p.bar([a[0] + nx * e, a[1], a[2] + nz * e], [b[0] + nx * e, b[1], b[2] + nz * e], 0.09, '#c8352c', 5);
    if (i % 2) continue;
    for (const e of [-1.3, 1.3]) p.bar([a[0] + nx * e, 0, a[2] + nz * e], [a[0] + nx * e * 0.6, a[1], a[2] + nz * e * 0.6], 0.09, '#eceae2', 4);
    const c = at((i + 2) / n);
    for (let y = 2; y < Math.min(a[1], c[1]) - 0.5; y += 2.6) {
      p.bar([a[0], y, a[2]], [c[0], y, c[2]], 0.06, '#e2e0d7', 4);
      p.bar([a[0], y - 2, a[2]], [c[0], Math.min(c[1], y + 0.6), c[2]], 0.045, '#d9d6cb', 4);
    }
  }
  // Water slides on a steel tower.
  const T = [66, 4];
  for (const [x, z] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) m.bar([T[0] + x, 0, T[1] + z], [T[0] + x, 11, T[1] + z], 0.14, '#9aa4a8', 6);
  p.box(5, 0.3, 5, '#e9ebe6', T[0], 10.6, T[1]);
  p.add(new THREE.ConeGeometry(3.8, 2, 4, 1).rotateY(Math.PI / 4).translate(T[0], 14, T[1]), '#d3302a');
  ['#f0c020', '#1d8fd0', '#2fa85a'].forEach((c, k) => {
    const pts = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      pts.push(new THREE.Vector3(T[0] - 3 + Math.sin(t * 7 + k * 2) * 3.5 - k * 5 * t, 10.4 * (1 - t) ** 1.15 + 0.8, T[1] + 3 + t * 21));
    }
    p.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.75, 8), c);
  });
  for (const x of [-46, -23, 0, 23, 46, 66]) g.block(x, -10, 13);
  g.done();
}

/** Openwork globe among the palms of the median. */
function globe(kit, s) {
  const g = new Site(kit, s, kit.track.half + 2.2, { y: PATH });
  const m = g.on('metal');
  g.on('trim').cyl(1.3, 1.6, 0.9, '#b9402f', 0, 0.45, 0, 24);
  g.on('trim').cyl(0.4, 0.7, 1.1, '#e9e7df', 0, 1.4, 0, 16);
  const R = 1.7;
  const y = 3.5;
  for (let k = 0; k < 6; k++) m.put(new THREE.TorusGeometry(R, 0.045, 5, 36), '#d5dbe0', 0, y, 0, 0, (k * Math.PI) / 6);
  for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) m.put(new THREE.TorusGeometry(R * Math.cos(a), 0.04, 5, 32), '#c3cad0', 0, y + R * Math.sin(a), 0, Math.PI / 2);
  for (const [a, e, r] of [[0.3, 0.3, 0.7], [1.3, 0.1, 0.5], [2.2, 0.5, 0.75], [3.4, -0.1, 0.8], [4.6, -0.4, 0.55], [5.5, 0.35, 0.6]]) g.on('paint').put(new THREE.CircleGeometry(r, 9), '#2f86c0', Math.sin(a) * Math.cos(e) * 1.6, y + Math.sin(e) * 1.6, Math.cos(a) * Math.cos(e) * 1.6, -e, a);
  for (const [a, e, r] of [[0.3, 0.3, 0.7], [1.3, 0.1, 0.5], [2.2, 0.5, 0.75], [3.4, -0.1, 0.8], [4.6, -0.4, 0.55], [5.5, 0.35, 0.6]]) g.on('paint').put(new THREE.CircleGeometry(r, 9), '#2c7f49', -Math.sin(a) * Math.cos(e) * 1.58, y + Math.sin(e) * 1.58, -Math.cos(a) * Math.cos(e) * 1.58, e, a);
  g.done();
}

/** Red and white bollards down the middle, with an advertisement or a police notice on every other one. */
function dividerPosts(kit, strip, from, to) {
  const { P, half } = kit.track;
  const ad = kit.signMaterial(textPanel(512, 360, { bg: '#c3211d', border: '#ffffff', items: [{ text: 'PRITOM', size: 118, y: 0.38 }, { text: 'গয়না ও শাড়ি', bengali: true, size: 66, y: 0.74, color: '#ffe08a' }] }), { boost: 0.8 });
  const law = kit.signMaterial(textPanel(512, 360, { bg: '#152c6b', border: '#ffffff', items: [{ text: 'BIDHANNAGAR', size: 74, y: 0.27 }, { text: 'CITY POLICE', size: 74, y: 0.52 }, { text: 'আস্তে চলুন', bengali: true, size: 62, y: 0.79, color: '#ffd23a' }] }), { boost: 0.8 });
  const faces = [[], []];
  let k = 0;
  for (let s = from; s < to; s += 3, k++) {
    const at = P.at(s, half + 0.16);
    if (at.y > 0.12 || kit.track.turnAt(at.x, at.z, 1)) continue;
    const m = kit.matrix(s, half + 0.16, { y: PATH });
    const p = strip.pen('paint', s, m);
    for (let q = 0; q < 5; q++) p.cyl(0.07, 0.07, 0.24, q % 2 ? '#f4f4f0' : '#cf2a20', 0, 0.12 + q * 0.24, 0, 10);
    if (k % 2) continue;
    p.box(1.15, 0.84, 0.05, '#2a2d30', 0, 1.5, 0);
    for (const e of [0, Math.PI]) faces[(k / 2) % 2].push(new THREE.PlaneGeometry(1.08, 0.77).translate(0, 1.5, 0.03).rotateY(e).applyMatrix4(m));
  }
  faces.forEach((list, i) => {
    const b = new GeoBuilder();
    for (const q of list) b.add(q);
    if (!b.empty) kit.chunk(b.build(), i ? law : ad, from - 120, to + 120, { receive: false });
  });
}

/** Little watch post on legs beside an old wall. */
function watchPost(kit, s, lat) {
  const g = facing(kit, s, 'left', lat);
  const b = g.on('trim');
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.24, 3.4, 0.24, '#a79f90', x, 1.7, z);
  b.box(2.8, 0.2, 2.8, '#b6ae9e', 0, 3.4, 0);
  for (const e of [-1, 1]) {
    b.box(2.6, 0.9, 0.14, '#c7b794', 0, 3.9, e * 1.25);
    b.box(0.14, 0.9, 2.6, '#c7b794', e * 1.25, 3.9, 0);
  }
  for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) b.box(0.14, 2.3, 0.14, '#a79f90', x, 4.6, z);
  b.add(new THREE.ConeGeometry(2.4, 1, 4).rotateY(Math.PI / 4).translate(0, 6.2, 0), '#8d4a37');
  g.block(0, 0, 2.4);
  g.done();
}

/** Grey guard tower at the corner of a wall: two storeys, slit windows and a pitched roof. */
function guardTower(kit, s, lat) {
  const g = facing(kit, s, 'left', lat);
  const b = g.on('trim');
  b.box(3, 5.8, 3, '#a9adaf', 0, 2.9, 0);
  b.box(3.2, 0.16, 3.2, '#7d8387', 0, 3, 0);
  for (const y of [1.9, 4.4]) for (const e of [-0.7, 0.7]) {
    b.box(0.22, 1, 0.06, '#23282b', e, y, 1.5);
    for (const x of [-1.5, 1.5]) b.box(0.06, 1, 0.22, '#23282b', x, y, e);
  }
  b.add(new THREE.ConeGeometry(2.5, 1.5, 4).rotateY(Math.PI / 4).translate(0, 6.55, 0), '#5d666c');
  g.block(0, 0, 2.4);
  g.done();
}

/** Slim white posts with three globes, along the grassland. */
function globeLamps(kit, strip, from, to) {
  strip.along(from, to, 'left', 5.8, 22, (on) => {
    const p = on('paint');
    p.cyl(0.07, 0.11, 4.6, '#dfe2df', 0, 2.3, 0);
    for (const e of [-1, 0, 1]) {
      if (e) p.bar([0, 4.1, 0], [e * 0.6, 4.35, 0], 0.035, '#dfe2df');
      p.add(new THREE.SphereGeometry(0.24, 12, 8).translate(e * 0.6, e ? 4.6 : 4.85, 0), '#f6f4ea');
    }
  });
}

// ------------------------------------------------------------------ all of it

/** Everything that stands between Technopolis and the end of the road. Called before footprints and trees are placed. */
export function saltLake(kit, map, { orange }) {
  const { track } = kit;
  const at = (ref) => track.sOf(ref);
  const { half } = track;
  const strip = new Strip(kit);
  const blue = alpona();

  const over = track.P.at(at(6078), 2);
  trussSpan(kit, orange, over.x, over.z);
  sectorShops(kit, at(6112));
  towerGate(kit, at(6186));
  worksGate(kit, at(6262));
  residentsGate(kit, at(6284));
  wall(strip, 'garden', at(6140), at(6214), 'left', 6);
  wall(strip, 'pink', at(6150), at(6272), 'right', 6);
  wall(strip, 'mural', at(6216), at(6252), 'left', 4.7);
  wall(strip, 'mural', at(6276), at(6336), 'left', 6);
  wall(strip, 'pink', at(6296), at(6420), 'right', 6);
  wall(strip, 'stone', at(6338), at(6440), 'left', 6);
  wall(strip, 'diamond', at(6444), at(6548), 'left', 6);
  guardTower(kit, at(6553), 8.4);
  const clear = track.P.at(at(6534), -half - 3.75); // nobody sells tea in front of this wall
  kit.block(clear.x, clear.z, 0.6);
  wall(strip, 'pink', at(6424), at(6500), 'right', 6);
  // Trees in round planters painted navy.
  for (let s = at(6345); s < at(6440); s += 12) {
    const p = strip.pen('trim', s, kit.matrix(s, -half - 3.3, { y: PATH }));
    p.cyl(1.05, 1.1, 0.62, '#20346b', 0, 0.31, 0, 20);
    p.cyl(1.12, 1.12, 0.1, '#eef0ec', 0, 0.62, 0, 20);
    const q = track.P.at(s, -half - 3.3);
    kit.place('neem', q.x, 0.7, q.z, s, s, 0.62);
  }
  // A container under green net on the median.
  const box = new Site(kit, at(6352), half + 3.6, { y: PATH });
  box.on('paint').box(2.4, 2.5, 7, '#2f7a4d', 0, 1.35, 0);
  for (let z = -3.3; z < 3.4; z += 0.5) box.on('paint').box(2.5, 2.55, 0.06, '#3c8f5d', 0, 1.36, z);
  box.done();

  bendWorks(kit, strip, at(6540), at(6606));
  pumpHouse(kit, at(6592), blue, { lat: 7.5 });
  pumpHouse(kit, at(6612), blue, { lat: 7.5, w: 4, h: 3.2, d: 3.4 });
  pumpHouse(kit, at(7560), blue, { lat: 18.4, w: 9, h: 7.6, d: 4.5, tank: true });
  clockPost(kit, at(6640), beyond(kit, at(6640), 'right', 2.6));
  powerLine(kit, [[at(6470), -54], [at(6566), -34], [at(6806), -76]], 31);
  strip.along(at(6626), at(6760), 'right', 6.2, 3, (on) => {
    const p = on('paint');
    for (const y of [0.5, 1, 1.5]) p.box(3, 0.06, 0.06, '#2a6cb8', 0, y, 0);
    p.box(0.1, 1.7, 0.1, '#2a6cb8', 1.5, 0.85, 0);
  });

  substation(kit, strip, at(6772), 21);
  finSculpture(kit, at(6850));
  siteFence(kit, at(6704), at(6730), -half - 7, ['#2467ae', '#1f5c9f', '#2b72bd']);
  adGantry(kit, at(6812), [
    [0.5, 11, 3.6, { bg: '#f4efe2', border: '#a3231c', items: [{ text: 'শাড়ির সাজে পুজো', bengali: true, size: 128, y: 0.36, color: '#a3231c' }, { text: 'BENARASI KUTHI', size: 104, y: 0.74, color: '#3b1c10' }] }],
    [-(half * 2 + 4), 10, 3.6, { bg: '#0d4a8c', border: '#ffffff', items: [{ text: 'HOOGHLY FIBRE', size: 150, y: 0.38, color: '#ffd23a' }, { text: '1 Gbps for Salt Lake', size: 84, y: 0.76 }] }],
  ]);
  twinStations(kit, strip, at(map.beyond.stations[0].s), at(map.beyond.stations2[0].s));

  flyoverTrim(kit, strip);
  campus(kit, strip, at(7066), at(7440), at(7190));
  // Off the flyover: grassland behind an old wall, then the line swings over the road.
  wall(strip, 'brick', at(7470), at(7770), 'left', 7);
  wall(strip, 'brick', at(7772), at(7888), 'left', 19.5);
  globeLamps(kit, strip, at(7690), at(7860));
  watchPost(kit, at(7772), 10);
  clockPost(kit, at(7812), beyond(kit, at(7812), 'right', 2.6));
  for (const s of [7805, 8010]) {
    const p = track.P.at(at(s), beyond(kit, at(s), 'right', 9));
    kit.place('highmast', p.x, GROUND_Y, p.z, 0.4, at(s));
    kit.lampSpots.push({ s: at(s), p: new THREE.Vector3(p.x, 25, p.z) });
  }
  kit.lampSpots.sort((a, b) => a.s - b.s);

  wall(strip, 'weathered', at(7905), at(8268), 'left', 19);
  barricades(strip, [[at(7893), -half + 0.7, 0.3], [at(7899), -half + 0.8, -0.2], [at(7928), half - 0.8, 0.15], [at(8096), -half + 0.7, -0.25], [at(8140), half - 0.8, 0.2]]);
  pumpHouse(kit, at(7992), blue, { lat: 8 });
  fairyLights(kit, strip, at(7960), at(8040));

  nalbanStation(kit, strip, at(map.beyond.stations[1].s));
  steelBarriers(strip, at(8138), at(8186), half + 0.9);
  medianRailings(strip, at(8192), at(8346));
  steelBarriers(strip, at(8424), at(8453), half + 0.9);
  steelBarriers(strip, at(8484), at(8512), half + 0.9);
  foodStalls(kit, at(8384), at(8424));
  wall(strip, 'coral', at(8346), at(8440), 'left', 24);

  parkGate(kit, at(map.finishS));
  rides(kit, at(map.finishS) + 60);
  globe(kit, at(map.finishS) - 14);
  dividerPosts(kit, strip, at(6812), at(6872));
  dividerPosts(kit, strip, at(map.finishS) - 66, at(map.finishS) + 84);
  // Brick and cream ticket office of the lake, after the entrance.
  const g = facing(kit, at(8690), 'left', 27);
  const b = g.on('trim');
  b.box(22, 3.6, 8, '#a5573f', 0, 1.8, -4);
  b.box(22.4, 1, 8.4, '#efe3c4', 0, 4, -4);
  for (let x = -9; x < 10; x += 3) g.on('facadeRing').box(1.7, 1.3, 0.06, '#4a5b60', x, 2, 0.03);
  for (const x of [-7, 0, 7]) g.block(x, -4, 6);
  g.done();
  strip.done();
}

/** Hedges, palms and trees of the second part, put in last so that they keep clear of everything else. */
export function saltLakeGreen(kit, map) {
  const { track } = kit;
  const at = (ref) => track.sOf(ref);
  const { P, O, half } = track;
  const L = track.length;

  // Where the median is a garden it has a clipped hedge along each kerb.
  const clipped = [[-0.55, 0.12], [-0.5, 0.78], [-0.36, 0.88], [0.36, 0.88], [0.5, 0.78], [0.55, 0.12]];
  const bare = (i) => P.s[i] < at(7742) || (P.s[i] > at(8134) && P.s[i] < at(8348)) || (P.s[i] > at(8420) && P.s[i] < at(8516)) || P.y[i] > 0.12 || kit.medianGap[i] < 4;
  for (const [path, sign] of [[P, 1], [O, -1]]) kit.mesh(sweep(path, clipped.map(([l, h]) => [l + sign * (half + 1.25), h]), { vScale: 2.6, uScale: 2.6, skip: bare, mirror: sign < 0, lampS: P.s }), kit.mat.hedge, { cast: true });
  // A lower one close behind the kerb, broken here and there, where the verge is planted.
  const low = [[-0.4, 0.12], [-0.36, 0.55], [-0.24, 0.62], [0.24, 0.62], [0.36, 0.55], [0.4, 0.12]];
  kit.mesh(sweep(P, low.map(([l, h]) => [l - half - 1.15, h]), { vScale: 2.6, uScale: 2.6, skip: (i) => kit.openL(i) || !((P.s[i] > at(7900) && P.s[i] < at(8132)) || P.s[i] > at(8540)) || (P.s[i] | 0) % 46 < 9, lampS: P.s }), kit.mat.hedge, { cast: true });
  // And the strip between the road and the slip road beside the park.
  kit.mesh(sweep(P, clipped.map(([l, h]) => [l - half - 4.4, h]), { vScale: 2.6, uScale: 2.6, skip: (i) => P.s[i] < at(7700) || P.y[i] > 0.12 || kit.openL(i) || (P.s[i] > at(8132) && P.s[i] < at(8430)) || (P.s[i] > at(8470) && P.s[i] < at(8520)), lampS: P.s }), kit.mat.hedge, { cast: true });

  const canal = ['coconut', 'coconut', 'rain_tree', 'date_palm', 'neem', 'royal_palm', 'banana', 'kadam'];
  const avenue = (a, b, side, lat, every, kinds, scale = [0.8, 1.05]) => kit.avenue({ from: at(a), to: Math.min(L - 8, at(b)), every, side, lat, kinds, scale });
  avenue(6140, 6320, 'left', 3.6, 13, ['banana', 'neem', 'small_tree', 'royal_palm']);
  avenue(6146, 6560, 'right', 3.6, 9, ['royal_palm'], [0.75, 0.95]);
  avenue(6444, 6540, 'left', 3.6, 14, ['royal_palm', 'rain_tree2', 'neem']);
  avenue(6640, 7090, 'right', 3.6, 11, ['kadam', 'neem', 'rain_tree2', 'coconut', 'chhatim']);
  avenue(6650, 6826, 'left', 3.6, 15, ['small_tree', 'neem', 'kadam']);
  avenue(7690, 7900, 'left', 3.5, 13, ['royal_palm', 'date_palm']);
  avenue(7700, 8190, 'right', 3.6, 11, ['coconut', 'date_palm', 'neem', 'coconut']);
  avenue(8136, 8200, 'left', 2.6, 11, ['rain_tree', 'neem', 'rain_tree2', 'royal_palm'], [0.8, 1]);
  avenue(6552, 7050, 'right', 3.4, 7, ['coconut', 'coconut', 'royal_palm', 'coconut'], [0.95, 1.25]);
  avenue(7900, 8130, 'left', 2.9, 8.5, ['royal_palm', 'royal_palm', 'date_palm', 'small_tree', 'royal_palm', 'debdaru'], [0.75, 1.05]);
  avenue(8350, 8820, 'right', 3.6, 6.5, ['royal_palm', 'debdaru', 'royal_palm'], [0.75, 0.95]);
  avenue(8540, 8820, 'left', 2.9, 11, ['neem', 'small_tree', 'date_palm', 'rain_tree2'], [0.6, 0.85]);

  kit.scatter({ from: at(6150), to: at(6560), count: 120, side: 'left', near: 9, far: 42, kinds: ['rain_tree', 'neem', 'kadam', 'banana', 'coconut', 'gulmohar'], scale: [0.85, 1.25] });
  kit.scatter({ from: at(6150), to: at(6560), count: 60, side: 'right', near: 9, far: 34, kinds: ['royal_palm', 'neem', 'coconut', 'debdaru'], scale: [0.85, 1.15] });
  kit.scatter({ from: at(6560), to: at(6720), count: 70, side: 'left', near: 9, far: 46, kinds: ['rain_tree', 'neem', 'shrub', 'kadam', 'coconut'], scale: [1, 1.4] });
  // The bank of the canal, all the way: a strip of palms and bushes before the water.
  kit.scatter({ from: at(6620), to: L - 6, count: 620, side: 'right', near: 6.5, far: 17, kinds: [...canal, 'shrub', 'shrub'], scale: [0.8, 1.2] });
  kit.scatter({ from: at(6620), to: L - 6, count: 420, side: 'right', near: 36, far: 64, kinds: [...canal, 'gulmohar', 'chhatim'], scale: [0.8, 1.25] });
  kit.scatter({ from: at(7150), to: at(7470), count: 110, side: 'left', near: 17, far: 48, kinds: ['royal_palm', 'royal_palm', 'small_tree', 'debdaru', 'flower_shrub'], scale: [0.8, 1.1] });
  kit.scatter({ from: at(7480), to: at(7900), count: 90, side: 'left', near: 12, far: 90, kinds: ['date_palm', 'shrub', 'coconut', 'shrub', 'neem'], scale: [0.7, 1.15] });
  kit.scatter({ from: at(7900), to: at(8290), count: 170, side: 'left', near: 27, far: 74, kinds: ['rain_tree', 'neem', 'kadam', 'coconut', 'gulmohar', 'rain_tree2'], scale: [1, 1.4] });
  kit.scatter({ from: at(8420), to: L - 6, count: 260, side: 'left', near: 42, far: 92, kinds: ['rain_tree', 'neem', 'kadam', 'coconut', 'debdaru', 'royal_palm'], scale: [0.9, 1.3] });
  kit.scatter({ from: at(8570), to: L - 6, count: 110, side: 'left', near: 24, far: 44, kinds: ['rain_tree', 'neem', 'kadam', 'date_palm', 'shrub'], scale: [0.85, 1.2] });

  // Tourist coaches, a minibus and cabs waiting in the slip road past the entrance.
  [['coach', 8566], ['coach_pink', 8579], ['minibus', 8590], ['coach_green', 8602], ['cab', 8614], ['taxi', 8620], ['cab', 8626], ['coach', 8638], ['private', 8651], ['taxi', 8663]].forEach(([kind, ref], i) => {
    const p = P.at(at(ref), -half - 8.6);
    kit.place(`parked_${kind}`, p.x, kit.streetY(p.x, p.z), p.z, p.heading + 0.02 * ((i % 3) - 1), at(ref));
  });

  // The bank of the canal is a grove of tall palms, thick enough to hide the far shore.
  kit.scatter({ from: at(6500), to: at(7050), count: 520, side: 'right', near: 8, far: 36, kinds: ['coconut', 'coconut', 'royal_palm', 'coconut', 'kadam', 'rain_tree'], scale: [1, 1.45] });
  kit.scatter({ from: at(7700), to: L - 6, count: 430, side: 'right', near: 5.2, far: 16, kinds: ['coconut', 'coconut', 'royal_palm', 'coconut', 'neem', 'banana'], scale: [0.95, 1.4] });
  // Across the water stands a wall of coconut palms with leafy trees below, so that no houses show from the road.
  kit.scatter({ from: at(6555), to: at(7110), count: 330, side: 'right', near: 18.5, far: 30, kinds: ['coconut', 'rain_tree', 'coconut', 'kadam', 'royal_palm', 'neem', 'coconut'], scale: [1.2, 1.65] });
  kit.scatter({ from: at(7110), to: at(7760), count: 330, side: 'right', near: 26, far: 38, kinds: ['coconut', 'coconut', 'rain_tree', 'coconut', 'kadam', 'royal_palm'], scale: [1.25, 1.7] });
  // Scrub on the grassland below the flyover.
  kit.scatter({ from: at(7480), to: at(7700), count: 170, side: 'left', near: 6.8, far: 46, kinds: ['shrub', 'shrub', 'kadam', 'small_tree', 'neem', 'shrub', 'date_palm'], scale: [0.8, 1.35] });
  // Old trees leaning over the wall along the slip road.
  for (const [a, b] of [[7690, 7892], [7905, 8280]]) kit.scatter({ from: at(a), to: at(b), count: Math.round((b - a) * 0.5), side: 'left', near: 20.6, far: 31, kinds: ['rain_tree', 'neem', 'royal_palm', 'rain_tree2', 'kadam', 'coconut'], scale: [0.95, 1.3] });

  // Median: bare grass with a few bushes at first, columns of debdaru and palms by the park.
  const row = (a, b, every, kinds, scale) => {
    for (let s = at(a); s < Math.min(L - 6, at(b)); s += every) {
      const i = P.indexAt(s);
      const gap = kit.medianGap[i];
      if (P.y[i] > 0.12 || gap < 4 || kit.junctions?.some((q) => Math.abs(q - s) < 14)) continue;
      const lat = half + 0.32 + gap * kit.rng.pick([0.3, 0.72]);
      const p = P.at(s, lat);
      if (!kit.isBlocked(p.x, p.z, 0.5)) kit.inst.add(kit.rng.pick(kinds), kit.matrix(s, lat, { y: 0.18, yaw: kit.rng() * 6.28, scale: kit.rng.range(...scale) }), s);
    }
  };
  row(6170, 6520, 17, ['shrub', 'small_tree', 'shrub'], [0.5, 0.8]);
  row(7760, 8190, 9, ['shrub', 'royal_palm', 'flower_shrub', 'shrub', 'date_palm'], [0.55, 0.85]);
  row(8350, 8820, 5, ['debdaru', 'royal_palm', 'debdaru', 'flower_shrub'], [0.55, 0.75]);
  return map;
}
