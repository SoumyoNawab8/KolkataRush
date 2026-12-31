// The places everyone on Hill Cart Road knows: Margaret's Deck, Ghum station, Batasia Loop with its garden, and the
// arch at Darjeeling. All of it is built from simple shapes and painted canvases.

import * as THREE from 'three';
import { makeRng } from '../../core/rng.js';
import { SIT } from '../crowd.js';
import { GeoBuilder, sweep } from '../geometry.js';
import { checker, textPanel } from '../textures.js';
import { greenSign, stationBoard } from './textures.js';
import { facing, lot, tinRoof } from './town.js';
import { flagLine } from './props.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** A flat board with a painted face, in a lot's own metres. turn: which way it looks, 0 towards the road. */
function board(kit, matrix, map, w, h, x, y, z, turn = 0, boost = 0.85) {
  const m = kit.mesh(new THREE.PlaneGeometry(w, h), kit.signMaterial(map, { boost }));
  m.applyMatrix4(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z).premultiply(matrix));
  return m;
}

/** Arch over the road on two stone piers. lights: with a starting signal. Returns what works it. */
export function arch(kit, s, { title, note, bg = '#1f4f8f', ink = '#ffffff', lights = false, glow = false, ground }) {
  const { track } = kit;
  const g = kit.anchor(s, 0);
  const i = track.P.indexAt(s);
  const [R, L] = [ground.edge[0][i] + 0.9, ground.edge[1][i] + 0.9];
  const b = new GeoBuilder();
  const mid = (L - R) / 2; // local +x is the driver's left
  const W = L + R;
  for (const x of [L, -R]) {
    b.box(1.3, 1.2, 1.3, '#8a857a', x, -0.1, 0).box(1.05, 6.6, 1.05, bg, x, 3.6, 0).box(1.35, 0.3, 1.35, '#f0eee6', x, 6.95, 0);
    b.box(1.35, 0.24, 1.35, '#f0eee6', x, 0.6, 0);
    b.put(new THREE.ConeGeometry(0.95, 1.1, 4), '#c8962c', x, 7.65, 0, 0, Math.PI / 4);
  }
  b.box(W + 1, 1.9, 0.5, bg, mid, 7.1, 0);
  // Upswept eaves, as on the gates of the monasteries along this road.
  b.box(W + 2.4, 0.16, 1.5, '#8e2a24', mid, 8.15, 0).box(W + 1, 0.16, 1.05, '#c8962c', mid, 8.42, 0);
  for (const e of [-1, 1]) b.box(1.3, 0.16, 1.5, '#8e2a24', mid + e * (W / 2 + 1.7), 8.32, 0, 0, 0, e * 0.3);
  kit.mesh(b.build(), kit.mat.paint, { cast: true, parent: g });
  const face = kit.signMaterial(textPanel(2048, 256, { bg, border: ink, items: [{ text: title, y: note ? 0.4 : 0.52, size: 150, color: ink, max: 0.8 }, ...(note ? [{ text: note, y: 0.79, size: 62, color: ink, weight: 600 }] : [])] }), { boost: glow ? 1.5 : 0.9 });
  const p = kit.mesh(new THREE.PlaneGeometry(W - 0.6, 1.75), face, { parent: g });
  p.position.set(mid, 7.1, -0.27);
  p.rotation.y = Math.PI;
  const chequer = checker(28, 3);
  if (glow) {
    const lit = kit.signMaterial(chequer, { boost: 1.7 });
    for (const y of [5.8, 8.95]) {
      const c = kit.mesh(new THREE.PlaneGeometry(W - 0.6, 0.85), lit, { parent: g });
      c.position.set(mid, y, -0.3);
      c.rotation.y = Math.PI;
    }
    const bulbs = new GeoBuilder();
    for (let k = 0; k <= 34; k++) for (const y of [5.3, 9.45]) bulbs.put(new THREE.SphereGeometry(0.09, 6, 5), k % 2 ? '#ffd070' : '#fff4dc', mid - W / 2 + 0.4 + (k / 34) * (W - 0.8), y, -0.3);
    for (const x of [L, -R]) for (let y = 0.9; y < 6.8; y += 0.42) bulbs.put(new THREE.SphereGeometry(0.08, 6, 5), '#ffd070', x, y, -0.58);
    kit.mesh(bulbs.build(), kit.mat.glow, { parent: g, receive: false });
  }
  const line = kit.mesh(new THREE.PlaneGeometry(track.half * 2 - 0.8, 1.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: chequer, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }), { parent: g });
  line.position.y = 0.11;
  if (!lights) return () => {};
  const box = new GeoBuilder().box(4.6, 1.4, 0.4, '#15181d', mid, 5.35, -0.3);
  kit.mesh(box.build(), kit.mat.paint, { cast: true, parent: g });
  const lamps = ['#ff0c06', '#ffa200', '#0aff48'].map((color, k) => {
    const m = new THREE.MeshBasicMaterial({ color: 0x101010 });
    const l = kit.mesh(new THREE.CircleGeometry(0.5, 22), m, { parent: g, receive: false });
    l.position.set(mid + 1.4 - k * 1.4, 5.35, -0.52);
    l.rotation.y = Math.PI;
    return { m, on: new THREE.Color(color).multiplyScalar(1.25), off: new THREE.Color(color).multiplyScalar(0.06) };
  });
  return (n) => lamps.forEach((l, k) => l.m.color.copy(n === k + 1 ? l.on : l.off));
}

/** Green sign on two posts at the left of the road. */
export function placeSign(kit, ground, s, name, local, note, side = -1) {
  const i = kit.track.P.indexAt(s);
  const g = kit.anchor(s, side * (ground.edge[side > 0 ? 0 : 1][i] + 1.5));
  const b = new GeoBuilder();
  for (const x of [-1.4, 1.4]) b.bar([x, -2, 0], [x, 4.1, 0], 0.07, '#9ba1a4', 7);
  b.box(4, 1.8, 0.07, '#5d666c', 0, 3.3, 0);
  kit.mesh(b.build(), kit.mat.paint, { cast: true, parent: g });
  const p = kit.mesh(new THREE.PlaneGeometry(3.9, 1.68), kit.signMaterial(greenSign(name, local, note), { boost: 0.85 }), { parent: g });
  p.position.set(0, 3.3, -0.06);
  p.rotation.y = Math.PI - side * 0.12;
}

/** Wooden viewing deck on steel legs over the edge of the valley, with the tea lounge under a dark green roof. */
export function margaretsDeck(works, s) {
  const { kit, ground } = works;
  const { track } = kit;
  const i = track.P.indexAt(s);
  const at = facing(track, s, -(ground.edge[1][i] + 0.6));
  const b = lot(works, s, at);
  const [W, D] = [34, 13];
  const rng = makeRng(44);
  // Planks, laid towards the view.
  for (let x = -W / 2 + 0.2; x < W / 2; x += 0.4) b.box(0.37, 0.09, D, rng.pick(['#5d4231', '#4f382a', '#684b37', '#573d2d']), x, 0.12, -D / 2);
  b.box(W, 0.3, 0.3, '#3a2c22', 0, -0.1, -0.3);
  b.box(W, 0.4, 0.3, '#3a2c22', 0, -0.15, -D + 0.3);
  for (let x = -W / 2 + 1; x <= W / 2 - 0.9; x += (W - 2) / 6) {
    for (const z of [-0.6, -6.4, -12.4]) {
      b.box(0.24, 24, 0.24, '#39423f', x, -12, z);
      if (z < -1) {
        b.box(0.14, 9.2, 0.14, '#48534f', x, -4.4, z + 2.9, -0.72);
        b.box(0.18, 0.24, 6, '#39423f', x, -0.3, z + 3);
      }
    }
    b.box(0.16, 4.3, 0.16, '#39423f', x, 2.2, -6.2);
    b.box(0.16, 3.6, 0.16, '#39423f', x, 1.9, -0.5);
  }
  // Rail of slatted wood round the open side.
  const rail = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const turn = Math.atan2(-(z1 - z0), x1 - x0);
    const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    b.box(len, 0.08, 0.2, '#7d5436', mx, 1.22, mz, 0, turn);
    for (const y of [0.42, 0.68, 0.94]) b.box(len, 0.09, 0.04, '#6a462e', mx, y, mz, 0, turn);
    const n = Math.round(len / 1.7);
    for (let k = 0; k <= n; k++) b.box(0.1, 1.1, 0.1, '#4a3324', x0 + ((x1 - x0) * k) / n, 0.68, z0 + ((z1 - z0) * k) / n);
  };
  rail(-W / 2, -D + 0.1, W / 2, -D + 0.1);
  rail(-W / 2, -0.6, -W / 2, -D);
  rail(W / 2, -0.6, W / 2, -D);
  // The lounge: glass and timber under one long roof, open to the deck.
  tinRoof(b, W * 0.66, 7.2, 4.1, '#23452f', { rise: 1.7, over: 0.9, z: -3.4 });
  for (let k = 0; k < 8; k++) {
    const x = -W * 0.33 + 1.3 + k * 2.75;
    if (k === 3 || k === 4) continue;
    b.box(2.6, 0.9, 0.12, '#6b4a33', x, 0.6, -0.5);
    b.box(2.5, 2, 0.05, '#b8743a', x, 2.1, -0.52, 0, 0, 0, 'glow');
    b.box(2.6, 0.1, 0.14, '#ecdfc4', x, 3.1, -0.5);
    b.box(0.09, 2, 0.12, '#3a2c22', x, 2.1, -0.48);
  }
  // Slatted benches and iron tables along the view.
  for (let x = -W / 2 + 2; x < W / 2 - 1; x += 3.7) {
    b.box(1.1, 0.06, 0.8, '#2a2a2b', x, 0.95, -D + 2.3);
    b.box(0.08, 0.8, 0.08, '#2a2a2b', x, 0.55, -D + 2.3);
    for (const z of [-D + 1.3, -D + 3.3]) {
      for (const k of [-0.14, 0, 0.14]) b.box(1.3, 0.05, 0.11, '#b5713a', x, 0.62, z + k);
      for (const e of [-0.55, 0.55]) b.box(0.06, 0.45, 0.4, '#2a2a2b', x + e, 0.4, z);
    }
    if (rng() < 0.7) b.cyl(0.09, 0.07, 0.14, '#f3efe6', x + 0.2, 1.05, -D + 2.3);
  }
  board(kit, at, textPanel(1024, 200, { bg: '#2b1c12', border: '#d9b25c', items: [{ text: "MARGARET'S DECK", y: 0.42, size: 104, color: '#f0dca6' }, { text: 'TEA LOUNGE', y: 0.79, size: 50, color: '#d9b25c', weight: 600 }] }), 9.4, 1.84, 0, 5.5, 0.75, 0, 1);
  b.box(9.7, 2.1, 0.12, '#1d120b', 0, 5.5, 0.66);
  for (const x of [-4.2, 4.2]) b.box(0.14, 5.4, 0.14, '#39423f', x, 2.7, 0.66);
  // Banners on poles in the green and white of the estate.
  for (const x of [-W / 2 - 3, -W / 2 - 8, W / 2 + 3, W / 2 + 8]) {
    b.box(0.07, 5.4, 0.07, '#d9dcd8', x, 2.4, 0.2);
    b.box(0.85, 3.2, 0.03, '#1f6a3c', x + 0.48, 3.4, 0.2);
    b.box(0.6, 0.6, 0.05, '#f4f4ec', x + 0.48, 4.3, 0.2);
    b.box(0.6, 0.1, 0.05, '#f4f4ec', x + 0.48, 2.5, 0.2);
  }
  const { crowd } = kit;
  const p = V(0, 0, 0);
  const yaw = Math.atan2(at.elements[8], at.elements[10]);
  for (let k = 0; k < 9; k++) {
    p.set(rng.range(-W / 2 + 1, W / 2 - 1), 0.17, rng.range(-D + 4.4, -0.9)).applyMatrix4(at);
    if (k < 4) crowd.knot(p.x, p.y, p.z, s);
    else crowd.add(p.x, p.y, p.z, yaw + rng.range(-0.6, 0.6), s);
  }
  // Two and two over their tea.
  for (let x = -W / 2 + 2; x < W / 2 - 1; x += 3.7) for (const [z, turn] of [[-D + 1.3, 0], [-D + 3.3, Math.PI]]) for (const e of [-0.32, 0.32]) {
    if (rng() < 0.45) continue;
    p.set(x + e, 0.17, z).applyMatrix4(at);
    crowd.add(p.x, p.y, p.z, yaw + turn, s, { act: SIT, sit: 0.475 });
  }
  kit.halos.push(...[-8, 0, 8].map((x) => V(x, 3.9, 0.3).applyMatrix4(at)));
}

/** Ghum: the long low station under grey iron, its platform, and the yard where engines take water. */
export function ghumStation(works, s) {
  const { kit, ground } = works;
  const { track } = kit;
  const i = track.P.indexAt(s);
  const e = ground.edge[0][i];
  const at = facing(track, s, e + 0.2);
  const b = lot(works, s, at);
  const L = 52;
  b.box(L, 0.5, 4, '#b9b2a2', 0, 0.12, -2.2);
  b.box(L, 0.06, 0.4, '#e9e4d4', 0, 0.39, -0.45);
  // Building: cream below, wine-red woodwork above, windows under the eaves.
  b.box(L - 8, 3.3, 6, '#e8dfc6', 0, 1.9, -7.3);
  b.box(L - 7.9, 1.1, 6.1, '#7d2a26', 0, 0.9, -7.3);
  for (let x = -20; x <= 20; x += 4) {
    const door = x % 8 === 0;
    b.box(1.5, door ? 2.3 : 1.3, 0.1, '#f2efe6', x, door ? 1.6 : 2.1, -4.27);
    b.box(1.2, door ? 2.1 : 1.05, 0.12, door ? '#2f5f8c' : '#33424c', x, door ? 1.5 : 2.1, -4.26);
  }
  tinRoof(b, L - 6, 6.6, 3.6, '#a9adac', { rise: 1.7, over: 0.7, z: -7.3 });
  // Awning over the platform on iron columns.
  const slope = new THREE.PlaneGeometry(L - 6, 4.2).rotateX(-Math.PI / 2).rotateX(0.16);
  for (let k = 0; k < slope.attributes.uv.count; k++) slope.attributes.uv.setXY(k, slope.attributes.uv.getX(k) * 23, slope.attributes.uv.getY(k) * 1.4);
  b.put('tin', slope, '#a9adac', 0, 3.45, -2.3);
  for (let x = -22; x <= 22; x += 5.5) {
    b.box(0.13, 3.1, 0.13, '#7d2a26', x, 1.9, -0.8);
    b.box(0.08, 0.08, 1.4, '#7d2a26', x, 3, -1.4, 0.6);
  }
  b.box(L - 6, 0.3, 0.06, '#f2efe6', 0, 3.12, -0.28);
  // Dark red chimney, as in the pictures, and the water column.
  b.box(0.9, 2.6, 0.9, '#6d2019', 12, 5.9, -8.6);
  b.cyl(0.14, 0.18, 3.4, '#22262a', -L / 2 - 4, 1.8, -1.1);
  b.box(1.5, 0.16, 0.16, '#22262a', -L / 2 - 3.5, 3.5, -0.7, 0, 0.9);
  b.cyl(1.7, 1.7, 2, '#5a6064', -L / 2 - 6, 5, -4.6, 14);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.16, 5, 0.16, '#3a3f42', -L / 2 - 6 + x, 1.8, -4.6 + z);
  const map = stationBoard('GHUM', 'घुम   ঘুম', '7407 ft above sea level');
  for (const x of [-17, 14]) {
    board(kit, at, map, 4.6, 1.8, x, 2.15, -0.96 + 1.5);
    for (const e2 of [-2.1, 2.1]) b.box(0.12, 2.9, 0.12, '#17130c', x + e2, 1.5, 0.48);
  }
  const rng = makeRng(9);
  const p = V(0, 0, 0);
  for (let k = 0; k < 22; k++) {
    p.set(rng.range(-23, 23), 0.4, rng.range(-3.4, -0.9)).applyMatrix4(at);
    kit.crowd.add(p.x, p.y, p.z, track.P.at(s).heading + Math.PI / 2 + rng.range(-0.6, 0.6), s, { calm: k > 7 });
  }
  for (let k = 0; k < 7; k++) {
    const x = -20 + k * 6.4 + rng.range(-1.2, 1.2);
    for (const e of [-0.52, 0, 0.52]) {
      if (rng() < 0.5) continue;
      p.set(x + e, 0.4, -3.62).applyMatrix4(at);
      kit.crowd.add(p.x, p.y, p.z, Math.atan2(at.elements[8], at.elements[10]), s, { act: SIT, sit: 0.49 });
    }
    for (const y of [0.7, 0.85]) b.box(1.6, 0.06, 0.4, '#7a4a2c', x, y, -3.7 + (y - 0.7));
    b.box(1.5, 0.3, 0.3, '#5d5f60', x, 0.5, -3.7);
  }
}

/** Shed at the end of the line, where the rails come out from between two engines' worth of tin. */
export function engineShed(works, s) {
  const { kit, ground } = works;
  const i = kit.track.P.indexAt(s);
  const at = facing(kit.track, s, ground.edge[0][i] - 3.4);
  const b = lot(works, s, at);
  for (const z of [0.3, -4.6]) b.box(17, 4, 0.2, '#6f7d74', 0, 1.9, z);
  b.box(0.2, 4, 5, '#6f7d74', -8.4, 1.9, -2.1);
  tinRoof(b, 17, 5, 3.9, '#8d5a40', { rise: 1.5, over: 0.5, z: -2.1 });
}

/** The road's own bridge over itself, and the masonry it rests on. */
export function loopBridge(works, over, under) {
  const { kit, ground, mats } = works;
  const { P } = kit.track;
  const i = P.indexAt(over);
  const [R, L] = [ground.edge[0][i] + 0.6, ground.edge[1][i] + 0.4];
  const [from, to] = [over - 15, over + 15];
  const o = { from, to, vScale: 4, uScale: 4 };
  const deep = -1.5;
  const parts = [
    [[-L - 0.4, deep], [-L - 0.4, 0.95], [-L, 0.95], [-L, 0]],
    [[R, 0], [R, 0.95], [R + 0.4, 0.95], [R + 0.4, deep]],
    [[R + 0.4, deep], [-L - 0.4, deep]],
  ];
  for (const p of parts) kit.chunk(sweep(P, p, o), mats.stone, from, to, { cast: true });
  for (const e of [-1, 1]) {
    const s = over + e * 13.4;
    const p = P.at(s, (R - L) / 2);
    const g = new GeoBuilder().box(R + L + 0.8, 14, 4.4, '#ffffff', 0, -8.4, 0).build();
    const { uv } = g.attributes;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 4, uv.getY(k) * 3.5);
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(p.heading).setPosition(p.x, p.y, p.z));
    kit.chunk(g, mats.stone, from, to, { cast: true });
  }
  kit.covers.push([under - 9, under + 9]);
  // Height boards on both faces of the bridge.
  const map = textPanel(512, 128, { bg: '#f2c21c', border: '#17130c', items: [{ text: 'BATASIA LOOP  4.6 m', size: 62, color: '#17130c' }] });
  const back = kit.mesh(new THREE.PlaneGeometry(5, 1.2), kit.signMaterial(map, { boost: 0.85 }));
  const a = P.at(under - L - 1.4);
  back.position.set(a.x, P.at(over).y - 0.75, a.z);
  back.rotation.y = a.heading + Math.PI;
}

/** Batasia: hedges and flower beds in rings round the soldiers' memorial, on the hill inside the loop. */
export function ecoGarden(works, [x, z], marks) {
  const { kit, ground } = works;
  const rng = makeRng(1995);
  const s = (marks.loopIn + marks.loopOut) / 2 - 20;
  const top = ground.open(x, z) + 1.1;
  const high = (a, b) => ground.field(a, b);
  const base = new THREE.Matrix4().makeTranslation(x, top, z);
  const b = lot(works, s, base);
  // Round platform in three steps.
  for (const [r, y, c] of [[8.6, -0.5, '#cfc8b8'], [7.6, 0, '#e4ddcc'], [6.6, 0.4, '#efeadf']]) b.cyl(r, r + 0.1, y === -0.5 ? 9 : 0.5, c, 0, y === -0.5 ? -4.5 : y, 0, 40);
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2;
    if (k % 10 === 0) continue; // the four flights of steps
    b.box(0.14, 0.9, 0.14, '#f4f1ea', Math.sin(a) * 6.3, 1.1, Math.cos(a) * 6.3);
  }
  const ring = (r, y) => b.put('paint', new THREE.TorusGeometry(r, 0.06, 6, 60).rotateX(Math.PI / 2), '#f4f1ea', 0, y, 0);
  ring(6.3, 1.5);
  ring(6.3, 1.15);
  // The memorial: a tapering column of pale granite on a stepped plinth.
  b.box(3.4, 0.5, 3.4, '#a9a69e', 0, 0.9, 0).box(2.5, 0.9, 2.5, '#8f8c86', 0, 1.6, 0).box(2.1, 0.12, 2.1, '#c2beb4', 0, 2.1, 0);
  b.put('paint', new THREE.CylinderGeometry(0.42, 0.98, 9.4, 4).rotateY(Math.PI / 4), '#c6c3ba', 0, 6.85, 0);
  b.put('paint', new THREE.ConeGeometry(0.6, 1, 4).rotateY(Math.PI / 4), '#d5d2c9', 0, 12.05, 0);
  for (const [w, d] of [[1.5, 2.54], [2.54, 1.5]]) b.box(w, 0.6, d, '#2c2a28', 0, 1.6, 0);
  // A bronze soldier with bowed head and rifle reversed.
  const bz = '#4b3a26';
  for (const e of [-0.15, 0.15]) b.cyl(0.1, 0.13, 0.95, bz, e, 1.65, 3.1);
  b.box(0.9, 0.55, 0.9, '#b9b5aa', 0, 0.95, 3.1);
  b.cyl(0.24, 0.2, 0.8, bz, 0, 2.5, 3.1);
  b.put('paint', new THREE.SphereGeometry(0.15, 10, 8), bz, 0, 3.05, 3.2);
  b.cyl(0.24, 0.27, 0.07, bz, 0, 3.17, 3.2);
  b.box(0.06, 1.5, 0.08, '#2e2417', 0.32, 1.95, 3.4);
  // Flag pole.
  b.cyl(0.05, 0.08, 15, '#e8eaea', 5, 7.5, -3.4);
  for (const [k, c] of [[0, '#f08a24'], [1, '#f6f4ec'], [2, '#1f7a3a']]) b.box(2.6, 0.58, 0.03, c, 6.35, 14.4 - k * 0.58, -3.4);
  b.put('paint', new THREE.TorusGeometry(0.2, 0.03, 5, 16), '#1f3f8c', 6.35, 13.82, -3.38);

  // Beds: clipped hedges in rings with flowers between, a different colour in every quarter.
  const bloom = ['#d8324a', '#f2c21c', '#e86aa2', '#f4f1ea', '#e0641e', '#8a3aa8'];
  const M = new THREE.Color();
  const free = (a, c) => kit.track.clearance(a, c) > 6.4;
  for (const [r, kind] of [[10.2, 'hedge'], [11.8, 'bloom'], [13.1, 'bloom'], [14.6, 'hedge'], [17.6, 'hedge'], [18.9, 'bloom'], [20.2, 'bloom'], [21.6, 'hedge'], [24.2, 'bloom'], [25.4, 'hedge']]) {
    const n = Math.round((r * 6.283) / (kind === 'hedge' ? 0.72 : 0.62));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283;
      if (Math.abs(((a / 6.283) * 8) % 1 - 0.5) > 0.5 - 0.62 / r) continue; // paths between the beds
      const [px, pz] = [x + Math.sin(a) * r, z + Math.cos(a) * r];
      if (!free(px, pz)) continue;
      const c = kind === 'hedge' ? M.set('#8fd052').multiplyScalar(rng.range(1.3, 1.7)) : M.set(bloom[(Math.floor((a / 6.283) * 8) + Math.round(r)) % 6]).multiplyScalar(rng.range(1.9, 2.6));
      kit.place('hedge_ball', px, high(px, pz) + 0.05, pz, a, s, kind === 'hedge' ? 1 : rng.range(0.45, 0.62), { color: c.clone() });
    }
  }
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * 6.283 + 0.2;
    const [px, pz] = [x + Math.sin(a) * 16.1, z + Math.cos(a) * 16.1];
    if (free(px, pz)) kit.place('garden_lamp', px, high(px, pz), pz, a, s);
    const [qx, qz] = [x + Math.sin(a + 0.3) * 23, z + Math.cos(a + 0.3) * 23];
    if (free(qx, qz)) kit.place('date_palm', qx, high(qx, qz) - 0.2, qz, a, s, rng.range(0.32, 0.42));
    if (free(px, pz)) kit.halos.push(V(px, high(px, pz) + 3.1, pz));
  }
  // Visitors on the platform, some with a hand up for the train and the cars.
  for (let k = 0; k < 34; k++) {
    const a = rng() * 6.283;
    const r = rng.range(3.4, 5.9);
    kit.crowd.add(x + Math.sin(a) * r, top + 0.66, z + Math.cos(a) * r, a + rng.range(-0.5, 0.5), s, { calm: k % 3 > 0 });
  }
  // Prayer flags from the flag pole out to the rim.
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * 6.283;
    const [px, pz] = [x + Math.sin(a) * 26, z + Math.cos(a) * 26];
    if (!free(px, pz)) continue;
    const y = high(px, pz);
    kit.place('flag_post', px, y, pz, 0, s);
    flagLine(kit, V(x + Math.sin(a) * 0.5, top + 10.6, z + Math.cos(a) * 0.5), V(px, y + 6.4, pz), s, { sag: 1.6, wires: works });
  }
}

/** The halt at Batasia: a white hut on the hill side and a name board. */
export function batasiaHalt(works, s) {
  const { kit, ground } = works;
  const i = kit.track.P.indexAt(s);
  const at = facing(kit.track, s, ground.edge[0][i] + 0.3);
  const b = lot(works, s, at);
  b.box(15, 0.45, 3, '#c4bdac', 0, 0.12, -1.6);
  b.box(7.5, 3, 3.4, '#f1efe8', 0, 1.7, -4.4);
  b.box(7.6, 0.8, 3.5, '#2b6a9c', 0, 0.7, -4.4);
  for (const x of [-2.4, 0, 2.4]) b.box(1.2, 1.3, 0.1, '#33424c', x, 2, -2.67).box(1.4, 0.1, 0.14, '#2b6a9c', x, 2.72, -2.66);
  tinRoof(b, 7.8, 5.4, 3.2, '#2b6a9c', { rise: 1.3, over: 0.4, z: -3.6 });
  for (const x of [-3.4, 3.4]) b.box(0.12, 3, 0.12, '#f1efe8', x, 1.7, -1);
  board(kit, at, stationBoard('BATASIA LOOP', 'बतासिया   বাতাসিয়া', '7000 ft above sea level'), 5, 1.95, 0, 2.2, 0.1);
  for (const x of [-2.3, 2.3]) b.box(0.12, 3.1, 0.12, '#17130c', x, 1.5, 0.02);
}

/** Darjeeling station: three white storeys of the nineteen-thirties with a striped, curving canopy. */
export function darjeelingStation(works, s) {
  const { kit, ground } = works;
  const { track } = kit;
  const i = track.P.indexAt(s);
  const at = facing(track, s, ground.edge[0][i] + 0.2);
  const b = lot(works, s, at);
  b.box(44, 0.5, 4, '#b9b2a2', 0, 0.12, -2.2);
  b.box(30, 9, 7, '#f0eee7', 0, 4.8, -8);
  b.cyl(3.6, 3.6, 10.4, '#f0eee7', 15, 5.4, -8, 24);
  b.cyl(3.8, 3.8, 0.3, '#c4472a', 15, 10.7, -8, 24);
  for (const y of [3.3, 6.3, 9.3]) b.box(30.2, 0.22, 7.3, '#c4472a', 0, y, -8);
  for (const y of [4.7, 7.7]) {
    b.box(28, 1.4, 0.1, '#33444f', 0, y, -4.46);
    for (let x = -13; x <= 13; x += 2) b.box(0.12, 1.4, 0.16, '#f0eee7', x, y, -4.45);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 1.1 - 0.5;
      b.box(1.1, 1.4, 0.1, '#33444f', 15 + Math.sin(a) * 3.62, y, -8 + Math.cos(a) * 3.62, 0, a);
    }
  }
  for (let x = -12; x <= 12; x += 4) b.box(1.8, 2.4, 0.1, '#5a3a26', x, 1.6, -4.46);
  // Canopy in orange and white stripes.
  for (let k = 0; k < 44; k++) b.box(1, 0.16, 5, k % 2 ? '#f4f1ea' : '#d4562c', -21.5 + k, 3.55, -2.6, -0.06);
  for (let x = -20; x <= 20; x += 5) b.cyl(0.11, 0.13, 3.3, '#2b5a86', x, 1.9, -0.9);
  const map = stationBoard('DARJEELING', 'दार्जिलिंग   দার্জিলিং', '6812 ft above sea level');
  for (const x of [-13, 9]) {
    board(kit, at, map, 5.4, 2.1, x, 2.2, 0.2);
    for (const e of [-2.5, 2.5]) b.box(0.12, 3.2, 0.12, '#17130c', x + e, 1.6, 0.12);
  }
  const rng = makeRng(77);
  const p = V(0, 0, 0);
  for (let k = 0; k < 26; k++) {
    p.set(rng.range(-20, 20), 0.4, rng.range(-3.8, -0.8)).applyMatrix4(at);
    kit.crowd.add(p.x, p.y, p.z, track.P.at(s).heading + Math.PI / 2 + rng.range(-0.6, 0.6), s, { calm: k % 3 > 0 });
  }
}

/** A white church with a red spire on the hillside, and the clock tower: the skyline of the town. */
export function skyline(works, s, lat) {
  const { kit, ground } = works;
  const { P } = kit.track;
  const p = P.at(s, lat);
  const y = ground.height(s, lat) - 0.5;
  const b = lot(works, s, new THREE.Matrix4().makeRotationY(p.heading + 0.5).setPosition(p.x, y, p.z));
  b.box(9, 9, 18, '#e8e2d2', 0, 2.5, -10);
  tinRoof(b, 9, 18, 7, '#8c2f26', { rise: 4, across: true, z: -10 });
  b.box(5, 20, 5, '#ddd5c2', 0, 6, 1);
  for (const [w, d] of [[5.1, 2], [2, 5.1]]) b.box(w, 3, d, '#3a4650', 0, 12.6, 1);
  b.put('paint', new THREE.ConeGeometry(3.7, 9, 4).rotateY(Math.PI / 4), '#a5281e', 0, 20.4, 1);
  b.box(0.14, 1.8, 0.14, '#e8c84a', 0, 25.6, 1);
}

/** Lights and St Andrew's crosses where the rails cut across the road. Returns lamps to flash. */
export function levelCrossing(works, a, b) {
  const { kit, ground } = works;
  const map = textPanel(512, 160, { bg: '#f4f7fa', border: '#c3161c', items: [{ text: 'TRAIN CROSSING', size: 66, color: '#c3161c' }] });
  const lamps = [];
  for (const [s, side, turn] of [[a - 26, -1, Math.PI], [b + 26, 1, 0]]) {
    const i = kit.track.P.indexAt(s);
    const g = kit.anchor(s, side * (ground.edge[side > 0 ? 0 : 1][i] - 0.1));
    const q = new GeoBuilder().bar([0, -1, 0], [0, 4.2, 0], 0.08, '#d9dcde', 8);
    for (let y = 0; y < 4; y += 0.8) q.cyl(0.09, 0.09, 0.4, '#1b1b1b', 0, y + 0.4, 0, 8);
    for (const e of [-1, 1]) q.box(1.9, 0.24, 0.05, '#f4f7fa', 0, 3.9, 0, 0, 0, e * 0.6).box(0.6, 0.25, 0.06, '#c3161c', 0.55 * e, 3.9 + 0.36, 0, 0, 0, e * 0.6);
    q.box(1.3, 0.46, 0.16, '#15181d', 0, 2.75, 0);
    kit.mesh(q.build(), kit.mat.paint, { cast: true, parent: g });
    const sign = kit.mesh(new THREE.PlaneGeometry(1.7, 0.53), kit.signMaterial(map, { boost: 0.9 }), { parent: g });
    sign.position.set(0, 2.15, turn ? -0.1 : 0.1);
    sign.rotation.y = turn;
    for (const e of [-1, 1]) {
      const m = new THREE.MeshBasicMaterial({ color: 0x300000 });
      const l = kit.mesh(new THREE.CircleGeometry(0.19, 16), m, { parent: g, receive: false });
      l.position.set(0.38 * e, 2.75, turn ? -0.1 : 0.1);
      l.rotation.y = turn;
      lamps.push({ m, e });
    }
  }
  return (on, time) => {
    for (const { m, e } of lamps) m.color.setRGB(on && Math.sin(time * 7) * e > 0 ? 3 : 0.12, 0, 0);
  };
}
