// City kit: the vocabulary a track file uses to describe its surroundings.
// A track's build(kit) function calls these methods; nothing in here is specific to one map.

import * as THREE from 'three';
import { sweep, GeoBuilder, LAMP_SPACING } from './geometry.js';
import { Forest } from './forest.js';
import { InstanceBatcher } from './instances.js';
import { createMaterials } from './materials.js';
import { makeRng } from '../core/rng.js';
import { model } from './models.js';
import { looseProps } from './props.js';
import { dish } from './streetLife.js';
import { Crowd } from './crowd.js';
import { Path } from '../core/track.js';
import { ROAD_TILE, FACADE_TILE, highwaySign, textPanel, SIGN_FONT, BENGALI_FONT } from './textures.js';
import { FACADES } from './facades.js';

export const GROUND_Y = -0.5;
export const BLUE = '#1f62b8';
export const WHITE = '#eef1f2';
const STYLES = ['residential', 'terracotta', 'whiteGrid', 'blueGlass', 'tealGlass', 'bronzeGlass', 'plaster', 'cream', 'hotel'];
// Paint of the plastered blocks: mostly off-white, sand and grey, now and then pink, green or blue.
const TINTS = ['#ffffff', '#f4efe4', '#efe6d4', '#e3e2dc', '#f2dcc4', '#d9dcdc', '#f6efe0', '#ecc9b4', '#cfdccb', '#cbd6e0', '#f1e2b4'];
// Anything tall along this road is white, cream or pale grey; stronger colours belong to the low private houses.
const TOWER_TINTS = ['#ffffff', '#f7f6f2', '#f4efe4', '#e6e7e4', '#f3ead6', '#ecdccf'];
const GLASS_TINTS = ['#ffffff', '#dfe6ea', '#c9d6dc', '#e9efe9', '#b9c6d6'];
const STOREY = 3.5;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const UP = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const unflatten = (f) => {
  const pts = [];
  for (let i = 0; i < f.length; i += 2) pts.push(new THREE.Vector2(f[i] / 10, f[i + 1] / 10));
  return pts;
};

function inside(pts, x, z) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (a.y > z !== b.y > z && x < ((b.x - a.x) * (z - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** Flat, upward-facing triangles filling a polygon in the ground plane. */
function fill(pts, y) {
  if (THREE.ShapeUtils.area(pts) < 0) pts = pts.slice().reverse();
  return THREE.ShapeUtils.triangulateShape(pts, []).flatMap(([i, j, k]) => [pts[i].x, y, pts[i].y, pts[k].x, y, pts[k].y, pts[j].x, y, pts[j].y]);
}

function toGeometry({ pos, nor, uv, col, idx }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

export class CityKit {
  constructor(scene, track, tex) {
    this.scene = scene;
    this.track = track;
    this.tex = tex;
    this.mat = createMaterials(tex);
    this.inst = new InstanceBatcher(scene);
    this.forest = this.inst.forest = new Forest(scene);
    this.paved = new Set(); // cells of 2 m covered by side streets, where nothing grows
    this.rng = makeRng(track.def.seed || 7);
    this.halos = []; // lamp positions for the night-time glow sprites
    this.covers = []; // stretches of road with a roof over them, where no rain falls
    this.walls = []; // [from, to, lat, side] of boundary walls, so that no weeds grow through them
    this.lampSpots = []; // positions real point lights may jump to
    this.crowd = new Crowd(scene, this);
    this.blocked = new Map(); // footprints already taken by buildings and landmarks
    this.animated = [];
    this.looks = []; // functions told of every new light: (look)
    this.waters = [];
    this.signalGain = 1.5;
    this.rooftopSigns = [];
    this.signalOn = { sigR: this.mat.sigR.color.clone(), sigA: this.mat.sigA.color.clone(), sigG: this.mat.sigG.color.clone() };
    this.#defineProps();
    // The U-turns are paved right across the median. Barriers close the road beyond them, nothing else stands there.
    this.inst.clear = (x, z) => track.turnAt(x, z, 1.4) !== null;
    this.cuts = track.turns.map((t) => {
      const { P } = track;
      const reach = t.radius + track.half + 1.6;
      let i = t.i;
      while (Math.abs(P.s[i] - t.ps) < reach) i += t.sign;
      return [Math.min(i, t.i), Math.max(i, t.i)]; // samples of the road from the middle of the turn to where the median goes on
    });
  }

  /** True where the median between sample i and the next one has given way to a U-turn. */
  isCut(i) {
    return this.cuts.some(([a, b]) => i >= a && i < b);
  }

  #defineProps() {
    const { mat, inst } = this;
    const near = ['lamp_tri', 'lamp_single', 'lamp_twin', 'fence', 'balustrade', 'barricade', 'signal_mast', 'signal_pole', 'booth', 'booth_tall', 'bus_shelter', 'subway'];
    const far = ['pier', 'pier_base', 'station', 'station_end', 'station_entry', 'deck', 'billboard', 'highmast', 'fin_tower'];
    const trees = ['rain_tree', 'rain_tree2', 'gulmohar', 'neem', 'kadam', 'chhatim', 'small_tree', 'debdaru', 'royal_palm', 'date_palm', 'coconut'];
    for (const n of near) inst.define(n, model(n, mat), { keep: true });
    for (const n of far) inst.define(n, model(n, mat), { range: 'far' });
    for (const n of trees) this.forest.define(n, model(n, mat), model(`${n}.lod`, mat));
    for (const n of ['banana', 'shrub', 'flower_shrub']) this.forest.define(n, model(n, mat));
    for (const n of ['grass', 'kash']) this.forest.define(n, model(n, mat), null, { ground: true });
    const fallen = new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2);
    fallen.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12).fill(0.75), 3));
    this.forest.define('litter', [{ geometry: fallen, material: mat.litter }], null, { ground: true });
    // The same railing with its bars painted yellow, as some panels are in New Town.
    const repaint = (hex, all, of = 'fence') => model(of, mat).map((p) => {
      if (p.material === mat.glow) return p;
      const g = p.geometry.clone();
      const c = g.attributes.color;
      const y = new THREE.Color(hex);
      if (c) for (let i = 0; i < c.count; i++) if (all || c.getX(i) > c.getZ(i) * 0.8) c.setXYZ(i, y.r, y.g, y.b);
      return { ...p, geometry: g };
    });
    inst.define('fence_yellow', repaint('#dcae1e'), { keep: true });
    inst.define('fence_cream', repaint('#d9bd76'), { keep: true });
    inst.define('fence_green', repaint('#24523a', true), { keep: true }); // round the gardens of the median by Eco Park
    inst.define('lamp_tri_grey', repaint('#8c9296', true, 'lamp_tri'), { keep: true });
    inst.define('dish', [{ geometry: dish().build(), material: mat.paint, cast: false }], { keep: true });
    inst.define('water_tank', model('water_tank', mat).map((p) => ({ ...p, cast: false })), { range: 'far', thin: true });
    for (const [n, parts] of Object.entries(looseProps(mat, this.track.half))) inst.define(n, parts, /^(portal|pier_|deck_)/.test(n) ? { range: 'far' } : { keep: true });
    const box = new THREE.BoxGeometry(1, 1, 1);
    for (const [name, material] of Object.entries(mat.facades)) {
      inst.define(`facade:${name}`, [{ geometry: box, material }], { range: 'far' });
    }
    inst.define('block', [{ geometry: new GeoBuilder().box(1, 1, 1, '#ffffff', 0, 0, 0).build(), material: mat.paint }], { range: 'far' });
    inst.define('beacon', [{ geometry: new GeoBuilder().put(new THREE.SphereGeometry(0.4, 6, 5), '#ff2a18').build(), material: mat.glow, cast: false, receive: false }], { range: 'far' });
  }

  // ------------------------------------------------------------ basics

  mesh(geometry, material, { cast = false, receive = true, parent = this.scene } = {}) {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = cast;
    m.receiveShadow = receive;
    parent.add(m);
    return m;
  }

  /** Matrix standing at arc length s, lat metres right of the player's centre-line, facing along the road. */
  matrix(s, lat, { y = null, yaw = 0, scale = 1, path = this.track.P } = {}) {
    const p = path.at(s, lat);
    return new THREE.Matrix4().compose(
      new THREE.Vector3(p.x, y ?? p.y, p.z),
      new THREE.Quaternion().setFromAxisAngle(UP, p.heading + yaw),
      Array.isArray(scale) ? new THREE.Vector3(...scale) : new THREE.Vector3(scale, scale, scale)
    );
  }

  /** Unlit sign material whose brightness follows the time of day. */
  signMaterial(map, { side = THREE.FrontSide, transparent = false, boost = 1 } = {}) {
    const m = new THREE.MeshBasicMaterial({ map, side, transparent, alphaTest: transparent ? 0.02 : 0 });
    m.userData.boost = boost;
    this.mat.signs.push(m);
    return m;
  }

  /** Group placed on the track, facing along it. Build landmarks inside it in local metres. */
  anchor(s, lat = 0, { y = null, yaw = 0, path } = {}) {
    const g = new THREE.Group();
    g.applyMatrix4(this.matrix(s, lat, { y, yaw, path }));
    this.scene.add(g);
    return g;
  }

  /** One Blender model as ordinary meshes, for landmarks that appear once. */
  prop(name, x, y, z, yaw = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    for (const p of model(name, this.mat)) this.mesh(p.geometry, p.material, { cast: p.cast, receive: p.receive, parent: g });
    this.scene.add(g);
    g.updateMatrixWorld(true);
    return g;
  }

  /** Instance of a model at a world position; s says which stretch of road it belongs to. */
  place(name, x, y, z, yaw, s, scale = 1, opts = {}) {
    const sc = Array.isArray(scale) ? new THREE.Vector3(...scale) : new THREE.Vector3(scale, scale, scale);
    this.inst.add(name, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), sc), s, opts);
  }

  /** Merged scenery that is shown and hidden with the stretch of road it stands beside. */
  chunk(geometry, material, from, to, { cast = false, receive = true } = {}) {
    const mesh = this.mesh(geometry, material, { cast, receive });
    mesh.matrixAutoUpdate = false;
    this.inst.chunks.push({ mesh, total: 1, from, to, range: 'far', thin: false });
  }

  // ------------------------------------------------------------ ground and road

  ground() {
    const { P } = this.track;
    const size = 9000;
    const g = new THREE.PlaneGeometry(size, size, 1, 1);
    g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * size) / 14, (uv.getY(i) * size) / 14);
    const mid = P.at(P.length / 2);
    const m = this.mesh(g, this.mat.grass);
    m.position.set(mid.x, GROUND_Y, mid.z);
  }

  /** Both carriageways, kerbs, footpaths, median, fences and any elevated sections. openings: { L, R } lists of [s, half width]. */
  road({ openings = { L: [], R: [] }, medianFence = () => false, medianRail = () => false, farRail = () => false, bridge = () => false, yellow = () => false, cream = () => false, nearRail = () => true, planted = () => false, shortKerb = () => false } = {}) {
    const { P, O, half, length } = this.track;
    const { mat } = this;
    const lampS = P.s;
    const mark = (list) => {
      const hit = new Uint8Array(P.n);
      for (const [s, w] of list) for (let i = 0; i < P.n; i++) if (Math.abs(P.s[i] - s) < w) hit[i] = 1;
      return (i) => hit[i] === 1;
    };
    const raised = (i) => P.y[i] > 0.12;
    const openL = (this.openL = mark(openings.L));
    const openR = (this.openR = mark(openings.R));

    const lane = [[-half, 0], [-half / 2, 0.05], [0, 0.08], [half / 2, 0.05], [half, 0]];
    this.mesh(sweep(P, lane, { vScale: ROAD_TILE }), mat.road);
    this.mesh(sweep(O, lane, { vScale: ROAD_TILE, mirror: true, lampS }), mat.road);

    // Kerbs: outer edges and both sides of the median.
    const kerbL = [[-half - 0.32, 0.2], [-half - 0.04, 0.2], [-half, 0]];
    const kerbR = [[half, 0], [half + 0.04, 0.2], [half + 0.32, 0.2]];
    // Painted blocks of a metre and a half, half as long where shortKerb says so.
    for (const [vScale, off] of [[3, (i) => shortKerb(P.s[i])], [1.5, (i) => !shortKerb(P.s[i])]]) {
      this.mesh(sweep(P, kerbL, { vScale, skip: (i) => off(i) || openL(i) }), mat.kerb);
      this.mesh(sweep(P, kerbR, { vScale, skip: (i) => off(i) || this.isCut(i) }), mat.kerb);
      this.mesh(sweep(O, kerbL, { vScale, mirror: true, lampS, skip: (i) => off(i) || this.isCut(i) }), mat.kerb);
      this.mesh(sweep(O, kerbR, { vScale, mirror: true, lampS, skip: (i) => off(i) || openR(i) }), mat.kerb);
    }

    // Footpaths, with a sandy verge falling away behind them.
    const fl = -half - 0.32;
    const pave = [[fl - 4.8, 0.2], [fl, 0.2]];
    this.mesh(sweep(P, pave, { vScale: 2.4, uScale: 2.4, skip: (i) => raised(i) || openL(i) || planted(P.s[i]) }), mat.pavers);
    this.mesh(sweep(P, [[fl - 4.8, 0.2], [fl - 2.4, 0.3], [fl, 0.2]], { vScale: 9, uScale: 9, skip: (i) => raised(i) || openL(i) || !planted(P.s[i]) }), mat.medianGrass);
    this.mesh(sweep(O, pave.map(([l, h]) => [-l, h]).reverse(), { vScale: 2.4, uScale: 2.4, mirror: true, lampS, skip: (i) => raised(i) || openR(i) }), mat.pavers);
    const verge = [[fl - 6.4, GROUND_Y - 0.05], [fl - 4.95, 0.12], [fl - 4.8, 0.2]];
    this.mesh(sweep(P, verge, { vScale: 14, uScale: 14, skip: (i) => raised(i) || openL(i) }), mat.grass);
    this.mesh(sweep(O, verge.map(([l, h]) => [-l, h]).reverse(), { vScale: 14, uScale: 14, skip: (i) => raised(i) || openR(i) }), mat.grass);

    this.bridge = bridge; // parapets of its own instead of railings and hedges
    this.#median(medianFence, medianRail, yellow);

    // White railing on blue posts along the player's side, police barricades across the side streets.
    for (let s = 3; s < length - 3; s += 3) {
      const i = P.indexAt(s);
      if (raised(i) || bridge(s)) continue;
      if (!nearRail(s)) continue;
      if (openL(i) || openL(Math.min(P.n - 1, i + 1))) this.inst.add('barricade', this.matrix(s, -half - 0.7, { yaw: Math.PI / 2, y: 0.02 }), s);
      else this.inst.add(cream(s) && (s / 3) % 6 > 1 ? 'fence_cream' : 'fence', this.matrix(s, -half - 0.6, { yaw: Math.PI / 2, y: 0.2 }), s);
    }
    // The same along the far kerb of the other carriageway, wherever Street View shows it. The race comes back that way, so
    // its side streets are closed as well.
    for (let s = 3; s < length - 3; s += 3) {
      const i = P.indexAt(s);
      if (raised(i) || bridge(s)) continue;
      if (openR(i) || openR(Math.min(P.n - 1, i + 1))) this.inst.add('barricade', this.matrix(O.s[i], half + 0.7, { path: O, yaw: -Math.PI / 2, y: 0.02 }), s);
      else if (farRail(s)) this.inst.add('fence', this.matrix(O.s[i], half + 0.6, { path: O, yaw: Math.PI / 2, y: 0.2 }), s);
    }
    this.#elevated();
  }

  /** Strip between the two carriageways: a hedge where narrow, a planted garden where it opens out. */
  #median(fenced, railed, yellow) {
    const { P, O, half } = this.track;
    const { mat } = this;
    const n = P.n;
    const pos = new Float32Array(n * 6);
    const nor = new Float32Array(n * 6);
    const uv = new Float32Array(n * 4);
    const uv1 = new Float32Array(n * 4);
    const idx = [];
    const gap = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = half + 0.32;
      const ax = P.x[i] + P.rx[i] * a, az = P.z[i] + P.rz[i] * a;
      const bx = O.x[i] - O.rx[i] * a, bz = O.z[i] - O.rz[i] * a;
      gap[i] = Math.hypot(bx - ax, bz - az);
      const y = P.y[i] + 0.2;
      pos.set([ax, y, az, bx, y, bz], i * 6);
      nor.set([0, 1, 0, 0, 1, 0], i * 6);
      uv.set([ax / 9, az / 9, bx / 9, bz / 9], i * 4);
      const v = P.s[i] / LAMP_SPACING;
      const w = Math.min(gap[i], 20);
      uv1.set([(a + 24) / 48, v, (a + 24 - Math.min(w, 2)) / 48, v], i * 4);
      if (i < n - 1 && !this.isCut(i)) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
    g.setIndex(idx);
    this.mesh(g, mat.medianGrass);
    this.medianGap = gap;

    const wide = (i) => gap[i] > 3.4;
    const high = (i) => P.y[i] > 0.12;
    const grown = (i) => !wide(i) && !high(i) && !fenced(P.s[i]) && !this.bridge(P.s[i]) && !this.isCut(i);
    const hedge = [[-0.75, 0.15], [-0.7, 0.95], [-0.5, 1.08], [0.5, 1.08], [0.7, 0.95], [0.75, 0.15]];
    this.mesh(sweep(this.track.axis, hedge, { vScale: 2.6, uScale: 2.6, skip: (i) => !grown(i), lampS: P.s }), mat.hedge, { cast: true });
    for (let s = 3; s < P.length - 3; s += 3) {
      const i = P.indexAt(s);
      const panel = yellow(s) && (s / 3) % 5 > 1 ? 'fence_yellow' : 'fence';
      if (!wide(i) && (high(i) ? railed(s) : fenced(s))) this.inst.add(panel, this.matrix(s, half + 0.32 + gap[i] / 2, { yaw: Math.PI / 2, y: P.y[i] + 0.2 }), s);
    }
    for (let s = 3; s < P.length - 3; s += 3) {
      const i = P.indexAt(s);
      if (!wide(i) || high(i) || fenced(s)) continue;
      for (const lat of [half + 0.6, half + 0.04 + gap[i]]) this.inst.add('fence_green', this.matrix(s, lat, { yaw: Math.PI / 2, y: P.y[i] + 0.2 }), s);
    }
    // Blue and white painted crash blocks on the flyovers, where nothing can grow.
    const block = [[-0.3, 0.1], [-0.26, 0.95], [0.26, 0.95], [0.3, 0.1]];
    this.mesh(sweep(this.track.axis, block, { vScale: 4, skip: (i) => !high(i) || railed(P.s[i]), lampS: P.s }), mat.parapet, { cast: true });
  }

  /**
   * A U-turn through the median: asphalt between the carriageways, a round nose where the median ends and a kerb where it
   * goes on, and police barricades along the outside, which close the road beyond.
   */
  uTurn(t) {
    const { track, mat } = this;
    const { P, O, C, half } = track;
    const [a, b] = this.cuts[track.turns.indexOf(t)];
    const pave = sweep(P, (i) => [0, 0.5, 1].map((f) => [half + (this.medianGap[i] + 0.64) * f, 0]), { from: P.s[a] + 0.01, to: P.s[b] - 0.01, vScale: ROAD_TILE });
    // Only the bare tarmac between two lane lines of the picture, there and back.
    const uv = pave.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, [0.3, 0.45, 0.45, 0.3][i % 4]);
    this.mesh(pave, mat.road);

    // Both ends of the median, as short paths with the road on their left and the grass on their right.
    const path = (points) => new Path(...[0, 1, 2].map((k) => Float32Array.from(points, (p) => p[k])));
    const edge = (i, e) => [t.x + t.rx * e, t.z + t.rz * e, track.axis.y[i]];
    const r = t.radius - half;
    const nose = [];
    for (let k = 0; k <= 16; k++) {
      const q = (Math.PI * k) / 16;
      const [across, on] = [-Math.cos(q) * r * t.sign, Math.sin(q) * r];
      nose.push([t.x + t.rx * across + t.tx * on, t.z + t.rz * across + t.tz * on, edge(t.i, 0)[2]]);
    }
    const far = a === t.i ? b : a;
    const [p, o] = [P.at(P.s[far], half), O.at(O.s[far], -half)];
    const cap = [[p.x, p.z, p.y], [(p.x + o.x) / 2, (p.z + o.z) / 2, p.y], [o.x, o.z, o.y]];
    if (t.sign > 0) cap.reverse();
    const kerb = [[0, 0], [0.04, 0.2], [0.32, 0.2]];
    this.mesh(sweep(path(nose), kerb, { vScale: 1.5 }), mat.kerb);
    this.mesh(sweep(path(nose), [[0.32, 0.2], [r, 0.2]], { vScale: 9, uScale: 9 }), mat.medianGrass);
    this.mesh(sweep(path(cap), kerb, { vScale: 1.5 }), mat.kerb);

    // Barricades end to end round the outside.
    const lat = -half - 0.75;
    const step = 2.25 / (1 + -lat / t.radius);
    const reach = (Math.PI * t.radius) / 2;
    const n = Math.round((reach * 2) / step);
    for (let k = 0; k <= n; k++) {
      const s = t.s - reach + (reach * 2 * k) / n;
      const q = C.at(s, lat);
      const path = Math.abs((q.x - t.x) * t.rx + (q.z - t.z) * t.rz) > t.radius + half; // the first and the last stand on the footpaths
      this.inst.add('barricade', this.matrix(s, lat, { path: C, yaw: Math.PI / 2, y: path ? 0.2 : 0.02 + C.camber(q.x, q.z, lat, t) }), q.ps, { barrier: true });
    }
    this.chevrons(t.s - reach * 0.85, t.s + reach * 0.9, reach * 0.29, { path: C, lat: lat - 1.3 });
  }

  /** Parapets, side walls and piers wherever the road leaves the ground. */
  #elevated() {
    const { P, O, half } = this.track;
    const up = (i) => P.y[i] <= 0.12;
    const depth = (i) => (P.y[i] < 3.2 ? -P.y[i] + GROUND_Y : -1.5);
    const e = half + 0.32;
    const o = { vScale: 6, uScale: 6, skip: up };
    const m = { mirror: true, lampS: P.s };
    this.mesh(sweep(P, (i) => [[-e - 0.55, depth(i)], [-e - 0.55, 0.12]], o), this.mat.concrete, { cast: true });
    this.mesh(sweep(O, (i) => [[e + 0.55, 0.12], [e + 0.55, depth(i)]], { ...o, ...m }), this.mat.concrete, { cast: true });
    const wall = [[-e - 0.62, 0.1], [-e - 0.58, 1.0], [-e - 0.06, 1.0], [-e, 0.18]];
    this.mesh(sweep(P, wall, { vScale: 4, skip: up }), this.mat.parapet, { cast: true });
    this.mesh(sweep(O, wall.map(([l, h]) => [-l, h]).reverse(), { vScale: 4, skip: up, ...m }), this.mat.parapet, { cast: true });
    // Underside of the deck, spanning both carriageways.
    const span = (i) => this.medianGap[i] + 2 * e;
    this.mesh(sweep(P, (i) => [[span(i) + e + 0.55, -1.5], [-e - 0.55, -1.5]], { ...o, skip: (i) => P.y[i] < 3.2 }), this.mat.concrete);
    const pier = new GeoBuilder();
    for (let s = 30; s < P.length; s += 32) {
      const p = this.track.axis.at(s);
      if (p.y < 3.4) continue;
      const w = span(p.i);
      const h = p.y - 1.5 - GROUND_Y;
      const t = new THREE.Matrix4().makeRotationY(p.heading).setPosition(p.x, 0, p.z);
      for (const x of [-w / 2, w / 2]) pier.add(new THREE.CylinderGeometry(0.95, 0.95, h, 18).translate(x, h / 2 + GROUND_Y, 0), '#aca79d', t);
      pier.add(new THREE.BoxGeometry(w + 11, 1.2, 2.2).translate(0, p.y - 2.05, 0), '#a49f95', t);
    }
    if (!pier.empty) this.mesh(pier.build(), this.mat.paint, { cast: true });
  }

  /** Paved forecourt behind the footpath, for built-up stretches. */
  forecourt(from, to, side = 'both', width = 34) {
    const { P, O, half } = this.track;
    const a = half + 5.1;
    const o = { from, to, vScale: 9, uScale: 9 };
    if (side !== 'right') this.mesh(sweep(P, [[-a - width, GROUND_Y + 0.22], [-a, GROUND_Y + 0.22]], o), this.mat.plaza);
    if (side !== 'left') this.mesh(sweep(O, [[a, GROUND_Y + 0.22], [a + width, GROUND_Y + 0.22]], o), this.mat.plaza);
  }

  /** Mapped side streets and service roads: [width, x, z, x, z, ...] in decimetres. */
  streets(list) {
    const { track } = this;
    const groups = new Map();
    const hit = {};
    for (const r of list) {
      const w = r[0] / 20;
      const pts = [];
      for (let k = 1; k < r.length - 2; k += 2) {
        const [ax, az, bx, bz] = [r[k] / 10, r[k + 1] / 10, r[k + 2] / 10, r[k + 3] / 10];
        if (bz === undefined || Number.isNaN(bz)) break;
        const near = track.clearance((ax + bx) / 2, (az + bz) / 2) < 30;
        const n = near ? Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 3)) : 1;
        for (let j = 0; j < n; j++) pts.push([ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n]);
      }
      pts.push([r[r.length - 2] / 10, r[r.length - 1] / 10]);
      const row = pts.map(([x, z], i) => {
        const a = pts[Math.max(0, i - 1)];
        const b = pts[Math.min(pts.length - 1, i + 1)];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const c = track.clearance(x, z, hit);
        const lifted = c < 900 && hit.path.y[hit.i] > 0.3;
        return { x, z, rx: -(b[1] - a[1]) / l, rz: (b[0] - a[0]) / l, on: c > 0.2 || lifted, y: lifted ? -0.4 : -0.03 - 0.37 * smooth(0, 16, c), s: c < 900 ? hit.path.s[hit.i] : null };
      });
      for (let i = 1; i < row.length; i++) {
        const [a, b] = [row[i - 1], row[i]];
        const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.5);
        for (let k = 0; k <= n; k++) for (let l = -w - 0.8; l <= w + 0.8; l += 1.5) this.paved.add(this.#cell(a.x + ((b.x - a.x) * k) / n + a.rx * l, a.z + ((b.z - a.z) * k) / n + a.rz * l));
      }
      const s = row.find((p) => p.s !== null)?.s ?? track.P.project(row[0].x, row[0].z).s;
      const key = Math.floor(s / 520);
      if (!groups.has(key)) groups.set(key, { pos: [], nor: [], uv: [], idx: [] });
      const g = groups.get(key);
      let v = 0;
      row.forEach((p, i) => {
        const o = g.pos.length / 3;
        if (i) v += Math.hypot(p.x - row[i - 1].x, p.z - row[i - 1].z) / ROAD_TILE;
        g.pos.push(p.x - p.rx * w, p.y, p.z - p.rz * w, p.x + p.rx * w, p.y, p.z + p.rz * w);
        g.nor.push(0, 1, 0, 0, 1, 0);
        g.uv.push(0.5 - w / 16, v, 0.5 + w / 16, v);
        if (i && p.on && row[i - 1].on) g.idx.push(o - 2, o - 1, o, o - 1, o + 1, o);
      });
    }
    for (const [key, g] of groups) this.chunk(toGeometry(g), this.mat.asphalt, key * 520 - 200, key * 520 + 720);
  }

  #cell(x, z) {
    return Math.round(x / 2) * 100003 + Math.round(z / 2);
  }

  /** True on a side street. */
  onStreet(x, z) {
    return this.paved.has(this.#cell(x, z));
  }

  /** Height of the side street at a point, as streets() lays it. */
  streetY(x, z) {
    return -0.03 - 0.37 * smooth(0, 16, this.track.clearance(x, z));
  }

  /** Lakes and canals. */
  water(polygons, canals) {
    const pos = [];
    const bank = new GeoBuilder();
    for (const f of polygons) {
      const pts = unflatten(f);
      pos.push(...fill(pts, GROUND_Y + 0.05));
      if (pts.length > 8) {
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          const l = Math.hypot(b.x - a.x, b.y - a.y);
          if (l > 200) continue;
          bank.box(l + 0.6, 0.4, 0.9, '#a8a08f', (a.x + b.x) / 2, GROUND_Y + 0.12, (a.y + b.y) / 2, 0, -Math.atan2(b.y - a.y, b.x - a.x), 0);
        }
      }
      const c = pts.reduce((q, p) => q.add(p), new THREE.Vector2()).divideScalar(pts.length);
      this.waters.push(pts, c);
    }
    for (const [w, ...c] of canals) {
      for (let i = 0; i < c.length - 2; i += 2) {
        const [ax, az, bx, bz] = c.slice(i, i + 4);
        const l = Math.hypot(bx - ax, bz - az) || 1;
        const [nx, nz] = [(-(bz - az) / l) * (w / 2), ((bx - ax) / l) * (w / 2)];
        const y = GROUND_Y + 0.07;
        pos.push(ax - nx, y, az - nz, ax + nx, y, az + nz, bx - nx, y, bz - nz, ax + nx, y, az + nz, bx + nx, y, bz + nz, bx - nx, y, bz - nz);
        this.block((ax + bx) / 2, (az + bz) / 2, l * 0.6 + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 !== 1).map((v) => v / 22), 2));
    this.lake = this.mesh(g, this.mat.water);
    this.mesh(bank.build(), this.mat.paint);
  }

  inWater(x, z) {
    for (let i = 0; i < this.waters.length; i += 2) {
      const pts = this.waters[i];
      const b = (pts.box ??= new THREE.Box2().setFromPoints(pts));
      if (x >= b.min.x && x <= b.max.x && z >= b.min.y && z <= b.max.y && inside(pts, x, z)) return true;
    }
    return false;
  }

  /** Trees scattered through mapped parks and gardens. */
  parks(polygons, kinds, every = 230) {
    for (const f of polygons) {
      const pts = unflatten(f);
      const xs = pts.map((p) => p.x);
      const zs = pts.map((p) => p.y);
      const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      const n = Math.min(1400, ((x1 - x0) * (z1 - z0)) / every);
      for (let i = 0; i < n; i++) {
        const x = this.rng.range(x0, x1);
        const z = this.rng.range(z0, z1);
        if (inside(pts, x, z)) this.plant(kinds, x, z, { reach: 300 });
      }
    }
  }

  /** One tree at a world position, if there is room for it. */
  plant(kinds, x, z, { scale = [0.8, 1.35], reach = 200, clear = 7 } = {}) {
    const { P, O } = this.track;
    const hit = {};
    const c = this.track.clearance(x, z, hit);
    if (c < clear || this.onStreet(x, z) || this.isBlocked(x, z, 1.6) || this.inWater(x, z)) return;
    let s;
    if (c < 900) s = (hit.path === O ? P : hit.path).s[hit.i];
    else {
      const p = P.project(x, z);
      if (Math.abs(p.lat) > reach) return;
      s = p.s;
    }
    this.place(this.rng.pick(kinds), x, GROUND_Y, z, this.rng() * 6.28, s, this.rng.range(...scale));
  }

  // ------------------------------------------------------------ street furniture

  lamps(from = 0, to = this.track.length, { single = () => false, grey = () => false } = {}) {
    const { track } = this;
    const { P, O, half } = track;
    const at = (s, lat) => {
      const p = P.at(s, lat);
      return [p.x, p.z];
    };
    const add = (name, s, lat, o, heads) => {
      const m = this.matrix(s, lat, o);
      this.inst.add(name, m, s);
      const spots = heads.map((h) => new THREE.Vector3(...h).applyMatrix4(m));
      this.halos.push(...spots);
      return spots;
    };
    const L = -Math.PI / 2; // turns a lamp's arm from along the road to over the lanes
    const TRI = [[0, 7.85, 0.92], [0.8, 7.85, -0.46], [-0.8, 7.85, -0.46]];
    for (let k = Math.ceil(from / LAMP_SPACING); k * LAMP_SPACING < to; k++) {
      const s = k * LAMP_SPACING;
      const i = P.indexAt(s);
      const gap = this.medianGap[i];
      const y = P.y[i] + 0.15;
      const cut = track.turnAt(...at(s, half + 1.4), 1.4);
      const mid = cut ? [] : gap > 3.4 && single(s) ? add('lamp_single', s, half + 1.4, { y, yaw: -L }, [[0, 10, 2.9]]) : gap > 3.4 ? add(grey(s) ? 'lamp_tri_grey' : 'lamp_tri', s, half + 1.4, { y }, TRI) : add('lamp_twin', s, half + 0.32 + gap / 2, { y, yaw: L }, [[0, 10, 2.6], [0, 10, -2.6]]);
      if (mid.length === 2) this.lampSpots.push({ s, p: mid[0], side: -1 }, { s, p: mid[1], side: 1 });
      else if (mid.length) this.lampSpots.push({ s, p: mid[0] });
      const s2 = s + LAMP_SPACING / 2;
      const j = P.indexAt(Math.min(P.length - 1, s2));
      if (s2 >= to || P.y[j] > 0.12) continue;
      const plain = s2 < this.track.gateS || single(s2);
      if (!this.openL(j)) {
        const side = plain ? add('lamp_single', s2, -half - 1.5, { y: 0.2, yaw: L }, [[0, 10, 2.9]]) : add(grey(s2) ? 'lamp_tri_grey' : 'lamp_tri', s2, -half - 1.5, { y: 0.2 }, TRI);
        this.lampSpots.push({ s: s2, p: side[0], side: -1 });
      }
      if (!this.openR(j)) {
        const q = O.at(O.s[j], half + 1.5);
        const m = new THREE.Matrix4().makeRotationY(q.heading - L).setPosition(q.x, 0.2, q.z);
        this.inst.add('lamp_single', m, s2);
        const p = new THREE.Vector3(0, 10, 2.9).applyMatrix4(m);
        this.halos.push(p);
        this.lampSpots.push({ s: s2, p, side: 1 });
      }
    }
  }

  /** Traffic signals, stop lines and zebra crossings at a junction. */
  junction(s) {
    (this.junctions ??= []).push(s);
    const { P, O, half } = this.track;
    const i = P.indexAt(s);
    const b = new GeoBuilder();
    const flat = (path, at, lat, w, l) => {
      const p = path.at(at, lat);
      const y = p.y + 0.085 * (1 - Math.abs(lat) / half) + 0.012;
      b.add(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), '#d9d8d0', new THREE.Matrix4().makeRotationY(p.heading).setPosition(p.x, y, p.z));
    };
    for (const [path, at, dir] of [[P, s, -1], [O, O.s[i], 1]]) {
      for (let l = -7.2; l < 7.5; l += 1.2) flat(path, at + dir * 9, l, 0.62, 3.4);
      for (let l = -7; l < 8; l += 2) flat(path, at + dir * 12.4, l, 1.98, 0.42);
      this.inst.add('signal_mast', this.matrix(at + dir * 7.4, -dir * (half + 1.1), { path, y: 0.2, yaw: dir < 0 ? Math.PI : 0 }), s);
      this.inst.add('signal_pole', this.matrix(at + dir * 7.4, dir * (half + 0.95), { path, y: 0.2, yaw: dir < 0 ? Math.PI : 0 }), s);
    }
    this.mesh(b.build(), this.mat.marking);
    this.inst.add('booth', this.matrix(s - 14, -half - 3.4, { y: 0.2, yaw: -Math.PI / 2 }), s);
    const q = P.at(s - 14, -half - 3.4);
    this.block(q.x, q.z, 2.4);
  }

  /** Things standing loose at the kerb: cones, bollards, drums. A car sends them flying. */
  loose(name, s, lat, { yaw = 0, y = null, path } = {}) {
    const p = (path || this.track.P).at(s, lat);
    this.inst.add(name, this.matrix(s, lat, { yaw, path, y: y ?? p.y + 0.08 * Math.max(0, 1 - Math.abs(lat) / this.track.half) }), s);
  }

  /** Regularly spaced planting. kinds: instance names; lat: distance outside the road edge. */
  avenue({ from, to, every = 14, side = 'left', lat = 3.2, kinds, jitter = 0.6, scale = [0.85, 1.2], among = false }) {
    const { P, O, half } = this.track;
    const path = side === 'left' ? P : O;
    const sign = side === 'left' ? -1 : 1;
    for (let s = from; s < to; s += every) {
      const at = s + this.rng.range(-jitter, jitter);
      const p = path.at(at);
      if (p.y > 0.12 && lat < 12) continue;
      if (lat < 7 && (side === 'left' ? this.openL : this.openR)(p.i)) continue;
      const l = sign * (half + lat + this.rng.range(-jitter, jitter));
      const q = path.at(at, l);
      if ((!among && this.isBlocked(q.x, q.z, 1.1)) || this.onStreet(q.x, q.z) || (lat > 7 && this.inWater(q.x, q.z))) continue;
      if (this.rng() < 0.7) this.inst.add('litter', this.matrix(at, l, { path, y: (lat < 5 ? 0.215 : GROUND_Y + 0.02), yaw: this.rng() * 6.28, scale: this.rng.range(0.8, 1.5) }), at);
      this.inst.add(this.rng.pick(kinds), this.matrix(at, l, { path, y: lat < 5 ? 0.18 : GROUND_Y, yaw: this.rng() * 6.28, scale: this.rng.range(...scale) }), at);
    }
  }

  /** Random planting over a band beside the road. */
  scatter({ from, to, count, side = 'left', near = 7, far = 40, kinds, scale = [0.8, 1.4], among = false }) {
    const { P, O, half } = this.track;
    const path = side === 'left' ? P : O;
    const sign = side === 'left' ? -1 : 1;
    for (let i = 0; i < count; i++) {
      const s = this.rng.range(from, to);
      const l = sign * (half + this.rng.range(near, far));
      const p = path.at(s, l);
      if (this.track.clearance(p.x, p.z) < 6.6 || this.onStreet(p.x, p.z) || (!among && this.isBlocked(p.x, p.z, 1.5)) || this.inWater(p.x, p.z)) continue;
      this.inst.add(this.rng.pick(kinds), this.matrix(s, l, { path, y: GROUND_Y, yaw: this.rng() * 6.28, scale: this.rng.range(...scale) }), s);
    }
  }

  /** Rough grass and reeds: along the verges, in the gardens of the median and in the joints at the foot of the railings. */
  meadow(from, to) {
    const { P, O, half } = this.track;
    const { rng } = this;
    const tuft = (path, s, l, y, scale, tall) => {
      const p = path.at(s, l);
      if (this.onStreet(p.x, p.z) || this.isBlocked(p.x, p.z, 0.3) || this.inWater(p.x, p.z)) return;
      this.place(tall ? 'kash' : 'grass', p.x, y ?? p.y, p.z, rng() * 6.28, s, scale);
    };
    for (let s = from; s < to; s += 1) {
      const i = P.indexAt(s);
      if (P.y[i] > 0.12) continue;
      for (const [path, sign, open] of [[P, -1, this.openL(i)], [O, 1, this.openR(i)]]) {
        const at = path === O ? O.s[i] : s;
        if (open) continue;
        const wild = 0.5 + 0.5 * Math.sin(s * 0.021 + sign) * Math.sin(s * 0.0073 + 2);
        for (let k = 0; k < 7; k++) {
          let far = half + 5.6 + rng() ** 1.6 * 13;
          for (const [a, b, lat, side] of this.walls) if (side === sign && s > a - 1 && s < b + 1 && Math.abs(far - half - lat) < 0.7) far = half + lat + 1.2;
          tuft(path, at + rng(), sign * far, GROUND_Y - 0.02, rng.range(0.7, 1.5) * (0.6 + 0.6 * wild), rng() < 0.05 * wild);
        }
        if (rng() < 0.55) tuft(path, at, sign * (half + 5 + rng() * 0.25), 0.17, rng.range(0.4, 0.8), false);
        if (rng() < 0.2) tuft(path, at, sign * (half + 0.5 + rng() * 0.2), 0.18, rng.range(0.25, 0.45), false);
      }
      const gap = this.medianGap[i];
      if (gap > 4) for (let k = 0; k < 4; k++) tuft(P, s + rng(), half + 0.9 + rng() * (gap - 1.8), 0.14, rng.range(0.35, 0.8), false);
    }
  }

  /** Flowering bushes on top of the median hedge line. */
  medianFlowers(from, to, every = 9) {
    const { P, half } = this.track;
    for (let s = from; s < to; s += every) {
      const i = P.indexAt(s);
      if (this.medianGap[i] > 3.4 || P.y[i] > 0.12 || this.bridge(s)) continue;
      if (s % LAMP_SPACING < 2 || s % LAMP_SPACING > LAMP_SPACING - 2) continue;
      this.inst.add(this.rng() < 0.75 ? 'flower_shrub' : 'shrub', this.matrix(s, half + 0.32 + this.medianGap[i] / 2 + this.rng.range(-0.3, 0.3), { y: 0.42, yaw: this.rng() * 6.28, scale: this.rng.range(0.75, 1.05) }), s);
    }
  }

  /** Trees and flowers down the middle, wherever the median is wide enough to walk on. */
  medianGarden(from, to, kinds, { every = 11, row = null } = {}) {
    const { P, half } = this.track;
    for (let s = from; s < to; s += every) {
      const i = P.indexAt(s);
      const gap = this.medianGap[i];
      if (P.y[i] > 0.12) continue;
      if (gap < 4.5) {
        // Too narrow for a garden, still wide enough for one row of trees.
        const lamp = s % LAMP_SPACING;
        if (gap < 1.5 || !row || lamp < 3 || lamp > LAMP_SPACING - 3 || this.rng() < 0.12) continue;
        const p = P.at(s, half + 0.32 + gap / 2);
        if (!this.isBlocked(p.x, p.z, 1)) this.place(this.rng.pick(row), p.x, 0.15, p.z, this.rng() * 6.28, s, this.rng.range(0.8, 1.05));
        continue;
      }
      for (let l = 2.6; l < gap - 1.8; l += 5.2) {
        const p = P.at(s, half + 0.32 + l);
        if (this.isBlocked(p.x, p.z, 1.6)) continue;
        this.place(this.rng.pick(kinds), p.x, 0.15, p.z, this.rng() * 6.28, s, this.rng.range(0.7, 1.05));
      }
    }
  }

  busStop(s, side = 'left') {
    const { P, O, half } = this.track;
    const left = side === 'left';
    const at = left ? s : O.s[P.indexAt(s)];
    const lat = (left ? -1 : 1) * (half + 3.2);
    const path = left ? P : O;
    this.inst.add('bus_shelter', this.matrix(at, lat, { path, y: 0.28, yaw: left ? -Math.PI / 2 : Math.PI / 2 }), s);
    const p = path.at(at, lat);
    this.block(p.x, p.z, 4);
  }

  /** Advertising hoarding angled towards approaching traffic. */
  billboard(s, side, texture, back = 8) {
    const { P, O, half } = this.track;
    const left = side === 'left';
    const path = left ? P : O;
    const p = path.at(left ? s : O.s[P.indexAt(s)], (left ? -1 : 1) * (half + back));
    const yaw = p.heading + Math.PI + (left ? 0.42 : -0.42);
    this.place('billboard', p.x, Math.max(GROUND_Y, p.y - 9), p.z, yaw, s);
    const panel = this.mesh(new THREE.PlaneGeometry(12, 6.4), this.signMaterial(texture, { boost: 0.72 }));
    panel.position.set(p.x + Math.sin(yaw) * 0.1, Math.max(GROUND_Y, p.y - 9) + 9.7, p.z + Math.cos(yaw) * 0.1);
    panel.rotation.y = yaw;
    this.block(p.x, p.z, 5);
  }

  // ------------------------------------------------------------ metro

  /** Elevated line along [x, z, deck height] points, with piers kept off the carriageways. */
  viaduct(points, { stations = [], bay = 20, reach = 70, face = this.mat.peach, pier = 'pier' } = {}) {
    const { track, mat } = this;
    const col = (k) => Float32Array.from(points, (p) => p[k]);
    const line = new Path(col(0), col(1), points[0].length > 2 ? col(2) : new Float32Array(points.length).fill(9.4));
    const deck = [[-4.3, 0.95], [-4.05, 0.95], [-4.05, 0], [4.05, 0], [4.05, 0.95], [4.3, 0.95]];
    const belly = [[4.3, -0.28], [2.7, -0.6], [1.95, -2.2], [-1.95, -2.2], [-2.7, -0.6], [-4.3, -0.28]];
    this.mesh(sweep(line, deck, { vScale: 10, uScale: 10 }), mat.viaduct, { cast: true });
    this.mesh(sweep(line, belly, { vScale: 10, uScale: 10 }), mat.viaduct, { cast: true });
    this.mesh(sweep(line, [[-4.3, -0.28], [-4.3, 0.95]], { vScale: 10, uScale: 10 }), face, { cast: true });
    this.mesh(sweep(line, [[4.3, 0.95], [4.3, -0.28]], { vScale: 10, uScale: 10 }), face, { cast: true });

    // Handrail along both parapets, with a lamp post here and there.
    const rail = { vScale: 2, skip: null };
    for (const x of [-4.2, 4.2]) this.mesh(sweep(line, [[x, 0.95], [x, 1.75]], rail), mat.railing, { receive: false });

    const home = (x, z) => {
      const hit = {};
      return track.clearance(x, z, hit) < 900 ? track.P.s[hit.i] : track.P.project(x, z).s;
    };
    const support = (m, drop, slack) => {
      for (const d of [0, 3, -3, 6, -6, 9, -9, 12, -12]) {
        if (Math.abs(d) > slack) break;
        const p = line.at(Math.min(line.length - 1, Math.max(0, m + d)));
        if (track.clearance(p.x, p.z) < 1.75 || track.turnAt(p.x, p.z, 1.75)) continue;
        const s = home(p.x, p.z);
        this.place(pier, p.x, p.y - drop, p.z, p.heading, s);
        this.place(pier === 'pier' ? 'pier_base' : 'pier_foot', p.x, GROUND_Y + (track.clearance(p.x, p.z) < 6 ? 0.7 : 0), p.z, p.heading, s);
        this.block(p.x, p.z, 2.3);
        return;
      }
      // No room for a pier: the track rests on a portal frame that straddles the carriageway.
      const hit = {};
      const p = line.at(Math.min(line.length - 1, Math.max(0, m)));
      if (drop > 3 || track.clearance(p.x, p.z, hit) > 1.75) return;
      const q = hit.path.at(hit.path.s[hit.i]);
      const s = home(p.x, p.z);
      this.place('portal', q.x, p.y - drop, q.z, q.heading, s);
      for (const e of [-1, 1]) {
        const l = e * (track.half + 1.75);
        this.block(q.x + q.rx * l, q.z + q.rz * l, 2);
      }
    };
    const inStation = (m) => stations.some((q) => Math.abs(q.m - m) < reach + 6);
    for (let m = 14; m < line.length - 10; m += 28) if (!inStation(m)) support(m, 2.2, 12);

    for (const st of stations) {
      const at = (m) => line.at(Math.min(line.length - 1, Math.max(0, m)));
      if (st.raw) {
        this.#stationShell(at, st.m, reach, bay);
        for (let d = -reach + bay / 2; d < reach; d += bay) support(st.m + d, 8.2, 0);
        continue;
      }
      for (let d = -reach + bay / 2; d < reach; d += bay) {
        const p = at(st.m + d);
        this.place('station', p.x, p.y, p.z, p.heading, home(p.x, p.z), [1, 1, 1.02]);
        support(st.m + d, 8.2, 0);
        if (st.name !== false) this.block(p.x, p.z, 10);
      }
      for (const e of [-1, 1]) {
        const p = at(st.m + e * reach);
        this.place('station_end', p.x, p.y, p.z, p.heading + (e < 0 ? Math.PI : 0), home(p.x, p.z));
      }
      const board = textPanel(1024, 128, { bg: '#123c86', border: '#f1f4f6', items: [{ text: st.bn, bengali: true, size: 66, x: 0.27, max: 0.48 }, { text: st.en.toUpperCase(), size: 60, x: 0.75, y: 0.54, max: 0.46 }] });
      const m = this.signMaterial(board, { boost: 0.8 });
      for (const d of [-46, 0, 46]) {
        for (const e of [-1, 1]) {
          const p = at(st.m + d);
          const yaw = p.heading + (e * Math.PI) / 2;
          const panel = this.mesh(new THREE.PlaneGeometry(13, 1.62), m, { receive: false });
          panel.position.set(p.x + Math.sin(yaw) * 9.72, p.y - 0.35, p.z + Math.cos(yaw) * 9.72);
          panel.rotation.y = yaw;
        }
      }
    }
    return line;
  }


  /** A station that is only a frame yet: two raw slabs, columns with their steel standing out of the top, scaffolding. */
  #stationShell(at, middle, reach, bay) {
    const b = new GeoBuilder();
    const steel = new GeoBuilder();
    const raw = ['#b5a68c', '#ab9b80', '#bdaf97', '#a8997f'];
    let k = 0;
    for (let d = -reach + bay / 2; d < reach; d += bay, k++) {
      const p = at(middle + d);
      const m = new THREE.Matrix4().compose(V(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(UP, p.heading), V(1, 1, 1));
      const box = (w, h, l, x, y, z, c = raw[k % 4]) => b.add(new THREE.BoxGeometry(w, h, l).translate(x, y, z), c, m);
      const q = (x, y, z) => V(x, y, z).applyMatrix4(m).toArray();
      box(19, 0.5, bay + 0.1, 0, -5.4, 0);
      for (const e of [-1, 1]) {
        box(0.8, 1.7, bay + 0.1, e * 9.2, -5.9, 0, raw[(k + 1) % 4]);
        if (k % 4 !== 3) box(0.8, 1.5, bay + 0.1, e * 9.2, -0.6, 0, raw[(k + 2) % 4]);
      }
      for (const z of [-bay / 2 + 1, 0]) {
        box(18, 1.3, 0.7, 0, -6.2, z, raw[(k + 3) % 4]);
        if (k % 4 !== 3) box(18, 1.1, 0.7, 0, -0.7, z);
        for (const e of [-1, 1]) {
          box(1.1, 6.2, 1.1, e * 8.5, -2.6, z, raw[(k + 2) % 4]);
          if (k % 3 !== 1) for (let i = 0; i < 8; i++) {
            const x = e * 8.5 + ((i % 3) - 1) * 0.4;
            const c = z + (Math.floor(i / 3) - 1) * 0.4;
            steel.bar(q(x, 0.3, c), q(x + 0.04 * i, 2.6 + (i % 3) * 0.25, c), 0.035, '#6e4a36', 4);
          }
        }
      }
      if (k % 4 !== 3) box(18, 0.35, bay + 0.1, 0, 0, 0, raw[(k + 1) % 4]);
      // Props and planks in every other bay, green netting along the edge of the upper slab.
      if (k % 2) for (let i = 0; i < 9; i++) for (const e of [-1, 1]) steel.bar(q(e * 9.4, -5, -8 + i * 2), q(e * 9.4, -1.2, -8 + i * 2), 0.05, '#77706a', 5);
      if (k % 2) for (const e of [-1, 1]) for (const y of [-3.9, -2.4]) steel.bar(q(e * 9.45, y, -9), q(e * 9.45, y, 9), 0.05, '#8a7f74', 5);
      if (k % 4 === 2) for (const e of [-1, 1]) box(0.06, 1.2, bay - 3, e * 9.7, 0.7, 0, '#4f7d5e');
      this.block(p.x, p.z, 10);
    }
    this.mesh(b.build(), this.mat.trim, { cast: true });
    this.mesh(steel.build(), this.mat.paint, { cast: true });
  }

  /** Where the metro is still being built: hammerhead piers waiting for their track, one with the red formwork still on it. */
  bareViaduct(points, every = 28) {
    const { track } = this;
    const col = (k) => Float32Array.from(points, (p) => p[k]);
    const line = new Path(col(0), col(1), col(2));
    const base = new GeoBuilder();
    const steel = new GeoBuilder();
    let k = 0;
    for (let m = 10; m < line.length - 5; m += every) {
      const d = [0, 4, -4, 8, -8, 12, -12].find((e) => {
        const p = line.at(Math.min(line.length - 1, Math.max(0, m + e)));
        return track.clearance(p.x, p.z) > 1.9;
      });
      if (d === undefined) continue;
      const p = line.at(Math.min(line.length - 1, Math.max(0, m + d)));
      const s = track.P.project(p.x, p.z).s;
      this.place('pier', p.x, p.y - 2.2, p.z, p.heading, s);
      this.block(p.x, p.z, 2.4);
      for (let i = 0; i < 14; i++) base.put(new THREE.CylinderGeometry(1.75, 1.95, 1.5, 2, 1, true, (i * Math.PI) / 7, Math.PI / 7), i % 2 ? '#d9a91f' : '#2a2824', p.x, GROUND_Y + 0.75, p.z);
      base.cyl(1.75, 1.75, 0.05, '#a9a498', p.x, GROUND_Y + 1.5, p.z, 28);
      if (k++ % 3 === 1) {
        const at = new THREE.Matrix4().compose(V(p.x, p.y - 2.2, p.z), new THREE.Quaternion().setFromAxisAngle(UP, p.heading), V(1, 1, 1));
        const q = (x, y, z) => V(x, y, z).applyMatrix4(at).toArray();
        for (const x of [-2.2, 2.2]) for (const z of [-1.2, 1.2]) steel.bar(q(x, -0.4, z), q(x * 0.8, 5.2, z), 0.11, '#7d2f23', 5);
        for (let y = 0; y < 5; y += 1.25) for (const z of [-1.2, 1.2]) {
          steel.bar(q(-2.2, y, z), q(2.2, y, z), 0.08, '#8d3a2a', 5);
          steel.bar(q(-2.1, y, z), q(2.1, y + 1.25, z), 0.06, '#7d2f23', 5);
        }
        steel.box(4.6, 0.16, 2.8, '#5c4a3e', ...q(0, 2.5, 0), 0, p.heading);
      }
    }
    if (!base.empty) this.mesh(base.build(), this.mat.paint, { cast: true });
    if (!steel.empty) this.mesh(steel.build(), this.mat.paint, { cast: true });
  }

  /** Black and yellow arrow boards along the outside of a sharp right-hander. home: read by those who come the other way, to whom it is a left-hander. */
  chevrons(from, to, every = 7, { path = this.track.P, lat = -this.track.half - 1.7, home = false } = {}) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#ffc917';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#121314';
    g.beginPath();
    for (const [i, p] of [[34, 10], [70, 10], [104, 64], [70, 118], [34, 118], [68, 64]].entries()) g[i ? 'lineTo' : 'moveTo'](...p);
    g.fill();
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const board = this.signMaterial(map, { boost: 0.8 });
    const back = new GeoBuilder();
    for (let s = from; s < to; s += every) {
      const a = this.anchor(s, lat, { y: 0.2, yaw: home ? 0.4 : Math.PI - 0.55, path });
      const face = this.mesh(new THREE.PlaneGeometry(1.5, 1.5), board, { parent: a });
      face.position.set(0, 2, 0.05);
      if (home) face.rotation.z = Math.PI;
      back.add(new THREE.BoxGeometry(1.6, 1.6, 0.06).translate(0, 2, 0), '#8c9297', a.matrixWorld.copy(a.matrix));
      back.add(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6).translate(0, 0.6, -0.04), '#8c9297', a.matrixWorld);
    }
    this.mesh(back.build(), this.mat.metal, { cast: true });
  }

  /** Overhead green direction sign spanning the carriageway. home: over the way back. s: metres along P. */
  highwaySign(s, lines, { home = false } = {}) {
    const { P, O, half } = this.track;
    const g = home ? this.anchor(O.s[P.indexAt(s)], 0, { path: O, yaw: Math.PI }) : this.anchor(s, 0);
    const b = new GeoBuilder();
    const L = half + 1.3; // local +x is the driver's left
    const R = -half - 1.4;
    for (const x of [L, R]) b.cyl(0.2, 0.24, 8.4, '#c3c9cd', x, 4.2, 0, 10);
    for (const y of [6.3, 8.1]) b.bar([L, y, 0], [R, y, 0], 0.11, '#c3c9cd');
    for (let i = 0; i < 12; i++) {
      const x0 = L + ((R - L) * i) / 12;
      const x1 = L + ((R - L) * (i + 1)) / 12;
      b.bar([x0, i % 2 ? 8.1 : 6.3, 0], [x1, i % 2 ? 6.3 : 8.1, 0], 0.06, '#c3c9cd');
    }
    b.box(10.2, 3.9, 0.1, '#5d666c', 1.6, 7.2, -0.22);
    this.mesh(b.build(), this.mat.metal, { cast: true, parent: g });
    const board = this.mesh(new THREE.PlaneGeometry(10, 3.75), this.signMaterial(highwaySign(lines), { boost: 0.8 }), { parent: g });
    board.position.set(1.6, 7.2, -0.29);
    board.rotation.y = Math.PI;
  }

  // ------------------------------------------------------------ buildings

  block(x, z, r) {
    const spot = [x, z, r];
    this.#squares(x, z, r, (key) => {
      if (!this.blocked.has(key)) this.blocked.set(key, []);
      this.blocked.get(key).push(spot);
    });
  }

  /** Calls f with every 16 m square that a circle may touch, until f returns true. */
  #squares(x, z, r, f) {
    for (let i = Math.floor((x - r) / 16); i <= Math.floor((x + r) / 16); i++) {
      for (let j = Math.floor((z - r) / 16); j <= Math.floor((z + r) / 16); j++) if (f(i * 65536 + j)) return true;
    }
    return false;
  }

  isBlocked(x, z, r) {
    return this.#squares(x, z, r, (key) => this.blocked.get(key)?.some(([bx, bz, br]) => (bx - x) ** 2 + (bz - z) ** 2 < (br + r) ** 2));
  }

  /** One building made of stacked facade boxes plus rooftop detail. All sizes snap to 3.5 m bays. */
  tower({ x, z, yaw, w, d, h, facade, s, style = 'plain', sign = null, turn = 0 }) {
    const bay = (v) => Math.max(2, Math.round(v / 3.5)) * 3.5;
    w = bay(w);
    d = bay(d);
    h = bay(h);
    const { rng, inst } = this;
    const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
    const place = (name, dx, y, dz, sx, sy, sz, opts) => {
      const o = new THREE.Vector3(dx, 0, dz).applyQuaternion(q);
      inst.add(name, new THREE.Matrix4().compose(new THREE.Vector3(x + o.x, y, z + o.z), q, new THREE.Vector3(sx, sy, sz)), s, opts);
    };
    const uv = () => ({ facade: [rng.int(0, 7) / 8, rng.int(0, 7) / 8] });
    const roof = (dx, y, dz, rw, rd, tone = '#a8a298') => place('block', dx, y + 0.35, dz, rw + 0.5, 0.9, rd + 0.5, { color: new THREE.Color(tone) });
    const y0 = GROUND_Y;

    const body = (dx, dz, bw, bd, bh, base = 0, f = facade) => {
      place(`facade:${f}`, dx, y0 + base + bh / 2, dz, bw, bh, bd, uv());
      roof(dx, y0 + base + bh, dz, bw, bd);
    };
    if (style === 'podium') {
      body(0, 0, w + 10.5, d + 7, 10.5, 0, 'tealGlass');
      body(0, 0, w, d, h, 10.5);
      h += 10.5;
    } else if (style === 'step') {
      body(0, 0, w, d, bay(h * 0.62));
      body(w * 0.1, 0, bay(w * 0.62), bay(d * 0.7), bay(h * 0.38), bay(h * 0.62));
    } else if (style === 'twin') {
      const half = bay(w * 0.42);
      body(-w * 0.32, 0, half, d, h);
      body(w * 0.32, 0, half, d, bay(h * 0.82));
      body(0, 0, bay(w * 0.3), bay(d * 0.6), bay(h * 0.7), 0, 'whiteGrid');
    } else {
      body(0, 0, w, d, h);
    }

    // Lift core, tanks and aviation beacon.
    place('block', w * 0.15, y0 + h + 1.8, 0, Math.min(6, w * 0.4), 3, Math.min(6, d * 0.4), { color: new THREE.Color('#8f8a82') });
    if (FACADES[facade].balcony) {
      for (let i = 0; i < 2; i++) place('water_tank', rng.range(-0.3, 0.3) * w, y0 + h + 0.7, rng.range(-0.3, 0.3) * d, 1, 1, 1);
    }
    if (h > 62) place('beacon', w * 0.15, y0 + h + 4, 0, 1, 1, 1);
    if (sign !== null) this.rooftopSigns.push({ x, y: y0 + h, z, face: yaw + turn, w: Math.min(w, 26), row: sign });
    this.block(x, z, Math.hypot(w, d) / 2);
  }

  /**
   * Real building footprints, extruded: [s, floors, style, x, z, dx, dz, ...] in decimetres, first corner absolute.
   * Every wall is fitted with a whole number of 3.5 m bays, so windows never get cut at a corner, and the ones near
   * the road carry real relief: slab edges, parapets, balconies, air conditioners and roof structures.
   * Merged by stretch of road and material, with facade UVs in tiles.
   */
  footprints(list, { signs = 0 } = {}) {
    const { rng, track } = this;
    const groups = new Map();
    const bucket = (key, name) => {
      const id = `${key}|${name}`;
      if (!groups.has(id)) groups.set(id, { key, name, pos: [], nor: [], uv: [], col: [], idx: [] });
      return groups.get(id);
    };
    const roofTone = new THREE.Color('#9a958c');
    const tone = new THREE.Color();
    const pale = new THREE.Color();
    const quad = (g, p, n, c, uv) => {
      const o = g.pos.length / 3;
      g.pos.push(...p);
      for (let j = 0; j < 4; j++) {
        g.nor.push(n[0], n[1], n[2]);
        g.col.push(c.r, c.g, c.b);
      }
      g.uv.push(...uv);
      g.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    /** Box on a wall: from u0 to u1 metres along it, y0 to y1 up, standing `out` metres proud (from `back`). */
    const bump = (g, e, u0, u1, y0, y1, out, c, back = 0, ends = true) => {
      const at = (u, y, d) => [e.a.x + e.tx * u + e.nx * d, y, e.a.y + e.tz * u + e.nz * d];
      const w = u1 - u0;
      const h = y1 - y0;
      const t = 0.33;
      const front = [e.nx, 0, e.nz];
      quad(g, [...at(u1, y0, out), ...at(u0, y0, out), ...at(u0, y1, out), ...at(u1, y1, out)], front, c, [w * t, 0, 0, 0, 0, h * t, w * t, h * t]);
      const d = (out - back) * t;
      quad(g, [...at(u1, y1, out), ...at(u0, y1, out), ...at(u0, y1, back), ...at(u1, y1, back)], [0, 1, 0], c, [w * t, 0, 0, 0, 0, d, w * t, d]);
      quad(g, [...at(u0, y0, out), ...at(u1, y0, out), ...at(u1, y0, back), ...at(u0, y0, back)], [0, -1, 0], c, [0, 0, w * t, 0, w * t, d, 0, d]);
      if (!ends) return;
      quad(g, [...at(u0, y0, out), ...at(u0, y0, back), ...at(u0, y1, back), ...at(u0, y1, out)], [-e.tx, 0, -e.tz], c, [0, 0, d, 0, d, h * t, 0, h * t]);
      quad(g, [...at(u1, y0, back), ...at(u1, y0, out), ...at(u1, y1, out), ...at(u1, y1, back)], [e.tx, 0, e.tz], c, [0, 0, d, 0, d, h * t, 0, h * t]);
    };
    const GREY = new THREE.Color('#cfcfca');
    const RAIL = new THREE.Color('#55524e');
    const PIPE = new THREE.Color('#8d8a80');
    const UNIT = new THREE.Color('#d9d8d2');

    const queue = [...list];
    for (const b of queue) {
      const look = b.look ?? {};
      const s = b.s ?? track.sOf(b[0]);
      for (const [x, z, w, d, deg, n, st, tint, more] of look.on ?? []) {
        const [cx, cz] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + (cx * u * w - cz * v * d) / 2, z + (cz * u * w + cx * v * d) / 2]);
        const t = [b[0], n, st, q[0][0] * 10, q[0][1] * 10];
        for (let k = 1; k < 4; k++) t.push((q[k][0] - q[k - 1][0]) * 10, (q[k][1] - q[k - 1][1]) * 10);
        queue.push(Object.assign(t, { s, alone: true, base: more?.base ?? 0, look: { shop: false, ...more, tint } }));
      }
      if (!b[1]) continue;
      let pts = [new THREE.Vector2(b[3] / 10, b[4] / 10)];
      for (let k = 5; k < b.length; k += 2) pts.push(new THREE.Vector2(pts.at(-1).x + b[k] / 10, pts.at(-1).y + b[k + 1] / 10));
      const c = pts.reduce((q, p) => q.add(p), new THREE.Vector2()).divideScalar(pts.length);
      if (!b.base && !b.alone && this.isBlocked(c.x, c.y, 2)) continue;
      const area = Math.abs(THREE.ShapeUtils.area(pts));
      const key = Math.floor(s / 260);
      const glassy = b[2] >= 3 && b[2] <= 5;
      let style = STYLES[b[2]];
      const tall = b[1] > 6;
      if (look.tint) ; // seen in Street View: leave it as it is
      else if (tall && !glassy) style = rng.pick(['plaster', 'plaster', 'cream', 'whiteGrid']);
      else if (style === 'residential') style = rng.pick(['residential', 'plaster', 'cream', 'plaster', 'residential']);
      else if (style === 'whiteGrid' && area < 600) style = rng.pick(['plaster', 'cream', 'residential']);
      const flats = !!FACADES[style].balcony;
      const floors = b[1];
      const h = floors * STOREY;
      tone.set(look.tint || rng.pick(glassy ? GLASS_TINTS : tall ? TOWER_TINTS : TINTS)).multiplyScalar(look.tint ? 1 : rng.range(0.84, 1));
      pale.copy(glassy ? GREY : tone).multiplyScalar(0.92);
      const p = track.P.at(s);
      const away = Math.hypot(c.x - p.x, c.y - p.z) - Math.sqrt(area) / 2; // metres from the road, roughly
      const chance = rng() < 0.62;
      const shop = !b.base && (look.shop ?? (!look.net && !glassy && style !== 'hotel' && area > 55 && area < 1500 && away < 75 && chance));
      const base = GROUND_Y + (b.base ?? 0) * STOREY;
      const top = base + h;
      const foot = shop ? base + STOREY : base;
      const v0 = rng.int(0, 7);

      const edges = pts.map((a, i) => {
        const q = pts[(i + 1) % pts.length];
        const l = a.distanceTo(q);
        const tx = (q.x - a.x) / l;
        const tz = (q.y - a.y) / l;
        const bays = l < 1.9 ? 0 : Math.max(1, Math.round(l / STOREY));
        const e = { a, l, tx, tz, nx: tz, nz: -tx, bays, u: rng.int(0, 7) };
        e.faces = e.nx * (p.x - a.x) + e.nz * (p.z - a.y) > -8; // can be seen from the road
        return e;
      });
      const [wideFrom, wideStyle, wideTint] = look.wide ?? [Infinity];
      const plain = tone.clone();
      const walls = (name, y0, y1, va, vb, only = null) => {
        for (const e of edges) {
          if (only !== null && e.faces !== only) continue;
          const wide = e.l > wideFrom;
          const g = bucket(key, wide ? STYLES[wideStyle] : name);
          tone.copy(plain);
          if (wide) tone.set(wideTint);
          const o = g.pos.length / 3;
          const { a, l, tx, tz } = e;
          g.pos.push(a.x, y0, a.y, a.x + tx * l, y0, a.y + tz * l, a.x + tx * l, y1, a.y + tz * l, a.x, y1, a.y);
          // Lower corners are a little darker: a cheap stand-in for the light a street blocks.
          const low = y0 < 0.1 ? 0.74 : 0.92;
          for (let j = 0; j < 4; j++) {
            const k = j < 2 ? low : 1;
            g.nor.push(e.nx, 0, e.nz);
            g.col.push(tone.r * k, tone.g * k, tone.b * k);
          }
          // u runs against the edge direction, so that lettering reads the right way round from outside.
          const u0 = e.u / 8;
          const w = e.bays ? e.bays / 8 : 0.012;
          g.uv.push(u0 + w, va, u0, va, u0, vb, u0 + w, vb);
          g.idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
        }
      };
      if (shop) {
        // Shopfronts face the road; the other sides keep plain walls down to the ground.
        walls('shops', base, foot, 0, 1, true);
        walls(style, base, foot, v0 / 8 - 1 / 8, v0 / 8, false);
      }
      if (top > foot + 0.5) walls(style, foot, top, v0 / 8, v0 / 8 + (top - foot) / FACADE_TILE);

      // Relief. Everything within sight of the road gets a parapet and slab edges; balconies and clutter only up close.
      const crown = top + (glassy ? 1.5 : 0.95);
      const trim = bucket(key, 'trim');
      if (look.crown) {
        const c = new THREE.Color(look.crown);
        for (const e of edges) {
          bump(trim, e, -0.3, e.l + 0.3, top - 1.5, top + 1.7, 0.3, c, -0.2);
          const n = Math.max(1, Math.round(e.l / 1.5));
          for (let k = 0; k < n; k++) bump(trim, e, ((k + 0.2) * e.l) / n, ((k + 0.8) * e.l) / n, top + 1.7, top + 2.6, 0.3, c, -0.1);
        }
      }
      if (look.frame) {
        // An open concrete frame standing on the roof.
        const c = new THREE.Color(look.frame);
        for (const e of edges) {
          bump(trim, e, -0.2, e.l + 0.2, top + 3.4, top + 4.1, 0.5, c, -0.5);
          const n = Math.max(2, Math.round(e.l / 5));
          for (let k = 0; k <= n; k++) bump(trim, e, Math.min(e.l - 0.5, (k * e.l) / n), Math.min(e.l, (k * e.l) / n + 0.5), top, top + 3.4, 0.45, c, -0.45);
        }
      }
      if (look.circuit) {
        // Bands that run up the glass, step sideways at 45 degrees and carry on, like tracks on a circuit board.
        const c = new THREE.Color(look.circuit);
        const at = (e, u, y) => [e.a.x + e.tx * u + e.nx * 0.12, y, e.a.y + e.tz * u + e.nz * 0.12];
        for (const e of edges) {
          for (const [u, y0, bend, side] of [[0.1, 0.5, 0.3, 0.2], [0.22, 0.05, 0.42, 0.16], [0.4, 0.05, 0.6, -0.14], [0.5, 0.1, 0.36, 0.2], [0.64, 0.05, 0.62, 0.22], [0.78, 0.05, 0.3, 0.14], [0.9, 0.05, 0.55, -0.24]]) {
            const x = u * e.l;
            const step = side * e.l;
            const p1 = base + bend * h;
            const path = [[x, base + y0 * h], [x, p1], [x + step, p1 + Math.abs(step)], [x + step, top]];
            for (let k = 1; k < 4; k++) {
              const [[ua, ya], [ub, yb]] = [path[k - 1], path[k]];
              if (yb <= ya || yb > top + 0.1) continue;
              const half = ua === ub ? 0.24 : 0.34;
              quad(trim, [...at(e, ub + half, yb), ...at(e, ua + half, ya), ...at(e, ua - half, ya), ...at(e, ub - half, yb)].slice(), [e.nx, 0, e.nz], c, [0, 0, 0, 1, 1, 1, 1, 0]);
            }
          }
        }
      }
      if (away < 210) {
        for (const e of edges) {
          bump(trim, e, -0.14, e.l + 0.14, top - (glassy ? 0.3 : 0.12), crown, 0.14, pale, -0.2, false);
          if (!e.faces) continue;
          if (!glassy) for (let f = shop ? 1 : 2; f < floors; f++) bump(trim, e, -0.1, e.l + 0.1, base + f * STOREY - 0.14, base + f * STOREY + 0.04, 0.1, pale, 0, false);
          else if (shop || h > 14) bump(trim, e, -0.1, e.l + 0.1, base + STOREY + 0.1, base + STOREY + 0.9, 0.35, GREY, 0, true);
        }
        if (shop) for (const e of edges) if (e.faces && e.l > 3) bump(trim, e, 0.1, e.l - 0.1, foot - 0.22, foot - 0.08, 1.15, pale); // canopy over the pavement
      }
      if (!glassy && away < 110) {
        // Soil and rain pipes in cast iron down the corners and between the bays.
        for (const e of edges) {
          if (!e.faces || e.l < 4) continue;
          for (const u of [0.35, e.l - 0.35, ...(e.l > 14 ? [e.l * 0.5 + 0.2, e.l * 0.5 - 0.02] : [])]) {
            bump(trim, e, u - 0.055, u + 0.055, shop ? foot + 0.1 : base, top - 0.2, 0.17, PIPE, 0.05);
            for (let y = (shop ? foot : base) + 1.7; y < top; y += STOREY) bump(trim, e, u - 0.1, u + 0.1, y, y + 0.07, 0.19, PIPE, 0);
          }
        }
        for (let k = rng.int(1, 4); k > 0; k--) {
          const e = rng.pick(edges);
          const u = rng.range(0.2, 0.8) * e.l;
          this.place('dish', e.a.x + e.tx * u - e.nx * 0.5, top, e.a.y + e.tz * u - e.nz * 0.5, rng.range(-0.3, 0.3) + Math.PI, s, rng.range(0.9, 1.3));
        }
      }
      if (flats && away < 95) {
        const cols = FACADES[style].balcony;
        for (const e of edges) {
          if (!e.faces || !e.bays) continue;
          const bw = e.l / e.bays;
          for (let k = 0; k < e.bays; k++) {
            // The painted bay k counts from the far end of the wall, because u runs backwards.
            const mid = e.l - (k + 0.5) * bw;
            const isBalcony = cols.includes((e.u + k) % 8);
            for (let f = shop ? 1 : 0; f < floors; f++) {
              const y = base + f * STOREY;
              if (isBalcony && f > 0) {
                const half = bw * 0.47;
                bump(trim, e, mid - half, mid + half, y - 0.12, y + 0.04, 1.15, pale);
                const row = (v0 + f - (shop ? 1 : 0)) % 8; // storey of the texture this bay shows
                const solid = (((e.u + k) % 8) + (7 - row) * 3) % 4 === 0;
                if (solid) {
                  bump(trim, e, mid - half, mid + half, y + 0.04, y + 0.95, 1.15, pale, 1.05, false);
                  bump(trim, e, mid - half, mid - half + 0.1, y + 0.04, y + 0.95, 1.15, pale);
                  bump(trim, e, mid + half - 0.1, mid + half, y + 0.04, y + 0.95, 1.15, pale);
                } else {
                  for (const r of [0.34, 0.62, 0.95]) bump(trim, e, mid - half, mid + half, y + r, y + r + 0.05, 1.13, RAIL, 1.08);
                }
              } else if (!isBalcony && away < 60 && rng() < 0.1) {
                bump(trim, e, mid + bw * 0.2, mid + bw * 0.2 + 0.85, y + 0.42, y + 1.0, 0.36, UNIT, 0.04);
              }
            }
          }
        }
      }

      const roof = bucket(key, 'roof');
      const o = roof.pos.length / 3;
      const deck = look.roof ? new THREE.Color(look.roof) : roofTone;
      for (const q of pts) {
        roof.pos.push(q.x, top, q.y);
        roof.nor.push(0, 1, 0);
        roof.uv.push(0, 0);
        roof.col.push(deck.r, deck.g, deck.b);
      }
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(pts, [])) roof.idx.push(o + i, o + k, o + j);
      const r = Math.sqrt(area / Math.PI);
      if (look.top) {
        // A narrower tower standing on this one.
        const [f2, style2, tint2, size] = look.top;
        const q = pts.map((v) => v.clone().sub(c).multiplyScalar(size).add(c));
        const t = [b[0], f2, style2, q[0].x * 10, q[0].y * 10];
        for (let k = 1; k < q.length; k++) t.push((q[k].x - q[k - 1].x) * 10, (q[k].y - q[k - 1].y) * 10);
        queue.push(Object.assign(t, { s, base: (b.base ?? 0) + floors, look: { tint: tint2 } }));
      }
      this.block(c.x, c.y, r * 1.12 + 1);
      if (area > 90 && inside(pts, c.x, c.y)) {
        const a = pts[1].clone().sub(pts[0]);
        const yaw = -Math.atan2(a.y, a.x);
        // Stair head and lift room, then the black water tanks every roof here has.
        this.place('block', c.x, top + 1.5, c.y, yaw, s, [Math.min(6, r * 0.8), 3, Math.min(4.6, r * 0.6)], { color: pale.clone().multiplyScalar(0.94) });
        if (glassy && area > 500) this.place('block', c.x + r * 0.35, top + 1, c.y - r * 0.2, yaw, s, [r * 0.5, 2, r * 0.3], { color: GREY.clone().multiplyScalar(0.8) });
        if (!glassy) {
          this.place('water_tank', c.x + r * 0.42, top, c.y + r * 0.2, yaw, s, 0.9);
          if (area > 260) this.place('water_tank', c.x - r * 0.4, top, c.y + r * 0.26, yaw, s, 1);
        }
        if (h > 40 && rng() < 0.5) this.place('beacon', c.x, top + 3.4, c.y, 0, s);
      }
      if (signs && glassy && h > 20 && away < 70 && area > 400 && rng() < 0.55) {
        const side = (c.x - p.x) * p.rx + (c.y - p.z) * p.rz;
        this.rooftopSigns.push({ x: c.x, y: crown - 0.8, z: c.y, w: Math.min(24, r * 1.7), row: rng.int(0, signs - 1), face: p.heading + Math.PI + (side < 0 ? 0.5 : -0.5) });
      }
    }
    let relief = 0;
    for (const g of groups.values()) {
      const { mat } = this;
      if (!g.idx.length) continue;
      const m = g.name === 'roof' ? mat.paint : g.name === 'shops' ? mat.shops : g.name === 'trim' ? mat.trim : mat.walls[g.name];
      if (g.name === 'trim') relief += g.idx.length / 3;
      this.chunk(toGeometry(g), m, g.key * 260, (g.key + 1) * 260, { cast: g.name !== 'roof' });
    }
    this.reliefTriangles = relief;
  }

  /** Footprint of a building given by its place beside the road, in the form footprints() takes. */
  plot(s, lat, w, d, floors, style, look) {
    const p = this.track.P.at(s, lat);
    const [fx, fz] = [Math.sin(p.heading), Math.cos(p.heading)];
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [p.x + (fx * u * w + p.rx * v * d) / 2, p.z + (fz * u * w + p.rz * v * d) / 2]);
    if (q.reduce((a, [x, z], i) => a + x * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * z, 0) < 0) q.reverse();
    const b = [0, floors, style, q[0][0] * 10, q[0][1] * 10];
    for (let k = 1; k < 4; k++) b.push((q[k][0] - q[k - 1][0]) * 10, (q[k][1] - q[k - 1][1]) * 10);
    return Object.assign(b, { s, look });
  }

  /** Simpler boxes for the buildings further out: [s, floors, style, x, z, w, d, degrees]. */
  distant(list) {
    for (const [ref, floors, style, x, z, w, d, deg] of list) {
      if (this.isBlocked(x, z, 4)) continue;
      const facade = floors > 6 && style < 2 ? (style ? 'cream' : 'plaster') : STYLES[style];
      this.tower({ x, z, yaw: (-deg * Math.PI) / 180, w, d, h: floors * 3.5, facade, s: this.track.sOf(ref) });
    }
  }

  // ------------------------------------------------------------ finishing up

  /** All rooftop signs share one atlas and one draw call. */
  #rooftopSigns(names) {
    if (!this.rooftopSigns.length) return;
    const rows = names.length;
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 128 * rows;
    const g = c.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    names.forEach((n, i) => {
      g.fillStyle = n.color;
      g.font = `700 92px ${n.bengali ? BENGALI_FONT : SIGN_FONT}`;
      g.fillText(n.text, 512, i * 128 + 66, 990);
    });
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const parts = new GeoBuilder();
    const frame = new GeoBuilder();
    for (const t of this.rooftopSigns) {
      const w = t.w;
      const h = w / 8;
      const q = new THREE.PlaneGeometry(w, h);
      const uv = q.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (t.row + 1 - uv.getY(i)) / rows);
      const m = new THREE.Matrix4().makeRotationY(t.face).setPosition(t.x, t.y + h / 2 + 1.6, t.z);
      parts.add(q, '#fff', m);
      frame.add(new THREE.BoxGeometry(w, 0.15, 0.15).translate(0, -h / 2 - 0.1, -0.1), '#555b60', m);
    }
    this.mesh(parts.build(), this.signMaterial(map, { side: THREE.DoubleSide, transparent: true }), { receive: false });
    this.mesh(frame.build(), this.mat.metal);
  }

  /** Call last: turns collected placements into meshes. */
  finish({ rooftopNames = [] } = {}) {
    this.#rooftopSigns(rooftopNames);
    this.inst.build();
    this.forest.build();

    const pos = new Float32Array(this.halos.length * 3);
    this.halos.forEach((v, i) => v.toArray(pos, i * 3));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.halo = new THREE.Points(
      g,
      new THREE.PointsMaterial({ map: this.tex.glow, color: 0xffc98a, size: 6.5, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    );
    this.halo.frustumCulled = false;
    this.scene.add(this.halo);
  }

  setTimeOfDay(t) {
    const { mat } = this;
    for (const m of mat.lightMapped) m.lightMapIntensity = t.lamps;
    for (const m of mat.windows) m.emissiveIntensity = t.windows;
    mat.glow.color.setScalar(t.glow);
    for (const m of mat.signs) m.color.setScalar(t.sign * m.userData.boost);
    this.halo.visible = t.halo > 0.02;
    this.halo.material.opacity = 0.75 * Math.min(1, t.halo);
    this.signalGain = t.halo > 0 ? 2.4 : 1.5;
    for (const g of this.looks) g(t);
  }

  update(time) {
    this.tex.waterNormal.offset.set(time * 0.012, time * 0.019);
    for (const f of this.animated) f(time);
    // Every junction runs the same cycle: 14 s green, 3 s amber, 9 s red.
    const c = time % 26;
    const phase = c < 14 ? 'sigG' : c < 17 ? 'sigA' : 'sigR';
    for (const k of ['sigR', 'sigA', 'sigG']) this.mat[k].color.copy(this.signalOn[k]).multiplyScalar(k === phase ? this.signalGain : 0.05);
  }
}
