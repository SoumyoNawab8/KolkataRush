// The fine work on the player's car: shut lines, lamp units, grilles and road dirt cut into the bodywork by its
// shader, and wheels with treaded tyres, drilled discs and forged spokes.

import * as THREE from 'three';
import { GeoBuilder } from '../world/geometry.js';
import { shared } from '../world/shading.js';

const DETAIL = `
  {
    float ax = abs( vRest.x );
    vec2 sidePos = vRest.zy;
    float flank = step( 0.42, abs( vRestN.x ) ) * step( 0.55, ax );
    float upper = step( 0.35, vRestN.y );
    float px = max( length( fwidth( vRest ) ), 1e-5 );
    #define CUT( d ) ( ( 1.0 - smoothstep( 0.0025, 0.0025 + max( px, 0.002 ), abs( d ) ) ) * min( 1.0, 0.006 / px ) )
    #define FILL( d ) ( 1.0 - smoothstep( - px * 0.7, px * 0.7, d ) )

    // Shut lines.
    float cut = 0.0;
    float door = rbox( sidePos - vec2( 0.02 - ( sidePos.y - 0.55 ) * 0.16, 0.55 ), vec2( 0.64, 0.29 ), 0.09 );
    cut = max( cut, flank * CUT( door ) );
    cut = max( cut, flank * step( 1.72, vRest.z ) * CUT( vRest.y - 0.455 ) );
    cut = max( cut, flank * step( vRest.z, -1.72 ) * CUT( vRest.y - 0.56 ) );
    cut = max( cut, upper * CUT( rbox( vRest.xz - vec2( 0.0, 1.36 ), vec2( 0.64, 0.50 ), 0.12 ) ) * step( 0.95, vRest.z ) );
    cut = max( cut, upper * CUT( rbox( vRest.xz - vec2( 0.0, -1.84 ), vec2( 0.66, 0.16 ), 0.05 ) ) );
    // Fuel cap on the right flank, door handles on both.
    float cap = length( sidePos - vec2( -0.955, 0.735 ) ) - 0.058;
    cut = max( cut, flank * step( vRest.x, 0.0 ) * CUT( cap ) );
    float handle = rbox( sidePos - vec2( -0.44, 0.675 ), vec2( 0.088, 0.017 ), 0.016 );
    cut = max( cut, flank * CUT( handle ) );
    float recess = flank * FILL( handle + 0.004 ) * smoothstep( 0.0, 0.02, 0.683 - sidePos.y );

    // Openings: intake behind the door, ducts in the front bumper. Honeycomb mesh set back in the dark.
    float inlet = max( rbox( sidePos - vec2( -0.80 + ( sidePos.y - 0.56 ) * 0.35, 0.555 ), vec2( 0.075, 0.105 ), 0.03 ), 0.62 - ax );
    float hole = flank * FILL( inlet );
    float duct = rbox( vec2( ax - 0.60, vRest.y - 0.315 ), vec2( 0.085, 0.05 ), 0.03 );
    float ahead = step( 2.0, vRest.z );
    hole = max( hole, ahead * FILL( duct ) );
    float lip = max( flank * CUT( inlet - 0.006 ), ahead * CUT( duct - 0.006 ) );
    vec2 h = ( flank > 0.5 ? sidePos : vRest.xy ) / 0.017;
    h.x += 0.5 * mod( floor( h.y ), 2.0 );
    float mesh = smoothstep( 0.32, 0.42, length( fract( h ) - 0.5 ) ) * min( 1.0, 0.012 / px );

    // Satin black along the sills and under the chin.
    float skirt = max( flank * FILL( vRest.y - 0.235 ), step( 1.6, vRest.z ) * FILL( vRest.y - 0.25 ) );
    skirt = max( skirt, step( vRest.z, -1.9 ) * FILL( vRest.y - 0.47 ) );

    // Headlamps: a dark glass cover, two projectors behind it and a strip of daytime light round its edge.
    vec2 lp = vec2( ax, vRest.z );
    float lens = lampShape( lp );
    float cover = step( 1.5, vRest.z ) * step( 0.40, vRest.y ) * FILL( lens );
    float side = step( 0.0, vRest.x );
    vec3 beamCol = mix( uHeadR, uHeadL, side );
    vec3 turnCol = mix( uTurnR, uTurnL, side );
    float bowl = 0.0;
    float bulb = 0.0;
    for ( int i = 0; i < 2; i ++ ) {
      float r = length( ( lp - ( i == 0 ? vec2( 0.475, 2.045 ) : vec2( 0.620, 1.960 ) ) ) * vec2( 1.0, 0.8 ) );
      bowl = max( bowl, smoothstep( 0.050, 0.046, r ) * smoothstep( 0.030, 0.036, r ) );
      bulb = max( bulb, smoothstep( 0.031, 0.024, r ) );
    }
    float strip = smoothstep( 0.010, 0.006, abs( lens + 0.017 ) ) * step( 1.80, vRest.z + ax * 0.2 );
    float turn = smoothstep( 0.010, 0.006, abs( lens + 0.017 ) ) * step( vRest.z + ax * 0.2, 1.99 ) * step( 0.55, ax );

    // Road film thrown up behind the wheels and along the sills.
    vec4 nz = texture2D( tNoise, vRest.zy * vec2( 0.9, 1.3 ) + vRest.x );
    float splash = exp( - pow( ( vRest.z - 0.85 ) * 3.2, 2.0 ) ) + exp( - pow( ( vRest.z + 1.85 ) * 2.4, 2.0 ) );
    float film = flank * smoothstep( 0.62, 0.16, vRest.y - 0.12 * splash ) * ( 0.25 + 0.75 * nz.g ) * ( 0.30 + 0.45 * splash );
    film = max( film, step( vRest.z, -2.0 ) * smoothstep( 0.8, 0.3, vRest.y ) * 0.30 * nz.g );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.20, 0.17, 0.135 ), film * 0.55 );
    roughnessFactor = mix( roughnessFactor, 0.85, film * 0.7 );
    coatLeft = 1.0 - film * 0.8;

    float black = max( max( skirt, hole ), recess * 0.8 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012 ) + 0.05 * hole * mesh, black );
    roughnessFactor = mix( roughnessFactor, 0.55, black );
    metalnessFactor *= 1.0 - black;
    coatLeft *= 1.0 - black;
    diffuseColor.rgb *= 1.0 - 0.93 * max( cut, lip * 0.6 );
    roughnessFactor = mix( roughnessFactor, 0.8, cut );
    coatLeft *= 1.0 - cut;

    diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( 0.010, 0.011, 0.013 ), vec3( 0.85 ), bowl ), cover );
    metalnessFactor = mix( metalnessFactor, bowl, cover );
    roughnessFactor = mix( roughnessFactor, 0.12, cover );
    coatLeft = mix( coatLeft, 1.0, cover );
    lampGlow = cover * ( beamCol * ( bulb * 1.5 + strip * 0.8 ) * ( 1.0 - turn * step( 0.5, turnCol.r ) ) + turnCol * turn * step( 0.5, turnCol.r ) );
    lampGlow *= 1.0 - step( 0.5, turnCol.r ) * strip * 0.7;
  }`;

/** Cuts the details above into the paint. lamps: { headL, headR, turnL, turnR } colours read every frame. */
export function detailPaint(material, lamps) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uHeadL: { value: lamps.headL }, uHeadR: { value: lamps.headR }, uTurnL: { value: lamps.turnL }, uTurnR: { value: lamps.turnR }, tNoise: shared.tNoise });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRest;\nvarying vec3 vRest, vRestN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = aRest;\nvRestN = objectNormal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `
        varying vec3 vRest, vRestN;
        uniform vec3 uHeadL, uHeadR, uTurnL, uTurnR;
        float rbox( vec2 p, vec2 b, float r ) { vec2 q = abs( p ) - b + r; return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r; }
        float lampShape( vec2 p ) {
          vec2 v[ 5 ] = vec2[ 5 ]( vec2( 0.34, 2.12 ), vec2( 0.60, 2.09 ), vec2( 0.82, 1.72 ), vec2( 0.76, 1.70 ), vec2( 0.50, 1.93 ) );
          float d = dot( p - v[ 0 ], p - v[ 0 ] );
          float s = 1.0;
          for ( int i = 0, j = 4; i < 5; j = i, i ++ ) {
            vec2 e = v[ j ] - v[ i ];
            vec2 w = p - v[ i ];
            vec2 b = w - e * clamp( dot( w, e ) / dot( e, e ), 0.0, 1.0 );
            d = min( d, dot( b, b ) );
            bvec3 c = bvec3( p.y >= v[ i ].y, p.y < v[ j ].y, e.x * w.y > e.y * w.x );
            if ( all( c ) || all( not( c ) ) ) s = - s;
          }
          return s * sqrt( d ) - 0.018;
        }
        void main() {
          float coatLeft = 1.0;
          vec3 lampGlow = vec3( 0.0 );`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>\n${DETAIL}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lampGlow;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= coatLeft;\n#endif');
  };
}

/** Remembers where every vertex was before the first dent. */
export function rest(geometry, away = false) {
  const p = geometry.attributes.position;
  geometry.setAttribute('aRest', new THREE.BufferAttribute(away ? new Float32Array(p.count * 3).fill(0) : new Float32Array(p.array), 3));
  return geometry;
}

const paintOn = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};

/** Tyre seen flat: outer wall, tread, inner wall from bottom to top. Grey is height. */
function tyreRelief() {
  return paintOn(2048, 256, (g, w, h) => {
    g.fillStyle = '#7a7a7a';
    g.fillRect(0, 0, w, h);
    const wall = h * 0.3;
    // Tread: three grooves round the tyre, slanted sipes across the blocks.
    g.fillStyle = '#b4b4b4';
    g.fillRect(0, wall, w, h - wall * 2);
    g.strokeStyle = '#1a1a1a';
    g.lineWidth = 3.4;
    for (let i = 0; i < 72; i++) {
      const x = (i / 72) * w;
      for (const o of [0, w]) {
        g.beginPath();
        g.moveTo(x - o, wall - 4);
        g.quadraticCurveTo(x + 9 - o, h * 0.42, x + 26 - o, h * 0.47);
        g.moveTo(x + 12 - o, h - wall + 4);
        g.quadraticCurveTo(x + 21 - o, h * 0.58, x + 38 - o, h * 0.53);
        g.stroke();
      }
    }
    g.fillStyle = '#121212';
    for (const y of [0.4, 0.5, 0.6]) g.fillRect(0, h * y - 3.5, w, 7);
    for (const y of [0.03, 0.27, 0.73, 0.97]) {
      g.fillStyle = '#a8a8a8';
      g.fillRect(0, h * y - 1, w, 2);
    }
    g.fillStyle = '#e8e8e8';
    g.font = '700 34px "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < 2; i++) {
      for (const [y, flip] of [[0.15, 1], [0.85, -1]]) {
        g.save();
        g.translate(((i + 0.5) / 2) * w, h * y);
        g.scale(flip, 1);
        g.fillText('HOOGHLY  GT', -170, 0);
        g.font = '600 22px "Arial Narrow", Arial, sans-serif';
        g.fillText('245 / 40 ZR 19   ·   TUBELESS', 190, 0);
        g.font = '700 34px "Arial Narrow", Arial, sans-serif';
        g.restore();
      }
    }
  });
}

/** Cast-iron face, turned by the pads and drilled. */
function discFace() {
  const t = paintOn(256, 256, (g, w) => {
    g.fillStyle = '#8f9498';
    g.fillRect(0, 0, w, w);
    g.translate(w / 2, w / 2);
    for (let r = 50; r < 126; r += 1.5) {
      const v = 120 + ((r * 7919) % 60);
      g.strokeStyle = `rgba(${v},${v},${v + 4},.5)`;
      g.beginPath();
      g.arc(0, 0, r, 0, 7);
      g.stroke();
    }
    g.fillStyle = '#17181a';
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2 + (i % 3) * 0.12;
      const r = 70 + (i % 3) * 20;
      g.beginPath();
      g.arc(Math.cos(a) * r, Math.sin(a) * r, 3.6, 0, 7);
      g.fill();
    }
    g.fillStyle = '#2b2d30';
    g.beginPath();
    g.arc(0, 0, 50, 0, 7);
    g.fill();
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Parts of a wheel whose outside faces +x: [{ geometry, material, turns }]. */
export function wheelParts(radius, gloss) {
  const relief = tyreRelief();
  const R = radius;
  const pts = [[0.236, -0.118, 0], [0.262, -0.134, 0.08], [0.30, -0.138, 0.2], [R - 0.014, -0.126, 0.29], [R - 0.004, -0.108, 0.33], [R, -0.05, 0.42], [R, 0.05, 0.58], [R - 0.004, 0.108, 0.67], [R - 0.014, 0.126, 0.71], [0.30, 0.138, 0.8], [0.262, 0.134, 0.92], [0.236, 0.118, 1]];
  const tyre = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 48);
  const uv = tyre.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, pts[i % pts.length][2]);
  tyre.rotateZ(Math.PI / 2);
  const rubber = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.82, bumpMap: relief, bumpScale: 1.6 });

  const rim = new GeoBuilder();
  const alloy = '#a9adb2';
  const barrel = [[0.236, 0.118], [0.244, 0.128], [0.240, 0.133], [0.228, 0.126], [0.222, 0.10], [0.205, 0.02], [0.212, -0.1], [0.236, -0.118]];
  rim.add(new THREE.LatheGeometry(barrel.map(([x, y]) => new THREE.Vector2(x, -y)), 48).rotateZ(Math.PI / 2), alloy);
  // Five forged pairs of spokes that sweep down to the hub.
  const blade = new THREE.Shape();
  blade.moveTo(0.03, -0.019);
  blade.lineTo(0.222, -0.0095);
  blade.lineTo(0.222, 0.0095);
  blade.lineTo(0.03, 0.019);
  blade.closePath();
  const spoke = new THREE.ExtrudeGeometry(blade, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 2, steps: 1 });
  spoke.rotateY(Math.PI / 2).rotateX(Math.PI / 2); // now runs along y or z, thickness along x
  spoke.computeBoundingBox();
  const along = spoke.boundingBox.max.y - spoke.boundingBox.min.y > 0.15 ? 'y' : 'z';
  if (along === 'z') spoke.rotateX(spoke.boundingBox.max.z > 0.15 ? -Math.PI / 2 : Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    for (const o of [-0.17, 0.17]) {
      const m = new THREE.Matrix4().makeRotationX((i / 5) * Math.PI * 2 + o)
        .multiply(new THREE.Matrix4().makeTranslation(0.062, 0, 0))
        .multiply(new THREE.Matrix4().makeRotationZ(-0.16));
      rim.add(spoke, alloy, m);
    }
  }
  rim.add(new THREE.CylinderGeometry(0.05, 0.064, 0.05, 24).rotateZ(-Math.PI / 2).translate(0.086, 0, 0), alloy);
  rim.add(new THREE.CylinderGeometry(0.030, 0.032, 0.012, 20).rotateZ(-Math.PI / 2).translate(0.116, 0, 0), '#1c2f6b');
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.31;
    rim.add(new THREE.CylinderGeometry(0.0075, 0.0075, 0.02, 6).rotateZ(-Math.PI / 2).translate(0.112, Math.cos(a) * 0.043, Math.sin(a) * 0.043), '#5b6066');
  }
  const disc = new THREE.CircleGeometry(0.182, 40).rotateY(Math.PI / 2).translate(0.022, 0, 0);
  const back = new THREE.CircleGeometry(0.236, 32).rotateY(Math.PI / 2).translate(-0.02, 0, 0);

  // Six-pot caliper wrapped round the edge of the disc; stands still while the wheel turns.
  const arc = new THREE.Shape();
  arc.absarc(0, 0, 0.202, -0.42, 0.42, false);
  arc.absarc(0, 0, 0.122, 0.36, -0.36, true);
  const caliper = new THREE.ExtrudeGeometry(arc, { depth: 0.036, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 10 }).rotateY(Math.PI / 2).translate(0.024, 0, 0);
  return {
    turning: [
      [tyre, rubber, true],
      [rim.build(), gloss, false],
      [disc, new THREE.MeshStandardMaterial({ map: discFace(), roughness: 0.34, metalness: 0.85 }), false],
      [back, new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 0.9 }), false],
    ],
    caliper,
  };
}
