// Every texture in the game is painted here on <canvas>. No image files, no network.

import * as THREE from 'three';
import { makeRng } from '../core/rng.js';
import { FACADES, FACADE_TILE, paintFacade } from './facades.js';

export { FACADE_TILE };

export const SIGN_FONT = "Bahnschrift, 'DIN Condensed', 'Roboto Condensed', 'Arial Narrow', Arial, sans-serif";
export const BENGALI_FONT = "'Nirmala UI', 'Noto Sans Bengali', 'Bangla Sangam MN', 'Kohinoor Bangla', Vrinda, sans-serif";

let maxAniso = 4;
export function setAnisotropy(v) {
  maxAniso = v;
}

export function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d', { willReadFrequently: false }), w, h);
  return c;
}

export function toTexture(c, { srgb = true, repeat = true, aniso = maxAniso } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = aniso;
  return t;
}

/** Scatter single-pixel-ish grain over a canvas. */
export function grain(g, w, h, rng, count, lo, hi, alpha, size = 1.6) {
  for (let i = 0; i < count; i++) {
    const v = rng.range(lo, hi) | 0;
    g.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    const s = rng.range(0.6, size);
    g.fillRect(rng() * w, rng() * h, s, s);
  }
}

/** Blotch that wraps across tile edges so the texture stays seamless. */
export function blotch(g, w, h, x, y, r, color) {
  for (const ox of [-w, 0, w]) {
    for (const oy of [-h, 0, h]) {
      const cx = x + ox;
      const cy = y + oy;
      if (cx < -r || cy < -r || cx > w + r || cy > h + r) continue;
      const grd = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      grd.addColorStop(0, color);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }
}

/** Builds a tangent-space normal map from the brightness of a canvas. */
export function normalFrom(src, strength = 1) {
  const { width: w, height: h } = src;
  const d = src.getContext('2d').getImageData(0, 0, w, h).data;
  const c = canvas(w, h, (g) => {
    const out = g.createImageData(w, h);
    const at = (x, y) => d[((y < 0 ? y + h : y >= h ? y - h : y) * w + (x < 0 ? x + w : x >= w ? x - w : x)) * 4] / 255;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (at(x - 1, y) - at(x + 1, y)) * strength;
        const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
        const l = Math.sqrt(dx * dx + dy * dy + 1);
        const i = (y * w + x) * 4;
        out.data[i] = (dx / l) * 127 + 128;
        out.data[i + 1] = (dy / l) * 127 + 128;
        out.data[i + 2] = (1 / l) * 127 + 128;
        out.data[i + 3] = 255;
      }
    }
    g.putImageData(out, 0, 0);
  });
  return toTexture(c, { srgb: false });
}

// ---------------------------------------------------------------- road

export const ROAD_TILE = 18; // metres of road covered by one texture repeat

/** Four-lane carriageway, 16 m wide: aggregate, tyre-polished wheel paths, tar seams, markings. */
function road() {
  const rng = makeRng(11);
  const W = 1024;
  const H = 1024;
  const m = W / 16; // pixels per metre across
  const v = H / ROAD_TILE; // pixels per metre along

  const base = canvas(W, H, (g) => {
    g.fillStyle = '#59554d';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 46; i++) {
      const dark = rng() < 0.5;
      blotch(g, W, H, rng() * W, rng() * H, rng.range(60, 200), dark ? 'rgba(30,28,26,.16)' : 'rgba(158,144,120,.13)');
    }
    // Wheel paths, darker where rubber builds up.
    for (let lane = 0; lane < 4; lane++) {
      const c = (1 + 3.5 * (lane + 0.5)) * m;
      for (const off of [-0.8, 0.8]) {
        const x = c + off * m;
        const grd = g.createLinearGradient(x - 34, 0, x + 34, 0);
        grd.addColorStop(0, 'rgba(20,20,23,0)');
        grd.addColorStop(0.5, 'rgba(20,20,23,.26)');
        grd.addColorStop(1, 'rgba(20,20,23,0)');
        g.fillStyle = grd;
        g.fillRect(x - 34, 0, 68, H);
      }
    }
    grain(g, W, H, rng, 60000, 30, 160, 0.22);
  });

  const paint = (g, white, yellow) => {
    g.fillStyle = white;
    for (let lane = 1; lane < 4; lane++) {
      const x = (1 + 3.5 * lane) * m - 0.075 * m;
      for (let k = 0; k < 2; k++) g.fillRect(x, (k * 9 + 1) * v, 0.15 * m, 3.4 * v);
    }
    g.fillRect(0.7 * m, 0, 0.17 * m, H);
    g.fillStyle = yellow;
    g.fillRect(W - 0.87 * m, 0, 0.17 * m, H);
  };

  const color = canvas(W, H, (g) => {
    g.drawImage(base, 0, 0);
    paint(g, 'rgba(222,220,208,.8)', 'rgba(222,176,56,.8)');
    // Wear the paint back so it does not look freshly printed.
    grain(g, W, H, rng, 15000, 50, 84, 0.4, 2.6);
  });

  const rough = canvas(512, 512, (g) => {
    g.fillStyle = 'rgb(255,222,0)'; // G = roughness, B = metalness
    g.fillRect(0, 0, 512, 512);
    for (let lane = 0; lane < 4; lane++) {
      const c = ((1 + 3.5 * (lane + 0.5)) * m) / 2;
      g.fillStyle = 'rgba(255,150,0,.5)';
      g.fillRect(c - 36, 0, 18, 512);
      g.fillRect(c + 18, 0, 18, 512);
    }
    g.scale(0.5, 0.5);
    paint(g, 'rgb(255,130,0)', 'rgb(255,130,0)');
  });

  const bump = canvas(512, 512, (g) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, 512, 512);
    grain(g, 512, 512, makeRng(5), 52000, 20, 235, 0.5, 2.4);
  });
  const normal = normalFrom(bump, 1.1);
  normal.repeat.set(4, 4.5);
  return { map: toTexture(color), rough: toTexture(rough, { srgb: false }), normal };
}

// ---------------------------------------------------------------- roadside

/** Dirt gathered along one edge of a strip. */
function blotchLine(g, x, h) {
  const d = g.createLinearGradient(x, 0, x ? x - 34 : 34, 0);
  d.addColorStop(0, 'rgba(70,60,46,.5)');
  d.addColorStop(1, 'rgba(70,60,46,0)');
  g.fillStyle = d;
  g.fillRect(x ? x - 34 : 0, 0, 34, h);
}

function kerb() {
  const rng = makeRng(3);
  const t = toTexture(
    canvas(128, 1024, (g, w, h) => {
      // Four pairs of blocks, no two equally worn: faded paint, chips down to the concrete, road dirt.
      const b = h / 8;
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? rng.pick(['#2c62a8', '#3a6ba8', '#28569a']) : rng.pick(['#e2dfd4', '#d6d2c5', '#e9e6dc']);
        g.fillRect(0, i * b, w, b);
        for (let k = rng.int(3, 9); k > 0; k--) blotch(g, w, h, rng() * w, i * b + rng() * b, rng.range(3, 13), 'rgba(140,133,120,.8)');
        g.fillStyle = 'rgba(28,25,22,.5)';
        g.fillRect(0, i * b, w, 3);
      }
      for (let k = 0; k < 90; k++) {
        const y = rng() * h;
        g.fillStyle = `rgba(74,64,50,${rng.range(0.05, 0.2)})`;
        g.fillRect(0, y, w, rng.range(2, 12));
      }
      for (const x of [0, w]) blotchLine(g, x, h);
      grain(g, w, h, rng, 6000, 20, 120, 0.16, 2);
    })
  );
  t.repeat.set(1, 0.25);
  return t;
}

function pavers() {
  const rng = makeRng(21);
  const c = canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#8d8478';
    g.fillRect(0, 0, w, h);
    const tones = ['#b3a593', '#a89a89', '#b9aa95', '#a4685a', '#b07565'];
    for (let y = 0; y < 16; y++) {
      for (let x = -1; x < 8; x++) {
        g.fillStyle = (x + y) % 4 === 0 ? tones[3 + (y % 2)] : tones[rng.int(0, 2)];
        g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28);
      }
    }
    grain(g, w, h, rng, 9000, 40, 190, 0.18);
  });
  return { map: toTexture(c), normal: normalFrom(c, 1.2) };
}

function grass() {
  const rng = makeRng(33);
  const c = canvas(512, 512, (g, w, h) => {
      g.fillStyle = '#5c6433';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        blotch(g, w, h, rng() * w, rng() * h, rng.range(40, 130), rng.pick(['rgba(122,120,60,.35)', 'rgba(50,70,30,.35)', 'rgba(156,130,90,.6)', 'rgba(148,124,88,.7)']));
      }
      for (let i = 0; i < 11000; i++) {
        g.strokeStyle = rng.pick(['rgba(118,140,66,.45)', 'rgba(60,84,38,.45)', 'rgba(168,160,98,.4)', 'rgba(44,60,28,.4)']);
        const x = rng() * w;
        const y = rng() * h;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + rng.range(-3, 3), y - rng.range(2, 8));
        g.stroke();
      }
    });
  return { map: toTexture(c), normal: normalFrom(c, 1.6) };
}

/** Trampled sandy earth with pebbles, wheel tracks and a little dry grass. */
function dirt() {
  const rng = makeRng(61);
  const c = canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#a08c70';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) blotch(g, w, h, rng() * w, rng() * h, rng.range(25, 100), rng.pick(['rgba(126,106,80,.4)', 'rgba(182,162,132,.4)', 'rgba(108,92,70,.35)', 'rgba(150,132,102,.4)', 'rgba(112,112,66,.22)']));
    grain(g, w, h, rng, 26000, 70, 190, 0.16);
    for (let i = 0; i < 1500; i++) {
      const r = rng.range(0.6, 2.4);
      const x = rng() * w;
      const y = rng() * h;
      g.fillStyle = 'rgba(60,48,34,.45)';
      g.fillRect(x, y + r * 0.6, r * 1.5, r * 0.8);
      g.fillStyle = rng.pick(['#b7a78c', '#8d7c62', '#c4b69c', '#776751']);
      g.beginPath();
      g.ellipse(x, y, r, r * 0.75, rng() * 3, 0, 6.28);
      g.fill();
    }
    for (let i = 0; i < 700; i++) {
      g.strokeStyle = rng.pick(['rgba(124,126,70,.5)', 'rgba(96,104,54,.45)']);
      const x = rng() * w;
      const y = rng() * h;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + rng.range(-3, 3), y - rng.range(2, 6));
      g.stroke();
    }
  });
  return { map: toTexture(c), normal: normalFrom(c, 2.4) };
}

function hedge() {
  const rng = makeRng(8);
  const c = canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#22391a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 7000; i++) {
      const t = i / 7000;
      const l = 22 + t * 26 + rng.range(-6, 6);
      g.fillStyle = `hsl(${rng.range(88, 116)},${rng.range(32, 52)}%,${l}%)`;
      g.save();
      g.translate(rng() * w, rng() * h);
      g.rotate(rng() * 6.28);
      g.beginPath();
      g.ellipse(0, 0, rng.range(4, 9), rng.range(2, 4), 0, 0, 6.28);
      g.fill();
      g.restore();
    }
  });
  return { map: toTexture(c), normal: normalFrom(c, 2.2) };
}

function concrete() {
  const rng = makeRng(14);
  const c = canvas(512, 512, (g, w, h) => {
      g.fillStyle = '#b4afa6';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 30; i++) blotch(g, w, h, rng() * w, rng() * h, rng.range(40, 150), rng.pick(['rgba(90,86,80,.2)', 'rgba(220,214,204,.22)']));
      grain(g, w, h, rng, 12000, 60, 220, 0.14);
      g.strokeStyle = 'rgba(70,66,60,.5)';
      g.lineWidth = 2;
      g.strokeRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        g.fillStyle = 'rgba(60,54,46,.10)';
        g.fillRect(rng() * w, 0, rng.range(3, 14), rng.range(60, 380));
      }
    });
  // Shutter-board joints, pour lines and pinholes, finer than the colour map shows.
  const relief = canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#909090';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) blotch(g, w, h, rng() * w, rng() * h, rng.range(20, 90), rng() < 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.12)');
    grain(g, w, h, rng, 26000, 40, 220, 0.2, 2.2);
    for (let i = 0; i < 160; i++) blotch(g, w, h, rng() * w, rng() * h, rng.range(1.5, 4), 'rgba(0,0,0,.6)');
    g.fillStyle = 'rgba(0,0,0,.4)';
    for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 2, h);
    g.fillRect(0, 0, w, 4);
  });
  const rough = canvas(256, 256, (g, w, h) => {
    g.fillStyle = 'rgb(255,214,0)';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) blotch(g, w, h, rng() * w, rng() * h, rng.range(10, 50), rng() < 0.5 ? 'rgba(255,150,0,.4)' : 'rgba(255,255,0,.4)');
  });
  return { map: toTexture(c), normal: normalFrom(relief, 1.3), rough: toTexture(rough, { srgb: false }) };
}

function waterNormal() {
  const rng = makeRng(77);
  const c = canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) {
      const up = rng() < 0.5;
      blotch(g, w, h, rng() * w, rng() * h, rng.range(8, 34), up ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.22)');
    }
  });
  return normalFrom(c, 2.4);
}

// ---------------------------------------------------------------- foliage (alpha cut-outs)

// ---------------------------------------------------------------- buildings

/** Uploads one painted facade: colour, roughness/metalness, lit rooms and a normal map made from the relief. */
/** Order of the pictures in the atlas of road wear, 4 x 4. */
export const WEAR = ['alligator', 'crackLong', 'crackAcross', 'patch', 'patchOld', 'pothole', 'manhole', 'grate', 'oil', 'skid', 'arrow', 'arrowLeft', 'dhire', 'slow', 'trench', 'sand'];

/** Everything that happens to asphalt: colour with cover in alpha, and its relief. */
function roadWear() {
  const rng = makeRng(77);
  const N = 256;
  const S = N * 4;
  const relief = canvas(S, S, (g) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, S, S);
  });
  const b = relief.getContext('2d');
  const map = canvas(S, S, (g) => {
    const tile = (name, f) => {
      const i = WEAR.indexOf(name);
      for (const c of [g, b]) {
        c.save();
        c.translate((i % 4) * N, Math.floor(i / 4) * N);
        c.beginPath();
        c.rect(2, 2, N - 4, N - 4);
        c.clip();
      }
      f();
      g.restore();
      b.restore();
    };
    /** Wandering line; drawn dark in the colour and deep in the relief. */
    const crack = (x, y, a, len, w, { branch = 0, tone = 'rgba(12,12,13,.92)', depth = '#101010', wander = 0.5 } = {}) => {
      const pts = [[x, y]];
      for (let l = 0; l < len; l += 6) {
        a += rng.range(-wander, wander);
        x += Math.cos(a) * 6;
        y += Math.sin(a) * 6;
        pts.push([x, y]);
        if (rng() < branch) crack(x, y, a + rng.pick([-1, 1]) * rng.range(0.6, 1.4), len * 0.35, w * 0.7, { branch: branch * 0.4, tone, depth, wander });
        a *= 0.94;
      }
      for (const [c, col, k] of [[g, tone, 1], [b, depth, 1.4]]) {
        c.strokeStyle = col;
        c.lineWidth = w * k;
        c.lineJoin = 'round';
        c.beginPath();
        pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
        c.stroke();
      }
    };
    /** Closed ragged outline. */
    const blob = (c, r, rough, seed, sx = 1, sy = 1) => {
      const q = makeRng(seed);
      const k = Array.from({ length: 26 }, () => 1 - q() * rough);
      c.beginPath();
      for (let i = 0; i <= 26; i++) {
        const t = (i / 26) * Math.PI * 2;
        const R = r * k[i % 26];
        c.lineTo(N / 2 + Math.cos(t) * R * sx, N / 2 + Math.sin(t) * R * sy);
      }
      c.closePath();
    };
    const speckle = (n, lo, hi, a, box = [0, 0, N, N]) => {
      for (let i = 0; i < n; i++) {
        const v = rng.range(lo, hi) | 0;
        g.fillStyle = `rgba(${v},${v},${v},${a})`;
        g.fillRect(box[0] + rng() * box[2], box[1] + rng() * box[3], rng.range(1, 2.4), rng.range(1, 2.4));
      }
    };

    tile('alligator', () => {
      // Fatigue cracking: a net of small cells, densest in the middle.
      const p = [];
      for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) p.push([(x + rng() * 0.9) * 20 + 2, (y + rng() * 0.9) * 20 + 2]);
      const near = (x, y) => Math.max(0, 1 - Math.hypot(x - N / 2, (y - N / 2) * 0.8) / 118);
      for (let i = 0; i < p.length; i++) {
        for (const j of [i + 1, i + 13]) {
          if (j >= p.length || (j === i + 1 && j % 13 === 0) || rng() < 0.12) continue;
          const k = near((p[i][0] + p[j][0]) / 2, (p[i][1] + p[j][1]) / 2);
          if (k < 0.08) continue;
          for (const [c, col, w] of [[g, `rgba(10,10,11,${Math.min(0.95, k * 1.8)})`, 1.2 + k * 2], [b, '#0c0c0c', 1.6 + k * 2.6]]) {
            c.strokeStyle = col;
            c.lineWidth = w;
            c.beginPath();
            c.moveTo(...p[i]);
            c.lineTo((p[i][0] + p[j][0]) / 2 + rng.range(-3, 3), (p[i][1] + p[j][1]) / 2 + rng.range(-3, 3));
            c.lineTo(...p[j]);
            c.stroke();
          }
        }
      }
    });
    tile('crackLong', () => {
      crack(N * 0.45, 4, Math.PI / 2, N - 10, 2.6, { branch: 0.05, wander: 0.35 });
      crack(N * 0.66, 60, Math.PI / 2, 120, 1.8, { branch: 0.06, wander: 0.4 });
    });
    tile('crackAcross', () => {
      // Sealed with a brush of bitumen, which shines.
      crack(4, N * 0.5, 0, N - 8, 12, { tone: 'rgba(14,14,15,.94)', depth: '#a4a4a4', wander: 0.22 });
      crack(40, N * 0.2, 0.4, 130, 9, { tone: 'rgba(16,16,17,.9)', depth: '#a0a0a0', wander: 0.25 });
      crack(150, N * 0.84, -0.2, 90, 2.2, { branch: 0.08 });
    });
    for (const [name, tone, a, seed] of [['patch', [34, 35, 37], 0.96, 5], ['patchOld', [92, 91, 88], 0.8, 9]]) {
      tile(name, () => {
        const q = makeRng(seed);
        for (const c of [g, b]) {
          c.beginPath();
          c.moveTo(16 + q() * 6, 14);
          c.lineTo(N - 18 + q() * 6, 18);
          c.lineTo(N - 14, N - 20 + q() * 6);
          c.lineTo(N * 0.45, N - 14 - q() * 5);
          c.lineTo(20, N - 18);
          c.closePath();
          c.save();
          c.clip();
          c.fillStyle = c === g ? `rgba(${tone},${a})` : '#8e8e8e';
          c.fillRect(0, 0, N, N);
          if (c === g) speckle(3600, tone[0] - 24, tone[0] + 62, 0.5);
          c.restore();
          c.strokeStyle = c === g ? 'rgba(10,10,11,.85)' : '#4a4a4a';
          c.lineWidth = c === g ? 5 : 6;
          c.stroke();
        }
      });
    }
    tile('pothole', () => {
      blob(g, 116, 0.3, 3);
      g.fillStyle = 'rgba(28,28,29,.5)';
      g.fill();
      blob(g, 92, 0.32, 4);
      g.fillStyle = 'rgba(58,50,41,1)';
      g.fill();
      g.save();
      g.clip();
      for (let i = 0; i < 700; i++) {
        const v = rng.range(60, 165);
        g.fillStyle = `rgb(${v | 0},${(v * 0.92) | 0},${(v * 0.8) | 0})`;
        g.beginPath();
        g.arc(N / 2 + rng.range(-95, 95), N / 2 + rng.range(-95, 95), rng.range(0.8, 4.4), 0, 7);
        g.fill();
      }
      const shade = g.createLinearGradient(40, 30, 160, 170);
      shade.addColorStop(0, 'rgba(0,0,0,.85)');
      shade.addColorStop(0.5, 'rgba(0,0,0,.1)');
      shade.addColorStop(1, 'rgba(255,240,215,.12)');
      g.fillStyle = shade;
      g.fillRect(0, 0, N, N);
      g.restore();
      g.strokeStyle = 'rgba(8,8,9,.9)';
      g.lineWidth = 5;
      g.stroke();
      const dip = b.createRadialGradient(N / 2, N / 2, 40, N / 2, N / 2, 96);
      dip.addColorStop(0, '#0a0a0a');
      dip.addColorStop(0.75, '#141414');
      dip.addColorStop(1, '#808080');
      blob(b, 98, 0.3, 4);
      b.fillStyle = dip;
      b.fill();
    });
    tile('manhole', () => {
      const ring = (c, r, col) => {
        c.fillStyle = col;
        c.beginPath();
        c.arc(N / 2, N / 2, r, 0, 7);
        c.fill();
      };
      ring(g, 122, 'rgba(120,116,108,.95)');
      ring(b, 122, '#8a8a8a');
      ring(g, 98, '#1a1b1c');
      ring(b, 98, '#303030');
      ring(g, 93, '#4a4845');
      ring(b, 93, '#6c6c6c');
      for (const c of [g, b]) {
        c.save();
        c.beginPath();
        c.arc(N / 2, N / 2, 84, 0, 7);
        c.clip();
        c.fillStyle = c === g ? '#6b6862' : '#c0c0c0';
        for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) c.fillRect(38 + x * 13 + (y % 2) * 6, 38 + y * 13, 8, 8);
        c.restore();
      }
      g.fillStyle = '#4a4845';
      g.fillRect(72, 112, 112, 32);
      b.fillStyle = '#6c6c6c';
      b.fillRect(72, 112, 112, 32);
      for (const [c, col] of [[g, '#8b877f'], [b, '#d0d0d0']]) {
        c.fillStyle = col;
        c.font = '700 22px Arial, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('N K D A', N / 2, N / 2 + 1);
      }
    });
    tile('grate', () => {
      g.fillStyle = '#7d7a73';
      g.fillRect(6, 20, N - 12, N - 40);
      g.fillStyle = '#38383a';
      g.fillRect(18, 32, N - 36, N - 64);
      b.fillStyle = '#8c8c8c';
      b.fillRect(18, 32, N - 36, N - 64);
      for (let i = 0; i < 9; i++) {
        g.fillStyle = '#050505';
        g.fillRect(30 + i * 22.5, 44, 12, N - 88);
        b.fillStyle = '#080808';
        b.fillRect(30 + i * 22.5, 44, 12, N - 88);
      }
    });
    tile('oil', () => {
      for (let i = 0; i < 26; i++) blotch(g, N, N, N / 2 + rng.range(-50, 50), N / 2 + rng.range(-60, 60), rng.range(12, 46), 'rgba(8,8,10,.24)');
      for (let i = 0; i < 30; i++) blotch(g, N, N, N / 2 + rng.range(-95, 95), N / 2 + rng.range(-95, 95), rng.range(2, 7), 'rgba(8,8,10,.5)');
    });
    tile('skid', () => {
      for (const x of [62, 194]) {
        for (let i = 0; i < 12; i++) {
          const grd = g.createLinearGradient(0, 4, 0, N - 4);
          const k = rng.range(0.1, 0.34);
          grd.addColorStop(0, 'rgba(8,8,9,0)');
          grd.addColorStop(rng.range(0.1, 0.35), `rgba(8,8,9,${k})`);
          grd.addColorStop(rng.range(0.7, 0.95), `rgba(8,8,9,${k})`);
          grd.addColorStop(1, 'rgba(8,8,9,0)');
          g.fillStyle = grd;
          g.fillRect(x - 15 + i * 2.5, 4, 3, N - 8);
        }
      }
    });
    /** Thermoplastic paint, rubbed away by tyres. */
    const painted = (draw) => {
      g.fillStyle = 'rgba(232,231,222,.95)';
      b.fillStyle = '#b8b8b8';
      draw(g);
      draw(b);
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 1500; i++) {
        g.fillStyle = `rgba(0,0,0,${rng.range(0.2, 0.85)})`;
        g.fillRect(rng() * N, rng() * N, rng.range(1, 3.4), rng.range(1, 6));
      }
      g.globalCompositeOperation = 'source-over';
    };
    const head = (c, x, y, a) => {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.beginPath();
      c.moveTo(0, -46);
      c.lineTo(38, 16);
      c.lineTo(-38, 16);
      c.closePath();
      c.fill();
      c.restore();
    };
    tile('arrow', () => painted((c) => {
      c.fillRect(118, 80, 20, 168);
      head(c, 128, 56, 0);
    }));
    tile('arrowLeft', () => painted((c) => {
      c.fillRect(148, 80, 20, 168);
      head(c, 158, 56, 0);
      c.fillRect(74, 138, 84, 22);
      head(c, 60, 149, -Math.PI / 2);
    }));
    for (const [name, text, font] of [['dhire', 'ধীরে', BENGALI_FONT], ['slow', 'SLOW', SIGN_FONT]]) {
      tile(name, () => painted((c) => {
        c.font = `700 100px ${font}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.save();
        c.translate(N / 2, N / 2);
        c.scale(1, 1.9);
        c.fillText(text, 0, 4, N - 16);
        c.restore();
      }));
    }
    tile('trench', () => {
      // Reinstated cable trench: a strip of newer, rougher tarmac.
      for (const c of [g, b]) {
        c.fillStyle = c === g ? 'rgba(48,48,50,.94)' : '#747474';
        c.fillRect(0, 78, N, 100);
        c.fillStyle = c === g ? 'rgba(12,12,13,.9)' : '#3c3c3c';
        c.fillRect(0, 74, N, 6);
        c.fillRect(0, 176, N, 6);
      }
      speckle(2200, 26, 120, 0.5, [0, 82, N, 92]);
    });
    tile('sand', () => {
      for (let i = 0; i < 34; i++) blotch(g, N, N, N / 2 + rng.range(-60, 60), N / 2 + rng.range(-86, 86), rng.range(16, 44), 'rgba(150,126,92,.13)');
      for (let i = 0; i < 500; i++) {
        const x = N / 2 + (rng() + rng() + rng() - 1.5) * 90;
        const y = N / 2 + (rng() + rng() - 1) * 110;
        g.fillStyle = rng() < 0.5 ? 'rgba(168,144,108,.7)' : 'rgba(96,80,58,.7)';
        g.fillRect(x, y, rng.range(1, 3), rng.range(1, 3));
      }
    });
  });
  return { map: toTexture(map, { repeat: false }), normal: normalFrom(relief, 2.2) };
}

/** Bark: long, crooked ridges with dark fissures between them. Wraps in both directions. */
function bark() {
  const rng = makeRng(61);
  const c = canvas(256, 512, (g, w, h) => {
    g.fillStyle = '#b9b2a6';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const l = rng.range(14, 90);
      const v = rng.range(60, 235);
      g.strokeStyle = `rgba(${v},${v * 0.95},${v * 0.87},${rng.range(0.1, 0.42)})`;
      g.lineWidth = rng.range(1, 5.5);
      const bend = rng.range(-9, 9);
      for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
        g.beginPath();
        g.moveTo(x + ox, y + oy);
        g.bezierCurveTo(x + ox + bend, y + oy + l * 0.3, x + ox - bend, y + oy + l * 0.7, x + ox + bend * 0.4, y + oy + l);
        g.stroke();
      }
    }
    for (let i = 0; i < 26; i++) blotch(g, w, h, rng() * w, rng() * h, rng.range(8, 30), rng() < 0.5 ? 'rgba(214,216,200,.30)' : 'rgba(74,84,52,.22)'); // lichen and moss
  });
  return { map: toTexture(c), normal: normalFrom(c, 2.4) };
}

function facade(seed, style) {
  const c = paintFacade(seed, style);
  return { map: toTexture(c.map), orm: toTexture(c.orm, { srgb: false }), lit: toTexture(c.lit), normal: normalFrom(c.relief, 1.7) };
}

/** One storey of street-level shops, 28 m wide: painted signboards, shutters, lit interiors. */
function shops() {
  const rng = makeRng(808);
  const W = 1024;
  const H = 128;
  const map = document.createElement('canvas');
  const lit = document.createElement('canvas');
  for (const x of [map, lit]) {
    x.width = W;
    x.height = H;
  }
  const g = map.getContext('2d');
  const e = lit.getContext('2d');
  e.fillStyle = '#000';
  e.fillRect(0, 0, W, H);
  g.fillStyle = '#cfc6b4';
  g.fillRect(0, 0, W, H);
  // Made-up shop names in the style of the area.
  const names = [
    ['মা তারা স্টোর্স', '#b3231c', '#fff'], ['CHA GHAR', '#1c6a37', '#ffe27a'], ['ROLL CORNER', '#f2b10c', '#7a1410'], ['ঔষধালয়', '#1f62b8', '#fff'],
    ['MOBILE POINT', '#16181c', '#7fe0ff'], ['মিষ্টান্ন', '#d6502a', '#fff3c9'], ['BOOKS & XEROX', '#f1efe8', '#1a2c6b'], ['BIRYANI HOUSE', '#7a1238', '#ffd35a'],
  ];
  g.textAlign = e.textAlign = 'center';
  g.textBaseline = e.textBaseline = 'middle';
  names.forEach(([text, bg, fg], i) => {
    const x = i * 128;
    const shut = i === 3 || i === 6;
    g.fillStyle = shut ? '#7f8a90' : '#2a2320';
    g.fillRect(x + 6, 44, 116, 84);
    if (shut) {
      g.fillStyle = 'rgba(0,0,0,.25)';
      for (let y = 46; y < 128; y += 6) g.fillRect(x + 6, y, 116, 2);
    } else {
      // Shelves in the shade at the back, a counter and hanging packets in front.
      const deep = g.createLinearGradient(0, 44, 0, 128);
      deep.addColorStop(0, '#17130f');
      deep.addColorStop(1, '#4a4036');
      g.fillStyle = deep;
      g.fillRect(x + 6, 44, 116, 84);
      for (let row = 0; row < 4; row++) {
        for (let X = x + 12; X < x + 114; X += rng.range(4, 9)) {
          g.fillStyle = `hsla(${rng.range(0, 360)},${rng.range(8, 34)}%,${rng.range(22, 46)}%,.8)`;
          g.fillRect(X, 58 + row * 12 - rng.range(4, 9), rng.range(3, 6), 9);
        }
        g.fillStyle = '#2b241d';
        g.fillRect(x + 8, 59 + row * 12, 112, 2);
      }
      g.fillStyle = '#7d6c57';
      g.fillRect(x + 6 + (i % 2) * 40, 104, 76, 24);
      g.fillStyle = 'rgba(255,255,255,.12)';
      g.fillRect(x + 6 + (i % 2) * 40, 104, 76, 3);

      e.fillStyle = '#ffe2ae';
      e.globalAlpha = 0.5;
      e.fillRect(x + 6, 44, 116, 84);
      e.globalAlpha = 1;
      // Tube light under the ceiling, goods and counter against it.
      const fade = e.createLinearGradient(0, 44, 0, 128);
      fade.addColorStop(0, 'rgba(0,0,0,0)');
      fade.addColorStop(1, 'rgba(0,0,0,.8)');
      e.fillStyle = fade;
      e.fillRect(x + 6, 44, 116, 84);
      e.fillStyle = 'rgba(0,0,0,.55)';
      for (let row = 0; row < 4; row++) for (let X = x + 12; X < x + 114; X += rng.range(5, 12)) e.fillRect(X, 50 + row * 12, rng.range(3, 7), 8);
      e.fillRect(x + 6 + (i % 2) * 40, 104, 76, 24);
      e.fillStyle = '#fff6e2';
      e.fillRect(x + 30, 46, 68, 2.5);
    }
    for (const c of [g, e]) {
      c.globalAlpha = c === e ? 0.55 : 1;
      c.fillStyle = bg;
      c.fillRect(x + 2, 8, 124, 34);
      if (c === g) {
        c.fillStyle = 'rgba(120,112,100,.28)'; // sun-bleached and dusty
        c.fillRect(x + 2, 8, 124, 34);
      }
      c.globalAlpha = 1;
      c.fillStyle = fg;
      c.font = `700 24px ${/[A-Z]/.test(text) ? SIGN_FONT : BENGALI_FONT}`;
      c.fillText(text, x + 64, 26, 114);
    }
    g.fillStyle = 'rgba(0,0,0,.4)';
    g.fillRect(x + 2, 42, 124, 4);
  });
  return { map: toTexture(map), lit: toTexture(lit) };
}

// ---------------------------------------------------------------- lighting helpers

/**
 * Light map for the streetlamp pools. u spans 48 m across the path (-24..+24 m), v spans one lamp interval.
 * Lamps stand at lat +9.5 (median, v = 0) and lat -11 (footpath, v = 0.5).
 */
function lampPools() {
  return toTexture(
    canvas(256, 256, (g, w, h) => {
      g.fillStyle = '#10131c';
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      const pool = (lat, v, gain) => {
        const x = ((lat + 24) / 48) * w;
        for (const oy of [-h, 0, h]) {
          const y = v * h + oy;
          g.save();
          g.translate(x, y);
          g.scale(1, 1.25);
          const r = 92;
          const grd = g.createRadialGradient(0, 0, 0, 0, 0, r);
          grd.addColorStop(0, `rgba(255,214,150,${gain})`);
          grd.addColorStop(0.35, `rgba(255,196,120,${gain * 0.5})`);
          grd.addColorStop(1, 'rgba(255,180,100,0)');
          g.fillStyle = grd;
          g.fillRect(-r, -r, r * 2, r * 2);
          g.restore();
        }
      };
      pool(7, 0, 0.9);
      pool(-8, 0.5, 0.9);
    }),
    { srgb: true }
  );
}

/** Light spilling round a lamp: falls off like the real thing, without a step or an edge, so eight bits would not do. */
function glow() {
  const n = 128;
  const px = new Uint16Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const r2 = Math.min(1, (((i % n) - 63.5) ** 2 + (Math.floor(i / n) - 63.5) ** 2) / 63 ** 2);
    px.fill(THREE.DataUtils.toHalfFloat(1), i * 4, i * 4 + 3);
    px[i * 4 + 3] = THREE.DataUtils.toHalfFloat((1 / (1 + 190 * r2) + 0.012) * (1 - r2) ** 3);
  }
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function softDisc() {
  return toTexture(
    canvas(128, 128, (g, w, h) => {
      const grd = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.55, 'rgba(255,255,255,.72)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
    }),
    { repeat: false }
  );
}

/** A torn cloud for fire and smoke. Red: how dense it is, green: its light and dark folds. */
function puff() {
  const n = 128;
  const rnd = makeRng(4711);
  const grid = Array.from({ length: 33 * 33 }, () => rnd());
  const soft = (t) => t * t * (3 - 2 * t);
  const noise = (x, y) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [soft(x - i), soft(y - j)];
    const g = (a, b) => grid[(((b % 32) + 32) % 32) * 33 + (((a % 32) + 32) % 32)];
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
  };
  const fbm = (x, y) => noise(x, y) * 0.5 + noise(x * 2.1 + 5, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3 + 9) * 0.15 + noise(x * 8.7, y * 8.7) * 0.08;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const [u, v] = [(x / n) * 2 - 1, (y / n) * 2 - 1];
      const [wx, wy] = [fbm(u * 2 + 11, v * 2 + 3) - 0.5, fbm(u * 2 + 1, v * 2 + 17) - 0.5];
      const d = fbm(u * 2.6 + wx * 2.4 + 6, v * 2.6 + wy * 2.4 + 6);
      const r = Math.hypot(u + wx * 0.5, v + wy * 0.5);
      const edge = soft(Math.min(1, Math.max(0, (0.98 - Math.hypot(u, v)) / 0.2)));
      const body = soft(Math.min(1, Math.max(0, (1.02 - r + (d - 0.5) * 1.5) / 0.62)));
      data.set([255 * body * edge, 255 * Math.min(1, Math.max(0, (d - 0.24) * 1.9)), 0, 255], (y * n + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- signage

/** Green overhead highway sign. lines: [{ bn, en, arrow }], note: distance text. */
export function highwaySign(lines) {
  return toTexture(
    canvas(1024, 384, (g, w, h) => {
      g.fillStyle = '#e9efe9';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#0b6a3c';
      g.beginPath();
      g.roundRect(10, 10, w - 20, h - 20, 26);
      g.fill();
      g.strokeStyle = '#f4f8f4';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(22, 22, w - 44, h - 44, 18);
      g.stroke();
      g.textBaseline = 'middle';
      const rowH = (h - 60) / lines.length;
      lines.forEach((l, i) => {
        const y = 30 + rowH * (i + 0.5);
        if (i) {
          g.fillStyle = 'rgba(244,248,244,.75)';
          g.fillRect(40, y - rowH / 2 - 2, w - 80, 4);
        }
        g.fillStyle = '#ffffff';
        const big = lines.length === 1 ? 88 : 64;
        g.textAlign = 'left';
        g.font = `600 ${big * 0.72}px ${BENGALI_FONT}`;
        g.fillText(l.bn, 56, y - big * 0.46, w - 260);
        g.font = `700 ${big}px ${SIGN_FONT}`;
        g.fillText(l.en, 56, y + big * 0.48, w - 260);
        g.textAlign = 'right';
        if (l.km) {
          g.font = `700 ${big * 0.8}px ${SIGN_FONT}`;
          g.fillText(l.km, w - 52, y, 180);
        }
        if (l.arrow === 'uturn') {
          g.lineWidth = 20;
          g.strokeStyle = '#fff';
          g.beginPath();
          g.moveTo(w - 146, y + 62);
          g.lineTo(w - 146, y - 14);
          g.arc(w - 110, y - 14, 36, Math.PI, 0);
          g.lineTo(w - 74, y + 44);
          g.moveTo(w - 106, y + 14);
          g.lineTo(w - 74, y + 50);
          g.lineTo(w - 42, y + 14);
          g.stroke();
        } else if (l.arrow) {
          g.save();
          g.translate(w - 110, y);
          g.rotate(l.arrow === 'left' ? -Math.PI / 4 : l.arrow === 'right' ? Math.PI / 4 : 0);
          g.lineWidth = 20;
          g.strokeStyle = '#fff';
          g.beginPath();
          g.moveTo(0, 58);
          g.lineTo(0, -46);
          g.moveTo(-36, -8);
          g.lineTo(0, -50);
          g.lineTo(36, -8);
          g.stroke();
          g.restore();
        }
      });
    }),
    { repeat: false }
  );
}

/** Generic lettering panel used for banners, gate text and rooftop signs. */
export function textPanel(w, h, { bg = null, border = null, items }) {
  return toTexture(
    canvas(w, h, (g) => {
      if (bg) {
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
      }
      if (border) {
        g.strokeStyle = border;
        g.lineWidth = Math.max(4, h * 0.03);
        g.strokeRect(g.lineWidth, g.lineWidth, w - g.lineWidth * 2, h - g.lineWidth * 2);
      }
      g.textBaseline = 'middle';
      for (const t of items) {
        g.textAlign = t.align || 'center';
        g.fillStyle = t.color || '#fff';
        g.font = `${t.weight || 700} ${t.size}px ${t.bengali ? BENGALI_FONT : SIGN_FONT}`;
        g.fillText(t.text, (t.x ?? 0.5) * w, (t.y ?? 0.5) * h, (t.max ?? 0.94) * w);
      }
    }),
    { repeat: false }
  );
}

/** Tubular handrail with a post every half repeat; transparent between the bars. */
export function railingTexture() {
  return toTexture(
    canvas(64, 128, (g) => {
      g.fillStyle = '#4c525a';
      for (const x of [2, 18, 34, 50]) g.fillRect(x, 0, x > 40 ? 9 : 6, 128);
      for (const y of [4, 68]) g.fillRect(0, y, 64, 9);
    })
  );
}

export function checker(cols = 32, rows = 4) {
  return toTexture(
    canvas(cols * 32, rows * 32, (g) => {
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          g.fillStyle = (x + y) % 2 ? '#0c0e13' : '#f6f7f8';
          g.fillRect(x * 32, y * 32, 32, 32);
        }
      }
    })
  );
}

/** Paints the shared texture set once at boot. */
export function createTextures() {
  const facades = {};
  const wall = concrete();
  Object.entries(FACADES).forEach(([name, style], i) => (facades[name] = facade(100 + i * 7, style)));
  return {
    road: road(),
    kerb: kerb(),
    pavers: pavers(),
    grass: grass(),
    dirt: dirt(),
    hedge: hedge(),
    bark: bark(),
    wear: roadWear(),
    concrete: wall,
    waterNormal: waterNormal(),
    facades,
    shops: shops(),
    lampPools: lampPools(),
    glow: glow(),
    softDisc: softDisc(),
    puff: puff(),
  };
}
