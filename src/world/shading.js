// Shader extensions shared by the world's PBR materials: procedural weathering, wet asphalt with
// planar reflections, glass and paint that mirror the street, light passing through leaves, and shadows that soften with distance.

import * as THREE from 'three';
import { makeRng } from '../core/rng.js';

/** Uniforms every patched material shares, so one write per frame reaches all of them. */
export const shared = {
  tNoise: { value: null },
  tReflect: { value: null },
  uReflectMatrix: { value: new THREE.Matrix4() },
  uReflect: { value: 0 }, // 1 while the planar reflection is being rendered
  uReflectY: { value: 0 },
  uWet: { value: 0.3 },
  uTime: { value: 0 },
  uRain: { value: 0 }, // drops striking puddles, 0..1
  uWind: { value: new THREE.Vector3() }, // x and z in m/s, y the strength 0..1
  tSky: { value: null }, // sky cube of the current time of day
  tProbe: { value: null }, // the street around the player as a cube map (the sky again when there is none)
  uProbe: { value: new THREE.Vector4() }, // where the probe stands, and how much it counts
  uCity: { value: new THREE.Color() }, // tone of the hazy skyline seen in glass
  uStreet: { value: new THREE.Color() }, // streetlight washing the lowest storeys at night
  // Colour grade of a picture that is drawn straight to the screen (hill/cover.js); zero changes nothing.
  uGradeLo: { value: new THREE.Vector3() },
  uGradeHi: { value: new THREE.Vector3() },
  uGradeMix: { value: new THREE.Vector2() },
};

/** Four channels of tiling fractal noise at different scales; one lookup replaces many hashes. */
function noiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  for (let ch = 0; ch < 4; ch++) {
    const field = new Float32Array(size * size);
    let amp = 0.5;
    for (let cells = 4 << ch; cells <= size / 2; cells *= 2) {
      const rng = makeRng(900 + ch * 31 + cells);
      const grid = Float32Array.from({ length: cells * cells }, () => rng());
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const fx = (x / size) * cells;
          const fy = (y / size) * cells;
          const ix = Math.floor(fx);
          const iy = Math.floor(fy);
          const u = (fx - ix) ** 2 * (3 - 2 * (fx - ix));
          const v = (fy - iy) ** 2 * (3 - 2 * (fy - iy));
          const at = (a, b) => grid[(b % cells) * cells + (a % cells)];
          field[y * size + x] += amp * ((at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v);
        }
      }
      amp *= 0.5;
    }
    let lo = Infinity;
    let hi = -Infinity;
    for (const f of field) {
      lo = Math.min(lo, f);
      hi = Math.max(hi, f);
    }
    field.forEach((f, i) => (data[i * 4 + ch] = ((f - lo) / (hi - lo)) * 255));
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/**
 * How far the water at a place stands above the point where it begins to show, in the units of the road's shader below:
 * under 0 is dry. u: 0 at the kerb, 0.5 in the middle of the carriageway.
 */
export function puddle(x, z, u, wet) {
  const { data, width: n } = shared.tNoise.value.image;
  const at = (a, b, ch) => {
    const [i, j] = [a * n - 0.5, b * n - 0.5];
    const [i0, j0] = [Math.floor(i), Math.floor(j)];
    const [f, g] = [i - i0, j - j0];
    const px = (p, q) => data[((((q % n) + n) % n) * n + (((p % n) + n) % n)) * 4 + ch] / 255;
    return (px(i0, j0) * (1 - f) + px(i0 + 1, j0) * f) * (1 - g) + (px(i0, j0 + 1) * (1 - f) + px(i0 + 1, j0 + 1) * f) * g;
  };
  const k = Math.min(1, Math.max(0, u / 0.11));
  const gutter = 1 - k * k * (3 - 2 * k);
  return at(x / 83, z / 83, 0) * 0.62 + at(z / 13, x / 13, 1) * 0.3 + gutter * 0.12 - (0.8 - 0.44 * wet);
}

/** Patches three's shader library. Runs once, before any material compiles. */
export function installShading() {
  if (shared.tNoise.value) return;
  shared.tNoise.value = noiseTexture();

  // Contact-hardening shadows. A wide ring of taps set several metres towards the sun asks "is the
  // blocker far away?": near blockers keep a crisp edge, viaducts and towers cast a broad penumbra.
  const chunk = THREE.ShaderChunk;
  const before = 'vec2 radius = shadowRadius * texelSize;';
  if (!chunk.shadowmap_pars_fragment.includes(before)) throw new Error('three.js shadow shader changed: update shading.js');
  chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment.replaceAll(
    before,
    `float spin = interleavedGradientNoise( gl_FragCoord.xy + 17.0 ) * PI2;
     vec2 wide = shadowRadius * 4.5 * texelSize;
     float farZ = shadowCoord.z - 0.011;
     float farLit = 0.0;
     for ( int k = 0; k < 3; k ++ ) farLit += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( k, 3, spin ) * wide, farZ ) );
     vec2 radius = shadowRadius * mix( 4.2, 0.9, farLit / 3.0 ) * texelSize;`
  );
}

/** Crowns bend with the wind and flutter; higher parts move further. */
const SWAY = `
  #ifdef USE_INSTANCING
  {
    mat3 im = mat3( instanceMatrix );
    float ph = dot( instanceMatrix[ 3 ].xz, vec2( 0.13, 0.21 ) );
    float lift = max( transformed.y, 0.0 );
    lift = lift * lift * 0.011;
    float swing = 0.55 + 0.35 * sin( uTime * 1.7 + ph ) + 0.22 * sin( uTime * 4.3 + ph * 2.0 + transformed.x );
    vec3 bend = vec3( uWind.x, 0.0, uWind.z ) * 0.075 * lift * swing;
    bend += uWind.y * 0.05 * vec3( sin( uTime * 9.0 + transformed.y * 3.0 + ph ), sin( uTime * 11.0 + transformed.x * 3.0 ), cos( uTime * 10.0 + transformed.z * 3.0 ) );
    transformed += ( bend * im ) / dot( im[ 0 ], im[ 0 ] );
  }
  #endif
`;

const VERT = `#include <project_vertex>
  vec4 wpT = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    wpT = instanceMatrix * wpT;
  #endif
  vWp = ( modelMatrix * wpT ).xyz;`;

const HEAD = `#include <common>
  varying vec3 vWp;
  uniform sampler2D tNoise, tReflect;
  uniform mat4 uReflectMatrix;
  uniform float uReflect, uReflectY, uWet, uTime, uRain;
  uniform vec3 uStreet;
  float wetMask = 0.0;`;

/**
 * What a smooth surface mirrors: the street probe near the player, and further away the real sky above a
 * made-up skyline that slides past as the view moves. Costs two or three texture reads.
 */
const STREET = `
  uniform samplerCube tSky, tProbe;
  uniform vec4 uProbe;
  uniform vec3 uCity;
  vec3 roomDay = vec3( 0.0 );
  vec3 roomLit = vec3( 1.0 );
  vec3 streetMirror( vec3 r, float rough ) {
    vec3 sky = textureLod( tSky, r, rough * 7.5 ).rgb;
    float turn = atan( r.z, r.x ) * 0.15915494 + dot( vWp.xz, vec2( 0.00031, 0.00023 ) );
    float cell = textureLod( tNoise, vec2( floor( turn * 96.0 ) / 32.0 + 0.004, 0.37 ), 0.0 ).b;
    float trees = textureLod( tNoise, vec2( turn * 4.0, 0.71 ), 0.0 ).a;
    float top = max( 0.02 + 0.40 * max( cell - 0.42, 0.0 ), 0.035 + 0.075 * trees );
    float soft = 0.006 + rough * 0.25;
    float floors = 0.86 + 0.14 * step( 0.45, fract( r.y * 46.0 ) );
    vec3 town = uCity * mix( 0.55 + 0.40 * trees, ( 0.90 + 0.6 * cell ) * floors, step( 0.06 + 0.08 * trees, r.y ) );
    town = mix( town, uCity * 0.80, smoothstep( 0.0, -0.10, r.y ) );
    vec3 c = mix( sky, town, 1.0 - smoothstep( top - soft, top + soft, r.y ) );
    vec3 o = vWp - uProbe.xyz;
    float near = uProbe.w * ( 1.0 - smoothstep( 70.0, 190.0, length( o ) ) );
    if ( near > 0.01 ) c = mix( c, textureLod( tProbe, r * 80.0 + clamp( o, -55.0, 55.0 ), rough * 9.0 ).rgb, near );
    return c;
  }`;

/** Puts the mirrored street in place of the plain sky reflection on glass, paint and polished metal. */
const GLOSS = `#include <lights_fragment_maps>
  {
    float shine = 1.0 - smoothstep( 0.24, 0.5, material.roughness );
    if ( shine > 0.01 ) radiance = mix( radiance, streetMirror( inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix ), material.roughness ), shine );
    #ifdef USE_CLEARCOAT
      clearcoatRadiance = 1.7 * streetMirror( inverseTransformDirection( reflect( - geometryViewDir, geometryClearcoatNormal ), viewMatrix ), material.clearcoatRoughness );
    #endif
  }`;

/** Per-surface weathering, run once albedo, roughness and normal are known. */
const SURFACE = {
  road: `
    vec4 nA = texture2D( tNoise, vWp.xz / 83.0 );
    vec4 nB = texture2D( tNoise, vWp.zx / 13.0 );
    float worn = nA.g * 0.6 + nB.b * 0.4;
    diffuseColor.rgb *= 0.78 + 0.44 * worn;
    float sandy = 0.0;
    diffuseColor.rgb = mix( diffuseColor.rgb * 1.38 + vec3( 0.014, 0.012, 0.008 ), diffuseColor.rgb, smoothstep( 0.1, 0.6, uWet ) ); // pale with dust when dry
    #ifdef ROAD_LANES
      float gutter = 1.0 - smoothstep( 0.0, 0.11, min( vMapUv.x, 1.0 - vMapUv.x ) );
      float sand = gutter * smoothstep( 0.35, 0.7, nB.r );
      sandy = sand;
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.40, 0.34, 0.26 ), sand * 0.65 * ( 1.0 - uWet ) );
    #else
      float gutter = 0.0;
    #endif
    float level = nA.r * 0.62 + nB.g * 0.30 + gutter * 0.12;
    float edge = mix( 0.80, 0.36, uWet );
    float damp = smoothstep( edge - 0.16, edge + 0.02, level );
    wetMask = smoothstep( edge, edge + 0.055, level );
    diffuseColor.rgb *= mix( 1.0, 0.56, damp );
    // Tyres polish the asphalt, so at a low angle even the dry road carries a dim image of what stands on it.
    float graze = pow( 1.0 - saturate( dot( normalize( vViewPosition ), nonPerturbedNormal ) ), 7.0 );
    float sheen = graze * ( 0.45 + 0.55 * nB.a ) * ( 1.0 - 0.5 * sandy );
    roughnessFactor = mix( roughnessFactor * mix( 1.0, 0.52, damp * uWet ), 0.05, wetMask );
    roughnessFactor = mix( roughnessFactor, 0.34, sheen * 0.85 );
    normal = normalize( mix( normal, nonPerturbedNormal, wetMask * 0.94 ) );
    if ( uRain > 0.01 && vViewPosition.z < 38.0 ) {
      // Rings spreading where drops land in the film of water.
      vec2 tilt = vec2( 0.0 );
      vec2 g = vWp.xz * 1.7;
      for ( int i = 0; i < 2; i ++ ) {
        vec2 cell = floor( g );
        vec3 h = fract( sin( vec3( dot( cell, vec2( 127.1, 311.7 ) ), dot( cell, vec2( 269.5, 183.3 ) ), dot( cell, vec2( 419.2, 371.9 ) ) ) ) * 43758.5 );
        float age = fract( uTime * 1.9 + h.z );
        vec2 o = fract( g ) - 0.25 - 0.5 * h.xy;
        float r = length( o ) + 1e-3;
        float ring = ( 1.0 - smoothstep( 0.0, 0.07, abs( r - age * 0.42 ) ) ) * sin( ( r - age * 0.42 ) * 70.0 ) * ( 1.0 - age );
        tilt += o / r * ring * step( h.x, 0.35 + 0.65 * uRain );
        g = g * 1.63 + 7.3;
      }
      tilt *= 0.34 * uRain * wetMask * ( 1.0 - smoothstep( 14.0, 38.0, vViewPosition.z ) );
      normal = normalize( normal + ( viewMatrix * vec4( tilt.x, 0.0, tilt.y, 0.0 ) ).xyz );
    }
    wetMask = max( max( wetMask, damp * ( 0.25 + 0.6 * uWet ) ), sheen );`,
  grass: `
    float arid = 1.0 - smoothstep( 0.1, 0.7, uWet );
    float winter = 0.74 * arid;
    diffuseColor.rgb = mix( diffuseColor.rgb, dot( diffuseColor.rgb, vec3( 0.35, 0.55, 0.1 ) ) * vec3( 1.32, 1.18, 0.72 ), winter ); // grass turns to straw in the dry months
    vec4 nA = texture2D( tNoise, vWp.xz / 210.0 );
    vec4 nB = texture2D( tNoise, vWp.zx / 37.0 );
    float dry = smoothstep( 0.42, 0.68, nA.r * 0.55 + nB.g * 0.45 );
    float bare = smoothstep( mix( 0.62, 0.42, arid ), mix( 0.78, 0.62, arid ), nA.g * 0.5 + nB.r * 0.5 ); // trodden earth between the tufts
    float lum = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) * 6.5;
    diffuseColor.rgb = mix( diffuseColor.rgb * vec3( 0.86, 1.0, 0.8 ), vec3( 0.20, 0.17, 0.07 ) * lum, dry * 0.72 );
    diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( 0.29, 0.215, 0.13 ), vec3( 0.36, 0.285, 0.195 ), arid ) * ( 0.7 + 0.3 * lum ), bare * 0.88 );
    diffuseColor.rgb *= 0.82 + 0.36 * nB.b;`,
  masonry: `
    vec4 nA = texture2D( tNoise, vec2( vWp.x + vWp.z, vWp.y * 0.35 ) / 23.0 );
    vec4 nB = texture2D( tNoise, vec2( vWp.x - vWp.z, vWp.y * 1.4 ) / 5.0 );
    diffuseColor.rgb *= 0.92 + 0.22 * nA.r + 0.12 * nB.g;
    float streak = smoothstep( 0.55, 0.85, nA.g ) * 0.22;
    diffuseColor.rgb *= 1.0 - streak * vec3( 0.8, 0.9, 1.0 );
    roughnessFactor = clamp( roughnessFactor + ( nB.b - 0.5 ) * 0.22, 0.04, 1.0 );`,
  facade: `
    #ifdef USE_MAP
    // Behind every pane near the road lies a room: the view ray is followed to its walls, floor and ceiling.
    float pane = smoothstep( 0.34, 0.46, metalnessFactor ) * ( 1.0 - smoothstep( 0.24, 0.36, roughnessFactor ) ) * ( 1.0 - smoothstep( 90.0, 170.0, vViewPosition.z ) );
    vec3 wn = inverseTransformDirection( nonPerturbedNormal, viewMatrix );
    if ( pane > 0.01 && abs( wn.y ) < 0.4 ) {
      vec2 bay = vMapUv * 8.0;
      vec3 along = normalize( vec3( wn.z, 0.0, - wn.x ) );
      float sg = dFdx( bay.x ) * dot( dFdx( vWp ), along ) + dFdy( bay.x ) * dot( dFdy( vWp ), along ) < 0.0 ? -1.0 : 1.0;
      vec3 ray = normalize( vWp - cameraPosition );
      vec3 d = vec3( dot( ray, along ) * sg, ray.y, max( - dot( ray, wn ), 0.02 ) );
      d.xy += ( 1.0 - step( 1e-4, abs( d.xy ) ) ) * 1e-4;
      vec2 cell = floor( bay );
      vec2 f = fract( bay );
      float h1 = fract( sin( dot( cell, vec2( 41.3, 289.1 ) ) + floor( vWp.y / 3.5 ) * 7.7 ) * 4375.85 );
      float h2 = fract( h1 * 57.31 );
      float depth = 0.9 + 0.7 * h2;
      vec2 side = ( step( 0.0, d.xy ) - f ) / d.xy;
      float t = min( min( side.x, side.y ), depth / d.z );
      vec3 hit = vec3( f, 0.0 ) + d * t;
      vec3 room = mix( vec3( 0.80, 0.77, 0.70 ), h1 < 0.33 ? vec3( 0.60, 0.72, 0.74 ) : h1 < 0.6 ? vec3( 0.86, 0.72, 0.52 ) : vec3( 0.84, 0.84, 0.80 ), 0.8 );
      float glowing = 0.75;
      if ( t == side.y ) {
        if ( d.y > 0.0 ) { room = vec3( 0.88 ); glowing = 0.9 + 3.0 * smoothstep( 0.16, 0.08, length( ( hit.xz - vec2( 0.5, depth * 0.45 ) ) * vec2( 1.0, 0.35 ) ) ); }
        else { room = vec3( 0.34, 0.27, 0.21 ); glowing = 0.5; }
      } else if ( t < depth / d.z ) {
        glowing = 0.65;
        room *= 0.9;
      } else {
        // Against the far wall: a cupboard, a doorway, a picture.
        float door = step( abs( hit.x - 0.2 - 0.6 * h2 ), 0.13 ) * step( hit.y, 0.62 );
        float shelf = step( abs( hit.x - 0.75 + 0.5 * h2 ), 0.16 ) * step( hit.y, 0.36 + 0.3 * h1 );
        room = mix( room, vec3( 0.16, 0.11, 0.08 ), max( door * 0.8, shelf ) );
      }
      // Somebody's furniture just inside.
      float desk = step( hit.y, 0.24 ) * step( 0.2, hit.z );
      room *= 1.0 - 0.4 * desk;
      float reach = hit.z / depth;
      float curtain = step( h2, 0.3 ) * step( f.x, 0.38 + 0.2 * h1 ) + step( 0.82, h2 ) * step( 0.6, f.x );
      vec3 cloth = mix( vec3( 0.62, 0.54, 0.42 ), vec3( 0.5, 0.36, 0.3 ), h1 ) * ( 0.8 + 0.2 * sin( f.x * 120.0 ) );
      room = mix( room * mix( 0.85, 0.22, sqrt( reach ) ), cloth * 0.9, min( curtain, 1.0 ) );
      glowing = mix( glowing, 0.55, min( curtain, 1.0 ) );
      roomDay = room * uCity * 0.42 * pane;
      roomLit = mix( vec3( 1.0 ), room * ( 0.4 + 1.9 * glowing ) * mix( 1.6, 1.0, reach ), pane );
      #ifdef USE_COLOR
      // Strongly coloured glass: the room behind takes its hue, and the film itself throws some of it back.
      float peak = max( vColor.r, max( vColor.g, vColor.b ) );
      float film = smoothstep( 0.45, 0.85, 1.0 - min( vColor.r, min( vColor.g, vColor.b ) ) / max( peak, 1e-3 ) );
      vec3 hue = mix( vec3( 1.0 ), vColor.rgb / max( peak, 1e-3 ), 0.88 );
      roomDay = mix( roomDay, ( roomDay * 0.6 + uCity * 0.12 * pane ) * hue, film );
      roomLit *= mix( vec3( 1.0 ), 0.35 + 0.65 * hue, film * pane );
      #endif
      diffuseColor.rgb *= 1.0 - 0.75 * pane;
    }
    #endif
    float wall = 1.0 - smoothstep( 0.2, 0.5, metalnessFactor );
    vec4 nA = texture2D( tNoise, vec2( vWp.x + vWp.z, vWp.y * 0.35 ) / 31.0 );
    vec4 nB = texture2D( tNoise, vec2( vWp.x - vWp.z, vWp.y * 0.16 ) / 4.0 );
    // Monsoon stains run down from every slab; traffic dust gathers on the lowest storey.
    float storey = fract( ( vWp.y + 0.5 ) / 3.5 );
    float run = smoothstep( 0.45, 0.85, nB.g ) * smoothstep( 0.25, 1.0, storey );
    diffuseColor.rgb *= mix( vec3( 1.0 ), ( 0.84 + 0.26 * nA.r ) * ( 1.0 - run * vec3( 0.24, 0.27, 0.32 ) ), wall );
    float dust = smoothstep( 7.0, 0.0, vWp.y ) * ( 0.35 + 0.65 * nA.g );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.80, 0.72, 0.60 ), dust );
    roughnessFactor = clamp( roughnessFactor + dust * 0.10 + ( nA.b - 0.5 ) * 0.05, 0.03, 1.0 );`,
  gloss: '',
  paving: `
    vec4 nA = texture2D( tNoise, vWp.xz / 31.0 );
    diffuseColor.rgb *= 0.74 + 0.46 * nA.r;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.36, 0.29, 0.20 ), smoothstep( 0.6, 0.85, nA.g ) * 0.45 );
    float level = nA.b * 0.7 + nA.r * 0.3;
    float edge = mix( 0.95, 0.5, uWet );
    wetMask = smoothstep( edge, edge + 0.1, level );
    diffuseColor.rgb *= mix( 1.0, 0.6, wetMask );
    roughnessFactor = mix( roughnessFactor, 0.09, wetMask );
    normal = normalize( mix( normal, nonPerturbedNormal, wetMask * 0.8 ) );`,
  water: `wetMask = 1.0;`,
  leaf: `
    // Street dust greys the leaves until the rain washes them; no two trees are quite the same green.
    vec4 nA = texture2D( tNoise, vWp.xz / 61.0 );
    float lum = dot( diffuseColor.rgb, vec3( 0.25, 0.65, 0.1 ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, lum * vec3( 1.16, 1.0, 0.66 ), 0.46 - 0.36 * uWet );
    diffuseColor.rgb *= vec3( 0.86 + 0.34 * nA.r, 0.90 + 0.2 * nA.g, 0.92 );`,
};

/** Streetlamps wash the foot of every building at night. */
const STREETLIT = `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * uStreet * ( 1.0 - 0.75 * metalnessFactor ) * exp( - max( vWp.y, 0.0 ) * 0.17 ) * ( 0.45 + texture2D( tNoise, vWp.xz / 90.0 ).g );`;

/** Swaps the sky reflection for the mirrored scene wherever the surface is wet. */
const REFLECT = `#include <lights_fragment_maps>
  if ( uReflect * wetMask > 0.01 ) {
    vec4 rc = uReflectMatrix * vec4( vWp, 1.0 );
    vec2 ruv = rc.xy / rc.w;
    vec3 tilt = inverseTransformDirection( normal, viewMatrix );
    ruv += tilt.xz * 0.045;
    float spread = 0.002 + material.roughness * 0.075;
    float lod = 1.0 + material.roughness * 4.5;
    vec3 mirror = textureLod( tReflect, ruv, lod ).rgb * 0.4
      + textureLod( tReflect, ruv + vec2( 0.0, spread ), lod ).rgb * 0.3
      + textureLod( tReflect, ruv - vec2( 0.0, spread ), lod ).rgb * 0.3;
    vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.05 ), ruv ) * smoothstep( vec2( 0.0 ), vec2( 0.05 ), 1.0 - ruv );
    float level = 1.0 - smoothstep( 0.8, 3.0, abs( vWp.y - uReflectY ) );
    radiance = mix( radiance, mirror, wetMask * e.x * e.y * level );
  }`;

/** Leaves glow when the sun is behind them: thin-sheet transmission added to the usual lighting. */
const LEAF = `#include <lights_physical_pars_fragment>
  void RE_Direct_Leaf( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
    RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    float through = saturate( 0.25 - dot( geometryNormal, directLight.direction ) );
    float forward = pow( saturate( dot( -directLight.direction, geometryViewDir ) ), 5.0 );
    vec3 sap = material.diffuseColor * vec3( 1.15, 1.2, 0.5 );
    reflectedLight.directDiffuse += directLight.color * sap * ( through * 0.16 + forward * 0.35 );
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Leaf`;

/** Adds one of the SURFACE treatments to a standard material, keeping any patch it already has. */
export function weather(mat, kind, { lanes = false, still = false } = {}) {
  const inner = mat.onBeforeCompile;
  const reflective = ['road', 'paving', 'water'].includes(kind);
  const glossy = ['facade', 'gloss'].includes(kind);
  const sways = kind === 'leaf' && !still;
  mat.onBeforeCompile = (shader, renderer) => {
    inner.call(mat, shader, renderer);
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;${sways ? '\nuniform float uTime; uniform vec3 uWind;' : ''}`).replace('#include <project_vertex>', (sways ? SWAY : '') + VERT);
    let f = shader.fragmentShader
      .replace('#include <common>', (lanes ? '#define ROAD_LANES\n' : '') + (reflective ? '#define COVER_WET\n' : '') + HEAD)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ ${SURFACE[kind]} }`);
    if (glossy) f = f.replace('float wetMask = 0.0;', STREET).replace('#include <lights_fragment_maps>', GLOSS);
    if (kind === 'facade' || kind === 'masonry') f = f.replace('#include <emissivemap_fragment>', STREETLIT + (kind === 'facade' ? '\n totalEmissiveRadiance = totalEmissiveRadiance * roomLit + roomDay;' : ''));
    if (reflective) f = f.replace('#include <lights_fragment_maps>', REFLECT);
    // Cards are lit by the shape of the crown they belong to, whichever side of them is seen.
    if (kind === 'leaf') f = f.replace('#include <lights_physical_pars_fragment>', LEAF).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal = normalize( vNormal ); nonPerturbedNormal = normal;\n#endif');
    shader.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `${kind}|${lanes}|${still}|${inner}`;
  return mat;
}
