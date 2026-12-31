// What the weather of the hills leaves on things: snow, hail, hoar frost and rain. It is added to every lit material at
// once, by its direction and place in the world, so roofs, walls, tea bushes, rails and road all turn white together.
// Vehicles that move are left out (see dry), as snow fixed to the world would slide over them.
//
// Also here: softer sun shadows, and the colour grade for the Low quality, which has no picture afterwards to grade.

import * as THREE from 'three';
import { shared } from '../shading.js';

/** x lying snow, y hailstones on the ground, z frost, w rain running off everything; all 0..1. */
shared.uCover = { value: new THREE.Vector4() };
shared.tCover = shared.tNoise;
shared.uTaps = { value: 9 }; // reads of the shadow map per pixel; four on Low, which then skips the search for the penumbra too

const LAY = `
#ifndef NO_COVER
if ( uCover.x + uCover.y + uCover.z + uCover.w > 0.004 ) {
  vec3 cvN = ( vec4( normal, 0.0 ) * viewMatrix ).xyz;
  vec3 cvP = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
  vec4 cvA = texture2D( tCover, cvP.xz / 11.0 );
  vec4 cvB = texture2D( tCover, cvP.zx / 1.9 );
  float cvRag = cvA.g * 0.55 + cvB.b * 0.45;
  float cvAway = length( vViewPosition );
  // Rain: darker and smoother, most of all where water stands or runs.
  #ifndef COVER_WET
    float cvSoak = uCover.w * ( 0.45 + 0.55 * smoothstep( 0.2, 0.9, cvN.y ) );
    diffuseColor.rgb *= 1.0 - 0.30 * cvSoak;
    roughnessFactor = mix( roughnessFactor, max( 0.16, roughnessFactor * 0.42 ), cvSoak * ( 0.55 + 0.45 * smoothstep( 0.35, 0.7, cvB.r ) ) );
  #else
    if ( uCover.w > 0.05 && cvAway < 60.0 ) {
      // A film of water runs down the road in ripples.
      #ifdef USE_MAP
        vec2 cvF = vec2( vMapUv.x * 5.0, vMapUv.y * 3.4 + uTime * 0.55 );
      #else
        vec2 cvF = cvP.xz * 0.45 + uTime * 0.35;
      #endif
      vec2 cvR = vec2( texture2D( tCover, cvF * 0.9 ).b, texture2D( tCover, cvF.yx * vec2( 0.8, 1.7 ) ).g ) - 0.5;
      normal = normalize( normal + ( viewMatrix * vec4( cvR.x, 0.0, cvR.y, 0.0 ) ).xyz * 0.16 * uCover.w * ( 1.0 - cvAway / 60.0 ) );
      wetMask = max( wetMask, uCover.w * 0.72 );
    }
  #endif
  // Frost: a pale bloom on whatever faces the sky, thickest in the hollows.
  float cvFrost = uCover.z * smoothstep( 0.15, 0.85, cvN.y ) * ( 0.25 + 0.75 * smoothstep( 0.35, 0.65, cvRag ) );
  #ifdef COVER_WET
    cvFrost *= 0.2;
  #endif
  #ifdef USE_ALPHATEST
    cvFrost *= 0.6;
  #endif
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.70, 0.78, 0.86 ), cvFrost * 0.62 );
  // Snow lies where it can: thick on what is level, torn at the edges, none on walls.
  float cvLie = smoothstep( 0.28, 0.66, cvN.y + ( cvRag - 0.5 ) * 0.5 + ( uCover.x - 0.7 ) * 0.35 );
  float cvSnow = cvLie * smoothstep( 0.0, 0.24, uCover.x * 1.3 + cvRag - 1.0 );
  float cvSlush = 0.0;
  #ifdef USE_ALPHATEST
    // Boughs carry it in clumps, with the green showing between and beneath.
    cvSnow *= 0.12 + 0.68 * smoothstep( 0.46, 0.60, texture2D( tCover, vec2( cvP.x + cvP.z, cvP.y * 2.2 ) / 5.0 ).g );
  #endif
  #ifdef ROAD_LANES
    // Two pairs of wheel tracks, pressed to grey slush and down to the asphalt.
    float cvLane = abs( abs( ( vMapUv.x - 0.5 ) * 11.0 ) - 2.7 );
    float cvTrack = 1.0 - smoothstep( 0.22, 0.62, abs( cvLane - 0.76 ) + ( cvB.r - 0.5 ) * 0.4 );
    cvSlush = max( cvTrack, 0.45 * ( 1.0 - smoothstep( 1.0, 1.9, cvLane + ( cvA.r - 0.5 ) * 1.6 ) ) );
    cvSnow *= 1.0 - 0.9 * cvTrack;
  #endif
  vec3 cvWhite = mix( vec3( 0.66, 0.71, 0.79 ), vec3( 0.36, 0.36, 0.37 ), cvSlush ) * ( 0.72 + 0.28 * cvB.a + 0.16 * cvA.r );
  // Hail: single stones close by, a grey sprinkling further off, heaps where they roll together.
  if ( uCover.y > 0.01 && cvN.y > 0.35 ) {
    vec2 cvG = mat2( 0.83, 0.56, - 0.56, 0.83 ) * cvP.xz * 11.0 + ( cvB.xy - 0.5 ) * 7.0;
    vec2 cvC = floor( cvG );
    vec3 cvH = fract( sin( vec3( dot( cvC, vec2( 127.1, 311.7 ) ), dot( cvC, vec2( 269.5, 183.3 ) ), dot( cvC, vec2( 419.2, 371.9 ) ) ) ) * 43758.5 );
    float cvFull = uCover.y * ( 0.22 + 0.9 * smoothstep( 0.45, 0.7, cvRag ) ) * ( 1.0 - 0.5 * cvSlush );
    float cvStone = step( cvH.z, cvFull ) * ( 1.0 - smoothstep( 0.10, 0.24, length( fract( cvG ) - 0.22 - 0.56 * cvH.xy ) ) );
    float cvFine = smoothstep( 9.0, 24.0, cvAway );
    cvSnow = max( cvSnow, mix( cvStone, cvFull * 0.34, cvFine ) );
  }
  diffuseColor.rgb = mix( diffuseColor.rgb, cvWhite, cvSnow );
  roughnessFactor = mix( roughnessFactor, 0.82, cvSnow );
  metalnessFactor *= 1.0 - cvSnow;
  normal = normalize( mix( normal, nonPerturbedNormal, cvSnow * 0.7 ) );
  #ifdef COVER_WET
    wetMask *= 1.0 - cvSnow;
  #endif
}
#endif
#ifdef COVER_DUST
if ( uCover.x > 0.02 ) {
  // What drives about carries an even dusting on its roof, whatever the ground below it looks like.
  float cvTop = 0.78 * uCover.x * smoothstep( 0.72, 0.96, ( vec4( normal, 0.0 ) * viewMatrix ).y );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.80, 0.84, 0.90 ), cvTop );
  roughnessFactor = mix( roughnessFactor, 0.8, cvTop );
}
#endif
`;

const GRADE = `
uniform vec3 uGradeLo, uGradeHi;
uniform vec2 uGradeMix; // more or less saturation, contrast; all of them nothing where no grade was given
vec3 gradeLow( vec3 c ) {
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c *= 1.0 + mix( uGradeLo, uGradeHi, smoothstep( 0.02, 0.6, l ) );
  c = sqrt( max( c, 0.0 ) );
  c = mix( c, c * c * ( 3.0 - 2.0 * c ), uGradeMix.y );
  c = max( mix( vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), c, 1.0 + uGradeMix.x ), 0.0 );
  return c * c;
}
`;

/** Patches three's shader library for this map. Runs once, before any material compiles. */
export function installCover() {
  const chunk = THREE.ShaderChunk;
  if (chunk.lights_physical_fragment.includes('cvSnow')) return;
  shared.tCover = shared.tNoise;
  chunk.lights_pars_begin += '\nuniform vec4 uCover;\nuniform sampler2D tCover;\n';
  chunk.lights_physical_fragment = LAY + chunk.lights_physical_fragment;

  // Five taps of sun shadow become nine, so that a wide edge stays smooth.
  const five = /shadow = \(\s*texture\([\s\S]*?\) \* 0\.2;/;
  const tone = 'gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );';
  if (!five.test(chunk.shadowmap_pars_fragment) || !chunk.tonemapping_fragment.includes(tone)) throw new Error('three.js shaders changed: update cover.js');
  chunk.shadowmap_pars_fragment = `uniform int uTaps;\n${chunk.shadowmap_pars_fragment.replace(five, `shadow = 0.0;
    for ( int k = 0; k < uTaps; k ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( k, uTaps, phi ) * radius, shadowCoord.z ) );
    shadow /= float( uTaps );`).replaceAll('k < 3; k ++ ) farLit', 'k < 3 && uTaps > 4; k ++ ) farLit')}`;
  chunk.tonemapping_pars_fragment += GRADE;
  chunk.tonemapping_fragment = chunk.tonemapping_fragment.replace(tone, `${tone}\n\tgl_FragColor.rgb = gradeLow( gl_FragColor.rgb );`);
}

/** Keeps the weather off everything under a group that moves. dust: a little snow may lie on its roof all the same. */
export function dry(root, dust = false) {
  root.traverse((o) => {
    for (const m of o.material ? [].concat(o.material) : []) {
      if (m.isShaderMaterial || m.defines?.NO_COVER !== undefined) continue;
      m.defines = { ...m.defines, NO_COVER: '', ...(dust && { COVER_DUST: '' }) };
      m.needsUpdate = true;
    }
  });
}

/** t: a look from weather.js. graded: whether the picture is graded afterwards anyway. */
export function setGrade(t, graded) {
  const g = t.grade;
  const off = graded ? 0 : 1;
  shared.uGradeLo.value.fromArray(g.shadows).addScalar(-1).multiplyScalar(off);
  shared.uGradeHi.value.fromArray(g.highlights).addScalar(-1).multiplyScalar(off);
  shared.uGradeMix.value.set((g.saturation - 1) * off, g.contrast * off);
}
