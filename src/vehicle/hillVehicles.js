// What drives in the hills: the white jeep taxis that carry everything and everybody up from the plains, the little
// vans, the bus to Siliguri and the painted lorries. Built from simple shapes, front towards +z, wheels on y = 0.

import * as THREE from 'three';
import { GeoBuilder } from '../world/geometry.js';

const GLASS = '#18242b';
const RUBBER = '#111113';

function wheels(b, x, zs, r, w) {
  for (const z of zs) for (const e of [-1, 1]) {
    b.cyl(r, r, w, RUBBER, e * x, r, z, 18, 0, 0, Math.PI / 2).cyl(r * 0.58, r * 0.58, w + 0.03, '#b6babd', e * x, r, z, 12, 0, 0, Math.PI / 2);
    b.cyl(r * 0.2, r * 0.2, w + 0.06, '#5c6063', e * x, r, z, 8, 0, 0, Math.PI / 2);
  }
}

/** A closed shape drawn from the side, [z, y] corners, and given a width that may narrow upwards. */
function shell(b, outline, width, color, lean = 0, base = 0) {
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2).rotateY(-Math.PI / 2);
  const { position } = g.attributes;
  if (lean) for (let i = 0; i < position.count; i++) position.setX(i, position.getX(i) * (1 - lean * Math.max(0, position.getY(i) - base)));
  g.computeVertexNormals();
  b.add(g, color);
}

/** A curved roof: the cap of a cylinder lying along z, half: the angle from its crown to either edge. */
export function vault(r, length, half) {
  const arc = new THREE.Shape().absarc(0, 0, r, Math.PI / 2 - half, Math.PI / 2 + half);
  return new THREE.ExtrudeGeometry(arc, { depth: length, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -length / 2);
}

/** Two wipers parked at the foot of a windscreen. */
function wipers(b, [x, y, z], rx, w, h) {
  const m = new THREE.Matrix4().makeRotationX(rx).setPosition(x, y, z);
  for (const e of [-0.42, 0.1]) {
    const a = new THREE.Matrix4().makeRotationZ(-1.22).setPosition(e * w + w * 0.16, -h / 2 + 0.07, 0.02).premultiply(m);
    b.add(new THREE.BoxGeometry(0.014, w * 0.36, 0.014), '#0b0c0d', a);
  }
}

/** inside: who sits in it, see occupants.js. */
const done = (body, lights, o) => ({ body: body.build(), lights: lights.build(), ...o });

/** Long bonnet, upright cabin, spare wheel on the back door and a rack on the roof. load: what is tied on it. */
function jeep({ paint, stripes, load, square }) {
  const b = new GeoBuilder();
  const l = new GeoBuilder();
  wheels(b, 0.72, [1.32, -1.28], 0.36, 0.24);
  const nose = square ? 1.08 : 1.02;
  shell(b, [[2.08, 0.42], [2.12, 0.86], [2.0, nose], [0.92, nose + 0.08], [0.5, nose + 0.06], [-2.06, nose + 0.05], [-2.12, 0.42]], 1.64, paint);
  shell(b, [[0.86, 1.06], [0.28, 1.78], [0.08, 1.84], [-1.95, 1.84], [-2.1, 1.06]], 1.6, paint, 0.13, 1.06);
  shell(b, [[0.74, 1.14], [0.27, 1.71], [-1.92, 1.71], [-1.99, 1.14]], 1.622, GLASS, 0.13, 1.06);
  for (const z of [0.14, -0.72, -1.52]) for (const e of [-1, 1]) b.box(0.05, 0.62, 0.09, paint, e * 0.775, 1.42, z, 0, 0, e * 0.12);
  b.box(1.36, 0.6, 0.02, GLASS, 0, 1.43, 0.59, -0.69).box(1.24, 0.46, 0.02, GLASS, 0, 1.46, -2.055, 0.15);
  b.put(new THREE.TorusGeometry(0.13, 0.014, 5, 14), '#08090a', -0.34, 1.29, 0.735, -0.69);
  // Marigolds along the dashboard, for luck.
  for (let i = 0; i < 9; i++) b.put(new THREE.IcosahedronGeometry(0.022, 0), i % 2 ? '#f0a21c' : '#e8641c', -0.2 + i * 0.05, 1.235 - 0.012 * Math.sin((i / 8) * Math.PI), 0.79);
  wipers(b, [0, 1.43, 0.6], -0.69, 1.3, 0.6);
  // Shut lines, handles, rubbing strip, aerial, tow hook, mud flaps, the bull bar.
  for (const e of [-1, 1]) {
    for (const z of [0.62, -0.28, -1.0]) b.box(0.006, 0.56, 0.014, '#5d5f60', e * 0.822, 0.78, z);
    for (const z of [-0.16, -0.9]) b.box(0.025, 0.03, 0.13, '#26282b', e * 0.83, 0.98, z);
    b.box(0.02, 0.05, 3.2, '#3a3d40', e * 0.828, 0.62, -0.05).box(0.3, 0.2, 0.015, '#141416', e * 0.72, 0.28, -1.72).box(0.012, 0.09, 0.17, '#b9c4ca', e * 0.86, 1.2, 0.5);
    b.bar([e * 0.42, 0.5, 2.27], [e * 0.36, 0.98, 2.25], 0.028, '#2b2e31', 7);
  }
  b.bar([-0.42, 0.98, 2.25], [0.42, 0.98, 2.25], 0.028, '#2b2e31', 7).bar([0.7, 1.12, 0.72], [0.72, 1.95, 0.5], 0.006, '#17191b', 4).box(1.5, 0.05, 0.03, '#d9b43a', 0, 1.79, 0.2, -0.5);
  b.box(0.5, 0.012, 0.75, '#c9cac6', 0, nose + 0.078, 1.42, 0.075).box(1.3, 0.03, 0.1, '#1b1d20', 0, nose + 0.075, 0.94);
  // Wheel arches, sills and bumpers.
  for (const z of [1.32, -1.28]) for (const e of [-1, 1]) b.cyl(0.46, 0.46, 0.05, '#2b2e31', e * 0.815, 0.42, z, 20, 0, 0, Math.PI / 2);
  for (const e of [-1, 1]) b.box(0.05, 0.12, 1.7, '#2b2e31', e * 0.82, 0.46, 0.02).box(0.14, 0.12, 0.2, '#1b1c1e', e * 0.92, 1.2, 0.62);
  b.box(1.7, 0.2, 0.16, '#3c4043', 0, 0.52, 2.14).box(1.7, 0.2, 0.14, '#3c4043', 0, 0.52, -2.16);
  b.box(0.92, 0.24, 0.05, '#17191b', 0, 0.84, 2.1);
  for (let i = -3; i <= 3; i++) b.box(0.05, 0.22, 0.07, '#a9aeb2', i * 0.12, 0.84, 2.1);
  // Yellow number plates: a car for hire.
  for (const [y, z] of [[0.55, 2.23], [0.6, -2.24]]) b.box(0.46, 0.12, 0.02, '#f0c419', 0, y, z).box(0.36, 0.05, 0.03, '#17130c', 0, y, z);
  b.cyl(0.34, 0.34, 0.2, RUBBER, 0.2, 1.02, -2.2, 18, Math.PI / 2).cyl(0.2, 0.2, 0.22, '#d8dadb', 0.2, 1.02, -2.2, 12, Math.PI / 2);
  // The coloured bands down the sides that tell one syndicate from the next.
  stripes.forEach((c, i) => {
    for (const e of [-1, 1]) b.box(0.012, 0.055, 3.9, c, e * 0.826, 0.98 - i * 0.085, -0.02).box(0.012, 0.055, 0.8, c, e * 0.828, 0.9 - i * 0.085, -1.5, 0.35);
  });
  // Roof rack.
  for (const e of [-1, 1]) b.bar([e * 0.62, 2.02, 0.05], [e * 0.62, 2.02, -1.92], 0.018, '#22252a', 6).bar([e * 0.62, 1.95, 0.05], [e * 0.62, 1.95, -1.92], 0.014, '#22252a', 5);
  for (let z = 0.05; z > -2; z -= 0.39) b.bar([-0.62, 1.93, z], [0.62, 1.93, z], 0.014, '#22252a', 5).bar([0.62, 1.82, z], [0.62, 2.02, z], 0.014, '#22252a', 5).bar([-0.62, 1.82, z], [-0.62, 2.02, z], 0.014, '#22252a', 5);
  load.forEach(([w, h, d, c, x, z], i) => b.box(w, h, d, c, x, 1.95 + h / 2, z, 0, (i % 3) * 0.12 - 0.1));
  if (load.length) for (const z of [-0.3, -0.85, -1.4]) b.bar([-0.62, 2.03, z], [0.62, 2.03, z - 0.2], 0.01, '#d8c9a4', 4);
  // Lamps:
  for (const e of [-1, 1]) {
    if (square) l.box(0.24, 0.17, 0.05, '#fff2d0', e * 0.62, 0.84, 2.1);
    else l.put(new THREE.CircleGeometry(0.12, 14), '#fff2d0', e * 0.62, 0.86, 2.125);
    l.box(0.12, 0.3, 0.03, '#c0140c', e * 0.74, 0.86, -2.115).box(0.11, 0.07, 0.03, '#ff9a20', e * 0.74, 0.68, 2.12);
  }
  return done(b, l, { length: 4.4, width: 1.74, mass: 1700, inside: { front: [[-0.36, 1.5], [0.38, 1.49], [0.03, 1.47]], flank: [[-0.22, 1.5], [-1.1, 1.49], [-1.73, 1.48]] } });
}

/** A lorry with a wooden body, a painted crown over the cab and tassels. */
function lorry() {
  const b = new GeoBuilder();
  const l = new GeoBuilder();
  wheels(b, 0.92, [2.05, -1.75], 0.48, 0.3);
  b.box(0.9, 0.24, 6.2, '#22252a', 0, 0.78, 0);
  const cab = '#e8762a';
  shell(b, [[3.12, 0.6], [3.2, 1.5], [3.02, 2.55], [1.55, 2.55], [1.55, 0.6]], 2.05, cab);
  b.box(1.8, 0.66, 0.04, GLASS, 0, 2.02, 3.13, -0.17);
  for (const e of [-1, 1]) b.box(0.03, 0.55, 0.85, GLASS, e * 1.03, 2, 2.35).box(0.2, 0.34, 0.06, '#1b1c1e', e * 1.18, 2, 3.05);
  wipers(b, [0, 2.02, 3.155], -0.17, 1.7, 0.66);
  for (const e of [-1, 1]) {
    b.box(0.012, 1.4, 0.02, '#8a3d12', e * 1.03, 1.35, 1.92).box(0.03, 0.04, 0.16, '#1b1c1e', e * 1.04, 1.5, 2.05).box(0.5, 0.05, 0.3, '#22252a', e * 0.92, 0.5, 2.75);
    b.box(0.5, 0.5, 0.02, '#141416', e * 0.92, 0.42, -2.45).cyl(0.24, 0.24, 0.9, '#30353a', e * 0.72, 0.72, 0.55, 12, Math.PI / 2);
    b.box(0.02, 0.34, 0.5, '#f2c21c', e * 1.035, 1.0, 2.4).put(new THREE.CircleGeometry(0.13, 12), '#d8322a', e * 1.047, 1, 2.4, 0, (e * Math.PI) / 2);
    // Black tassels against the evil eye.
    for (let i = 0; i < 3; i++) b.box(0.05, 0.26, 0.05, '#0f0f10', e * (0.62 + i * 0.12), 0.45, 3.28);
  }
  for (let i = 0; i < 5; i++) for (const e of [-1, 1]) b.put(new THREE.CircleGeometry(0.11, 8), ['#f4f1ea', '#d8322a', '#1f5fae'][i % 3], e * 1.108, 1.5, -2.7 + i * 0.86, 0, (e * Math.PI) / 2);
  for (let z = -3; z < 1.2; z += 0.55) b.bar([-1.14, 2.24, z], [0, 3.08, z + 0.2], 0.012, '#d8c9a4', 4).bar([0, 3.08, z + 0.2], [1.14, 2.24, z], 0.012, '#d8c9a4', 4);
  // Crown board over the windscreen with painted lozenges.
  b.box(2.2, 0.5, 0.5, '#1f5fae', 0, 2.8, 2.86, -0.12);
  for (let i = -4; i <= 4; i++) b.box(0.15, 0.15, 0.03, ['#f2c21c', '#d8322a', '#f4f1ea'][Math.abs(i) % 3], i * 0.23, 2.8, 3.13, -0.12, 0, Math.PI / 4);
  b.box(2.08, 0.3, 0.05, '#f2c21c', 0, 1.42, 3.2).box(1.3, 0.42, 0.05, '#20242a', 0, 1.02, 3.2).box(2.1, 0.24, 0.2, '#d8322a', 0, 0.66, 3.22);
  for (let i = -5; i <= 5; i++) b.box(0.05, 0.24, 0.03, '#17130c', i * 0.18, 2.44, 3.14);
  // Body: boards in bands of colour, tarpaulin over the load.
  for (const [y, c] of [[1.15, '#1f7a4a'], [1.5, '#f2c21c'], [1.85, '#1f7a4a'], [2.2, '#d8322a']]) b.box(2.2, 0.33, 4.5, c, 0, y, -0.95);
  for (let z = -3; z <= 1.2; z += 0.7) for (const e of [-1, 1]) b.box(0.07, 1.5, 0.1, '#7a4a2c', e * 1.12, 1.68, z);
  const cover = vault(1.25, 4.45, 1.08);
  b.add(cover, '#3a5a8c', new THREE.Matrix4().makeTranslation(0, 1.8, -0.95));
  b.box(2.14, 0.12, 4.44, '#3a5a8c', 0, 2.38, -0.95);
  b.box(0.9, 0.16, 0.03, '#f0c419', 0, 0.72, -3.25).box(1.6, 0.26, 0.03, '#f4f1ea', 0, 1.15, -3.22);
  for (const e of [-1, 1]) {
    l.put(new THREE.CircleGeometry(0.14, 14), '#fff2d0', e * 0.78, 1.02, 3.235);
    l.box(0.18, 0.14, 0.04, '#c0140c', e * 0.95, 0.8, -3.23);
  }
  return done(b, l, { length: 6.5, width: 2.2, mass: 6500, inside: { front: [[-0.5, 2.1], [0.5, 2.08]], flank: [[2.35, 2.08, true]], size: 1.1 } });
}

/** The box on wheels that serves as shop, school run and family car. */
function van({ paint, band }) {
  const b = new GeoBuilder();
  const l = new GeoBuilder();
  wheels(b, 0.66, [1.02, -0.98], 0.27, 0.17);
  shell(b, [[1.66, 0.3], [1.7, 0.8], [1.6, 0.98], [-1.66, 0.98], [-1.68, 0.3]], 1.42, paint);
  shell(b, [[1.6, 0.97], [1.12, 1.68], [0.95, 1.74], [-1.6, 1.74], [-1.66, 0.97]], 1.4, paint, 0.1, 0.97);
  shell(b, [[1.45, 1.05], [1.09, 1.6], [-1.52, 1.6], [-1.56, 1.05]], 1.416, GLASS, 0.1, 0.97);
  for (const z of [0.66, -0.2, -1.0]) for (const e of [-1, 1]) b.box(0.04, 0.6, 0.07, paint, e * 0.686, 1.33, z, 0, 0, e * 0.09);
  b.box(1.18, 0.62, 0.02, GLASS, 0, 1.34, 1.375, -0.6).box(1.12, 0.42, 0.02, GLASS, 0, 1.36, -1.635);
  wipers(b, [0, 1.34, 1.39], -0.6, 1.15, 0.6);
  for (const e of [-1, 1]) {
    b.box(0.008, 0.05, 3.1, band, e * 0.713, 0.72, 0).box(0.012, 0.04, 1.5, '#4a4d50', e * 0.714, 0.95, -0.85);
    for (const z of [0.68, -0.14]) b.box(0.006, 0.62, 0.012, '#5d5f60', e * 0.712, 0.66, z);
    b.box(0.02, 0.03, 0.11, '#26282b', e * 0.718, 0.88, 0.02).box(0.13, 0.1, 0.06, '#1b1c1e', e * 0.8, 1.12, 1.28);
    for (const z of [1.02, -0.98]) b.put(new THREE.TorusGeometry(0.32, 0.025, 5, 14, Math.PI), '#26282b', e * 0.712, 0.3, z, 0, Math.PI / 2);
    l.box(0.2, 0.14, 0.04, '#fff2d0', e * 0.52, 0.76, 1.695).box(0.07, 0.12, 0.03, '#ff9a20', e * 0.67, 0.76, 1.68).box(0.09, 0.24, 0.03, '#c0140c', e * 0.62, 0.78, -1.68);
  }
  b.box(1.44, 0.14, 0.1, '#2e3134', 0, 0.4, 1.7).box(1.44, 0.14, 0.1, '#2e3134', 0, 0.4, -1.69).box(0.4, 0.1, 0.02, '#f0c419', 0, 0.42, 1.755).box(0.4, 0.1, 0.02, '#f0c419', 0, 0.55, -1.7).box(0.8, 0.09, 0.02, '#22252a', 0, 0.72, 1.7);
  b.box(1.1, 0.02, 0.02, '#8d9296', 0, 1.0, -1.67);
  return done(b, l, { length: 3.4, width: 1.45, mass: 900, inside: { front: [[-0.31, 1.42], [0.31, 1.41]], flank: [[0.9, 1.4, true], [0.2, 1.4], [-0.62, 1.39]] } });
}

/** The short bus that climbs from Siliguri: green below, cream above, luggage on the roof. */
function hillBus() {
  const b = new GeoBuilder();
  const l = new GeoBuilder();
  wheels(b, 0.95, [2.05, -1.75], 0.42, 0.26);
  const [low, high] = ['#1f6b46', '#eee6cf'];
  shell(b, [[3.24, 0.5], [3.3, 1.42], [-3.2, 1.42], [-3.22, 0.5]], 2.06, low);
  shell(b, [[3.3, 1.4], [3.12, 2.52], [2.9, 2.68], [-3.12, 2.68], [-3.22, 2.5], [-3.2, 1.4]], 2.04, high);
  b.box(2.09, 0.09, 6.42, '#e0a92c', 0, 1.42, 0.03);
  b.box(1.8, 0.82, 0.03, GLASS, 0, 1.94, 3.24, -0.16).box(1.5, 0.6, 0.03, GLASS, 0, 2.0, -3.22);
  wipers(b, [0, 1.94, 3.262], -0.16, 1.7, 0.8);
  for (const e of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = 2.3 - i * 0.92;
      b.box(0.02, 0.64, 0.8, GLASS, e * 1.022, 2, z).box(0.03, 0.03, 0.8, '#aeb4b6', e * 1.03, 2.02, z);
    }
    for (const z of [2.05, -1.75]) b.put(new THREE.TorusGeometry(0.5, 0.035, 5, 16, Math.PI), '#1b1d20', e * 1.035, 0.45, z, 0, Math.PI / 2);
    b.box(0.02, 0.07, 6, '#e0a92c', e * 1.035, 0.98, 0).box(0.2, 0.32, 0.07, '#1b1c1e', e * 1.16, 2.02, 3.2).bar([e * 0.9, 2.3, 3.2], [e * 1.16, 2.1, 3.2], 0.018, '#1b1c1e');
    l.put(new THREE.CircleGeometry(0.13, 14), '#fff2d0', e * 0.78, 0.96, 3.29).box(0.16, 0.08, 0.03, '#ff9a20', e * 0.78, 1.18, 3.3).box(0.14, 0.32, 0.03, '#c0140c', e * 0.88, 0.95, -3.23);
  }
  // The door, on the left, with the conductor on its step.
  b.box(0.02, 1.8, 0.72, '#28443a', 1.036, 1.5, 1.2).box(0.18, 0.05, 0.7, '#3a3d40', 1.08, 0.42, 1.2);
  b.box(1.7, 0.3, 0.05, '#14181c', 0, 2.52, 3.13, -0.16).box(1.1, 0.12, 0.02, '#f2c21c', 0, 2.52, 3.165, -0.16).box(2.1, 0.22, 0.12, '#d9b43a', 0, 0.56, 3.3).box(2.1, 0.2, 0.1, '#3a3d40', 0, 0.56, -3.24);
  b.box(0.5, 0.13, 0.02, '#f0c419', 0, 0.58, 3.37).box(0.5, 0.13, 0.02, '#f0c419', 0, 0.8, -3.23).box(1.1, 0.34, 0.04, '#17191b', 0, 0.96, 3.29);
  for (const e of [-1, 1]) b.bar([e * 0.85, 2.92, 1.8], [e * 0.85, 2.92, -3], 0.02, '#5a5f63');
  for (let z = 1.8; z > -3.1; z -= 0.8) b.bar([-0.85, 2.92, z], [-0.85, 2.68, z], 0.016, '#5a5f63').bar([0.85, 2.92, z], [0.85, 2.68, z], 0.016, '#5a5f63').bar([-0.85, 2.72, z], [0.85, 2.72, z], 0.016, '#5a5f63');
  [[0.9, 0.36, 0.7, BAGS[0], -0.2, 1.2], [0.7, 0.5, 0.8, BAGS[2], 0.3, 0.2], [1.2, 0.3, 0.9, BAGS[4], 0, -0.9], [0.8, 0.45, 0.7, BAGS[3], -0.3, -2], [0.5, 0.55, 0.5, '#c6b48c', 0.5, -2.1]].forEach(([w, h, d, c, x, z], i) => b.box(w, h, d, c, x, 2.74 + h / 2, z, 0, i * 0.2 - 0.3));
  // A ladder up the back.
  for (const x of [-0.75, -0.45]) b.bar([x, 0.8, -3.3], [x, 2.9, -3.26], 0.016, '#5a5f63');
  for (let y = 1; y < 2.8; y += 0.28) b.bar([-0.75, y, -3.29], [-0.45, y, -3.29], 0.013, '#5a5f63', 5);
  return done(b, l, { length: 6.6, width: 2.1, mass: 5200, inside: { front: [[-0.52, 2.0], [0.4, 1.98]], flank: [2.4, 1.48, 0.56, -0.36, -1.28, -2.2].map((z) => [z, 2.05]) } });
}

const BAGS = ['#8c2f26', '#23364f', '#3a5a3a', '#6b4a2c', '#2a6db0', '#1b1c1e'];

export const HILL_TYPES = () => [
  { ...jeep({ paint: '#eceae4', stripes: ['#c6322a', '#2a6db0'], load: [[0.7, 0.3, 0.5, BAGS[0], -0.2, -0.4], [0.6, 0.35, 0.45, BAGS[1], 0.25, -0.95], [1.0, 0.26, 0.6, BAGS[4], 0, -1.5]] }), weight: 0.2, speed: [9, 13], count: 7, parked: true },
  { ...jeep({ paint: '#e9ecee', stripes: ['#2f8a58', '#e0a92c', '#2f8a58'], load: [[0.6, 0.24, 0.4, BAGS[2], 0.2, -0.5], [0.8, 0.4, 0.5, BAGS[3], -0.1, -1.35]], square: true }), weight: 0.16, speed: [9, 13], count: 6, parked: true },
  { ...jeep({ paint: '#23272c', stripes: ['#c9ccd0'], load: [], square: true }), weight: 0.06, speed: [10, 14], count: 3, parked: true },
  { ...van({ paint: '#e6e8e6', band: '#2a6db0' }), weight: 0.07, speed: [9, 13], count: 3, parked: true },
  { ...van({ paint: '#f0c02c', band: '#17130c' }), weight: 0.04, speed: [8, 11], count: 2 }, // the school run
  { ...hillBus(), weight: 0.08, speed: [7.5, 10.5], count: 3 },
  { ...lorry(), weight: 0.08, speed: [7, 9.5], count: 3 },
];
