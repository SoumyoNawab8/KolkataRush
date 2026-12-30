// More real places along the route, found by laying the map over satellite pictures and looking at each gap from the road:
// Viveka Tirtha, the round-cornered office by the canal, City Square with its clock tower, the filling station, a
// half-built block, and the garden corner by Biswa Bangla Gate. Names of companies are invented or left out.

import * as THREE from 'three';
import { GeoBuilder, sweep } from './geometry.js';
import { textPanel } from './textures.js';
import { GROUND_Y } from './kit.js';
import { Site, panel, prism } from './places.js';

/** Building site at a point of the map. turn: 0 has local +z towards the road; 'along' has +z in the driving direction. */
function siteAt(kit, x, z, { turn = 0, reach = 200, y = GROUND_Y } = {}) {
  const p = kit.track.P.project(x, z);
  const yaw = turn === 'along' ? 0 : (p.lat > 0 ? Math.PI / 2 : -Math.PI / 2) + turn;
  return new Site(kit, p.s, p.lat, { yaw, reach, y });
}

/** Round-headed opening: a pane with a raised stone surround, facing +z. */
function arch(glass, stone, x, y, z, w, h, frame, pane, ry = 0) {
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  const shape = (e) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2 - e, 0).lineTo(w / 2 + e, 0).lineTo(w / 2 + e, h - w / 2);
    s.absarc(0, h - w / 2, w / 2 + e, 0, Math.PI, false);
    return s;
  };
  stone.add(new THREE.ExtrudeGeometry(shape(0.32), { depth: 0.22, bevelEnabled: false, curveSegments: 8 }), frame, m);
  glass.add(new THREE.ExtrudeGeometry(shape(0), { depth: 0.27, bevelEnabled: false, curveSegments: 8 }), pane, m);
  for (const u of [-w / 6, w / 6]) stone.add(new THREE.BoxGeometry(0.07, h - 0.4, 0.04).translate(u, h / 2, 0.29), '#e8e4da', m);
  for (let v = 1.1; v < h - 0.5; v += 1.1) stone.add(new THREE.BoxGeometry(w - 0.1, 0.07, 0.04).translate(0, v, 0.29), '#e8e4da', m);
}

/** Ramakrishna Mission's Viveka Tirtha: pink sandstone, two tiers of tall arched windows and a pediment, behind a low wall. */
export function vivekaTirtha(kit, x, z) {
  const g = siteAt(kit, x, z, { reach: 320 });
  const b = g.on('trim');
  const glass = g.on('facadeRing');
  const [W, D, H] = [62, 40, 15.5];
  const [stone, dark, light, pane] = ['#cfb3a3', '#b99785', '#dcc6b8', '#4f8f9d'];
  b.box(W, H, D, stone, 0, H / 2, 0);
  b.box(W + 1, 1.3, D + 1, dark, 0, 0.65, 0);
  for (const [y, h, out, c] of [[7.6, 0.55, 0.5, light], [8.25, 0.2, 0.8, dark], [H - 1.9, 0.5, 0.5, light], [H - 0.35, 0.7, 1.1, light]]) b.box(W + out * 2, h, D + out * 2, c, 0, y, 0);
  // Joints of the ashlar.
  for (let y = 2.1; y < H - 2; y += 0.95) b.box(W + 0.06, 0.05, D + 0.06, dark, 0, y, 0);
  // The middle steps forward under a pediment, with flat pillars between its windows.
  const m = 24;
  b.box(m, H + 0.4, 3, stone, 0, (H + 0.4) / 2, D / 2 + 1.5);
  b.box(m + 1.4, 0.7, 4, light, 0, H + 0.4, D / 2 + 1.5);
  const gable = new THREE.Shape().moveTo(-m / 2 - 0.7, 0).lineTo(m / 2 + 0.7, 0).lineTo(0, 4.2);
  b.add(new THREE.ExtrudeGeometry(gable, { depth: 3.4, bevelEnabled: false }).translate(0, H + 0.75, D / 2 - 0.4), stone);
  for (const s of [-1, 1]) b.bar([s * (m / 2 + 0.7), H + 0.85, D / 2 + 3.1], [0, H + 5.05, D / 2 + 3.1], 0.24, light, 6);
  for (let i = 0; i <= 5; i++) b.box(0.9, H - 1, 0.4, light, -m / 2 + 0.6 + (i * (m - 1.2)) / 5, H / 2, D / 2 + 3.15);
  for (let i = 0; i < 5; i++) for (const y of [1.6, 9]) arch(glass, b, -m / 2 + 2.9 + i * 4.55, y, D / 2 + 3, 2.5, y < 2 ? 5.2 : 4.4, light, pane);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (const y of [1.6, 9]) arch(glass, b, s * (m / 2 + 3 + i * 4.6), y, D / 2, 2.4, y < 2 ? 5 : 4.2, light, pane);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) for (const y of [1.6, 9]) arch(glass, b, (s * W) / 2, y, -D / 2 + 4 + i * 5.3, 2.2, 4.2, light, pane, (s * Math.PI) / 2);
  g.sign(textPanel(1024, 160, { items: [{ text: 'বিবেক তীর্থ', bengali: true, size: 120, y: 0.54, color: '#6d3f2c' }] }), 10, 1.56, 0, H - 1.05, D / 2 + 3.4, 0, { transparent: true, boost: 1 });
  // Steps, forecourt, and the wall along the footpath.
  for (let i = 0; i < 5; i++) b.box(m - i * 0.8, 0.26, 4 - i * 0.7, light, 0, 0.13 + i * 0.26, D / 2 + 5 - i * 0.35);
  b.box(W + 12, 0.1, 26, '#bfb3a4', 0, 0.02, D / 2 + 13);
  for (const s of [-1, 1]) {
    b.box(W / 2 - 1, 1.5, 0.3, '#d3a18c', s * (W / 4 + 5.5), 0.75, D / 2 + 27);
    b.box(W / 2 - 0.6, 0.14, 0.46, light, s * (W / 4 + 5.5), 1.55, D / 2 + 27);
    b.box(1, 2.6, 1, stone, s * 5.4, 1.3, D / 2 + 27);
    b.put(new THREE.SphereGeometry(0.42, 10, 8), light, s * 5.4, 3, D / 2 + 27);
  }
  for (const dx of [-22, 0, 22]) g.block(dx, 0, 22);
  g.done();
}

/** The drum at the corner of the big office before the canal: pale panels in a net of blue ribs. Its wings are ordinary footprints. */
export function cornerDrum(kit, x, z) {
  const g = siteAt(kit, x, z, { reach: 420 });
  const b = g.on('trim');
  const glass = g.on('facadeRing');
  const [R, H] = [10.6, 39];
  glass.add(new THREE.CylinderGeometry(R, R, H, 48).translate(0, H / 2, 0), '#9fb3c0');
  for (let f = 0; f < 6; f++) {
    const y = (f * H) / 6;
    b.add(new THREE.CylinderGeometry(R + 0.12, R + 0.12, 4.6, 48, 1, true).translate(0, y + 3.1, 0), '#d5dde1');
    b.add(new THREE.CylinderGeometry(R + 0.3, R + 0.3, 0.55, 48).translate(0, y + 0.3, 0), '#2d62b4');
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.box(0.5, H, 0.5, '#2d62b4', Math.sin(a) * (R + 0.15), H / 2, Math.cos(a) * (R + 0.15), 0, a);
  }
  b.add(new THREE.CylinderGeometry(R + 0.5, R + 0.5, 1.4, 48).translate(0, H + 0.5, 0), '#e8edf0');
  g.block(0, 0, 12);
  g.done();
}

/** The long office behind the filling station: dark glass between tall white piers under a deep white eave, in two wings that step back. */
export function pierOffice(kit, x, z) {
  const g = siteAt(kit, x, z, { reach: 420 });
  const b = g.on('trim');
  const glass = g.on('facadeRing');
  const [white, shade, pane, line] = ['#eef1f0', '#c9cfd0', '#4d7f88', '#a9bcc0'];
  const [floors, high] = [6, 4.5];
  // [middle, length, depth, how far the front stands out, bays, eave above the last floor]
  for (const [cx, w, d, out, bays, up] of [[-28, 36, 24, 0, 5, 0], [18, 56, 27, 3, 7, 1.6]]) {
    const H = floors * high + up;
    const front = 12 + out;
    glass.box(w, H, d, pane, cx, H / 2, front - d / 2);
    for (let f = 1; f < floors; f++) {
      b.box(w + 0.1, 0.55, d + 0.1, line, cx, f * high, front - d / 2);
      b.box(w + 0.04, 0.09, d + 0.04, line, cx, f * high + 2.4, front - d / 2);
    }
    for (let i = 0; i <= bays; i++) {
      const px = cx - w / 2 + (i * w) / bays;
      b.box(1.15, H, 1.5, white, px, H / 2, front + 0.55);
      b.box(1.15, H, 1, white, px, H / 2, front - d - 0.3);
      if (i < bays) for (const k of [1, 2, 3]) b.box(0.1, H, 0.12, line, px + (k * w) / bays / 4, H / 2, front + 0.03);
    }
    for (const s of [-1, 1]) for (const k of [0.33, 0.66]) b.box(0.8, H, 1.1, white, cx + (s * w) / 2, H / 2, front - d * k);
    b.box(w + 3, 1.5, d + 4, white, cx, H + 0.6, front - d / 2 + 0.6);
    b.box(w + 2.2, 0.25, d + 3.2, shade, cx, H - 0.28, front - d / 2 + 0.6);
    b.box(w + 1.2, 1.1, d + 1.2, shade, cx, 0.55, front - d / 2);
  }
  // Stair heads on the roof, a plant screen and two aerials.
  const top = floors * high;
  b.box(9, 6.4, 8, white, 22, top + 5, 0);
  b.box(1.2, 1.2, 0.1, '#50606a', 22, top + 6, 4.03);
  b.box(6, 4.4, 7, white, -2, top + 4, -2);
  for (const dx of [-44, -40.5]) {
    b.bar([dx, top + 1, 8], [dx, top + 6, 8], 0.09, '#d8dcdc', 6);
    for (const y of [3.4, 5]) b.box(0.4, 1.3, 0.25, '#e8ecec', dx + 0.3, top + y, 8);
  }
  // Glazed entrance under a porch, and the lawn before it.
  b.box(13, 0.5, 6, white, 18, 4.4, 18.6);
  for (const s of [-1, 1]) b.box(0.6, 4.2, 0.6, white, 18 + s * 5.6, 2.1, 20.8);
  for (const dx of [-32, 0, 32]) g.block(dx, 0, 20);
  g.done();
}

/** Bare concrete frame of a block that nobody has finished. */
export function concreteFrame(kit, x, z, { w = 30, d = 21, floors = 8, turn = 0 } = {}) {
  const g = siteAt(kit, x, z, { reach: 320, turn });
  const b = g.on('trim');
  const [nx, nz] = [Math.round(w / 6), Math.round(d / 7)];
  for (let f = 0; f <= floors; f++) {
    b.box(w + 1.6, 0.32, d + 1.6, f % 2 ? '#b0a99c' : '#a49d90', 0, f * 3.4 + 0.1, 0);
    if (f === floors) break;
    for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) if (i % nx === 0 || k % nz === 0 || f === 0) b.box(0.55, 3.1, 0.55, '#9a9386', -w / 2 + (i * w) / nx, f * 3.4 + 1.8, -d / 2 + (k * d) / nz);
    // Here and there a brick wall has been filled in.
    for (let i = 0; i < nx; i++) if ((f * 7 + i * 5) % 6 < (f < 3 ? 3 : 1)) b.box(w / nx - 0.6, 2.9, 0.22, '#a5654b', -w / 2 + ((i + 0.5) * w) / nx, f * 3.4 + 1.75, d / 2 - 0.1);
    b.box(6, 3, 5, '#8c8579', 2, f * 3.4 + 1.8, 0);
  }
  for (let i = 0; i <= nx; i++) for (const k of [0, nz]) for (const o of [-0.16, 0.16]) b.bar([-w / 2 + (i * w) / nx + o, floors * 3.4, -d / 2 + (k * d) / nz], [-w / 2 + (i * w) / nx + o * 2, floors * 3.4 + 1.5, -d / 2 + (k * d) / nz], 0.035, '#6a3f2a', 4);
  g.block(0, 0, 15);
  g.done();
}

/** Painted panels in the manner of Bengal's scroll painters. Four designs in one picture, side by side. */
function folkArt() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  const blob = (x, y, rx, ry, a, fill) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, a, 0, 7);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = '#16181c';
    g.lineWidth = 3;
    g.stroke();
  };
  const flower = (x, y, r, a, b) => {
    for (let i = 0; i < 8; i++) blob(x + Math.cos(i * 0.785) * r, y + Math.sin(i * 0.785) * r, r * 0.62, r * 0.32, i * 0.785, i % 2 ? a : b);
    blob(x, y, r * 0.42, r * 0.42, 0, '#ffd23a');
  };
  const eye = (x, y, r) => {
    blob(x, y, r, r * 0.62, 0, '#fffdf4');
    blob(x, y, r * 0.36, r * 0.42, 0, '#16181c');
  };
  const back = ['#1d74c4', '#0f8a83', '#c93a2b', '#2a4fae'];
  for (let k = 0; k < 4; k++) {
    g.save();
    g.beginPath();
    g.rect(k * 256, 0, 256, 512);
    g.clip();
    g.translate(k * 256, 0);
    g.fillStyle = back[k];
    g.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 26; i++) blob(((i * 97) % 240) + 8, ((i * 173) % 490) + 11, 5, 5, 0, ['#ffd23a', '#fffdf4', '#f28a1c'][i % 3]);
    if (k === 0) { // fish
      for (const [y, d, f] of [[130, 1, '#f28a1c'], [262, -1, '#e23f6d'], [392, 1, '#7cc243']]) {
        g.save();
        g.translate(128, y);
        g.scale(d, 1);
        blob(-88, 0, 34, 15, 0.8, '#ffd23a');
        blob(-88, 0, 34, 15, -0.8, '#ffd23a');
        blob(0, 0, 84, 42, 0, f);
        for (let i = -2; i < 3; i++) for (let j = -1; j < 2; j++) blob(i * 23 - 12, j * 19, 11, 9, 0, i + j & 1 ? '#fffdf4' : '#1f9fae');
        eye(58, -8, 15);
        g.restore();
      }
    } else if (k === 1) { // peacock
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI * (0.08 + (i / 8) * 0.84);
        blob(128 + Math.cos(a) * 88, 250 + Math.sin(a) * 140, 58, 19, a, i % 2 ? '#2fa84f' : '#1b5fc0');
        blob(128 + Math.cos(a) * 112, 250 + Math.sin(a) * 180, 13, 13, 0, '#ffd23a');
        blob(128 + Math.cos(a) * 112, 250 + Math.sin(a) * 180, 6, 6, 0, '#c93a2b');
      }
      blob(128, 330, 46, 74, 0, '#1b5fc0');
      blob(128, 224, 23, 46, 0, '#1b5fc0');
      eye(128, 196, 13);
      flower(60, 452, 26, '#e23f6d', '#fffdf4');
      flower(196, 452, 26, '#f28a1c', '#fffdf4');
    } else if (k === 2) { // owl
      blob(128, 292, 82, 138, 0, '#f2b21c');
      for (let j = 0; j < 5; j++) for (let i = -2; i < 3; i++) blob(128 + i * 27 + (j % 2) * 12, 292 + j * 27, 13, 11, 0, j % 2 ? '#fffdf4' : '#0f8a83');
      blob(56, 306, 21, 92, 0.18, '#1b5fc0');
      blob(200, 306, 21, 92, -0.18, '#1b5fc0');
      eye(96, 218, 34);
      eye(160, 218, 34);
      blob(128, 250, 9, 18, 0, '#c93a2b');
      flower(128, 82, 34, '#e23f6d', '#fffdf4');
    } else { // lotus and leaves
      flower(128, 128, 62, '#e23f6d', '#f6a3bd');
      for (let i = 0; i < 6; i++) blob(i % 2 ? 188 : 68, 250 + i * 32, 48, 15, i % 2 ? -0.5 : 0.5, i % 3 ? '#2fa84f' : '#7cc243');
      blob(128, 372, 7, 122, 0, '#1d6b38');
    }
    g.lineWidth = 16;
    g.strokeStyle = '#ffd23a';
    g.strokeRect(8, 8, 240, 496);
    g.fillStyle = '#c93a2b';
    for (let y = 12; y < 500; y += 24) for (const x of [2, 242]) g.fillRect(x, y, 12, 11);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Front and back of a board showing design k. */
function board(b, k, w, h, m) {
  for (const r of [0, Math.PI]) {
    const q = new THREE.PlaneGeometry(w, h).translate(0, 0, 0.04).rotateY(r);
    const uv = q.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setX(i, (k + uv.getX(i)) / 4);
    b.add(q, '#ffffff', m);
  }
}

/** The striped clock tower of City Square: white foot, bands of black and gold, a dial on each side and an open lantern. */
function clockTower(kit, x, z) {
  const g = siteAt(kit, x, z, { reach: 420 });
  const b = g.on('trim');
  const n = 14;
  const wide = (y) => 5.4 - y * 0.078; // it narrows a little on the way up
  const flat = (q) => { const e = q.toNonIndexed(); e.computeVertexNormals(); return e; };
  const slab = (y0, y1, c, out = 0) => b.add(flat(new THREE.CylinderGeometry((wide(y1) + out) / Math.SQRT2, (wide(y0) + out) / Math.SQRT2, y1 - y0, 4).rotateY(Math.PI / 4).translate(0, (y0 + y1) / 2, 0)), c);
  b.box(9, 0.5, 9, '#b9b2a4', 0, 0.25, 0);
  b.box(7.4, 0.5, 7.4, '#cfc8ba', 0, 0.7, 0);
  slab(0.9, 6.2, '#e9e6dc');
  b.box(1.6, 2.6, 0.2, '#4a3527', 0, 2.2, 2.62);
  for (let i = 0; i < n; i++) slab(6.2 + i * 0.93, 6.2 + (i + 1) * 0.93, i % 4 < 2 ? '#1d1e22' : '#d6a92c', i % 4 < 2 ? 0 : 0.05);
  slab(19.2, 19.7, '#e9e6dc', 0.8);
  for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.box(0.55, 2.3, 0.55, '#1d1e22', i * 1.55, 20.8, k * 1.55);
  b.box(5.4, 0.35, 5.4, '#2a2b2f', 0, 22.1, 0);
  b.box(4.2, 0.3, 4.2, '#d6a92c', 0, 22.4, 0);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const q = c.getContext('2d');
  q.translate(128, 128);
  const disc = (r, f) => { q.beginPath(); q.arc(0, 0, r, 0, 7); q.fillStyle = f; q.fill(); };
  disc(126, '#c79a22');
  disc(114, '#fbf7ea');
  q.fillStyle = '#17181c';
  q.textAlign = 'center';
  q.textBaseline = 'middle';
  q.font = '700 32px sans-serif';
  ['১২', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯', '১০', '১১'].forEach((t, i) => q.fillText(t, Math.sin(i * 0.5236) * 90, -Math.cos(i * 0.5236) * 90));
  for (const [a, l, w] of [[4.62, 52, 11], [0.72, 80, 7]]) {
    q.save();
    q.rotate(a);
    q.fillRect(-w / 2, -l, w, l + 12);
    q.restore();
  }
  const dial = new THREE.CanvasTexture(c);
  dial.colorSpace = THREE.SRGBColorSpace;
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const r = wide(16.6) / 2 + 0.12;
    b.box(3.5, 3.5, 0.12, '#e9e6dc', Math.sin(a) * (r - 0.02), 16.6, Math.cos(a) * (r - 0.02), 0, a);
    g.sign(dial, 3, 3, Math.sin(a) * (r + 0.08), 16.6, Math.cos(a) * (r + 0.08), a, { transparent: true, boost: 1 });
  }
  g.block(0, 0, 7);
  g.done();
}

/** Where the road crosses the canal: low parapets in blue and stone-coloured blocks with a rail on blue posts, along all four edges. */
export function canalBridge(kit, from, to) {
  const { P, O, half } = kit.track;
  const b = new GeoBuilder();
  const step = 1.45;
  const [blue, stone, rail] = ['#3a4c86', '#bdb196', '#b8b3a4'];
  // The other carriageway is a little longer or shorter; its points lie as far apart as the samples do.
  const across = (s) => {
    const i = Math.min(P.n - 2, P.indexAt(s));
    return O.s[i] + ((s - P.s[i]) * (O.s[i + 1] - O.s[i])) / (P.s[i + 1] - P.s[i]);
  };
  for (const [path, lat] of [[P, -half - 0.62], [P, half + 0.5], [O, -half - 0.5], [O, half + 0.62]]) {
    let k = 0;
    for (let s = from; s < to; s += step, k++) {
      const p = path.at(path === O ? across(s) : s, lat);
      const m = new THREE.Matrix4().makeRotationY(p.heading).setPosition(p.x, p.y, p.z);
      const put = (w, h, l, color, y, z = 0) => b.add(new THREE.BoxGeometry(w, h, l), color, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, y, z)));
      put(0.42, 0.72, step + 0.03, k % 2 ? blue : stone, 0.36);
      put(0.17, 0.17, step + 0.01, rail, 1.02);
      if (k % 2) put(0.24, 0.5, 0.26, blue, 0.95);
    }
  }
  kit.chunk(b.build(), kit.mat.trim, from - 260, to + 260, { cast: true });
  for (let s = from; s < to; s += 3) for (const [path, sign] of [[P, -1], [O, 1]]) {
    const p = path.at(path === O ? O.s[P.indexAt(s)] : s, sign * (half + 4));
    kit.block(p.x, p.z, 2.4);
  }
}

/** Park across from the gate: a grass mound with pale concrete stools and flower beds on it, behind a dark palisade on a low wall. */
export function moundGarden(kit, s, lat, fence) {
  const { P } = kit.track;
  const { rng } = kit;
  const c = P.at(s, lat);
  const [R, H] = [15, 3.5];
  const high = (r) => H * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, r / R))) ** 0.8;
  const g = new THREE.RingGeometry(0.01, R, 40, 12).rotateX(-Math.PI / 2);
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    a.setY(i, high(Math.hypot(a.getX(i), a.getZ(i))) - 0.05);
    g.attributes.uv.setXY(i, a.getX(i) / 6, a.getZ(i) / 6);
  }
  g.computeVertexNormals();
  kit.chunk(g.translate(c.x, GROUND_Y, c.z), kit.mat.grass, s - 260, s + 260);
  const b = new GeoBuilder();
  for (let i = 0; i < 17; i++) {
    const [t, r] = [i * 2.4, 2.5 + ((i * 5.3) % 10)];
    const [x, z] = [c.x + Math.sin(t) * r, c.z + Math.cos(t) * r];
    b.add(new THREE.CylinderGeometry(0.36, 0.56, 1.25, 4).rotateY(t).translate(x, GROUND_Y + high(r) + 0.55, z), '#dcdad2');
    for (let k = 0; k < 3; k++) kit.place(rng() < 0.3 ? 'flower_shrub' : 'shrub', x + rng.range(-2, 2), GROUND_Y + high(r) - 0.15, z + rng.range(-2, 2), rng() * 6.28, s, rng.range(0.35, 0.6));
  }
  kit.block(c.x, c.z, R);
  const [from, to, line] = fence;
  for (let q = from; q < to; q += 0.24) {
    const p = P.at(q, line);
    const m = new THREE.Matrix4().makeRotationY(p.heading).setPosition(p.x, GROUND_Y, p.z);
    b.add(new THREE.BoxGeometry(0.05, 1.35, 0.1), '#37342c', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.15, 0)));
    const k = Math.round((q - from) / 0.24);
    if (k % 10 === 0) {
      const l = Math.min(2.41, to - q);
      b.add(new THREE.BoxGeometry(0.3, 0.55, l), '#b9c6c6', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.24, l / 2)));
      for (const y of [0.75, 1.6]) b.add(new THREE.BoxGeometry(0.04, 0.05, l), '#37342c', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, y, l / 2)));
      kit.block(p.x, p.z, 1.4);
    }
  }
  kit.chunk(b.build(), kit.mat.trim, s - 220, s + 220, { cast: true });
}

/** Cream hall with a tilted sheet roof and green squares on its walls, half hidden by creepers, at the foot of the gate. */
export function gateHall(kit, s, lat) {
  const g = new Site(kit, s, lat, { yaw: lat > 0 ? Math.PI / 2 : -Math.PI / 2, reach: 210 });
  const b = g.on('trim');
  const [W, D, lo, hi] = [15, 9, 5.2, 6.9];
  const [cream, green, roof] = ['#ddd6bd', '#7f9a3a', '#6d6a60'];
  b.add(prism([[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]], 0, [lo, hi, hi, lo]), cream);
  b.box(Math.hypot(W + 1.6, hi - lo), 0.18, D + 1.8, roof, 0, (lo + hi) / 2 + 0.12, 0, 0, 0, Math.atan2(hi - lo, W));
  for (let i = -8; i <= 8; i++) b.box(0.07, 0.07, D + 1.84, '#57544c', i * 0.95, (lo + hi) / 2 + 0.24 + (i * 0.95 * (hi - lo)) / W, 0);
  b.box(W + 0.1, 0.22, D + 0.1, green, 0, 3.1, 0);
  for (const x of [-5.6, -1, 5.4]) {
    for (const [r, t] of [[1.9, 0.16], [1.1, 0.14]]) for (const e of [-1, 1]) {
      b.box(r, t, 0.06, green, x, 1.5 + (e * r) / 2, D / 2 + 0.03);
      b.box(t, r, 0.06, green, x + (e * r) / 2, 1.5, D / 2 + 0.03);
    }
  }
  for (const x of [-3.3, 2.2]) {
    g.on('facadeRing').box(1.9, 1.7, 0.1, '#3e4a48', x, 1.6, D / 2 + 0.02);
    b.box(2.2, 0.12, 0.3, '#efeadb', x, 2.55, D / 2 + 0.12);
  }
  b.box(0.9, 0.62, 0.4, '#d9d9d4', -4.4, 3.9, D / 2 + 0.2);
  for (let i = 0; i < 9; i++) {
    const p = g.world(3.2 + (i % 3) * 1.6, 0, D / 2 + 0.7);
    kit.place('shrub', p.x, GROUND_Y + Math.floor(i / 3) * 1.25, p.z, i, s, 0.75);
  }
  g.block(0, 0, 8.6);
  g.done();
}

/**
 * Land cleared for building across the road: bare earth right up to the footpath, a sandy track where the service road will be,
 * heaps of soil and stacks of paving blocks. Nothing is planted on it.
 */
export function clearedGround(kit, from, to, depth = 92) {
  const { O, P, half } = kit.track;
  const { rng } = kit;
  const near = half + 6.2;
  const shut = (i) => P.s[i] < from || P.s[i] > to || kit.openR(i);
  // Its edges run down into the ordinary ground, also beside the streets that cross it.
  const room = new Float32Array(P.n);
  for (let i = 1; i < P.n; i++) room[i] = shut(i) ? 0 : room[i - 1] + P.s[i] - P.s[i - 1];
  for (let i = P.n - 2; i >= 0; i--) room[i] = shut(i) ? 0 : Math.min(room[i], room[i + 1] + P.s[i + 1] - P.s[i]);
  const top = (i) => GROUND_Y - 0.06 + 0.56 * Math.min(1, room[i] / 9);
  const profile = (i) => [[near - 1.1, top(i) - 0.02], [near + 6, top(i)], [near + 26, top(i) + 0.03], [half + depth, top(i)], [half + depth + 7, GROUND_Y - 0.1]];
  kit.mesh(sweep(O, profile, { vScale: 9, uScale: 9, skip: (i) => shut(i) || shut(Math.min(P.n - 1, i + 1)) }), kit.mat.dirt);
  for (let s = from; s < to; s += 8) {
    const i = P.indexAt(s);
    if (shut(i)) continue;
    for (const lat of [3.6, 10, 20, 30, 40, 50, 60, 70, 80]) {
      const p = O.at(O.s[i], half + lat);
      kit.block(p.x, p.z, lat < 5 ? 4 : 6.5);
    }
  }
  const heaps = new GeoBuilder();
  const soil = new GeoBuilder();
  const lie = (s, lat, y = 0) => {
    const i = P.indexAt(s);
    const p = O.at(O.s[i], half + lat);
    return room[i] > 12 && !kit.onStreet(p.x, p.z) ? new THREE.Matrix4().makeRotationY(p.heading + rng.range(-0.3, 0.3)).setPosition(p.x, (lat < 6 ? 0.2 : top(i)) + y, p.z) : null;
  };
  for (let k = 0; k < 80; k++) {
    const m = lie(rng.range(from, to), rng.range(17, 62));
    if (!m) continue;
    const r = rng.range(0.6, 2.6);
    const g = new THREE.SphereGeometry(r, 26, 13);
    const a = g.attributes.position;
    for (let j = 0; j < a.count; j++) {
      const [x, y, z] = [a.getX(j) / r, a.getY(j) / r, a.getZ(j) / r];
      const n = 1 + 0.17 * Math.sin(x * 3.1 + k) * Math.cos(z * 4.3 + k * 2) + 0.07 * Math.sin(x * 11 + k) * Math.sin(z * 9 + y * 7);
      // Steep in the middle, running out flat at the foot.
      a.setXYZ(j, x * r * n * 1.7, Math.max(0, y) ** 1.8 * r * n * 0.46 - 0.03, z * r * n * 1.15);
    }
    g.computeVertexNormals();
    soil.add(g, '#ffffff', m);
  }
  // Paving blocks waiting beside the footpath, some courses already taken away.
  for (let k = 0; k < 9; k++) {
    const m = lie(from + ((k + 0.5) * (to - from)) / 9 + rng.range(-9, 9), rng.range(3.2, 4.6));
    if (!m) continue;
    const long = rng.int(5, 9);
    for (let c = 0; c < 5; c++) for (let j = 0; j < long - (c > 2 ? c : 0); j++) for (const z of [-0.23, 0, 0.23]) {
      heaps.add(new THREE.BoxGeometry(0.215, 0.095, 0.215), rng.pick(['#9b8f7f', '#a89b88', '#8b8071', '#b0a28d']), m.clone().multiply(new THREE.Matrix4().makeTranslation(z + rng.range(-0.012, 0.012), 0.05 + c * 0.1, (j - long / 2) * 0.225 + (c % 2) * 0.1)));
    }
  }
  kit.chunk(heaps.build(), kit.mat.trim, from - 260, to + 260);
  kit.chunk(soil.build(), kit.mat.dirt, from - 300, to + 300);
}

/** City Square: the paved court with its clock tower, big standing letters, painted boards on the railing, a painted street gate and the cycle dock. */
export function citySquare(kit, { tower, letters, gate, dock, boards }) {
  const paint = new THREE.MeshStandardMaterial({ map: folkArt(), roughness: 0.85 });
  const art = new GeoBuilder();
  const mid = kit.track.P.project(tower[0], tower[1]).s;
  clockTower(kit, ...tower);

  const court = siteAt(kit, tower[0] - 2, tower[1] + 2, { reach: 200 });
  court.on('trim').box(50, 0.12, 46, '#b8b1a3', 0, 0.03, 0);
  for (let i = -3; i <= 3; i++) court.on('trim').box(0.18, 0.02, 46, '#8f887b', i * 7, 0.1, 0);
  for (let i = -3; i <= 3; i++) court.on('trim').box(50, 0.02, 0.18, '#8f887b', 0, 0.1, i * 7);
  for (const [x, z] of [[-14, -10], [14, -10], [-14, 12], [14, 12]]) court.block(x, z, 11);
  court.done();

  // CITY SQUARE on a lattice frame, above the hedge.
  const l = siteAt(kit, ...letters, { reach: 260 });
  const s = l.on('metal');
  for (const x of [-9, -3, 3, 9]) {
    for (const z of [-0.6, 0.6]) s.bar([x, 0, z], [x, 9.6, z], 0.09, '#6d7378', 6);
    for (let y = 0.6; y < 9; y += 1.5) s.bar([x, y, -0.6], [x, y + 1.5, 0.6], 0.05, '#6d7378', 5);
  }
  for (const y of [7.2, 9.6]) for (const z of [-0.6, 0.6]) s.bar([-10.5, y, z], [10.5, y, z], 0.08, '#6d7378', 6);
  const word = textPanel(2048, 256, { items: [{ text: 'CITY SQUARE', size: 232, y: 0.54, weight: 900, color: '#f4f5f2', max: 0.99 }] });
  const shade = textPanel(2048, 256, { items: [{ text: 'CITY SQUARE', size: 232, y: 0.54, weight: 900, color: '#8d9296', max: 0.99 }] });
  for (let k = 5; k > 0; k--) l.sign(shade, 20, 2.5, 0, 8.5, 1.1 - k * 0.09, 0, { transparent: true, boost: 0.7 });
  l.sign(word, 20, 2.5, 0, 8.5, 1.1, 0, { transparent: true, boost: 1.1 });
  l.block(0, 0, 9);
  l.done();

  // Railing round the ground with a painted board every few metres.
  const [from, to, lat] = boards;
  const { P } = kit.track;
  let k = 0;
  for (let q = from; q < to; q += 3) {
    const p = P.at(q, lat);
    if (kit.onStreet(p.x, p.z)) continue;
    kit.inst.add('fence_green', kit.matrix(q, lat, { y: GROUND_Y + 0.1, yaw: Math.PI / 2 }), q);
    if (k++ % 4 === 1) board(art, k % 3 === 0 ? 3 : (k >> 2) % 4, 1.5, 3, kit.matrix(q, lat - 0.35, { y: GROUND_Y + 1.9, yaw: Math.PI / 2 }));
  }

  // Bamboo gate across the side street, covered in painted cloth.
  const t = siteAt(kit, ...gate, { reach: 220 });
  const w = 14;
  const into = (x, y, z, ry = 0) => t.matrix.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));
  const poles = t.on('paint');
  for (const x of [-w / 2 - 1, -w / 2 + 1, w / 2 - 1, w / 2 + 1]) for (const z of [-0.7, 0.7]) poles.bar([x, 0, z], [x, 8.6, z], 0.06, '#c9a468', 6);
  for (const x of [-w / 2, w / 2]) for (const [y, n] of [[1.6, 0], [4.6, 1]]) board(art, x < 0 ? n : 3 - n, 2.2, 3.1, into(x, y, 0.75));
  for (let i = 0; i < 5; i++) board(art, [0, 3, 1, 2, 0][i], 3.24, 1.9, into(-w / 2 + 0.52 + i * 3.24, 6.9, 0.8));
  board(art, 1, 4.6, 2.2, into(0, 8.9, 0.75));
  for (const x of [-w / 2, w / 2]) t.block(x, 0, 1.6);
  t.done();
  kit.chunk(art.build(), paint, mid - 260, mid + 260, { cast: true });

  // Cycle dock under a green canopy.
  const d = siteAt(kit, ...dock, { reach: 160 });
  const f = d.on('paint');
  for (const x of [-7, -2.4, 2.4, 7]) f.bar([x, 0, -0.9], [x, 2.6, -0.9], 0.06, '#d5d9da', 6);
  f.box(15.4, 0.14, 2.8, '#1f7a4a', 0, 2.72, 0, 0.1);
  f.box(15.4, 0.5, 0.08, '#16603a', 0, 2.55, 1.42);
  f.box(15, 0.12, 2.6, '#a7a095', 0, 0.06, 0);
  for (let i = 0; i < 12; i++) f.box(0.12, 0.7, 0.7, '#2e3236', -6.6 + i * 1.2, 0.45, -0.55);
  d.sign(textPanel(1024, 64, { items: [{ text: 'CYCLE DOCKING STATION  সাইকেল স্ট্যান্ড', bengali: true, size: 46, y: 0.55, color: '#eafff2' }] }), 7, 0.44, 0, 2.55, 1.47, 0, { transparent: true, boost: 1 });
  d.block(0, 0, 7);
  d.done();
  return Array.from({ length: 9 }, (_, i) => [d.world(-6 + i * 1.32, 0.1, 0.35), d]); // where the cycles stand
}

/** Filling station: a white canopy with an orange band over its pumps. The brand is invented. */
export function fillingStation(kit, x, z) {
  const g = siteAt(kit, x, z, { reach: 300 });
  const b = g.on('paint');
  const [W, D, H] = [28, 15, 6.1];
  b.box(W + 14, 0.12, D + 16, '#9c7362', 0, 0.02, 3);
  b.box(W, 0.9, D, '#eceeed', 0, H + 0.45, 0);
  b.box(W + 0.16, 0.55, D + 0.16, '#e8621a', 0, H + 0.62, 0);
  b.box(W - 6, 0.5, D - 5, '#d5d8d8', 0, H + 1.1, 0);
  for (const s of [-1, 1]) {
    // Columns that split into a V under the roof.
    b.box(1.1, 2.6, 1.1, '#d9dcdb', s * 7.5, 1.3, 0);
    for (const d of [-1, 1]) b.bar([s * 7.5, 2.4, 0], [s * 7.5 + d * 3.4, H, 0], 0.42, '#d9dcdb', 6);
    b.box(6.4, 0.22, 1.5, '#e9c11d', s * 7.5, 0.18, 0);
    for (const u of [-1.9, 1.9]) {
      b.box(1, 1.9, 0.65, '#f1f2f0', s * 7.5 + u, 1.2, 0);
      b.box(1.04, 0.42, 0.69, '#e8621a', s * 7.5 + u, 2.02, 0);
      b.box(0.6, 0.4, 0.7, '#22282d', s * 7.5 + u, 1.45, 0);
      b.bar([s * 7.5 + u + 0.55, 1.5, 0.1], [s * 7.5 + u + 0.62, 0.7, 0.3], 0.035, '#1b1d20', 5);
    }
    for (const u of [-4, 0, 4]) g.on('glow').box(1.5, 0.06, 1.5, '#fff6dc', s * 7.5 + u, H - 0.02, s * 3);
  }
  // Shop at the back, tall sign by the road.
  b.box(12, 3.4, 5, '#eceeed', -W / 2 - 1, 1.7, -D / 2 - 1);
  g.on('facadeRing').box(9, 2.1, 0.2, '#8aa3ad', -W / 2 - 1, 1.5, -D / 2 + 1.55);
  b.box(12.2, 0.5, 5.2, '#e8621a', -W / 2 - 1, 3.4, -D / 2 - 1);
  const name = [{ text: 'বাংলা জ্বালানি', bengali: true, size: 92, y: 0.5, color: '#ffffff' }];
  g.sign(textPanel(768, 128, { items: name }), 7.2, 1.2, 0, H + 0.6, D / 2 + 0.12, 0, { transparent: true, boost: 1.1 });
  const pole = [W / 2 + 4.5, D / 2 + 5];
  b.bar([pole[0], 0, pole[1]], [pole[0], 9, pole[1]], 0.16, '#d9dcdb', 8);
  b.box(2.5, 3.5, 0.3, '#f1f2f0', pole[0], 10.4, pole[1]);
  const sign = textPanel(256, 360, { bg: '#f7f5ee', border: '#e8621a', items: [{ text: 'বাংলা', bengali: true, size: 78, y: 0.22, color: '#17448f' }, { text: 'জ্বালানি', bengali: true, size: 66, y: 0.45, color: '#e8621a' }, { text: 'PETROL', size: 48, y: 0.68, color: '#17448f' }, { text: 'DIESEL', size: 48, y: 0.84, color: '#17448f' }] });
  // Turned towards both directions of traffic.
  for (const r of [-1, 1]) g.sign(sign, 2.3, 3.3, pole[0], 10.4, pole[1] + r * 0.17, r > 0 ? 0 : Math.PI, { boost: 0.95 });
  for (const dx of [-10, 0, 10]) g.block(dx, 0, 10);
  g.done();
}

/** White gatehouse of a housing estate: chamfered arches under tiled roofs, a high one for cars and lower ones beside it. */
export function estateGate(kit, x, z) {
  const g = siteAt(kit, x, z, { reach: 260 });
  const b = g.on('trim');
  const [white, tile, iron] = ['#f1f1ec', '#a4503c', '#23262a'];
  const D = 2.6;
  // [middle, clear width, height of the beam]
  for (const [cx, w, h] of [[0, 7, 5.4], [-5.9, 3.2, 4], [5.7, 2.8, 3.6]]) {
    const c = Math.min(1.5, w * 0.28);
    for (const e of [-1, 1]) {
      b.box(0.6, h - c, D, white, cx + e * (w / 2 + 0.3), (h - c) / 2, 0);
      const slope = Math.hypot(c + 0.3, c);
      const tilt = -e * Math.atan2(c, c + 0.3);
      b.box(slope + 0.3, 0.55, D, white, cx + e * (w / 2 + 0.3 - c / 2), h - c / 2, 0, 0, 0, tilt);
      b.box(slope + 0.5, 0.14, D + 0.5, tile, cx + e * (w / 2 + 0.45 - c / 2), h - c / 2 + 0.4, 0, 0, 0, tilt);
    }
    b.box(w - 2 * c + 0.6, 0.9, D, white, cx, h - 0.05, 0);
    b.box(w - 2 * c + 0.9, 0.12, D + 0.5, tile, cx, h + 0.45, 0);
  }
  // Watchman's room and the dark stone wall with the name.
  for (const [cx, w, dark] of [[-10.4, 5, true], [9.4, 3.6, false]]) {
    b.box(w, 2.7, D, white, cx, 1.35, 0);
    b.box(w - 0.7, 2.2, 0.1, dark ? '#2b2e31' : '#59656a', cx, 1.35, D / 2 + 0.03);
    b.box(w + 0.6, 0.16, D + 0.7, tile, cx, 2.8, 0);
  }
  for (const [cx, w] of [[-2.6, 2.4], [2.6, 2.4], [-5.9, 3]]) {
    for (const y of [0.25, 1.1, 1.95]) b.box(w, 0.07, 0.07, iron, cx, y, -0.6);
    for (let i = 0; i <= 12; i++) b.box(0.035, 2, 0.035, iron, cx - w / 2 + (i * w) / 12, 1.05, -0.6);
  }
  g.sign(textPanel(512, 128, { items: [{ text: 'অনিমিখা', bengali: true, size: 88, y: 0.52, color: '#f4f4f0' }] }), 3.9, 1, -10.4, 1.35, D / 2 + 0.1, 0, { transparent: true, boost: 0.9 });
  g.sign(textPanel(512, 96, { items: [{ text: 'ANIMIKHA', size: 74, y: 0.52, color: '#2a4f9c' }] }), 3.7, 0.7, 0, 5.4, D / 2 + 0.03, 0, { transparent: true, boost: 0.9 });
  for (const dx of [-10, 10]) g.block(dx, 0, 3);
  g.done();
}

/** Way down to the pedestrian subway: a white wall with panes on it and a sheet roof that follows the stairs. high: the end where people walk in. */
export function subwayPorch(kit, x, z, high = 1) {
  const g = siteAt(kit, x, z, { reach: 220 });
  const b = g.on('trim');
  const [L, D, n] = [14, 4, 10];
  // Height of the roof from the low end (0) to the mouth (1).
  const top = (u) => 2.1 + 3.4 * Math.sin((u * Math.PI) / 2);
  const at = (u) => high * (u - 0.5) * L;
  for (const e of [-1, 1]) b.box(L, 1.5, 0.3, '#f0efea', 0, 0.75, (e * D) / 2);
  b.box(0.3, 1.5, D, '#f0efea', at(0), 0.75, 0);
  for (let i = 0; i < n; i++) {
    const [u, v] = [i / n, (i + 1) / n];
    const [a, c] = [[at(u), top(u)], [at(v), top(v)]];
    const long = Math.hypot(c[0] - a[0], c[1] - a[1]);
    b.box(long + 0.05, 0.1, D + 0.9, '#a9a595', (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, 0, 0, 0, Math.atan2(c[1] - a[1], c[0] - a[0]) + (high < 0 ? Math.PI : 0));
    for (const e of [-1, 1]) {
      const low = Math.min(a[1], c[1]);
      g.on('facadeRing').box(L / n - 0.12, low - 1.5, 0.06, '#9fb0b1', (a[0] + c[0]) / 2, (low + 1.5) / 2, (e * D) / 2);
      b.box(0.1, c[1], 0.14, '#d5d8d6', c[0], c[1] / 2, (e * D) / 2);
    }
  }
  g.block(0, 0, 5);
  g.done();
}

/** Red-brown traffic police cabin on a plinth, with a curved green sheet roof. */
export function policeCabin(kit, x, z) {
  const g = siteAt(kit, x, z, { reach: 150 });
  const b = g.on('paint');
  b.box(4.4, 0.5, 3.2, '#8d8678', 0, 0.25, 0);
  b.box(3.9, 2.5, 2.7, '#8e3b2c', 0, 1.75, 0);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) b.box(0.05, 1, 0.05, '#e6e2d5', -1.3 + i * 0.32, 2.1, s * 1.39);
  g.on('facadeRing').box(2.8, 1, 2.74, '#6d8088', 0, 2.1, 0);
  for (let i = -3; i <= 3; i++) b.box(4.7, 0.07, 0.56, i % 2 ? '#2f6b47' : '#38784f', 0, 3.42 - i * i * 0.045, i * 0.54, i * 0.17);
  for (let i = 0; i < 3; i++) b.box(1.1, 0.17, 0.35, '#a09a8d', 1.1, 0.42 - i * 0.16, 1.75 + i * 0.32);
  g.sign(textPanel(512, 96, { bg: '#17448f', items: [{ text: 'TRAFFIC  ট্রাফিক', bengali: true, size: 58, y: 0.54 }] }), 2.6, 0.48, 0, 2.95, 1.42, 0, { boost: 0.8 });
  g.block(0, 0, 2.8);
  g.done();
}

/** Garden corner before Biswa Bangla Gate: the clay hut with a green dome, a direction board and strings of coloured flags. */
export function gateGarden(kit, hut, sign, flags) {
  const h = siteAt(kit, ...hut, { reach: 200 });
  const b = h.on('paint');
  b.add(new THREE.CylinderGeometry(3, 3.5, 2.7, 24).translate(0, 1.35, 0), '#8c2f2a');
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (const [y, r] of [[0.7, 3.42], [2.05, 3.17]]) b.put(new THREE.SphereGeometry(0.2, 6, 4), i % 2 ? '#f0c33c' : '#f4f1e4', Math.sin(a) * r, y, Math.cos(a) * r);
    b.box(0.36, 0.36, 0.1, i % 2 ? '#2f8a56' : '#f28a1c', Math.sin(a) * 3.3, 1.4, Math.cos(a) * 3.3, 0, a, Math.PI / 4);
  }
  b.add(new THREE.SphereGeometry(4.5, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1).translate(0, 2.6, 0), '#2f8f52');
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    for (let k = 0; k < 5; k++) {
      const [p, q] = [(k / 5) * 1.5, ((k + 1) / 5) * 1.5];
      const at = (e) => [Math.sin(a) * Math.sin(Math.PI / 2 - e) * 4.54, 2.6 + Math.cos(Math.PI / 2 - e) * 2.83, Math.cos(a) * Math.sin(Math.PI / 2 - e) * 4.54];
      b.bar(at(p), at(q), 0.1, '#1b5a33', 5);
    }
  }
  b.put(new THREE.SphereGeometry(0.5, 10, 8), '#f0c33c', 0, 5.6, 0);
  h.block(0, 0, 5.5);
  h.done();

  const d = siteAt(kit, ...sign, { reach: 160, turn: 'along' });
  const p = d.on('metal');
  for (const x of [-1, 1]) p.bar([x, 0, 0], [x, 5.2, 0], 0.09, '#b9c0c4', 8);
  p.box(3.3, 3.1, 0.08, '#2a5c44', 0, 4, 0);
  d.sign(textPanel(640, 600, { bg: '#0d6b45', border: '#f2f5f3', items: [
    { text: 'বলাকা আবাসন', bengali: true, size: 62, y: 0.12, x: 0.42 }, { text: 'Balaka Abasan', size: 54, y: 0.25, x: 0.42 }, { text: '↑', size: 120, y: 0.18, x: 0.88 },
    { text: 'চিংড়িঘাটা', bengali: true, size: 62, y: 0.45, x: 0.42 }, { text: 'Chingrighata', size: 54, y: 0.58, x: 0.42 }, { text: '→', size: 110, y: 0.5, x: 0.88 },
    { text: 'হাতিশালা', bengali: true, size: 62, y: 0.78, x: 0.58 }, { text: 'Hatishala', size: 54, y: 0.91, x: 0.58 }, { text: '←', size: 110, y: 0.83, x: 0.13 },
  ] }), 3.2, 3, 0, 4, -0.06, Math.PI, { boost: 0.8 });
  d.block(0, 0, 1.6);
  d.done();

  // Paper flags strung between poles beside the road.
  const [from, to, lat] = flags;
  const s = new Site(kit, (from + to) / 2, 0, { y: 0, reach: 170 });
  const inv = s.matrix.clone().invert();
  const f = s.on('paint');
  const colors = ['#e2403a', '#f2b21c', '#2f9e57', '#2f7fd0', '#f4f1e4', '#d95a9a'];
  const step = 14;
  const at = (q, y) => {
    const o = kit.track.P.at(q, lat);
    return new THREE.Vector3(o.x, y, o.z).applyMatrix4(inv);
  };
  let k = 0;
  for (let q = from; q <= to; q += step) {
    const [lo, hi] = [at(q, GROUND_Y), at(q, 5)];
    f.bar(lo.toArray(), hi.toArray(), 0.05, '#c9a468', 6);
    if (q + step > to) break;
    let last = null;
    for (let i = 0; i <= 20; i++) {
      const c = at(q + (i / 20) * step, 4.9 - Math.sin((i / 20) * Math.PI) * 0.75);
      if (last) {
        f.bar(last.toArray(), c.toArray(), 0.012, '#e8e4da', 4);
        const m = last.clone().lerp(c, 0.5);
        const u = c.clone().sub(last).setY(0).normalize().multiplyScalar(0.2);
        f.add(panel([[m.x - u.x, m.y, m.z - u.z], [m.x + u.x, m.y, m.z + u.z], [m.x + u.x, m.y - 0.5, m.z + u.z], [m.x, m.y - 0.36, m.z], [m.x - u.x, m.y - 0.5, m.z - u.z]]), colors[k++ % 6]);
      }
      last = c;
    }
  }
  s.done();
}

/** Grey pylon with yellow direction arms, as New Town puts up at its corners. */
export function wayPylon(kit, x, z) {
  const g = siteAt(kit, x, z, { reach: 170, turn: 'along' });
  const b = g.on('paint');
  b.box(1.5, 8, 0.5, '#4c5459', 0, 4, 0);
  b.box(0.18, 9.6, 0.56, '#e0a91c', -0.85, 4.8, 0);
  b.box(1.9, 0.4, 0.9, '#a9a296', 0, 0.2, 0);
  const row = (bn, y) => textPanel(512, 128, { bg: '#e9b21f', items: [{ text: bn, bengali: true, size: 66, y: 0.55, color: '#17181b' }] });
  for (const [i, t] of ['← নিউ টাউন মেলা', '← ইকো পার্ক', '↑ সেক্টর ৫'].entries()) {
    b.box(3, 0.74, 0.62, '#c8951a', -0.35, 9.5 - i * 0.85, 0);
    const m = row(t);
    for (const r of [1, -1]) g.sign(m, 2.9, 0.7, -0.35, 9.5 - i * 0.85, r * 0.33, r > 0 ? 0 : Math.PI, { boost: 0.85 });
  }
  for (const r of [1, -1]) {
    b.add(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 20).rotateX(Math.PI / 2).translate(0, 6.2, r * 0.28), '#e8e4d6');
    b.box(1.1, 0.8, 0.06, '#b86a4a', 0, 5, r * 0.27);
    for (let i = 0; i < 6; i++) b.box(1.15, 0.12, 0.06, '#d9dcdb', 0, 3.9 - i * 0.4, r * 0.27);
  }
  g.block(0, 0, 1.6);
  g.done();
}

/** Picket fence whose bars run through every colour, round the bus stand at the Nazrul Tirtha crossing. */
export function rainbowFence(kit, from, to, lat) {
  const s = new Site(kit, (from + to) / 2, 0, { y: 0, reach: (to - from) / 2 + 130 });
  const inv = s.matrix.clone().invert();
  const b = s.on('paint');
  const colors = ['#2f9e57', '#f4f1e4', '#d8392f', '#2f6fc4', '#f0b51f', '#7a3f9c', '#f4f1e4', '#e8701c'];
  let k = 0;
  for (let q = from; q < to; q += 0.3, k++) {
    const p = kit.track.P.at(q, lat);
    if (kit.onStreet(p.x, p.z)) continue;
    const m = inv.clone().multiply(kit.matrix(q, lat, { y: GROUND_Y, yaw: Math.PI / 2 }));
    b.add(new THREE.BoxGeometry(0.19, 1.45, 0.06).translate(0, 1.05, 0), colors[(k >> 1) % 8], m);
    if (k % 2 === 0) for (const y of [0.16, 0.6, 1.5]) b.add(new THREE.BoxGeometry(0.62, y < 0.2 ? 0.32 : 0.08, y < 0.2 ? 0.3 : 0.04).translate(0.15, y, -0.05), y < 0.2 ? '#a8392c' : '#d9dcdb', m);
  }
  s.done();
}
