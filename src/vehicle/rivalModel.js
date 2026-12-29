// The three cars that race against the player. Their names and shapes are made up for this game:
//   Baghini    a mid-engined V12 wedge with a tigress's stripes
//   Rajbari GT a long-nosed grand tourer in two tones
//   Jonaki     an electric hypercar with a light bar from side to side
// Bodies come from the same loft as the player's car. One shader cuts the lamps, grilles and shut lines into all three.

import * as THREE from 'three';
import { mergeGeometries } from 'three';
import { GeoBuilder } from '../world/geometry.js';
import { shared, weather } from '../world/shading.js';
import { textPanel } from '../world/textures.js';
import { buildBody } from './bodywork.js';
import { char } from './damage.js';

const WHEEL = 0.345;
const v3 = (hex) => new THREE.Color(hex);
const v4 = (...a) => new THREE.Vector4(...a);

export const RIVALS = [
  {
    name: 'Baghini',
    dot: '#ff7a1a',
    paint: '#e06a00',
    metal: 0.42,
    rims: '#54575c',
    caliper: '#e8b010',
    plate: 'WB 06 BG 0012',
    wheels: { front: 1.38, rear: -1.34, track: 0.875 },
    engine: { type: 'sawtooth', pitch: 1.16 },
    spec: {
      rear: -2.22, front: 2.3, inner: 0.64,
      width: [[-2.22, 0.84], [-2.1, 0.93], [-1.9, 0.985], [-1.35, 1.02], [-0.7, 0.94], [0.2, 0.905], [1.38, 1.0], [1.9, 0.95], [2.2, 0.82], [2.3, 0.68]],
      shoulder: [[-2.22, 0.82], [-2.05, 0.885], [-1.35, 0.9], [-0.5, 0.79], [0.4, 0.75], [1.0, 0.815], [1.38, 0.835], [1.85, 0.665], [2.2, 0.48], [2.3, 0.41]],
      centre: [[-2.22, 0.86], [-2.05, 0.93], [-1.4, 0.94], [-0.4, 0.9], [0.6, 0.83], [1.25, 0.755], [1.9, 0.6], [2.2, 0.49], [2.3, 0.42]],
      sill: [[-2.22, 0.46], [-1.95, 0.34], [-1.78, 0.28], [-0.8, 0.16], [1, 0.15], [2.15, 0.15], [2.3, 0.2]],
      bulge: [[0, 0.86], [0.22, 0.95], [0.5, 0.985], [0.74, 1], [0.9, 0.97], [1, 0.92]],
      cabin: {
        from: -1.6, to: 1.24,
        roof: [[-1.6, 0.94], [-1.0, 1.05], [-0.45, 1.125], [-0.02, 1.135], [0.35, 1.07], [0.8, 0.91], [1.24, 0.76]],
        belt: [[-1.6, 0.58], [-0.8, 0.73], [0, 0.77], [0.7, 0.71], [1.24, 0.6]],
        top: [[-1.6, 0.44], [-0.5, 0.49], [0.15, 0.53], [0.7, 0.55], [1.24, 0.57]],
        glassSide: (z) => (z > -0.62 && z < -0.24) || (z > -0.17 && z < 0.78),
        glassTop: (z) => z > 0.18 || (z < -0.55 && z > -1.42),
      },
    },
    look: {
      uDoor: v4(0.14, 0.52, 0.62, 0.27), uBonnet: v4(1.52, 0.58, 0.42, 1.18), uInlet: v4(-0.76, 0.56, 0.12, 0.15),
      uGrille: v4(0.5, 0.275, 0.25, 0.075), uStyle: v4(0.5, 0, 1, 0.22), // corner, bars, stripes, black below
      uHeadA: v4(0.4, 0.485, 0.8, 0.615), uHeadB: v4(0.8, 0.615, 0.7, 0.525), uHeadR: v4(0.034, 0, 0.0085, 0),
      uTailA: v4(0.34, 0.735, 0.8, 0.77), uTailB: v4(0.34, 0.735, 0.48, 0.665), uTailR: v4(0.03, 0, 0.011, 0),
      uLow: v3('#000000'), uLowY: -1, uAccent: v3('#0b0c0d'),
    },
    extras: 'wing',
  },
  {
    name: 'Rajbari GT',
    dot: '#d9c391',
    paint: '#a8946a',
    metal: 0.62,
    rims: '#e2c98f',
    caliper: '#5a0d18',
    plate: 'WB 02 RJ 1905',
    wheels: { front: 1.47, rear: -1.38, track: 0.85 },
    engine: { type: 'sawtooth', pitch: 0.82 },
    spec: {
      rear: -2.3, front: 2.33, inner: 0.62,
      width: [[-2.3, 0.74], [-2.15, 0.86], [-1.85, 0.94], [-1.38, 0.99], [-0.6, 0.92], [0.4, 0.9], [1.47, 0.98], [1.9, 0.94], [2.2, 0.84], [2.33, 0.72]],
      shoulder: [[-2.3, 0.78], [-2.1, 0.88], [-1.38, 0.94], [-0.5, 0.87], [0.4, 0.85], [1.47, 0.88], [1.9, 0.79], [2.2, 0.67], [2.33, 0.57]],
      centre: [[-2.3, 0.84], [-2.1, 0.95], [-1.5, 1.0], [-0.5, 0.97], [0.5, 0.99], [1.3, 0.97], [1.9, 0.86], [2.2, 0.73], [2.33, 0.62]],
      sill: [[-2.3, 0.42], [-1.95, 0.31], [-0.9, 0.2], [1, 0.19], [2.15, 0.19], [2.33, 0.24]],
      cabin: {
        from: -2.02, to: 0.66,
        roof: [[-2.02, 0.95], [-1.5, 1.12], [-0.95, 1.25], [-0.5, 1.29], [-0.15, 1.265], [0.25, 1.11], [0.66, 0.955]],
        belt: [[-2.02, 0.54], [-1.0, 0.73], [-0.2, 0.77], [0.3, 0.73], [0.66, 0.66]],
        top: [[-2.02, 0.4], [-1.0, 0.52], [-0.3, 0.56], [0.2, 0.59], [0.66, 0.6]],
        glassSide: (z) => (z > -1.3 && z < -0.56) || (z > -0.49 && z < 0.3),
        glassTop: (z) => z > -0.04 || (z < -1.02 && z > -1.86),
      },
    },
    look: {
      uDoor: v4(-0.18, 0.57, 0.68, 0.3), uBonnet: v4(1.36, 0.62, 0.68, 0.72), uInlet: v4(0.92, 0.6, 0.09, 0.055),
      uGrille: v4(0, 0.425, 0.44, 0.135), uStyle: v4(0.92, 1, 0, 0.215),
      uHeadA: v4(0.6, 0.665, 0.6, 0.665), uHeadB: v4(0.755, 0.68, 0.755, 0.68), uHeadR: v4(0.062, 0.05, 0.006, 1),
      uTailA: v4(0.45, 0.7, 0.45, 0.7), uTailB: v4(0.62, 0.7, 0.62, 0.7), uTailR: v4(0.066, 0.045, 0.012, 1),
      uLow: v3('#2c040c'), uLowY: 0.735, uAccent: v3('#e7d3a0'),
    },
    extras: 'chrome',
  },
  {
    name: 'Jonaki',
    dot: '#a06bff',
    paint: '#33127a',
    metal: 0.6,
    rims: '#c9ced6',
    caliper: '#19d3b0',
    plate: 'WB 10 EV 0808',
    wheels: { front: 1.36, rear: -1.4, track: 0.87 },
    engine: { type: 'triangle', pitch: 3.4 },
    spec: {
      rear: -2.28, front: 2.24, inner: 0.64,
      width: [[-2.28, 0.76], [-2.1, 0.89], [-1.4, 1.01], [-0.5, 0.95], [0.4, 0.92], [1.36, 0.99], [1.85, 0.93], [2.12, 0.8], [2.24, 0.64]],
      shoulder: [[-2.28, 0.75], [-2.05, 0.82], [-1.4, 0.87], [-0.4, 0.78], [0.5, 0.765], [1.0, 0.83], [1.36, 0.845], [1.8, 0.71], [2.1, 0.55], [2.24, 0.45]],
      centre: [[-2.28, 0.81], [-2.0, 0.89], [-1.3, 0.94], [-0.3, 0.92], [0.7, 0.86], [1.36, 0.8], [1.85, 0.68], [2.1, 0.56], [2.24, 0.47]],
      sill: [[-2.28, 0.44], [-1.95, 0.3], [-0.9, 0.17], [1, 0.16], [2.1, 0.17], [2.24, 0.23]],
      crown: 3,
      cabin: {
        from: -2.06, to: 1.32,
        roof: [[-2.06, 0.87], [-1.4, 1.01], [-0.7, 1.14], [-0.05, 1.18], [0.4, 1.12], [0.9, 0.95], [1.32, 0.8]],
        belt: [[-2.06, 0.32], [-1.2, 0.6], [-0.2, 0.77], [0.6, 0.72], [1.32, 0.6]],
        top: [[-2.06, 0.2], [-1.2, 0.41], [-0.2, 0.55], [0.6, 0.57], [1.32, 0.56]],
        glassSide: (z) => z > -0.98 && z < 0.82,
        glassTop: (z) => z > -1.28,
      },
    },
    look: {
      uDoor: v4(0.1, 0.52, 0.7, 0.28), uBonnet: v4(1.6, 0.52, 0.32, 1.26), uInlet: v4(1.0, 0.5, 0.0, 0.0),
      uGrille: v4(0.36, 0.29, 0.3, 0.038), uStyle: v4(0.95, 0, 0, 0.235),
      uHeadA: v4(0, 0.455, 0.56, 0.505), uHeadB: v4(0.56, 0.505, 0.8, 0.63), uHeadR: v4(0.026, 0, 0.0075, 0),
      uTailA: v4(0, 0.735, 0.66, 0.735), uTailB: v4(0.66, 0.735, 0.76, 0.6), uTailR: v4(0.026, 0, 0.01, 0),
      uLow: v3('#000000'), uLowY: -1, uAccent: v3('#19d3b0'),
    },
    extras: 'fin',
  },
];

const PARS = `
  varying vec3 vRest, vRestN;
  uniform vec4 uDoor, uBonnet, uInlet, uGrille, uStyle, uHeadA, uHeadB, uHeadR, uTailA, uTailB, uTailR;
  uniform vec3 uLow, uAccent;
  uniform vec2 uEnds, uLit;
  uniform float uLowY;
  float rbox( vec2 p, vec2 b, float r ) { vec2 q = abs( p ) - b + r; return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r; }
  float bar( vec2 p, vec4 s ) { vec2 e = s.zw - s.xy, w = p - s.xy; return length( w - e * clamp( dot( w, e ) / max( dot( e, e ), 1e-6 ), 0.0, 1.0 ) ); }`;

const DETAIL = `
  {
    float ax = abs( vRest.x );
    vec2 sidePos = vRest.zy;
    vec2 face = vec2( ax, vRest.y );
    float flank = step( 0.42, abs( vRestN.x ) ) * step( 0.55, ax );
    float upper = step( 0.35, vRestN.y );
    float nose = step( uEnds.y - 0.62, vRest.z ) * step( 0.1, vRestN.z );
    float tail = step( vRest.z, uEnds.x + 0.3 ) * step( vRestN.z, - 0.25 );
    float px = max( length( fwidth( vRest ) ), 1e-5 );
    #define CUT( d ) ( ( 1.0 - smoothstep( 0.0025, 0.0025 + max( px, 0.002 ), abs( d ) ) ) * min( 1.0, 0.006 / px ) )
    #define FILL( d ) ( 1.0 - smoothstep( - px * 0.7, px * 0.7, d ) )
    vec4 nz = texture2D( tNoise, vRest.zy * vec2( 0.9, 1.3 ) + vRest.x );

    // Second colour along the flanks with a painted line above it.
    float low = FILL( vRest.y - uLowY ) * step( 0.0, uLowY );
    diffuseColor.rgb = mix( diffuseColor.rgb, uLow, low );
    diffuseColor.rgb = mix( diffuseColor.rgb, uAccent, FILL( abs( vRest.y - uLowY - 0.006 ) - 0.005 ) * step( 0.0, uLowY ) );

    // A tigress's stripes, thick over the haunches and gone by the doors.
    if ( uStyle.z > 0.5 ) {
      vec4 warp = texture2D( tNoise, vRest.zx * vec2( 0.31, 0.45 ) + vRest.y * 0.23 );
      float wave = sin( vRest.z * 21.0 + ax * 5.0 - vRest.y * 9.0 + ( warp.r - 0.5 ) * 16.0 );
      float reach = smoothstep( 0.55, - 1.5, vRest.z ) * 0.62;
      float stripe = smoothstep( 1.0 - reach, 1.0 - reach + 0.12 + px * 9.0, wave * 0.5 + 0.5 ) * step( 0.5, max( flank, upper ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012, 0.009, 0.008 ), stripe * 0.94 );
      metalnessFactor *= 1.0 - stripe;
    }

    // Shut lines and handles.
    float cut = flank * CUT( rbox( sidePos - vec2( uDoor.x - ( sidePos.y - 0.55 ) * 0.16, uDoor.y ), uDoor.zw, 0.09 ) );
    cut = max( cut, upper * CUT( rbox( vec2( ax, vRest.z - uBonnet.x ), uBonnet.yz, 0.14 ) ) * step( uBonnet.w, vRest.z ) );
    cut = max( cut, upper * CUT( rbox( vec2( ax, vRest.z - uEnds.x - 0.42 ), vec2( 0.62, 0.2 ), 0.06 ) ) );
    float handle = rbox( sidePos - vec2( uDoor.x - uDoor.z + 0.17, uDoor.y + uDoor.w - 0.11 ), vec2( 0.09, 0.012 ), 0.011 );
    cut = max( cut, flank * CUT( handle ) );

    // Openings: ducts in the flanks and the grille, set back in the dark behind mesh or upright chrome bars.
    float inlet = uInlet.z > 0.0 ? rbox( sidePos - vec2( uInlet.x + ( sidePos.y - uInlet.y ) * 0.45, uInlet.y ), uInlet.zw, 0.035 ) : 1.0;
    float grille = rbox( vec2( ax - uGrille.x, vRest.y - uGrille.y ), uGrille.zw, min( uGrille.z, uGrille.w ) * uStyle.x );
    float ducts = flank * FILL( inlet );
    float mouth = nose * FILL( grille );
    float hole = max( ducts, mouth );
    vec2 h = ( flank > 0.5 ? sidePos : vRest.xy ) / 0.019;
    h.x += 0.5 * mod( floor( h.y ), 2.0 );
    float mesh = smoothstep( 0.32, 0.42, length( fract( h ) - 0.5 ) ) * min( 1.0, 0.012 / px );
    float slat = abs( fract( vRest.x / 0.052 ) - 0.5 );
    float chrome = uStyle.y * nose * max( mouth * smoothstep( 0.26, 0.2, slat ), FILL( abs( grille - 0.006 ) - 0.011 ) );
    chrome = max( chrome, uStyle.y * flank * FILL( abs( inlet - 0.004 ) - 0.005 ) );
    cut = max( cut, ( 1.0 - uStyle.y ) * max( flank * CUT( inlet - 0.006 ), nose * CUT( grille - 0.006 ) ) * 0.7 );

    // Satin black round the hem, and a coloured line above it.
    float hem = max( flank, max( step( uEnds.y - 0.7, vRest.z ), step( vRest.z, uEnds.x + 0.4 ) ) );
    float skirt = hem * FILL( vRest.y - uStyle.w );
    skirt = max( skirt, tail * FILL( vRest.y - 0.5 ) );
    float pin = flank * FILL( abs( vRest.y - uStyle.w - 0.012 ) - 0.0045 );
    diffuseColor.rgb = mix( diffuseColor.rgb, uAccent, pin );

    // Road film thrown up behind the wheels.
    float splash = exp( - pow( ( vRest.z - 0.85 ) * 3.2, 2.0 ) ) + exp( - pow( ( vRest.z + 1.85 ) * 2.4, 2.0 ) );
    float film = flank * smoothstep( 0.62, 0.16, vRest.y - 0.12 * splash ) * ( 0.25 + 0.75 * nz.g ) * ( 0.18 + 0.4 * splash );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.20, 0.17, 0.135 ), film * 0.5 );
    roughnessFactor = mix( roughnessFactor, 0.85, film * 0.7 );
    coatLeft = 1.0 - film * 0.8;

    float black = max( skirt, hole );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012 ) + 0.05 * hole * mesh, black );
    roughnessFactor = mix( roughnessFactor, 0.55, black );
    metalnessFactor *= 1.0 - black;
    coatLeft *= 1.0 - black;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.82, 0.80, 0.76 ), chrome );
    metalnessFactor = mix( metalnessFactor, 1.0, chrome );
    roughnessFactor = mix( roughnessFactor, 0.12, chrome );
    diffuseColor.rgb *= 1.0 - 0.93 * cut;
    roughnessFactor = mix( roughnessFactor, 0.8, cut );
    coatLeft *= 1.0 - cut;

    // Lamps: a line of light or a ring with a projector in it, under dark glass.
    float hd = min( bar( face, uHeadA ), bar( face, uHeadB ) );
    float td = min( bar( face, uTailA ), bar( face, uTailB ) );
    float headGlass = nose * FILL( hd - uHeadR.x );
    float tailGlass = tail * FILL( td - uTailR.x );
    float cover = max( headGlass, tailGlass );
    float soft = max( px, 0.0015 );
    float headLight = headGlass * max( 1.0 - smoothstep( uHeadR.z, uHeadR.z + soft, abs( hd - uHeadR.y ) ), uHeadR.w * smoothstep( 0.026, 0.018, hd ) );
    float tailLight = tailGlass * max( 1.0 - smoothstep( uTailR.z, uTailR.z + soft, abs( td - uTailR.y ) ), uTailR.w * smoothstep( 0.022, 0.014, td ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.010, 0.011, 0.013 ) + vec3( 0.05, 0.0, 0.0 ) * tailGlass, cover );
    metalnessFactor = mix( metalnessFactor, 0.0, cover );
    roughnessFactor = mix( roughnessFactor, 0.1, cover );
    coatLeft = mix( coatLeft, 1.0, cover );
    lampGlow = headLight * uLit.x * vec3( 1.0, 0.97, 0.92 ) + tailLight * uLit.y * vec3( 1.0, 0.035, 0.02 );
  }`;

// The metal round the worst blow is pushed in and crumpled: xy where it landed, z how hard, w how scraped.
const DENT = `
  uniform vec4 uDent;
  float dentAt( vec3 p ) { return pow( max( 0.0, 1.0 - length( ( p - vec3( uDent.x, 0.62, uDent.y ) ) * vec3( 1.0, 0.75, 1.0 ) ) / ( 0.6 + uDent.z * 0.6 ) ), 1.3 ) * min( 1.0, uDent.z * 3.0 ); }`;

function detailed(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { tNoise: shared.tNoise });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 aRest;\nvarying vec3 vRest, vRestN;\nvarying float vScrape;${DENT}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vRestN = objectNormal;
        float dentK = dentAt( position );
        objectNormal = normalize( objectNormal + dentK * 0.8 * vec3( sin( position.z * 31.0 + position.y * 13.0 ), sin( position.x * 27.0 + position.z * 9.0 ), sin( position.x * 23.0 + position.y * 19.0 ) ) );`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRest = aRest;
        transformed.xz -= normalize( uDent.xy + 0.0001 ) * dentK * ( 0.05 + uDent.z * 0.24 );
        transformed += dentK * 0.03 * sin( position.zxy * 24.0 );
        vScrape = dentK * uDent.w;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${PARS}\nvarying float vScrape;\nuniform float uBurnt;\nvoid main() {\nfloat coatLeft = 1.0;\nvec3 lampGlow = vec3( 0.0 );`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>\n${DETAIL}
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.13, 0.125, 0.12 ), clamp( vScrape * 1.5 - 0.25, 0.0, 0.8 ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012, 0.011, 0.010 ) + 0.02 * vScrape, uBurnt );`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lampGlow;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= coatLeft;\n#endif');
  };
}

const plain = (g) => {
  const flat = g.index ? g.toNonIndexed() : g;
  for (const n of Object.keys(flat.attributes)) if (!['position', 'normal', 'uv'].includes(n)) flat.deleteAttribute(n);
  return flat;
};
const withRest = (g, away = false) => {
  const p = g.attributes.position;
  g.setAttribute('aRest', new THREE.BufferAttribute(away ? new Float32Array(p.count * 3) : p.array.slice(), 3));
  return g;
};

/** Everything on the outside that is not paint or glass: black parts and bright parts. */
function trimOf(d) {
  const black = new GeoBuilder();
  const bright = new GeoBuilder();
  const { spec } = d;
  const [r, f] = [spec.rear, spec.front];
  const K = '#0b0c0e';
  const C = '#15171a'; // carbon
  black.box(1.4, 0.03, 0.34, K, 0, 0.15, f - 0.12);
  for (const s of [-1, 1]) {
    black.box(0.07, 0.07, 1.75, K, s * 0.9, 0.17, 0.04);
    black.box(0.02, 0.1, 0.3, K, s * 0.7, 0.2, f - 0.14);
  }
  black.box(1.2, 0.2, 0.3, K, 0, 0.36, r + 0.13);
  for (let i = -3; i <= 3; i++) black.box(0.018, 0.17, 0.42, C, i * 0.18, 0.26, r + 0.12);
  // Solid between the wheels, so nobody looks straight through the arches.
  for (const z of [d.wheels.front, d.wheels.rear]) black.add(new THREE.CylinderGeometry(0.382, 0.382, 1.26, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0.35, z), '#08090a');
  // Wipers follow the windscreen's rake.
  const { cabin } = spec;
  const foot = cabin.to - 0.05;
  const footY = cabin.roof.at(-1)[1] + 0.035;
  for (const [x0, x1] of [[0.44, -0.08], [-0.12, -0.52]]) black.bar([x0, footY, foot - 0.1], [x1, footY + 0.065, foot - 0.27], 0.008, K, 5);

  const pipe = (x, y, w = 0.048) => {
    bright.add(new THREE.CylinderGeometry(w, w * 0.94, 0.2, 20, 1, true).rotateX(-Math.PI / 2).translate(x, y, r + 0.02), '#b9bdc1');
    bright.add(new THREE.TorusGeometry(w * 0.97, 0.005, 6, 20).translate(x, y, r - 0.08), '#d5d8db');
    black.add(new THREE.CircleGeometry(w * 0.92, 16).rotateY(Math.PI).translate(x, y, r - 0.01), '#050505');
  };
  const foil = new THREE.Shape();
  foil.moveTo(0.17, 0.004);
  foil.quadraticCurveTo(0.1, 0.05, -0.17, 0.055);
  foil.lineTo(-0.17, 0.045);
  foil.quadraticCurveTo(0.08, 0, 0.17, 0.004);
  if (d.extras === 'wing') {
    for (const x of [-0.17, -0.057, 0.057, 0.17]) pipe(x, 0.6, 0.045);
    black.put(new THREE.ExtrudeGeometry(foil, { depth: 1.78, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.89).rotateY(-Math.PI / 2), C, 0, 1.17, r + 0.16);
    for (const s of [-1, 1]) {
      black.box(0.016, 0.14, 0.37, C, s * 0.895, 1.17, r + 0.16);
      // Swan necks reach over the wing and hold it from above.
      black.bar([s * 0.4, 0.9, r + 0.42], [s * 0.4, 1.25, r + 0.3], 0.017, C, 6);
      black.bar([s * 0.4, 1.25, r + 0.3], [s * 0.4, 1.2, r + 0.14], 0.017, C, 6);
      black.box(0.3, 0.014, 0.12, C, s * 0.88, 0.32, f - 0.3, 0.25, 0, s * 0.25); // canards
      black.box(0.24, 0.014, 0.1, C, s * 0.9, 0.42, f - 0.38, 0.3, 0, s * 0.25);
    }
    for (let i = 0; i < 6; i++) black.box(0.78 - i * 0.04, 0.015, 0.06, K, 0, 1.105 - i * 0.026, -0.66 - i * 0.12, 0.25, 0, 0); // engine slats
    // Roof scoop.
    black.box(0.34, 0.07, 0.34, K, 0, 1.128, -0.36, -0.12);
  } else if (d.extras === 'chrome') {
    for (const s of [-1, 1]) {
      pipe(s * 0.5, 0.37, 0.046);
      pipe(s * 0.6, 0.37, 0.046);
      // Bright line round the side windows and along the sill.
      const pts = [[-1.32, 0.94], [-1.05, 1.13], [-0.6, 1.21], [-0.2, 1.185], [0.12, 1.06], [0.34, 0.935]];
      const top = [[-1.32, 0.71], [-1.05, 0.635], [-0.6, 0.6], [-0.2, 0.6], [0.12, 0.65], [0.34, 0.735]];
      for (let i = 0; i < pts.length - 1; i++) bright.bar([s * (top[i][1] + 0.005), pts[i][1], pts[i][0]], [s * (top[i + 1][1] + 0.005), pts[i + 1][1], pts[i + 1][0]], 0.009, '#d8d4c8', 5);
      bright.box(0.012, 0.016, 1.7, '#d8d4c8', s * 0.925, 0.235, 0.04);
    }
    // Mascot: a little brass bird on the bonnet.
    bright.put(new THREE.SphereGeometry(0.026, 12, 8), '#d9b867', 0, 0.8, f - 0.26, 0, 0, 0, 0.7, 0.7, 1.6);
    for (const s of [-1, 1]) bright.put(new THREE.SphereGeometry(0.03, 10, 6), '#d9b867', s * 0.022, 0.822, f - 0.29, 0.5, 0, s * 0.5, 0.2, 1, 1.3);
  } else {
    // A fin down the spine and a blade across the tail.
    const fin = new THREE.Shape();
    fin.moveTo(0.35, 0);
    fin.lineTo(-1.3, -0.3);
    fin.lineTo(-1.36, -0.13);
    fin.quadraticCurveTo(-0.6, 0.05, 0.35, 0);
    black.put(new THREE.ExtrudeGeometry(fin, { depth: 0.016, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.008).rotateY(-Math.PI / 2), C, 0, 1.13, -0.78);
    black.put(new THREE.ExtrudeGeometry(foil, { depth: 1.56, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.78).rotateY(-Math.PI / 2), C, 0, 0.94, r + 0.14);
    for (const s of [-1, 1]) black.box(0.02, 0.12, 0.16, C, s * 0.5, 0.9, r + 0.18, -0.2);
  }
  return { black, bright };
}

/** One rival's bodywork: a group that lies on the road with the sprung body in it. */
class Shell {
  constructor(scene, d, mats) {
    this.design = d;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    scene.add(this.root);
    this.dent = new THREE.Vector4(0, 0, 0, 0);
    this.lit = new THREE.Vector2(1.1, 0.5);
    this.burnt = { value: 0 };
    const look = Object.fromEntries(Object.entries(d.look).map(([k, value]) => [k, { value }]));
    const paint = (this.paint = new THREE.MeshPhysicalMaterial({ color: d.paint, metalness: d.metal, roughness: 0.27, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25 }));
    detailed(paint, { ...look, uDent: { value: this.dent }, uBurnt: this.burnt, uLit: { value: this.lit }, uEnds: { value: new THREE.Vector2(d.spec.rear, d.spec.front) } });
    weather(paint, 'gloss');

    const add = (g, m) => {
      const x = new THREE.Mesh(g, m);
      x.castShadow = x.receiveShadow = true;
      this.body.add(x);
      return x;
    };
    const arch = { y: 0.35, arch: 0.385 };
    const parts = buildBody({ ...d.spec, wheels: [{ z: d.wheels.front, ...arch }, { z: d.wheels.rear, ...arch }] });
    const skin = withRest(mergeGeometries(parts.paint.map(plain), false));
    const { cabin } = d.spec;
    const mz = cabin.to - 0.56;
    const ears = new GeoBuilder();
    for (const s of [-1, 1]) {
      ears.put(new THREE.SphereGeometry(0.1, 12, 8), '#fff', s * 0.99, 0.95, mz, 0, 0, 0, 1.2, 0.62, 0.8);
      ears.box(0.24, 0.024, 0.06, '#fff', s * 0.87, 0.89, mz, 0, 0, s * 0.5);
    }
    add(mergeGeometries([skin, withRest(plain(ears.build()), true)], false), paint);
    add(mergeGeometries(parts.glass.map(plain), false), mats.glass);
    const { black, bright } = trimOf(d);
    for (const g of parts.dark) black.add(g, '#0b0c0e');
    add(black.build(), mats.dark);
    add(bright.empty ? new GeoBuilder().box(0.1, 0.02, 0.01, '#999', 0, 0.3, d.spec.rear).build() : bright.build(), mats.chrome);

    const plate = textPanel(256, 64, { bg: '#f4f4ef', border: '#22252a', items: [{ text: d.plate, size: 40, y: 0.55, color: '#15181d', max: 0.86 }] });
    const quads = mergeGeometries([
      new THREE.PlaneGeometry(0.5, 0.125).rotateY(Math.PI).translate(0, d.extras === 'wing' ? 0.5 : 0.56, d.spec.rear - 0.02),
      new THREE.PlaneGeometry(0.44, 0.11).translate(0, d.extras === 'chrome' ? 0.235 : 0.2, d.spec.front + 0.05),
    ], false);
    add(quads, new THREE.MeshStandardMaterial({ map: plate, roughness: 0.5 })).castShadow = false;
  }
}

/** Draws all three. Wheels, contact shadows and pools of light are shared between them, one draw call each. */
export class RivalFleet {
  /** wheel: what wheelParts() made for the player's car. */
  constructor(scene, tex, wheel) {
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x07090d, metalness: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.4 });
    const chrome = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.95, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
    const dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
    for (const m of [glass, chrome]) weather(m, 'gloss');
    this.shells = RIVALS.map((d) => new Shell(scene, d, { glass, chrome, dark }));
    this.shiny = [glass, ...this.shells.map((s) => s.paint)];

    const many = (g, m, n, cast) => {
      const x = new THREE.InstancedMesh(g, m, n);
      x.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      x.frustumCulled = false;
      x.castShadow = !!cast;
      x.receiveShadow = !m.transparent;
      scene.add(x);
      return x;
    };
    const count = RIVALS.length;
    const alloy = weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.9 }), 'gloss');
    this.wheels = wheel.turning.map(([g, m, cast], i) => many(g, i === 1 ? alloy : m.clone(), count * 4, cast));
    this.calipers = many(wheel.caliper, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), count * 4, false);
    RIVALS.forEach((d, i) => {
      for (let k = 0; k < 4; k++) {
        this.wheels[1].setColorAt(i * 4 + k, v3(d.rims));
        this.calipers.setColorAt(i * 4 + k, v3(d.caliper));
      }
    });

    const flat = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.contact = many(flat(), new THREE.MeshBasicMaterial({ map: tex.softDisc, color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), count, false);
    this.contact.renderOrder = 1;
    // Headlight in front and red spill behind.
    this.pools = many(flat(), new THREE.MeshBasicMaterial({ map: tex.glow, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), count * 2, false);
    this.pools.renderOrder = 2;
    for (let i = 0; i < count * 2; i++) this.pools.setColorAt(i, new THREE.Color(0));
    this.flames = this.shells.map((s) => {
      const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0x3f8dff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
      f.position.set(0, 0.45, s.design.spec.rear - 0.25);
      f.visible = false;
      s.body.add(f);
      return f;
    });
    this.m = new THREE.Matrix4();
    this.n = new THREE.Matrix4();
    this.c = new THREE.Color();
    this.spin = RIVALS.map(() => 0);
  }

  /** What moves by itself, for the shadows of the streetlamps. */
  get movers() {
    return [...this.shells.map((s) => s.root), ...this.wheels, this.calipers];
  }

  get decals() {
    return [this.contact, this.pools, ...this.flames];
  }

  setQuality(q) {
    for (const m of this.shiny) {
      m.clearcoat = q.clearcoat ? 1 : 0;
      m.needsUpdate = true;
    }
  }

  /** p: an interpolated snapshot of the physics. dark: 0 by day to 1 at night. */
  place(i, p, dt, { lamps, dark, nitro }) {
    const { m, n } = this;
    const s = this.shells[i];
    const d = s.design;
    const { root, body } = s;
    root.position.set(p.x, p.y + (p.lift || 0), p.z);
    root.rotation.set(0, 0, 0);
    root.rotateY(p.heading);
    root.rotateX(-Math.atan(p.slope) + (p.tumble || 0));
    if (p.lean) root.rotateZ(p.lean);
    body.rotation.set(p.pitch, 0, p.roll);
    body.position.y = p.heave;
    root.updateMatrix();
    this.spin[i] = (this.spin[i] + (p.vf / WHEEL) * dt) % (Math.PI * 2);
    let k = i * 4;
    for (const front of [true, false]) {
      for (const side of [1, -1]) {
        // The outside of a wheel faces its own +x: on the right it is turned round.
        const turn = (front ? p.steerAngle : 0) + (side < 0 ? Math.PI : 0);
        n.makeTranslation(side * d.wheels.track, WHEEL, front ? d.wheels.front : d.wheels.rear).multiply(m.makeRotationY(turn)).premultiply(root.matrix);
        this.calipers.setMatrixAt(k, front === side > 0 ? n.clone().multiply(m.makeRotationX(Math.PI)) : n);
        n.multiply(m.makeRotationX((!front && p.handbrake ? 0 : this.spin[i]) * side));
        for (const w of this.wheels) w.setMatrixAt(k, n);
        k++;
      }
    }
    const brake = p.braking ? 1 : 0;
    const alive = 1 - s.burnt.value;
    s.lit.set((lamps ? 5 : 1.1) * alive, ((lamps ? 1.5 : 0.5) + brake * 2.6) * alive);

    const lay = (mesh, at, w, l, z) => mesh.setMatrixAt(at, n.makeTranslation(0, 0.035, z).multiply(m.makeScale(w, 1, l)).premultiply(root.matrix));
    const flat = p.lift > 0.02 ? 0 : 1; // no contact shadow in the air
    lay(this.contact, i, 2.5 * flat, 5.3 * flat, 0);
    lay(this.pools, i * 2, 10, 28, 14.5);
    lay(this.pools, i * 2 + 1, 5, 5, -3.7);
    const night = lamps ? dark * alive : 0;
    this.pools.setColorAt(i * 2, this.c.setRGB(1, 0.87, 0.63).multiplyScalar(0.2 * night));
    this.pools.setColorAt(i * 2 + 1, this.c.setRGB(1, 0.02, 0.005).multiplyScalar(night * (0.12 + brake * 0.2)));
    this.night = Math.max(i ? this.night : 0, night);

    const f = this.flames[i];
    f.visible = nitro && !d.name.startsWith('Jonaki');
    if (f.visible) {
      f.material.opacity = 0.5 + Math.random() * 0.3;
      f.scale.setScalar(1.7 + Math.random() * 0.5);
    }
  }

  /** A rival burns out, or is as new again. */
  burn(i, on) {
    const s = this.shells[i];
    if (!!s.burnt.value === on) return;
    s.burnt.value = on ? 1 : 0;
    char(s.paint, on);
  }

  /** Call once after all of them are placed. */
  done() {
    this.pools.visible = this.night > 0;
    for (const x of [...this.wheels, this.calipers, this.contact, this.pools]) x.instanceMatrix.needsUpdate = true;
    this.pools.instanceColor.needsUpdate = true;
  }
}
