// What the people of the game are made of: the bodies from Blender (tools/blender/build_people.py), what they wear, how
// cloth, skin and faces are coloured, and how a body bends. Those who stand or walk are bent in the vertex shader
// (POSE, used by crowd.js); those who ride, drive or travel are seated once and for all by seat().

import * as THREE from 'three';
import * as PEOPLE from './people.data.js';
import { FACES, STATES, faceSheet } from './faces.js';
import { unpack } from './models.js';
import { shared } from './shading.js';

export const CLAP = 0, WAVE = 1, JUMP = 2, HOLD = 3, FILM = 4, STAND = 5, WALK = 6, TALK = 7, SIT = 8, PHONE = 9, WARM = 10, CARRY = 11;

shared.uStar = { value: new THREE.Vector3() }; // the car everybody has come to see

let bodies = null;
/** Geometry of one kind of person. lod: '', '.lod' or '.far'. */
export const body = (kind, lod = '') => {
  if (!bodies) for (const [{ geometry }] of Object.values((bodies = unpack(PEOPLE)))) sleeved(geometry);
  return bodies[kind + lod][0].geometry;
};

/** Takes away the arm inside the sleeve, which would come through the cloth at a bent elbow. */
function sleeved(g) {
  const { position: P, uv } = g.attributes;
  const along = (i) => {
    const x = Math.abs(P.getX(i)) - 0.185;
    const y = P.getY(i) - 1.4;
    const t = x * 0.9397 - y * 0.342;
    return Math.hypot(x - t * 0.9397, y + t * 0.342, P.getZ(i)) < 0.12 ? t : -1;
  };
  const part = (i) => Math.floor(uv.getX(i));
  const end = [0, 0]; // of the left and the right sleeve
  for (let i = 0; i < P.count; i++) if ([1, 2, 8].includes(part(i))) {
    const k = P.getX(i) < 0 ? 1 : 0;
    end[k] = Math.max(end[k], along(i));
  }
  // What lies inside is drawn down to the cuff; the triangles that shrink to nothing by it are left out.
  const slid = new Set();
  for (let i = 0; i < P.count; i++) {
    const s = P.getX(i) < 0 ? 1 : 0;
    const to = end[s] - 0.05;
    const t = along(i);
    if (part(i) || Math.abs(P.getX(i)) < 0.1 || t === -1 || t >= to) continue;
    P.setX(i, P.getX(i) + (s ? -1 : 1) * (to - t) * 0.9397);
    P.setY(i, P.getY(i) - (to - t) * 0.342);
    slid.add(i);
  }
  const keep = [];
  for (let k = 0; k < g.index.count; k += 3) {
    const tri = [0, 1, 2].map((e) => g.index.getX(k + e));
    if (!tri.every((i) => slid.has(i))) keep.push(...tri);
  }
  g.setIndex(keep);
}

/** Metres walked in one full stride, left and right. */
export const STRIDE = 1.36;

/**
 * Bends a standing figure: shoulders, elbows, waist, neck, hips and knees. Joints as in build_people.py.
 * aAct: what they do (with .4 added for those in a long skirt), their own rhythm, tempo, the way they face.
 * The tempo of a walker is the angle of the stride gained per second; of a sitter it is the height of the seat.
 */
export const POSE = `
  attribute vec4 aAct;
  uniform float uTime;
  uniform vec3 uStar;
  void turnZ( inout vec3 v, float a ) { float s = sin( a ), c = cos( a ); v.xy = vec2( v.x * c - v.y * s, v.x * s + v.y * c ); }
  void turnY( inout vec3 v, float a ) { float s = sin( a ), c = cos( a ); v.xz = vec2( v.x * c + v.z * s, v.z * c - v.x * s ); }
  void turnX( inout vec3 v, float a ) { float s = sin( a ), c = cos( a ); v.yz = vec2( v.y * c + v.z * s, v.z * c - v.y * s ); }
  void act( inout vec3 p, inout vec3 n, vec3 at, float size ) {
    vec2 to = uStar.xz - at.xz;
    float gap = length( to );
    float glee = 0.35 + 0.65 * smoothstep( 75.0, 22.0, gap );
    int what = int( aAct.x + 0.1 );
    float skirt = step( 0.3, fract( aAct.x ) );
    float T = uTime * ( what == ${SIT} ? 1.0 : aAct.z ) + aAct.y * 6.2831;
    float side = p.x < 0.0 ? -1.0 : 1.0;
    float lead = fract( aAct.y * 7.0 ) < 0.5 ? -1.0 : 1.0;
    float raise = -1.10, swing = 0.12, bend = 0.06, fold = 0.28, lift = 0.0, hop = 0.0, pump = 0.0, lean = 0.0;
    float thighL = 0.0, thighR = 0.0, kneeL = 0.0, kneeR = 0.0;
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
      // Knees give before the leap and trail in the air.
      thighL = thighR = 0.34 * glee * max( 0.0, - beat ) + 0.10 * glee * max( 0.0, beat );
      kneeL = 2.0 * thighL; kneeR = kneeL + 0.5 * glee * max( 0.0, beat );
    } else if ( what == ${HOLD} ) {
      raise = 1.05 + 0.06 * sin( T * 4.0 ); swing = 1.02; fold = 0.42; bend = 0.32;
      hop = 0.02 * glee * abs( sin( T * 4.0 ) );
    } else if ( what == ${FILM} && side == lead ) {
      raise = -0.40; swing = 0.62; bend = 0.0; fold = 1.35; lift = 1.0;
    } else if ( what == ${WALK} || what == ${CARRY} ) {
      float A = mix( 0.42, 0.25, skirt );
      thighL = A * sin( T ) + 0.03; thighR = - A * sin( T ) + 0.03;
      kneeL = 0.10 + 2.1 * A * max( 0.0, cos( T ) ); kneeR = 0.10 + 2.1 * A * max( 0.0, - cos( T ) );
      hop = - 0.80 * ( 1.0 - cos( A * sin( T ) ) );
      pump = - side * ( what == ${CARRY} ? 0.12 : 0.44 ) * sin( T );
      raise = -1.13; swing = 0.05; fold = 0.30 + 0.25 * max( 0.0, pump ); lean = 0.035;
      if ( what == ${CARRY} && side == lead ) { raise = -1.12; fold = 0.05; }
    } else if ( what == ${TALK} ) {
      float say = smoothstep( -0.2, 0.7, sin( T * 0.5 ) );
      if ( side == lead ) { raise = -0.98; fold = 0.45 + say * ( 0.95 + 0.30 * sin( T * 3.1 ) ); lift = say * ( 0.45 + 0.35 * sin( T * 2.3 + 1.0 ) ); swing = 0.2 + 0.12 * say * sin( T * 2.7 ); }
      else { raise = -1.0; fold = 0.35 + 0.35 * say; }
    } else if ( what == ${SIT} ) {
      raise = -0.98; swing = 0.30; fold = 1.02; lift = -0.12; lean = 0.05 + 0.03 * sin( T * 0.7 );
      if ( lead > 0.0 && fract( aAct.y * 13.0 ) < 0.5 && side > 0.0 ) { fold = 1.5; lift = 0.5 + 0.12 * sin( T * 1.3 ); }
      float hang = clamp( ( aAct.z - 0.45 ) / 0.42, -0.6, 0.9 );
      thighL = thighR = acos( hang ); kneeL = kneeR = thighL;
      hop = aAct.z + 0.03 - 0.90;
    } else if ( what == ${PHONE} && side == lead ) {
      raise = -0.86; swing = 0.55; fold = 1.15; lift = 1.75; bend = 0.45;
    } else if ( what == ${WARM} ) { // hands held together against the cold
      raise = -0.98; swing = 0.62; fold = 1.46 + 0.05 * sin( T * 5.0 ); lift = 0.35; hop = 0.004 * sin( T * 5.0 );
    }
    if ( p.y > 1.46 && abs( p.x ) < 0.13 ) { // the head of a child is large for its body
      float big = 1.0 + 0.9 * clamp( 0.88 - size, 0.0, 0.3 );
      p = vec3( p.x * big, 1.46 + ( p.y - 1.46 ) * big, p.z * big );
    }
    vec3 S = vec3( side * 0.185, 1.40, 0.0 );
    vec3 D = vec3( side * 0.9397, -0.342, 0.0 );
    vec3 q = p - S;
    float t = dot( q, D );
    float arm = smoothstep( -0.07, 0.07, t ) * ( 1.0 - smoothstep( 0.095, 0.15, length( q - D * t ) ) );
    float up = p.y;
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
      turnX( q, pump * arm ); turnX( n, pump * arm );
      p = S + q;
      p.y += arm * ( 0.035 * max( 0.0, raise ) - 0.020 * clamp( - raise, 0.0, 1.0 ) );
      p.x -= side * 0.034 * arm * clamp( - raise, 0.0, 1.0 ); // a hanging arm lies against the ribs
      float slope = 1.455 - 0.62 * max( 0.0, abs( p.x ) - 0.10 );
      p.y = min( p.y, mix( p.y, slope, 0.8 * smoothstep( -0.3, -0.8, raise ) ) );
    } else if ( up < 1.0 && abs( thighL ) + abs( thighR ) + kneeL + kneeR > 0.0 ) {
      // A skirt goes from one leg to the other without a break.
      float left = 0.5 + 0.5 * clamp( p.x / mix( 0.03, 0.13, skirt ), -1.0, 1.0 );
      float hip = mix( thighR, thighL, left ) * ( 1.0 - smoothstep( 0.80, 0.985, up ) );
      float shin = - mix( kneeR, kneeL, left ) * ( 1.0 - smoothstep( 0.40, 0.56, up ) );
      p.y -= 0.48; turnX( p, shin ); turnX( n, shin ); p.y += 0.48;
      p.y -= 0.90; turnX( p, hip ); turnX( n, hip ); p.y += 0.90;
    }
    float upper = max( arm, smoothstep( 0.85, 1.25, up ) );
    // The chest rises and falls.
    p.z *= 1.0 + 0.014 * sin( T * 1.7 + 2.0 ) * ( 1.0 - arm ) * smoothstep( 1.05, 1.2, up ) * ( 1.0 - smoothstep( 1.32, 1.44, up ) );
    p.y -= 0.95; turnX( p, - lean * upper ); turnX( n, - lean * upper ); p.y += 0.95;
    // Everyone follows the car, first with the eyes and head, then with the shoulders. Those with business of their own only glance at it.
    float away = atan( to.x, to.y ) - aAct.w;
    away = clamp( atan( sin( away ), cos( away ) ), -1.35, 1.35 );
    if ( what > ${STAND} ) away *= 0.75 * smoothstep( 46.0, 16.0, gap ) * step( 0.35, fract( aAct.y * 5.0 ) );
    else if ( what == ${STAND} ) away *= smoothstep( 70.0, 30.0, gap );
    away += 0.16 * sin( T * 0.43 ) * step( float( ${STAND} ) - 0.5, float( what ) );
    float neck = smoothstep( 1.46, 1.53, up ) * ( 1.0 - arm );
    float look = away * ( 0.62 * neck + ( what == ${WALK} || what == ${CARRY} || what == ${SIT} ? 0.0 : 0.38 ) * smoothstep( 0.85, 1.25, up ) );
    if ( neck > 0.0 && what == ${TALK} ) { p.y -= 1.47; turnX( p, 0.07 * sin( T * 2.1 ) * neck ); p.y += 1.47; }
    turnY( p, look ); turnY( n, look );
    if ( what == ${WALK} || what == ${CARRY} ) { float twist = 0.10 * sin( T ) * ( smoothstep( 1.0, 1.4, up ) - 0.5 ) * ( 1.0 - neck ); turnY( p, twist ); turnY( n, twist ); }
    else if ( what != ${SIT} ) p.x += 0.018 * sin( T * 1.3 ) * smoothstep( 0.0, 1.5, up );
    p.y += hop;
  }
  /** Which state the eyes and the mouth are in: see faces.js. */
  vec2 mood( float what, float own ) {
    float open = 0.0;
    float wink = step( 0.966, fract( uTime * ( 0.21 + 0.11 * fract( own * 17.0 ) ) + own * 9.0 ) );
    if ( what < ${STAND}.0 && what != ${FILM}.0 ) open = 1.0;
    else if ( what > ${TALK}.0 - 0.2 && what < ${TALK}.0 + 0.8 || what > ${PHONE}.0 - 0.2 && what < ${PHONE}.0 + 0.8 ) {
      float say = sin( uTime * 9.0 + own * 40.0 ) + sin( uTime * 13.7 + own * 21.0 );
      open = say > 0.25 && sin( uTime * 0.5 + own * 6.2831 ) > -0.2 ? 2.0 : 0.0;
    }
    return vec2( wink > 0.5 ? 2.0 : 0.0, open );
  }`;

/** What a fragment of a person looks like. */
const CLOTH_HEAD = `
  uniform sampler2D tFace, tNoise;
  varying vec4 vOne, vTwo;
  varying vec3 vRest;
  varying vec2 vPart, vMood;`;
const CLOTH = `
  float part = floor( vPart.x );
  vec3 one = vOne.rgb, two = vTwo.rgb;
  float row = floor( vTwo.a / 10.0 + 0.01 );
  float print = floor( vTwo.a - row * 10.0 + 0.5 );
  float grey = row == 2.0 || row == 6.0 || row == 9.0 ? 1.0 : 0.0;
  vec3 skin = mix( vec3( 0.165, 0.078, 0.042 ), vec3( 0.500, 0.285, 0.175 ), vOne.a );
  vec2 weave = vec2( abs( vRest.x ) > 0.2 ? length( vRest.xy ) : vRest.x + vRest.z * 0.4, vRest.y );
  vec2 grid = fract( weave * 21.0 );
  float mark = print < 0.5 ? 0.0
    : print < 1.5 ? 0.45 * ( step( 0.72, grid.x ) + step( 0.72, grid.y ) )
    : print < 2.5 ? 0.55 * step( 0.78, fract( weave.x * 38.0 ) )
    : print < 3.5 ? 0.75 * ( 1.0 - smoothstep( 0.16, 0.24, length( fract( weave * 17.0 + vec2( 0.5 * step( 0.5, fract( weave.y * 8.5 ) ), 0.0 ) ) - 0.5 ) ) ) : 0.0;
  float shine = 0.0;
  if ( part < 0.5 ) diffuseColor.rgb = skin;
  else if ( part < 1.5 ) diffuseColor.rgb = mix( one, mix( two, vec3( 0.9 ), 0.25 ), mark );
  else if ( part < 2.5 ) diffuseColor.rgb = two;
  else if ( part < 3.5 ) {
    diffuseColor.rgb = mix( vec3( 0.012, 0.010, 0.009 ), vec3( 0.27 ), grey ) * ( 0.8 + 0.5 * fract( sin( dot( floor( vRest.xz * 260.0 ), vec2( 12.9, 78.2 ) ) ) * 43758.5 ) );
    if ( print > 3.5 ) diffuseColor.rgb = mix( skin, vec3( 0.03 ), 0.42 ); // a shaved head
    else shine = 0.45;
  }
  else if ( part < 4.5 ) diffuseColor.rgb = vec3( 0.045, 0.030, 0.022 );
  else if ( part < 5.5 ) diffuseColor.rgb = mix( two, vec3( 0.62, 0.42, 0.10 ), 0.6 * step( 2.5, print ) * step( 0.6, fract( vRest.y * 55.0 ) ) );
  else if ( part < 6.5 ) {
    vec2 at = vec2( vPart.x - 6.0, vPart.y );
    vec2 cell = vec2( 1.0 / ${STATES}.0, 1.0 / ${FACES}.0 );
    vec2 uvF = ( at + vec2( at.y > 0.44 ? vMood.x : vMood.y, row ) ) * cell;
    vec4 paint = textureGrad( tFace, uvF, dFdx( at ) * cell, dFdy( at ) * cell );
    diffuseColor.rgb = mix( skin, paint.rgb, paint.a );
  }
  else if ( part < 7.5 ) { // knitted wool, in a colour of its own
    float hue = fract( one.r * 7.3 + two.b * 5.1 + vOne.a * 3.7 );
    diffuseColor.rgb = ( 0.035 + 0.17 * pow( 0.5 + 0.5 * cos( 6.2831 * ( hue + vec3( 0.0, 0.33, 0.67 ) ) ), vec3( 1.6 ) ) ) * ( 0.82 + 0.25 * step( 0.5, fract( vRest.y * 90.0 ) ) );
  }
  else if ( part < 8.5 ) diffuseColor.rgb = print > 3.5 ? vec3( 0.62, 0.27, 0.025 ) : vec3( 0.70, 0.69, 0.65 );
  else if ( part < 9.5 ) { // Dhaka cloth: rows of lozenges in red, black and white
    vec2 d = vec2( atan( vRest.x, - vRest.z ) * 5.0, ( vRest.y - 1.64 ) * 62.0 );
    float f = abs( fract( d.x ) - 0.5 ) + abs( fract( d.y ) - 0.5 );
    diffuseColor.rgb = f < 0.22 ? vec3( 0.72 ) : f < 0.42 ? vec3( 0.42, 0.035, 0.03 ) : mod( floor( d.y ), 2.0 ) < 0.5 ? vec3( 0.03 ) : vec3( 0.34, 0.16, 0.05 );
  }
  else if ( part < 10.5 ) { // striped apron
    float k = floor( vRest.y * 42.0 );
    float h = fract( sin( k * 12.9 ) * 437.5 );
    diffuseColor.rgb = 0.75 * ( h < 0.2 ? vec3( 0.42, 0.03, 0.05 ) : h < 0.4 ? vec3( 0.03, 0.20, 0.26 ) : h < 0.55 ? vec3( 0.55, 0.30, 0.03 ) : h < 0.7 ? vec3( 0.05, 0.22, 0.07 ) : h < 0.85 ? vec3( 0.40, 0.08, 0.24 ) : vec3( 0.6, 0.56, 0.48 ) );
  }
  else if ( part < 11.5 ) { diffuseColor.rgb = one; shine = 0.62; } // helmet
  else { diffuseColor.rgb = vec3( 0.012, 0.016, 0.02 ); shine = 0.82; } // its visor
  bool flesh = part < 0.5 || part > 5.5 && part < 6.5;
  if ( ! flesh && part < 10.5 ) { // creases and wear
    vec4 crease = texture2D( tNoise, vRest.xy * vec2( 1.3, 0.8 ) + vRest.z * 0.7 );
    diffuseColor.rgb *= 0.74 + 0.36 * crease.g + 0.22 * crease.b;
  }
  diffuseColor.rgb *= mix( vec3( 1.0 ), vColor.rgb, 0.92 );
  if ( flesh ) diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.25, 0.92, 0.82 ), 1.0 - vColor.r ); // light bleeds red through thin skin`;

/** Gives a shader the cloth, skin and faces. */
export function clothe(shader) {
  Object.assign(shader.uniforms, shared, { tFace: { value: faceSheet() } });
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${CLOTH_HEAD}`)
    .replace('#include <color_fragment>', CLOTH)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = flesh ? 0.52 : 0.92 - shine;');
}

// ------------------------------------------------------------------ what they wear

const c = (list) => list.map((h) => new THREE.Color(h));
const KINDS = {
  man_shirt: { faces: [0, 1, 1, 3, 4], one: ['#dfe6ee', '#a9c3dd', '#e9dfc8', '#7f98b8', '#c8b6d8', '#b85c4a', '#cfe0cf'], two: ['#2a2c33', '#3a3129', '#4a4d52', '#6d6350'], print: [0, 1, 1, 2, 2] },
  man_tee: { faces: [0, 3, 3, 4], one: ['#c3261d', '#1f55b5', '#f3b321', '#14161a', '#e9e9e4', '#1d7a4a', '#5b2a7a', '#e8641a'], two: ['#26334d', '#39506f', '#1d2026', '#55585d'], print: [0, 0, 0, 2] },
  man_kurta: { faces: [2, 2, 1, 4], one: ['#f0ebdd', '#e7c98f', '#c8472c', '#7f2430', '#dfe8ee', '#d9a441', '#3a6b58'], two: ['#eeeade', '#f4f1e8'], print: [0, 0, 3] },
  woman_sari: { faces: [7, 7, 8, 9], skirt: true, one: ['#f3efe4', '#f3efe4', '#c22a3a', '#e08a1e', '#1f6f5a', '#5a2f7d', '#e6b9c6', '#27508f'], two: ['#b3121d', '#b3121d', '#d7a532', '#7a1530', '#d3542a'], match: true, print: [0, 0, 3] },
  woman_kameez: { faces: [8, 8, 7, 9], one: ['#d8456f', '#1d8a8a', '#f0a92b', '#5b3a8f', '#e9e2d2', '#2f7d46', '#c0352b'], two: ['#f0e7d2', '#23304f', '#e0b13c', '#8c1f3a', '#efeef0'], print: [3, 3, 0, 1] },
  man_jacket: { faces: [5, 5, 5, 3, 0], pale: 0.3, one: ['#1c2735', '#7a1d1a', '#2f4a34', '#16171a', '#b8621c', '#24548c', '#54585c', '#8a7a52'], two: ['#26334d', '#39506f', '#1d2026', '#4a4438'], print: [0] },
  man_topi: { faces: [6, 6, 2], pale: 0.25, one: ['#4a4238', '#33383e', '#6a5a44', '#2a3040', '#5a5a56', '#4f3a2c'], two: ['#3a3a38', '#2a2c33', '#5a5346'], print: [0, 0, 1] },
  woman_chuba: { faces: [10, 10, 9], skirt: true, pale: 0.35, one: ['#3a2348', '#1c3a4a', '#5a1f2c', '#24402f', '#2b2b33', '#4a3322'], two: ['#e6a8b8', '#d9463c', '#e9dfc8', '#58a0b0', '#e0b13c'], print: [0, 0, 3] },
  woman_coat: { faces: [11, 11, 10, 8], pale: 0.35, one: ['#8c1f3a', '#c9b79a', '#2b3548', '#b5476a', '#3f5f58', '#1b1c20', '#d8a53a'], two: ['#26334d', '#1d2026', '#3a4a66'], print: [0] },
  monk: { faces: [5], skirt: true, pale: 0.25, one: ['#5e1420', '#6a1a22', '#551018'], two: ['#5e1420'], print: [4] },
};
for (const k of Object.values(KINDS)) Object.assign(k, { one: c(k.one), two: c(k.two) });

export const inSkirt = (kind) => !!KINDS[kind].skirt;

/** Who is about: the plains in cotton, the hills in wool. */
export const POOLS = {
  plains: ['man_shirt', 'man_shirt', 'man_tee', 'man_tee', 'man_kurta', 'woman_sari', 'woman_sari', 'woman_kameez', 'woman_kameez'],
  hills: ['man_jacket', 'man_jacket', 'man_jacket', 'man_jacket', 'man_topi', 'man_topi', 'woman_chuba', 'woman_chuba', 'woman_coat', 'woman_coat', 'woman_coat', 'woman_kameez', 'man_shirt', 'monk'],
};

/** Clothes, complexion and face for one person: the values of aOne and aTwo. */
export function outfit(kind, rng, young = false) {
  const p = KINDS[kind];
  const n = rng.int(0, p.one.length - 1);
  const pale = p.pale || 0;
  const one = p.one[n].clone().multiplyScalar(rng.range(0.72, 1.08));
  const two = (p.match ? p.two[n % p.two.length] : rng.pick(p.two)).clone();
  // Cloth that has been worn and washed.
  const worn = (q) => q.lerp(new THREE.Color().setScalar(q.r * 0.3 + q.g * 0.59 + q.b * 0.11), rng.range(0.12, 0.4));
  worn(one);
  worn(two);
  const face = young ? (kind.startsWith('woman') ? (p.pale ? 11 : 8) : p.pale ? 5 : 3) : rng.pick(p.faces);
  return { one: [...one.toArray(), pale + (1 - pale) * rng()], two: [...two.toArray(), rng.pick(p.print) + 10 * face] };
}

// ------------------------------------------------------------------ those who sit in and on things

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = THREE.MathUtils.smoothstep;
const REST = [V(0.9397, -0.342, 0), V(-0.9397, -0.342, 0)]; // the way the arms point in Blender, left and right
const DOWN = V(0, -1, 0);

/** Middle joint of a limb from a to b, its two parts l0 and l1 long, bulging towards the hint. */
function joint(a, b, l0, l1, hint) {
  const line = b.clone().sub(a);
  const d = Math.min(line.length(), (l0 + l1) * 0.995);
  line.normalize();
  const along = (l0 * l0 - l1 * l1 + d * d) / (2 * d);
  const out = hint.clone().addScaledVector(line, -hint.dot(line)).normalize();
  return a.clone().addScaledVector(line, along).addScaledVector(out, Math.sqrt(Math.max(0, l0 * l0 - along * along)));
}

/** Half a shell for the head, and a dark visor pushed close to it. */
function helmet() {
  const shell = new THREE.SphereGeometry(0.133, 20, 12, 0, 6.2832, 0, 1.95).toNonIndexed();
  const { position } = shell.attributes;
  const keep = [];
  for (let i = 0; i < position.count; i += 3) {
    let front = 0;
    for (let k = i; k < i + 3; k++) if (position.getZ(k) > 0.055 && position.getY(k) < 0.035) front++;
    if (front < 3) keep.push(i, i + 1, i + 2);
  }
  shell.setIndex(keep);
  const visor = new THREE.SphereGeometry(0.137, 14, 5, 0.42, 2.3, 1.18, 0.42);
  return [[shell, 11], [visor, 12]].map(([g, part]) => {
    g.scale(0.94, 1.04, 1.1).translate(0, 1.622, -0.004);
    const n = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(part + 0.5), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    return g;
  });
}

/**
 * One seated person as a list of triangles in the metres of what carries them.
 *   at: where they sit, [x, height of the seat, z]; yaw: which way they face, 0 is forwards
 *   hands, feet: [left, right], from the point on the seat; left is +x
 *   lean: forwards, in radians; look: how far the head is turned; upper: nothing below the waist is seen
 */
export function seat({ kind, wear, at, yaw = 0, lod = '.lod', hands, feet, lean = 0, look = 0, nod = 0, size = 1, shell = null, upper = false, shade = 1, own = 0 }) {
  const ROOT = 0.93; // what touches the seat, in the standing figure
  const hands0 = hands || [[0.13, 0.12, 0.3], [-0.13, 0.12, 0.3]];
  const feet0 = feet || [[0.11, -0.42, 0.42], [-0.11, -0.42, 0.42]];
  const tilt = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), lean);
  const hip = V(0, 0.95, 0);
  const leaned = (p) => p.clone().sub(hip).applyQuaternion(tilt).add(hip);
  const local = ([x, y, z]) => V(x / size, y / size + ROOT, z / size);
  const arms = [1, -1].map((s, i) => {
    const S0 = V(s * 0.185, 1.4, 0);
    const S = leaned(S0);
    const H = local(hands0[i]);
    const E = joint(S, H, 0.28, 0.33, V(s * 0.8, -0.9, -0.5));
    return { S0, S, E, up: new THREE.Quaternion().setFromUnitVectors(REST[i], E.clone().sub(S).normalize()), low: new THREE.Quaternion().setFromUnitVectors(REST[i], H.clone().sub(E).normalize()), D: REST[i] };
  });
  const legs = [1, -1].map((s, i) => {
    const H = V(s * 0.09, 0.9, 0);
    const A = local(feet0[i]).add(V(0, 0.07, 0));
    const K = joint(H, A, 0.42, 0.41, V(s * 0.25, 0.7, 1));
    return { H, K, A, up: new THREE.Quaternion().setFromUnitVectors(DOWN, K.clone().sub(H).normalize()), low: new THREE.Quaternion().setFromUnitVectors(DOWN, A.clone().sub(K).normalize()) };
  });
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(nod - lean * 0.75, look, 0, 'YXZ'));
  const neck = V(0, 1.47, 0.01);
  const root = new THREE.Matrix4().compose(V(at[0], at[1], at[2]), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), V(size, size, size)).multiply(new THREE.Matrix4().makeTranslation(0, -ROOT, 0));
  const spin = new THREE.Matrix3().getNormalMatrix(root);
  const wide = inSkirt(kind) ? 0.13 : 0.03;
  const [a, b, na, nb] = [V(), V(), V(), V()];
  const pivot = leaned(neck).applyMatrix4(root);

  const bend = (p, n) => {
    const rest = p.clone();
    const side = p.x < 0 ? 1 : 0;
    const m = arms[side];
    const q = p.clone().sub(m.S0);
    const t = q.dot(m.D);
    const arm = smooth(t, -0.07, 0.07) * (1 - smooth(q.distanceTo(m.D.clone().multiplyScalar(t)), 0.095, 0.15));
    const head = smooth(rest.y, 1.46, 1.53) * (1 - arm);
    if (head > 0) {
      a.copy(p).sub(neck).applyQuaternion(turn).add(neck);
      p.lerp(a, head);
      n.lerp(na.copy(n).applyQuaternion(turn), head);
    }
    const chest = smooth(rest.y, 0.86, 1.04);
    if (chest > 0) {
      p.lerp(leaned(p), chest);
      n.lerp(na.copy(n).applyQuaternion(tilt), chest);
    }
    if (arm > 0) {
      const fore = smooth(t, 0.22, 0.34);
      a.copy(q).applyQuaternion(m.up).add(m.S);
      b.copy(q).addScaledVector(m.D, -0.28).applyQuaternion(m.low).add(m.E);
      a.lerp(b, fore);
      p.lerp(a, arm);
      // Shoulders fall away from the neck, as far as the arm hangs.
      const slope = m.S.y + 0.055 - 0.62 * Math.max(0, Math.abs(p.x) - 0.1);
      if (p.y > slope && m.E.y < m.S.y) p.y += (slope - p.y) * 0.8;
      na.copy(n).applyQuaternion(m.up).lerp(nb.copy(n).applyQuaternion(m.low), fore);
      n.lerp(na, arm);
    } else if (rest.y < 0.98) {
      const leg = 1 - smooth(rest.y, 0.8, 0.98);
      const left = 0.5 + 0.5 * THREE.MathUtils.clamp(rest.x / wide, -1, 1);
      const sum = V();
      const way = V();
      legs.forEach((l, i) => {
        const w = i ? 1 - left : left;
        if (w <= 0) return;
        const low = 1 - smooth(rest.y, 0.4, 0.56);
        const foot = 1 - smooth(rest.y, 0.06, 0.11);
        a.copy(rest).sub(l.H).applyQuaternion(l.up).add(l.H);
        b.set(rest.x - l.H.x, rest.y - 0.48, rest.z).applyQuaternion(l.low).add(l.K);
        a.lerp(b, low);
        b.set(rest.x - l.H.x, rest.y - 0.07, rest.z).add(l.A);
        a.lerp(b, foot);
        sum.addScaledVector(a, w);
        na.copy(n).applyQuaternion(l.up).lerp(nb.copy(n).applyQuaternion(l.low), low).lerp(nb.copy(n), foot);
        way.addScaledVector(na, w);
      });
      p.lerp(sum, leg);
      n.lerp(way, leg);
    }
    return head;
  };

  const out = { position: [], normal: [], uv: [], color: [], aOne: [], aTwo: [], aRest: [], aNod: [] };
  const add = (g, one, two, skip = null) => {
    const { position: P, normal: N, uv: U, color: C } = g.attributes;
    const memo = new Map();
    const at2 = (i) => {
      if (memo.has(i)) return memo.get(i);
      const p = V().fromBufferAttribute(P, i);
      const n = V().fromBufferAttribute(N, i);
      const rest = p.clone();
      const head = bend(p, n);
      p.applyMatrix4(root);
      n.applyMatrix3(spin).normalize();
      const v = { p, n, rest, head };
      memo.set(i, v);
      return v;
    };
    for (let k = 0; k < g.index.count; k += 3) {
      const tri = [0, 1, 2].map((e) => g.index.getX(k + e));
      if (skip && skip(tri, P, U)) continue;
      for (const i of tri) {
        const { p, n, rest, head } = at2(i);
        out.position.push(p.x, p.y, p.z);
        out.normal.push(n.x, n.y, n.z);
        out.uv.push(U.getX(i), U.getY(i));
        out.color.push(C.getX(i) * shade, C.getY(i) * shade, C.getZ(i) * shade);
        out.aOne.push(...one);
        out.aTwo.push(...two);
        out.aRest.push(rest.x, rest.y, rest.z, head);
        out.aNod.push(pivot.x, pivot.y, pivot.z, own);
      }
    }
  };
  add(body(kind, lod), wear.one, wear.two, (tri, P, U) => {
    if (upper && tri.every((i) => P.getY(i) < 1.0)) return true;
    const part = Math.floor(U.getX(tri[0]));
    return !!shell && (part === 3 || part === 7 && P.getY(tri[0]) > 1.6 || part === 9);
  });
  if (shell) {
    const color = [...new THREE.Color(shell).toArray(), 0];
    for (const g of helmet()) {
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
      add(g, color, [0, 0, 0, 0]);
    }
  }
  return out;
}

/** Several of them as one geometry for folkMaterial(). */
export function together(people) {
  const g = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['aOne', 4], ['aTwo', 4], ['aRest', 4], ['aNod', 4]]) {
    const parts = people.map((p) => p[name]);
    const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
    let i = 0;
    for (const p of parts) {
      all.set(p, i);
      i += p.length;
    }
    g.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  return g;
}

let folk = null;

/** For people made by seat(): they look about, blink, and are shaken by the road. */
export function folkMaterial() {
  if (folk) return folk;
  folk = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  folk.onBeforeCompile = (shader) => {
    clothe(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aOne, aTwo, aRest, aNod;
        uniform float uTime;
        varying vec4 vOne, vTwo;
        varying vec3 vRest;
        varying vec2 vPart, vMood;
        float folkLook() {
          float a = sin( uTime * ( 0.31 + 0.2 * aNod.w ) + aNod.w * 40.0 );
          return aRest.w * ( 0.34 * smoothstep( 0.35, 0.8, a ) - 0.30 * smoothstep( -0.35, -0.8, a ) );
        }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        { float a = folkLook(), s = sin( a ), c = cos( a ); objectNormal.xz = vec2( objectNormal.x * c + objectNormal.z * s, objectNormal.z * c - objectNormal.x * s ); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float a = folkLook(), s = sin( a ), c = cos( a ); vec2 d = transformed.xz - aNod.xz; transformed.xz = aNod.xz + vec2( d.x * c + d.y * s, d.y * c - d.x * s ); }
        transformed.y += 0.005 * sin( uTime * 11.0 + aNod.w * 30.0 ) * smoothstep( 1.0, 1.4, aRest.y );
        vOne = aOne; vTwo = aTwo; vRest = aRest.xyz; vPart = uv;
        vMood = vec2( step( 0.968, fract( uTime * ( 0.2 + 0.12 * aNod.w ) + aNod.w * 9.0 ) ) * 2.0, 0.0 );`);
  };
  folk.customProgramCacheKey = () => 'folk';
  return folk;
}
