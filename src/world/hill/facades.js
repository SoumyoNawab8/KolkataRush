// The walls of the hill towns, on one sheet: a row for every way of building, a column for every state of a window.
// A house picks its row, and each of its bays a column of its own, so that no two windows in a street need be alike:
// one is lit, one is dark, behind the next a curtain is drawn.

import * as THREE from 'three';
import { makeRng } from '../../core/rng.js';
import { canvas, grain, normalFrom, toTexture } from '../textures.js';

export const BAY = 2.6; // metres of wall to one window
export const STOREY = 3; // metres from floor to floor
export const PLASTERED = 0, CLAPBOARD = 1, TIMBER = 2, GALLERY = 3, RUBBLE = 4, IRON = 5, COLONIAL = 6, CONCRETE = 7;

const N = 8; // rows and columns
const C = 256; // pixels to a bay
const [WARM, DARK, TUBE, DIM, DRAWN, BLANK, DOOR, COSY] = [0, 1, 2, 3, 4, 5, 6, 7];
const LIGHT = {
  [WARM]: ['#ffd08a', '#c47a30'], [DARK]: ['#0a0908', '#060505'], [TUBE]: ['#d6e6e2', '#7f9a98'], [DIM]: ['#8a5a26', '#4a2c10'],
  [DRAWN]: ['#120d08', '#0a0705'], [DOOR]: ['#ffc070', '#a8642a'], [COSY]: ['#f0a050', '#a85c22'],
};
const CURTAIN = ['#c4b79e', '#94645a', '#8fa0a8', '#d2cdbe', '#a08a62', '#83927c'];

export function facades() {
  const rng = makeRng(91);
  const make = (size, fill) => canvas(size, size, (g) => {
    g.fillStyle = fill;
    g.fillRect(0, 0, size, size);
  }).getContext('2d');
  const map = make(N * C, '#e9e6de');
  const lit = make((N * C) / 2, '#000');
  const relief = make((N * C) / 2, '#a0a0a0');
  const polish = make((N * C) / 4, 'rgb(0,226,0)');
  const all = [map, lit, relief, polish];

  /** Something solid on the wall: its colour, and how far it stands out (0..255, the wall itself is 160). */
  const slab = (x, y, w, h, color, out = 160) => {
    map.fillStyle = color;
    map.fillRect(x, y, w, h);
    relief.fillStyle = `rgb(${out},${out},${out})`;
    relief.fillRect(x, y, w, h);
    lit.fillStyle = '#000';
    lit.fillRect(x, y, w, h);
    polish.fillStyle = 'rgb(0,220,0)';
    polish.fillRect(x, y, w, h);
  };
  /** A shadow or a stain: only in the picture. */
  const tone = (x, y, w, h, color) => {
    map.fillStyle = color;
    map.fillRect(x, y, w, h);
  };
  const fade = (g, x, y, w, h, [a, b]) => {
    const s = g.createLinearGradient(0, y, 0, y + h);
    s.addColorStop(0, a);
    s.addColorStop(1, b);
    g.fillStyle = s;
    g.fillRect(x, y, w, h);
  };
  /** One opening filled with panes: cols by rows, bars of the given width between them. */
  const glazing = (x, y, w, h, cols, rows, state, frame, { bar = 5, cloth = '#cdbfa4' } = {}) => {
    slab(x - 9, y - 9, w + 18, h + 18, frame, 226);
    fade(map, x, y, w, h, state === DARK ? ['#5c6d78', '#1c252b'] : ['#74868f', '#2a343a']);
    relief.fillStyle = '#383838';
    relief.fillRect(x, y, w, h);
    polish.fillStyle = 'rgb(0,18,120)';
    polish.fillRect(x, y, w, h);
    fade(lit, x, y, w, h, LIGHT[state]);
    // Curtains: drawn right across, or held back at the sides.
    const full = state === DRAWN || state === DIM;
    if (full || state === COSY || state === DARK) {
      const parts = full ? [[0, 1]] : [[0, 0.24], [0.76, 0.24]];
      for (const [f, k] of parts) {
        tone(x + w * f, y, w * k, h, cloth);
        for (let i = x + w * f; i < x + w * (f + k); i += 9) tone(i, y, 3.5, h, 'rgba(40,30,20,.2)');
        lit.fillStyle = 'rgba(90,30,10,.45)';
        lit.fillRect(x + w * f, y, w * k, h);
      }
    }
    tone(x, y, w, 9, 'rgba(8,10,12,.45)'); // the shadow of the frame
    for (let i = 1; i < cols; i++) slab(x + (i * w) / cols - bar / 2, y, bar, h, frame, 205);
    for (let i = 1; i < rows; i++) slab(x, y + (i * h) / rows - bar / 2, w, bar, frame, 205);
  };
  const sill = (x, y, w, color = '#c9c3b4') => {
    slab(x, y, w, 9, color, 250);
    tone(x, y + 9, w, 5, 'rgba(30,28,24,.35)');
    for (let i = 0; i < 4; i++) tone(x + rng() * w, y + 13, rng.range(2, 6), rng.range(14, 46), 'rgba(58,58,48,.13)');
  };
  const door = (x, w, color, frame, h = 176) => {
    const y = C - h;
    slab(x - 8, y - 38, w + 16, h + 38, frame, 220);
    fade(map, x, y - 30, w, 24, ['#7d8d95', '#3a464c']);
    fade(lit, x, y - 30, w, 24, LIGHT[DOOR]);
    for (const e of [0, 1]) {
      slab(x + (e * w) / 2 + 1, y, w / 2 - 2, h, color, 150);
      for (const [f, k] of [[0.07, 0.36], [0.52, 0.4]]) {
        tone(x + (e * w) / 2 + 9, y + h * f, w / 2 - 18, h * k, 'rgba(0,0,0,.2)');
        tone(x + (e * w) / 2 + 11, y + h * f + 3, w / 2 - 21, h * k - 3, 'rgba(255,255,255,.07)');
      }
    }
    slab(x + w / 2 - 8, y + h * 0.48, 5, 12, '#c9a545', 230);
  };
  const boards = (color, dark, pitch, upright) => {
    for (let i = 0; i < C; i += pitch) {
      const k = rng.range(-0.07, 0.07);
      const a = upright ? [i, 0, pitch, C] : [0, i, C, pitch];
      slab(...a, color, 176);
      tone(...a, k > 0 ? `rgba(255,255,255,${k})` : `rgba(0,0,0,${-k * 1.5})`);
      slab(...(upright ? [i, 0, 2.5, C] : [0, i + pitch - 3, C, 3]), dark, 84);
      if (!upright) tone(0, i, C, 2, 'rgba(255,255,255,.25)');
    }
  };
  const worn = (n, ink = '70,68,56') => {
    for (let i = 0; i < n; i++) tone(rng() * C, rng() < 0.5 ? 0 : rng() * C * 0.6, rng.range(2, 9), rng.range(18, 100), `rgba(${ink},${rng.range(0.03, 0.1)})`);
    for (let i = 0; i < 5; i++) tone(0, C - 6 - i * 7, C, 7, `rgba(${ink},${0.1 - i * 0.018})`); // splashed at the foot
  };
  const slabEdge = (color = '#bdb7a8') => {
    slab(0, 0, C, 9, color, 232);
    tone(0, 9, C, 6, 'rgba(30,28,24,.25)');
  };

  const STYLES = {
    /** Lime plaster with three-light casements in white frames. */
    [PLASTERED](state, cloth) {
      worn(14);
      slabEdge();
      if (state === BLANK) return;
      if (state === DOOR) return door(88, 80, '#5a7f8c', '#f2f0e8');
      glazing(66, 56, 124, 118, 3, 1, state, '#f4f2ea', { cloth });
      slab(66, 88, 124, 5, '#f4f2ea', 205);
      sill(54, 184, 148);
    },
    /** White weatherboard, with pairs of sashes set close together. */
    [CLAPBOARD](state, cloth) {
      boards('#efede6', '#9a978d', 15, false);
      worn(8);
      if (state === BLANK) return;
      if (state === DOOR) return door(88, 80, '#3f7f86', '#fbfaf5');
      for (const x of [40, 134]) glazing(x, 58, 82, 116, 2, 3, state, '#fbfaf5', { bar: 4, cloth });
      sill(26, 184, 204, '#f4f2ea');
    },
    /** Upright boards stained brown, and a cream frame with small panes. */
    [TIMBER](state, cloth) {
      boards('#8a5f42', '#3a2417', 17, true);
      slab(0, 0, C, 14, '#5a3a26', 235);
      slab(0, C - 12, C, 12, '#5a3a26', 235);
      worn(8, '30,18,10');
      if (state === BLANK) return;
      if (state === DOOR) return door(88, 80, '#6a2f22', '#e9dfc4');
      glazing(44, 58, 168, 104, 6, 2, state, '#efe6cc', { bar: 5, cloth });
      sill(32, 172, 192, '#e2d6b6');
    },
    /** A veranda closed in with glass from post to post, panelled below. */
    [GALLERY](state, cloth) {
      slab(0, 0, C, C, '#e9e4d6', 170);
      if (state === BLANK) return worn(10);
      glazing(12, 34, C - 24, 122, 4, 2, state === DOOR ? WARM : state, '#6b4630', { bar: 7, cloth });
      slab(0, 0, 9, C, '#6b4630', 235);
      slab(C - 9, 0, 9, C, '#6b4630', 235);
      slab(0, 0, C, 18, '#d9d1bc', 240);
      slab(0, 168, C, 7, '#6b4630', 245);
      for (let i = 0; i < 4; i++) {
        slab(18 + i * 57, 186, 48, 50, '#cfc7b2', 130);
        tone(18 + i * 57, 186, 48, 5, 'rgba(40,30,20,.3)');
        slab(24 + i * 57, 193, 36, 37, '#ded7c4', 178);
      }
      slab(0, C - 9, C, 9, '#b9b09a', 235);
    },
    /** Rough stone laid in mortar. */
    [RUBBLE](state, cloth) {
      slab(0, 0, C, C, '#8f897b', 96);
      for (let y = 0; y < C; y += 23) for (let x = -20; x < C;) {
        const w = rng.range(24, 52);
        const v = rng.range(0.78, 1.16);
        slab(x + 2, y + 2 + rng() * 2, Math.min(w, C - x) - 4, 19, `rgb(${[158, 148, 128].map((c) => Math.min(255, c * v * rng.range(0.96, 1.04)) | 0)})`, rng.range(165, 222) | 0);
        tone(x + 3, y + 17, w - 6, 3, 'rgba(20,20,16,.22)');
        x += w;
      }
      worn(9, '40,52,30');
      if (state === BLANK) return;
      if (state === DOOR) return door(88, 80, '#6b3f28', '#cfc8b6');
      slab(56, 42, 144, 18, '#c4bdac', 246);
      glazing(74, 68, 108, 100, 2, 2, state, '#efece2', { bar: 6, cloth });
      sill(60, 178, 136);
    },
    /** Sheets of corrugated iron on a frame, with a small window and board shutters. */
    [IRON](state, cloth) {
      for (let x = 0; x < C; x += 11) {
        slab(x, 0, 6, C, '#dcdcd6', 214);
        slab(x + 6, 0, 5, C, '#aeb0ac', 110);
      }
      slab(0, 122, C, 3, '#8b8d8a', 190);
      for (let i = 0; i < 10; i++) tone(rng() * C, rng.pick([0, 124]), rng.range(4, 20), rng.range(20, 84), `rgba(126,62,30,${rng.range(0.1, 0.32)})`);
      if (state === BLANK) return;
      if (state === DOOR) return door(92, 72, '#3f6b4c', '#8b6a4a');
      glazing(88, 72, 80, 88, 2, 2, state, '#e9e4d6', { cloth });
      for (const x of [36, 178]) {
        slab(x, 64, 42, 104, '#3f6b4c', 236);
        for (let i = 1; i < 4; i++) tone(x + i * 10.5, 64, 1.5, 104, 'rgba(0,0,0,.35)');
        for (const y of [82, 146]) tone(x, y, 42, 6, 'rgba(0,0,0,.25)');
      }
    },
    /** The white houses the tea and the government built: tall windows under hoods, louvred shutters. */
    [COLONIAL](state, cloth) {
      worn(6);
      slabEdge('#f6f4ec');
      slab(0, 0, 16, C, '#f6f4ec', 214);
      if (state === BLANK) return;
      if (state === DOOR) return door(84, 88, '#2f5a42', '#fbfaf4', 184);
      slab(68, 26, 120, 14, '#fbfaf4', 250);
      tone(68, 40, 120, 5, 'rgba(30,30,24,.3)');
      glazing(84, 52, 88, 150, 2, 4, state, '#fbfaf4', { bar: 4, cloth });
      for (const x of [40, 184]) {
        slab(x, 46, 32, 162, '#3c6650', 232);
        for (let y = 54; y < 200; y += 8) tone(x + 4, y, 24, 3, 'rgba(0,0,0,.32)');
      }
      sill(62, 212, 132, '#f2efe4');
    },
    /** Concrete frame of the last thirty years: sliding panes behind a painted grille, a band of tiles. */
    [CONCRETE](state, cloth) {
      worn(16);
      slabEdge('#c9c4b8');
      for (let y = 206; y < C; y += 12) for (let x = 0; x < C; x += 24) slab(x + 1, y + 1, 22, 10, rng.pick(['#b8604a', '#a95440', '#c26c54']), 190);
      if (state === BLANK) return;
      if (state === DOOR) return door(88, 80, '#7a4a2c', '#d9d4c8');
      slab(24, 34, 208, 13, '#d9d4c8', 252);
      tone(24, 47, 208, 8, 'rgba(24,24,20,.32)');
      glazing(38, 64, 180, 112, 3, 1, state, '#a9b0b3', { bar: 7, cloth });
      map.strokeStyle = 'rgba(238,238,232,.85)';
      map.lineWidth = 2.4;
      for (let x = 50; x < 218; x += 21) map.strokeRect(x, 66, 11, 108);
      sill(28, 186, 200);
    },
  };

  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    for (const g of all) {
      const k = g.canvas.width / (N * C);
      g.save();
      g.setTransform(k, 0, 0, k, c * C * k, r * C * k);
      g.beginPath();
      g.rect(0, 0, C, C);
      g.clip();
    }
    STYLES[r](c, CURTAIN[(r * 3 + c) % CURTAIN.length]);
    for (const g of all) g.restore();
  }
  grain(map, N * C, N * C, rng, 50000, 60, 220, 0.07);
  const mapped = toTexture(map.canvas);
  return { map: mapped, lit: toTexture(lit.canvas), normal: normalFrom(relief.canvas, 1.8), polish: toTexture(polish.canvas, { srgb: false }) };
}

/** Which state the window of a bay is in. */
export function state(rng, { blank = 0 } = {}) {
  if (blank && rng() < blank) return BLANK;
  const k = rng();
  return k < 0.2 ? WARM : k < 0.36 ? COSY : k < 0.45 ? TUBE : k < 0.6 ? DIM : k < 0.8 ? DRAWN : DARK;
}
export { BLANK, DOOR };

/** Upright pieces of wall, gathered into one geometry: each is a bay of the sheet. */
export class Facade {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
  }

  /** One bay from a to b ([x, z], seen from outside left to right), y0 to y1. */
  bay([ax, az], [bx, bz], y0, y1, style, col) {
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const [nx, nz] = [-(bz - az) / l, (bx - ax) / l];
    const e = 0.006; // keeps the neighbours on the sheet out of the picture
    for (const [f, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      this.pos.push(ax + (bx - ax) * f, y0 + (y1 - y0) * y, az + (bz - az) * f);
      this.nor.push(nx, 0, nz);
      this.uv.push((col + e + f * (1 - 2 * e)) / N, 1 - (style + 1 - e - y * (1 - 2 * e)) / N);
    }
    return this;
  }

  /** A whole wall, floors from..to, windows as pick(floor, bay, bays) gives them. */
  wall(a, b, from, to, style, pick) {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / BAY));
    const at = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
    for (let f = from; f < to; f++) for (let i = 0; i < n; i++) this.bay(at(i), at(i + 1), f * STOREY, (f + 1) * STOREY, typeof style === 'function' ? style(f) : style, pick(f, i, n));
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    for (const [name, list, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
    return g;
  }
}
