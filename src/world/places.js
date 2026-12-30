// Real places along the route, modelled from what stands there: the steel flyover and its blue sign
// boards, the Convention Centre with its skywalk, portal frames under the metro, the deck over the
// Nazrul Tirtha crossing, the cultural centre itself and the metro building site before Sector V.

import * as THREE from 'three';
import { GeoBuilder } from './geometry.js';
import { textPanel } from './textures.js';
import { GROUND_Y } from './kit.js';

const PINK = '#cf957f';
const PINK_DARK = '#b8705c';
const GRANITE = '#8f8078';
const CONC = '#aca79d';
const STEEL = '#33423f';
const SIGN = '#1d4f9e';

/**
 * A building site for one place: local metres with +x to the driver's left, +y up and +z along the road.
 * Everything put into it is merged into one mesh per material and hidden with its stretch of road.
 */
export class Site {
  constructor(kit, s, lat, { yaw = 0, y = GROUND_Y, reach = 120 } = {}) {
    this.kit = kit;
    this.s = s;
    this.reach = reach;
    this.yaw = kit.track.P.at(s, lat).heading + yaw;
    this.matrix = kit.matrix(s, lat, { y, yaw });
    this.groups = {};
  }

  /** Geometry builder for one of the kit's materials: paint, metal, trim, glow, facadeRing (tinted glass)... */
  on(mat) {
    return (this.groups[mat] ||= new GeoBuilder());
  }

  world(x, y, z) {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.matrix);
  }

  block(x, z, r) {
    const p = this.world(x, 0, z);
    this.kit.block(p.x, p.z, r);
  }

  /** Lit board; ry turns it about the vertical, 0 faces +z. */
  sign(texture, w, h, x, y, z, ry = 0, opts = {}) {
    const g = new THREE.PlaneGeometry(w, h).rotateY(ry).translate(x, y, z).applyMatrix4(this.matrix);
    this.kit.chunk(g, this.kit.signMaterial(texture, { boost: 0.85, ...opts }), this.s - this.reach, this.s + this.reach, { receive: false });
  }

  done() {
    for (const [name, b] of Object.entries(this.groups)) {
      if (b.empty) continue;
      this.kit.chunk(b.build().applyMatrix4(this.matrix), this.kit.mat[name], this.s - this.reach, this.s + this.reach, { cast: name !== 'glow' });
    }
  }
}

/** Flat polygon between any number of points, both sides. */
export function panel(points) {
  const p = [];
  for (let i = 1; i < points.length - 1; i++) p.push(...points[0], ...points[i], ...points[i + 1], ...points[0], ...points[i + 1], ...points[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

/** Upright prism on a plan of [x, z] corners, whose roof height may differ at every corner. */
export function prism(plan, base, tops) {
  const p = [];
  const n = plan.length;
  const top = (i) => (Array.isArray(tops) ? tops[i % n] : tops);
  for (let i = 0; i < n; i++) {
    const [ax, az] = plan[i];
    const [bx, bz] = plan[(i + 1) % n];
    p.push(ax, base, az, bx, base, bz, bx, top(i + 1), bz, ax, base, az, bx, top(i + 1), bz, ax, top(i), az);
  }
  for (let i = 1; i < n - 1; i++) p.push(plan[0][0], top(0), plan[0][1], plan[i][0], top(i), plan[i][1], plan[i + 1][0], top(i + 1), plan[i + 1][1]);
  const area = plan.reduce((a, q, i) => a + q[0] * plan[(i + 1) % n][1] - plan[(i + 1) % n][0] * q[1], 0);
  if (area > 0) for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

/** The dark steel road bridge that crosses the arterial road before the Convention Centre. */
export function steelFlyover(kit, s) {
  const { track } = kit;
  const { half } = track;
  const w = half * 2 + kit.medianGap[track.P.indexAt(s)] + 0.64; // from the player's kerb to the far carriageway's
  const g = new Site(kit, s, 0, { y: 0 });
  const steel = g.on('metal');
  const paint = g.on('paint');
  const L = half + 34;
  const R = -(w + 34);
  const mid = (L + R) / 2;
  const len = L - R;
  paint.box(len, 0.34, 9.4, '#8d8a83', mid, 7.95, 0);
  for (const z of [-4.3, -1.5, 1.5, 4.3]) {
    steel.box(len, 1.25, 0.08, STEEL, mid, 7.15, z);
    for (const y of [6.55, 7.75]) steel.box(len, 0.08, 0.5, STEEL, mid, y, z);
  }
  for (let x = R; x < L; x += 2.4) for (const z of [-4.36, 4.36]) steel.box(0.07, 1.15, 0.2, '#2b3836', x, 7.15, z);
  for (let x = R; x < L; x += 6) steel.box(0.12, 0.7, 8.4, '#2b3836', x, 7.05, 0);
  for (const z of [-4.62, 4.62]) {
    for (let x = R; x < L; x += 2.6) paint.box(0.32, 1.05, 0.3, '#4c5a4a', x, 8.6, z);
    for (const y of [8.55, 8.95]) steel.bar([R, y, z], [L, y, z], 0.05, '#5a6a5c', 5);
  }
  // Concrete trestles either side of both carriageways, with wide sloping heads.
  const gap = w - half * 2;
  for (const x of [half + 3.2, -half - gap / 2 + 0.3, -(w + 3.2)]) {
    paint.add(prism([[-0.75, -0.9], [0.75, -0.9], [0.75, 0.9], [-0.75, 0.9]], -0.5, 5), CONC, new THREE.Matrix4().makeTranslation(x, 0, 0));
    const head = panel([[-1.2, 4.6, 1], [1.2, 4.6, 1], [2.6, 6.3, 1], [2.6, 6.5, 1], [-2.6, 6.5, 1], [-2.6, 6.3, 1]]);
    for (const z of [0, -2]) paint.add(head, CONC, new THREE.Matrix4().makeTranslation(x, 0, z));
    paint.box(5.2, 0.3, 2, CONC, x, 6.4, 0);
    for (const d of [-1, 1]) paint.box(2.2, 0.16, 2, CONC, x + d * 1.9, 5.45, 0, 0, 0, d * 0.88);
    g.block(x, 0, 2.4);
  }
  // HIDCO's direction boards, facing the driver.
  const boards = textPanel(2048, 168, {
    bg: SIGN, border: '#e8eef4',
    items: [
      { text: '↖', size: 84, x: 0.045, y: 0.32 }, { text: 'ZONE - III', size: 52, x: 0.06, y: 0.76, max: 0.1 },
      { text: '↑', size: 84, x: 0.2, y: 0.32 }, { text: 'RABINDRA TIRTHA', size: 52, x: 0.2, y: 0.76, max: 0.15 },
      { text: '↱', size: 84, x: 0.37, y: 0.32 }, { text: 'SALT LAKE CITY', size: 52, x: 0.37, y: 0.76, max: 0.14 },
      { text: '↱', size: 84, x: 0.52, y: 0.32 }, { text: 'E.M. BYPASS', size: 52, x: 0.52, y: 0.76, max: 0.12 },
      { text: 'HIDCO', size: 120, x: 0.84, y: 0.54, color: '#d9efb2', max: 0.24 },
    ],
  });
  g.sign(boards, 25, 2.05, -1.5, 7.35, -4.75, Math.PI);
  steel.box(25.3, 2.3, 0.08, '#5d666c', -1.5, 7.35, -4.68);
  g.done();
}

/** The pink elevated walkway of the Convention Centre metro station, with its bridge over the road. */
export function skywalk(kit, from, to, bridge) {
  const { track } = kit;
  const { half } = track;
  const s = (from + to) / 2;
  const n = to - from;
  const g = new Site(kit, s, 0, { y: 0, reach: n });
  const { paint, metal, tint } = { paint: g.on('trim'), metal: g.on('metal'), tint: g.on('facadeRing') };
  const X = half + 4.1; // centre of the walkway, over the footpath
  const Y = 6.1;
  const z0 = -n / 2;

  /** One 8 m bay of covered walkway along z, or along x for the bridge. */
  const bay = (m) => {
    const put = (b, w, h, d, c, x, y, z, rz = 0) => b.add(new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z), c, m);
    put(paint, 4.3, 0.5, 8, '#b9b0a4', 0, Y + 0.25, 0);
    for (const d of [-1, 1]) {
      put(paint, 0.35, 1.1, 8, PINK, d * 2.2, Y + 0.55, 0);
      put(tint, 0.05, 1.35, 7.9, '#5d7480', d * 2.12, Y + 1.75, 0);
      put(metal, 0.12, 0.1, 8, '#4a535a', d * 2.14, Y + 2.45, 0);
      put(metal, 0.12, 0.1, 8, '#4a535a', d * 2.14, Y + 1.75, 0);
      for (const z of [-4, 0]) put(metal, 0.1, 1.4, 0.12, '#4a535a', d * 2.14, Y + 1.75, z);
    }
    // Dark barrel roof carried on curved ribs that stand clear of the glass.
    const roof = new THREE.CylinderGeometry(2.55, 2.55, 8, 14, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, 0.52, 1).translate(0, Y + 2.75, 0);
    metal.add(roof, '#3c454d', m);
    const under = roof.clone();
    under.scale(0.985, 0.995, 1);
    const ix = under.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    metal.add(under, '#59636b', m);
    for (const z of [-3, 1]) {
      for (const d of [-1, 1]) {
        const arc = new THREE.TorusGeometry(1.75, 0.13, 6, 14, Math.PI).rotateZ(d > 0 ? -Math.PI / 2 : Math.PI / 2).translate(d * 1.9, Y + 1.9, z);
        metal.add(arc, '#566069', m);
      }
    }
  };
  const T = (x, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z);
  const cross = bridge - s;
  for (let z = z0 + 4; z < n / 2; z += 8) if (Math.abs(z - cross) > 4.1) bay(T(X, z));
  const far = -(half * 2 + kit.medianGap[track.P.indexAt(bridge)] + 0.64) - 6;
  for (let x = X - 6; x > far; x -= 8) bay(T(x, cross, Math.PI / 2));

  // Pink piers on granite feet, tied by shallow arches along the footpath.
  const pier = (x, z, w = 1.15) => {
    paint.box(w, Y - 1.4, w, PINK, x, (Y - 1.4) / 2 + 1.4, z);
    paint.box(w + 0.35, 1.9, w + 0.35, GRANITE, x, 0.45, z);
    paint.box(3.9, 0.7, w, '#a8a196', x, Y - 0.3, z);
    g.block(x, z, 1.5);
  };
  const step = 16;
  for (let z = z0 + 3; z < n / 2; z += step) {
    pier(X, z);
    if (z + step < n / 2) {
      const arch = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        arch.push([z + 0.5 + t * (step - 1), 3.5 + 1.2 * Math.sin(t * Math.PI)]);
      }
      for (let i = 0; i < 10; i++) {
        const [a, ya] = arch[i];
        const [b, yb] = arch[i + 1];
        paint.add(new THREE.BoxGeometry(0.55, 0.55, Math.hypot(b - a, yb - ya) + 0.08).rotateX(-Math.atan2(yb - ya, b - a)).translate(X, (ya + yb) / 2, (a + b) / 2), PINK_DARK);
      }
      g.block(X, z + step / 2, 3);
    }
  }
  // End block and the landing of the bridge: tall pink boxes with louvred windows.
  const landing = (x, z, w, d, h) => {
    paint.box(w, h, d, PINK, x, Y - 0.6 + h / 2, z);
    for (const f of [-1, 1]) {
      paint.box(w * 0.72, h * 0.5, 0.1, '#5d6b60', x, Y + h * 0.42, z + f * (d / 2 + 0.03));
      for (let i = 0; i < 7; i++) paint.box(w * 0.72, 0.07, 0.14, '#7d8b80', x, Y + h * 0.2 + i * h * 0.072, z + f * (d / 2 + 0.08));
    }
    paint.box(w + 0.5, 0.35, d + 0.5, PINK_DARK, x, Y - 0.4 + h, z);
  };
  landing(X, n / 2 + 3, 5.6, 6, 6);
  pier(X - 1.6, n / 2 + 1.6, 1.3);
  pier(X - 1.6, n / 2 + 4.8, 1.3);
  g.block(X + 1, n / 2 + 3, 4);
  landing(X, cross, 5.4, 8.2, 5);
  landing(far - 1, cross, 8, 10, 8);
  paint.box(6, Y, 8, PINK, far - 1, Y / 2 - 0.3, cross);
  g.block(far - 1, cross, 5);
  g.done();
}

/** Biswa Bangla Convention Centre: stone wings under a floating six-sided roof, and the exhibition hall beside it. */
export function conventionCentre(kit, auditorium, hall) {
  {
    const g = new Site(kit, auditorium, -98, { yaw: 0.12, reach: 260 });
    const b = g.on('trim');
    const m = g.on('metal');
    const glass = g.on('facadeRing');
    // Beige stone wings with vertical slots, stepping back towards the hall.
    for (const [x, z, w, d, h] of [[-26, -20, 26, 40, 10], [-22, 26, 30, 34, 12], [4, -4, 52, 74, 15], [16, 34, 30, 26, 11]]) {
      b.box(w, h, d, '#c9c0ae', x, h / 2, z);
      for (let k = 2; k < h - 1; k += 1.7) b.box(w + 0.08, 0.06, d + 0.08, '#a49b8a', x, k, z);
      for (let k = -d / 2 + 4; k < d / 2 - 2; k += 6) glass.box(0.3, h * 0.6, 1.5, '#4d5d63', x - w / 2 - 0.02, h * 0.5, z + k);
    }
    // Slanted green louvre boxes on the front wing.
    for (let i = 0; i < 4; i++) b.box(3, 3.4, 7, '#4d6b50', -36, 11.6, -34 + i * 10, 0, 0, 0.35);
    // The roof: a dark hexagon tilted a little, on splayed white struts.
    const hex = (r, y, tilt) => Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2 + 0.2;
      return [Math.cos(a) * r * 1.05 + 2, y + Math.cos(a) * tilt, Math.sin(a) * r * 1.35];
    });
    const lo = hex(36, 22, -1.6);
    const up = hex(29, 29, -2.4);
    for (let i = 0; i < 6; i++) m.add(panel([lo[i], lo[(i + 1) % 6], up[(i + 1) % 6], up[i]]), '#4b545b');
    m.add(panel(up), '#59636a');
    m.add(panel(lo), '#7c868b');
    for (let i = 0; i < 6; i++) {
      for (const t of [0, 0.33, 0.66]) {
        const q = lo[i].map((v, k) => v + (lo[(i + 1) % 6][k] - v) * t);
        m.bar([q[0] * 0.62 + 1, 14, q[2] * 0.62], [q[0] * 0.94, q[1], q[2] * 0.94], 0.28, '#dfe3e4', 6);
        m.bar([q[0] * 0.62 + 1, 14, q[2] * 0.62 + 4], [q[0] * 0.94, q[1], q[2] * 0.94], 0.2, '#dfe3e4', 6);
      }
    }
    glass.add(new THREE.CylinderGeometry(24, 24, 7.5, 40, 1, true).translate(2, 18.5, 0), '#5c7480');
    g.block(0, 0, 56);
    g.done();
  }
  {
    // Exhibition hall: grey cladding, a low entrance canopy and a white truss roof rising towards the gate.
    const g = new Site(kit, hall, -62, { yaw: -0.05, reach: 200 });
    const b = g.on('trim');
    const m = g.on('metal');
    b.box(38, 9.5, 92, '#9b9a90', 2, 4.75, 0);
    b.box(3, 1.4, 92.5, '#77766d', -17, 9.6, 0);
    for (let z = -44; z <= 44; z += 11) {
      b.box(5, 0.45, 0.5, '#8a897f', -20, 8.3, z, 0, 0, -0.18);
      b.box(1.1, 8.8, 0.9, '#7f7e74', -17.6, 4.4, z);
    }
    for (let z = -38; z <= 38; z += 11) {
      b.box(0.3, 4, 8, '#c9c7bd', -17.1, 2.4, z);
      for (let k = 0; k < 9; k++) b.box(0.34, 0.05, 8, '#a5a39a', -17.12, 0.8 + k * 0.44, z);
    }
    const roof = [[-17, 10.4, -46], [21, 12.5, -46], [21, 19.5, 46], [-17, 16.5, 46]];
    m.add(panel(roof), '#e8ebeb');
    b.add(panel([[-17, 9, -46], [-17, 9, 46], [-17, 16.5, 46], [-17, 10.4, -46]]), '#dcdeda');
    b.add(panel([[-17, 9, 46], [21, 9, 46], [21, 19.5, 46], [-17, 16.5, 46]]), '#d3d5d1');
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const z = -46 + t * 92;
      const y = 10.4 + t * 6.1;
      m.bar([-17.4, 9.2, z], [-17.4, y, z], 0.1, '#eef1f1', 5);
      if (i < 14) m.bar([-17.4, 9.2, z], [-17.4, y + 0.44, z + 6.57], 0.08, '#eef1f1', 5);
    }
    m.bar([-17.4, 10.4, -46], [-17.4, 16.5, 46], 0.18, '#f4f6f6', 6);
    // Entrance under a blue board.
    b.box(3.4, 5, 12, '#5f6a70', -18.4, 2.5, 8);
    g.sign(textPanel(1024, 160, { bg: '#1c6fb4', items: [{ text: 'বিশ্ব বাংলা মেলা প্রাঙ্গণ', bengali: true, size: 86, y: 0.54, max: 0.92 }] }), 11, 1.7, -20.2, 6, 8, -Math.PI / 2);
    for (const z of [-30, -34, -26, 26, 30]) g.on('paint').box(0.12, 2.4, 1.1, '#f0f0ec', -21, 1.2, z);
    g.block(2, -26, 27);
    g.block(2, 0, 27);
    g.block(2, 26, 27);
    g.done();
    // Information totem on the kerb: black pillar with the round logo and yellow place names on top.
    const t = new Site(kit, hall + 30, -kit.track.half - 2.2, { y: 0.2 });
    t.on('paint').box(1.5, 6.4, 0.5, '#2a2f33', 0, 3.2, 0);
    const names = textPanel(256, 256, { bg: '#e9b212', items: [{ text: 'BISWA BANGLA', size: 34, y: 0.2, color: '#22262a' }, { text: 'CONVENTION', size: 34, y: 0.42, color: '#22262a' }, { text: 'CENTRE', size: 34, y: 0.62, color: '#22262a' }, { text: 'বিশ্ব বাংলা', bengali: true, size: 34, y: 0.84, color: '#22262a' }] });
    t.sign(names, 1.9, 1.7, 0, 7.1, -0.27, Math.PI);
    t.on('paint').box(1.92, 1.74, 0.42, '#8d6d10', 0, 7.1, 0);
    t.sign(textPanel(128, 256, { bg: '#2a2f33', items: [{ text: 'ব', bengali: true, size: 74, y: 0.3, color: '#f2f2ee' }, { text: 'GATE 3', size: 28, y: 0.68, color: '#f2f2ee' }] }), 1.3, 2.4, 0, 4.4, -0.27, Math.PI);
    t.block(0, 0, 1.4);
    t.done();
  }
}

/** Office block with rounded glass front and wavy green and yellow balcony bands, right of the road near the fin tower. */
export function ribbonOffice(kit, s, lat) {
  const g = new Site(kit, s, lat, { yaw: Math.PI / 2 + 0.35, reach: 420 });
  const b = g.on('trim');
  const glass = g.on('facadeRing');
  const [W, D, F] = [46, 22, 8];
  const front = (z, k) => D / 2 + 2.2 + 1.7 * Math.sin(z * 0.13 + k * 0.9);
  for (let f = 0; f < F; f++) {
    const y = f * 3.7;
    glass.box(W, 2.5, D, f % 2 ? '#5d8489' : '#6b9395', 0, y + 2, 0);
    b.box(W + 0.6, 0.5, D + 0.6, '#d9ddd6', 0, y + 0.3, 0);
    // Balcony ribbon swinging in and out along the front.
    const c = ['#b5c73c', '#e6d36a', '#7fae4a', '#cfd98a'][f % 4];
    for (let i = 0; i < 24; i++) {
      const x0 = -W / 2 + (i / 24) * W;
      const x1 = x0 + W / 24;
      const [za, zb] = [front(x0, f), front(x1, f)];
      b.add(panel([[x0, y + 0.1, za], [x1, y + 0.1, zb], [x1, y + 1.2, zb], [x0, y + 1.2, za]]), c);
      b.add(panel([[x0, y + 0.1, D / 2 - 0.2], [x1, y + 0.1, D / 2 - 0.2], [x1, y + 0.1, zb], [x0, y + 0.1, za]]), '#c8ccc4');
    }
  }
  // Glass prow at the corner, taller than the rest, and a sail on the roof.
  glass.add(new THREE.CylinderGeometry(7.5, 7.5, F * 3.7 + 5, 28).translate(-W / 2, (F * 3.7 + 5) / 2, 4), '#739fa1');
  for (let f = 1; f <= F; f++) b.add(new THREE.CylinderGeometry(7.65, 7.65, 0.32, 28).translate(-W / 2, f * 3.7, 4), '#d9ddd6');
  b.add(panel([[-W / 2 + 7, F * 3.7, 6], [6, F * 3.7, 6], [-W / 2 + 7, F * 3.7 + 7.5, 6]]), '#d9ddd6');
  b.box(12, 3, 8, '#cfd3cc', 8, F * 3.7 + 1.5, -3);
  g.block(0, 0, 27);
  g.done();
}

/** The Nazrul Tirtha cultural centre: raw concrete volumes with slanted roofs and dark diagonal cuts. */
export function nazrulTirtha(kit, x, z) {
  const { track } = kit;
  const p = track.P.project(x, z);
  const g = new Site(kit, p.s, p.lat, { yaw: Math.PI / 2, reach: 420 });
  const b = g.on('trim');
  const dark = g.on('paint');
  const glass = g.on('facadeRing');
  const pale = ['#c4c2bb', '#b4b2ab', '#cfcdc6', '#a8a69f'];
  const vol = [
    [[[-34, 14], [-10, 18], [-8, -16], [-34, -14]], [9, 15, 13, 9]],
    [[[-12, 20], [12, 15], [14, -14], [-10, -18]], [19, 11, 13, 20]],
    [[[10, 17], [36, 21], [36, -12], [12, -16]], [10, 17, 14, 9]],
    [[[-4, 24], [5, 23], [5, 4], [-3, 6]], [25, 21, 21, 24]],
  ];
  vol.forEach(([plan, tops], i) => b.add(prism(plan, 0, tops), pale[i]));
  // Diagonal joints cut across the front and glazed slots behind them.
  const cut = (x0, y0, x1, y1, z0, z1, w = 0.45) => {
    const l = Math.hypot(x1 - x0, y1 - y0);
    dark.add(new THREE.BoxGeometry(l, w, 0.3).rotateZ(Math.atan2(y1 - y0, x1 - x0)).rotateY(-Math.atan2(z1 - z0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2 + 0.06), '#34363a');
  };
  cut(-33, 2, -14, 11, 14.2, 17.3);
  cut(-26, 9, -12, 1, 15.3, 17.7);
  cut(-9, 3, 10, 10, 19.4, 15.4);
  cut(-10, 16, 2, 4, 19.6, 17.1);
  cut(13, 2, 34, 13, 17.5, 20.7);
  cut(16, 12, 30, 2, 17.9, 20.1);
  for (const [cx, cy, cz, w, h] of [[-22, 4, 16.1, 7, 3.4], [22, 4.2, 19, 8, 3.6], [6, 3.2, 16.4, 5, 5]]) glass.box(w, h, 0.4, '#53656e', cx, cy, cz, 0, -0.13);
  b.box(74, 0.4, 11, '#b9b7b0', 0, 0.2, 27);
  g.sign(textPanel(1024, 200, { items: [{ text: 'নজরুল তীর্থ', bengali: true, size: 140, y: 0.54, color: '#f7f5ec', max: 0.96 }] }), 13, 2.5, -20, 10.4, 17.6, -0.16, { transparent: true, boost: 1 });
  for (const dx of [-24, 0, 24]) g.block(dx, 2, 20);
  g.done();
}

/** White-framed glass offices with a low wing, across from the Nazrul Tirtha crossing. */
export function frameOffice(kit, s, lat) {
  const g = new Site(kit, s, lat, { yaw: -Math.PI / 2, reach: 420 });
  const b = g.on('trim');
  const glass = g.on('facadeRing');
  const block = (x, z, w, d, f0, f1, frame, tint) => {
    const h = (f1 - f0) * 4;
    glass.box(w - 0.6, h, d - 0.6, tint, x, f0 * 4 + h / 2, z);
    for (let f = f0; f <= f1; f++) b.box(w, 0.7, d, frame, x, f * 4, z);
    for (let k = 0; k <= Math.round(w / 6); k++) for (const e of [-1, 1]) b.box(0.6, h, 0.5, frame, x - w / 2 + 0.3 + k * ((w - 0.6) / Math.round(w / 6)), f0 * 4 + h / 2, z + e * (d / 2 - 0.2));
    for (const e of [-1, 1]) for (let k = 0; k <= 3; k++) b.box(0.5, h, 0.6, frame, x + e * (w / 2 - 0.2), f0 * 4 + h / 2, z - d / 2 + 0.3 + (k * (d - 0.6)) / 3);
  };
  block(4, 0, 58, 26, 0, 3, '#8b9096', '#5b6b77');
  block(-4, -2, 36, 22, 3, 6, '#eceef0', '#6b7d8a');
  b.box(37, 0.5, 23, '#dfe2e4', -4, 24.2, -2);
  // Pergola on the roof terrace.
  for (let i = 0; i < 10; i++) b.box(0.35, 0.35, 12, '#f1f3f4', 16 + i * 1.4, 16.2, -3);
  for (const z of [-8, 2]) b.box(14, 0.4, 0.4, '#f1f3f4', 22, 16, z);
  g.block(-14, 0, 20);
  g.block(12, 0, 22);
  g.done();
}

/** The metro station being built before Sector V: concrete shafts bristling with rebar, pipes and gravel behind blue hoardings. */
export function metroWorks(kit, from, to) {
  const { track } = kit;
  const { half } = track;
  const s = (from + to) / 2;
  const g = new Site(kit, s, 0, { y: 0, reach: 260 });
  const b = g.on('paint');
  const rust = g.on('metal');
  const place = (at, lat) => {
    const p = track.P.at(at, lat);
    const v = new THREE.Vector3(p.x, lat < 0 ? GROUND_Y : p.y, p.z).applyMatrix4(new THREE.Matrix4().copy(g.matrix).invert());
    return new THREE.Matrix4().makeRotationY(p.heading - track.P.at(s).heading).setPosition(v);
  };
  const free = (at, lat, r) => {
    const p = track.P.at(at, lat);
    return !kit.isBlocked(p.x, p.z, r);
  };
  let k = 0;
  for (let at = from; at < to; at += 17, k++) {
    for (const lat of [-half - 7.4, half + 0.32 + kit.medianGap[track.P.indexAt(at)] / 2]) {
      if (lat > 0 && kit.medianGap[track.P.indexAt(at)] < 3.2) continue;
      if (!free(at, lat, 1.4)) continue;
      const m = place(at, lat);
      const h = 3.4 + ((k * 7) % 4) * 0.9;
      const at3 = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m);
      b.add(new THREE.BoxGeometry(1.7, h, 1.7).translate(0, h / 2 - 0.4, 0), '#b7b1a5', m);
      for (let i = 0; i < 5; i++) b.add(new THREE.BoxGeometry(2.3, 0.22, 2.3).translate(0, i * 0.22 + 0.1, 0), i % 2 ? '#1f62b8' : '#eef1f2', m);
      // Rebar cage standing out of the top.
      const H = 2.2 + (k % 3) * 0.4;
      for (let i = 0; i < 20; i++) {
        const e = Math.floor(i / 5);
        const t = ((i % 5) / 5) * 1.4 - 0.7;
        const [x, z] = [[t, -0.7], [0.7, t], [-t, 0.7], [-0.7, -t]][e];
        rust.bar(at3(x, h - 0.6, z).toArray(), at3(x * 1.03, h - 0.4 + H - ((i * 5) % 4) * 0.2, z * 1.03).toArray(), 0.035, '#8a4a2c', 4);
      }
      for (let y = 0.4; y < H - 0.8; y += 0.55) for (const [a, c] of [[[-0.72, -0.72], [0.72, -0.72]], [[0.72, -0.72], [0.72, 0.72]], [[0.72, 0.72], [-0.72, 0.72]], [[-0.72, 0.72], [-0.72, -0.72]]]) rust.bar(at3(a[0], h + y, a[1]).toArray(), at3(c[0], h + y, c[1]).toArray(), 0.022, '#7a3f25', 4);
      const p = track.P.at(at, lat);
      kit.block(p.x, p.z, 2);
    }
    // Pipes and gravel on the verge.
    const lat = -half - 12.5;
    if (k % 2 && free(at + 8, lat, 2.5)) {
      const m = place(at + 8, lat);
      for (const [x, y] of [[-0.7, 0.2], [0.75, 0.2], [0, 1.35]]) b.add(new THREE.CylinderGeometry(0.68, 0.68, 5, 18, 1, true).rotateX(Math.PI / 2).translate(x, y + 0.1, 0), '#a29d93', m);
      const p = track.P.at(at + 8, lat);
      kit.block(p.x, p.z, 3);
    }
  }
  g.done();
}

/** Coffered station deck over the whole road: the driver passes underneath. */
export function overDeck(kit, from, to, drop = 1, model = 'deck') {
  kit.covers.push([from - 8, to + 8]);
  for (let s = from; s < to; s += 16) kit.inst.add(model, kit.matrix(s, 0, { y: 0, yaw: Math.PI, scale: [1, drop, 1] }), s);
}

/** Wall of advertising hoardings on steel scaffolds, turned towards the traffic. boards: [s, nearest metres right of the player's line, width, height, metres above the road]. */
export function hoardings(kit, boards, art) {
  const { track } = kit;
  boards.forEach(([s, near, w, h, above = 5], k) => {
    const foot = above + Math.max(0, track.P.at(s).y - 1); // people on a bridge should read them too
    // Service roads run close by here: take the nearest strip where the legs stand clear of them.
    const sign = Math.sign(near);
    const free = (l, across) => [-0.35, 0, 0.35].every((e) => {
      const p = track.P.at(s, l + e * across);
      return !kit.onStreet(p.x, p.z) && !kit.isBlocked(p.x, p.z, 0.8);
    });
    // Between the bridge and the service road there is only room for a board turned along the road.
    let turn = -sign * 0.95;
    let lat = near + sign * w * 0.5 * Math.cos(turn);
    if (!free(lat, 1)) {
      turn = -sign * 0.3;
      lat = near + (sign * w) / 2;
      while (!free(lat, w)) if (Math.abs((lat += sign)) > Math.abs(near) + 40) return;
    }
    const c = track.P.at(s, lat);
    const g = new Site(kit, s, lat, { yaw: turn });
    const m = g.on('metal');
    const n = Math.max(2, Math.round(w / 2.6));
    const top = foot + h;
    for (let i = 0; i <= n; i++) {
      const x = (i / n - 0.5) * w;
      m.box(0.14, top, 0.14, '#5c5a55', x, top / 2, 0.2);
      m.bar([x, 0, 2.6], [x, top * 0.82, 0.3], 0.05, '#6b6860', 5);
      m.bar([x, foot * 0.5, 0.2], [x, foot * 0.4, 1.6], 0.04, '#6b6860', 5);
      if (i < n) {
        const e = x + w / n;
        for (let y = 0.4; y < top - 2; y += 2.6) m.bar([x, y, 0.2], [e, Math.min(top, y + 2.6), 0.2], 0.035, '#6b6860', 4);
      }
    }
    for (let y = 1.4; y < top; y += 1.5) m.box(w, 0.08, 0.08, '#5c5a55', 0, y, 0.24);
    m.box(w + 0.3, h + 0.3, 0.12, '#3b3d3e', 0, foot + h / 2, 0.06);
    m.box(w, 0.06, 0.7, '#4d4b47', 0, foot - 0.25, -0.35);
    for (let x = -w / 2 + 1; x < w / 2; x += 2.4) {
      m.bar([x, foot - 0.2, 0], [x, foot - 0.5, -1.3], 0.03, '#4d4b47', 4);
      g.on('glow').box(0.3, 0.05, 0.16, '#fff0cf', x, foot - 0.44, -1.3);
    }
    g.sign(art[k % art.length], w, h, 0, foot + h / 2, -0.02, Math.PI, { boost: 0.72 });
    g.done();
    kit.block(c.x, c.z, 2.4);
  });
}

/** Lattice towers of the transmission line at the Sector V canal, with their sagging wires. stands: [s, metres right of the player's line]. */
export function powerLine(kit, stands, height = 34) {
  const { track } = kit;
  const steel = '#9aa09f';
  const ends = [];
  for (const [s, lat] of stands) {
    const p = track.P.at(s, lat);
    const g = new Site(kit, s, lat, { reach: 260 });
    const m = g.on('metal');
    const wide = (y) => (y < height * 0.62 ? 3 - (y / (height * 0.62)) * 2.1 : 0.9 - ((y - height * 0.62) / (height * 0.38)) * 0.5);
    const corner = (k, y) => [wide(y) * [-1, 1, 1, -1][k % 4], y, wide(y) * [-1, -1, 1, 1][k % 4]];
    const levels = [0, 4.4, 8.4, 12, 15.2, 18.2, 21, 23.4, 25.6, 27.8, 30, 32, height];
    for (let i = 0; i < levels.length - 1; i++) {
      for (let k = 0; k < 4; k++) {
        const [a, b] = [levels[i], levels[i + 1]];
        m.bar(corner(k, a), corner(k, b), 0.09, steel, 4);
        m.bar(corner(k, a), corner(k + 1, b), 0.045, steel, 4);
        m.bar(corner(k + 1, a), corner(k, b), 0.045, steel, 4);
        m.bar(corner(k, b), corner(k + 1, b), 0.045, steel, 4);
      }
    }
    const arms = [];
    for (const [y, r] of [[23.4, 5.4], [27.8, 4.6], [32, 3.8]]) {
      for (const d of [-1, 1]) {
        const tip = [d * r, y + 0.2, 0];
        for (const z of [-1, 1]) {
          m.bar([d * wide(y), y, z * wide(y)], tip, 0.05, steel, 4);
          m.bar([d * wide(y), y + 1.6, z * wide(y) * 0.9], tip, 0.04, steel, 4);
        }
        for (let q = 0; q < 6; q++) m.box(0.26, 0.07, 0.26, '#6d4b3a', tip[0], tip[1] - 0.3 - q * 0.22, 0);
        arms.push(g.world(tip[0], tip[1] - 1.7, 0));
      }
    }
    arms.push(g.world(0, height, 0));
    ends.push({ s, arms });
    for (const x of [-3, 3]) for (const z of [-3, 3]) g.on('paint').box(1, 0.8, 1, CONC, x, 0.2, z);
    g.done();
    kit.block(p.x, p.z, 4.6);
  }
  for (let i = 1; i < ends.length; i++) {
    const [a, b] = [ends[i - 1], ends[i]];
    const wires = new GeoBuilder();
    for (let k = 0; k < a.arms.length; k++) {
      const [p, q] = [a.arms[k], b.arms[k]];
      const sag = p.distanceTo(q) * 0.028;
      const at = (t) => { const v = p.clone().lerp(q, t); v.y -= sag * 4 * t * (1 - t); return v.toArray(); };
      for (let j = 0; j < 12; j++) wires.bar(at(j / 12), at((j + 1) / 12), 0.035, '#2f3234', 3);
    }
    kit.chunk(wires.build(), kit.mat.metal, Math.min(a.s, b.s) - 260, Math.max(a.s, b.s) + 260, { cast: false, receive: false });
  }
}

/** Corrugated sheets along the edge of a building site. */
export function siteFence(kit, from, to, lat, colors = ['#8fa3ad', '#7d929d', '#98a9b0']) {
  const { track } = kit;
  const g = new Site(kit, (from + to) / 2, 0, { y: 0, reach: (to - from) / 2 + 130 });
  const inv = g.matrix.clone().invert();
  const b = g.on('paint');
  let k = 0;
  for (let s = from; s < to; s += 2.4, k++) {
    const p = track.P.at(s, lat);
    if (kit.onStreet(p.x, p.z) || kit.isBlocked(p.x, p.z, 0.8)) continue;
    const m = inv.clone().multiply(kit.matrix(s, lat, { y: GROUND_Y, yaw: Math.PI / 2 + ((k * 7) % 5 - 2) * 0.012 }));
    const c = colors[(k * 5) % colors.length];
    b.add(new THREE.BoxGeometry(2.42, 2.3, 0.03).translate(0, 1.25, 0), c, m);
    for (let x = -1.1; x < 1.2; x += 0.24) b.add(new THREE.BoxGeometry(0.1, 2.3, 0.07).translate(x, 1.25, 0), c, m);
    b.add(new THREE.BoxGeometry(0.08, 2.6, 0.08).translate(-1.2, 1.3, -0.1), '#5b5a55', m);
  }
  g.done();
}

/** Round metro emblems, warning plates and blue direction signs on bamboo poles. */
export function streetSigns(kit, list) {
  const { track } = kit;
  const { half } = track;
  const art = {
    up: () => textPanel(256, 320, { bg: '#2b2f8c', border: '#f3f4f6', items: [{ text: '↑', size: 190, y: 0.36 }, { text: 'বিশ্ব বাংলা গেট', bengali: true, size: 38, y: 0.82 }] }),
    works: () => textPanel(512, 200, { bg: '#1b4f93', border: '#f3f4f6', items: [{ text: 'HAPPY WORKS', size: 78, y: 0.36 }, { text: 'NEW TOWN', size: 54, y: 0.74 }] }),
    slow: () => textPanel(256, 256, { bg: '#f7c80e', border: '#16181b', items: [{ text: 'GO SLOW', size: 62, y: 0.36, color: '#16181b' }, { text: 'ধীরে চলুন', bengali: true, size: 50, y: 0.7, color: '#16181b' }] }),
    zone: () => textPanel(512, 256, { bg: SIGN, border: '#f3f4f6', items: [{ text: 'NEW TOWN', size: 84, y: 0.33 }, { text: 'KOLKATA', size: 72, y: 0.7 }] }),
  };
  const cache = {};
  for (const [s, kind, side = 'left'] of list) {
    const lat = side === 'left' ? -half - 2.1 : half + 1.3;
    const i = track.P.indexAt(s);
    if (track.P.y[i] > 0.12 || (side === 'left' && kit.openL(i)) || (side !== 'left' && kit.medianGap[i] < 3.4)) continue;
    const q = track.P.at(s, lat);
    if (kit.isBlocked(q.x, q.z, 0.8)) continue;
    cache[kind] ??= art[kind]();
    const wide = kind === 'works' || kind === 'zone';
    const g = new Site(kit, s, lat, { y: 0.2 });
    const b = g.on('paint');
    const [w, h] = wide ? [2.2, 1.05] : [1, 1.2];
    for (const x of wide ? [-0.95, 0.95] : [-0.46, 0.46]) {
      b.bar([x, 0, 0.05], [x * 1.02, 2.2 + h, 0.05], 0.035, '#c9a468', 6);
      for (const y of [0.9, 1.7, 2.6]) b.box(0.1, 0.09, 0.1, '#b3261c', x, y, 0.05);
    }
    b.bar([-0.6, 1.1, 0.05], [0.6, 1.1, 0.05], 0.03, '#c9a468', 6);
    b.box(w + 0.06, h + 0.06, 0.04, '#7d858b', 0, 2.1 + h / 2, 0.01);
    g.sign(cache[kind], w, h, 0, 2.1 + h / 2, -0.03, Math.PI);
    g.done();
    kit.block(q.x, q.z, 0.8);
  }
}
