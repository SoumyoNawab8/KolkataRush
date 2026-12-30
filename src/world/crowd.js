// People who have come out to watch: they clap, wave, jump, film and hold up placards, turn their heads after the car,
// and grow louder as it comes near. Bodies come from Blender (tools/blender/build_people.py); every movement is
// worked out in the vertex shader, so a hundred of them cost a handful of draw calls.

import * as THREE from 'three';
import * as PEOPLE from './people.data.js';
import { unpack } from './models.js';
import { GeoBuilder } from './geometry.js';
import { shared } from './shading.js';
import { BENGALI_FONT } from './textures.js';
import { makeRng } from '../core/rng.js';

const KINDS = ['man_shirt', 'man_kurta', 'man_tee', 'woman_sari', 'woman_kameez'];
const NEAR_CAP = 40;
const MID_CAP = 40;
const FAR_CAP = 90;
const CLAP = 0, WAVE = 1, JUMP = 2, HOLD = 3, FILM = 4, STAND = 5;

shared.uStar = { value: new THREE.Vector3() }; // the car everybody has come to see

/** Bends a standing figure: shoulders, elbows, waist and neck. Joints as in build_people.py. */
const POSE = `
  attribute vec4 aAct; // what they do, their own rhythm, tempo, the way they face
  uniform float uTime;
  uniform vec3 uStar;
  void turnZ( inout vec3 v, float a ) { float s = sin( a ), c = cos( a ); v.xy = vec2( v.x * c - v.y * s, v.x * s + v.y * c ); }
  void turnY( inout vec3 v, float a ) { float s = sin( a ), c = cos( a ); v.xz = vec2( v.x * c + v.z * s, v.z * c - v.x * s ); }
  void turnX( inout vec3 v, float a ) { float s = sin( a ), c = cos( a ); v.yz = vec2( v.y * c + v.z * s, v.z * c - v.y * s ); }
  void act( inout vec3 p, inout vec3 n, vec3 at ) {
    vec2 to = uStar.xz - at.xz;
    float gap = length( to );
    float glee = 0.35 + 0.65 * smoothstep( 75.0, 22.0, gap );
    float T = uTime * aAct.z + aAct.y * 6.2831;
    float side = p.x < 0.0 ? -1.0 : 1.0;
    float lead = fract( aAct.y * 7.0 ) < 0.5 ? -1.0 : 1.0;
    float raise = -1.02, swing = 0.12, bend = 0.10, fold = 0.28, lift = 0.0, hop = 0.0;
    int what = int( aAct.x + 0.5 );
    if ( what == ${CLAP} ) {
      raise = -0.94 + 0.22 * glee * fract( aAct.y * 3.0 ); swing = 0.8; bend = 0.0; lift = 0.5 + 0.25 * glee * fract( aAct.y * 5.0 );
      fold = 1.36 + 0.34 * smoothstep( -0.2, 0.9, sin( T * 15.0 ) );
      hop = 0.012 * glee * abs( sin( T * 7.5 ) );
    } else if ( what == ${WAVE} ) {
      if ( side == lead ) { raise = 1.45; swing = 0.3; bend = 0.34 * sin( T * ( 5.0 + 3.0 * glee ) ) + 0.1; fold = 0.0; }
      hop = 0.02 * glee * abs( sin( T * 3.0 ) );
    } else if ( what == ${JUMP} ) {
      float beat = sin( T * 6.0 );
      raise = mix( 0.7, 1.62 + 0.22 * beat, glee ); swing = 0.42; bend = 0.25 - 0.3 * beat; fold = 0.12;
      hop = 0.15 * glee * max( 0.0, beat );
    } else if ( what == ${HOLD} ) {
      raise = 1.05 + 0.06 * sin( T * 4.0 ); swing = 1.02; fold = 0.42; bend = 0.32;
      hop = 0.02 * glee * abs( sin( T * 4.0 ) );
    } else if ( what == ${FILM} && side == lead ) {
      raise = -0.40; swing = 0.62; bend = 0.0; fold = 1.35; lift = 1.0;
    }
    vec3 S = vec3( side * 0.185, 1.40, 0.0 );
    vec3 D = vec3( side * 0.9397, -0.342, 0.0 );
    vec3 q = p - S;
    float t = dot( q, D );
    float arm = smoothstep( -0.07, 0.07, t ) * ( 1.0 - smoothstep( 0.095, 0.15, length( q - D * t ) ) );
    if ( arm > 0.0 ) {
      float fore = smoothstep( 0.22, 0.34, t ) * arm;
      vec3 e = D * 0.28;
      q -= e;
      turnY( q, - side * fold * fore ); turnY( n, - side * fold * fore );
      turnZ( q, side * bend * fore ); turnZ( n, side * bend * fore );
      turnX( q, lift * fore ); turnX( n, lift * fore );
      q += e;
      turnZ( q, side * raise * arm ); turnZ( n, side * raise * arm );
      turnY( q, - side * swing * arm ); turnY( n, - side * swing * arm );
      p = S + q;
      p.y += 0.035 * arm * max( 0.0, raise );
    }
    // Everyone follows the car, first with the eyes and head, then with the shoulders.
    float away = atan( to.x, to.y ) - aAct.w;
    away = clamp( atan( sin( away ), cos( away ) ), -1.35, 1.35 );
    float look = away * ( 0.62 * smoothstep( 1.46, 1.53, p.y ) * ( 1.0 - arm ) + 0.38 * smoothstep( 0.85, 1.25, p.y ) );
    turnY( p, look ); turnY( n, look );
    p.x += 0.018 * sin( T * 1.3 ) * smoothstep( 0.0, 1.5, p.y );
    p.y += hop;
  }`;

const PLACE = `#include <begin_vertex>
  { vec3 un = vec3( 0.0, 1.0, 0.0 ); act( transformed, un, instanceMatrix[ 3 ].xyz ); }`;

const SKINS = ['#6e4630', '#7d5139', '#8a5b40', '#9a6a4b', '#a9785a', '#5d3a28'];
const PAINT = {
  man_shirt: { one: ['#dfe6ee', '#a9c3dd', '#e9dfc8', '#7f98b8', '#c8b6d8', '#b85c4a', '#cfe0cf'], two: ['#2a2c33', '#3a3129', '#4a4d52', '#6d6350'], print: [0, 1, 1, 2, 2] },
  man_tee: { one: ['#c3261d', '#1f55b5', '#f3b321', '#14161a', '#e9e9e4', '#1d7a4a', '#5b2a7a', '#e8641a'], two: ['#26334d', '#39506f', '#1d2026', '#55585d'], print: [0, 0, 0, 2] },
  man_kurta: { one: ['#f0ebdd', '#e7c98f', '#c8472c', '#7f2430', '#dfe8ee', '#d9a441', '#3a6b58'], two: ['#eeeade', '#f4f1e8'], print: [0, 0, 3] },
  woman_sari: { one: ['#f3efe4', '#f3efe4', '#c22a3a', '#e08a1e', '#1f6f5a', '#5a2f7d', '#e6b9c6', '#27508f'], two: ['#b3121d', '#b3121d', '#d7a532', '#7a1530', '#d3542a'], print: [0, 0, 3] },
  woman_kameez: { one: ['#d8456f', '#1d8a8a', '#f0a92b', '#5b3a8f', '#e9e2d2', '#2f7d46', '#c0352b'], two: ['#f0e7d2', '#23304f', '#e0b13c', '#8c1f3a', '#efeef0'], print: [3, 3, 0, 1] },
};

/** Five painted faces, one above the other: colour with cover in alpha, laid over the skin. */
function faces() {
  const N = 256;
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N * 5;
  const g = c.getContext('2d');
  // Millimetres from the middle of the face, and up from the throat, to pixels.
  const X = (mm) => N / 2 + (mm / 170) * N;
  const Y = (z) => N - ((z - 1.472) / 0.232) * N;
  const soft = (x, y, rx, ry, color, a) => {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    r.addColorStop(0, `rgba(${color},${a})`);
    r.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = r;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  const rng = makeRng(5);
  [
    { brow: 5, lip: '96,44,38', stubble: 0.25 },
    { brow: 6, lip: '88,42,36', stubble: 0.34, moustache: '18,14,12' },
    { brow: 5, lip: '96,50,44', stubble: 0.12, moustache: '150,146,140', glasses: true, old: true },
    { brow: 3, lip: '168,28,38', kohl: true, bindi: 7, sindoor: true },
    { brow: 3, lip: '178,62,72', kohl: true, bindi: 3 },
  ].forEach((f, i) => {
    g.save();
    g.translate(0, (4 - i) * N);
    g.beginPath();
    g.rect(0, 0, N, N);
    g.clip();
    // Hollows: eye sockets, sides of the nose, under the lip and the cheekbones.
    for (const s of [-1, 1]) {
      soft(X(s * 30), Y(1.61), 34, 22, '40,18,12', 0.42);
      soft(X(s * 12), Y(1.6), 12, 34, '40,18,12', 0.22);
      soft(X(s * 14), Y(1.566), 12, 9, '40,18,12', 0.4);
      soft(X(s * 48), Y(1.548), 26, 34, '40,18,12', 0.24);
      soft(X(s * 40), Y(1.578), 24, 18, f.kohl ? '200,80,70' : '190,110,80', 0.24);
    }
    soft(X(0), Y(1.522), 24, 7, '40,18,12', 0.4);
    soft(X(0), Y(1.59), 7, 40, '255,220,190', 0.14);
    soft(X(0), Y(1.645), 60, 22, '255,220,190', 0.1);
    if (f.stubble) {
      soft(X(0), Y(1.503), 74, 34, '20,20,24', f.stubble);
      for (const s of [-1, 1]) soft(X(s * 52), Y(1.535), 26, 44, '20,20,24', f.stubble);
    }
    if (f.old) {
      g.strokeStyle = 'rgba(40,18,12,.35)';
      g.lineWidth = 1.6;
      for (const z of [1.636, 1.644]) {
        g.beginPath();
        g.moveTo(X(-28), Y(z));
        g.quadraticCurveTo(X(0), Y(z + 0.003), X(28), Y(z));
        g.stroke();
      }
    }
    for (const s of [-1, 1]) {
      const [x, y] = [X(s * 31), Y(1.6045)];
      g.fillStyle = '#e3d9ce';
      g.beginPath();
      g.ellipse(x, y, 21, 7.6, 0, 0, 7);
      g.fill();
      g.fillStyle = '#1d0f08';
      g.beginPath();
      g.arc(x, y - 0.6, 8, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.85)';
      g.fillRect(x + 1.5, y - 4.4, 2.6, 2.6);
      g.strokeStyle = f.kohl ? '#080505' : '#1c100b';
      g.lineWidth = f.kohl ? 4.6 : 3.2;
      g.beginPath();
      g.moveTo(x - 22, y + 1);
      g.quadraticCurveTo(x, y - 13, x + 22, y + 1);
      g.stroke();
      if (f.kohl) {
        g.lineWidth = 2.4;
        g.beginPath();
        g.moveTo(x - 21, y + 1);
        g.quadraticCurveTo(x, y + 11, x + s * 27, y - 2);
        g.stroke();
      }
      g.strokeStyle = f.old ? 'rgba(120,114,108,.9)' : 'rgba(18,11,8,.92)';
      g.lineWidth = f.brow;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(X(s * 13), Y(1.6215));
      g.quadraticCurveTo(X(s * 32), Y(1.633), X(s * 48), Y(1.6205));
      g.stroke();
      g.fillStyle = 'rgba(28,10,6,.85)';
      g.beginPath();
      g.ellipse(X(s * 6.5), Y(1.5625), 4, 2.6, 0, 0, 7);
      g.fill();
    }
    // An open, shouting smile: lips, teeth, the dark behind them.
    g.fillStyle = `rgba(${f.lip},.95)`;
    g.beginPath();
    g.moveTo(X(-24), Y(1.539));
    g.quadraticCurveTo(X(-8), Y(1.5475), X(0), Y(1.5445));
    g.quadraticCurveTo(X(8), Y(1.5475), X(24), Y(1.539));
    g.quadraticCurveTo(X(0), Y(1.5175), X(-24), Y(1.539));
    g.fill();
    g.fillStyle = '#240a08';
    g.beginPath();
    g.moveTo(X(-19), Y(1.538));
    g.quadraticCurveTo(X(0), Y(1.5425), X(19), Y(1.538));
    g.quadraticCurveTo(X(0), Y(1.5235), X(-19), Y(1.538));
    g.fill();
    g.fillStyle = '#e9e4da';
    g.beginPath();
    g.moveTo(X(-16), Y(1.538));
    g.quadraticCurveTo(X(0), Y(1.5415), X(16), Y(1.538));
    g.quadraticCurveTo(X(0), Y(1.5325), X(-16), Y(1.538));
    g.fill();
    if (f.moustache) {
      g.fillStyle = `rgba(${f.moustache},.95)`;
      g.beginPath();
      g.moveTo(X(0), Y(1.5555));
      g.quadraticCurveTo(X(20), Y(1.557), X(29), Y(1.54));
      g.quadraticCurveTo(X(12), Y(1.5455), X(0), Y(1.547));
      g.quadraticCurveTo(X(-12), Y(1.5455), X(-29), Y(1.54));
      g.quadraticCurveTo(X(-20), Y(1.557), X(0), Y(1.5555));
      g.fill();
    }
    if (f.glasses) {
      g.strokeStyle = '#17120f';
      g.lineWidth = 4;
      for (const s of [-1, 1]) {
        g.strokeRect(X(s * 32) - 27, Y(1.6035) - 15, 54, 31);
        g.beginPath();
        g.moveTo(X(s * 50), Y(1.61));
        g.lineTo(X(s * 80), Y(1.612));
        g.stroke();
      }
      g.fillStyle = '#17120f';
      g.fillRect(X(-14), Y(1.61), X(14) - X(-14), 4);
    }
    if (f.bindi) {
      g.fillStyle = '#b80d18';
      g.beginPath();
      g.arc(X(0), Y(1.632), f.bindi, 0, 7);
      g.fill();
    }
    if (f.sindoor) {
      g.fillStyle = 'rgba(190,14,20,.9)';
      g.fillRect(X(-2.4), Y(1.668), X(2.4) - X(-2.4), 24);
    }
    for (let k = 0; k < 500; k++) {
      g.fillStyle = `rgba(30,14,8,${rng.range(0.02, 0.09)})`;
      g.fillRect(rng() * N, rng() * N, 2, 2);
    }
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const CALLS = ['সাবাশ!', 'জোরে চালাও!', 'এগিয়ে চলো!', 'দারুণ!', 'কলকাতা রাশ', 'আমাদের চ্যাম্পিয়ন'];

/** Hand-lettered placards, two across and three down; a strip of plain cloth colours for flags beneath. */
function placards() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext('2d');
  const rng = makeRng(31);
  const looks = [['#f7f3e6', '#c3161c'], ['#ffd21f', '#1b2a6b'], ['#f7f3e6', '#1b57b0'], ['#c3161c', '#fff6d8'], ['#1b57b0', '#ffffff'], ['#f7f3e6', '#14733a']];
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  CALLS.forEach((text, i) => {
    const [x, y] = [(i % 2) * 512, Math.floor(i / 2) * 256];
    g.fillStyle = looks[i][0];
    g.fillRect(x, y, 512, 256);
    g.strokeStyle = looks[i][1];
    g.lineWidth = 9;
    g.strokeRect(x + 14, y + 14, 484, 228);
    g.save();
    g.translate(x + 256, y + 134);
    g.rotate(rng.range(-0.04, 0.04));
    g.fillStyle = looks[i][1];
    let size = 118;
    do g.font = `700 ${(size -= 4)}px ${BENGALI_FONT}`;
    while (g.measureText(text).width > 440);
    g.fillText(text, 0, 0);
    g.restore();
  });
  ['#ff8a14', '#f7f7f2', '#1b57b0', '#ffd21f', '#c3161c', '#14733a'].forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect(i * 170, 768, 171, 256);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Crowd {
  constructor(scene, kit) {
    this.kit = kit;
    this.people = [];
    this.rng = makeRng(2604);
    this.level = 0; // how loud the nearest group is, 0..1
    this.center = new THREE.Vector3();
    const models = unpack(PEOPLE);
    const face = { value: faces() };
    const dress = (shader) => {
      Object.assign(shader.uniforms, shared, { tFace: face });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${POSE}\nattribute vec4 aOne, aTwo;\nvarying vec4 vOne, vTwo;\nvarying vec3 vRest;\nvarying vec2 vPart;`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 posed = position;\nact( posed, objectNormal, instanceMatrix[ 3 ].xyz );')
        .replace('#include <begin_vertex>', 'vec3 transformed = posed;\nvOne = aOne; vTwo = aTwo; vRest = position; vPart = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tFace, tNoise;\nvarying vec4 vOne, vTwo;\nvarying vec3 vRest;\nvarying vec2 vPart;')
        .replace('#include <color_fragment>', `
          float part = floor( vPart.x );
          vec3 one = vOne.rgb, two = vTwo.rgb;
          vec3 skin = mix( vec3( 0.165, 0.078, 0.042 ), vec3( 0.500, 0.285, 0.175 ), vOne.a );
          vec2 weave = vec2( abs( vRest.x ) > 0.2 ? length( vRest.xy ) : vRest.x + vRest.z * 0.4, vRest.y );
          vec2 grid = fract( weave * 21.0 );
          float print = vTwo.a;
          float mark = print < 0.5 ? 0.0
            : print < 1.5 ? 0.45 * ( step( 0.72, grid.x ) + step( 0.72, grid.y ) )
            : print < 2.5 ? 0.55 * step( 0.78, fract( weave.x * 38.0 ) )
            : 0.75 * ( 1.0 - smoothstep( 0.16, 0.24, length( fract( weave * 17.0 + vec2( 0.5 * step( 0.5, fract( weave.y * 8.5 ) ), 0.0 ) ) - 0.5 ) ) );
          float shine = 0.0;
          if ( part < 0.5 ) diffuseColor.rgb = skin;
          else if ( part < 1.5 ) diffuseColor.rgb = mix( one, mix( two, vec3( 0.9 ), 0.25 ), mark );
          else if ( part < 2.5 ) diffuseColor.rgb = two;
          else if ( part < 3.5 ) { diffuseColor.rgb = mix( vec3( 0.012, 0.010, 0.009 ), vec3( 0.26 ), step( 0.93, vOne.a ) ) * ( 0.8 + 0.5 * fract( sin( dot( floor( vRest.xz * 260.0 ), vec2( 12.9, 78.2 ) ) ) * 43758.5 ) ); shine = 0.45; }
          else if ( part < 4.5 ) diffuseColor.rgb = vec3( 0.045, 0.030, 0.022 );
          else if ( part < 5.5 ) diffuseColor.rgb = mix( two, vec3( 0.62, 0.42, 0.10 ), 0.6 * step( 2.5, vTwo.a ) * step( 0.6, fract( vRest.y * 55.0 ) ) );
          else {
            vec4 paint = texture2D( tFace, vec2( fract( vPart.x ) , ( floor( vPart.y ) + fract( vPart.y ) ) / 5.0 ) );
            diffuseColor.rgb = mix( skin, paint.rgb, paint.a );
          }
          bool flesh = part < 0.5 || part > 5.5;
          if ( ! flesh ) { // creases and wear
            vec4 crease = texture2D( tNoise, vRest.xy * vec2( 1.3, 0.8 ) + vRest.z * 0.7 );
            diffuseColor.rgb *= 0.74 + 0.36 * crease.g + 0.22 * crease.b;
          }
          diffuseColor.rgb *= mix( vec3( 1.0 ), vColor.rgb, 0.92 );
          if ( flesh ) diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.25, 0.92, 0.82 ), 1.0 - vColor.r ); // light bleeds red through thin skin`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = flesh ? 0.52 : 0.92 - shine;');
    };
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    this.material.onBeforeCompile = dress;
    this.depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    this.depth.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uTime: shared.uTime, uStar: shared.uStar });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${POSE}`).replace('#include <begin_vertex>', PLACE);
    };

    const instanced = (geometry, cap, material, extra) => {
      const g = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv', 'color']) if (geometry.attributes[k]) g.setAttribute(k, geometry.attributes[k]);
      g.setIndex(geometry.index);
      for (const k of extra) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.InstancedMesh(g, material, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = m.receiveShadow = true;
      m.count = 0;
      m.name = 'crowd';
      scene.add(m);
      return m;
    };
    this.meshes = {};
    for (const k of KINDS) {
      this.meshes[k] = [['', NEAR_CAP], ['.lod', MID_CAP], ['.far', FAR_CAP]].map(([lod, cap]) => {
        const m = instanced(models[k + lod][0].geometry, cap, this.material, ['aAct', 'aOne', 'aTwo']);
        m.customDepthMaterial = this.depth;
        m.castShadow = lod !== '.far';
        return m;
      });
    }

    // Placards on sticks, small flags, and the telephones of those who film.
    const board = new GeoBuilder();
    board.box(0.86, 0.46, 0.012, '#ffffff', 0, 2.16, 0.36, -0.06);
    board.bar([0, 1.62, 0.375], [0, 1.98, 0.35], 0.014, '#a88a52', 6);
    const flag = new GeoBuilder();
    flag.add(new THREE.PlaneGeometry(0.62, 0.4, 10, 4).translate(0.33, 2.36, 0.36), '#ffffff');
    flag.bar([0, 1.6, 0.375], [0, 2.58, 0.36], 0.009, '#c9b48a', 6);
    // The telephone lies in the right hand of the standing figure, so it follows the arm like any other part of it.
    const phone = new THREE.BoxGeometry(0.008, 0.15, 0.074).rotateZ(-0.349).translate(0.185 + 0.9397 * 0.645, 1.4 - 0.342 * 0.645, 0);
    phone.attributes.uv.array.fill(4.5);
    phone.setAttribute('color', new THREE.BufferAttribute(new Float32Array(72).fill(1), 3));
    this.phone = instanced(phone, 40, this.material, ['aAct', 'aOne', 'aTwo']);
    this.phone.customDepthMaterial = this.depth;
    this.propMaterial = new THREE.MeshStandardMaterial({ map: placards(), vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
    const prop = (shader) => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aAct, aTile;\nuniform float uTime;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = color.r > 0.98 ? aTile.xy + uv * aTile.zw : vec2( 0.25, 0.1 );\n#endif')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float T = uTime * aAct.z + aAct.y * 6.2831;
          transformed.y += 0.05 * sin( T * 4.0 );
          float flap = aAct.x > 0.5 ? max( 0.0, transformed.x ) : 0.0;
          transformed.z += flap * 0.22 * sin( uTime * 11.0 - transformed.x * 9.0 + aAct.y * 9.0 );
          float lean = 0.10 * sin( T * 2.0 );
          transformed.x += ( transformed.y - 1.5 ) * lean;`);
    };
    this.propMaterial.onBeforeCompile = prop;
    this.props = {
      board: instanced(board.build(), 40, this.propMaterial, ['aAct', 'aTile']),
      flag: instanced(flag.build(), 40, this.propMaterial, ['aAct', 'aTile']),
    };
    this.dummy = new THREE.Object3D();
    this.last = new THREE.Vector3(1e9, 0, 0);
    this.reach = 150;
    this.near = 26;
    this.share = 1;
  }

  /** One person at a world position, facing yaw. */
  add(x, y, z, yaw, s, { act = null, kind = null, scale = null } = {}) {
    const { rng } = this;
    kind ??= rng.pick(['man_shirt', 'man_shirt', 'man_tee', 'man_tee', 'man_kurta', 'woman_sari', 'woman_sari', 'woman_kameez', 'woman_kameez']);
    act ??= rng.pick([CLAP, CLAP, CLAP, WAVE, WAVE, JUMP, JUMP, HOLD, HOLD, FILM]);
    if (kind === 'woman_sari' && act === JUMP) act = WAVE;
    const p = PAINT[kind];
    const n = rng.int(0, p.one.length - 1);
    const child = scale === null && kind !== 'woman_sari' && kind !== 'man_kurta' && rng() < 0.12;
    const m = new THREE.Matrix4();
    const size = scale ?? (child ? rng.range(0.68, 0.82) : rng.range(0.93, 1.06) * (kind.startsWith('woman') ? 0.94 : 1));
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, yaw, 0);
    this.dummy.scale.set(size * rng.range(0.96, 1.08), size, size * rng.range(0.97, 1.1));
    this.dummy.updateMatrix();
    m.copy(this.dummy.matrix);
    this.people.push({
      m, x, y, z, s, kind, order: rng(),
      act: [act, act === FILM ? 0.08 + 0.05 * rng() : rng(), rng.range(0.85, 1.2), yaw], // a filming arm is always the right
      one: [...new THREE.Color(p.one[n]).multiplyScalar(rng.range(0.72, 1.08)).toArray(), rng()],
      two: [...new THREE.Color(kind === 'woman_sari' ? p.two[n % p.two.length] : rng.pick(p.two)).toArray(), rng.pick(p.print)],
      prop: act !== HOLD ? null : rng() < 0.55 ? 'board' : 'flag',
      tile: rng.int(0, 5),
    });
  }

  /** A row of people two or three deep on the footpath, behind the fence, from s0 to s1. home: beside the way back. */
  line(s0, s1, rows = 2, fill = 0.85, home = false) {
    const { kit, rng } = this;
    const { P, O, half } = kit.track;
    const path = home ? O : P;
    const open = home ? kit.openR : kit.openL;
    const out = home ? 1 : -1;
    for (let r = 0; r < rows; r++) {
      for (let s = s0 + r * 0.3; s < s1; s += rng.range(0.6, 0.86)) {
        if (rng() > fill) continue;
        const i = P.indexAt(s);
        if (P.y[i] > 0.12 || open(i) || open(Math.min(P.n - 1, i + 1))) continue;
        const p = path.at(home ? O.s[i] + s - P.s[i] : s, out * (half + 2.35 + r * 0.8 + rng.range(0, 0.25)));
        if (kit.isBlocked(p.x, p.z, 0.35)) continue;
        this.add(p.x, 0.2, p.z, p.heading + (out * Math.PI) / 2 + rng.range(-0.3, 0.3), s);
        kit.block(p.x, p.z, 0.3);
      }
    }
  }

  /** Customers of a tea stall: some lean at the counter, others have walked up to the fence. */
  atStall({ x, z, heading, side }) {
    const { rng } = this;
    const f = side === 0 ? -Math.PI / 2 : Math.PI / 2;
    const yaw = heading + f;
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    const s = this.kit.track.P.project(x, z).s;
    this.add(x - fx * 0.35, 0.2, z - fz * 0.35, yaw, s, { act: STAND, kind: rng.pick(['man_shirt', 'man_kurta']) });
    for (let k = rng.int(2, 4); k > 0; k--) {
      const a = rng.range(-1.7, 1.7);
      const d = rng.range(1.2, 1.5);
      this.add(x + fx * d + fz * a, 0.2, z + fz * d - fx * a, yaw + rng.range(-0.4, 0.4), s, { act: rng.pick([STAND, STAND, WAVE, FILM, CLAP]) });
    }
  }

  setQuality(q) {
    this.reach = q.crowd[1];
    this.near = q.crowd[0];
    this.share = q.crowd[2];
    this.last.set(1e9, 0, 0);
  }

  /** Decides who is drawn, and how finely. star: the player's car. */
  update(camera, star) {
    shared.uStar.value.set(star.x, star.y, star.z);
    const eye = camera.position;
    if (eye.distanceToSquared(this.last) > 4) {
      this.last.copy(eye);
      for (const k of KINDS) for (const m of this.meshes[k]) m.count = 0;
      this.props.board.count = this.props.flag.count = this.phone.count = 0;
      const seen = [];
      for (const p of this.people) {
        const d = Math.hypot(p.x - eye.x, p.z - eye.z);
        if (d < this.reach && p.order < this.share) seen.push([d, p]);
      }
      seen.sort((a, b) => a[0] - b[0]);
      for (const [d, p] of seen) {
        const [fine, mid, far] = this.meshes[p.kind];
        const m = d < this.near && fine.count < NEAR_CAP ? fine : d < 12 + this.near * 1.4 && mid.count < MID_CAP ? mid : far;
        if (m === far && far.count >= FAR_CAP) continue;
        this.#put(m, p, { aAct: p.act, aOne: p.one, aTwo: p.two });
        if (p.act[0] === FILM && this.phone.count < 40) this.#put(this.phone, p, { aAct: p.act, aOne: p.one, aTwo: p.two });
        const prop = p.prop && this.props[p.prop];
        if (!prop || prop.count >= 40) continue;
        const t = p.tile;
        this.#put(prop, p, {
          aAct: [p.prop === 'flag' ? 1 : 0, p.act[1], p.act[2], 0],
          aTile: p.prop === 'flag' ? [(t * 170 + 20) / 1024, 0.03, 0.1, 0.18] : [(t % 2) / 2, 1 - (Math.floor(t / 2) + 1) / 4, 0.5, 0.25],
        });
      }
      for (const m of [...Object.values(this.meshes).flat(), ...Object.values(this.props), this.phone]) {
        m.instanceMatrix.needsUpdate = true;
        for (const a of Object.values(m.geometry.attributes)) if (a.isInstancedBufferAttribute) a.needsUpdate = true;
      }
    }
    // How much of the crowd the driver can hear, and where it stands.
    let sum = 0;
    this.center.set(0, 0, 0);
    for (const p of this.people) {
      if (Math.abs(p.s - star.s) > 120 || p.act[0] === STAND) continue;
      const w = 1 / (1 + ((p.x - star.x) ** 2 + (p.z - star.z) ** 2) / 420);
      sum += w;
      this.center.x += p.x * w;
      this.center.y += (p.y + 1.9) * w;
      this.center.z += p.z * w;
    }
    if (sum > 0) this.center.divideScalar(sum);
    this.level = Math.min(1, sum / 9);
  }

  #put(mesh, p, values) {
    const i = mesh.count++;
    mesh.setMatrixAt(i, p.m);
    for (const [k, v] of Object.entries(values)) mesh.geometry.attributes[k].setXYZW(i, ...v);
  }
}

export { CLAP, WAVE, JUMP, HOLD, FILM, STAND };
