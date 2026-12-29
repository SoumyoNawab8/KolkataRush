// What people have put beside the road: tea stalls, parked autos and scooters, boundary walls with painted lettering,
// feeder pillars and litter bins. All of it in code, all of it drawn as instances.

import * as THREE from 'three';
import { GeoBuilder, sweep } from './geometry.js';
import { PARKED } from '../vehicle/traffic.js';
import { GROUND_Y } from './kit.js';
import { BENGALI_FONT, SIGN_FONT } from './textures.js';
import { makeRng } from '../core/rng.js';

/** Bamboo and tarpaulin tea stall, front facing +z. */
function teaStall(tarp, cloth) {
  const b = new GeoBuilder();
  const cane = '#a88a52';
  for (const [x, z, h] of [[-1.2, 0.9, 2.1], [1.2, 0.9, 2.15], [-1.2, -0.8, 2.45], [1.2, -0.8, 2.5]]) b.bar([x, 0, z], [x * 1.02, h, z], 0.035, cane, 7);
  // Roof sheet sagging between its poles.
  const roof = new THREE.PlaneGeometry(3.0, 2.5, 8, 6).rotateX(-Math.PI / 2);
  const p = roof.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, 2.34 - p.getZ(i) * 0.19 - 0.1 * Math.cos((p.getX(i) / 1.5) * 1.5) * Math.cos((p.getZ(i) / 1.25) * 1.5) + 0.012 * Math.sin(p.getX(i) * 9));
  roof.computeVertexNormals();
  b.add(roof, tarp);
  b.add(roof.clone().scale(1, -1, 1).translate(0, 4.66, 0).rotateZ(0).scale(1, 1, 1), tarp);
  b.box(3.0, 0.22, 0.015, tarp, 0, 1.98, 1.24, 0.1);
  for (const z of [0.9, -0.8]) b.bar([-1.45, z > 0 ? 2.1 : 2.45, z], [1.45, z > 0 ? 2.15 : 2.5, z], 0.025, cane, 6);
  // Counter, shelves of biscuit jars, stove and kettle.
  b.box(2.1, 0.06, 0.6, '#8b6a45', 0, 0.86, 0.45);
  b.box(2.0, 0.8, 0.04, cloth, 0, 0.44, 0.72);
  for (const x of [-1, 1]) b.box(0.04, 0.8, 0.5, '#6f5233', x, 0.43, 0.45);
  b.box(2.2, 1.9, 0.03, '#5d6f7d', 0, 1.0, -0.82);
  for (const y of [1.25, 1.65]) b.box(1.9, 0.03, 0.24, '#7d5f3d', 0, y, -0.66);
  const JAR = ['#c98a3a', '#d8b25c', '#a5552a', '#e4d3a0', '#c43d2d', '#4f8f4a'];
  for (let i = 0; i < 7; i++) {
    b.cyl(0.07, 0.07, 0.17, JAR[i % 6], -0.84 + i * 0.27, 1.36, -0.66, 10);
    b.cyl(0.075, 0.075, 0.03, i % 2 ? '#c4231c' : '#1d5fae', -0.84 + i * 0.27, 1.455, -0.66, 10);
  }
  for (let i = 0; i < 9; i++) b.box(0.13, 0.2, 0.05, JAR[(i * 5) % 6], -0.85 + i * 0.21, 1.77, -0.66);
  b.cyl(0.17, 0.19, 0.24, '#3b3b3d', -0.6, 1.0, 0.42, 14);
  b.put(new THREE.SphereGeometry(0.13, 14, 10), '#b9bcc0', -0.6, 1.23, 0.42, 0, 0, 0, 1, 0.85, 1);
  b.bar([-0.5, 1.24, 0.42], [-0.36, 1.34, 0.42], 0.016, '#b9bcc0', 6);
  b.put(new THREE.TorusGeometry(0.1, 0.01, 6, 14, Math.PI), '#2a2b2d', -0.6, 1.31, 0.42);
  for (let i = 0; i < 6; i++) b.cyl(0.028, 0.02, 0.055, '#a9552f', 0.1 + (i % 3) * 0.08, 0.92, 0.36 + Math.floor(i / 3) * 0.09, 8); // clay cups
  for (let i = 0; i < 3; i++) b.cyl(0.085, 0.085, 0.26, JAR[i + 1], 0.52 + i * 0.2, 1.02, 0.4, 12);
  // Strips of sachets hanging from the front pole, two benches, a water drum.
  for (let i = 0; i < 9; i++) b.box(0.07, 0.5, 0.01, ['#c43d2d', '#d8b25c', '#2f7d46', '#2b5fae'][i % 4], -1.0 + i * 0.13, 1.74, 0.94, 0, i * 0.4);
  for (const [x, z] of [[-0.75, 1.75], [0.85, 1.6]]) {
    b.box(1.3, 0.05, 0.28, '#7a5b3a', x, 0.44, z);
    for (const e of [-0.52, 0.52]) b.box(0.05, 0.42, 0.24, '#694d30', x + e, 0.21, z);
  }
  b.cyl(0.25, 0.25, 0.7, '#1f62b8', 1.5, 0.35, 0.1, 16);
  return b;
}

/** Hero-style commuter motorcycle, about 2 m long, front towards +z. */
function motorcycle(paint) {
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
  b.box(0.24, 0.34, 0.4, '#33363a', 0, 0.42, 0.06);
  b.cyl(0.085, 0.1, 0.24, '#7d8286', 0, 0.62, 0.16, 12, 0.35);
  b.put(new THREE.SphereGeometry(0.2, 16, 12), paint, 0, 0.83, 0.17, 0.12, 0, 0, 0.78, 0.68, 1.45);
  b.box(0.24, 0.09, 0.7, '#17181a', 0, 0.81, -0.36, -0.05);
  b.box(0.2, 0.16, 0.42, paint, 0, 0.68, -0.44, 0.12);
  b.box(0.13, 0.03, 0.5, paint, 0, 0.62, 0.66, -0.1);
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

/** Bicycle leaning a little on its stand. */
function bicycle() {
  const b = new GeoBuilder();
  const frame = '#1d2a22';
  for (const z of [0.52, -0.52]) {
    b.put(new THREE.TorusGeometry(0.33, 0.018, 6, 26), '#151617', 0, 0.35, z, 0, Math.PI / 2);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI;
      b.bar([0, 0.35 + Math.cos(a) * 0.32, z + Math.sin(a) * 0.32], [0, 0.35 - Math.cos(a) * 0.32, z - Math.sin(a) * 0.32], 0.0035, '#a4a8ac', 3);
    }
  }
  const [head, seat, crank, back] = [[0, 0.88, 0.36], [0, 0.84, -0.16], [0, 0.32, -0.02], [0, 0.35, -0.52]];
  for (const [p, q] of [[head, seat], [head, crank], [seat, crank], [seat, back], [crank, back], [head, [0, 0.35, 0.52]]]) b.bar(p, q, 0.014, frame, 6);
  b.bar(seat, [0, 0.98, -0.2], 0.012, '#b9bdc1', 6);
  b.box(0.15, 0.06, 0.26, '#5a3a20', 0, 1.0, -0.2);
  b.bar(head, [0, 1.02, 0.34], 0.012, '#b9bdc1', 6);
  b.bar([-0.26, 1.03, 0.26], [0.26, 1.03, 0.26], 0.011, '#b9bdc1', 6);
  b.box(0.3, 0.02, 0.34, '#2b2d30', 0, 0.72, -0.56);
  b.box(0.05, 0.02, 0.4, frame, 0, 0.7, -0.6, 0.2);
  return b;
}

/** Cast litter bin on a post, as the development authority sets out in pairs, and the feeder pillar beside them. */
function bins() {
  const b = new GeoBuilder();
  for (const [x, c] of [[-0.3, '#1c7a3c'], [0.3, '#1f62b8']]) {
    b.cyl(0.2, 0.16, 0.6, c, x, 0.62, 0, 16);
    b.cyl(0.21, 0.21, 0.05, '#e9ecee', x, 0.94, 0, 16);
    b.box(0.2, 0.14, 0.01, '#f2f4f4', x, 0.66, 0.185, -0.07);
  }
  for (const x of [-0.56, 0.56]) b.bar([x, 0, 0], [x, 1.02, 0], 0.025, '#7f858a', 7);
  b.bar([-0.56, 0.92, 0], [0.56, 0.92, 0], 0.02, '#7f858a', 7);
  return b;
}

function feeder() {
  const b = new GeoBuilder();
  b.box(1.3, 0.25, 0.6, '#a19c92', 0, 0.12, 0);
  b.box(1.15, 1.35, 0.45, '#8f979b', 0, 0.92, 0);
  b.box(1.25, 0.06, 0.56, '#7b8387', 0, 1.63, 0);
  b.box(0.012, 1.25, 0.46, '#4d5356', 0, 0.92, 0.002);
  b.box(0.2, 0.2, 0.012, '#e8b21c', -0.3, 1.25, 0.23);
  b.box(0.05, 0.12, 0.02, '#33373a', 0.09, 0.95, 0.235);
  for (let i = 0; i < 5; i++) b.box(0.32, 0.015, 0.012, '#565d60', 0.3, 0.45 + i * 0.045, 0.23);
  return b;
}

/** Television dish on its bracket, facing the satellites low in the south. */
export function dish() {
  const b = new GeoBuilder();
  b.bar([0, 0, 0], [0, 0.55, 0], 0.025, '#8a8f93', 6);
  const bowl = new THREE.SphereGeometry(0.75, 14, 6, 0, Math.PI * 2, 0, 0.44).translate(0, -0.75, 0).rotateX(Math.PI + 0.9);
  b.add(bowl, '#c9cdd0', new THREE.Matrix4().makeTranslation(0, 0.68, 0.0));
  b.add(bowl.clone().scale(1, 1, 1).rotateY(0), '#aeb3b7', new THREE.Matrix4().makeTranslation(0, 0.675, -0.012));
  b.bar([0, 0.5, 0.05], [0, 0.95, 0.42], 0.01, '#55595d', 5);
  b.box(0.05, 0.05, 0.1, '#e2e4e6', 0, 0.95, 0.42);
  return b;
}

const ADVERTS = [
  ['#1c5fb0', '#ffffff', 'নিউ টাউন কোচিং সেন্টার'],
  ['#e8b21c', '#23201a', 'সবুজ শহর, সুন্দর শহর'],
  ['#b32622', '#fff4d6', 'মা তারা মিষ্টান্ন ভাণ্ডার'],
  ['#1d7440', '#ffffff', 'গাছ লাগান, প্রাণ বাঁচান'],
  ['#f2efe6', '#1c3f8a', 'রবীন্দ্র নৃত্য ও গানের স্কুল'],
  ['#f2efe6', '#a3231c', 'TO-LET  2 BHK / 3 BHK'],
];

/** Lettering painted straight on boundary walls. */
function wallPaint() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128 * ADVERTS.length;
  const g = c.getContext('2d');
  const rng = makeRng(12);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  ADVERTS.forEach(([bg, fg, text], i) => {
    const y = i * 128;
    g.fillStyle = bg;
    g.fillRect(4, y + 4, 1016, 120);
    g.fillStyle = fg;
    g.font = `700 74px ${/[a-z]/i.test(text) ? SIGN_FONT : BENGALI_FONT}`;
    g.fillText(text, 512, y + 68, 960);
    for (let k = 0; k < 900; k++) {
      g.fillStyle = `rgba(214,204,184,${rng.range(0.1, 0.6)})`;
      g.fillRect(rng() * 1024, y + rng() * 128, rng.range(1, 6), rng.range(1, 3));
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Sets out everything between two points of the route. */
export function streetLife(kit, from, to, { stalls = [] } = {}) {
  const { inst, mat } = kit;
  const { P, O, half } = kit.track;
  const rng = makeRng(808);
  const part = (b, material = mat.paint) => [{ geometry: b.build(), material }];
  const define = (name, b, material) => inst.define(name, part(b, material), { keep: true });
  define('stall_blue', teaStall('#2566b5', '#b7352b'));
  define('stall_black', teaStall('#2d3338', '#c9a648'));
  define('stall_orange', teaStall('#cf6a1e', '#2f6d47'));
  define('bike_red', motorcycle('#a3170f'), mat.vehicle);
  define('bike_black', motorcycle('#15171a'), mat.vehicle);
  define('bike_blue', motorcycle('#143c86'), mat.vehicle);
  define('bicycle', bicycle(), mat.vehicle);
  define('bins', bins());
  define('feeder', feeder());
  const tint = { hatch: ['#c9ccd0', '#8c1d18', '#23364f', '#ecebe6'] };
  for (const [name, make] of Object.entries(PARKED)) {
    const { body } = make();
    inst.define(`parked_${name}`, [{ geometry: body, material: mat.vehicle }], { keep: true });
  }

  const sides = [[P, -1, (i) => kit.openL(i)], [O, 1, (i) => kit.openR(i)]];
  /** Stands something at s (measured on P) on one side; yaw 0 faces the road. */
  const stand = (name, s, side, lat, yaw = 0, opts = {}, r = 0.8) => {
    const [path, sign, open] = sides[side];
    const i = P.indexAt(s);
    if (P.y[i] > 0.12 || open(i) || open(Math.min(P.n - 1, i + 2)) || open(Math.max(0, i - 2))) return false;
    const at = path === O ? O.s[i] : s;
    const p = path.at(at, sign * (half + lat));
    const paved = lat < 5; // the footpath, which runs on over any service road drawn beneath it
    if (kit.isBlocked(p.x, p.z, r) || (!paved && kit.onStreet(p.x, p.z) !== !!opts.street) || kit.inWater(p.x, p.z)) return false;
    kit.place(name, p.x, paved ? 0.2 : opts.street ? kit.streetY(p.x, p.z) : GROUND_Y, p.z, p.heading + (sign * Math.PI) / 2 + yaw, s, 1, opts);
    return p;
  };
  /** Where a service road begins beside the main one, or null. */
  const kerbside = (s, side) => {
    const [path, sign] = sides[side];
    const at = path === O ? O.s[P.indexAt(s)] : s;
    const on = (lat) => {
      const p = path.at(at, sign * (half + lat));
      return kit.onStreet(p.x, p.z);
    };
    for (let lat = 5.6; lat < 20; lat += 0.7) if (on(lat)) return on(lat + 2.6) ? lat + 1.3 : null;
    return null;
  };

  // Tea stalls with somebody's bikes in front. Remembered, so that people can gather there.
  kit.stalls = [];
  const spots = stalls.concat([]);
  for (let s = from + 60; s < to - 60; s += rng.range(110, 230)) spots.push([s, rng() < 0.6 ? 0 : 1]);
  for (const [s, side] of spots) {
    const p = stand(rng.pick(['stall_blue', 'stall_black', 'stall_orange']), s, side, 3.75, 0, {}, 1.6);
    if (!p) continue;
    kit.stalls.push({ s, side, x: p.x, z: p.z, heading: p.heading });
    kit.block(p.x, p.z, 1.9);
    const n = rng.int(1, 4);
    for (let k = 0; k < n; k++) stand(rng.pick(['bike_red', 'bike_black', 'bike_blue', 'bicycle']), s + 3 + k * 0.85, side, 3.7 + rng() * 0.4, rng.range(-0.25, 0.25), {}, 0.4);
  }
  // Vehicles left on the verge, bins and feeder pillars on the footpath.
  for (let s = from + 25; s < to - 25; s += rng.range(16, 42)) {
    const side = rng() < 0.55 ? 0 : 1;
    const k = rng();
    if (k < 0.2) stand('bins', s, side, 4.6);
    else if (k < 0.32) stand('feeder', s, side, 4.75);
    else if (k < 0.5) for (let j = 0, n = rng.int(2, 6); j < n; j++) stand(rng.pick(['bike_red', 'bike_black', 'bike_blue', 'bicycle', 'bike_black']), s + j * 0.8, side, 4.1, rng.range(-0.2, 0.2), {}, 0.4);
    else if (k < 0.72) {
      const kind = rng.pick(['taxi', 'hatch', 'hatch', 'auto']);
      const edge = kerbside(s, side);
      const turn = (rng() < 0.7 ? -1 : 1) * (Math.PI / 2) + rng.range(-0.06, 0.06);
      const paint = tint[kind] ? { color: new THREE.Color(rng.pick(tint[kind])) } : {};
      for (let j = 0, n = rng.int(1, 4); j < n; j++) {
        const p = stand(j ? `parked_${rng.pick(['taxi', 'hatch', 'auto'])}` : `parked_${kind}`, s + j * 5.4, side, edge ?? 7.6, turn, { ...paint, street: edge !== null }, 1.2);
        if (p) kit.block(p.x, p.z, 1.2);
      }
    }
  }

  // Boundary walls of the plots, broken by streets and buildings, with lettering painted on some panels.
  const art = new THREE.MeshStandardMaterial({ map: wallPaint(), roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const pictures = new GeoBuilder();
  for (const [path, sign] of sides) {
    const runs = [];
    for (let s = from; s < to; ) {
      const e = s + rng.range(40, 150);
      if (rng() < 0.48) runs.push([s, e, rng.range(1.5, 2.1), rng.int(0, 2)]);
      s = e + rng.range(4, 20);
    }
    const run = (s) => runs.find(([a, b]) => s >= a && s < b);
    const free = (i, lat) => {
      const s = P.s[i];
      const p = path.at(path === O ? O.s[i] : s, lat);
      return P.y[i] < 0.12 && kit.track.clearance(p.x, p.z) > 11 && !kit.isBlocked(p.x, p.z, 0.6) && !kit.onStreet(p.x, p.z) && !kit.inWater(p.x, p.z);
    };
    // Each plot sets its wall back to wherever there is room for most of it.
    const setback = (r) => {
      const [i0, i1] = [P.indexAt(r[0]), P.indexAt(Math.min(to, r[1]))];
      let best = [0, 13.4];
      for (const d of [13.4, 17, 21, 26, 32]) {
        let n = 0;
        for (let i = i0; i < i1; i += 2) if (free(i, sign * (half + d))) n++;
        if (n > best[0] * 1.25) best = [n, d];
      }
      return sign * (half + best[1]);
    };
    for (const r of runs) r.push(setback(r));
    const clear = new Uint8Array(P.n);
    for (let i = 0; i < P.n; i++) {
      const r = run(P.s[i]);
      clear[i] = r && free(i, r[4]) ? 1 : 0;
    }
    const g = GROUND_Y;
    const profile = (i) => {
      const r = run(P.s[i]);
      const h = g + (r?.[2] ?? 1.8);
      const lat = r?.[4] ?? sign * (half + 13.4);
      return [[lat - 0.12, g - 0.3], [lat - 0.12, h], [lat - 0.19, h], [lat - 0.19, h + 0.09], [lat + 0.19, h + 0.09], [lat + 0.19, h], [lat + 0.12, h], [lat + 0.12, g - 0.3]];
    };
    kit.mesh(sweep(path, (i) => profile(i), { vScale: 5, uScale: 5, skip: (i) => !clear[i] || !clear[Math.min(P.n - 1, i + 1)] || run(P.s[i]) !== run(P.s[Math.min(P.n - 1, i + 1)]) }), mat.plaster, { cast: true });
    for (let s = from + 10; s < to; s += rng.range(14, 46)) {
      const i = P.indexAt(s);
      const len = rng.range(5, 8);
      let ok = true;
      for (let k = -3; k <= 3; k++) ok = ok && clear[P.indexAt(s + (k * len) / 5)];
      if (!ok || run(s - len / 2) !== run(s + len / 2)) continue;
      const lat = run(s)[4];
      const p = path.at(path === O ? O.s[i] : s, lat - sign * 0.135);
      const row = rng.int(0, ADVERTS.length - 1);
      const q = new THREE.PlaneGeometry(len, 1.05);
      const uv = q.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (row + 1 - uv.getY(k)) / ADVERTS.length);
      const face = Math.atan2(-sign * p.rx, -sign * p.rz);
      pictures.add(q, '#ffffff', new THREE.Matrix4().makeRotationY(face).setPosition(p.x, g + 0.85, p.z));
    }
  }
  if (!pictures.empty) kit.mesh(pictures.build(), art);
}
