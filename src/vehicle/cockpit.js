// The view from the driver's seat: a right-hand-drive cabin whose instruments are all live. The wheel turns
// with the steering, needles follow speed, revs, fuel and engine heat, lamps on the panel show indicators,
// headlights, handbrake, nitro and faults, wipers sweep the rain off the glass and the mirror looks back.
//
// Everything is in the car's own metres: +x is the car's left, so the driver sits at negative x and sees
// +x on the left-hand side.

import * as THREE from 'three';
import { GeoBuilder } from '../world/geometry.js';
import { GROUND, MIRROR } from '../core/reflection.js';
import { shared } from '../world/shading.js';
import { SIGN_FONT } from '../world/textures.js';

export const EYE = new THREE.Vector3(-0.36, 1.055, -0.34);
const SEAT = -0.36;
const MAX_KMH = 320;
const MAX_RPM = 8;
const TAU = Math.PI * 2;

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { c, g: c.getContext('2d', { willReadFrequently: true }), t };
}

// ------------------------------------------------------------ warning lamps

const ICONS = {
  left: ['#37e06a', (g) => { g.beginPath(); g.moveTo(-20, 0); g.lineTo(0, -17); g.lineTo(0, -8); g.lineTo(19, -8); g.lineTo(19, 8); g.lineTo(0, 8); g.lineTo(0, 17); g.fill(); }],
  right: ['#37e06a', (g) => { g.scale(-1, 1); ICONS.left[1](g); }],
  lamps: ['#3aa2ff', (g) => {
    g.beginPath(); g.arc(4, 0, 13, -Math.PI / 2, Math.PI / 2); g.lineTo(4, 13); g.closePath(); g.stroke();
    for (const y of [-10, -3.4, 3.4, 10]) { g.beginPath(); g.moveTo(-4, y); g.lineTo(-19, y); g.stroke(); }
  }],
  engine: ['#ffab1f', (g) => {
    g.beginPath(); g.moveTo(-15, -8); g.lineTo(-6, -8); g.lineTo(-6, -13); g.lineTo(6, -13); g.lineTo(6, -8); g.lineTo(13, -3); g.lineTo(18, -3); g.lineTo(18, 9); g.lineTo(13, 9); g.lineTo(8, 13); g.lineTo(-10, 13); g.lineTo(-15, 7); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(-20, -5); g.lineTo(-20, 6); g.stroke();
  }],
  fuel: ['#ffab1f', (g) => { g.strokeRect(-13, -14, 16, 28); g.fillRect(-9, -10, 8, 8); g.beginPath(); g.moveTo(3, 2); g.lineTo(9, 2); g.lineTo(9, 10); g.lineTo(14, 10); g.lineTo(14, -6); g.lineTo(8, -12); g.stroke(); }],
  brake: ['#ff3b2e', (g) => {
    g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.stroke();
    g.beginPath(); g.arc(0, 0, 18, -0.8, 0.8); g.stroke();
    g.beginPath(); g.arc(0, 0, 18, Math.PI - 0.8, Math.PI + 0.8); g.stroke();
    g.fillRect(-1.6, -7, 3.2, 8); g.fillRect(-1.6, 3, 3.2, 3.2);
  }],
  nitro: ['#58c8ff', (g) => { g.beginPath(); g.moveTo(4, -17); g.lineTo(-11, 3); g.lineTo(-1, 3); g.lineTo(-5, 17); g.lineTo(11, -4); g.lineTo(1, -4); g.closePath(); g.fill(); }],
  wipers: ['#37e06a', (g) => { g.beginPath(); g.arc(0, 13, 24, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); g.beginPath(); g.moveTo(0, 13); g.lineTo(12, -8); g.stroke(); }],
};
const ICON_KEYS = Object.keys(ICONS);

function drawIcon(g, name, x, y, color) {
  g.save();
  g.translate(x, y);
  g.fillStyle = g.strokeStyle = color;
  g.lineWidth = 3.2;
  g.lineJoin = g.lineCap = 'round';
  ICONS[name][1](g);
  g.restore();
}

// ------------------------------------------------------------ instrument panel

const FACE = { w: 1024, h: 448, size: [0.375, 0.164] };
const DIALS = {
  rpm: { x: 208, y: 232, r: 182, a0: 0.75 * Math.PI, a1: 2.25 * Math.PI },
  kmh: { x: 816, y: 232, r: 182, a0: 0.75 * Math.PI, a1: 2.25 * Math.PI },
  fuel: { x: 444, y: 330, r: 58, a0: 1.05 * Math.PI, a1: 1.95 * Math.PI },
  heat: { x: 580, y: 330, r: 58, a0: 1.05 * Math.PI, a1: 1.95 * Math.PI },
};
const LAMP_AT = { left: [424, 44], right: [600, 44], lamps: [472, 412], wipers: [552, 412], engine: [404, 412], fuel: [620, 412], brake: [488, 44], nitro: [536, 44] };

function faceTexture() {
  const { g, t } = canvas(FACE.w, FACE.h);
  const bg = g.createLinearGradient(0, 0, 0, FACE.h);
  bg.addColorStop(0, '#0c0e12');
  bg.addColorStop(1, '#050608');
  g.fillStyle = bg;
  g.fillRect(0, 0, FACE.w, FACE.h);
  const dial = (d, steps, minor, label, { red = 2, unit, size = 30, inner = 48 }) => {
    const ring = g.createRadialGradient(d.x, d.y, d.r * 0.55, d.x, d.y, d.r);
    ring.addColorStop(0, '#0a0c10');
    ring.addColorStop(1, '#1a1f28');
    g.fillStyle = ring;
    g.beginPath();
    g.arc(d.x, d.y, d.r, 0, TAU);
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = '#7d8794';
    g.stroke();
    const at = (k) => d.a0 + (d.a1 - d.a0) * k;
    if (red < 1) {
      g.lineWidth = 9;
      g.strokeStyle = '#e0291c';
      g.beginPath();
      g.arc(d.x, d.y, d.r - 14, at(red), at(1));
      g.stroke();
    }
    for (let i = 0; i <= steps * minor; i++) {
      const k = i / (steps * minor);
      const a = at(k);
      const big = i % minor === 0;
      g.lineWidth = big ? 5 : 2.4;
      g.strokeStyle = k >= red ? '#ff5a48' : '#e9eef4';
      g.beginPath();
      g.moveTo(d.x + Math.cos(a) * (d.r - 9), d.y + Math.sin(a) * (d.r - 9));
      g.lineTo(d.x + Math.cos(a) * (d.r - (big ? 30 : 20)), d.y + Math.sin(a) * (d.r - (big ? 30 : 20)));
      g.stroke();
      if (big) {
        g.fillStyle = k >= red ? '#ff6a58' : '#f3f6fa';
        g.font = `600 ${size}px ${SIGN_FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(label(i / minor), d.x + Math.cos(a) * (d.r - inner - 8), d.y + Math.sin(a) * (d.r - inner - 8));
      }
    }
    g.fillStyle = '#9fb0c4';
    g.font = `500 22px ${SIGN_FONT}`;
    g.fillText(unit, d.x, d.y + d.r * 0.5);
  };
  dial(DIALS.rpm, MAX_RPM, 5, (i) => String(i), { red: 0.86, unit: 'x1000 rpm', size: 34 });
  dial(DIALS.kmh, MAX_KMH / 40, 4, (i) => String(i * 40), { unit: 'km/h', size: 27 });
  for (const [k, lo, hi, red] of [['fuel', 'E', 'F', 0], ['heat', 'C', 'H', 1]]) {
    const d = DIALS[k];
    const at = (v) => d.a0 + (d.a1 - d.a0) * v;
    g.lineWidth = 7;
    g.strokeStyle = '#cfd7e0';
    g.beginPath();
    g.arc(d.x, d.y, d.r, at(0), at(1));
    g.stroke();
    g.strokeStyle = '#e0291c';
    g.beginPath();
    g.arc(d.x, d.y, d.r, at(red ? 0.8 : 0), at(red ? 1 : 0.14));
    g.stroke();
    g.fillStyle = '#f3f6fa';
    g.font = `600 22px ${SIGN_FONT}`;
    g.fillText(lo, d.x - d.r + 2, d.y + 22);
    g.fillText(hi, d.x + d.r - 2, d.y + 22);
    g.fillStyle = '#9fb0c4';
    g.font = `500 17px ${SIGN_FONT}`;
    g.fillText(k === 'fuel' ? 'FUEL' : 'TEMP', d.x, d.y + 26);
  }
  // Unlit lamps are just visible, as on a real panel.
  for (const k of ICON_KEYS) drawIcon(g, k, ...LAMP_AT[k], '#20252d');
  return t;
}

function iconTexture() {
  const { g, t } = canvas(ICON_KEYS.length * 64, 64);
  ICON_KEYS.forEach((k, i) => {
    g.shadowColor = ICONS[k][0];
    g.shadowBlur = 9;
    drawIcon(g, k, i * 64 + 32, 32, ICONS[k][0]);
  });
  return t;
}

/** Star of cracks around a blow, painted once: transparent with pale lines. */
function crackTexture() {
  const { g, t } = canvas(512, 512);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.translate(256, 256);
  const rays = Array.from({ length: 17 }, (_, i) => (i / 17) * TAU + rnd() * 0.25);
  const line = (w, a) => {
    g.lineWidth = w;
    g.strokeStyle = `rgba(235,242,248,${a})`;
  };
  const bent = rays.map((a) => {
    const pts = [[0, 0]];
    let r = 0;
    let q = a;
    while (r < 250) {
      r += 18 + rnd() * 26;
      q += (rnd() - 0.5) * 0.16;
      pts.push([Math.cos(q) * r, Math.sin(q) * r]);
    }
    return pts;
  });
  for (const pts of bent) {
    line(1.6, 0.85);
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    g.stroke();
  }
  for (let k = 1; k < 7; k++) {
    for (let i = 0; i < bent.length; i++) {
      if (rnd() < 0.25 + k * 0.08) continue;
      const a = bent[i][k];
      const b = bent[(i + 1) % bent.length][k];
      if (!a || !b) continue;
      line(1.1, 0.6);
      g.beginPath();
      g.moveTo(...a);
      g.lineTo(...b);
      g.stroke();
    }
  }
  const pit = g.createRadialGradient(0, 0, 0, 0, 0, 26);
  pit.addColorStop(0, 'rgba(255,255,255,.95)');
  pit.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = pit;
  g.fillRect(-30, -30, 60, 60);
  return t;
}

// ------------------------------------------------------------ windscreen

const SCREEN = { bottom: [0.858, 1.0], top: [1.295, 0.17], halfLow: 0.65, halfHigh: 0.58 };
const WIPE = { period: 1.15, span: 1.72, rest: 0.1, pivots: [0.12, -0.42], reach: 0.5 };

function screenMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uClock: { value: 0 }, uRain: { value: 0 }, uWiper: { value: -1 }, uSpeed: { value: 0 }, uLight: { value: new THREE.Color() },
      tCrack: { value: crackTexture() }, uCrack: { value: 0 }, uHit: { value: new THREE.Vector2(0.2, 0.45) },
    },
    vertexShader: 'attribute vec2 aGlass; varying vec2 vG; void main(){ vG = aGlass; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `
      varying vec2 vG; // metres across (+ is the car's left) and up the glass
      uniform float uClock, uRain, uWiper, uSpeed, uCrack;
      uniform vec3 uLight;
      uniform vec2 uHit;
      uniform sampler2D tCrack;
      vec3 hash( vec2 p ) { return fract( sin( vec3( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ), dot( p, vec2( 419.2, 371.9 ) ) ) ) * 43758.5453 ); }
      /** Seconds since a blade last passed over this point. */
      float since( vec2 g, float pivot ) {
        vec2 d = g - vec2( pivot, -0.02 );
        float r = length( d );
        float a = atan( d.y, d.x ) - ${WIPE.rest.toFixed(2)};
        if ( r > ${WIPE.reach.toFixed(2)} || r < 0.07 || a < 0.0 || a > ${WIPE.span.toFixed(2)} || uWiper < 0.0 ) return 30.0;
        float u = acos( clamp( 1.0 - 2.0 * a / ${WIPE.span.toFixed(2)}, -1.0, 1.0 ) ) / 6.2831853;
        float ph = uWiper / ${WIPE.period.toFixed(2)};
        return min( fract( ph - u ), fract( ph - 1.0 + u ) ) * ${WIPE.period.toFixed(2)};
      }
      void main() {
        vec4 c = vec4( 0.0 );
        if ( uRain > 0.01 ) {
          float dry = min( since( vG, ${WIPE.pivots[0].toFixed(2)} ), since( vG, ${WIPE.pivots[1].toFixed(2)} ) );
          float fill = clamp( dry * ( 0.5 + 1.5 * uRain ), 0.0, 1.0 );
          for ( int i = 0; i < 3; i ++ ) {
            float s = i == 0 ? 26.0 : i == 1 ? 44.0 : 75.0;
            vec2 q = vG * s;
            // Air rushing over the bonnet drives the drops up the glass.
            q.y -= uClock * uSpeed * ( i == 0 ? 2.6 : 1.1 );
            vec2 cell = floor( q );
            vec3 h = hash( cell + float( i ) * 31.0 );
            float turn = floor( uClock * 0.7 + h.z );
            h = hash( cell + turn * 7.0 + float( i ) * 31.0 );
            vec2 o = fract( q ) - 0.3 - 0.4 * h.xy;
            o.y *= mix( 0.85, 0.4, uSpeed );
            float r = 0.09 + 0.15 * h.z;
            float d = length( o ) / r;
            if ( d < 1.0 && h.x < fill * ( 0.35 + 0.5 * uRain ) ) {
              float rim = smoothstep( 0.55, 1.0, d );
              // A drop is a small upside-down picture: dark above, bright sky below, with a glint.
              float up = o.y / r;
              vec3 k = uLight * mix( 1.25, 0.28, smoothstep( -0.7, 0.6, up ) ) + uLight * 1.6 * smoothstep( 0.35, 0.0, length( o / r - vec2( -0.3, 0.42 ) ) );
              c = vec4( k, mix( 0.62, 0.28, rim ) * smoothstep( 1.0, 0.85, d ) );
            }
          }
          float smear = smoothstep( 0.16, 0.0, dry ) * 0.10;
          c = mix( c, vec4( uLight, 1.0 ), smear );
        }
        if ( uCrack > 0.02 ) {
          vec2 q = ( vG - uHit ) / ( 0.30 + 0.55 * uCrack );
          float line = texture2D( tCrack, q * 0.5 + 0.5 ).a * step( max( abs( q.x ), abs( q.y ) ), 1.0 );
          c = mix( c, vec4( uLight * 1.5 + 0.03, 1.0 ), line * 0.8 );
          c.a = max( c.a, 0.12 * uCrack * smoothstep( 0.5, 0.0, length( q ) ) );
        }
        if ( c.a < 0.004 ) discard;
        gl_FragColor = c;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Extrudes a (z, y) outline across the car. */
function across(points, x0, x1) {
  const sh = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  // The outline lies in the xy plane and is pushed along z; turn that into (z, y) pushed along x.
  return new THREE.ExtrudeGeometry(sh, { depth: x1 - x0, bevelEnabled: false }).applyMatrix4(new THREE.Matrix4().set(0, 0, -1, x1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
}

export class Cockpit {
  /** parent: the car's sprung body. minimap: the HUD's map canvas, shown again on the centre screen. */
  constructor(parent, minimap) {
    this.root = new THREE.Group();
    this.root.visible = false;
    parent.add(this.root);
    this.minimap = minimap;
    this.shown = {};
    this.wheelAngle = 0;
    this.blink = 0;
    this.wiper = -1;
    this.garland = { a: 0, v: 0, b: 0, w: 0 };
    this.tick = 0;
    this.every = 3; // frames between two pictures in the mirrors

    const soft = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide, envMapIntensity: 0.55 });
    const hard = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.75, envMapIntensity: 0.8 });
    const add = (g, m, parentOf = this.root) => {
      const x = new THREE.Mesh(g, m);
      x.receiveShadow = true;
      parentOf.add(x);
      return x;
    };

    // ---- cabin
    const b = new GeoBuilder();
    const INK = '#17181c';
    const COAL = '#101114';
    const TAN = '#7a4a2a';
    b.add(across([[1.04, 0.845], [0.8, 0.875], [0.6, 0.888], [0.5, 0.878], [0.44, 0.845], [0.43, 0.8], [1.04, 0.8]], -0.8, 0.8), INK);
    b.add(across([[0.43, 0.8], [0.405, 0.79], [0.4, 0.735], [0.43, 0.725], [1.0, 0.725], [1.0, 0.8]], -0.8, 0.8), TAN);
    b.add(across([[0.43, 0.725], [0.46, 0.6], [0.52, 0.42], [1.0, 0.42], [1.0, 0.725]], -0.8, 0.8), COAL);
    b.box(1.6, 0.004, 0.006, '#e3a800', 0, 0.797, 0.402); // a line of stitching in taxi yellow
    // Hood over the instruments.
    const hood = [];
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * (i / 12);
      hood.push([Math.cos(a) * 0.212, 0.78 + Math.sin(a) ** 0.5 * 0.13]);
    }
    for (let i = 0; i < 12; i++) {
      const [x0, y0] = hood[i];
      const [x1, y1] = hood[i + 1];
      const l = Math.hypot(x1 - x0, y1 - y0);
      b.box(l + 0.006, 0.013, 0.17, INK, SEAT + (x0 + x1) / 2, (y0 + y1) / 2, 0.385, 0, 0, Math.atan2(y1 - y0, x1 - x0));
    }
    b.box(0.42, 0.19, 0.03, '#07080a', SEAT, 0.795, 0.412);
    b.box(0.424, 0.02, 0.13, INK, SEAT, 0.71, 0.36, 0.25);
    // Doors, pillars, header and roof lining.
    for (const s of [-1, 1]) {
      b.box(0.05, 0.4, 1.9, COAL, s * 0.79, 0.62, 0.05);
      b.box(0.07, 0.05, 1.9, INK, s * 0.775, 0.835, 0.05);
      b.box(0.03, 0.09, 1.1, TAN, s * 0.755, 0.735, 0.1);
      b.box(0.02, 0.02, 0.16, '#a9adb2', s * 0.735, 0.75, 0.24);
      b.bar([s * 0.665, 0.845, 1.04], [s * 0.6, 1.3, 0.15], 0.024, INK, 10, 0.028);
      b.bar([s * 0.6, 1.3, 0.15], [s * 0.6, 1.3, -0.8], 0.032, INK, 8);
    }
    b.box(1.24, 0.022, 0.1, INK, 0, 1.31, 0.13, 0.36);
    b.box(1.24, 0.02, 1.1, '#26262a', 0, 1.335, -0.42);
    b.box(1.6, 0.02, 1.8, '#141416', 0, 0.3, 0.1);
    b.box(1.6, 0.14, 0.02, '#141416', 0, 0.37, 0.97);
    // Sun visors.
    for (const s of [-1, 1]) b.box(0.4, 0.014, 0.13, '#2b2b30', s * 0.32, 1.312, 0.05, 0.05);
    // Centre console, gear selector, vents.
    b.add(across([[0.44, 0.73], [0.36, 0.66], [0.2, 0.52], [-0.6, 0.48], [-0.6, 0.3], [0.5, 0.3]], -0.13, 0.13), INK);
    b.box(0.03, 0.09, 0.03, '#c9ced4', 0, 0.56, 0.02, -0.2);
    b.box(0.05, 0.05, 0.06, COAL, 0, 0.61, 0.01, -0.2);
    for (const x of [0.62, 0.36, 0.2, -0.13, -0.68]) {
      b.box(0.1, 0.045, 0.012, '#050506', x, 0.765, 0.4);
      for (let i = 0; i < 4; i++) b.box(0.094, 0.004, 0.02, '#3a3d43', x, 0.75 + i * 0.01, 0.394, 0.3);
    }
    // Seats seen from the corner of the eye.
    for (const s of [-1, 1]) {
      b.box(0.44, 0.14, 0.5, TAN, s * 0.36, 0.38, -0.28);
      b.box(0.44, 0.6, 0.12, TAN, s * 0.36, 0.68, -0.62, -0.18);
    }
    add(b.build(), soft);

    const m = new GeoBuilder();
    // Bezel of the centre screen and a row of toggles under it.
    m.box(0.258, 0.15, 0.016, '#3a3f46', 0.02, 0.868, 0.4105, 0.12);
    m.box(0.05, 0.06, 0.03, '#3a3f46', 0.02, 0.8, 0.425);
    for (let i = 0; i < 5; i++) m.cyl(0.004, 0.006, 0.026, '#c9ced4', -0.08 + i * 0.04, 0.752, 0.392, 8, -1.1);
    for (const x of [0.62, 0.36, -0.13, -0.68]) m.add(new THREE.TorusGeometry(0.03, 0.003, 6, 20).scale(1.9, 0.9, 1).translate(x, 0.765, 0.392), '#8b9198');
    add(m.build(), hard);

    // ---- instruments
    const lit = (map, o = {}) => {
      const mat = new THREE.MeshBasicMaterial({ map, transparent: !!o.clear, depthWrite: !o.clear, fog: false });
      return mat;
    };
    this.panel = new THREE.Group();
    this.panel.position.set(SEAT, 0.806, 0.374);
    this.panel.rotation.set(-0.26, Math.PI, 0, 'YXZ');
    this.root.add(this.panel);
    const [fw, fh] = FACE.size;
    this.face = lit(faceTexture());
    add(new THREE.PlaneGeometry(fw, fh), this.face, this.panel);
    const px = (x, y, z = 0.002) => [(x / FACE.w - 0.5) * fw, (0.5 - y / FACE.h) * fh, z];
    const scale = fw / FACE.w;

    const red = new THREE.MeshBasicMaterial({ color: '#ff4a2c', fog: false });
    this.needleMat = red;
    const capMat = new THREE.MeshBasicMaterial({ color: '#15181d', fog: false });
    this.needles = {};
    for (const [k, d] of Object.entries(DIALS)) {
      const len = d.r * scale * (d.r > 100 ? 0.8 : 0.86);
      const wide = d.r > 100 ? 0.0029 : 0.0018;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-len * 0.14, -wide, 0, len, -wide * 0.25, 0, len, wide * 0.25, 0, -len * 0.14, -wide, 0, len, wide * 0.25, 0, -len * 0.14, wide, 0], 3));
      const n = add(g, red, this.panel);
      n.position.set(...px(d.x, d.y, 0.004));
      add(new THREE.CircleGeometry(d.r > 100 ? 0.0078 : 0.004, 24), capMat, this.panel).position.set(...px(d.x, d.y, 0.0055));
      this.needles[k] = { n, d, v: 0 };
    }

    this.digits = canvas(256, 176);
    const digits = add(new THREE.PlaneGeometry(208 * scale, 143 * scale), (this.digitMat = lit(this.digits.t)), this.panel);
    digits.position.set(...px(512, 160));

    const icons = iconTexture();
    this.iconMat = lit(icons, { clear: true });
    this.lamps = {};
    ICON_KEYS.forEach((k, i) => {
      const g = new THREE.PlaneGeometry(64 * scale, 64 * scale);
      const uv = g.attributes.uv;
      for (let j = 0; j < 4; j++) uv.setX(j, (i + uv.getX(j)) / ICON_KEYS.length);
      const x = add(g, this.iconMat, this.panel);
      x.position.set(...px(...LAMP_AT[k], 0.003));
      x.visible = false;
      this.lamps[k] = x;
    });

    // ---- centre screen: map, damage and weather
    this.info = canvas(512, 288);
    this.infoMat = lit(this.info.t);
    const screen = add(new THREE.PlaneGeometry(0.24, 0.135), this.infoMat);
    screen.position.set(0.02, 0.8685, 0.4005);
    screen.rotation.set(-0.12, Math.PI, 0, 'YXZ');

    // ---- steering wheel
    this.column = new THREE.Group();
    this.column.position.set(SEAT, 0.774, 0.16);
    this.column.rotation.x = 0.36; // top leans away from the driver
    this.root.add(this.column);
    this.wheel = new THREE.Group();
    this.column.add(this.wheel);
    const w = new GeoBuilder();
    const R = 0.178;
    // Flat-bottomed rim.
    const rim = new THREE.TorusGeometry(R, 0.0155, 12, 56);
    const rp = rim.attributes.position;
    for (let i = 0; i < rp.count; i++) if (rp.getY(i) < -R * 0.78) rp.setY(i, -R * 0.78 + (rp.getY(i) + R * 0.78) * 0.32);
    rim.computeVertexNormals();
    w.add(rim, '#141518');
    w.box(0.026, 0.0335, 0.034, '#e3a800', 0, R, 0); // straight-ahead mark
    for (const s of [-1, 1]) {
      w.box(0.115, 0.03, 0.012, '#25272c', s * 0.108, 0.006, 0.004, 0, 0, s * 0.06);
      w.box(0.05, 0.05, 0.02, '#1b1c20', s * 0.066, 0.004, -0.004);
    }
    w.box(0.03, 0.12, 0.012, '#25272c', 0, -0.078, 0.004);
    w.add(new THREE.CylinderGeometry(0.045, 0.051, 0.032, 28).rotateX(Math.PI / 2).translate(0, 0, -0.006), '#1a1b1f');
    add(w.build(), soft, this.wheel);
    const wm = new GeoBuilder();
    wm.add(new THREE.TorusGeometry(0.044, 0.002, 6, 32).translate(0, 0, -0.0215), '#c9ced4');
    for (const s of [-1, 1]) {
      wm.box(0.07, 0.004, 0.015, '#c9ced4', s * 0.118, 0.022, 0.002, 0, 0, s * 0.06);
      wm.box(0.013, 0.058, 0.004, '#4a4f55', s * 0.108, 0.026, 0.034, 0, 0, s * 0.25); // shift paddles
    }
    add(wm.build(), hard, this.wheel);
    const badge = canvas(128, 128);
    badge.g.fillStyle = '#e3a800';
    badge.g.beginPath();
    badge.g.arc(64, 64, 62, 0, TAU);
    badge.g.fill();
    badge.g.fillStyle = '#14264a';
    badge.g.font = '700 74px "Nirmala UI", "Noto Sans Bengali", sans-serif';
    badge.g.textAlign = 'center';
    badge.g.textBaseline = 'middle';
    badge.g.fillText('ক', 64, 66);
    const bm = new THREE.MeshStandardMaterial({ map: badge.t, roughness: 0.4 });
    const bd = add(new THREE.CircleGeometry(0.024, 32).rotateY(Math.PI), bm, this.wheel);
    bd.position.z = -0.0232;
    const button = (x, y, color) => {
      const mat = new THREE.MeshBasicMaterial({ color, fog: false });
      const o = add(new THREE.CircleGeometry(0.0075, 18).rotateY(Math.PI), mat, this.wheel);
      o.position.set(x, y, -0.0148);
      return { mat, color: new THREE.Color(color) };
    };
    this.buttons = { nitro: button(-0.066, 0.012, '#58c8ff'), horn: button(0.066, 0.012, '#ff4a2c'), lamps: button(-0.066, -0.01, '#ffe9b0'), wipe: button(0.066, -0.01, '#37e06a') };

    // Stalks behind the wheel: indicators on the left, wipers on the right.
    this.stalks = [1, -1].map((s) => {
      const g = new THREE.Group();
      g.position.set(SEAT + s * 0.05, 0.75, 0.24);
      const k = new GeoBuilder();
      k.bar([0, 0, 0], [s * 0.15, 0.012, -0.012], 0.0075, '#1b1c20', 8, 0.006);
      k.bar([s * 0.15, 0.012, -0.012], [s * 0.175, 0.014, -0.014], 0.0095, '#33363c', 8);
      add(k.build(), soft, g);
      this.root.add(g);
      return g;
    });

    // ---- windscreen with its wipers
    const [y0, z0] = SCREEN.bottom;
    const [y1, z1] = SCREEN.top;
    const H = Math.hypot(y1 - y0, z1 - z0);
    const glass = new THREE.BufferGeometry();
    const quad = [[-SCREEN.halfLow, 0], [SCREEN.halfLow, 0], [SCREEN.halfHigh, 1], [-SCREEN.halfHigh, 1]];
    glass.setAttribute('position', new THREE.Float32BufferAttribute(quad.flatMap(([x, t]) => [x, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t]), 3));
    glass.setAttribute('aGlass', new THREE.Float32BufferAttribute(quad.flatMap(([x, t]) => [x, H * t]), 2));
    glass.setIndex([0, 1, 2, 0, 2, 3]);
    this.glass = screenMaterial();
    const pane = add(glass, this.glass);
    pane.renderOrder = 8;
    pane.receiveShadow = false;
    // A frame lying in the glass: x across, y up the slope.
    this.sheet = new THREE.Group();
    this.sheet.position.set(0, y0, z0);
    this.sheet.rotation.x = -Math.atan2(z0 - z1, y1 - y0);
    this.root.add(this.sheet);
    this.blades = WIPE.pivots.map((x) => {
      const g = new THREE.Group();
      g.position.set(x, -0.02, 0.012);
      const k = new GeoBuilder();
      k.box(WIPE.reach - 0.02, 0.007, 0.006, '#0a0a0b', (WIPE.reach - 0.02) / 2 + 0.02, 0, 0);
      k.box(0.26, 0.012, 0.008, '#1c1d20', 0.13, 0, 0.004);
      add(k.build(), soft, g);
      this.sheet.add(g);
      return g;
    });

    // ---- mirrors: one picture of the road behind, shared by the three glasses
    this.back = new THREE.WebGLRenderTarget(320, 96, { type: THREE.HalfFloatType });
    this.behind = new THREE.PerspectiveCamera(21, 320 / 96, 0.5, 260);
    this.behind.layers.set(MIRROR);
    this.behind.layers.enable(GROUND);
    this.mirrorMat = new THREE.MeshBasicMaterial({ map: this.back.texture, fog: false, color: 0xd8dde2 });
    const looking = (wide, high, u0, u1, parentOf = this.root) => {
      const g = new THREE.PlaneGeometry(wide, high);
      const uv = g.attributes.uv;
      for (let j = 0; j < 4; j++) uv.setX(j, u1 + (u0 - u1) * uv.getX(j)); // left and right swap in a mirror
      return add(g, this.mirrorMat, parentOf);
    };
    const mg = new THREE.Group();
    mg.position.set(0.0, 1.205, 0.2);
    mg.rotation.set(0.08, Math.PI + 0.32, 0, 'YXZ');
    this.root.add(mg);
    const case_ = new GeoBuilder();
    case_.box(0.232, 0.066, 0.022, '#0c0d0f', 0, 0, -0.013);
    case_.box(0.018, 0.09, 0.018, '#0c0d0f', 0, 0.06, -0.02);
    add(case_.build(), soft, mg);
    looking(0.22, 0.054, 0, 1, mg);
    this.side = {};
    for (const [k, s] of [['L', 1], ['R', -1]]) {
      const g = new THREE.Group();
      g.position.set(s * 0.925, 0.94, 0.405);
      g.rotation.set(0, Math.PI + s * 0.42, 0);
      this.root.add(g);
      looking(0.145, 0.088, s > 0 ? 0.55 : 0, s > 0 ? 1 : 0.45, g);
      add(new GeoBuilder().box(0.158, 0.101, 0.014, '#0c0d0f', 0, 0, -0.009).build(), soft, g);
      this.side[k] = g;
    }

    // ---- a garland of marigolds on the mirror: swings with every turn and stop
    this.string = new THREE.Group();
    this.string.position.set(0.0, 1.172, 0.2);
    this.root.add(this.string);
    const f = new GeoBuilder();
    f.bar([0, 0, 0], [0, -0.095, 0], 0.0012, '#d8c9a0', 4);
    for (let i = 0; i < 6; i++) f.put(new THREE.IcosahedronGeometry(0.0095 + (i === 5 ? 0.004 : 0), 1), i % 2 ? '#f7a51c' : '#f0720f', 0, -0.018 - i * 0.0155, 0, i, i * 2, 0, 1, 0.8, 1);
    add(f.build(), soft, this.string);
  }

  setVisible(on) {
    this.root.visible = on;
  }

  /** The road behind, for the mirrors. Drawn on every third frame. */
  reflect(renderer, scene, car, hide) {
    this.looks = (this.looks || 0) + 1;
    if (!this.root.visible || this.looks % this.every) return;
    const c = this.behind;
    c.position.set(-0.02, 1.25, -1.6).applyMatrix4(car.body.matrixWorld);
    c.quaternion.setFromRotationMatrix(car.root.matrixWorld); // a camera looks down -z, which is the car's rear
    c.updateMatrixWorld();
    const shown = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    // The road's own mirror is lined up with the driver's eye, not with this camera.
    const mirror = shared.uReflect.value;
    shared.uReflect.value = 0;
    renderer.setRenderTarget(this.back);
    renderer.clear();
    renderer.render(scene, c);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = auto;
    hide.forEach((o, i) => (o.visible = shown[i]));
    shared.uReflect.value = mirror;
  }

  /** Redraws a small canvas only when its contents change. */
  #changed(key, value) {
    if (this.shown[key] === value) return false;
    this.shown[key] = value;
    return true;
  }

  /**
   * s: { phys, dt, clock, lamps, dark, rain, wet, signal (-1 left, 1 right, 0), blinkOn, damage, weather, light, hour }
   */
  update(s) {
    if (!this.root.visible) return;
    const { phys, dt, damage } = s;
    this.tick++;
    const ease = (r) => 1 - Math.exp(-r * dt);

    // Wheel: a little over a quarter turn each way at speed, more when crawling.
    const lock = 1.55 + 0.9 * Math.max(0, 1 - phys.speed / 30);
    this.wheelAngle += (phys.steer * lock + (damage.pull || 0) * 1.4 - this.wheelAngle) * ease(16);
    const buzz = (phys.scrape + phys.kerb * 0.6) * Math.min(1, phys.speed / 20) * 0.02;
    this.wheel.rotation.z = this.wheelAngle + (Math.random() - 0.5) * buzz * 2;

    // Needles. Real ones lag and shiver a little.
    const aim = {
      rpm: Math.min(1, 0.1 + phys.rpm * 0.86 + (phys.rpm > 0.9 ? Math.random() * 0.015 : 0)),
      kmh: Math.min(1, (phys.speed * 3.6) / MAX_KMH),
      fuel: phys.fuel,
      heat: Math.min(1, phys.heat),
    };
    for (const [k, o] of Object.entries(this.needles)) {
      o.v += (aim[k] - o.v) * ease(k === 'fuel' || k === 'heat' ? 3 : 18);
      o.n.rotation.z = -(o.d.a0 + (o.d.a1 - o.d.a0) * o.v);
    }

    // Lamps on the panel.
    const fast = Math.sin(s.clock * 14) > 0;
    const on = {
      left: s.signal < 0 && s.blinkOn, right: s.signal > 0 && s.blinkOn, lamps: s.lamps, wipers: s.rain > 0.02,
      engine: damage.total > 0.3 || phys.heat > 0.8, fuel: phys.fuel < 0.15 && (phys.fuel > 0.05 || fast), brake: phys.handbrake, nitro: phys.nitroOn,
    };
    for (const k of ICON_KEYS) this.lamps[k].visible = !!on[k];
    const glow = 0.62 + 0.3 * (1 - s.dark) + (s.lamps ? 0.12 : -0.22 * s.dark);
    this.face.color.setScalar(glow);
    this.needleMat.color.set('#ff4a2c').multiplyScalar(0.7 + glow);
    this.iconMat.color.setScalar(1.35);
    this.digitMat.color.setScalar(glow + 0.1);
    this.infoMat.color.setScalar(0.55 + 0.35 * (1 - s.dark));
    this.buttons.nitro.mat.color.copy(this.buttons.nitro.color).multiplyScalar(phys.nitroOn ? 1.8 : 0.12 + phys.nitro * 0.5);
    this.buttons.lamps.mat.color.copy(this.buttons.lamps.color).multiplyScalar(s.lamps ? 1.3 : 0.2);
    this.buttons.wipe.mat.color.copy(this.buttons.wipe.color).multiplyScalar(on.wipers ? 1.2 : 0.15);
    this.buttons.horn.mat.color.copy(this.buttons.horn.color).multiplyScalar(0.35);

    this.stalks[0].rotation.z += (s.signal * -0.14 - this.stalks[0].rotation.z) * ease(20);
    this.stalks[1].rotation.z += ((on.wipers ? 0.1 : 0) - this.stalks[1].rotation.z) * ease(20);

    const gear = phys.vf < -0.5 ? 'R' : phys.speed < 0.6 && phys.throttle < 0.05 ? 'N' : String(phys.gear);
    const kmh = Math.round(phys.speed * 3.6);
    if (this.tick % 4 === 0 && this.#changed('digits', `${gear}|${kmh}|${Math.round(phys.nitro * 24)}|${phys.nitroOn}`)) this.#digits(gear, kmh, phys.nitro, phys.nitroOn);
    if (this.tick % 12 === 0) this.#info(s);

    // Wipers run while it rains and finish their sweep before they stop.
    if (s.rain > 0.02 || this.wiper >= 0) {
      const before = this.wiper;
      this.wiper = Math.max(0, this.wiper) + dt * (0.75 + s.rain * 0.75);
      if (s.rain <= 0.02 && Math.floor(this.wiper / WIPE.period) !== Math.floor(before / WIPE.period)) this.wiper = -1;
    }
    const turn = this.wiper < 0 ? 0 : 0.5 - 0.5 * Math.cos((this.wiper / WIPE.period) * TAU);
    for (const g of this.blades) g.rotation.z = WIPE.rest + turn * WIPE.span;
    const u = this.glass.uniforms;
    u.uClock.value = s.clock % 600;
    u.uRain.value += (s.rain - u.uRain.value) * ease(1.5);
    u.uWiper.value = this.wiper;
    u.uSpeed.value += (Math.min(1, phys.speed / 40) - u.uSpeed.value) * ease(2);
    u.uLight.value.copy(s.light);
    u.uCrack.value += (damage.crack - u.uCrack.value) * ease(20);
    this.side.L.visible = damage.mirrorL;
    this.side.R.visible = damage.mirrorR;

    // Two pendulums, one per axis, pulled by the car's own acceleration.
    const g = this.garland;
    const push = (a, v, acc) => v + (-a * 95 - v * 1.7 + acc) * dt;
    g.v = push(g.a, g.v, phys.yaw * phys.vf * 1.1);
    g.w = push(g.b, g.w, phys.ax * 1.1);
    g.a = Math.max(-1.1, Math.min(1.1, g.a + g.v * dt));
    g.b = Math.max(-1.1, Math.min(1.1, g.b + g.w * dt));
    this.string.rotation.set(-g.b, 0, g.a);
  }

  #digits(gear, kmh, nitro, burning) {
    const { g, t } = this.digits;
    g.fillStyle = '#090c11';
    g.fillRect(0, 0, 256, 176);
    g.strokeStyle = '#2b3442';
    g.lineWidth = 3;
    g.strokeRect(2, 2, 252, 172);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillStyle = gear === 'R' ? '#ff6a58' : '#ffd23a';
    g.font = `700 104px ${SIGN_FONT}`;
    g.fillText(gear, 54, 74);
    g.fillStyle = '#eef4fa';
    g.font = `700 74px ${SIGN_FONT}`;
    g.textAlign = 'right';
    g.fillText(String(kmh), 238, 62);
    g.font = `500 22px ${SIGN_FONT}`;
    g.fillStyle = '#8fa3ba';
    g.fillText('km/h', 238, 108);
    g.fillStyle = '#1b2430';
    g.fillRect(16, 138, 224, 20);
    g.fillStyle = burning ? '#a9e6ff' : '#2f9be0';
    g.fillRect(16, 138, 224 * nitro, 20);
    t.needsUpdate = true;
  }

  #info(s) {
    const { g, t } = this.info;
    const d = s.damage;
    g.fillStyle = '#0a1322';
    g.fillRect(0, 0, 512, 288);
    if (this.minimap?.width) g.drawImage(this.minimap, 4, 4, 280, 280);
    // The car from above, each side coloured by its damage.
    const shade = (v) => (v < 0.04 ? '#3f8f5f' : v < 0.35 ? '#d9b430' : v < 0.7 ? '#e07a22' : '#e0352a');
    g.save();
    g.translate(398, 132);
    const zone = (v, x, y, w, h) => {
      g.fillStyle = shade(v);
      g.beginPath();
      g.roundRect(x, y, w, h, 8);
      g.fill();
    };
    zone(d.front, -30, -84, 60, 40);
    zone(d.left, -34, -40, 20, 74);
    zone(d.right, 14, -40, 20, 74);
    zone(d.rear, -30, 38, 60, 40);
    g.fillStyle = '#22324a';
    g.fillRect(-11, -36, 22, 66);
    g.restore();
    g.fillStyle = '#dfe8f2';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 25px ${SIGN_FONT}`;
    g.fillText(d.total < 0.02 ? 'No damage' : `Damage ${Math.round(d.total * 100)}%`, 398, 24);
    g.font = `500 23px ${SIGN_FONT}`;
    g.fillStyle = '#9fc0e4';
    g.fillText(s.weather, 398, 238);
    g.fillText(s.ice > 0.4 ? 'Road white' : s.wet > 0.6 ? 'Road wet' : 'Road dry', 398, 266);
    t.needsUpdate = true;
  }
}
