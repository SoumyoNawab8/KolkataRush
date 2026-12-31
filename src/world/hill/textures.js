// Textures of the Darjeeling map, painted on <canvas> like all the others: no image files, no network.

import { makeRng } from '../../core/rng.js';
import { blotch, canvas, grain, normalFrom, SIGN_FONT, textPanel, toTexture } from '../textures.js';

export const ASPHALT_TILE = 16; // metres of road to one repeat

/** Mountain asphalt, one road wide: patched, cracked along the edges, its paint half gone. */
export function hillRoad() {
  const rng = makeRng(311);
  const W = 1024;
  const H = 1024;
  const m = W / 11; // pixels per metre across
  const v = H / ASPHALT_TILE;
  const crack = (g, x, y, n, step, color, width) => {
    let a = rng() * 6.28;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, y);
    for (let i = 0; i < n; i++) {
      a += rng.range(-0.8, 0.8);
      g.lineTo((x += Math.cos(a) * step), (y += Math.sin(a) * step));
    }
    g.stroke();
  };
  const base = canvas(W, H, (g) => {
    g.fillStyle = '#55544f';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 60; i++) blotch(g, W, H, rng() * W, rng() * H, rng.range(50, 190), rng() < 0.55 ? 'rgba(24,25,26,.2)' : 'rgba(146,140,124,.15)');
    // Repairs: squares of newer, darker asphalt with a tarred rim.
    for (let i = 0; i < 7; i++) {
      const [x, y, w, h] = [rng.range(40, W - 260), rng.range(20, H - 200), rng.range(90, 240), rng.range(60, 180)];
      g.fillStyle = `rgba(${rng.int(34, 48)},${rng.int(36, 48)},${rng.int(38, 50)},.34)`;
      g.fillRect(x, y, w, h);
      g.strokeStyle = 'rgba(16,17,18,.32)';
      g.lineWidth = 4;
      g.strokeRect(x, y, w, h);
    }
    for (const c of [0.25, 0.75]) for (const off of [-0.8, 0.8]) {
      const x = c * W + off * m;
      const s = g.createLinearGradient(x - 40, 0, x + 40, 0);
      s.addColorStop(0, 'rgba(18,19,21,0)');
      s.addColorStop(0.5, 'rgba(18,19,21,.28)');
      s.addColorStop(1, 'rgba(18,19,21,0)');
      g.fillStyle = s;
      g.fillRect(x - 40, 0, 80, H);
    }
    grain(g, W, H, rng, 70000, 26, 165, 0.24);
    for (let i = 0; i < 14; i++) crack(g, rng() < 0.75 ? (rng() < 0.5 ? rng.range(0, 130) : W - rng.range(0, 130)) : rng() * W, rng() * H, 26, 9, 'rgba(14,14,15,.42)', 1.8);
  });
  const paint = (g, ink) => {
    g.fillStyle = ink;
    for (const x of [0.34 * m, W - 0.46 * m]) g.fillRect(x, 0, 0.12 * m, H);
    for (let k = 0; k < 2; k++) g.fillRect(W / 2 - 0.06 * m, (k * 8 + 1) * v, 0.12 * m, 3 * v);
  };
  const color = canvas(W, H, (g) => {
    g.drawImage(base, 0, 0);
    paint(g, 'rgba(228,226,214,.8)');
    // Tyres, rain and grit have taken most of the paint back.
    grain(g, W, H, rng, 20000, 48, 84, 0.5, 3.4);
    for (let i = 0; i < 40; i++) blotch(g, W, H, rng() < 0.5 ? rng.range(0, 90) : W - rng.range(0, 90), rng() * H, rng.range(20, 60), 'rgba(84,80,70,.5)');
  });
  const rough = canvas(512, 512, (g) => {
    g.fillStyle = 'rgb(255,214,0)';
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 24; i++) blotch(g, 512, 512, rng() * 512, rng() * 512, rng.range(30, 90), 'rgba(255,140,0,.35)');
    g.scale(0.5, 0.5);
    paint(g, 'rgb(255,130,0)');
  });
  const bump = canvas(512, 512, (g) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, 512, 512);
    grain(g, 512, 512, rng, 50000, 20, 235, 0.5, 2.6);
    for (let i = 0; i < 26; i++) crack(g, rng() * 512, rng() * 512, 20, 8, 'rgba(0,0,0,.8)', 2);
  });
  const normal = normalFrom(bump, 1.2);
  normal.repeat.set(3, 4);
  return { map: toTexture(color), rough: toTexture(rough, { srgb: false }), normal };
}

/** Retaining wall of rough stone. Moss creeps out of the joints and hangs from the top edge. 4 m x 4 m. */
export function mossStone() {
  const rng = makeRng(52);
  const N = 512;
  const height = canvas(N, N, (g) => {
    g.fillStyle = '#101010';
    g.fillRect(0, 0, N, N);
    let y = 0;
    for (let row = 0; row < 11; row++) {
      const h = row === 10 ? N - y : rng.range(36, 58);
      for (let x = -rng.range(0, 60); x < N;) {
        const w = rng.range(44, 104);
        const l = rng.int(120, 225);
        for (const ox of [0, N]) {
          g.fillStyle = `rgb(${l},${l},${l})`;
          g.beginPath();
          g.roundRect(x + ox + 3, y + 3, w - 6, h - 6, 9);
          g.fill();
        }
        x += w;
      }
      y += h;
      if (y >= N) break;
    }
    grain(g, N, N, rng, 26000, 0, 255, 0.16, 3);
  });
  const color = canvas(N, N, (g) => {
    g.drawImage(height, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = '#a19b8e';
    g.fillRect(0, 0, N, N);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 40; i++) blotch(g, N, N, rng() * N, rng() * N, rng.range(20, 80), rng() < 0.5 ? 'rgba(48,46,40,.36)' : 'rgba(140,124,96,.22)');
    for (let i = 0; i < 70; i++) blotch(g, N, N, rng() * N, rng() * N, rng.range(8, 46), `rgba(${rng.int(58, 80)},${rng.int(74, 96)},${rng.int(36, 48)},.34)`);
    for (let x = 0; x < N; x += 5) {
      g.fillStyle = `rgba(${rng.int(54, 74)},${rng.int(72, 94)},${rng.int(34, 44)},.5)`;
      g.fillRect(x, 0, 6, rng.range(6, 40));
    }
  });
  return { map: toTexture(color), normal: normalFrom(height, 2.6) };
}

/** Sheer hillside cut for the road: slanting beds of grey-brown rock, wet and green in the cracks. 8 m x 8 m. */
export function cliff() {
  const rng = makeRng(71);
  const N = 512;
  const height = canvas(N, N, (g) => {
    g.fillStyle = '#787878';
    g.fillRect(0, 0, N, N);
    for (let i = 0; i < 260; i++) {
      const [x, y, w] = [rng() * N, rng() * N, rng.range(40, 170)];
      const l = rng.int(40, 220);
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
        g.save();
        g.translate(x + ox, y + oy);
        g.rotate(-0.42 + (i % 7) * 0.05);
        g.fillStyle = `rgba(${l},${l},${l},.5)`;
        g.beginPath();
        g.moveTo(-w / 2, 0);
        g.lineTo(-w * 0.2, -w * 0.16);
        g.lineTo(w * 0.45, -w * 0.1);
        g.lineTo(w / 2, w * 0.06);
        g.lineTo(0, w * 0.13);
        g.fill();
        g.restore();
      }
    }
    grain(g, N, N, rng, 30000, 0, 255, 0.14, 3);
  });
  const color = canvas(N, N, (g) => {
    g.drawImage(height, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = '#a99a83';
    g.fillRect(0, 0, N, N);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 34; i++) blotch(g, N, N, rng() * N, rng() * N, rng.range(30, 90), rng() < 0.5 ? 'rgba(44,40,34,.4)' : 'rgba(150,120,82,.25)');
    for (let i = 0; i < 70; i++) blotch(g, N, N, rng() * N, rng() * N, rng.range(10, 60), `rgba(${rng.int(52, 80)},${rng.int(84, 118)},${rng.int(32, 46)},.55)`);
  });
  return { map: toTexture(color), normal: normalFrom(height, 2.4) };
}

/** Hillside cover: fern, moss, grass and low leaves seen from the road. 7 m x 7 m, tinted by the ground material. */
export function undergrowth() {
  const rng = makeRng(17);
  const N = 512;
  const c = canvas(N, N, (g) => {
    g.fillStyle = '#6d7a4c';
    g.fillRect(0, 0, N, N);
    for (let i = 0; i < 50; i++) blotch(g, N, N, rng() * N, rng() * N, rng.range(30, 100), rng() < 0.5 ? 'rgba(40,58,26,.45)' : 'rgba(150,158,92,.3)');
    for (let i = 0; i < 9000; i++) {
      const [x, y, a, l] = [rng() * N, rng() * N, rng() * 6.28, rng.range(4, 13)];
      const k = rng();
      g.strokeStyle = `rgba(${40 + k * 120},${66 + k * 118},${26 + k * 62},.62)`;
      g.lineWidth = rng.range(1, 3);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
  });
  return { map: toTexture(c), normal: normalFrom(c, 1.5) };
}

/** Corrugated iron, ridges running up the picture; pale, so that paint can tint it. 2 m x 3 m. */
export function corrugated() {
  const rng = makeRng(23);
  const [W, H] = [256, 384];
  const ridges = canvas(W, H, (g) => {
    for (let x = 0; x < W; x++) {
      const l = 128 + 110 * Math.sin((x / W) * Math.PI * 2 * 16);
      g.fillStyle = `rgb(${l},${l},${l})`;
      g.fillRect(x, 0, 1, H);
    }
  });
  const color = canvas(W, H, (g) => {
    for (let x = 0; x < W; x++) {
      const l = 196 + 34 * Math.sin((x / W) * Math.PI * 2 * 16 + 0.9);
      g.fillStyle = `rgb(${l},${l},${l})`;
      g.fillRect(x, 0, 1, H);
    }
    for (let i = 0; i < 26; i++) blotch(g, W, H, rng() * W, rng() * H, rng.range(14, 60), rng() < 0.55 ? 'rgba(120,62,30,.42)' : 'rgba(60,58,52,.28)');
    for (let i = 0; i < 60; i++) {
      g.fillStyle = 'rgba(112,56,26,.3)';
      g.fillRect(rng() * W, rng() * H, rng.range(2, 6), rng.range(20, 90));
    }
    g.fillStyle = 'rgba(40,36,32,.5)';
    g.fillRect(0, H - 4, W, 4); // where the next sheet laps over
  });
  return { map: toTexture(color), normal: normalFrom(ridges, 1.6) };
}

export const SHOP_COLS = 4;
export const SHOP_ROWS = 4;
export const SHOP_SIGN = 0.2; // the part of each picture, from the top, that is the name board
// Invented names, in the manner of the boards along the road.
const SHOPS = [
  ['HILL QUEEN TEA', 'DARJEELING LEAF & DUST', '#1c5a34', '#f3e2a4', 'tea'], ['SONAM WOOLLENS', 'SHAWLS  SWEATERS  CAPS', '#8e1c2a', '#ffffff', 'cloth'],
  ['KANCHAN STORES', 'GROCERY & GENERAL', '#19418a', '#ffd84a', 'jar'], ['MOMO CORNER', 'STEAM  FRY  THUKPA', '#c8391f', '#fff3d6', 'cafe'],
  ['HIMAL MOBILE', 'RECHARGE  REPAIR  XEROX', '#0c7a8c', '#ffffff', 'phone'], ['NORBU CURIOS', 'THANGKA  BRASS  MASKS', '#5a2c6a', '#ffd98a', 'curio'],
  ['CLOUD 9 CAFE', 'TEA  COFFEE  CAKE', '#3a2a20', '#f2c668', 'cafe'], ['', '', '#5c6a74', '#ffffff', 'shut'],
  ['MOUNTAIN VIEW HOTEL', 'FOODING & LODGING', '#16324f', '#ffffff', 'cafe'], ['TASHI FAST FOOD', 'CHOWMEIN  ROLL  MOMO', '#d9a21a', '#7a1414', 'cafe'],
  ['SABJI BHANDAR', 'FRESH FROM THE HILLS', '#2f7a34', '#fff6d0', 'fruit'], ['LEPCHA HANDLOOM', 'WOVEN IN THE HILLS', '#2c6a4a', '#ffffff', 'cloth'],
  ['PEMA PROVISION', 'RICE  DAL  OIL  SPICE', '#b8441c', '#ffffff', 'jar'], ['GHUM FRUIT STALL', 'ORANGES FROM SITTONG', '#e07a1c', '#2a1408', 'fruit'],
  ['', '', '#7c5a3c', '#ffffff', 'shut'], ['TISTA SHAWL HOUSE', 'SINCE 1961', '#1f2f5c', '#f3d98a', 'cloth'],
];
export const SHOP_KINDS = SHOPS.map((s) => s[4]);

/** Name boards and back walls of the shops, each 4 m x 3 m, and what of them glows after dark. */
export function shopFronts() {
  const [w, h] = [384, 288];
  const top = Math.round(h * SHOP_SIGN);
  const GOODS = ['#c9382c', '#e2b23a', '#3c7a4a', '#e8e2d0', '#2f5fa8', '#8a4a24', '#d86a2c', '#7a3a7c'];
  const WOOL = ['#b3202e', '#e9a63a', '#2a5b9c', '#efe7da', '#2f7a5a', '#6a2f7c', '#d8638c', '#27344a'];
  const shade = (g, x, y, a, b, c0, c1) => {
    const s = g.createLinearGradient(x, y, x, y + b);
    s.addColorStop(0, c0);
    s.addColorStop(1, c1);
    g.fillStyle = s;
    g.fillRect(x, y, a, b);
  };
  /** Shelves up the back wall, filled by fill(x, y, height of the shelf). */
  const shelves = (g, rows, fill) => {
    const step = (h - top - 60) / rows;
    for (let r = 0; r < rows; r++) {
      const y = top + 10 + (r + 1) * step;
      shade(g, 14, y - step + 6, w - 28, step - 6, 'rgba(0,0,0,.45)', 'rgba(0,0,0,.12)');
      for (let x = 18; x < w - 26;) x += fill(x, y, step - 10);
      g.fillStyle = '#8a6440';
      g.fillRect(12, y, w - 24, 6);
      g.fillStyle = 'rgba(0,0,0,.4)';
      g.fillRect(12, y + 6, w - 24, 3);
    }
  };
  const back = {
    jar: (g, rng) => shelves(g, 4, (x, y, s) => {
      const a = rng.range(9, 17);
      const b = s * rng.range(0.55, 0.95);
      g.fillStyle = rng.pick(GOODS);
      g.fillRect(x, y - b, a, b);
      g.fillStyle = 'rgba(255,255,255,.5)';
      g.fillRect(x + 1, y - b * 0.66, a - 2, b * 0.26);
      g.fillStyle = 'rgba(255,255,255,.25)';
      g.fillRect(x + 1, y - b, 2, b);
      return a + 1.5;
    }),
    tea: (g, rng) => shelves(g, 3, (x, y, s) => {
      const a = rng.range(24, 32);
      g.fillStyle = rng.pick(['#1c5a34', '#c9a545', '#8e1c2a', '#19418a', '#2a2622']);
      g.fillRect(x, y - s * 0.86, a, s * 0.86);
      g.fillStyle = '#f0e2b4';
      g.fillRect(x + 4, y - s * 0.6, a - 8, s * 0.3);
      shade(g, x, y - s * 0.86, 4, s * 0.86, 'rgba(255,255,255,.5)', 'rgba(255,255,255,.1)');
      return a + 5;
    }),
    cloth: (g, rng) => shelves(g, 3, (x, y, s) => {
      for (let k = 0; k < 6; k++) {
        g.fillStyle = rng.pick(WOOL);
        g.fillRect(x, y - (k + 1) * (s / 6.4), 40, s / 6.4 - 1.5);
        g.fillStyle = 'rgba(0,0,0,.22)';
        g.fillRect(x + 34, y - (k + 1) * (s / 6.4), 6, s / 6.4 - 1.5);
      }
      return 45;
    }),
    fruit: (g, rng) => shelves(g, 3, (x, y, s) => {
      g.fillStyle = '#8c6438';
      g.fillRect(x, y - s * 0.5, 50, s * 0.5);
      const c = rng.pick(['#d8641e', '#b3221c', '#4d7a2a', '#e8c23a', '#efe9d8']);
      for (let k = 0; k < 12; k++) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(x + 5 + (k % 6) * 8, y - s * 0.55 - Math.floor(k / 6) * 6, 5, 0, 7);
        g.fill();
      }
      return 55;
    }),
    phone: (g, rng) => {
      shade(g, 12, top, w - 24, h - top, '#e6ecee', '#a9b4b8');
      for (let i = 0; i < 12; i++) {
        const [x, y] = [26 + (i % 6) * 57, top + 18 + Math.floor(i / 6) * 72];
        g.fillStyle = rng.pick(['#0c7a8c', '#d8322a', '#6a2f7c', '#e9a63a', '#1f63bd', '#2f8a58']);
        g.fillRect(x, y, 46, 62);
        g.fillStyle = '#f7f7f4';
        g.fillRect(x + 14, y + 8, 18, 32);
        g.fillRect(x + 6, y + 48, 34, 5);
      }
    },
    curio: (g, rng) => {
      shade(g, 12, top, w - 24, h - top, '#6a2a22', '#38140f');
      for (let i = 0; i < 5; i++) {
        const x = 26 + i * 70;
        g.fillStyle = rng.pick(['#1f3a6a', '#7a1f2c', '#23563c', '#a8741c']);
        g.fillRect(x, top + 12, 52, 112);
        g.fillStyle = '#e2c47a';
        g.fillRect(x + 8, top + 28, 36, 70);
        for (let k = 3; k > 0; k--) {
          g.fillStyle = ['', '#f4e6b4', '#c6322a', '#1f5a8c'][k];
          g.beginPath();
          g.arc(x + 26, top + 62, k * 5.4, 0, 7);
          g.fill();
        }
      }
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? '#c9983a' : '#8a6a3a';
        g.fillRect(22 + i * 21, top + 144 + (i % 3) * 6, 14, 26 - (i % 3) * 6);
      }
    },
    cafe: (g, rng) => {
      shade(g, 12, top, w - 24, h - top, '#c9a06a', '#6a4526');
      for (let x = 12; x < w - 12; x += 24) {
        g.fillStyle = 'rgba(60,34,16,.35)';
        g.fillRect(x, h - 96, 2, 96);
      }
      g.fillStyle = '#17241c';
      g.fillRect(30, top + 16, 128, 82);
      g.fillStyle = '#ece8d8';
      for (let i = 0; i < 6; i++) g.fillRect(40, top + 27 + i * 11, rng.range(40, 74), 4), g.fillRect(130, top + 27 + i * 11, 18, 4);
      // A picture of the snows, and a calendar.
      shade(g, 190, top + 16, 98, 62, '#6fa0d0', '#dfe9f0');
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(190, top + 78);
      for (const [x, y] of [[212, 52], [226, 60], [246, 34], [262, 54], [288, 66], [288, 78]]) g.lineTo(x, top + y);
      g.fill();
      g.fillStyle = '#c6322a';
      g.fillRect(314, top + 20, 34, 16);
      g.fillStyle = '#f4f1ea';
      g.fillRect(314, top + 36, 34, 36);
    },
  };
  const board = (g, name, note, bg, ink) => {
    shade(g, 0, 0, w, top, bg, bg);
    shade(g, 0, 0, w, top, 'rgba(255,255,255,.16)', 'rgba(0,0,0,.2)');
    g.strokeStyle = ink;
    g.globalAlpha *= 0.8;
    g.lineWidth = 2;
    g.strokeRect(5, 4, w - 10, top - 9);
    g.globalAlpha /= 0.8;
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 32px ${SIGN_FONT}`;
    g.fillText(name, w / 2, top * 0.4, w - 40);
    g.font = `600 14px ${SIGN_FONT}`;
    g.fillText(note, w / 2, top * 0.77, w - 60);
  };
  const draw = (g, lit) => SHOPS.forEach(([name, note, bg, ink, kind], i) => {
    const rng = makeRng(80 + i);
    g.save();
    g.translate((i % SHOP_COLS) * w, Math.floor(i / SHOP_COLS) * h);
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    g.fillStyle = lit ? '#000' : '#5a5145';
    g.fillRect(0, 0, w, h);
    if (kind === 'shut') {
      if (!lit) {
        for (let y = top; y < h; y += 11) shade(g, 0, y, w, 11, bg, '#39424a');
        for (let k = 0; k < 14; k++) blotch(g, w, h, rng() * w, rng.range(top, h), rng.range(10, 46), rng() < 0.5 ? 'rgba(112,60,28,.4)' : 'rgba(30,28,26,.3)');
        g.fillStyle = bg;
        g.fillRect(0, 0, w, top);
        // Bills pasted over one another.
        for (let k = 0; k < 5; k++) {
          g.fillStyle = rng.pick(['#e8e2d0', '#e9c64a', '#d86a5a', '#a9c4d8']);
          g.fillRect(rng.range(20, w - 80), rng.range(top + 40, h - 90), 44, 60);
        }
      }
    } else {
      back[kind](g, rng);
      if (lit) {
        // By lamplight: the same wall, warm above and dim below.
        g.globalCompositeOperation = 'multiply';
        shade(g, 0, top, w, h - top, '#ffd596', '#6e451e');
        g.globalCompositeOperation = 'source-over';
      }
    }
    if (name) {
      g.globalAlpha = lit ? 0.55 : 1;
      board(g, name, note, bg, ink);
      g.globalAlpha = 1;
    }
    g.restore();
  });
  const paint = (lit) => toTexture(canvas(w * SHOP_COLS, h * SHOP_ROWS, (g) => draw(g, lit)), { repeat: false });
  return { map: paint(false), lit: paint(true) };
}

/** One printed prayer flag, white, to be tinted with one of the five colours. */
export function flagPrint() {
  const rng = makeRng(5);
  return toTexture(canvas(64, 80, (g) => {
    g.fillStyle = '#f4f2ec';
    g.fillRect(0, 0, 64, 80);
    g.fillStyle = 'rgba(30,28,40,.55)';
    for (let y = 8; y < 74; y += 5) for (let x = 6; x < 58; x += 4) if (rng() < 0.62) g.fillRect(x, y, 3, 2);
    g.fillRect(24, 30, 17, 20); // the wind horse in the middle
  }), { repeat: false });
}

/** A spray of long needles or a flat frond, on transparent ground. */
export function needles() {
  const rng = makeRng(29);
  const N = 256;
  const t = toTexture(canvas(N, N, (g) => {
    g.fillStyle = 'rgba(38,58,34,0)';
    g.fillRect(0, 0, N, N);
    for (let i = 0; i < 11; i++) {
      const x0 = N / 2 + (i - 5) * 7;
      const reach = (i - 5) * 20;
      for (let k = 0; k < 74; k++) {
        const f = k / 74;
        const x = x0 + reach * f;
        const y = 6 + f * (238 - Math.abs(i - 5) * 13);
        const l = rng.range(9, 24) * (1.1 - f * 0.55);
        const s = rng() < 0.5 ? -1 : 1;
        const c = rng();
        g.strokeStyle = `rgb(${70 + c * 90},${98 + c * 92},${58 + c * 52})`;
        g.lineWidth = rng.range(1.4, 3);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + s * l, y + l * 0.75);
        g.stroke();
      }
    }
  }), { repeat: false });
  return t;
}

/** Soft round puff for steam and blown mist. */
export function steamPuff() {
  const rng = makeRng(41);
  return toTexture(canvas(128, 128, (g) => {
    for (let i = 0; i < 26; i++) {
      const a = rng() * 6.28;
      const d = rng() * 30;
      const r = rng.range(16, 34);
      const [x, y] = [64 + Math.cos(a) * d, 64 + Math.sin(a) * d];
      const s = g.createRadialGradient(x, y, 0, x, y, r);
      s.addColorStop(0, 'rgba(255,255,255,.2)');
      s.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = s;
      g.fillRect(0, 0, 128, 128);
    }
  }), { repeat: false });
}

/** Green highway sign: the place large, its height or the distance under it. */
export const greenSign = (name, local, note) => textPanel(1024, 440, {
  bg: '#0b6a3c', border: '#f4f7fa',
  items: [{ text: name, y: 0.33, size: 190 }, { text: local, y: 0.62, size: 92, bengali: true, weight: 600 }, { text: note, y: 0.83, size: 84, weight: 600, color: '#f7e27a' }],
});

/** Yellow enamel name board of a hill railway station. */
export const stationBoard = (name, local, height) => textPanel(1024, 400, {
  bg: '#f2c21c', border: '#17130c',
  items: [{ text: local, y: 0.24, size: 88, bengali: true, color: '#17130c' }, { text: name, y: 0.54, size: 142, color: '#17130c' }, { text: height, y: 0.83, size: 62, color: '#17130c', weight: 600 }],
});
