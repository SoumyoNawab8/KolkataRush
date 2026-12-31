// Commuter motorcycles, parked at the kerb or out in the traffic with their riders.

import * as THREE from 'three';
import { outfit, seat, together } from '../world/figure.js';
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

/** Those who sit on it: the one in front holds the handlebar, the one behind the rail or the rider. people: { kind, helmet } */
function riders(people, rng) {
  return people.map(({ kind, helmet }, i) => {
    const front = !i;
    const z = front ? -0.2 : -0.6;
    const y = front ? 0.85 : 0.9;
    return seat({
      kind, wear: outfit(kind, rng), shell: helmet, own: rng(), at: [0, y, z], lean: front ? 0.2 : 0.12, size: front ? 1 : 0.96,
      hands: [1, -1].map((s) => (front ? [s * 0.345, 1.02 - y, 0.27 - z] : [s * 0.15, 0.27, 0.31])),
      feet: [1, -1].map((s) => [s * (front ? 0.17 : 0.2), 0.34 - y, (front ? 0.06 : -0.34) - z]),
    });
  });
}

/** A motorcycle under way, as the traffic wants it: body, lamps and riders apart. */
export function ridden(paint, rng, ...people) {
  const b = motorcycle(paint);
  const l = new GeoBuilder();
  l.add(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 12).rotateX(Math.PI / 2).translate(0, 0.86, 0.62), '#fff2cf');
  l.box(0.12, 0.07, 0.03, '#d61408', 0, 0.74, -0.81);
  return { body: b.build(), lights: l.build(), folk: together(riders(people, rng)), length: 2, width: 0.75, mass: 190, nimble: true };
}
