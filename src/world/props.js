// Small props built in code: loose things that a car can knock about, and the metro's portal frame.

import * as THREE from 'three';
import { GeoBuilder } from './geometry.js';

const BLUE = '#1f62b8';
const WHITE = '#eef1f2';

/** Returns { name: parts } for InstanceBatcher.define. */
export function looseProps(mat, half) {
  const part = (b, material = mat.paint) => [{ geometry: b.build(), material }];

  const cone = new GeoBuilder();
  cone.box(0.42, 0.05, 0.42, '#1c1d1f', 0, 0.025, 0);
  cone.cyl(0.045, 0.17, 0.72, '#ff5a14', 0, 0.4, 0, 14);
  cone.cyl(0.092, 0.118, 0.15, '#f4f4f0', 0, 0.44, 0, 14);
  cone.cyl(0.062, 0.078, 0.09, '#f4f4f0', 0, 0.63, 0, 14);

  const bollard = new GeoBuilder();
  bollard.cyl(0.06, 0.06, 0.95, '#f0501c', 0, 0.48, 0, 10);
  bollard.cyl(0.11, 0.13, 0.06, '#d8430f', 0, 0.03, 0, 10);
  for (const y of [0.62, 0.78]) bollard.cyl(0.064, 0.064, 0.07, '#f7f7f2', 0, y, 0, 10);

  const drum = new GeoBuilder();
  drum.cyl(0.29, 0.29, 0.92, '#1c52b0', 0, 0.46, 0, 18);
  for (const y of [0.05, 0.32, 0.62, 0.89]) drum.cyl(0.31, 0.31, 0.05, '#174694', 0, y, 0, 18);
  drum.cyl(0.296, 0.296, 0.14, '#eef1f2', 0, 0.47, 0, 18);

  // Blue tubular barrier with a white board, as the metro builders put out.
  const hoarding = new GeoBuilder();
  for (const x of [-1.2, 1.2]) {
    hoarding.bar([x, 0.04, 0], [x, 1.2, 0], 0.03, '#1b6fc2', 6);
    hoarding.bar([x, 0.04, -0.3], [x, 0.04, 0.3], 0.028, '#1b6fc2', 6);
  }
  hoarding.bar([-1.2, 1.2, 0], [1.2, 1.2, 0], 0.03, '#1b6fc2', 6);
  hoarding.box(2.36, 0.72, 0.03, '#2a83d6', 0, 0.74, 0);
  hoarding.box(1.0, 0.44, 0.045, '#f3f5f6', 0, 0.76, 0);
  hoarding.box(0.8, 0.06, 0.05, '#c23428', 0, 0.86, 0);
  for (const y of [0.76, 0.67]) hoarding.box(0.8, 0.04, 0.05, '#36588f', 0, y, 0);
  for (let i = 0; i < 7; i++) hoarding.bar([-1.05 + i * 0.35, 0.18, 0], [-1.05 + i * 0.35, 0.4, 0], 0.014, '#1b6fc2', 4);

  const planter = new GeoBuilder();
  planter.box(1.5, 0.52, 0.6, '#2c5a43', 0, 0.28, 0);
  planter.box(1.56, 0.07, 0.66, '#23483a', 0, 0.55, 0);
  const g = new THREE.IcosahedronGeometry(0.34, 1);
  for (const [x, y, z, s, c] of [[-0.45, 0.8, 0, 1, '#3d6b2c'], [0, 0.92, 0.05, 1.15, '#4a7a33'], [0.46, 0.8, -0.03, 1, '#36602a'], [0.2, 1.08, -0.08, 0.7, '#5b8a3a']]) planter.put(g, c, x, y, z, 0.4, x * 3, 0, s, s * 0.9, s);

  // Straddles one carriageway. Origin at the soffit of the viaduct, on the centre line of the road.
  const portal = new GeoBuilder();
  const X = half + 1.75;
  const conc = '#b8b1a3';
  portal.box(X * 2 + 2.4, 1.5, 2.4, conc, 0, -0.85, 0);
  for (const e of [-1, 1]) {
    portal.add(new THREE.CylinderGeometry(1.02, 1.02, 15, 24).translate(e * X, -9, 0), conc);
    portal.add(new THREE.CylinderGeometry(1.42, 1.42, 1.9, 24).translate(e * X, -7.5 - 0.15, 0), '#a89f94');
    // Rounded haunch where the beam meets the column.
    for (let i = 0; i < 9; i++) {
      // Flat facets along a quarter circle, each a slab tangent to it.
      const a = ((i + 0.5) / 9) * (Math.PI / 2);
      const r = 2.2;
      portal.box(0.42, 0.5, 2.2, conc, e * (X - 0.95 - r + r * Math.sin(a) + 0.16 * Math.sin(a)), -1.6 - r + r * Math.cos(a) + 0.2 * Math.cos(a), 0, 0, 0, e * -a);
    }
  }

  // Metro pier beyond Technopolis: a plain round column under an angular hammerhead. Origin at the soffit.
  const capped = new GeoBuilder();
  capped.add(new THREE.CylinderGeometry(1.02, 1.02, 14.2, 28).translate(0, -9.05, 0), '#bdb5a5');
  const head = new THREE.Shape([[-1.15, -2.15], [1.15, -2.15], [2.05, -1.05], [2.05, -0.2], [-2.05, -0.2], [-2.05, -1.05]].map(([x, y]) => new THREE.Vector2(x, y)));
  capped.add(new THREE.ExtrudeGeometry(head, { depth: 2.3, bevelEnabled: false }).translate(0, 0, -1.15), '#cbbd9f');
  for (const x of [-1.5, 1.5]) capped.box(0.8, 0.22, 0.8, '#55524d', x, -0.1, 0);
  // Round yellow emblem on both faces.
  for (const e of [-1, 1]) {
    capped.add(new THREE.CircleGeometry(0.3, 18).rotateY(e > 0 ? 0 : Math.PI).translate(0, -1.1, e * 1.16), '#e0a32c');
    capped.add(new THREE.RingGeometry(0.12, 0.19, 14).rotateY(e > 0 ? 0 : Math.PI).translate(0, -1.1, e * 1.165), '#6b3a1c');
  }
  const foot = new GeoBuilder();
  foot.cyl(1.32, 1.42, 1.5, '#b3ab9b', 0, 0.15, 0, 28);

  // Deck of the stations over the road: pale coffers on bare columns, a red water main along the edge. As in build_models.py.
  const pale = new GeoBuilder();
  const tubes = new GeoBuilder();
  const [X0, X1, Y, L] = [-14, 33, 6.3, 16];
  const mid = (X0 + X1) / 2;
  pale.box(X1 - X0, 0.5, L, '#cfc3a6', mid, Y + 1.55, 0);
  for (let k = 0; k < 4; k++) pale.box(X1 - X0, 1.3, 0.55, '#e0d4b6', mid, Y + 0.65, -6 + k * 4);
  for (let k = 0; k < 12; k++) pale.box(0.5, 1.05, L, '#d9cdaf', X0 + ((k + 0.5) * (X1 - X0)) / 12, Y + 0.775, 0);
  for (const x of [X0, X1]) pale.box(0.6, 2.3, L, '#ddd6c6', x, Y + 1.05, 0);
  for (const x of [-11.4, 9.5, 30.4]) {
    pale.box(1.25, Y + 0.2, 1.25, '#c5bba6', x, (Y + 0.2) / 2, 0);
    pale.box(2.4, 0.6, 2.4, '#d3c8ae', x, Y - 0.2, 0);
  }
  for (const x of [-10.2, 8.3]) pale.add(new THREE.CylinderGeometry(0.11, 0.11, L, 10).rotateX(Math.PI / 2).translate(x, Y - 0.2, 0), '#7e2a33');
  for (const x of [-5.5, 5.5, 13.5, 24.5]) tubes.box(0.22, 0.1, 1.5, '#fff4dc', x, Y - 0.01, 0);

  return { pier_cap: part(capped, mat.trim), pier_foot: part(foot, mat.trim), deck_pale: [...part(pale, mat.trim), ...part(tubes, mat.glow)], cone: part(cone), bollard: part(bollard), drum: part(drum), hoarding: part(hoarding), planter: part(planter), portal: part(portal) };
}
