// Building facades, painted once at boot: 8 bays x 8 storeys per texture, each bay 3.5 m wide and each storey 3.5 m
// high. Colours and details follow the buildings along the route: dusty plastered flats with window shades, grilles,
// balconies and air conditioners; beige precast office blocks; grey-teal curtain walls.
// Every style is drawn as four aligned layers: colour, roughness/metalness, lit rooms and relief.

import { makeRng } from '../core/rng.js';

export const FACADE_TILE = 28; // metres covered by one texture
const N = 8;
const C = 128; // pixels per bay and per storey
const S = N * C;

/** Style order is part of the map data (tools/map/build_map.py). `balcony` lists the bays with balconies. */
export const FACADES = {
  residential: { draw: flats, wall: '#d9c6a5', accent: '#a9714f', trim: '#efe7d6', window: [0.27, 0.27, 0.46, 0.42], frame: '#5b4a3c', balcony: [1, 5], lit: 0.34 },
  terracotta: { draw: flats, wall: '#b98468', accent: '#e4d8c4', trim: '#eadfcd', window: [0.24, 0.26, 0.52, 0.44], frame: '#e9e6df', balcony: [3, 7], lit: 0.3 },
  whiteGrid: { draw: precast, wall: '#c8bba6', dark: '#8f8574', lit: 0.2 },
  blueGlass: { draw: curtain, hue: 196, sat: 24, light: 57, mullion: '#9fb0b6', lit: 0.2 },
  tealGlass: { draw: ribbon, hue: 202, sat: 13, light: 49, panel: '#c9cbc8', mullion: '#8d999c', lit: 0.24 },
  bronzeGlass: { draw: curtain, hue: 206, sat: 9, light: 46, mullion: '#6f7678', lit: 0.18 },
  plaster: { draw: flats, wall: '#dedbd2', accent: '#8fa3ad', trim: '#f1efe9', window: [0.25, 0.28, 0.5, 0.42], frame: '#f0f0ec', balcony: [2, 6], lit: 0.32 },
  hotel: { draw: precast, wall: '#e9eae7', dark: '#c3c9cc', glass: [30, 46], tone: '208,38%', wide: true, lit: 0.3 },
  cream: { draw: flats, wall: '#e2d3ae', accent: '#b9674a', trim: '#f3ead3', window: [0.22, 0.3, 0.56, 0.38], frame: '#6b5a48', balcony: [0, 4], lit: 0.32 },
};

const layer = (size, fill) => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.scale(size / S, size / S);
  g.fillStyle = fill;
  g.fillRect(0, 0, S, S);
  return g;
};
const grey = (v) => `rgb(${v},${v},${v})`;
const surface = (rough, metal) => `rgb(0,${rough | 0},${metal | 0})`;

/** Paints one style. Returns the four canvases. */
export function paintFacade(seed, style) {
  const p = { g: layer(S, style.wall || style.mullion), o: layer(S / 2, surface(222, 0)), e: layer(S / 2, '#000'), b: layer(S, grey(176)), rng: makeRng(seed) };
  p.box = (x, y, w, h, colour, height = null, orm = null) => {
    p.g.fillStyle = colour;
    p.g.fillRect(x, y, w, h);
    if (height !== null) {
      p.b.fillStyle = typeof height === 'number' ? grey(height) : height;
      p.b.fillRect(x, y, w, h);
    }
    if (orm) {
      p.o.fillStyle = orm;
      p.o.fillRect(x, y, w, h);
    }
  };
  style.draw(p, style);
  return { map: p.g.canvas, orm: p.o.canvas, lit: p.e.canvas, relief: p.b.canvas };
}

/** Uneven, rain-washed plaster. */
function plasterwork({ g, rng }) {
  for (let i = 0; i < 90; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = rng.range(50, 210);
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      grd.addColorStop(0, rng() < 0.6 ? 'rgba(74,64,50,.09)' : 'rgba(255,252,240,.10)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  for (let i = 0; i < 15000; i++) {
    const v = rng.range(40, 235) | 0;
    g.fillStyle = `rgba(${v},${v},${v},.07)`;
    g.fillRect(rng() * S, rng() * S, rng.range(1, 2.6), rng.range(1, 3.5));
  }
}

const streak = (p, x, y, w, h, a) => {
  const grd = p.g.createLinearGradient(0, y, 0, y + h);
  grd.addColorStop(0, `rgba(52,44,34,${a})`);
  grd.addColorStop(1, 'rgba(52,44,34,0)');
  p.g.fillStyle = grd;
  p.g.fillRect(x, y, w, h);
};

const ROOMS = ['#ffdca4', '#fff0d2', '#e4eeff', '#ffcf8c', '#dcefff', '#ffe6c0'];

/** Light seen through a window: bright at the ceiling, broken by curtains and furniture. */
function room({ e, rng }, x, y, w, h, power = 1) {
  e.globalAlpha = rng.range(0.35, 1) * power;
  e.fillStyle = rng.pick(ROOMS);
  e.fillRect(x, y, w, h);
  e.globalAlpha = 1;
  const grd = e.createLinearGradient(0, y, 0, y + h);
  grd.addColorStop(0, 'rgba(0,0,0,0)');
  grd.addColorStop(1, 'rgba(0,0,0,.72)');
  e.fillStyle = grd;
  e.fillRect(x, y, w, h);
  e.fillStyle = 'rgba(0,0,0,.62)';
  if (rng() < 0.6) e.fillRect(x, y, w * rng.range(0.12, 0.45), h);
  if (rng() < 0.4) e.fillRect(x + w * rng.range(0.6, 0.85), y, w, h);
}

/** Aluminium sliding window: frame, two or three sashes, some with curtains drawn, and a security grille. */
function slidingWindow(p, x, y, w, h, style, grille) {
  const { g, rng } = p;
  p.box(x - 5, y - 5, w + 10, h + 10, 'rgba(40,34,28,.35)', 150);
  p.box(x, y, w, h, style.frame, 120, surface(120, 40));
  const n = w > 60 ? 3 : 2;
  const sw = (w - 4) / n;
  for (let i = 0; i < n; i++) {
    const X = x + 3 + i * sw;
    const l = rng.range(9, 19);
    const grd = g.createLinearGradient(X, y, X + sw, y + h);
    grd.addColorStop(0, `hsl(205,14%,${l + 7}%)`);
    grd.addColorStop(1, `hsl(200,12%,${l}%)`);
    p.box(X, y + 3, sw - 3, h - 6, grd, i % 2 ? 92 : 98, surface(rng.range(16, 40), 120));
    if (rng() < 0.32) p.box(X + 1, y + 4, sw - 5, h - 8, `hsla(${rng.pick([32, 18, 200, 350])},${rng.range(10, 26)}%,${rng.range(38, 62)}%,.55)`);
  }
  if (grille) {
    g.fillStyle = 'rgba(28,26,24,.62)';
    for (let k = y + 9; k < y + h - 3; k += 9) g.fillRect(x + 2, k, w - 4, 1.6);
    for (let k = x + 14; k < x + w - 4; k += 18) g.fillRect(k, y + 2, 1.6, h - 4);
  }
  if (rng() < style.lit) room(p, x + 3, y + 3, w - 6, h - 6);
}

function airCon(p, x, y) {
  p.box(x + 3, y + 5, 34, 25, 'rgba(30,26,22,.4)');
  p.box(x, y, 34, 23, '#d6d4cc', 236, surface(130, 0));
  p.box(x + 3, y + 3, 20, 17, '#8d8c87');
  p.g.fillStyle = '#4a4a48';
  p.g.beginPath();
  p.g.arc(x + 13, y + 11.5, 7.5, 0, 7);
  p.g.fill();
  streak(p, x + 8, y + 24, 5, 58, 0.34);
}

/** Plastered apartment block. */
function flats(p, st) {
  const { rng } = p;
  plasterwork(p);
  const [ix, iy, iw, ih] = st.window.map((v) => v * C);
  // Painted pilasters run the full height beside the balconies.
  for (const b of st.balcony) {
    p.box(b * C - 7, 0, 14, S, st.accent, 206);
    p.box(((b + 1) % N) * C - 7, 0, 14, S, st.accent, 206);
  }
  for (let y = 0; y < N; y++) {
    const Y = y * C;
    for (let x = 0; x < N; x++) {
      const X = x * C;
      if (st.balcony.includes(x)) {
        // Balcony: a shaded recess with a door; the slab and parapet are real geometry near the road.
        const grd = p.g.createLinearGradient(0, Y + 14, 0, Y + C);
        grd.addColorStop(0, '#2b2723');
        grd.addColorStop(1, '#5d554b');
        p.box(X + 10, Y + 14, C - 20, C - 14, grd, 70, surface(225, 0));
        slidingWindow(p, X + 24, Y + 30, C - 50, C - 34, st, false);
        const solid = (x + y * 3) % 4 === 0;
        p.box(X + 6, Y + C * 0.66, C - 12, C * 0.3, solid ? st.trim : 'rgba(60,54,48,.35)', solid ? 240 : 150, surface(190, 0));
        if (!solid) for (let k = 0; k < 13; k++) p.box(X + 9 + k * 9, Y + C * 0.68, 2, C * 0.27, '#3b3835', 215);
        p.box(X + 6, Y + C * 0.65, C - 12, 4, solid ? '#cfc6b4' : '#57524c', 246);
        p.box(X + 4, Y + C - 7, C - 8, 7, st.trim, 250);
        p.box(X + 6, Y, C - 12, 14, 'rgba(24,20,16,.42)');
        if (rng() < 0.3) {
          // Washing on the line.
          for (let k = 0; k < 4; k++) p.box(X + 18 + k * 23, Y + 46, 17, rng.range(18, 34), `hsl(${rng.range(0, 360) | 0},${rng.range(18, 45) | 0}%,${rng.range(40, 72) | 0}%)`);
        }
        continue;
      }
      const wx = X + ix;
      const wy = Y + iy;
      if (rng() < 0.16) {
        // Bathroom: a small ventilator and the drain pipes beside it.
        slidingWindow(p, X + C * 0.4, Y + C * 0.24, C * 0.22, C * 0.2, st, false);
        for (const k of [0.16, 0.24]) p.box(X + C * k, Y, 5, C, '#a7a49b', 226, surface(140, 0));
        streak(p, X + C * 0.12, Y, 26, C, 0.2);
        continue;
      }
      // Concrete sunshade over the window and the shadow it throws.
      const shade = p.g.createLinearGradient(0, wy - 9, 0, wy + 26);
      shade.addColorStop(0, 'rgba(26,22,18,.6)');
      shade.addColorStop(1, 'rgba(26,22,18,0)');
      slidingWindow(p, wx, wy, iw, ih, st, rng() < 0.6);
      p.g.fillStyle = shade;
      p.g.fillRect(wx - 10, wy - 9, iw + 20, 36);
      p.box(wx - 12, wy - 17, iw + 24, 9, st.trim, 255);
      p.box(wx - 6, wy + ih + 2, iw + 12, 5, st.trim, 236);
      for (const k of [-4, iw * rng.range(0.2, 0.7), iw - 4]) streak(p, wx + k, wy + ih + 7, rng.range(5, 13), rng.range(24, 50), rng.range(0.12, 0.3));
      if (rng() < 0.2) airCon(p, rng() < 0.5 ? wx - 2 : wx + iw - 32, wy + ih + 10);
    }
    // Slab edge between storeys, dark with run-off underneath.
    p.box(0, Y + C - 5, S, 5, 'rgba(255,250,238,.25)', 214);
    streak(p, 0, Y, S, 20, 0.26);
  }
}

/** Precast concrete office block: jointed panels, small square windows. */
function precast(p, st) {
  const { g, rng } = p;
  plasterwork(p);
  for (let y = 0; y < N * 2; y++) {
    for (let x = 0; x < N * 2; x++) {
      g.fillStyle = `rgba(${rng() < 0.5 ? '60,48,34' : '255,248,232'},${rng.range(0, 0.11)})`;
      g.fillRect((x * C) / 2, (y * C) / 2, C / 2, C / 2);
    }
  }
  for (let i = 0; i < N * 2; i++) {
    p.box((i * C) / 2, 0, 2, S, st.dark, 120);
    p.box(0, (i * C) / 2, S, 2, st.dark, 120);
  }
  for (let y = 0; y < N; y++) {
    const office = rng() < st.lit;
    for (let x = 0; x < N; x++) {
      const pair = !st.wide && (x + y) % 3 === 0;
      for (const k of st.wide ? [0.1] : pair ? [0.1, 0.55] : [0.3]) {
        const X = (x + k) * C;
        const Y = (y + (st.wide ? 0.16 : 0.26)) * C;
        const w = C * (st.wide ? 0.8 : pair ? 0.33 : 0.4);
        const h = C * (st.wide ? 0.66 : 0.42);
        p.box(X - 4, Y - 4, w + 8, h + 8, 'rgba(44,36,26,.5)', 140);
        const l = rng.range(...(st.glass ?? [10, 20]));
        p.box(X, Y, w, h, `hsl(${st.tone ?? '208,16%'},${l}%)`, 84, surface(rng.range(14, 30), 150));
        p.box(X, Y, w, 9, 'rgba(12,10,8,.5)');
        p.box(X + w / 2 - 1.5, Y, 3, h, '#77736b', 110);
        streak(p, X, Y + h + 4, w, 34, 0.16);
        if (office || rng() < st.lit * 0.6) room(p, X, Y, w, h, 0.9);
      }
    }
  }
}

/** Office floors are lit together: rows of ceiling panels seen from below. */
function officeLight(p, x, y, w, h, power) {
  const { e, rng } = p;
  e.globalAlpha = power * rng.range(0.55, 1);
  e.fillStyle = rng() < 0.75 ? '#e9f0ff' : '#ffedd0';
  e.fillRect(x, y, w, h);
  e.globalAlpha = 1;
  const grd = e.createLinearGradient(0, y, 0, y + h);
  grd.addColorStop(0, 'rgba(0,0,0,.05)');
  grd.addColorStop(0.35, 'rgba(0,0,0,.45)');
  grd.addColorStop(1, 'rgba(0,0,0,.82)');
  e.fillStyle = grd;
  e.fillRect(x, y, w, h);
}

/** One sheet of coated glass. Each hangs a hair out of true, which is what breaks up its reflections. */
function pane(p, st, x, y, w, h, drop, rough) {
  const { b, rng } = p;
  const l = st.light + drop + rng.range(-2.4, 2.4);
  p.box(x, y, w, h, `hsl(${st.hue + rng.range(-3, 3)},${st.sat}%,${l}%)`, null, surface(rough + rng.range(0, 8), 200));
  const v = 150 + rng.range(-3, 3);
  const [dx, dy] = [rng.range(-2.6, 2.6), rng.range(-2.6, 2.6)];
  const grd = b.createLinearGradient(x, y, x + w, y + h);
  grd.addColorStop(0, `rgb(${v - dx},${v - dx},${v - dx})`);
  grd.addColorStop(1, `rgb(${v + dy},${v + dy},${v + dy})`);
  b.fillStyle = grd;
  b.fillRect(x, y, w, h);
}

/** Unitised curtain wall: vision glass and spandrel panels between fine aluminium mullions. */
function curtain(p, st) {
  const { rng } = p;
  const half = C / 2;
  for (let y = 0; y < N; y++) {
    const Y = y * C;
    const office = rng() < st.lit;
    for (let x = 0; x < N * 2; x++) {
      const X = x * half;
      pane(p, st, X, Y, half, C * 0.26, -5, 26);
      pane(p, st, X, Y + C * 0.26, half, C * 0.74, 0, 10);
      if (rng() < 0.1) p.box(X + 2, Y + C * 0.27, half - 4, C * rng.range(0.2, 0.6), 'rgba(196,202,200,.28)', null, surface(70, 150)); // blinds
      if (office ? rng() < 0.86 : rng() < 0.05) officeLight(p, X + 2, Y + C * 0.28, half - 4, C * 0.68, office ? 1 : 0.7);
      p.box(X - 1.5, Y, 3, C, st.mullion, 214, surface(105, 190));
    }
    p.box(0, Y, S, 2.5, st.mullion, 206, surface(105, 190));
    p.box(0, Y + C * 0.26 - 1.5, S, 2.5, st.mullion, 206, surface(105, 190));
  }
}

/** Ribbon windows between bands of metal cladding. */
function ribbon(p, st) {
  const { rng } = p;
  for (let y = 0; y < N; y++) {
    const Y = y * C;
    const office = rng() < st.lit * 1.4;
    for (let x = 0; x < N; x++) {
      const X = x * C;
      p.box(X, Y, C, C * 0.42, st.panel, 210, surface(118, 60));
      p.g.fillStyle = `rgba(40,44,46,${rng.range(0, 0.07)})`;
      p.g.fillRect(X, Y, C, C * 0.42);
      p.box(X, Y, 2, C * 0.42, 'rgba(50,54,56,.55)', 150);
      p.box(X, Y + C * 0.21, C, 1.5, 'rgba(50,54,56,.4)', 160);
      streak(p, X + rng.range(0, 90), Y + 2, rng.range(8, 30), C * 0.4, 0.13);
      for (const k of [0, 0.5]) {
        pane(p, st, X + k * C, Y + C * 0.42, C / 2, C * 0.58, 0, 12);
        if (office ? rng() < 0.9 : rng() < 0.07) officeLight(p, X + k * C + 2, Y + C * 0.44, C / 2 - 4, C * 0.54, office ? 1 : 0.7);
        p.box(X + k * C - 1.5, Y + C * 0.42, 3, C * 0.58, st.mullion, 200, surface(105, 180));
      }
    }
    p.box(0, Y + C * 0.42, S, 7, 'rgba(16,18,20,.55)');
    p.box(0, Y + C - 4, S, 4, '#dcdedb', 238, surface(110, 60));
  }
}
