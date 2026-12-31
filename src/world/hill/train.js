// The toy train: rails let into the edge of the road, a blue steam engine and a diesel with their carriages, the smoke
// and steam they leave, and the places where they swing across in front of the race.
//
// To the race each vehicle of a train is one more heavy thing on the road, like a lorry that will not give way.

import * as THREE from 'three';
import { makeRng } from '../../core/rng.js';
import { occupants } from '../../vehicle/occupants.js';
import { vault } from '../../vehicle/hillVehicles.js';
import { POOLS, folkMaterial, outfit, seat, together } from '../figure.js';
import { GeoBuilder, sweep } from '../geometry.js';
import { textPanel } from '../textures.js';
import { steamPuff } from './textures.js';

const GAUGE = 0.61;
const PUFFS = 130;
const BLUE = '#1c4f9c';
const NAVY = '#173a78';
const SPEED = 8.2; // m/s: thirty kilometres an hour is a fast train up here

/** Rails, sleepers and check rails from s0 to s1. */
export function layRails(kit, mat, ground, s0, s1) {
  const { P, half } = kit.track;
  const PIECE = 200;
  for (let from = s0; from < s1; from += PIECE) {
    const to = Math.min(s1, from + PIECE);
    const l = (i) => ground.railLat(P.s[i]);
    // Lifted a little over the crown of the road where they cross it.
    const lift = (i) => 0.075 * Math.max(0, 1 - Math.abs(l(i)) / half);
    for (const e of [-GAUGE / 2, GAUGE / 2]) {
      kit.chunk(sweep(P, (i) => [[l(i) + e - 0.035, 0.0 + lift(i)], [l(i) + e - 0.03, 0.05 + lift(i)], [l(i) + e + 0.03, 0.05 + lift(i)], [l(i) + e + 0.035, 0.0 + lift(i)]], { from, to }), mat.steel, from, to);
      // The dark groove kept free for the flanges.
      const inner = e > 0 ? e - 0.09 : e + 0.09;
      kit.chunk(sweep(P, (i) => [[l(i) + inner - 0.05, 0.022 + lift(i)], [l(i) + inner + 0.05, 0.022 + lift(i)]], { from, to }), mat.groove, from, to);
    }
  }
  for (let s = s0 + 0.4; s < s1; s += 0.95) {
    const l = ground.railLat(s);
    if (Math.abs(l) < half + 0.5) continue; // let into the asphalt on the crossings
    kit.inst.add('sleeper', kit.matrix(s, l), s);
  }
}

function wheels(b, zs, r = 0.24) {
  for (const z of zs) for (const e of [-1, 1]) b.cyl(r, r, 0.07, '#26282b', e * 0.34, r + 0.04, z, 14, 0, 0, Math.PI / 2);
}


const dress = makeRng(1948);
const TRAVEL = [...new Set(POOLS.hills)];

/** Somebody aboard, seen from the waist up. y: where they come into view. */
function bust(folk, x, y, z, { k = 1, kind = dress.pick(TRAVEL), ...o } = {}) {
  folk.push(seat({ kind, wear: outfit(kind, dress), at: [x, y - 0.12 * k, z], size: k, upper: true, own: dress(), look: Math.sign(x) * dress.range(0, 0.9), ...o }));
}

/** A pair of spoked wheels on their axle, turning about the middle, with crank pins a quarter turn apart. */
function wheelset(r, crank) {
  const b = new GeoBuilder();
  for (const e of [-1, 1]) {
    b.put(new THREE.TorusGeometry(r - 0.035, 0.035, 6, 22), '#8d9296', e * 0.34, 0, 0, 0, Math.PI / 2);
    b.put(new THREE.TorusGeometry(r - 0.075, 0.02, 5, 20), '#b3201c', e * 0.36, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 9; i++) b.box(0.035, r * 0.82, 0.035, '#b3201c', e * 0.34, 0.42 * r * Math.cos(i * 0.698), 0.42 * r * Math.sin(i * 0.698), i * 0.698);
    b.cyl(0.07, 0.07, 0.12, '#23262b', e * 0.37, 0, 0, 10, 0, 0, Math.PI / 2);
    if (!crank) continue;
    const a = e > 0 ? 0 : Math.PI / 2;
    // The heavy side of the wheel, opposite the crank.
    b.box(0.045, 0.16, 0.34, '#b3201c', e * 0.35, -Math.cos(a) * r * 0.6, -Math.sin(a) * r * 0.6, a);
    b.cyl(0.035, 0.035, 0.26, '#c8cdd1', e * 0.52, Math.cos(a) * crank, Math.sin(a) * crank, 8, 0, 0, Math.PI / 2);
  }
  b.cyl(0.04, 0.04, 0.68, '#23262b', 0, 0, 0, 8, 0, 0, Math.PI / 2);
  return b.build();
}

/** B-class saddle tank engine, five and a half metres long, front towards +z. */
function steamEngine() {
  const b = new GeoBuilder();
  const glow = new GeoBuilder();
  const folk = [];
  b.box(1.35, 0.16, 5.1, '#23262b', 0, 0.78, 0);
  b.cyl(0.46, 0.46, 3.2, '#17191c', 0, 1.42, 0.75, 18, Math.PI / 2);
  // Saddle tank, the coal bunker over the boiler and the smokebox with its door.
  b.cyl(0.66, 0.66, 1.9, BLUE, 0, 1.46, 0.55, 20, Math.PI / 2);
  b.box(1.36, 0.6, 1.9, BLUE, 0, 1.2, 0.55);
  for (const z of [-0.36, 1.46]) b.put(new THREE.TorusGeometry(0.67, 0.025, 6, 26), '#d8b04a', 0, 1.46, z);
  b.cyl(0.5, 0.5, 0.5, '#111214', 0, 1.42, 2.3, 18, Math.PI / 2).cyl(0.42, 0.42, 0.06, '#2a2d31', 0, 1.42, 2.58, 18, Math.PI / 2);
  b.cyl(0.05, 0.05, 0.1, '#c9a545', 0, 1.42, 2.64, 8, Math.PI / 2);
  b.cyl(0.13, 0.15, 0.95, '#121315', 0, 2.25, 2.28, 14).cyl(0.2, 0.14, 0.14, '#c9a545', 0, 2.75, 2.28, 14);
  b.cyl(0.2, 0.24, 0.4, '#c9a545', 0, 2.2, 0.9, 14).put(new THREE.SphereGeometry(0.2, 12, 8), '#c9a545', 0, 2.4, 0.9);
  b.cyl(0.05, 0.05, 0.36, '#c9a545', 0.2, 2.2, -0.4, 8);
  // Cab with open sides.
  b.box(1.56, 1, 1.5, BLUE, 0, 1.35, -1.55);
  for (const e of [-1, 1]) for (const z of [-0.85, -2.25]) b.box(0.07, 1, 0.07, NAVY, e * 0.74, 2.3, z);
  b.box(1.5, 0.95, 0.06, BLUE, 0, 2.25, -0.84);
  for (const e of [-0.4, 0.4]) b.cyl(0.16, 0.16, 0.08, '#d8b04a', e, 2.35, -0.83, 14, Math.PI / 2);
  const hood = vault(1.15, 1.85, 0.78);
  b.add(hood, '#22262c', new THREE.Matrix4().makeTranslation(0, 1.95, -1.55));
  b.box(1.64, 0.07, 1.85, '#22262c', 0, 2.78, -1.55);
  b.box(1.3, 0.7, 0.5, '#15161a', 0, 1.5, -2.5);
  for (let i = 0; i < 30; i++) b.put(new THREE.IcosahedronGeometry(0.1 + (i % 3) * 0.02, 0), i % 4 ? '#0c0d0f' : '#1d2024', -0.5 + (i % 6) * 0.2, 1.86 + 0.05 * (i % 2), -2.68 + Math.floor(i / 6) * 0.09, i, i * 2, 0);
  // Buffer beams, cow catcher, cylinders, rods.
  for (const z of [2.62, -2.72]) b.box(1.5, 0.3, 0.12, '#b3201c', 0, 0.74, z);
  for (let i = -3; i <= 3; i++) b.bar([i * 0.17, 0.6, 2.66], [i * 0.21, 0.12, 2.98], 0.025, '#b3201c', 5);
  for (const e of [-1, 1]) {
    b.cyl(0.18, 0.18, 0.62, NAVY, e * 0.72, 0.62, 1.85, 14, Math.PI / 2);
    // Slide bars, valve chest, sand pipe, injector and steps.
    for (const y of [0.55, 0.69]) b.box(0.05, 0.03, 0.62, '#b7bcc1', e * 0.72, y, 1.24);
    b.box(0.26, 0.2, 0.56, NAVY, e * 0.66, 0.86, 1.85).cyl(0.19, 0.19, 0.03, '#c9a545', e * 0.72, 0.62, 2.17, 14, Math.PI / 2);
    b.bar([e * 0.62, 1.05, 1.2], [e * 0.44, 0.12, 1.12], 0.018, '#6b7176').bar([e * 0.64, 1.02, -0.7], [e * 0.64, 0.98, 0.9], 0.022, '#b4693a').bar([e * 0.64, 0.98, 0.9], [e * 0.44, 1.2, 1.4], 0.022, '#b4693a');
    for (const y of [0.3, 0.56]) b.box(0.3, 0.03, 0.26, '#30343a', e * 0.76, y, -1.6);
    b.box(0.03, 0.5, 0.03, '#30343a', e * 0.88, 0.5, -1.48).box(0.03, 0.5, 0.03, '#30343a', e * 0.88, 0.5, -1.72);
    b.bar([e * 0.8, 0.95, -0.82], [e * 0.8, 1.95, -0.82], 0.016, '#d8b04a').bar([e * 0.8, 0.95, -2.3], [e * 0.8, 1.95, -2.3], 0.016, '#d8b04a');
    b.bar([e * 0.7, 1.5, -0.4], [e * 0.7, 1.5, 1.5], 0.014, '#d8b04a');
    // Name and number plates, lining, rivets.
    b.box(0.015, 0.16, 0.74, '#7a1414', e * 0.688, 1.27, 0.55).box(0.02, 0.05, 0.6, '#e8c45a', e * 0.692, 1.27, 0.55);
    b.box(0.012, 0.52, 0.9, '#d8b04a', e * 0.782, 1.35, -1.55).box(0.016, 0.47, 0.85, BLUE, e * 0.782, 1.35, -1.55).cyl(0.13, 0.13, 0.02, '#c9a545', e * 0.79, 1.35, -1.55, 16, 0, 0, Math.PI / 2);
    for (let i = 0; i < 15; i++) b.box(0.014, 0.018, 0.018, '#3a6cb8', e * 0.683, 0.96, -0.34 + i * 0.127);
    for (let i = 0; i < 11; i++) for (const z of [-0.3, 1.4]) b.put(new THREE.OctahedronGeometry(0.014, 0), '#3a6cb8', e * 0.668 * Math.sin(0.35 + i * 0.12), 1.46 + 0.668 * Math.cos(0.35 + i * 0.12), z);
    for (const z of [2.7, -2.8]) b.cyl(0.05, 0.05, 0.16, '#8d9296', e * 0.55, 0.74, z, 8, Math.PI / 2).cyl(0.12, 0.12, 0.03, '#a9afb3', e * 0.55, 0.74, z * 1.03, 14, Math.PI / 2);
    b.box(0.5, 0.07, 1.4, '#4a3a2c', e * 0.62, 0.86, 2.0);
  }
  // Smokebox door with its hinges and dart, boiler bands, whistle, coupling and hose.
  for (const y of [1.28, 1.56]) b.box(0.5, 0.035, 0.03, '#3a3e43', 0.1, y, 2.625);
  b.bar([-0.1, 1.42, 2.7], [0.1, 1.42, 2.7], 0.014, '#d5dade').put(new THREE.TorusGeometry(0.43, 0.02, 5, 26), '#4a4f55', 0, 1.42, 2.6);
  b.cyl(0.02, 0.02, 0.24, '#c9a545', -0.2, 2.22, -0.55, 7).cyl(0.04, 0.03, 0.1, '#c9a545', -0.2, 2.38, -0.55, 8);
  for (const z of [2.95, -3.02]) b.put(new THREE.TorusGeometry(0.07, 0.018, 5, 10), '#5a5f64', 0, 0.68, z, 0, Math.PI / 2);
  b.bar([0.2, 0.74, 2.7], [0.24, 0.36, 2.86], 0.025, '#111214', 6);
  // Driver and fireman, and the two men who ride in front and drop sand on the wet rails.
  bust(folk, -0.42, 1.8, -1.35, { kind: 'man_jacket', hands: [[0.2, 0.3, 0.42], [-0.25, 0.25, 0.35]], look: -0.3 });
  bust(folk, 0.44, 1.8, -1.7, { kind: 'man_shirt', lean: 0.2, look: 0.5 });
  for (const e of [-1, 1]) {
    bust(folk, e * 0.6, 1.31, 2.5, { k: 0.95, kind: e > 0 ? 'man_jacket' : 'man_topi', upper: false, lean: 0.25, look: e * 0.3, hands: [[0.12, 0.05, 0.5], [-0.12, 0.05, 0.5]], feet: [[0.1, -0.42, 0.34], [-0.1, -0.42, 0.34]] });
    b.box(0.2, 0.15, 0.4, '#4a4438', e * 0.6, 1.12, 2.6);
  }
  b.cyl(0.17, 0.17, 0.16, '#1b1d20', 0, 1.98, 2.6, 14, Math.PI / 2);
  glow.put(new THREE.CircleGeometry(0.14, 16), '#fff0c4', 0, 1.98, 2.69);
  glow.box(0.7, 0.3, 0.02, '#ff8a2a', 0, 1.25, -0.8);
  return { body: b, glow, folk, length: 5.6, chimney: [0, 2.85, 2.28], drains: [0.8, 0.45, 1.9], lamp: [0, 1.98, 2.75], drive: { r: 0.36, y: 0.4, zs: [-0.9, 0.75], crank: 0.17, cross: [0.62, 1.55] } };
}

/** NDM6 diesel in bright blue with a white swoosh. */
function diesel() {
  const b = new GeoBuilder();
  const glow = new GeoBuilder();
  const folk = [];
  wheels(b, [-1.75, -1.05, 1.05, 1.75], 0.28);
  b.box(1.5, 0.2, 5.7, '#23262b', 0, 0.76, 0);
  b.box(1.34, 1.05, 2, '#1f63bd', 0, 1.38, 1.75).box(1.34, 1.05, 2, '#1f63bd', 0, 1.38, -1.75);
  b.box(1.64, 1.95, 1.6, '#1f63bd', 0, 1.82, 0).box(1.76, 0.12, 1.9, '#e8ebee', 0, 2.84, 0);
  for (const z of [0.81, -0.81]) b.box(1.4, 0.55, 0.04, '#1a262e', 0, 2.4, z);
  for (const e of [-1, 1]) {
    b.box(0.04, 0.55, 1.1, '#1a262e', e * 0.82, 2.4, 0);
    b.box(0.03, 0.16, 5.4, '#f2f4f6', e * 0.69, 1.2, 0).box(0.03, 0.12, 1.7, '#f2f4f6', e * 0.83, 1.55, 0, 0.12);
    for (let i = 0; i < 6; i++) b.box(0.03, 0.5, 0.06, '#163f78', e * 0.68, 1.55, 1.2 + i * 0.2);
  }
  // Grilles, handrails, steps, exhaust, horns, wipers, the bogies' side frames and the driver.
  for (const d of [-1, 1]) {
    for (let i = 0; i < 9; i++) b.box(0.94, 0.035, 0.03, '#123a70', 0, 1.02 + i * 0.09, d * 2.765);
    b.bar([-0.64, 1.98, d * 2.7], [0.64, 1.98, d * 2.7], 0.016, '#e8ebee').box(1.1, 0.02, 0.9, '#174c94', 0, 1.915, d * 1.7).cyl(0.26, 0.26, 0.04, '#2b3036', 0, 1.93, d * 2.1, 16);
    b.bar([-0.5, 2.18, d * 0.85], [-0.2, 2.5, d * 0.85], 0.01, '#0b0c0d').box(0.7, 0.16, 0.02, '#f2f4f6', 0, 0.98, d * 2.785);
    for (const e of [-1, 1]) {
      b.box(0.08, 0.16, 1.1, '#2f3439', e * 0.6, 0.34, d * 1.4).cyl(0.08, 0.08, 0.06, '#565c62', e * 0.65, 0.33, d * 1.05, 10, 0, 0, Math.PI / 2).cyl(0.08, 0.08, 0.06, '#565c62', e * 0.65, 0.33, d * 1.75, 10, 0, 0, Math.PI / 2);
      b.bar([e * 0.7, 0.9, d * 0.95], [e * 0.7, 1.9, d * 0.95], 0.014, '#e8ebee').bar([e * 0.7, 1.95, d * 0.95], [e * 0.7, 1.95, d * 2.7], 0.014, '#e8ebee').box(0.24, 0.03, 0.4, '#30343a', e * 0.74, 0.42, d * 0.6);
      b.cyl(0.05, 0.05, 0.12, '#8d9296', e * 0.5, 0.74, d * 2.96, 8, Math.PI / 2).cyl(0.11, 0.11, 0.03, '#a9afb3', e * 0.5, 0.74, d * 3.02, 14, Math.PI / 2);
      for (let i = 0; i < 6; i++) b.box(0.3, 0.02, 0.05, i % 2 ? '#17130c' : '#f2c21c', e * 0.6, 0.62 + (i % 3) * 0.08, d * 2.93, 0, 0, 0.6 * e);
    }
  }
  b.cyl(0.03, 0.06, 0.26, '#c9a545', -0.35, 2.95, 0.7, 8, Math.PI / 2).cyl(0.03, 0.06, 0.2, '#c9a545', -0.2, 2.95, 0.72, 8, Math.PI / 2);
  // The panes are found on a copy as it stands so far: build() empties the builder.
  const shell = b.build();
  b.list.push(shell.clone());
  folk.push(...occupants(shell, { front: [[-0.3, 2.44]], flank: [[0.1, 2.44, true]], pool: ['man_shirt', 'man_jacket'], rng: dress }));
  for (const z of [2.86, -2.86]) b.box(1.55, 0.36, 0.12, '#c3201c', 0, 0.74, z).box(0.2, 0.2, 0.3, '#1b1d20', 0, 0.74, z * 1.05);
  b.cyl(0.07, 0.07, 0.3, '#1b1d20', 0.3, 2.05, 1.5, 8);
  for (const z of [2.77, -2.77]) glow.put(new THREE.CircleGeometry(0.15, 16), '#fff0c4', 0, 1.62, z, 0, z < 0 ? Math.PI : 0);
  return { body: b, glow, folk, length: 6.1, chimney: [0.3, 2.25, 1.5], drains: null, lamp: [0, 1.62, 2.85] };
}

/** Passenger carriage in the blue of the line, seven and a half metres. */
function carriage() {
  const b = new GeoBuilder();
  const glow = new GeoBuilder();
  const folk = [];
  const L = 7.3;
  wheels(b, [-2.6, -1.9, 1.9, 2.6], 0.22);
  b.box(1.45, 0.16, L, '#23262b', 0, 0.62, 0);
  b.box(1.86, 0.92, L - 0.5, NAVY, 0, 1.15, 0);
  b.box(1.86, 0.3, L - 0.5, NAVY, 0, 2.52, 0);
  for (const e of [-1, 1]) {
    for (const y of [0.98, 1.56, 2.4]) b.box(0.02, 0.035, L - 0.52, '#eef1f4', e * 0.935, y, 0);
    for (let i = 0; i <= 7; i++) b.box(0.05, 0.85, 0.12, NAVY, e * 0.905, 2, -3.36 + i * 0.96);
    b.box(0.02, 0.32, 1.9, '#f2c21c', e * 0.94, 1.27, 0);
    for (const z of [-L / 2 + 0.12, L / 2 - 0.12]) b.bar([e * 0.86, 0.7, z], [e * 0.86, 2.3, z], 0.025, '#eac52a', 6);
  }
  for (const z of [-3.38, 3.38]) b.box(1.8, 0.85, 0.06, NAVY, 0, 2, z);
  // The inside, seen through the panes: seats, luggage and people, with the ceiling lamps over them.
  b.box(0.9, 0.86, L - 0.9, '#6a5a44', 0, 1.98, 0).box(1.76, 0.04, L - 0.7, '#574a38', 0, 1.6, 0);
  glow.box(1.5, 0.03, L - 1.4, '#ffe2ad', 0, 2.38, 0);
  for (const e of [-1, 1]) for (let i = 0; i < 7; i++) {
    const z = -2.88 + i * 0.96;
    b.box(0.34, 0.5, 0.07, '#7a2a26', e * 0.66, 1.82, z - 0.3);
    const n = (i * 5 + (e > 0 ? 3 : 0)) % 11;
    if (n < 8) bust(folk, e * 0.66, 1.56, z - 0.04, { k: 0.95 });
    // A few lean out to see the smoke, some with a telephone.
    if (n === 9) {
      bust(folk, e * 0.8, 1.7, z, { k: 0.95, yaw: e * 0.9, look: e * 0.4, hands: [[0.08, 0.48, 0.42], [-0.12, 0.2, 0.3]] });
      b.box(0.02, 0.14, 0.07, '#101113', e * 1.24, 2.02, z + 0.2);
    }
    b.box(0.03, 0.06, 0.86, '#c9cdd0', e * 0.935, 2.3, z).box(0.012, 0.4, 0.09, '#e9dcc0', e * 0.9, 2.12, z + 0.36);
  }
  const roof = vault(1.34, L - 0.1, 0.8);
  b.add(roof, '#4a4f55', new THREE.Matrix4().makeTranslation(0, 1.8, 0));
  b.box(1.9, 0.1, L - 0.2, '#4a4f55', 0, 2.7, 0);
  for (const z of [-2, 0, 2]) b.cyl(0.12, 0.14, 0.14, '#6a7076', 0, 3.18, z, 10).cyl(0.18, 0.18, 0.03, '#7c8288', 0, 3.27, z, 10);
  for (let z = -3.4; z < 3.5; z += 0.68) b.put(new THREE.TorusGeometry(1.345, 0.012, 4, 14, 1.56), '#5a6066', 0, 1.8, z, 0, 0, Math.PI / 2 - 0.78);
  for (const e of [-1, 1]) {
    b.box(0.05, 0.05, L - 0.1, '#2d3136', e * 0.965, 2.74, 0);
    // Bogie frames with springs, foot boards, truss rods, doors, grab rails and number panels.
    for (const z of [-2.25, 2.25]) {
      b.box(0.07, 0.13, 1.15, '#2f3439', e * 0.5, 0.33, z);
      for (const d of [-0.35, 0.35]) b.box(0.1, 0.14, 0.16, '#565c62', e * 0.53, 0.28, z + d);
      for (let i = 0; i < 3; i++) b.box(0.06, 0.02, 0.4 - i * 0.1, '#6b7176', e * 0.54, 0.42 + i * 0.025, z);
    }
    b.box(0.2, 0.03, L - 0.7, '#4a3a2c', e * 0.92, 0.5, 0).bar([e * 0.6, 0.56, -1.5], [e * 0.6, 0.32, 0], 0.014, '#30343a').bar([e * 0.6, 0.32, 0], [e * 0.6, 0.56, 1.5], 0.014, '#30343a');
    for (const z of [-3.0, 3.0]) b.box(0.012, 0.86, 0.02, '#0f2852', e * 0.936, 1.14, z).box(0.03, 0.03, 0.1, '#d5dade', e * 0.945, 1.36, z * 0.95).box(0.012, 0.16, 0.42, '#f2f4f6', e * 0.94, 1.76, z * 0.78);
    for (let i = 0; i < 24; i++) b.box(0.01, 0.014, 0.014, '#2d569a', e * 0.934, 0.76, -3.3 + i * 0.287);
  }
  // End walls: door, lamp, coupling, chains and hose.
  for (const z of [-1, 1]) {
    b.box(0.56, 1.5, 0.03, '#0f2852', 0, 1.55, z * 3.42).box(0.3, 0.4, 0.035, '#9fb2ba', 0, 2, z * 3.425).cyl(0.06, 0.06, 0.08, '#8a1512', 0.62, 2.3, z * 3.45, 10, Math.PI / 2);
    b.box(1.5, 0.05, 0.36, '#30343a', 0, 0.72, z * (L / 2 - 0.05)).box(0.12, 0.12, 0.34, '#4a4f55', 0, 0.58, z * (L / 2 + 0.05));
    for (const e of [-0.3, 0.3]) b.bar([e, 0.6, z * (L / 2)], [e * 0.6, 0.48, z * (L / 2 + 0.22)], 0.018, '#5a5f64', 5);
  }
  const pane = new THREE.PlaneGeometry(L - 0.9, 0.78);
  return { body: b, glow, folk, length: L + 0.35, panes: new GeoBuilder().put(pane, '#ffffff', 0.93, 2, 0, 0, Math.PI / 2).put(pane, '#ffffff', -0.93, 2, 0, 0, -Math.PI / 2) };
}

export class ToyTrains {
  /** plan: { crossings: [[from, to]...], station, loop, first, last } in metres along the road. */
  constructor(kit, mat, ground, plan) {
    this.kit = kit;
    this.track = kit.track;
    this.ground = ground;
    this.plan = plan;
    this.rng = makeRng(1881);
    const coach = carriage();
    const board = kit.signMaterial(textPanel(512, 96, { bg: '#f2c21c', items: [{ text: 'DARJEELING HIMALAYAN RLY', size: 50, color: '#17130c' }] }), { boost: 0.8 });
    const paint = mat.livery;
    const make = (design) => {
      const g = new THREE.Group();
      const parts = design.parts || (design.parts = [design.body.build(), design.glow.build()]);
      const body = new THREE.Mesh(parts[0], paint);
      body.castShadow = body.receiveShadow = true;
      const lit = new THREE.Mesh(parts[1], kit.mat.glow);
      g.add(body, lit);
      const crew = new THREE.Mesh((design.people ??= together(design.folk)), folkMaterial());
      crew.castShadow = true;
      g.add(crew);
      if (design.panes) g.add(new THREE.Mesh((design.glass ??= design.panes.build()), mat.glass));
      const under = new THREE.Mesh(new THREE.PlaneGeometry(2.7, design.length * 1.06).rotateX(-Math.PI / 2), kit.mat.contact);
      under.position.y = 0.02;
      under.renderOrder = 1;
      g.add(under);
      if (design.lamp) {
        // The headlamp shows through mist and darkness long before the engine does.
        const halo = (g.userData.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: kit.tex.glow, color: 0xffdca0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
        halo.position.set(...design.lamp);
        halo.scale.setScalar(2.6);
        g.add(halo);
      }
      if (design.drive) g.userData.drive = this.#gear(g, design.drive, paint);
      if (design === coach) for (const e of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.3), board);
        p.position.set(e * 0.952, 1.27, 0);
        p.rotation.y = (e * Math.PI) / 2;
        g.add(p);
      }
      kit.scene.add(g);
      return g;
    };
    const train = (engine, coaches) => {
      const cars = [engine, ...Array(coaches).fill(coach)].map((d) => ({
        root: make(d), type: { mass: 60000, length: d.length, width: 2, train: true }, s: 0, lat: 9, speed: 0, way: 1, vLat: 0, yaw: 0, hit: 0, passed: true, wreck: 0, spin: 0, dent: [0, 0, 0, 0], lane: -1,
        at: { x: 0, z: 0, heading: 0, length: d.length, width: 1.9, y0: 0.3, y1: 2.9 },
      }));
      let back = 0;
      for (const [i, c] of cars.entries()) {
        c.back = back;
        back += c.type.length / 2 + (cars[i + 1]?.type.length || 0) / 2;
      }
      return { engine, cars, head: 0, way: 1, speed: 0, go: false, puff: 0, whistled: false };
    };
    this.steam = train(steamEngine(), 3);
    this.diesel = train(diesel(), 3);
    this.trains = [this.steam, this.diesel];
    this.cars = this.trains.flatMap((t) => t.cars); // in the form the traffic uses for its own vehicles
    this.lamps = []; // of the crossings: functions (on, time)
    this.#smoke();
    this.events = [];
    this.pose = {};
    this.reset(0);
  }

  /** Wheels that turn, coupling rods that go round with them, and the rods from the pistons. */
  #gear(root, { r, y, zs, crank, cross }, paint) {
    const add = (g) => {
      const m = new THREE.Mesh(g, paint);
      m.castShadow = true;
      root.add(m);
      return m;
    };
    const sets = zs.map((z) => {
      const m = add(wheelset(r, crank));
      m.position.set(0, y, z);
      return m;
    });
    const mid = (zs[0] + zs[1]) / 2;
    const span = zs[1] - zs[0];
    const rod = new GeoBuilder().box(0.04, 0.075, span + 0.16, '#c4cace', 0, 0, 0);
    for (const e of [-1, 1]) rod.cyl(0.065, 0.065, 0.06, '#dfe3e6', 0, 0, (e * span) / 2, 12, 0, 0, Math.PI / 2);
    const side = rod.build();
    const drive = new GeoBuilder().box(0.035, 0.07, 1, '#c4cace', 0, 0, 0.5).build();
    const rods = [1, -1].map((e) => ({ e, a: e > 0 ? 0 : Math.PI / 2, side: add(side), drive: add(drive), piston: add(new GeoBuilder().cyl(0.025, 0.025, 0.7, '#e3e7ea', 0, 0, 0.35, 8, Math.PI / 2).box(0.1, 0.13, 0.14, '#8d9499', 0, 0, 0).build()) }));
    return (turn) => {
      for (const m of sets) m.rotation.x = turn;
      for (const k of rods) {
        const py = y + crank * Math.cos(turn + k.a);
        const pz = crank * Math.sin(turn + k.a);
        k.side.position.set(k.e * 0.56, py, mid + pz);
        // The big end follows the front crank pin, the other end slides on the bars.
        const from = zs[1] + pz;
        const to = cross[1] - 0.42 + pz;
        k.drive.position.set(k.e * 0.64, py, from);
        k.drive.scale.z = Math.hypot(to - from, cross[0] - py);
        k.drive.rotation.x = -Math.atan2(cross[0] - py, to - from);
        k.piston.position.set(k.e * 0.72, cross[0], to);
      }
    };
  }

  #smoke() {
    const g = new THREE.BufferGeometry();
    this.at = new Float32Array(PUFFS * 3);
    this.look = new Float32Array(PUFFS * 3); // size, opacity, darkness
    g.setAttribute('position', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aLook', new THREE.BufferAttribute(this.look, 3).setUsage(THREE.DynamicDrawUsage));
    this.puffs = Array.from({ length: PUFFS }, () => ({ life: 0 }));
    this.next = 0;
    const material = (this.smokeMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { tPuff: { value: steamPuff() }, uLight: { value: new THREE.Color(1, 1, 1) }, uScale: { value: 700 }, uFog: { value: new THREE.Color() }, uDense: { value: 0 } },
      vertexShader: `
        attribute vec3 aLook;
        uniform float uScale;
        varying vec2 vLook;
        varying float vFar;
        void main() {
          vec4 p = modelViewMatrix * vec4( position, 1.0 );
          gl_Position = projectionMatrix * p;
          gl_PointSize = min( aLook.x * uScale / max( 1.0, - p.z ), 480.0 );
          vLook = aLook.yz;
          vFar = - p.z;
        }`,
      fragmentShader: `
        uniform sampler2D tPuff;
        uniform vec3 uLight, uFog;
        uniform float uDense;
        varying vec2 vLook;
        varying float vFar;
        void main() {
          float a = texture2D( tPuff, gl_PointCoord ).a * vLook.x;
          if ( a < 0.004 ) discard;
          float lift = 1.15 - 0.4 * gl_PointCoord.y;
          float haze = 1.0 - exp( - uDense * uDense * vFar * vFar );
          gl_FragColor = vec4( mix( uLight * lift * mix( 1.0, 0.24, vLook.y ), uFog, haze ), a );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.points = new THREE.Points(g, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 1100;
    this.kit.scene.add(this.points);
  }

  setLook(t) {
    const u = this.smokeMat.uniforms;
    u.uLight.value.copy(t.light).multiplyScalar(t.lightPower * 0.2).add((this.shade ??= new THREE.Color()).copy(t.hemiSky).multiplyScalar(t.hemi * 0.32));
    u.uFog.value.copy(t.fog);
    u.uDense.value = t.fogDensity;
    // Lamps are lit after dark and whenever the cloud is down.
    this.dim = Math.max(t.halo, Math.min(0.8, t.fogDensity * 45));
  }

  #place(t, head, way, speed) {
    Object.assign(t, { head, way, speed, go: speed > 0, whistled: false });
    this.#pose(t);
  }

  /** ps: where the player starts. The steam engine waits at Ghum with its nose at the end of the platform. */
  reset(ps) {
    const { plan } = this;
    this.#place(this.steam, plan.station + 34, 1, 0);
    this.steam.waits = true;
    this.#place(this.diesel, plan.crossings[0][1] + 260, -1, 0);
    this.queue = plan.meets.filter((m) => m.at > ps + 100).map((m) => ({ ...m }));
    this.events.length = 0;
    for (const p of this.puffs) p.life = 0;
  }

  /** Puts a train on the road ahead so that it reaches the meeting place about when the player does. */
  #send(m, player) {
    // The one that is out of sight takes the turn.
    const away = (t) => Math.min(...t.cars.map((c) => Math.hypot(c.at.x - player.x, c.at.z - player.z)));
    const t = m.steam ? this.steam : this.diesel;
    if (away(t) < 260) return false;
    const left = (m.at - player.road.ps) / Math.max(24, Math.min(46, player.speed));
    const head = m.at - m.way * SPEED * left;
    if (head < this.plan.first + 40 || head > this.plan.last - 5) return false;
    const p = this.track.P.at(head, 0, this.pose);
    if (Math.hypot(p.x - player.x, p.z - player.z) < 230) return false;
    this.#place(t, head, m.way, SPEED);
    t.waits = false;
    return true;
  }

  /** One physics step. */
  update(dt, player, racing) {
    const { ps } = player.road;
    if (this.steam.waits && racing && Math.abs(ps - this.plan.station) < 60) {
      this.steam.waits = false;
      this.steam.go = true;
      this.events.push({ type: 'whistle', t: this.steam });
    }
    if (racing) while (this.queue.length && ps > this.queue[0].at - this.queue[0].ahead) {
      const m = this.queue[0];
      if (ps < m.at - 120 && !this.#send(m, player)) break; // try again a moment later
      this.queue.shift();
    }
    for (const t of this.trains) {
      const want = t.go ? SPEED : 0;
      t.speed += clamp(want - t.speed, -1.6 * dt, 1.1 * dt);
      t.head += t.way * t.speed * dt;
      const tail = t.head - t.way * 34;
      if (t.way > 0 ? t.head > this.plan.last : tail < this.plan.first) t.go = false;
      if (t.way > 0 ? t.head > this.plan.last + 6 : tail < this.plan.first - 6) t.speed = 0;
      if (t.speed < 0.02 && !t.go) continue;
      this.#pose(t);
      // A long whistle before every crossing.
      const next = this.plan.crossings.find(([a, b]) => (t.way > 0 ? t.head < a && t.head > a - 70 : t.head > b && t.head < b + 70));
      if (next && !t.whistled) this.events.push({ type: 'whistle', t });
      t.whistled = !!next;
    }
  }

  #pose(t) {
    const { P } = this.track;
    for (const c of t.cars) {
      const s = t.head - t.way * (c.back + t.cars[0].type.length / 2);
      const l = this.ground.railLat(s);
      // Lean along the rails: the line between two points a bogie apart.
      const a = P.at(s - 1.6, this.ground.railLat(s - 1.6));
      const b = P.at(s + 1.6, this.ground.railLat(s + 1.6), this.pose);
      const heading = Math.atan2(b.x - a.x, b.z - a.z) + (t.way < 0 ? Math.PI : 0);
      const p = P.at(s, l);
      Object.assign(c, { s: this.track.onto(s), lat: l, speed: t.speed, way: t.way, hit: 0, vLat: (this.ground.railLat(s + 1) - this.ground.railLat(s - 1)) * 0.5 * t.speed * t.way });
      Object.assign(c.at, { x: p.x, y: p.y, z: p.z, heading });
      c.pitch = -Math.atan2(b.y - a.y, 3.2) * t.way;
    }
  }

  /** Any train on the crossing nearest ahead of the player, or about to be. */
  onCrossing([a, b]) {
    return this.trains.some((t) => t.speed > 1 && t.cars.some((c) => {
      const s = c.s + this.track.C.line;
      return s > a - 45 && s < b + 45;
    }));
  }

  /** One frame: draws the trains and what they breathe out. */
  render(dt, time, wind, camera, height) {
    this.smokeMat.uniforms.uScale.value = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (const t of this.trains) {
      const rock = Math.min(1, t.speed / SPEED);
      t.cars.forEach((c, i) => {
        c.root.position.set(c.at.x, c.at.y + 0.05 + 0.012 * rock * Math.sin(time * 9 + i * 2), c.at.z);
        c.root.rotation.set(0, c.at.heading, 0);
        c.root.rotateX(c.pitch || 0);
        c.root.rotateZ(0.014 * rock * Math.sin(time * 3.1 + i * 1.3));
        c.root.visible = Math.hypot(c.at.x - camera.position.x, c.at.z - camera.position.z) < 900;
        const { drive, halo } = c.root.userData;
        if (drive && dt > 0) drive((c.turn = ((c.turn || 0) + (t.speed * t.way * dt) / 0.36) % (Math.PI * 2)));
        else if (drive && c.turn === undefined) drive((c.turn = 0.6));
        if (halo) halo.material.opacity = 0.75 * (this.dim || 0);
        c.root.updateMatrixWorld();
      });
      if (dt > 0 && t === this.diesel && t.cars[0].root.visible && t.speed > 0.3) this.#breathe(t, dt);
      if (t === this.steam && dt > 0 && t.cars[0].root.visible) this.#breathe(t, dt);
    }
    this.#drift(dt, wind);
    this.plan.crossings.forEach((c, i) => this.lamps[i]?.(this.onCrossing(c), time));
  }

  /** Four beats to a turn of the wheels from the chimney, steam from the cylinder cocks, a wisp when it stands. */
  #breathe(t, dt) {
    const { root } = t.cars[0];
    const v = (this.v ??= new THREE.Vector3());
    const emit = ([x, y, z], o) => {
      v.set(x, y, z).applyMatrix4(root.matrixWorld);
      Object.assign(this.puffs[(this.next = (this.next + 1) % PUFFS)], { x: v.x, y: v.y, z: v.z, age: 0, ...o });
    };
    const vx = Math.sin(t.cars[0].at.heading) * t.speed;
    const vz = Math.cos(t.cars[0].at.heading) * t.speed;
    t.puff += dt * (t.speed > 0.3 ? 3.5 + t.speed * 0.9 : 2.2);
    while (t.puff > 1) {
      t.puff -= 1;
      const { rng } = this;
      const work = t.speed > 0.3;
      emit(t.engine.chimney, { life: work ? 4.2 : 2.6, size: work ? 0.7 : 0.35, grow: work ? 1.7 : 0.8, vx: vx * 0.55 + rng.range(-0.3, 0.3), vy: work ? rng.range(3.4, 4.6) : 1.3, vz: vz * 0.55 + rng.range(-0.3, 0.3), a: work ? 0.8 : 0.4, dark: work && rng() < 0.35 ? 0.5 : 0.05, ...(!t.engine.drains && { life: 1.4, size: 0.18, grow: 0.7, a: 0.3, dark: 0.85 }) });
      if (t.engine.drains && rng() < 0.55) {
        const side = rng() < 0.5 ? -1 : 1;
        const [x, y, z] = t.engine.drains;
        const out = side * rng.range(1.2, 2.4);
        const h = t.cars[0].at.heading;
        emit([x * side, y, z], { life: 1.5, size: 0.4, grow: 1.5, vx: vx * 0.7 + Math.cos(h) * out, vy: 0.5, vz: vz * 0.7 - Math.sin(h) * out, a: 0.55, dark: 0 });
      }
    }
  }

  #drift(dt, wind) {
    this.puffs.forEach((p, i) => {
      if (p.life > 0 && dt > 0) {
        p.age += dt;
        if (p.age >= p.life) p.life = 0;
        const drag = Math.exp(-1.1 * dt);
        p.vx = wind.x * 0.5 + (p.vx - wind.x * 0.5) * drag;
        p.vz = wind.z * 0.5 + (p.vz - wind.z * 0.5) * drag;
        p.vy = 0.7 + (p.vy - 0.7) * drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
      const k = p.life > 0 ? p.age / p.life : 1;
      this.at.set(p.life > 0 ? [p.x, p.y, p.z] : [0, -9999, 0], i * 3);
      this.look.set(p.life > 0 ? [p.size + p.grow * p.age, p.a * Math.min(1, k * 9) * (1 - k) ** 1.3, p.dark * (1 - k)] : [0, 0, 0], i * 3);
    });
    const { position, aLook } = this.points.geometry.attributes;
    position.needsUpdate = aLook.needsUpdate = true;
  }
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
