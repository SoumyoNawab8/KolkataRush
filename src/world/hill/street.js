// What stands about on the hill streets: benches, bins, parked scooters and jeeps, gas bottles, potted flowers, the
// slabs over the drains, and on the bends the round mirrors and arrow boards.

import * as THREE from 'three';
import { mergeGeometries } from 'three';
import { HILL_TYPES } from '../../vehicle/hillVehicles.js';
import { makeRng } from '../../core/rng.js';
import { SIT } from '../crowd.js';
import { GeoBuilder } from '../geometry.js';
import { textPanel } from '../textures.js';
import { run } from './props.js';
import { facing } from './town.js';

function scooter() {
  const b = new GeoBuilder();
  for (const z of [0.62, -0.58]) b.cyl(0.24, 0.24, 0.1, '#141416', 0, 0.24, z, 14, 0, 0, Math.PI / 2).cyl(0.13, 0.13, 0.12, '#b4b8bb', 0, 0.24, z, 10, 0, 0, Math.PI / 2);
  b.box(0.3, 0.42, 0.72, '#ffffff', 0, 0.55, -0.5).box(0.26, 0.1, 0.5, '#ffffff', 0, 0.34, 0.08).box(0.36, 0.62, 0.09, '#ffffff', 0, 0.62, 0.42, -0.2);
  b.box(0.28, 0.1, 0.66, '#1b1c1f', 0, 0.8, -0.46).box(0.18, 0.09, 0.32, '#ffffff', 0, 0.5, 0.62);
  b.bar([0, 0.3, 0.6], [0, 1, 0.36], 0.03, '#8d9296').bar([-0.32, 1.04, 0.3], [0.32, 1.04, 0.3], 0.02, '#2a2d30').box(0.2, 0.18, 0.14, '#ffffff', 0, 1, 0.36);
  for (const e of [-1, 1]) b.bar([e * 0.24, 1.04, 0.3], [e * 0.3, 1.26, 0.28], 0.01, '#2a2d30').cyl(0.055, 0.055, 0.02, '#aeb6bb', e * 0.3, 1.29, 0.27, 10, Math.PI / 2);
  b.bar([0.1, 0.3, -0.1], [0.26, 0.01, -0.12], 0.015, '#5a5e62');
  return b.build();
}

function defineStreet(kit, mat) {
  const { inst } = kit;
  const one = (name, b, o) => inst.define(name, [{ geometry: b.isBufferGeometry ? b : b.build(), material: mat.paint }], { range: 'fine', ...o });

  const bench = new GeoBuilder();
  for (let i = 0; i < 4; i++) bench.box(1.7, 0.035, 0.09, '#2f6b48', 0, 0.45, -0.16 + i * 0.11);
  for (let i = 0; i < 3; i++) bench.box(1.7, 0.09, 0.03, '#2f6b48', 0, 0.6 + i * 0.13, -0.25 - i * 0.025, -0.18);
  for (const x of [-0.7, 0.7]) bench.box(0.06, 0.44, 0.42, '#23262a', x, 0.22, 0).box(0.05, 0.5, 0.05, '#23262a', x, 0.68, -0.29, -0.18);
  one('bench', bench);

  const bin = new GeoBuilder();
  for (const [x, c] of [[-0.27, '#2c8a4a'], [0.27, '#2a5b9c']]) bin.cyl(0.21, 0.17, 0.62, c, x, 0.52, 0, 12).cyl(0.22, 0.22, 0.05, '#e8eaea', x, 0.84, 0, 12).box(0.2, 0.12, 0.01, '#f4f4f0', x, 0.58, 0.2);
  bin.box(0.05, 1.05, 0.05, '#5a5f63', 0, 0.52, -0.05).box(1.02, 0.05, 0.05, '#5a5f63', 0, 1, -0.05);
  one('bin', bin);

  const gas = new GeoBuilder();
  for (const [x, z] of [[0, 0], [0.36, 0.05], [0.12, 0.34]]) gas.cyl(0.15, 0.15, 0.46, '#c02a20', x, 0.27, z, 10).cyl(0.07, 0.13, 0.08, '#c02a20', x, 0.54, z, 10).put(new THREE.TorusGeometry(0.09, 0.012, 5, 10), '#8d1c16', x, 0.62, z, Math.PI / 2);
  one('gas', gas, { thin: true });

  const rng = makeRng(7);
  const pots = new GeoBuilder();
  for (let i = 0; i < 4; i++) {
    const x = -0.6 + i * 0.4;
    pots.cyl(0.14, 0.1, 0.24, '#a9583a', x, 0.12, 0, 9).put(new THREE.IcosahedronGeometry(0.19, 0), '#3f6d2c', x, 0.36, 0);
    for (let k = 0; k < 7; k++) pots.put(new THREE.IcosahedronGeometry(0.045, 0), ['#d8325a', '#f0b62a', '#e86a2a', '#c95ad0'][i], x + rng.range(-0.16, 0.16), 0.42 + rng.range(0, 0.12), rng.range(-0.14, 0.14));
  }
  one('pots', pots, { thin: true });

  const crates = new GeoBuilder();
  for (const [x, y, z, r] of [[0, 0.17, 0, 0.1], [0.62, 0.17, 0.05, -0.12], [0.24, 0.51, 0.02, 0.3]]) for (const e of [-0.12, 0, 0.12]) crates.box(0.56, 0.09, 0.4, e ? '#a67c4c' : '#8a6238', x, y + e, z, 0, r);
  for (const [x, z] of [[-0.55, 0.1], [-0.5, -0.36]]) crates.cyl(0.2, 0.23, 0.6, '#c6b48c', x, 0.3, z, 8).put(new THREE.SphereGeometry(0.17, 8, 5), '#b7a47a', x, 0.6, z);
  one('crates', crates, { thin: true });
  inst.define('scooter', [{ geometry: scooter(), material: mat.livery }], { range: 'fine' });

  // A street dog, curled up asleep in the sun.
  const dog = new GeoBuilder().put(new THREE.SphereGeometry(0.2, 9, 6), '#a9733f', 0, 0.12, 0, 0, 0, 0, 1.5, 0.75, 1).put(new THREE.SphereGeometry(0.1, 8, 6), '#94622f', 0.24, 0.1, 0.18, 0, 0.6, 0, 1.3, 0.85, 0.9);
  dog.bar([-0.26, 0.07, 0.02], [-0.05, 0.05, 0.25], 0.028, '#94622f').bar([0.1, 0.05, 0.2], [0.25, 0.04, 0.05], 0.03, '#94622f').put(new THREE.ConeGeometry(0.035, 0.08, 4), '#6b431d', 0.2, 0.2, 0.13);
  one('dog', dog);

  const slab = new GeoBuilder().box(0.62, 0.07, 0.94, '#9b978c', 0, 0.03, 0).box(0.16, 0.075, 0.1, '#3a3935', 0, 0.031, 0.4);
  inst.define('slab', [{ geometry: slab.build(), material: mat.paint, cast: false }], { range: 'fine' });

  // Convex mirror on a striped post, and arrow boards that point round the bend.
  const post = new GeoBuilder();
  for (let i = 0; i < 9; i++) post.cyl(0.045, 0.045, 0.26, i % 2 ? '#f0efe9' : '#c6322a', 0, 0.13 + i * 0.26, 0, 8);
  post.cyl(0.47, 0.47, 0.07, '#e8762a', 0, 2.7, 0, 24, Math.PI / 2).box(0.98, 0.06, 0.3, '#e8762a', 0, 3.2, 0.1);
  const eye = new THREE.SphereGeometry(0.85, 20, 6, 0, Math.PI * 2, 0, 0.52).rotateX(Math.PI / 2).translate(0, 2.7, -0.69);
  inst.define('bend_mirror', [{ geometry: post.build(), material: mat.paint }, { geometry: eye, material: mat.chrome, cast: false }]);
  for (const [name, d] of [['arrow_right', 1], ['arrow_left', -1]]) {
    const g = new GeoBuilder().box(0.07, 1.7, 0.07, '#7d8184', 0, 0.6, -0.04).box(0.62, 0.78, 0.03, '#f0c419', 0, 1.42, 0);
    for (const e of [-1, 1]) g.box(0.2, 0.46, 0.012, '#17130c', 0, 1.42 + e * 0.17, 0.02, 0, 0, e * d * 0.72);
    one(name, g, { range: 'near' });
  }

  const seen = new Set();
  HILL_TYPES().filter((t) => t.parked).forEach((t, i) => {
    seen.add(`parked_${i}`);
    inst.define(`parked_${i}`, [{ geometry: mergeGeometries([t.body, t.lights]), material: mat.livery }]);
  });
  return [...seen];
}

/** stands: [[from, to, words]...], level ground on the valley side where the jeeps wait for passengers. */
export function furnish(works, { stands, open, near, stations, town }) {
  const { kit, ground, mats } = works;
  const { P, half } = kit.track;
  const jeeps = defineStreet(kit, mats);
  const rng = makeRng(5150);
  const tint = (list) => new THREE.Color(rng.pick(list));
  const edge = (s, side) => ground.edge[side > 0 ? 0 : 1][P.indexAt(s)];
  const put = (name, s, lat, yaw = 0, scale = 1, color = null) => {
    const p = P.at(s, lat);
    kit.place(name, p.x, ground.height(s, lat), p.z, p.heading + yaw, s, scale, { color });
  };
  const free = (s) => !open(s) && !stations.some(([at, r]) => near(s, at, r));

  for (const [a, b] of [[2800, 3420], [5846, 6650]]) {
    run(kit, ['slab'], a, b, (s) => (free(s) ? -(edge(s, -1) + 0.02) : null), 1);
    for (let s = a + 4; s < b; s += rng.range(3.5, 8)) {
      if (!free(s)) continue;
      const side = rng() < 0.55 ? 1 : -1;
      // On the valley side the market stalls have the pavement to themselves.
      if (side < 0 && ((s > 3190 && s < 3334) || (s > 5895 && s < 6094))) continue;
      const lat = side * (side > 0 ? edge(s, 1) - 0.36 : edge(s, -1) - 0.42);
      const face = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      const r = rng();
      if (r < 0.3) put('scooter', s, lat, face + rng.range(-0.25, 0.25) + (rng() < 0.5 ? Math.PI : 0), 1, tint(['#c6322a', '#2a4f8c', '#e9e6dc', '#2f3337', '#e0a92c', '#5f9aa8']));
      else if (r < 0.45) {
        put('bench', s, lat, face);
        for (const e of [-0.5, 0, 0.5]) {
          if (rng() < 0.45) continue;
          const p = P.at(s + e, lat);
          kit.crowd.add(p.x, ground.height(s, lat), p.z, p.heading + face, s, { act: SIT, sit: 0.47 });
        }
      }
      else if (r < 0.56) put('bin', s, lat, face);
      else if (r < 0.66) put('gas', s, lat, rng() * 6.28);
      else if (r < 0.86) put('pots', s, lat, face);
      else if (r < 0.95) put('crates', s, lat, rng() * 6.28);
      else put('dog', s, lat, rng() * 6.28);
    }
  }

  // Jeep stands: nose to the road, all but touching, the way they wait in every bazaar up here.
  for (const [a, b, words] of stands) {
    for (let s = a + 1.6; s < b - 1; s += 2.35) if (rng() < 0.88) put(rng.pick(jeeps), s, -(edge(s, -1) + 2.9), -Math.PI / 2 + rng.range(-0.06, 0.06) + Math.PI);
    const m = facing(kit.track, (a + b) / 2, -(edge((a + b) / 2, -1) + 6.4));
    const sign = kit.mesh(new THREE.PlaneGeometry(5.4, 1.1), kit.signMaterial(textPanel(1024, 208, { bg: '#f0c419', border: '#17130c', items: [{ text: 'TAXI STAND', y: 0.34, size: 92, color: '#17130c', max: 0.9 }, { text: words, y: 0.75, size: 54, color: '#7a1414', max: 0.92 }] }), { boost: 0.85 }));
    sign.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 3.5, 0).premultiply(m));
    const b2 = new GeoBuilder();
    for (const x of [-2.6, 2.6]) b2.add(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 7), '#5b5f62', new THREE.Matrix4().makeTranslation(x, 1.9, -0.08).premultiply(m));
    kit.mesh(b2.build(), mats.paint, { cast: true });
  }

  // The tight bends. k < 0 turns to the right, and what warns of it stands on the left.
  let last = -99;
  for (let i = 8; i < P.n - 8; i++) {
    const k = P.k[i];
    const s = P.s[i];
    if (Math.abs(k) < 0.021 || Math.abs(k) < Math.abs(P.k[i - 6]) || Math.abs(k) < Math.abs(P.k[i + 6]) || s - last < 55 || town(s) > 0.5 || !free(s) || ground.crossing(s)) continue;
    last = s;
    const side = k < 0 ? -1 : 1;
    const lat = (at) => side * (side > 0 ? edge(at, 1) - 0.12 : edge(at, -1) + 0.2);
    put('bend_mirror', s, lat(s), side < 0 ? Math.PI * 0.75 : -Math.PI * 0.75);
    for (const d of [-14, -7, 7, 14]) if (free(s + d) && !ground.crossing(s + d)) put(k < 0 ? 'arrow_right' : 'arrow_left', s + d, lat(s + d), Math.PI + side * -0.45);
  }
}
