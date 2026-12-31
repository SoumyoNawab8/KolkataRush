// Sky, sun and atmosphere. A path-traced HDRI from Blender supplies the light of the clear sky and
// a shader paints clouds, haze, sun and stars over it. The result is baked into an HDR cube map per kind of sky.
// A dome shows one cube, or two while the weather turns, with aurora and lightning drawn live on top; a small
// copy of the dome feeds the reflections and the ambient light.

import * as THREE from 'three';
import { makeRng } from '../core/rng.js';
import { shared } from './shading.js';
import { width as HW, height as HH, skies } from './sky.data.js';

const dir = (x, y, z) => new THREE.Vector3(x, y, z).normalize();

export const TIMES = {
  // The light of the Street View pictures: a winter afternoon with a white sky, a veiled sun and soft shadows.
  day: {
    label: 'Kolkata winter haze',
    zenith: '#7f9cc0', mid: '#b4c2d0', horizon: '#e3e2dc', ground: '#8a857b',
    sunDir: dir(-0.66, 0.6, 0.46), sunDisc: '#fff6e4', sunGlow: '#fff0d8', sunPower: 90, haze: 0.8, cityGlow: '#000000', cloudUnder: '#8d8674', cloudSun: ['#fff4e2', 1.15],
    vapour: { cover: 0.56, base: 1200, thick: 1100, sheet: 0, cirrus: 0.6 },
    cloudLit: '#dfe6ee', cloudDark: '#a3adb8', stars: 0,
    light: '#fff0da', lightPower: 3.3,
    hemiSky: '#cdd9e8', hemiGround: '#a89a84', hemi: 0.95,
    env: 0.85, fog: '#d3d5d2', fogDensity: 0.00125, exposure: 0.92, hdri: 0.75, hdriGain: 1.9,
    mist: 0.0026, mistHeight: 14, mistColor: '#cfd5d8', mistGlow: 0.40, shafts: 0.24, wet: 0.04, reflect: 1,
    city: '#b3b4b0', street: '#000000',
    grade: { saturation: 0.94, contrast: 0.1, shadows: [0.99, 1.0, 1.02], highlights: [1.01, 1.0, 0.985], grain: 0.018, vignette: 0.2 },
    lamps: 0, windows: 0.05, glow: 0.95, sign: 0.86, halo: 0, headlight: 0, bloom: 0.12, bloomThreshold: 1.6,
  },
  golden: {
    label: 'Kolkata golden hour',
    zenith: '#3f6ea8', mid: '#a9a7b8', horizon: '#f7b36a', ground: '#6b5a48',
    sunDir: dir(-0.78, 0.27, -0.5), sunDisc: '#ffd79a', sunGlow: '#ff9a45', sunPower: 90, haze: 0.75, cityGlow: '#000000', cloudUnder: '#5a3a22', cloudSun: ['#ffab62', 2.1],
    vapour: { cover: 0.57, base: 1400, thick: 1100, sheet: 0, cirrus: 0.85 },
    cloudLit: '#c9a7a0', cloudDark: '#76687e', stars: 0,
    light: '#ffc089', lightPower: 4.7,
    hemiSky: '#a9bfe6', hemiGround: '#8d7355', hemi: 0.95,
    env: 0.8, fog: '#dcb594', fogDensity: 0.00105, exposure: 1.12, hdri: 0.8, hdriGain: 1.25,
    mist: 0.0085, mistHeight: 9, mistColor: '#c9a68c', mistGlow: 0.16, shafts: 0.62, wet: 0.1, reflect: 1,
    city: '#b98f6e', street: '#000000',
    grade: { saturation: 1.06, contrast: 0.2, shadows: [0.93, 0.99, 1.09], highlights: [1.04, 1.0, 0.95], grain: 0.022, vignette: 0.3 },
    lamps: 0, windows: 0.32, glow: 0.95, sign: 0.92, halo: 0, headlight: 0, bloom: 0.16, bloomThreshold: 1.35,
  },
  // Sunrise over the Himalaya: rose and gold on the snows, blue shade in the valleys, mist lying low.
  dawn: {
    label: 'Himalayan dawn', pano: 'golden',
    zenith: '#3f6fb4', mid: '#a9b0d2', horizon: '#ffc3a0', ground: '#8b8494',
    sunDir: dir(0.8, 0.34, -0.42), sunDisc: '#ffe0b0', sunGlow: '#ffa06a', sunPower: 90, haze: 0.62, cityGlow: '#000000', cloudUnder: '#6e4a44', cloudSun: ['#ffb08a', 1.9],
    vapour: { cover: 0.24, base: 2300, thick: 500, sheet: 0, cirrus: 1 },
    cloudLit: '#e2bcb8', cloudDark: '#8b84a4', stars: 0,
    light: '#ffc9a0', lightPower: 4.3,
    hemiSky: '#b9c9ec', hemiGround: '#8a8070', hemi: 1.3,
    env: 0.85, fog: '#d8c3c8', fogDensity: 0.00062, exposure: 1.08, hdri: 0.32, hdriGain: 1.1,
    mist: 0.0042, mistHeight: 7, mistColor: '#d9c8d2', mistGlow: 0.24, shafts: 0.5, wet: 0.16, reflect: 1,
    city: '#a99aa2', street: '#000000', alpenglow: 1, sea: 1,
    grade: { saturation: 1.1, contrast: 0.16, shadows: [0.95, 0.99, 1.08], highlights: [1.04, 1.0, 0.96], grain: 0.018, vignette: 0.24 },
    lamps: 0, windows: 0.4, glow: 1, sign: 0.92, halo: 0, headlight: 0, bloom: 0.16, bloomThreshold: 1.35,
  },
  night: {
    label: 'New Town night',
    zenith: '#050812', mid: '#0c1220', horizon: '#2a2520', ground: '#0d0d10',
    // Low in the south-west, where both legs of the route can see the moon.
    sunDir: dir(-0.62, 0.4, 0.6), sunDisc: '#f2ecdc', sunGlow: '#20263a', sunPower: 1.9, moon: true, haze: 0.7, cityGlow: '#33241a', cloudUnder: '#3a2a1e', cloudSun: ['#8b9cc8', 0.11],
    vapour: { cover: 0.4, base: 1400, thick: 700, sheet: 0, cirrus: 0.4 },
    cloudLit: '#1d2130', cloudDark: '#14161f', stars: 0.34,
    light: '#9db0e6', lightPower: 0.42,
    hemiSky: '#6d7490', hemiGround: '#7a6450', hemi: 0.72,
    env: 0.5, fog: '#2b2829', fogDensity: 0.00135, exposure: 1.4, hdri: 0.08, hdriGain: 1,
    mist: 0.011, mistHeight: 10, mistColor: '#3a3433', mistGlow: 0.34, shafts: 0.35, wet: 0.08, reflect: 1,
    city: '#1c1a1b', street: '#8a6440',
    grade: { saturation: 1.0, contrast: 0.2, shadows: [0.95, 0.99, 1.08], highlights: [1.04, 1.0, 0.95], grain: 0.032, vignette: 0.36 },
    lamps: 9, windows: 1.25, glow: 2.6, sign: 1.4, halo: 1, headlight: 1, bloom: 0.3, bloomThreshold: 0.95,
  },
};

const unpacked = {};

/** Unpacks one RGBE panorama of the upper sky into a float texture. */
function hdri(name) {
  if (unpacked[name]) return unpacked[name];
  const bin = atob(skies[name]);
  const out = new Float32Array(HW * HH * 4);
  for (let i = 0; i < HW * HH; i++) {
    const k = 2 ** (bin.charCodeAt(i * 4 + 3) - 128) / 256;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = bin.charCodeAt(i * 4 + c) * k;
    out[i * 4 + 3] = 1;
  }
  const half = Uint16Array.from(out, (v) => THREE.DataUtils.toHalfFloat(v));
  const t = new THREE.DataTexture(half, HW, HH, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return (unpacked[name] = t);
}

/** Two channels of random numbers, laid out so that one filtered read gives smooth noise in three dimensions. */
function volumeNoise() {
  const n = 256;
  const rng = makeRng(77);
  const v = Uint8Array.from({ length: n * n }, () => rng() * 256);
  const data = new Uint8Array(n * n * 2);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      data[(y * n + x) * 2] = v[y * n + x];
      data[(y * n + x) * 2 + 1] = v[((y + 239) % n) * n + ((x + 37) % n)];
    }
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const PASS = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }';

/** Clear air: the path-traced panorama and a gradient, dissolving into haze at the horizon. */
const airMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      zenith: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
      ground: { value: new THREE.Color() }, sunGlow: { value: new THREE.Color() }, cityGlow: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3() }, tHdri: { value: null }, hdri: { value: 0 }, hdriGain: { value: 1 }, haze: { value: 0.5 },
    },
    vertexShader: PASS,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 zenith, mid, horizon, ground, sunGlow, cityGlow, sunDir;
      uniform float hdri, hdriGain, haze;
      uniform sampler2D tHdri;
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = mix(horizon, mid, 1. - exp(-max(h, 0.) * 7.));
        c = mix(c, zenith, 1. - exp(-max(h, 0.) * 2.4));
        float el = asin(clamp(h, 0., 1.)) / 1.5707963;
        vec3 traced = textureLod(tHdri, vec2(.5 + atan(d.x, -d.z) / 6.2831853, clamp(el, .008, .992)), 0.).rgb * hdriGain;
        c = mix(c, min(traced, vec3(6.)), hdri);
        float sd = max(dot(d, normalize(sunDir)), 0.);
        // Light scattered forward by dust: a wide, soft aureole, never a hard ring.
        c += sunGlow * (pow(sd, 5.)*.16 + pow(sd, 32.)*.22 + pow(sd, 260.)*.5 + pow(sd, 2200.)*1.2) * smoothstep(-.12, .1, h);
        // Winter haze: the lowest few degrees of sky dissolve into one pale band.
        c = mix(c, horizon + sunGlow * pow(sd, 6.) * .22, haze * exp(-max(h, 0.) * 9.));
        // After dark the town lights the air above it, more over the centre of the city in the west.
        c += cityGlow * exp(-max(h, 0.) * 5.5) * (.75 + .35 * dot(normalize(d.xz + 1e-4), vec2(-.8, .6)));
        c = mix(c, ground, smoothstep(.0, -.09, h));
        gl_FragColor = vec4(c, 1.);
      }`,
  });

/**
 * Clouds: a ray is marched through a layer of fractal vapour and lit by the sun through the cloud itself.
 * rgb is the light they send down, already multiplied by their cover; alpha is what still shines through.
 */
const cloudMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    blending: THREE.NoBlending,
    uniforms: {
      tVol: { value: null }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() }, lit: { value: new THREE.Color() }, dark: { value: new THREE.Color() },
      horizon: { value: new THREE.Color() }, under: { value: new THREE.Color() },
      cover: { value: 0.4 }, base: { value: 1300 }, thick: { value: 900 }, sheet: { value: 0 }, cirrus: { value: 0.3 }, seed: { value: 0 }, grain: { value: 1 },
    },
    vertexShader: PASS,
    fragmentShader: `
      precision highp float;
      varying vec3 vDir;
      uniform sampler2D tVol;
      uniform vec3 sunDir, sunCol, lit, dark, horizon, under;
      uniform float cover, base, thick, sheet, cirrus, seed, grain;
      const float EARTH = 6371000.;
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        vec2 r = textureLod(tVol, (i.xy + vec2(37., 239.) * i.z + f.xy + .5) / 256., 0.).rg; return mix(r.x, r.y, f.z); }
      float shellAt(float s, float h){ float b = EARTH * s; return -b + sqrt(b*b + 2.*EARTH*h + h*h); }
      float weatherMap(vec2 p){
        float m = n3(vec3(p / 5200., seed)) * .55 + n3(vec3(p / 2100., seed + 7.)) * .3 + n3(vec3(p / 900., seed + 3.)) * .15;
        return smoothstep(1. - cover, 1. - cover + mix(.34, .5, sheet), m + .12 * sheet);
      }
      float density(vec3 p, float h, bool fine){
        float w = weatherMap(p.xz);
        if (w < .01) return 0.;
        // Flat bases and domed heads for heaps of cumulus; a level, rolling blanket for grey weather.
        float heap = smoothstep(0., .09, h) * (1. - smoothstep(.25 + .65 * w, .45 + .6 * w, h));
        float blanket = smoothstep(0., .25, h) * (1. - smoothstep(.55, 1., h));
        float k = mix(heap, blanket, sheet);
        vec3 q = p / mix(520., 900., sheet);
        float s = n3(q) * .5 + n3(q * 2.03 + 5.1) * .27 + n3(q * 4.1 + 1.7) * .14;
        if (fine) s += n3(q * 8.3) * .065 + n3(q * 17.1) * .04 + n3(q * 35.) * .022; else s += .06;
        float d = s * k * w - mix(.27, .16, sheet);
        return clamp(d * 3.4, 0., 1.);
      }
      float hg(float m, float g){ float g2 = g*g; return (1. - g2) / pow(1. + g2 - 2.*g*m, 1.5); }
      void main(){
        vec3 d = normalize(vDir);
        if (d.y < -.004) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
        float s = max(d.y, .0005);
        vec3 sum = vec3(0.);
        float T = 1.;
        float mu = dot(d, sunDir);
        float phase = mix(hg(mu, .72), hg(mu, -.12), .5);
        float t0 = shellAt(s, base), t1 = shellAt(s, base + thick);
        float len = min(t1 - t0, 9000.);
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        float tau = 0.;
        const int N = 56;
        float dt = len / float(N);
        float first = -1.;
        if (cover > .02) for (int i = 0; i < N; i++) {
          float t = t0 + (float(i) + jitter) * dt;
          vec3 p = d * t;
          float alt = length(p + vec3(0., EARTH, 0.)) - EARTH;
          float h = clamp((alt - base) / thick, 0., 1.);
          vec3 q = vec3(p.x, alt, p.z);
          float den = density(q, h, t < 22000.);
          if (den < .004) continue;
          if (first < 0.) first = t;
          float ext = den * .014 * dt;
          vec3 L;
          if (sheet < .6) {
            float shade = 0., far = 0.;
            for (int j = 0; j < 5; j++) {
              float st = 34. * pow(1.9, float(j));
              far += st;
              vec3 r = q + sunDir * far;
              float rh = (r.y - base) / thick;
              if (rh > 1.) break;
              shade += density(r, clamp(rh, 0., 1.), j < 2) * st;
            }
            // Light bounces many times inside a cloud: three fainter, softer copies of the direct beam.
            float o = shade * .014;
            float direct = exp(-o) * phase + .5 * exp(-o * .35) * mix(1., phase, .4) + .28 * exp(-o * .1);
            float powder = 1. - .55 * exp(-den * 9.);
            L = sunCol * direct * powder * .62 + mix(dark, lit, .22 + .78 * h) * .62 + under * (1. - h) * .8;
          } else {
            // Under a closed sheet the light comes from above through whatever is thin,
            // so the underside shows every roll and hollow of the sheet as light and shade.
            vec3 r = vec3(q.x + q.z * .35, q.z * 1.35, h * 3.);
            float roll = n3(vec3(r.xy / 1500., r.z + seed)) * .50 + n3(vec3(r.xy / 610., r.z)) * .27 + n3(vec3(r.xy / 240., r.z)) * .15 + n3(vec3(r.xy / 95., r.z)) * .08;
            float thin = clamp((roll - .5) * 2.7 + .5, 0., 1.);
            L = mix(dark, lit, thin * thin * 1.15 + .18 * h) + sunCol * phase * .06 * thin + under * (.12 + 1.5 * (1. - thin) * (1. - thin));
          }
          float a = 1. - exp(-ext);
          sum += L * a * T;
          T *= 1. - a;
          tau += ext * .25;
          if (T < .01) break;
        }
        // Air between us and the cloud: distant ones sink into the haze.
        if (first > 0.) {
          float clear = exp(-first / mix(30000., 16000., sheet));
          sum = mix(horizon * (1. - T), sum, clear);
        }
        // Ice clouds far above: combed out by the wind.
        if (cirrus > .01 && T > .02) {
          vec2 p = d.xz * shellAt(s, 8500.) / 1000.;
          p = vec2(p.x * .8 + p.y * .6, p.y * .8 - p.x * .6);
          vec2 warp = vec2(n3(vec3(p * .22, seed)), n3(vec3(p * .22 + 9., seed))) * 4.;
          float f = n3(vec3(p * vec2(.10, .42) + warp * .5, 2. + seed)) * .5 + n3(vec3(p * vec2(.28, 1.3) + warp, 4.)) * .27 + n3(vec3(p * vec2(.7, 3.4) + warp * 1.6, 6.)) * .15 + n3(vec3(p * vec2(1.6, 8.) + warp * 2., 8.)) * .08;
          float where = n3(vec3(p * .07, seed + 11.));
          float a = smoothstep(.40, .82, f) * smoothstep(.62 - cirrus * .5, .9 - cirrus * .3, where) * .6;
          a *= exp(-shellAt(s, 8500.) / 90000.) * smoothstep(.02, .16, d.y);
          vec3 L = lit * .62 + sunCol * (.18 + .12 * phase);
          sum += L * a * T;
          T *= 1. - a;
        }
        gl_FragColor = vec4(max(sum, 0.), T);
      }`,
  });

/** The dome: two baked skies cross-fading, clouds drifting over sun, moon, stars and aurora, and lightning on top. */
const domeMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      tA: { value: null }, tB: { value: null }, cA: { value: null }, cB: { value: null }, uK: { value: 0 }, tNoise: shared.tNoise, tVol: { value: null }, uClock: { value: 0 },
      uAurora: { value: 0 }, uFlash: { value: 0 }, uBolt: { value: new THREE.Vector4() }, uDrift: { value: new THREE.Vector4() }, uDriftK: { value: 0 },
      uSunDir: { value: new THREE.Vector3() }, uDisc: { value: new THREE.Color() }, uMoon: { value: 0 }, uStars: { value: 0 }, uPixel: { value: 0.0012 },
      uGradeLo: shared.uGradeLo, uGradeHi: shared.uGradeHi, uGradeMix: shared.uGradeMix,
    },
    vertexShader: `varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 );
        gl_Position.z = gl_Position.w; // as far away as anything can be
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform samplerCube tA, tB, cA, cB;
      uniform sampler2D tNoise, tVol;
      uniform float uK, uClock, uAurora, uFlash, uDriftK, uMoon, uStars, uPixel;
      uniform vec4 uBolt; // direction x, z, seed, how close
      uniform vec4 uDrift; // two offsets of the cloud layer
      uniform vec3 uSunDir, uDisc;
      float n3( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        vec2 r = textureLod( tVol, ( i.xy + vec2( 37.0, 239.0 ) * i.z + f.xy + 0.5 ) / 256.0, 0.0 ).rg; return mix( r.x, r.y, f.z ); }
      vec3 hash3( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }

      /** Points of light on a sphere, each about a pixel wide whatever the screen. */
      vec3 stars( vec3 d ) {
        vec3 sum = vec3( 0.0 );
        for ( int k = 0; k < 2; k ++ ) {
          float grid = k == 0 ? 34.0 : 83.0;
          vec3 p = d * grid;
          vec3 cell = floor( p );
          vec3 h = hash3( cell + float( k ) * 71.0 );
          vec3 s = normalize( cell + 0.25 + 0.5 * h );
          float r = length( cross( d, s ) ) / uPixel;
          vec3 g = hash3( cell.zxy + 19.0 );
          // As in the real sky: for every bright star there are dozens that can hardly be made out.
          float mag = 0.020 * pow( max( g.x, 0.006 ), - 1.0 ) * step( k == 0 ? 0.55 : 0.78, h.x );
          float twinkle = 0.72 + 0.28 * sin( uClock * ( 3.0 + 6.0 * g.y ) + g.z * 50.0 );
          vec3 hue = mix( vec3( 1.0, 0.80, 0.62 ), vec3( 0.70, 0.82, 1.0 ), g.z );
          sum += hue * mag * twinkle * exp( - r * r * 1.5 / ( 1.0 + 0.25 * min( mag, 2.5 ) ) ) * ( k == 0 ? 2.2 : 0.8 );
        }
        // The Milky Way: a pale, clotted band, split by dark dust.
        float b = dot( d, normalize( vec3( 0.62, 0.42, -0.66 ) ) );
        float band = exp( - b * b * 16.0 );
        if ( band > 0.02 ) {
          float clot = n3( d * 7.0 ) * 0.5 + n3( d * 17.0 ) * 0.3 + n3( d * 43.0 ) * 0.2;
          float dust = smoothstep( 0.42, 0.68, n3( d * 9.0 + 4.0 ) * 0.6 + n3( d * 23.0 ) * 0.4 ) * exp( - b * b * 90.0 );
          sum += vec3( 0.62, 0.66, 0.82 ) * band * clot * clot * ( 1.0 - 0.8 * dust ) * 0.11;
        }
        return sum * smoothstep( 0.02, 0.45, d.y );
      }

      /** Curtains: thin folded sheets, marched upwards; their rays come from fine folds smeared along the magnetic field. */
      float fold( vec2 p, float w ) {
        vec2 q = p * 0.42 + vec2( w * 0.5, 0.0 );
        vec2 warp = vec2( n3( vec3( q, w ) ), n3( vec3( q + 5.2, w + 3.0 ) ) ) - 0.5;
        float a = p.y * 0.42 + p.x * 0.16 + warp.y * 2.1 + 0.30 * sin( p.x * 1.1 + warp.x * 5.0 + w );
        float ridge = 1.0 - abs( fract( a * 0.62 ) - 0.5 ) * 2.0;
        float sheetLine = exp( - ridge * 17.0 ) + 0.06 * exp( - ridge * 3.5 );
        float fine = n3( vec3( p.x * 9.0 + warp.x * 14.0, a * 2.0, w * 3.0 ) );
        float patchy = smoothstep( 0.22, 0.62, n3( vec3( p * 0.20 + 3.0, w * 0.6 ) ) );
        // Overhead one looks up along the rays, and only finer ones keep a curtain from turning into a smear.
        float hair = n3( vec3( p.x * 31.0 + warp.x * 40.0, a * 5.0, w * 5.0 ) );
        return sheetLine * ( 0.05 + 3.4 * fine * fine * hair ) * patchy;
      }
      vec3 aurora( vec3 d, float jitter ) {
        vec3 sum = vec3( 0.0 );
        float w = uClock * 0.028;
        for ( int i = 0; i < 26; i ++ ) {
          float t = ( float( i ) + jitter ) / 26.0;
          float high = 0.8 + t * t * 1.35; // height above the ground, lower border at 100 km
          vec2 p = d.xz / ( d.y * 0.92 + 0.10 ) * high;
          float a = fold( p, w );
          float rise = smoothstep( 0.0, 0.05, t ) * exp( - t * 3.1 );
          vec3 hue = mix( vec3( 0.16, 1.0, 0.42 ), vec3( 0.20, 0.72, 0.62 ), smoothstep( 0.15, 0.5, t ) );
          hue = mix( hue, vec3( 0.62, 0.16, 0.58 ), smoothstep( 0.42, 0.95, t ) );
          hue += vec3( 0.9, 0.12, 0.45 ) * ( 1.0 - smoothstep( 0.0, 0.07, t ) ) * 0.5; // a hint of pink at the lower hem
          sum += hue * a * rise;
        }
        sum *= 0.30 * smoothstep( 0.03, 0.22, d.y ) * ( 1.0 - 0.45 * smoothstep( 0.45, 0.95, d.y ) );
        return sum / ( 1.0 + 1.5 * max( sum.g, max( sum.r, sum.b ) ) ); // a bright curtain stays green, it never burns out to white
      }

      vec4 layer( samplerCube c, vec3 d ) {
        if ( d.y < 0.012 ) return textureCube( c, d );
        vec2 p = d.xz / d.y;
        vec4 a = textureCube( c, vec3( p.x + uDrift.x, 1.0, p.y + uDrift.y ) );
        vec4 b = textureCube( c, vec3( p.x + uDrift.z, 1.0, p.y + uDrift.w ) );
        return mix( a, b, uDriftK );
      }
      void main() {
        vec3 d = normalize( vDir );
        vec3 c = textureCube( tA, d ).rgb;
        vec4 cloud = layer( cA, d );
        if ( uK > 0.0 ) {
          c = mix( c, textureCube( tB, d ).rgb, uK );
          cloud = mix( cloud, layer( cB, d ), uK );
        }
        if ( cloud.a > 0.01 && d.y > -0.01 ) {
          vec3 veil = vec3( 0.0 );
          if ( uAurora > 0.0 && d.y > 0.03 ) veil = aurora( d, fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) ) * uAurora;
          c += veil;
          if ( uStars > 0.0 && d.y > 0.02 ) c += stars( d ) * uStars * exp( - 5.0 * veil.g );
          float sd = dot( d, uSunDir );
          if ( uMoon > 0.5 ) {
            // The moon, a little past full, with its seas; drawn twice its true size, as the eye remembers it.
            float R = 0.0105;
            if ( sd > 0.999 ) {
              vec3 ux = normalize( cross( vec3( 0.0, 1.0, 0.0 ), uSunDir ) );
              vec3 uy = cross( uSunDir, ux );
              vec2 q = vec2( dot( d, ux ), dot( d, uy ) ) / R;
              float r2 = dot( q, q );
              float disc = 1.0 - smoothstep( 1.0 - 3.0 * uPixel / R, 1.0, r2 );
              if ( disc > 0.0 ) {
                vec3 n = vec3( q, sqrt( max( 1.0 - r2, 0.0 ) ) );
                float seas = smoothstep( 0.44, 0.60, n3( n * 1.7 + 11.0 ) * 0.65 + n3( n * 4.1 + 2.0 ) * 0.35 );
                float crater = n3( n * 13.0 ) * 0.5 + n3( n * 27.0 ) * 0.5;
                float light = smoothstep( -0.05, 0.35, dot( n, normalize( vec3( 0.55, 0.25, 0.80 ) ) ) );
                c = mix( c, uDisc * ( 0.98 - 0.42 * seas ) * ( 0.80 + 0.35 * crater ) * light, disc );
              }
            }
            c += uDisc * ( 0.030 * pow( max( sd, 0.0 ), 900.0 ) + 0.010 * pow( max( sd, 0.0 ), 90.0 ) );
          } else c += uDisc * smoothstep( 0.999965, 0.999985, sd ) ;
        }
        c = c * cloud.a + cloud.rgb;
        if ( uFlash > 0.0 ) {
          vec2 side = normalize( d.xz + 1e-4 );
          float facing = max( dot( side, uBolt.xy ), 0.0 );
          // The cloud is lit from within: its own shapes stand out against the flash.
          float billow = 0.25 + 2.4 * dot( cloud.rgb, vec3( 0.3, 0.5, 0.2 ) ) + 0.7 * texture2D( tNoise, d.xz / ( abs( d.y ) + 0.3 ) * 0.09 ).r;
          c += vec3( 0.62, 0.68, 0.95 ) * uFlash * billow * ( 0.07 + 0.95 * pow( facing, 9.0 ) ) * smoothstep( -0.05, 0.12, d.y );
          // The channel itself: a crooked line from the cloud base to the ground, with one branch.
          if ( facing > 0.9 && d.y < 0.55 && d.y > -0.01 ) {
            float x = side.x * uBolt.y - side.y * uBolt.x;
            float y = d.y * 3.2 + uBolt.z;
            float line = ( texture2D( tNoise, vec2( y * 0.16, uBolt.z * 0.37 ) ).r - 0.5 ) * 0.22 + ( texture2D( tNoise, vec2( y * 0.9, uBolt.z ) ).b - 0.5 ) * 0.035 + ( n3( vec3( y * 34.0, uBolt.z, 0.0 ) ) - 0.5 ) * 0.008;
            float fork = line + max( 0.34 - d.y, 0.0 ) * 0.42 + ( texture2D( tNoise, vec2( y * 1.1, uBolt.z + 0.4 ) ).b - 0.5 ) * 0.04;
            float w = 0.0007 + 0.0009 * uBolt.w;
            float core = w / ( abs( x - line ) + w * 0.4 ) + step( d.y, 0.34 ) * step( 0.12, d.y ) * 0.35 * w / ( abs( x - fork ) + w * 0.5 );
            c += vec3( 0.85, 0.9, 1.25 ) * uFlash * min( core * core * 1.8 + core * 0.25, 16.0 ) * smoothstep( 0.55, 0.42, d.y );
          }
        }
        gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

const FLASH = new THREE.Color(0.75, 0.82, 1);
const LIVE = 256; // pixels per face of the copy that lights and mirrors
const liveCube = () => new THREE.WebGLCubeRenderTarget(LIVE, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
const KEEP = 4; // baked skies held in memory
const SLICES = [1, 4, 2, 1, 1, 1]; // strips in which each roughness of the reflections is worked out, one strip per frame
const TILES = 6; // a face of clouds is painted in 6 x 6 pieces, one or two per frame

/** Two filtered skies in, the mix of them out: light adds up, so this equals filtering the mixed sky. */
const mixMaterial = () => new THREE.ShaderMaterial({
  name: 'sky mix',
  uniforms: { tFrom: { value: null }, tTo: { value: null }, uMix: { value: 0 }, uLod: { value: 0 } },
  vertexShader: THREE.ShaderChunk.cube_vert,
  fragmentShader: `
    varying vec3 vWorldDirection;
    uniform samplerCube tFrom, tTo;
    uniform float uMix, uLod;
    void main() {
      vec3 d = normalize( vWorldDirection );
      gl_FragColor = vec4( mix( textureLod( tFrom, d, uLod ).rgb, textureLod( tTo, d, uLod ).rgb, uMix ), 1.0 );
    }`,
  side: THREE.BackSide, blending: THREE.NoBlending, depthTest: false, depthWrite: false,
});

export class Atmosphere {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.baked = new Map();
    this.jobs = new Map();

    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.radius = 2.2;
    this.hemi = new THREE.HemisphereLight();
    scene.add(this.sun, this.sun.target, this.hemi);

    scene.fog = new THREE.FogExp2(0xffffff, 0.001);
    this.setShadowSize(2048, 85);

    this.material = domeMaterial();
    const ball = new THREE.SphereGeometry(10, 48, 32);
    this.dome = new THREE.Mesh(ball, this.material);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 1000; // after everything solid, so that only visible sky is shaded
    scene.add(this.dome);

    // A second scene with nothing but the dome, photographed into the live cube.
    this.stage = new THREE.Scene();
    this.stage.add(new THREE.Mesh(ball, this.material));
    this.stage.children[0].frustumCulled = false;
    this.live = liveCube();
    this.eye = new THREE.CubeCamera(0.1, 50, this.live);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.mix = mixMaterial();
    this.env = null; // the filtered sky everything is lit with while the weather holds
    this.envTo = null; // the one it is changing to
    this.envMix = null; // and what lies between them
    this.filter = null; // the next one in the making
    shared.tSky.value = this.live.texture;
    this.airPaint = airMaterial();
    this.cloudPaint = cloudMaterial();
    this.cloudPaint.uniforms.tVol.value = this.material.uniforms.tVol.value = volumeNoise();
    this.canvas = new THREE.Scene();
    this.canvas.add(new THREE.Mesh(ball, this.airPaint));
    this.size = 768;
    this.drift = 0;
  }

  /** Pixels per face of the clouds. Skies already painted stay as they are. */
  setDetail(size) {
    this.size = size;
  }

  setShadowSize(size, reach) {
    const sh = this.sun.shadow;
    sh.mapSize.set(size, size);
    Object.assign(sh.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 620 });
    sh.camera.updateProjectionMatrix();
    this.texel = (reach * 2) / size;
    this.reach = reach;
    if (sh.map) {
      sh.map.dispose();
      sh.map = null;
    }
  }

  /** Paints up to `tiles` more pieces of a sky. True once all of it is there. */
  #bake(t, tiles) {
    if (this.baked.has(t.key)) return true;
    const { renderer } = this;
    const before = renderer.getRenderTarget();
    const cube = (size) => new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
    let job = this.jobs.get(t.key);
    if (!job) {
      job = { air: cube(256), clouds: cube(this.size), n: 0, seed: this.jobs.seed = ((this.jobs.seed || 0) + 13.7) % 97 };
      job.cam = new THREE.CubeCamera(0.1, 50, job.clouds);
      job.cam.coordinateSystem = renderer.coordinateSystem;
      job.cam.updateCoordinateSystem();
      job.cam.updateMatrixWorld(true);
      this.jobs.set(t.key, job);
      const u = this.airPaint.uniforms;
      for (const k of ['zenith', 'mid', 'horizon', 'ground', 'sunGlow', 'cityGlow']) u[k].value.copy(t[k]);
      u.sunDir.value.copy(t.sunDir);
      u.tHdri.value = hdri(t.pano || t.key.split(':')[0]);
      u.hdri.value = t.hdri;
      u.hdriGain.value = t.hdriGain;
      u.haze.value = t.haze;
      this.canvas.children[0].material = this.airPaint;
      for (let f = 0; f < 6; f++) {
        job.air.texture.generateMipmaps = f === 5;
        renderer.setRenderTarget(job.air, f);
        renderer.render(this.canvas, job.cam.children[f]);
      }
    }
    const u = this.cloudPaint.uniforms;
    u.lit.value.copy(t.cloudLit);
    u.dark.value.copy(t.cloudDark);
    u.horizon.value.copy(t.horizon);
    u.under.value.copy(t.cloudUnder);
    u.sunCol.value.copy(t.cloudSun);
    u.sunDir.value.copy(t.sunDir);
    u.seed.value = job.seed;
    for (const k of ['cover', 'base', 'thick', 'sheet', 'cirrus']) u[k].value = t.vapour[k];
    this.canvas.children[0].material = this.cloudPaint;
    const rt = job.clouds;
    const whole = TILES * TILES;
    const step = Math.ceil(rt.width / TILES);
    rt.scissorTest = true;
    while (tiles > 0 && job.n < whole * 6) {
      const face = Math.floor(job.n / whole);
      const i = job.n % whole;
      // Nothing to paint in the face that looks down.
      if (face === 3) {
        rt.scissor.set(0, 0, rt.width, rt.width);
        job.n += whole;
      } else {
        rt.scissor.set((i % TILES) * step, Math.floor(i / TILES) * step, step, step);
        job.n++;
        tiles--;
      }
      rt.texture.generateMipmaps = job.n === whole * 6;
      renderer.setRenderTarget(rt, face);
      renderer.render(this.canvas, job.cam.children[face]);
    }
    rt.scissorTest = false;
    renderer.setRenderTarget(before);
    if (job.n < whole * 6) return false;
    this.jobs.delete(t.key);
    this.baked.set(t.key, { air: job.air, clouds: job.clouds });
    const { tA, tB } = this.material.uniforms;
    for (const [key, sky] of this.baked) {
      if (this.baked.size <= KEEP) break;
      if (key === t.key || sky.air.texture === tA.value || sky.air.texture === tB.value) continue;
      sky.air.dispose();
      sky.clouds.dispose();
      this.baked.delete(key);
    }
    return true;
  }

  /** Hangs a finished sky in slot A or B of the dome. */
  #hang(key, slot) {
    const sky = this.baked.get(key);
    this.baked.delete(key); // most recently used goes last
    this.baked.set(key, sky);
    this.material.uniforms[`t${slot}`].value = sky.air.texture;
    this.material.uniforms[`c${slot}`].value = sky.clouds.texture;
  }

  /** Photographs the dome for reflections, without any lightning. */
  #photograph(eye) {
    const u = this.material.uniforms;
    const flash = u.uFlash.value;
    u.uFlash.value = 0;
    eye.update(this.renderer, this.stage);
    u.uFlash.value = flash;
  }

  /** Reflections and ambient light of the dome as it is, all at once. Up to three hundredths of a second. */
  #relight() {
    this.filter = null;
    this.#photograph(this.eye);
    this.env = this.pmrem.fromCubemap(this.live.texture, this.env);
    this.scene.environment = this.env.texture;
  }

  /**
   * The same for the sky that comes next, a strip per call, while the present one goes on shining. True when done.
   * PMREMGenerator only knows how to do it in one go, so its steps are let through one at a time.
   */
  #foresee(t) {
    const { pmrem, material: { uniforms: u } } = this;
    if (this.filter?.key !== t.key) {
      const was = { dir: u.uSunDir.value.clone(), disc: u.uDisc.value.clone(), moon: u.uMoon.value, stars: u.uStars.value, aurora: u.uAurora.value };
      u.uK.value = 1;
      this.heavens(t);
      this.#photograph(this.nextEye);
      u.uK.value = 0;
      u.uSunDir.value.copy(was.dir);
      u.uDisc.value.copy(was.disc);
      Object.assign(u.uMoon, { value: was.moon });
      Object.assign(u.uStars, { value: was.stars });
      Object.assign(u.uAurora, { value: was.aurora });
      this.filter = { key: t.key, lod: -1, slice: 0 };
      return false;
    }
    const f = this.filter;
    const gen = pmrem._cubeMapGenerator;
    if (f.lod < 0) {
      gen.fromTexture(this.nextLive.texture, pmrem._getSourceTarget());
      f.lod = 0;
      return false;
    }
    const rt = this.envTo;
    const slices = SLICES[f.lod] || 1;
    const size = rt.width >> f.lod;
    const from = Math.floor((size * f.slice) / slices);
    rt.scissorTest = true;
    rt.scissor.set(0, from, size, Math.floor((size * (f.slice + 1)) / slices) - from);
    const render = gen.render;
    gen.render = (target, lod, material) => lod === f.lod && render.call(gen, target, lod, material);
    pmrem._applyPMREM(rt);
    gen.render = render;
    rt.scissorTest = false;
    rt.scissor.set(0, 0, rt.width, rt.width);
    if (++f.slice >= slices) {
      f.slice = 0;
      f.lod++;
    }
    return f.lod >= rt.texture.mipmaps.length;
  }

  /** Lights the scene with a mix of the present and the next sky. */
  #blend(k) {
    const { pmrem, mix } = this;
    this.envMix ||= pmrem._allocateTarget();
    const u = mix.uniforms;
    u.tFrom.value = this.env.texture;
    u.tTo.value = this.envTo.texture;
    u.uMix.value = k;
    for (let lod = 0; lod < this.envMix.texture.mipmaps.length; lod++) {
      u.uLod.value = lod;
      pmrem._cubeMapGenerator.render(this.envMix, lod, mix);
    }
    this.scene.environment = this.envMix.texture;
  }

  /** Switches to a look at once. */
  show(t) {
    this.#bake(t, Infinity);
    const u = this.material.uniforms;
    this.#hang(t.key, 'A');
    this.#hang(t.key, 'B');
    u.uK.value = 0;
    this.heavens(t);
    this.#relight();
    if (!this.envMix) {
      // Everything a change of weather needs is made while loading, not on the road.
      this.envTo = this.pmrem._allocateTarget();
      this.nextLive = liveCube();
      this.nextEye = new THREE.CubeCamera(0.1, 50, this.nextLive);
      this.#photograph(this.nextEye);
      this.#blend(0);
      this.scene.environment = this.env.texture;
    }
    this.sunDir = t.sunDir;
    // Light-space axes, used to snap the shadow map to whole texels so shadows do not shimmer.
    this.ax = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), t.sunDir).normalize();
    this.ay = new THREE.Vector3().crossVectors(t.sunDir, this.ax).normalize();
  }

  /** Sun or moon, stars and northern lights of a (blended) look. */
  heavens(t) {
    const u = this.material.uniforms;
    u.uSunDir.value.copy(t.sunDir);
    u.uDisc.value.copy(t.sunDisc).multiplyScalar(t.sunPower);
    u.uMoon.value = t.moon ? 1 : 0;
    u.uStars.value = t.stars;
    u.uAurora.value = t.aurora;
  }

  /** Gets the sky of the next look ready, a piece or two per call. */
  prepare(t) {
    if (!this.#bake(t, 2)) return false;
    this.#hang(t.key, 'B');
    this.material.uniforms.uK.value = 0;
    if (!this.#foresee(t)) return false;
    this.filter = null;
    this.lit = 0;
    return true;
  }

  fade(k, done) {
    const u = this.material.uniforms;
    u.uK.value = k;
    if (done) {
      u.tA.value = u.tB.value;
      u.cA.value = u.cB.value;
      u.uK.value = 0;
    }
    if (done) {
      [this.env, this.envTo] = [this.envTo, this.env];
      this.scene.environment = this.env.texture;
      this.#photograph(this.eye);
    } else if (k - this.lit > 0.05) {
      // The light follows in steps too small to notice; what shiny things mirror takes its turn in between.
      this.lit = k;
      this.#blend(k);
      this.stale = true;
    } else if (this.stale) {
      this.stale = false;
      this.#photograph(this.eye);
    }
  }

  /** One frame of moving sky. pixel: angle covered by one pixel; speed: how fast the clouds go, 0..1. */
  sky(clock, dt, speed, flash, bolt, pixel) {
    const u = this.material.uniforms;
    u.uClock.value = clock;
    u.uPixel.value = pixel;
    // The painted clouds slide along their layer. Two copies half a cycle apart take turns, so none ever travels far.
    this.drift = (this.drift + (dt * (0.007 + 0.03 * speed)) / 0.9) % 1;
    const at = (k) => ((this.drift + k) % 1) * 0.9 - 0.45;
    u.uDrift.value.set(at(0) * -0.82, at(0) * -0.57, at(0.5) * -0.82, at(0.5) * -0.57);
    u.uDriftK.value = Math.abs(this.drift * 2 - 1);
    u.uFlash.value = flash;
    u.uBolt.value.set(Math.sin(bolt.azimuth), Math.cos(bolt.azimuth), bolt.seed, 1 - bolt.far / 2900);
  }

  /** Light, fog and exposure of a (blended) look. flash: how bright the lightning is right now. */
  apply(t, flash = 0) {
    const s = this.scene;
    s.environmentIntensity = t.env;
    s.fog.color.copy(t.fog);
    s.fog.density = t.fogDensity;
    this.sun.color.copy(t.light);
    this.sun.intensity = t.lightPower;
    this.hemi.color.copy(t.hemiSky);
    this.hemi.groundColor.copy(t.hemiGround);
    this.hemi.intensity = t.hemi;
    if (flash > 0) {
      s.fog.color.lerp(FLASH, flash * 0.4);
      this.hemi.color.lerp(FLASH, flash * 0.7);
      this.hemi.intensity += flash * 2.6;
    }
    this.renderer.toneMappingExposure = t.exposure;
  }

  /** Keeps the shadow map centred on the stretch of road ahead of the player. */
  follow(x, y, z, heading) {
    const f = this.reach * 0.55;
    const c = new THREE.Vector3(x + Math.sin(heading) * f, y, z + Math.cos(heading) * f);
    const q = this.texel;
    const a = c.dot(this.ax);
    const b = c.dot(this.ay);
    c.addScaledVector(this.ax, Math.round(a / q) * q - a).addScaledVector(this.ay, Math.round(b / q) * q - b);
    this.sun.target.position.copy(c);
    this.sun.position.copy(c).addScaledVector(this.sunDir, 320);
    this.sun.target.updateMatrixWorld();
  }
}
