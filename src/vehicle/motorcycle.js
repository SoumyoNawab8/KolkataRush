// Commuter motorcycles, parked at the kerb or out in the traffic with their riders.

import * as THREE from 'three';
import { GeoBuilder } from '../world/geometry.js';

/** Hero-style commuter motorcycle, about 2 m long, front towards +z. */
export function motorcycle(paint) {
  const b = new GeoBuilder();
  for (const z of [0.64, -0.6]) {
    b.put(new THREE.TorusGeometry(0.27, 0.045, 8, 22), '#141516', 0, 0.31, z, 0, Math.PI / 2);
    b.put(new THREE.TorusGeometry(0.215, 0.012, 6, 20), '#b9bdc1', 0, 0.31, z, 0, Math.PI / 2);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI;
      b.bar([0, 0.31 + Math.cos(a) * 0.21, z + Math.sin(a) * 0.21], [0, 0.31 - Math.cos(a) * 0.21, z - Math.sin(a) * 0.21], 0.01, '#8f9498', 4);
    }
    b.cyl(0.05, 0.05, 0.14, '#6b6f73', 0, 0.31, z, 10, 0, 0, Math.PI / 2);
  }
  for (const s of [-1, 1]) {
    b.bar([s * 0.075, 0.31, 0.64], [s * 0.075, 0.86, 0.42], 0.02, '#a4a8ac', 7);
    b.bar([s * 0.09, 0.31, -0.6], [s * 0.1, 0.72, -0.5], 0.022, '#c33a22', 7);
  }
  // Engine: crankcase, finned barrel, frame tubes down to the footrests.
  b.cyl(0.13, 0.13, 0.24, '#3a3d41', 0, 0.38, 0.02, 14, 0, 0, Math.PI / 2);
  b.box(0.19, 0.17, 0.26, '#303337', 0, 0.42, 0.12);
  for (let i = 0; i < 6; i++) b.box(0.2, 0.012, 0.21, '#8a8f94', 0, 0.51 + i * 0.03, 0.17, 0.35);
  b.bar([0, 0.8, 0.4], [0, 0.33, 0.24], 0.022, '#17181a', 8);
  for (const s of [-1, 1]) b.bar([s * 0.07, 0.78, -0.1], [s * 0.09, 0.33, -0.12], 0.018, '#17181a', 7);
  b.bar([-0.24, 0.33, 0.06], [0.24, 0.33, 0.06], 0.016, '#202225', 6);
  b.cyl(0.085, 0.1, 0.24, '#7d8286', 0, 0.62, 0.16, 12, 0.35);
  b.put(new THREE.SphereGeometry(0.2, 16, 12), paint, 0, 0.83, 0.17, 0.12, 0, 0, 0.78, 0.68, 1.45);
  b.box(0.24, 0.09, 0.7, '#17181a', 0, 0.81, -0.36, -0.05);
  b.box(0.2, 0.16, 0.42, paint, 0, 0.68, -0.44, 0.12);
  b.put(new THREE.TorusGeometry(0.335, 0.052, 5, 14, 1.9), paint, 0, 0.31, 0.64, 0, Math.PI / 2, 0, 1, 1, 1);
  b.box(0.15, 0.03, 0.4, '#17181a', 0, 0.68, -0.8, -0.5);
  b.box(0.12, 0.07, 0.03, '#c4170c', 0, 0.74, -0.79);
  b.cyl(0.085, 0.075, 0.09, '#dfe3e6', 0, 0.86, 0.56, 14, Math.PI / 2);
  b.bar([-0.33, 1.0, 0.34], [0.33, 1.0, 0.34], 0.014, '#1b1c1e', 6);
  for (const s of [-1, 1]) {
    b.bar([s * 0.33, 1.0, 0.34], [s * 0.38, 0.99, 0.24], 0.02, '#1b1c1e', 6);
    b.bar([s * 0.2, 1.0, 0.34], [s * 0.27, 1.16, 0.36], 0.007, '#2b2d30', 5);
    b.put(new THREE.SphereGeometry(0.05, 8, 6), '#2b2d30', s * 0.28, 1.18, 0.36, 0, 0, 0, 1.2, 0.8, 0.4);
  }
  b.bar([0.13, 0.3, 0.1], [0.15, 0.36, -0.8], 0.04, '#aeb2b6', 9, 0.05);
  b.box(0.17, 0.12, 0.015, '#f4f4ef', 0, 0.6, -0.86, -0.3);
  return b;
}

/** Rings of a body from the seat up: [height, half width, half depth, how far forward]. */
const TORSO = [[0.84, 0.13, 0.13, -0.23], [0.9, 0.17, 0.15, -0.21], [1.0, 0.158, 0.125, -0.19], [1.12, 0.165, 0.118, -0.16], [1.26, 0.19, 0.122, -0.125], [1.36, 0.198, 0.112, -0.1], [1.42, 0.165, 0.09, -0.085], [1.455, 0.09, 0.066, -0.075], [1.47, 0.045, 0.045, -0.07]];

function torso() {
  const seg = 16;
  const g = new THREE.CylinderGeometry(1, 1, 1, seg, TORSO.length - 1, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [h, w, d, z] = TORSO[Math.floor(i / (seg + 1))];
    p.setXYZ(i, -p.getX(i) * w, h, p.getZ(i) * d + z);
  }
  g.computeVertexNormals();
  return g;
}

/** Somebody sitting on it, z metres behind the usual place. The one in front holds the handlebar. */
function sitter(b, z, { shirt, trousers, skin, helmet, holds }) {
  const y = holds ? 0 : 0.05;
  const ball = (r, color, at, sx = 1, sy = 1, sz = 1) => b.put(new THREE.SphereGeometry(r, 12, 9), color, ...at, 0, 0, 0, sx, sy, sz);
  b.put(torso(), shirt, 0, y, z);
  ball(0.165, trousers, [0, 0.87 + y, z - 0.22], 1.08, 0.72, 1);
  b.cyl(0.05, 0.056, 0.12, skin, 0, 1.49 + y, z - 0.062, 10, 0.15);
  // Face, then an open helmet with its visor pushed close, or a head of black hair.
  ball(0.094, skin, [0, 1.585 + y, z - 0.035], 0.9, 1.2, 1);
  ball(0.02, skin, [0, 1.575 + y, z + 0.062], 0.8, 1.1, 1);
  const bare = helmet === null;
  b.put(new THREE.SphereGeometry(bare ? 0.102 : 0.128, 18, 12, 0, 6.2832, 0, 1.55), bare ? '#14100d' : helmet, 0, 1.612 + y, z - 0.05, bare ? -0.42 : -0.3, 0, 0, 0.95, 1.06, 1.08);
  if (!bare) b.put(new THREE.SphereGeometry(0.131, 14, 6, 0.55, 2.04, 1.12, 0.46), '#10161b', 0, 1.612 + y, z - 0.05, 0, 0, 0, 0.95, 1.06, 1.08);
  for (const s of [-1, 1]) {
    const shoulder = [s * 0.185, 1.365 + y, z - 0.1];
    const elbow = holds ? [s * 0.285, 1.13, z + 0.06] : [s * 0.25, 1.15 + y, z + 0.03];
    const hand = holds ? [s * 0.345, 1.035, z + 0.27] : [s * 0.16, 1.02 + y, z + 0.24];
    const sleeve = elbow.map((v, i) => shoulder[i] + (v - shoulder[i]) * 0.8);
    ball(0.062, shirt, shoulder);
    b.bar(shoulder, sleeve, 0.059, shirt, 10, 0.054);
    b.bar(sleeve, elbow, 0.041, skin, 9, 0.038);
    ball(0.039, skin, elbow);
    b.bar(elbow, hand, 0.038, skin, 9, 0.026);
    ball(0.04, skin, hand, 1.1, 0.8, 1);
    const hip = [s * 0.095, 0.89 + y, z - 0.2];
    const knee = [s * 0.195, 0.8 + y, z + 0.2];
    b.bar(hip, knee, 0.09, trousers, 11, 0.064);
    ball(0.066, trousers, knee);
    b.bar(knee, [s * 0.17, 0.42, z + 0.0], 0.062, trousers, 10, 0.05);
    ball(0.05, '#1d1713', [s * 0.17, 0.365, z + 0.05], 0.85, 0.75, 2.4);
  }
}

/** A motorcycle under way, as the traffic wants it: body and lamps apart. */
export function ridden(paint, ...people) {
  const b = motorcycle(paint);
  people.forEach((p, i) => sitter(b, i * -0.4, { ...p, holds: !i }));
  const l = new GeoBuilder();
  l.add(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 12).rotateX(Math.PI / 2).translate(0, 0.86, 0.62), '#fff2cf');
  l.box(0.12, 0.07, 0.03, '#d61408', 0, 0.74, -0.81);
  return { body: b.build(), lights: l.build(), length: 2, width: 0.75, mass: 190, nimble: true };
}
