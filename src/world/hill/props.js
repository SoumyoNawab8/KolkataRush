// Things that stand along the hill road in numbers. Each is one InstancedMesh per stretch of road, and the trees are
// looked after by the forest like those of Kolkata.

import * as THREE from 'three';
import { makeRng } from '../../core/rng.js';
import { squeeze } from '../../core/track.js';
import { GeoBuilder } from '../geometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const PRAYER = ['#2f63c4', '#f1efe6', '#c8262c', '#2c8a4a', '#eebf2a']; // sky, air, fire, water, earth: always in this order

/** Flat sprays of needles round a trunk. tiers: [height, reach, droop, sprays]. */
export function crown(tiers, rng, { width = 0.9, shade = 1 } = {}) {
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const idx = [];
  for (const [y, reach, droop, count] of tiers) {
    const turn = rng() * 6.28;
    for (let i = 0; i < count; i++) {
      const a = turn + ((i + rng.range(-0.2, 0.2)) / count) * Math.PI * 2;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      const r = reach * rng.range(0.82, 1.14);
      const w = r * width * 0.5;
      const fall = droop * r;
      const roll = rng.range(-0.25, 0.25);
      const at = pos.length / 3;
      const k = shade * rng.range(0.8, 1.12);
      for (const [u, v] of [[-1, 0], [1, 0], [-1, 0.55], [1, 0.55], [-1, 1], [1, 1]]) {
        const out = v * r;
        const side = u * w;
        pos.push(s * out + c * side, y - fall * v ** 1.5 + roll * side + 0.12 * Math.abs(u) * -w, c * out - s * side);
        const n = V(s * 0.62 + c * u * 0.3, 0.7, c * 0.62 - s * u * 0.3).normalize();
        nor.push(n.x, n.y, n.z);
        uv.push(0.5 + u * 0.5, 1 - v);
        const l = k * (0.42 + 0.62 * v);
        col.push(l * 0.92, l, l * 0.86);
      }
      idx.push(at, at + 2, at + 1, at + 1, at + 2, at + 3, at + 2, at + 4, at + 3, at + 3, at + 4, at + 5);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

const trunk = (h, r, seg, bend = 0, top = '#665240') => new GeoBuilder().bar([0, -0.8, 0], [bend * 0.5, h * 0.5, 0], r, '#5a4838', seg, r * 0.72).bar([bend * 0.5, h * 0.5, 0], [bend, h, 0], r * 0.72, top, seg, r * 0.12).build();

/** Dhupi, the dark Japanese cedar planted all over these hills: a tall narrow cone, green nearly to the ground. */
function cedar(tiers, sprays) {
  const rng = makeRng(61);
  const H = 17;
  const list = [];
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1);
    list.push([3 + f * (H - 3.6), 2.7 * (1 - f) ** 0.7 + 0.8, 0.5 + f * 0.6, Math.max(4, Math.round(sprays * (1 - f * 0.4)))]);
  }
  return { wood: trunk(H - 0.5, 0.3, tiers > 10 ? 8 : 5, 0, '#343b28'), leaves: crown(list, rng, { width: 1.05, shade: 0.72 }) };
}

/** Long-needled pine: a bare leaning trunk with loose tufts drooping from the upper half. */
function pine(tiers, sprays) {
  const rng = makeRng(88);
  const H = 15;
  const list = [];
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1);
    list.push([H * (0.42 + 0.56 * f), rng.range(1.7, 2.9) * (1.12 - f * 0.55), 0.62, sprays]);
  }
  return { wood: trunk(H, 0.24, tiers > 7 ? 8 : 5, 0.7), leaves: crown(list, rng, { width: 0.95, shade: 0.95 }) };
}

/** Clipped bush: a flattened, lumpy ball. */
export function lump(r, h, seed, color, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.12 * Math.sin(x * 5 + seed) * Math.cos(z * 6 + seed * 2);
    p.setXYZ(i, x * r * k, Math.min(0.72, y * k) * h, z * r * k);
  }
  g.computeVertexNormals();
  const b = new GeoBuilder().add(g, color);
  const out = b.build();
  const c = out.attributes.color;
  const q = out.attributes.position;
  const uv = out.attributes.uv;
  for (let i = 0; i < c.count; i++) {
    const l = 0.45 + 0.75 * Math.max(0, Math.min(1, q.getY(i) / (h * 0.72)));
    c.setXYZ(i, c.getX(i) * l, c.getY(i) * l, c.getZ(i) * l);
    uv.setXY(i, q.getX(i) / 2 + q.getY(i) / 3, q.getZ(i) / 2);
  }
  return out;
}

export function defineProps(kit, mat) {
  const { inst, forest } = kit;
  const solid = (geometry, material = mat.paint, o = {}) => [{ geometry, material, ...o }];

  const tree = (name, make, near, far) => {
    const parts = ({ wood, leaves }) => [{ geometry: wood, material: mat.paint }, { geometry: leaves, material: mat.needles }];
    forest.define(name, parts(make(...near)), parts(make(...far)));
  };
  tree('cedar', cedar, [17, 8], [8, 5]);
  tree('hill_pine', pine, [10, 7], [6, 4]);

  // A yard and a half of tea hedge, clipped flat for plucking.
  const tea = new GeoBuilder();
  for (const [z, x, s] of [[-0.95, 0.05, 1], [0, -0.06, 2], [0.95, 0.04, 3]]) {
    const g = lump(0.66, 0.92, s, '#ffffff');
    g.translate(x, 0.22, z);
    tea.list.push(g);
  }
  inst.define('tea', solid(tea.build(), mat.bush, { cast: false }), { thin: true });
  inst.define('hedge_ball', solid(lump(0.5, 0.62, 4, '#ffffff'), mat.bush));
  // Undergrowth: a dark heart with leafy shoots all over it.
  const shoots = crown([[0.3, 1.35, 0.35, 7], [0.75, 1.15, -0.1, 7], [0.95, 0.6, -0.75, 5]], makeRng(19), { width: 0.8, shade: 2.1 });
  mat.shrub = [{ geometry: lump(0.86, 1.12, 7, '#c2d096'), material: mat.bush }, { geometry: shoots, material: mat.needles, cast: false }];
  inst.define('bush', mat.shrub, { thin: true });

  // Steel barrier along the drop, painted blue and white by turns.
  const guard = (paint) => {
    const b = new GeoBuilder();
    for (const [y, x, h] of [[0.52, 0.05, 0.09], [0.6, 0, 0.09], [0.68, 0.05, 0.09], [0.76, 0, 0.09], [0.83, 0.05, 0.06]]) b.box(0.05, h, 3.04, paint, x, y, 0);
    b.box(0.12, 1.1, 0.14, '#e8ecee', -0.1, 0.32, -1.2);
    b.box(0.13, 0.16, 0.16, '#1f58a8', -0.1, 0.86, -1.2);
    return b.build();
  };
  inst.define('guard_blue', solid(guard('#1f58a8')));
  inst.define('guard_white', solid(guard('#edf0f1')));

  // Concrete posts in worn yellow and black with two pipes between them.
  const posts = new GeoBuilder();
  for (let i = 0; i < 4; i++) posts.box(0.2, 0.26, 0.2, i % 2 ? '#1c1c1b' : '#d6ab24', 0, 0.13 + i * 0.26, -1.5);
  for (const y of [0.5, 0.86]) posts.bar([0, y, -1.5], [0, y, 1.5], 0.035, '#c9cdca', 6);
  inst.define('post_rail', solid(posts.build()));

  // Low rubble parapet in cream, an iron fence on top: the approach to the tea lounge.
  const par = new GeoBuilder();
  par.box(0.36, 0.75, 3.02, '#d8cb9c', 0, 0.36, 0).box(0.46, 0.09, 3.02, '#e6dcb8', 0, 0.77, 0);
  for (let z = -1.4; z < 1.5; z += 0.28) par.bar([0, 0.8, z], [0, 1.42, z], 0.016, '#33251c', 5);
  for (const y of [0.95, 1.34]) par.bar([0, y, -1.5], [0, y, 1.5], 0.02, '#33251c', 5);
  inst.define('parapet', solid(par.build()));

  // Kerb stones between the road and the rails.
  inst.define('kerb_stone', solid(new GeoBuilder().box(0.24, 0.32, 1.42, '#ffffff', 0, 0.12, 0).build(), mat.paint, { cast: false }));
  inst.define('sleeper', solid(new GeoBuilder().box(1.25, 0.05, 0.19, '#4a3f34', 0, 0.035, 0).build(), mat.paint, { cast: false }), { thin: false });

  // Power pole: leaning a little, never the same way as the last.
  const pole = new GeoBuilder();
  pole.bar([0, -0.6, 0], [0, 8.4, 0], 0.1, '#7d8184', 7, 0.075);
  for (const y of [7.5, 8.1]) {
    pole.box(1.7, 0.09, 0.09, '#5b5f62', 0, y, 0);
    for (const x of [-0.75, -0.3, 0.3, 0.75]) pole.cyl(0.035, 0.05, 0.13, '#e4e2da', x, y + 0.11, 0, 6);
  }
  pole.box(0.34, 0.46, 0.2, '#a5a9a8', 0, 3.3, 0.14);
  inst.define('hill_pole', solid(pole.build()));

  // Street lamp: a bent pipe with a flat aluminium head, a glass bowl below it, its choke box and strap on the pole.
  const arm = new GeoBuilder();
  const bend = [[0, 5.7], [0.28, 6.25], [0.85, 6.58], [1.75, 6.7]];
  for (let i = 1; i < bend.length; i++) arm.bar([...bend[i - 1], 0], [...bend[i], 0], 0.036, '#8a8f92', 7);
  arm.box(0.16, 0.05, 0.16, '#5b5f62', 0, 5.8, 0).box(0.2, 0.34, 0.16, '#7d8488', 0.08, 5.1, 0.02);
  arm.box(0.74, 0.07, 0.25, '#989da0', 2.05, 6.75, 0, 0, 0, 0.05).box(0.5, 0.06, 0.17, '#7a8083', 1.98, 6.81, 0, 0, 0, 0.05).box(0.2, 0.09, 0.15, '#6d7275', 1.68, 6.71, 0);
  const bulb = new GeoBuilder().put(new THREE.SphereGeometry(0.5, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.52, 0.17, 0.2), '#ffc98a', 2.1, 6.715, 0).build();
  inst.define('hill_lamp', [{ geometry: arm.build(), material: mat.paint }, { geometry: bulb, material: kit.mat.glow, cast: false, receive: false }]);
  inst.define('lamp_post', solid(new GeoBuilder().bar([0, -0.6, 0], [0, 6, 0], 0.075, '#8a8f92', 8, 0.05).cyl(0.13, 0.15, 0.7, '#6d7275', 0, 0.2, 0, 8).build()));
  const patch = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  inst.define('pool', [{ geometry: patch(), material: mat.pool, cast: false, receive: false }]);
  inst.define('spill', [{ geometry: patch(), material: mat.spill, cast: false, receive: false }]);

  // Prayer flags. The tall ones are a single cloth on a bamboo pole.
  const flag = new THREE.PlaneGeometry(0.36, 0.42, 1, 3).translate(0, -0.21, 0);
  inst.define('prayer_flag', [{ geometry: flag, material: mat.cloth, cast: false, receive: false }]);
  const mast = new THREE.PlaneGeometry(0.5, 0.42, 1, 6).translate(0.27, -0.21, 0);
  inst.define('tall_flag', [{ geometry: mast, material: mat.cloth, cast: true, receive: false }]);
  inst.define('flag_post', solid(new GeoBuilder().bar([0, -0.6, 0], [0, 6.6, 0], 0.05, '#b79a62', 6, 0.028).put(new THREE.SphereGeometry(0.08, 8, 6), '#e8c84a', 0, 6.62, 0).build()));

  // Market: a big parasol over a table heaped with woollens.
  const stall = new GeoBuilder();
  stall.bar([0, 0, 0], [0, 2.5, 0], 0.03, '#d8d8d2', 6).put(new THREE.ConeGeometry(1.55, 0.6, 8, 1, true), '#ffffff', 0, 2.5, 0);
  stall.box(1.9, 0.07, 1, '#ffffff', 0, 0.86, 0);
  const rng = makeRng(3);
  const goods = new GeoBuilder();
  goods.box(1.86, 0.8, 0.96, '#3a4a6a', 0, 0.42, 0);
  for (let i = 0; i < 16; i++) goods.box(0.38, rng.range(0.08, 0.3), 0.3, rng.pick(['#b3202e', '#e9a63a', '#2a5b9c', '#efe7da', '#2f7a5a', '#6a2f7c', '#d8638c', '#e0d2b4']), -0.72 + (i % 5) * 0.36, 1, -0.32 + Math.floor(i / 5) * 0.21, 0, rng.range(-0.3, 0.3));
  inst.define('stall', [{ geometry: stall.build(), material: mat.paint }, { geometry: goods.build(), material: mat.paint, tint: false }]);

  // A small house far off on the hillside: walls that take a colour, a tin roof with a gable, a lower wing, windows that light up.
  const hut = new GeoBuilder().box(6, 9, 5, '#ffffff', 0, 0, 0).box(3.2, 7, 4, '#e4e0d6', 4.4, -1.4, 0.2);
  for (const e of [-1, 1]) {
    const g = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-2.5, 0), new THREE.Vector2(2.5, 0), new THREE.Vector2(0, 1.15)])).rotateY((e * Math.PI) / 2);
    hut.put(g, '#d8d2c4', e * 3, 4.5, 0);
  }
  const holes = new GeoBuilder();
  const panes = new GeoBuilder();
  for (const y of [-0.4, 2.6]) for (const x of [-1.8, 0, 1.8]) for (const e of [0, 1]) {
    holes.put(new THREE.PlaneGeometry(1.24, 1.54), '#efeee8', x, y, (0.5 - e) * 5.06, 0, e * Math.PI);
    panes.put(new THREE.PlaneGeometry(1, 1.3), '#ffffff', x, y, (0.5 - e) * 5.14, 0, e * Math.PI);
  }
  for (const e of [-1, 1]) panes.put(new THREE.PlaneGeometry(1, 1.2), '#ffffff', e < 0 ? -3.06 : 6.06, e < 0 ? 2.4 : 0.2, 0.3, 0, (e * Math.PI) / 2);
  for (const s of [-1, 1]) holes.box(6.8, 0.1, 3.1, '#ffffff', 0, 5.0, s * 1.4, s * 0.42);
  holes.box(3.7, 0.1, 4.7, '#ffffff', 4.5, 2.25, 0.2, 0, 0, -0.16);
  holes.box(6.2, 0.12, 0.8, '#d8d4c8', 0, 1.02, 2.8).box(6.2, 0.06, 0.05, '#7a4a2c', 0, 1.9, 3.18).box(0.5, 1.2, 0.5, '#a08a74', -1.6, 5.9, -0.8);
  inst.define('cottage', [{ geometry: hut.build(), material: mat.paint, cast: false }, { geometry: holes.build(), material: mat.tin, tint: false, cast: false }, { geometry: panes.build(), material: mat.pane, tint: false, cast: false }], { range: 'far' });

  // Garden lamp with three white globes.
  const globe = new GeoBuilder();
  const post = new GeoBuilder().bar([0, 0, 0], [0, 3, 0], 0.05, '#eceeee', 7).bar([-0.45, 2.7, 0], [0.45, 2.7, 0], 0.03, '#eceeee', 6);
  for (const [x, y] of [[0, 3.15], [-0.45, 2.85], [0.45, 2.85]]) globe.put(new THREE.SphereGeometry(0.17, 10, 8), '#fff2d8', x, y, 0);
  inst.define('garden_lamp', [{ geometry: post.build(), material: mat.paint }, { geometry: globe.build(), material: kit.mat.glow, cast: false, receive: false }]);
}

const _a = {};
const _b = {};
const UP = V(0, 1, 0);

/** Panels end to end along the road, each fitted between two points of it. lat(s): where they stand, null for a gap. */
export function run(kit, names, from, to, lat, length = 3, { color = null, lift = 0 } = {}) {
  const { P } = kit.track;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  let n = 0;
  for (let s = from; s + length <= to;) {
    const l = lat(s);
    // On the outside of a bend a panel covers less of the road's own length.
    const wide = l === null ? 1 : Math.max(0.35, squeeze({ k: P.k[P.indexAt(s)] }, l));
    const step = length / wide;
    const l2 = lat(s + step);
    if (l !== null && l2 !== null) {
      P.at(s, l, _a);
      P.at(s + step, l2, _b);
      const dir = V(_b.x - _a.x, _b.y - _a.y, _b.z - _a.z);
      const size = dir.length();
      dir.normalize();
      const right = V().crossVectors(UP, dir).normalize();
      const up = V().crossVectors(dir, right);
      m.makeBasis(right, up, dir);
      q.setFromRotationMatrix(m);
      m.compose(V((_a.x + _b.x) / 2, (_a.y + _b.y) / 2 + lift, (_a.z + _b.z) / 2), q, V(1, 1, size / length));
      kit.inst.add(names[n % names.length], m, s, { color: color ? color(n) : null });
    }
    n++;
    s += step;
  }
}

/** A line of prayer flags between two points, hanging in a shallow curve. */
export function flagLine(kit, a, b, s, { sag = 0.9, gap = 0.44, wires } = {}) {
  const len = a.distanceTo(b);
  const n = Math.max(4, Math.floor(len / gap));
  const at = (f) => V().lerpVectors(a, b, f).setY(a.y + (b.y - a.y) * f - sag * 4 * f * (1 - f));
  const yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
  for (let i = 0; i < n; i++) {
    const p = at((i + 0.5) / n);
    kit.place('prayer_flag', p.x, p.y, p.z, yaw, s, 1, { color: new THREE.Color(PRAYER[i % 5]) });
  }
  for (let i = 0; i < 8; i++) wires?.push(at(i / 8), at((i + 1) / 8), s);
}
