// How the cars in designs.js look when a rival drives them, and most of how they look when the player does.
// Bodies come from the same loft. One shader cuts the lamps, grilles and shut lines into all of them.

import * as THREE from 'three';
import { mergeGeometries } from 'three';
import { GeoBuilder } from '../world/geometry.js';
import { shared, weather } from '../world/shading.js';
import { textPanel } from '../world/textures.js';
import { buildBody } from './bodywork.js';
import { char } from './damage.js';

const WHEEL = 0.345;
const RIVALS = 3;

const PARS = `
  varying vec3 vRest, vRestN;
  uniform vec4 uDoor, uBonnet, uInlet, uGrille, uStyle, uHeadA, uHeadB, uHeadR, uTailA, uTailB, uTailR;
  uniform vec3 uLow, uAccent;
  uniform vec2 uEnds, uTurn;
  uniform vec4 uLit; // head left, right, tail left, right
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
    // The outer end of each lamp turns amber to indicate.
    float left = step( 0.0, vRest.x );
    float blink = mix( uTurn.y, uTurn.x, left );
    lampGlow = headLight * mix( mix( uLit.y, uLit.x, left ) * vec3( 1.0, 0.97, 0.92 ), vec3( 5.0, 1.9, 0.1 ), blink * step( 0.677, ax ) );
    lampGlow += tailLight * mix( mix( uLit.w, uLit.z, left ) * vec3( 1.0, 0.035, 0.02 ), vec3( 5.0, 1.9, 0.1 ), blink * step( 0.535, ax ) );
  }`;

// The metal round the worst blow is pushed in and crumpled: xy where it landed, z how hard, w how scraped.
const DENT = `
  uniform vec4 uDent;
  float dentAt( vec3 p ) { return pow( max( 0.0, 1.0 - length( ( p - vec3( uDent.x, 0.62, uDent.y ) ) * vec3( 1.0, 0.75, 1.0 ) ) / ( 0.6 + uDent.z * 0.6 ) ), 1.3 ) * min( 1.0, uDent.z * 3.0 ); }`;

/** Cuts a design's details into its paint. uniforms: its look, and uDent, uBurnt, uLit, uTurn and uEnds. */
export function detailed(material, uniforms) {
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

export const plain = (g) => {
  const flat = g.index ? g.toNonIndexed() : g;
  for (const n of Object.keys(flat.attributes)) if (!['position', 'normal', 'uv'].includes(n)) flat.deleteAttribute(n);
  return flat;
};
export const withRest = (g, away = false) => {
  const p = g.attributes.position;
  g.setAttribute('aRest', new THREE.BufferAttribute(away ? new Float32Array(p.count * 3) : p.array.slice(), 3));
  return g;
};

/** Everything on the outside that is not paint or glass: black parts, bright parts and, if apart, the wing by itself. */
export function trimOf(d, apart = false) {
  const black = new GeoBuilder();
  const wing = apart ? new GeoBuilder() : black;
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
    wing.put(new THREE.ExtrudeGeometry(foil, { depth: 1.78, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.89).rotateY(-Math.PI / 2), C, 0, 1.17, r + 0.16);
    for (const s of [-1, 1]) {
      wing.box(0.016, 0.14, 0.37, C, s * 0.895, 1.17, r + 0.16);
      // Swan necks reach over the wing and hold it from above.
      wing.bar([s * 0.4, 0.9, r + 0.42], [s * 0.4, 1.25, r + 0.3], 0.017, C, 6);
      wing.bar([s * 0.4, 1.25, r + 0.3], [s * 0.4, 1.2, r + 0.14], 0.017, C, 6);
      black.box(0.3, 0.014, 0.12, C, s * 0.88, 0.32, f - 0.3, 0.25, 0, s * 0.25); // canards
      black.box(0.24, 0.014, 0.1, C, s * 0.9, 0.42, f - 0.38, 0.3, 0, s * 0.25);
    }
    for (let i = 0; i < 6; i++) black.box(0.78 - i * 0.04, 0.015, 0.06, K, 0, 1.105 - i * 0.026, -0.66 - i * 0.12, 0.25, 0, 0); // engine slats
    // Roof scoop.
    black.box(0.34, 0.07, 0.34, K, 0, 1.128, -0.36, -0.12);
  } else if (d.extras === 'spoiler') {
    for (const s of [-1, 1]) for (const [x, y] of d.pipes) pipe(s * x, y);
    wing.put(new THREE.ExtrudeGeometry(foil, { depth: 1.62, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.81).rotateY(-Math.PI / 2), C, 0, 1.13, r + 0.18);
    for (const s of [-1, 1]) {
      wing.box(0.016, 0.13, 0.36, C, s * 0.815, 1.135, r + 0.17);
      wing.box(0.025, 0.24, 0.12, C, s * 0.42, 1.04, r + 0.24, -0.25);
    }
    for (let i = 0; i < 5; i++) black.box(0.9 - i * 0.05, 0.015, 0.05, K, 0, 1.13 - i * 0.04, -0.98 - i * 0.12, 0.3);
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
    wing.put(new THREE.ExtrudeGeometry(foil, { depth: 1.56, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.78).rotateY(-Math.PI / 2), C, 0, 0.94, r + 0.14);
    for (const s of [-1, 1]) wing.box(0.02, 0.12, 0.16, C, s * 0.5, 0.9, r + 0.18, -0.2);
  }
  return { black, bright, wing };
}

/** One wing mirror, s: 1 left, -1 right. */
export function mirrorOf(d, s) {
  const z = d.spec.cabin.to - 0.56;
  const b = new GeoBuilder();
  b.put(new THREE.SphereGeometry(0.1, 12, 8), '#fff', s * 0.99, 0.95, z, 0, 0, 0, 1.2, 0.62, 0.8);
  b.box(0.24, 0.024, 0.06, '#fff', s * 0.87, 0.89, z, 0, 0, s * 0.5);
  return withRest(plain(b.build()), true);
}

export function platesOf(d) {
  return mergeGeometries([
    new THREE.PlaneGeometry(0.5, 0.125).rotateY(Math.PI).translate(0, d.extras === 'wing' ? 0.5 : 0.56, d.spec.rear - 0.02),
    new THREE.PlaneGeometry(0.44, 0.11).translate(0, d.extras === 'chrome' ? 0.235 : 0.2, d.spec.front + 0.05),
  ], false);
}

export const bodyOf = (d) => {
  const arch = { y: 0.35, arch: 0.385 };
  return buildBody({ ...d.spec, wheels: [{ z: d.wheels.front, ...arch }, { z: d.wheels.rear, ...arch }] });
};

/** One rival's bodywork: a group that lies on the road with the sprung body in it. */
class Shell {
  constructor(scene, d, mats) {
    this.design = d;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    scene.add(this.root);
    this.dent = new THREE.Vector4(0, 0, 0, 0);
    this.lit = new THREE.Vector4(1.1, 1.1, 0.5, 0.5);
    this.burnt = { value: 0 };
    const look = Object.fromEntries(Object.entries(d.look).map(([k, value]) => [k, { value }]));
    const paint = (this.paint = new THREE.MeshPhysicalMaterial({ color: d.paint, metalness: d.metal, roughness: 0.27, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25 }));
    detailed(paint, { ...look, uDent: { value: this.dent }, uBurnt: this.burnt, uLit: { value: this.lit }, uTurn: { value: new THREE.Vector2() }, uEnds: { value: new THREE.Vector2(d.spec.rear, d.spec.front) } });
    weather(paint, 'gloss');

    const add = (g, m) => {
      const x = new THREE.Mesh(g, m);
      x.castShadow = x.receiveShadow = true;
      this.body.add(x);
      return x;
    };
    const parts = bodyOf(d);
    const skin = withRest(mergeGeometries(parts.paint.map(plain), false));
    add(mergeGeometries([skin, mirrorOf(d, 1), mirrorOf(d, -1)], false), paint);
    add(mergeGeometries(parts.glass.map(plain), false), mats.glass);
    const { black, bright } = trimOf(d);
    for (const g of parts.dark) black.add(g, '#0b0c0e');
    add(black.build(), mats.dark);
    add(bright.empty ? new GeoBuilder().box(0.1, 0.02, 0.01, '#999', 0, 0.3, d.spec.rear).build() : bright.build(), mats.chrome);

    const plate = textPanel(256, 64, { bg: '#f4f4ef', border: '#22252a', items: [{ text: d.plate, size: 40, y: 0.55, color: '#15181d', max: 0.86 }] });
    add(platesOf(d), new THREE.MeshStandardMaterial({ map: plate, roughness: 0.5 })).castShadow = false;
  }
}

/** Draws the three rivals. Wheels, contact shadows and pools of light are shared between them, one draw call each. */
export class RivalFleet {
  /** wheel: what wheelParts() made for the player's car. designs: who drives what. */
  constructor(scene, tex, wheel, designs) {
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x07090d, metalness: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.4 });
    const chrome = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.95, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
    const dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
    for (const m of [glass, chrome]) weather(m, 'gloss');
    this.built = new Map();
    this.shiny = [glass];
    this.coat = 1;
    this.make = (d) => {
      const s = new Shell(scene, d, { glass, chrome, dark });
      s.paint.clearcoat = this.coat;
      this.shiny.push(s.paint);
      this.built.set(d.id, s);
      return s;
    };
    this.shells = [];

    const many = (g, m, n, cast) => {
      const x = new THREE.InstancedMesh(g, m, n);
      x.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      x.frustumCulled = false;
      x.castShadow = !!cast;
      x.receiveShadow = !m.transparent;
      scene.add(x);
      return x;
    };
    const count = RIVALS;
    const alloy = weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.9 }), 'gloss');
    this.wheels = wheel.turning.map(([g, m, cast], i) => many(g, i === 1 ? alloy : m.clone(), count * 4, cast));
    this.calipers = many(wheel.caliper, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), count * 4, false);

    const flat = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.contact = many(flat(), new THREE.MeshBasicMaterial({ map: tex.softDisc, color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), count, false);
    this.contact.renderOrder = 1;
    // Headlight in front and red spill behind.
    this.pools = many(flat(), new THREE.MeshBasicMaterial({ map: tex.glow, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), count * 2, false);
    this.pools.renderOrder = 2;
    for (let i = 0; i < count * 2; i++) this.pools.setColorAt(i, new THREE.Color(0));
    this.flames = designs.map(() => {
      const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0x3f8dff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
      f.visible = false;
      return f;
    });
    this.m = new THREE.Matrix4();
    this.n = new THREE.Matrix4();
    this.c = new THREE.Color();
    this.spin = designs.map(() => 0);
    this.field(designs);
  }

  /** Builds the bodies of these that are not there yet, unseen, and returns them. */
  build(designs) {
    return designs.filter((d) => !this.built.has(d.id)).map((d) => {
      const { root } = this.make(d);
      root.visible = false;
      return root;
    });
  }

  /** Puts these three on the grid. */
  field(designs) {
    this.build(designs);
    // All of them off first: a car may only be moving to another place.
    for (const s of this.shells) s.root.visible = false;
    designs.forEach((d, i) => {
      const s = (this.shells[i] = this.built.get(d.id));
      s.root.visible = true;
      this.flames[i].position.set(0, 0.45, d.spec.rear - 0.25);
      s.body.add(this.flames[i]);
      for (let k = 0; k < 4; k++) {
        this.wheels[1].setColorAt(i * 4 + k, this.c.set(d.rims));
        this.calipers.setColorAt(i * 4 + k, this.c.set(d.caliper));
      }
    });
    this.wheels[1].instanceColor.needsUpdate = this.calipers.instanceColor.needsUpdate = true;
  }

  /** What moves by itself, for the shadows of the streetlamps. */
  get movers() {
    return [...this.shells.map((s) => s.root), ...this.wheels, this.calipers];
  }

  get decals() {
    return [this.contact, this.pools, ...this.flames];
  }

  setQuality(q) {
    this.coat = q.clearcoat ? 1 : 0;
    for (const m of this.shiny) {
      m.clearcoat = this.coat;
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
    const head = (lamps ? 5 : 1.1) * alive;
    const tail = ((lamps ? 1.5 : 0.5) + brake * 2.6) * alive;
    s.lit.set(head, head, tail, tail);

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
    f.visible = nitro && !d.electric;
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
