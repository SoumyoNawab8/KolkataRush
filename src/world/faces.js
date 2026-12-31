// The painted faces of the people: twelve of them, one above the other, each in three states side by side: calm,
// shouting for joy, and with the eyes shut and the mouth half open. The shader takes the eyes from one state and the mouth from another,
// which is how they blink, talk and cheer (see figure.js).

import * as THREE from 'three';
import { makeRng } from '../core/rng.js';

export const STATES = 3;

/** hill: the narrower eyes and broad cheeks of the hill people. */
const LOOKS = [
  { brow: 5.5, lip: '104,52,44', stubble: 0.3 },
  { brow: 6, lip: '92,44,38', stubble: 0.22, moustache: '18,14,12' },
  { brow: 5, lip: '104,58,50', stubble: 0.1, moustache: '168,164,158', glasses: true, old: true },
  { brow: 4.6, lip: '116,58,48' },
  { brow: 6, lip: '96,46,40', beard: true, moustache: '20,15,12' },
  { brow: 4.2, lip: '128,66,56', stubble: 0.08, hill: true },
  { brow: 4, lip: '112,62,54', stubble: 0.08, hill: true, old: true },
  { brow: 3, lip: '160,34,42', woman: true, bindi: 6.5, sindoor: true },
  { brow: 3, lip: '170,66,72', woman: true, bindi: 2.8, stud: true },
  { brow: 3, lip: '124,62,56', woman: true, bindi: 4, old: true },
  { brow: 2.8, lip: '168,64,64', woman: true, hill: true, rosy: true },
  { brow: 2.8, lip: '176,58,70', woman: true, hill: true },
];
export const FACES = LOOKS.length;

function paint(g, N, f, state, rng) {
  // Millimetres from the middle of the face, and metres up from the ground, to pixels.
  const mm = N / 170;
  const X = (x) => N / 2 + x * mm;
  const Y = (z) => N - ((z - 1.472) / 0.232) * N;
  const soft = (x, y, rx, ry, color, a) => {
    g.save();
    g.translate(x, y);
    g.scale(rx * mm * 0.66, ry * mm * 0.66);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    r.addColorStop(0, `rgba(${color},${a})`);
    r.addColorStop(0.45, `rgba(${color},${a * 0.55})`);
    r.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = r;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  const curve = (points, width, color) => {
    g.strokeStyle = color;
    g.lineWidth = width * mm;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(X(points[0]), Y(points[1]));
    for (let i = 2; i < points.length; i += 4) g.quadraticCurveTo(X(points[i]), Y(points[i + 1]), X(points[i + 2]), Y(points[i + 3]));
    g.stroke();
  };
  const shut = state === 2;
  const glad = state === 1;
  const dark = '52,22,14';

  // Hollows and planes: sockets, sides and shadow of the nose, cheekbones, under the lip.
  for (const s of [-1, 1]) {
    soft(X(s * 30), Y(1.6105), 34, 22, dark, 0.34);
    soft(X(s * 17), Y(1.606), 13, 20, dark, 0.26);
    soft(X(s * 11), Y(1.586), 9, 34, dark, 0.16);
    soft(X(s * 14), Y(1.5635), 12, 8, dark, 0.34);
    soft(X(s * 54), Y(1.548), 26, 38, dark, 0.2);
    soft(X(s * 41), Y(1.58), 26, 20, f.rosy ? '205,70,58' : f.woman ? '200,84,72' : '186,100,74', f.rosy ? 0.42 : 0.2);
    soft(X(s * 38), Y(1.588), 18, 9, '255,226,200', 0.12);
  }
  soft(X(0), Y(1.52), 24, 7, dark, 0.34);
  soft(X(0), Y(1.503), 22, 12, '255,226,200', 0.08);
  soft(X(0), Y(1.592), 6, 44, '255,228,205', 0.17);
  soft(X(0), Y(1.571), 9, 8, '255,228,205', 0.2);
  soft(X(0), Y(1.648), 66, 22, '255,226,200', 0.1);
  if (f.stubble) {
    soft(X(0), Y(1.505), 84, 38, '24,24,28', f.stubble);
    soft(X(0), Y(1.551), 46, 10, '24,24,28', f.stubble);
    for (const s of [-1, 1]) soft(X(s * 56), Y(1.535), 30, 56, '24,24,28', f.stubble);
  }
  if (f.beard) for (let i = 0; i < 1500; i++) {
    // Hairs from ear to ear, dense on the chin.
    const x = rng.range(-72, 72);
    const top = 1.519 + 0.052 * Math.max(0, (Math.abs(x) - 24) / 46) ** 1.4;
    const z = 1.474 + (top - 1.474) * rng() ** 0.7;
    if (z > 1.516 && Math.abs(x) < 29) continue;
    curve([x, z, x, z - 0.002, x + rng.range(-2, 2), z - rng.range(0.003, 0.007)], 0.75, `rgba(${rng.int(10, 34)},${rng.int(9, 26)},${rng.int(8, 22)},.55)`);
  }
  if (f.old) {
    const line = `rgba(${dark},.34)`;
    for (const z of [1.6385, 1.6455, 1.652]) curve([-27, z, 0, z + 0.003, 27, z], 0.8, line);
    for (const s of [-1, 1]) {
      curve([s * 17, 1.566, s * 27, 1.556, s * 31, 1.538], 1.2, line);
      for (const k of [-1, 0, 1]) curve([s * 48, 1.6045 + k * 0.0015, s * 53, 1.605 + k * 0.004, s * 57, 1.6035 + k * 0.0065], 0.6, line);
      curve([s * 20, 1.5945, s * 31, 1.5895, s * 42, 1.5955], 0.9, line);
    }
  } else for (const s of [-1, 1]) curve([s * 17, 1.565, s * 26, 1.557, s * 29, glad ? 1.546 : 1.55], glad ? 1.3 : 0.7, `rgba(${dark},${glad ? 0.34 : 0.14})`);

  // Eyes: the white in the shade of the lid, a brown iris with its rim, the light in it, lashes and the crease above.
  const tall = (f.hill ? 3.9 : f.woman ? 5.7 : 5) * (glad ? 0.86 : 1);
  for (const s of [-1, 1]) {
    const [cx, cz] = [s * 31, 1.6045];
    const y0 = Y(cz);
    const h = tall * mm;
    const w = (f.hill ? 14.4 : 14.8) * mm;
    const tilt = (f.hill ? 1.6 : 0.7) * mm;
    const [a, b] = [X(cx) - s * w, X(cx) + s * w]; // inner and outer corner
    const lid = () => {
      g.beginPath();
      g.moveTo(a, y0 + tilt);
      g.bezierCurveTo(a + s * w * 0.55, y0 - h * 1.35, b - s * w * 0.5, y0 - h * 1.25, b, y0 - tilt);
    };
    if (shut) {
      soft(X(cx), y0, 24, 12, dark, 0.2);
      g.beginPath();
      g.moveTo(a, y0 + tilt);
      g.quadraticCurveTo(X(cx), y0 + h * 1.0, b, y0 - tilt * 0.4);
      g.strokeStyle = f.woman ? '#0c0706' : '#1f110b';
      g.lineWidth = (f.woman ? 2 : 1.5) * mm;
      g.stroke();
    } else {
      g.save();
      lid();
      g.bezierCurveTo(b - s * w * 0.55, y0 + h * 0.95, a + s * w * 0.5, y0 + h * 0.95, a, y0 + tilt);
      g.closePath();
      g.clip();
      g.fillStyle = '#ded5cb';
      g.fillRect(X(cx) - w * 1.1, y0 - h * 1.6, w * 2.2, h * 3.2);
      soft(a, y0 + tilt, 7, 6, '170,80,66', 0.6);
      const ix = X(cx);
      const iy = y0 - h * 0.12;
      g.fillStyle = '#160b06';
      g.beginPath();
      g.arc(ix, iy, 6 * mm, 0, 7);
      g.fill();
      const iris = g.createRadialGradient(ix, iy + 1.4 * mm, 0.6 * mm, ix, iy, 5.2 * mm);
      iris.addColorStop(0, '#6b3d1e');
      iris.addColorStop(1, '#2c170b');
      g.fillStyle = iris;
      g.beginPath();
      g.arc(ix, iy, 5.2 * mm, 0, 7);
      g.fill();
      g.fillStyle = '#050302';
      g.beginPath();
      g.arc(ix, iy, 2.4 * mm, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.92)';
      g.beginPath();
      g.arc(ix + 1.9 * mm, iy - 1.9 * mm, 1.15 * mm, 0, 7);
      g.fill();
      soft(X(cx), y0 - h * 1.2, 26, 8, '20,8,4', 0.55);
      g.restore();
      lid();
      g.strokeStyle = f.woman ? '#080505' : '#1c0f09';
      g.lineWidth = (f.woman ? 2.4 : 1.6) * mm;
      g.lineCap = 'round';
      g.stroke();
      if (f.woman) curve([cx + s * 11, cz + 0.001, cx + s * 15, cz + 0.001, cx + s * 19, cz + 0.0035], 1.5, '#080505');
      g.beginPath();
      g.moveTo(a, y0 + tilt);
      g.bezierCurveTo(a + s * w * 0.5, y0 + h * 0.95, b - s * w * 0.55, y0 + h * 0.95, b, y0 - tilt);
      g.strokeStyle = f.woman && !f.hill ? 'rgba(12,7,6,.8)' : `rgba(${dark},.5)`;
      g.lineWidth = (f.woman && !f.hill ? 1.2 : 0.8) * mm;
      g.stroke();
      g.save();
      g.translate(0, -(f.hill ? 2 : 2.8) * mm);
      lid();
      g.strokeStyle = `rgba(${dark},.42)`;
      g.lineWidth = 0.9 * mm;
      g.stroke();
      g.restore();
    }
    // Brows, hair by hair.
    const up = glad ? 0.003 : 0;
    const hair = f.old && !f.hill ? '128,122,116' : '20,12,9';
    for (let i = 0; i < 46; i++) {
      const t = i / 45;
      const x = 12 + 37 * t;
      const z = 1.6195 + up + 0.0075 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) - 0.0055 * Math.max(0, t - 0.6) + rng.range(-0.5, 0.5) * f.brow * 0.0005;
      curve([s * x, z - 0.001, s * (x + 2), z + 0.0008, s * (x + 5), z + 0.0012 - 0.002 * t], 0.55 + f.brow * 0.12 * (1 - t * 0.6), `rgba(${hair},.62)`);
    }
    soft(X(s * 6.8), Y(1.5618), 5.6, 3.4, '24,8,5', 0.95);
  }

  // The mouth.
  const lip = `rgba(${f.lip},.92)`;
  const wide = f.woman ? 22 : 24.5;
  const shape = (l, r, top, dip, low, k = 1) => {
    g.beginPath();
    g.moveTo(X(-l), Y(k));
    g.quadraticCurveTo(X(-l * 0.4), Y(top), X(0), Y(dip));
    g.quadraticCurveTo(X(r * 0.4), Y(top), X(r), Y(k));
    g.quadraticCurveTo(X(0), Y(low), X(-l), Y(k));
    g.fill();
  };
  if (state === 0) {
    g.fillStyle = lip;
    shape(wide, wide, 1.5455, 1.5432, 1.5225, 1.5372);
    soft(X(0), Y(1.5305), 20, 4, '255,205,190', 0.24);
    curve([-wide, 1.5376, -wide * 0.4, 1.5388, 0, 1.5368, wide * 0.4, 1.5388, wide, 1.5376], 1.1, 'rgba(44,12,10,.85)');
  } else {
    const [open, k, w] = glad ? [1.5165, 1.5425, wide + 5] : [1.5215, 1.5372, wide - 3];
    g.fillStyle = lip;
    shape(w, w, 1.5485, 1.5462, open - 0.0045, k);
    g.fillStyle = '#2a0b09';
    shape(w - 4, w - 4, 1.5432, 1.5418, open + 0.0025, k - 0.0008);
    g.save();
    shape(w - 4, w - 4, 1.5432, 1.5418, open + 0.0025, k - 0.0008);
    g.clip();
    soft(X(0), Y(open + 0.003), 22, 10, '176,70,66', 0.9);
    g.fillStyle = '#ebe5da';
    shape(w - 5, w - 5, 1.545, 1.544, glad ? 1.5305 : 1.5355, k);
    g.strokeStyle = 'rgba(90,60,50,.28)';
    g.lineWidth = 0.4 * mm;
    for (let x = -18; x <= 18; x += 6) {
      g.beginPath();
      g.moveTo(X(x), Y(1.545));
      g.lineTo(X(x), Y(1.533));
      g.stroke();
    }
    g.restore();
  }
  for (const s of [-1, 1]) soft(X(s * (wide + (glad ? 6 : 1))), Y(glad ? 1.5425 : 1.537), 6, 6, dark, 0.4);

  if (f.moustache) for (let i = 0; i < 420; i++) {
    const x = rng.range(-29, 29);
    const e = Math.abs(x) / 29;
    const z = 1.5572 - 0.013 * e ** 1.7 - rng() * 0.0095 * (1 - e * 0.6);
    curve([x, z, x + Math.sign(x) * 2, z - 0.0016, x + Math.sign(x) * 4, z - 0.0042], 0.8, `rgba(${f.moustache},.6)`);
  }
  if (f.glasses) {
    for (const s of [-1, 1]) {
      g.strokeStyle = '#17120f';
      g.lineWidth = 2 * mm;
      g.beginPath();
      g.roundRect(X(s * 32) - 18.5 * mm, Y(1.604) - 11.5 * mm, 37 * mm, 23 * mm, 6 * mm);
      g.stroke();
      g.fillStyle = 'rgba(225,240,250,.10)';
      g.fill();
      curve([s * 50, 1.61, s * 66, 1.611, s * 84, 1.611], 2, '#17120f');
    }
    curve([-13.5, 1.608, 0, 1.6125, 13.5, 1.608], 2, '#17120f');
  }
  if (f.bindi) {
    g.fillStyle = '#b10f1b';
    g.beginPath();
    g.arc(X(0), Y(1.6315), f.bindi * 0.62 * mm, 0, 7);
    g.fill();
  }
  if (f.stud) {
    g.fillStyle = '#f2d27a';
    g.beginPath();
    g.arc(X(12.5), Y(1.5665), 1.3 * mm, 0, 7);
    g.fill();
  }
  if (f.sindoor) {
    g.fillStyle = 'rgba(190,14,20,.9)';
    g.fillRect(X(-1.7), Y(1.7), 3.4 * mm, Y(1.655) - Y(1.7));
  }
  for (let k = 0; k < 700; k++) {
    g.fillStyle = `rgba(${rng() < 0.7 ? '40,16,9' : '255,225,200'},${rng.range(0.02, 0.08)})`;
    g.fillRect(rng() * N, rng() * N, 0.9 * mm, 0.9 * mm);
  }
}

let made = null;

/** Colour with cover in alpha, laid over the skin. */
export function faceSheet() {
  if (made) return made;
  const N = 256;
  const c = document.createElement('canvas');
  c.width = N * STATES;
  c.height = N * FACES;
  const g = c.getContext('2d');
  LOOKS.forEach((f, row) => {
    for (let state = 0; state < STATES; state++) {
      g.save();
      g.translate(state * N, (FACES - 1 - row) * N);
      g.beginPath();
      g.rect(0, 0, N, N);
      g.clip();
      paint(g, N, f, state, makeRng(50 + row)); // the same hairs and freckles in every state
      g.restore();
    }
  });
  made = new THREE.CanvasTexture(c);
  made.colorSpace = THREE.SRGBColorSpace;
  made.anisotropy = 4;
  return made;
}
