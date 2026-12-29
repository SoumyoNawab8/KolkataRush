// Hero structures: Blender models set into the map, plus the race's own gantries.

import * as THREE from 'three';
import { GeoBuilder } from './geometry.js';
import { textPanel, checker } from './textures.js';
import { GROUND_Y } from './kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Biswa Bangla Gate over the Narkel Bagan crossing, with the furniture that stands around it. */
export function biswaBanglaGate(kit) {
  const { mat, track } = kit;
  const s = track.gateS;
  kit.prop('gate', 0, GROUND_Y + 0.1, 0);

  // Lettering on the gallery, repeated so that it reads from every approach.
  const word = textPanel(2048, 128, { items: [{ text: 'biswa bangla gate', size: 104, x: 0.32, y: 0.5, weight: 400, color: '#ffffff', max: 0.5 }, { text: 'বিশ্ব বাংলা গেট', bengali: true, size: 92, x: 0.8, y: 0.54, color: '#ffffff', max: 0.36 }] });
  const lit = kit.signMaterial(word, { transparent: true, boost: 1.1 });
  const arc = (Math.PI * 2) / 4;
  for (let i = 0; i < 4; i++) {
    const a = i * arc + 0.5;
    kit.mesh(new THREE.CylinderGeometry(30.62, 30.5, 2.1, 40, 1, true, a, arc * 0.86).translate(0, GROUND_Y + 27.3, 0), lit, { receive: false });
  }

  // The open junction itself: worn tarmac with a planted island in the middle.
  const disc = new THREE.CircleGeometry(70, 64).rotateX(-Math.PI / 2);
  const uv = disc.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 9, uv.getY(i) * 9);
  kit.mesh(disc, mat.plaza).position.set(0, GROUND_Y + 0.08, 0);

  const legs = [[-36, -32], [36, -32], [36, 32], [-36, 32]];
  for (const [x, z] of legs) kit.block(x, z, 6);
  kit.block(20.5, 16.5, 9);
  for (const [x, z] of [[-52, -44], [52, -40], [50, 46], [-50, 44]]) {
    kit.place('highmast', x, GROUND_Y, z, x, s);
    kit.block(x, z, 2);
    kit.lampSpots.push({ s, p: V(x, 25, z) });
  }
  kit.lampSpots.sort((a, b) => a.s - b.s);
  kit.place('booth_tall', -44, GROUND_Y, -30, 2.2, s);
  kit.block(-44, -30, 4);
  for (const [x, z, a] of [[48, 22, -1.2], [30, 52, 0.4], [-56, 30, 1.9]]) {
    kit.place('subway', x, GROUND_Y, z, a, s);
    kit.block(x, z, 7);
  }
  // The bundle of white rods stands on the wide median just north of the crossing.
  const p = track.P.at(s - 215, track.half + 0.32 + kit.medianGap[track.P.indexAt(s - 215)] / 2);
  kit.prop('sculpture', p.x, 0.1, p.z, 0.6);
  kit.block(p.x, p.z, 5);
}

/** Eco Park Gate 1: the copper ticket hall on its paved forecourt, right of the start line. */
export function ecoParkGate(kit, s) {
  const { mat, track } = kit;
  const { P, O } = track;
  const at = O.s[P.indexAt(s)];
  const p = O.at(at, 38);
  const yaw = p.heading + Math.PI / 2; // faces the road
  const g = kit.prop('ecopark', p.x, GROUND_Y + 0.12, p.z, yaw);
  const word = textPanel(1024, 200, { items: [{ text: 'ECO PARK', size: 168, x: 0.5, y: 0.52, max: 0.96 }] });
  const front = kit.mesh(new THREE.PlaneGeometry(13, 2.5), kit.signMaterial(word, { transparent: true }), { parent: g, receive: false });
  front.position.set(1.5, 6.05, 6.75);
  front.rotation.x = 0.1;
  const small = textPanel(1024, 110, { items: [{ text: 'ইকো পার্ক · গেট ১', bengali: true, size: 70, x: 0.27, color: '#ffd98a', max: 0.46 }, { text: 'TICKET COUNTER', size: 74, x: 0.75, y: 0.54, color: '#ffd98a', max: 0.46 }] });
  const sub = kit.mesh(new THREE.PlaneGeometry(9, 0.97), kit.signMaterial(small, { transparent: true }), { parent: g, receive: false });
  sub.position.set(-1.2, 4.12, 6.34);
  sub.rotation.x = 0.1;
  const lot = kit.mesh(new THREE.PlaneGeometry(74, 30).rotateX(-Math.PI / 2), mat.pavers, { parent: g });
  const uv = lot.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 30, uv.getY(i) * 12);
  lot.position.set(0, 0.02, 12);
  kit.block(p.x, p.z, 21);
  for (const [x, z] of [[-26, 16], [26, 16], [-30, 2], [30, 2]]) {
    const q = V(x, 0, z).applyMatrix4(g.matrixWorld);
    kit.block(q.x, q.z, 10);
  }
  for (const x of [-34, 34]) {
    const q = V(x, 0, 6).applyMatrix4(g.matrixWorld);
    kit.place('highmast', q.x, GROUND_Y, q.z, 0, s, 0.6);
  }
}

/** Technopolis on its real plot in Sector V, facing the road beyond the finish. */
export function technopolis(kit, x, z, yaw) {
  const { mat, track } = kit;
  const g = kit.prop('technopolis', x, GROUND_Y + 0.15, z, yaw);
  // Mirror glass in two blues, as in the Street View pictures: sea blue on the left, steel blue on the right, smoky below it.
  const tone = { left: new THREE.Color('#6fb0c6'), right: new THREE.Color('#a3b0c8'), low: new THREE.Color('#4a566b') };
  for (const m of g.children) {
    if (m.material !== mat.walls.blueGlass) continue;
    const p = m.geometry.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i += 3) {
      const [px, py] = [0, 1, 2].reduce((a, k) => [a[0] + p.getX(i + k) / 3, a[1] + p.getY(i + k) / 3], [0, 0]);
      for (let k = 0; k < 3; k++) (px < 1.5 ? tone.left : py < 14 ? tone.low : tone.right).toArray(col, (i + k) * 3);
    }
    m.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
    m.material = mat.mirror;
  }
  // What the front carries: pale bands on the right half, a steel truss under it, a rounded bay in the left one.
  const front = (px) => 19 - ((px - 3.5) * 4) / 36.5;
  const trim = new GeoBuilder();
  for (let i = 0; i < 9; i++) trim.box(19 - i * 0.7, 0.42, 0.3, '#e9eef2', 21 + i * 0.35, 20 + i * 3.5, front(21 + i * 0.35) + 0.16, 0, Math.atan(4 / 36.5));
  for (const y of [14.1, 17.2]) for (const d of [0.4, 3.2]) trim.bar([2, y, front(2) + d], [44, y, front(44) + d], 0.2, '#c9d0d5', 8);
  for (let k = 0; k < 14; k++) {
    const [a, b] = [2 + k * 3, 5 + k * 3];
    trim.bar([a, k % 2 ? 14.1 : 17.2, front(a) + 3.2], [b, k % 2 ? 17.2 : 14.1, front(b) + 3.2], 0.11, '#c9d0d5', 6);
    trim.bar([a, 14.1, front(a) + 0.4], [a, 14.1, front(a) + 3.2], 0.1, '#c9d0d5', 6);
  }
  trim.box(17, 0.6, 3, '#dfe6ea', -22, 27.4, 23.6, 0, -0.09);
  for (const e of [-1, 1]) trim.box(2.2, 21.4, 0.5, '#16202b', -22 + e * 6.6, 16.4, 22.75 + e * 0.6, 0, -0.09);
  kit.mesh(trim.build(), mat.trim, { cast: true, parent: g });
  const bay = new GeoBuilder();
  const round = new THREE.CylinderGeometry(5.6, 5.6, 21.4, 28, 1, true, -Math.PI / 2, Math.PI);
  for (let i = 0; i < round.attributes.uv.count; i++) round.attributes.uv.setXY(i, round.attributes.uv.getX(i) * 0.63, round.attributes.uv.getY(i) * 0.764);
  bay.put(round, '#6fb0c6', -22, 16.4, 22.4, 0, 0, 0, 1, 1, 0.42);
  kit.mesh(bay.build(), mat.mirror, { cast: true, parent: g });
  const word = textPanel(2048, 200, { items: [{ text: 'TECHNOPOLIS', size: 176, y: 0.54, color: '#ffffff', max: 0.96 }] });
  const lit = kit.signMaterial(word, { transparent: true });
  const top = kit.mesh(new THREE.PlaneGeometry(27, 2.9), lit, { parent: g, receive: false });
  top.position.set(-21, 57.5, 27.9);
  const entry = textPanel(1024, 128, { bg: '#143a78', items: [{ text: 'টেকনোপলিস', bengali: true, size: 78, x: 0.24, max: 0.4 }, { text: 'TECHNOPOLIS', size: 84, x: 0.73, y: 0.54, max: 0.46 }] });
  const e = kit.mesh(new THREE.PlaneGeometry(16, 2), kit.signMaterial(entry), { parent: g, receive: false });
  e.position.set(-2, 8, 33.1);
  const court = kit.mesh(new THREE.PlaneGeometry(108, 64).rotateX(-Math.PI / 2), mat.pavers, { parent: g });
  const uv = court.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 44, uv.getY(i) * 26);
  court.position.set(0, -0.02, 12);
  const s = track.P.project(x, z).s;
  for (const dx of [-28, 0, 28]) {
    const q = V(dx, 0, 2).applyMatrix4(g.matrixWorld);
    kit.block(q.x, q.z, 30);
  }
  for (const dx of [-46, -36, -26, 22, 32, 42]) {
    const q = V(dx, 0, 38).applyMatrix4(g.matrixWorld);
    if (track.clearance(q.x, q.z) > 6) kit.place('royal_palm', q.x, GROUND_Y + 0.1, q.z, dx, s, 1.05);
  }
}

/** Starting gantry with three lamp clusters. Returns a function that sets the light state 0..3. */
export function startGantry(kit, s) {
  const { mat, track } = kit;
  const g = kit.anchor(s, 0);
  const b = new GeoBuilder();
  const X = track.half + 1.3;
  for (const x of [-X, X]) {
    for (const [dx, dz] of [[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]]) b.bar([x + dx, 0, dz], [x + dx, 9.6, dz], 0.08, '#dfe4e8');
    for (let y = 0; y < 9; y += 1.2) {
      b.bar([x - 0.4, y, -0.4], [x + 0.4, y + 1.2, -0.4], 0.05, '#c2cad0', 5);
      b.bar([x + 0.4, y, 0.4], [x - 0.4, y + 1.2, 0.4], 0.05, '#c2cad0', 5);
    }
  }
  for (const y of [7, 9.6]) for (const z of [-0.4, 0.4]) b.bar([-X, y, z], [X, y, z], 0.08, '#dfe4e8');
  for (let i = 0; i < 16; i++) {
    const x0 = -X + (i / 16) * X * 2;
    const x1 = x0 + X / 8;
    b.bar([x0, i % 2 ? 9.6 : 7, -0.4], [x1, i % 2 ? 7 : 9.6, -0.4], 0.05, '#c2cad0', 5);
  }
  kit.mesh(b.build(), mat.metal, { cast: true, parent: g });

  const banner = textPanel(2048, 256, {
    bg: '#f7b90a',
    items: [
      { text: 'কলকাতা', bengali: true, size: 150, x: 0.17, y: 0.54, color: '#14305e', max: 0.3 },
      { text: 'KOLKATA RUSH', size: 168, x: 0.5, y: 0.54, color: '#14305e', max: 0.38 },
      { text: 'ECO PARK', size: 130, x: 0.84, y: 0.54, color: '#14305e', max: 0.24 },
    ],
  });
  const p = kit.mesh(new THREE.PlaneGeometry(X * 2 - 1, 2.1), kit.signMaterial(banner, { boost: 0.85 }), { parent: g });
  p.position.set(0, 8.3, -0.55);
  p.rotation.y = Math.PI;

  const housing = new GeoBuilder();
  housing.box(5.4, 1.7, 0.5, '#15181d', 0, 6.1, -0.4);
  for (const x of [1.65, 0, -1.65]) housing.cyl(0.72, 0.72, 0.3, '#2a2f36', x, 6.1, -0.72, 20, Math.PI / 2);
  kit.mesh(housing.build(), mat.paint, { cast: true, parent: g });
  const lamps = ['#ff0c06', '#ffa200', '#0aff48'].map((color, i) => {
    const m = new THREE.MeshBasicMaterial({ color: 0x101010 });
    const l = kit.mesh(new THREE.CircleGeometry(0.6, 24), m, { parent: g, receive: false });
    l.position.set(1.65 - i * 1.65, 6.1, -0.89);
    l.rotation.y = Math.PI;
    return { m, on: new THREE.Color(color).multiplyScalar(1.25), off: new THREE.Color(color).multiplyScalar(0.06) };
  });
  // Painted start line and grid boxes.
  const line = kit.mesh(new THREE.PlaneGeometry(track.half * 2 - 1.4, 1.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: checker(28, 3), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { parent: g });
  line.position.set(0, 0.1, 0);
  return (n) => lamps.forEach((l, i) => l.m.color.copy(n === i + 1 ? l.on : l.off));
}

/** Glowing chequered arch over the finish line. */
export function finishArch(kit, s) {
  const { mat, track } = kit;
  const g = kit.anchor(s, 0);
  const R = track.half + 1.7;
  const map = checker(4, 4);
  map.repeat.set(5, 1);
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI * (i / 24);
    pts.push(V(Math.sign(Math.cos(a)) * R * Math.pow(Math.abs(Math.cos(a)), 0.55), 11 * Math.pow(Math.sin(a), 0.7), 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const uvMap = map.clone();
  uvMap.repeat.set(12, 1);
  kit.mesh(new THREE.TubeGeometry(curve, 80, 0.75, 12), kit.signMaterial(uvMap, { boost: 1.05 }), { cast: true, receive: false, parent: g });
  const glow = new GeoBuilder();
  for (const z of [-0.8, 0.8]) glow.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(p.x * 0.965, p.y * 0.965, z))), 80, 0.1, 6), '#ffc21a');
  kit.mesh(glow.build(), mat.glow, { receive: false, parent: g });
  const label = textPanel(1024, 160, { bg: '#0d1b33', border: '#ffc21a', items: [{ text: 'FINISH', size: 104, x: 0.22, y: 0.55, max: 0.34 }, { text: 'TECHNOPOLIS', size: 104, x: 0.69, y: 0.55, color: '#ffc21a', max: 0.5 }] });
  const p = kit.mesh(new THREE.PlaneGeometry(11, 1.72), kit.signMaterial(label), { parent: g });
  p.position.set(0, 8.6, -0.9);
  p.rotation.y = Math.PI;
  const bar = new GeoBuilder();
  bar.box(13.4, 0.18, 0.5, '#c9d0d5', 0, 9.55, -0.5);
  bar.box(14.8, 0.18, 0.5, '#c9d0d5', 0, 7.65, -0.5);
  kit.mesh(bar.build(), mat.metal, { cast: true, parent: g });
  const line = kit.mesh(new THREE.PlaneGeometry(track.half * 2 - 1.4, 3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: checker(28, 6), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { parent: g });
  line.position.y = 0.1;
}
