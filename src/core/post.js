// The picture pipeline: HDR scene -> ambient occlusion and volumetric light at half resolution ->
// composite -> bloom -> motion blur, tone mapping and colour grade.

import * as THREE from 'three';
import { shared } from '../world/shading.js';

export const MAX_LAMPS = 8;

const VERT = 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

const COMMON = `
  precision highp float; precision highp sampler2DShadow;
  in vec2 vUv;
  uniform sampler2D tDepth;
  uniform mat4 uInvViewProj;
  vec3 worldAt( vec2 uv, float d ) { vec4 p = uInvViewProj * vec4( vec3( uv, d ) * 2.0 - 1.0, 1.0 ); return p.xyz / p.w; }
  float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }`;

/** Half-resolution pass with two outputs: (occlusion, distance) and (in-scattered light, transmittance). */
const ATMOSPHERE = `${COMMON}
  layout( location = 0 ) out vec4 outAo;
  layout( location = 1 ) out vec4 outFog;
  uniform sampler2DShadow tShadow;
  uniform sampler2D tNoise;
  uniform mat4 uShadowMatrix, uProj;
  uniform vec3 uEye, uFwd, uSunDir, uSunColor, uMistColor, uHeadPos, uHeadDir, uHeadColor, uLampColor;
  uniform vec3 uLamps[ ${MAX_LAMPS} ];
  uniform vec2 uTexel;
  uniform float uTime, uMist, uMistHeight, uGround, uShadowOn, uFrame;
  uniform int uLampCount;

  float viewZ( vec3 w ) { return dot( w - uEye, uFwd ); }

  float occlusion( vec3 p, vec3 n, float z, float spin ) {
    float r = 1.35;
    float px = min( 0.13, r * uProj[ 1 ][ 1 ] * 0.5 / z );
    float sum = 0.0;
    for ( int i = 0; i < AO_TAPS; i ++ ) {
      float k = ( float( i ) + 0.6 ) / float( AO_TAPS );
      float a = float( i ) * 2.39996 + spin * 6.2832;
      vec2 uv = vUv + vec2( cos( a ) * uProj[ 0 ][ 0 ] / uProj[ 1 ][ 1 ], sin( a ) ) * px * k;
      vec3 v = worldAt( uv, texture( tDepth, uv ).r ) - p;
      float d2 = dot( v, v );
      float f = max( 0.0, 1.0 - d2 / ( r * r * 1.7 ) );
      sum += f * f * max( 0.0, dot( v, n ) / sqrt( d2 + 1e-4 ) - 0.09 );
    }
    return clamp( 1.0 - 2.5 * sum / float( AO_TAPS ), 0.0, 1.0 );
  }

  float sunlit( vec3 w ) {
    if ( uShadowOn < 0.5 ) return 1.0;
    vec4 c = uShadowMatrix * vec4( w, 1.0 );
    c.xyz /= c.w;
    if ( any( lessThan( c.xy, vec2( 0.0 ) ) ) || any( greaterThan( c.xyz, vec3( 1.0 ) ) ) ) return 1.0;
    return texture( tShadow, c.xyz );
  }

  void main() {
    vec2 px = gl_FragCoord.xy;
    float jitter = ign( px );
    float d = texture( tDepth, vUv ).r;
    vec3 w = worldAt( vUv, d );
    float z = viewZ( w );

    float ao = 1.0;
    if ( d < 1.0 && z < 95.0 ) {
      // Normal from the nearer neighbour on each axis, which keeps silhouettes clean.
      vec3 r = worldAt( vUv + vec2( uTexel.x, 0.0 ), texture( tDepth, vUv + vec2( uTexel.x, 0.0 ) ).r ) - w;
      vec3 l = w - worldAt( vUv - vec2( uTexel.x, 0.0 ), texture( tDepth, vUv - vec2( uTexel.x, 0.0 ) ).r );
      vec3 t = worldAt( vUv + vec2( 0.0, uTexel.y ), texture( tDepth, vUv + vec2( 0.0, uTexel.y ) ).r ) - w;
      vec3 b = w - worldAt( vUv - vec2( 0.0, uTexel.y ), texture( tDepth, vUv - vec2( 0.0, uTexel.y ) ).r );
      vec3 dx = dot( r, r ) < dot( l, l ) ? r : l;
      vec3 dy = dot( t, t ) < dot( b, b ) ? t : b;
      vec3 n = normalize( cross( dx, dy ) );
      ao = mix( occlusion( w + n * 0.02 * ( 1.0 + z * 0.05 ), n, max( z, 0.4 ), jitter ), 1.0, smoothstep( 55.0, 95.0, z ) );
    }
    outAo = vec4( ao, min( z, 9000.0 ), 0.0, 1.0 );

    // Ray-marched mist, lit by the sun through its shadow map: this is what draws the light shafts.
    vec3 ray = w - uEye;
    float len = length( ray );
    vec3 dir = ray / len;
    float end = min( len, 150.0 );
    float mu = dot( dir, uSunDir );
    float phase = 0.10 + 0.55 * pow( max( mu, 0.0 ), 5.0 ) + 0.85 * pow( max( mu, 0.0 ), 28.0 );
    vec3 light = vec3( 0.0 );
    float trans = 1.0;
    float prev = 0.0;
    for ( int i = 0; i < FOG_STEPS; i ++ ) {
      float k = ( float( i ) + jitter ) / float( FOG_STEPS );
      float at = end * k * k * 0.9 + end * k * 0.1;
      vec3 q = uEye + dir * at;
      float step = at - prev;
      prev = at;
      vec2 drift = q.xz + vec2( uTime * 1.6, uTime * 0.9 ) + q.y * 2.3;
      float n = texture( tNoise, drift / 95.0 ).r * 0.65 + texture( tNoise, drift.yx / 29.0 ).g * 0.35;
      float dens = uMist * ( 0.35 + 1.5 * n * n ) * exp( - max( q.y - uGround, 0.0 ) / uMistHeight );
      float lit = sunlit( q );
      vec3 s = uSunColor * phase * lit + uMistColor;
      #ifdef HEADLIGHTS
        vec3 h = q - uHeadPos;
        float hd = length( h );
        float cone = smoothstep( 0.90, 0.985, dot( h / max( hd, 0.01 ), uHeadDir ) );
        s += uHeadColor * cone / ( 1.0 + hd * hd * 0.011 );
      #endif
      float ext = 1.0 - exp( - dens * step );
      light += s * ext * trans;
      trans *= 1.0 - ext;
    }
    #ifdef HEADLIGHTS
      // Streetlamps: closed-form light scattered along the ray, limited to the cone under each lamp.
      for ( int i = 0; i < uLampCount; i ++ ) {
        vec3 o = uLamps[ i ] - uEye;
        float b = dot( dir, o );
        float h = sqrt( max( dot( o, o ) - b * b, 0.0 ) + 0.09 );
        float air = ( atan( ( len - b ) / h ) + atan( b / h ) ) / h;
        vec3 q = uEye + dir * clamp( b + h * 0.35, 0.0, len ) - uLamps[ i ];
        float down = smoothstep( 0.25, 0.95, - q.y / max( length( q ), 0.05 ) );
        light += uLampColor * air * ( 0.05 + down );
      }
    #endif
    outFog = vec4( light, trans );
  }`;

/** Applies occlusion and mist to the full-resolution scene. Alpha marks the player's car. */
const COMPOSITE = `${COMMON}
  layout( location = 0 ) out vec4 outColor;
  uniform sampler2D tScene, tAo, tFog;
  uniform vec3 uEye, uFwd;
  uniform vec2 uHalfTexel;
  uniform mat4 uCarInv;
  uniform float uAo, uSlope;
  void main() {
    float d = texture( tDepth, vUv ).r;
    vec3 w = worldAt( vUv, d );
    float z = min( dot( w - uEye, uFwd ), 9000.0 );
    float ao = 0.0, sum = 0.0;
    vec4 fog = vec4( 0.0 );
    for ( int i = 0; i < 4; i ++ ) {
      vec2 uv = vUv + ( vec2( i & 1, i >> 1 ) * 2.0 - 1.0 ) * uHalfTexel;
      vec4 a = texture( tAo, uv );
      float k = 1.0 / ( 0.02 + abs( a.g - z ) / ( 0.4 + z * 0.02 ) );
      ao += a.r * k;
      fog += texture( tFog, uv ) * k;
      sum += k;
    }
    ao /= sum;
    fog /= sum;
    vec3 c = texture( tScene, vUv ).rgb;
    // Occlusion belongs to ambient light, so bright sunlit or glowing pixels keep more of their colour.
    float lum = dot( c, vec3( 0.3, 0.59, 0.11 ) );
    float occ = mix( 1.0, ao, uAo * ( 1.0 - 0.55 * smoothstep( 0.4, 1.6, lum ) ) );
    c *= mix( vec3( 1.0 ), vec3( occ, occ, occ ) + ( 1.0 - occ ) * c * 0.25, 1.0 );
    c = c * fog.a + fog.rgb;
    // The box stops just above the road, which has to streak past under the car like the rest of it.
    vec3 q = ( uCarInv * vec4( w, 1.0 ) ).xyz;
    q.y -= uSlope * q.z;
    float car = d < 1.0 && all( lessThan( abs( q - vec3( 0.0, 0.77, 0.0 ) ), vec3( 1.2, 0.71, 2.65 ) ) ) ? 1.0 : 0.0;
    outColor = vec4( min( c, vec3( 60.0 ) ), car );
  }`;

const BLOOM_DOWN = `precision highp float; in vec2 vUv; layout( location = 0 ) out vec4 outColor;
  uniform sampler2D tMap; uniform vec2 uTexel; uniform float uThreshold;
  void main() {
    vec3 c = texture( tMap, vUv ).rgb * 4.0;
    for ( int i = 0; i < 4; i ++ ) c += texture( tMap, vUv + ( vec2( i & 1, i >> 1 ) * 2.0 - 1.0 ) * uTexel ).rgb;
    c /= 8.0;
    if ( uThreshold > 0.0 ) {
      float l = max( c.r, max( c.g, c.b ) );
      c *= smoothstep( 0.0, uThreshold * 0.9, max( l - uThreshold * 0.75, 0.0 ) );
      c /= 1.0 + l * 0.06;
    }
    outColor = vec4( c, 1.0 );
  }`;

const BLOOM_UP = `precision highp float; in vec2 vUv; layout( location = 0 ) out vec4 outColor;
  uniform sampler2D tMap; uniform vec2 uTexel;
  void main() {
    vec3 c = vec3( 0.0 );
    for ( int i = 0; i < 4; i ++ ) {
      vec2 o = vec2( i & 1, i >> 1 ) * 2.0 - 1.0;
      c += texture( tMap, vUv + o * uTexel ).rgb * 2.0;
      c += texture( tMap, vUv + vec2( i < 2 ? o.x * 2.0 : 0.0, i < 2 ? 0.0 : o.x * 2.0 ) * uTexel ).rgb;
    }
    outColor = vec4( c / 12.0, 0.62 );
  }`;

/** Motion blur, glare, exposure, filmic curve and the grade. Everything after this is on screen. */
const FINAL = `${COMMON}
  layout( location = 0 ) out vec4 outColor;
  uniform sampler2D tMap, tBloom;
  uniform mat4 uPrevViewProj;
  uniform vec4 uMover[ 6 ], uMoverGo[ 6 ];
  uniform int uMovers;
  uniform vec3 uEye;
  uniform float uSharp, uShutter, uRush, uBloom, uExposure, uTime, uSaturation, uContrast, uVignette, uGrain, uAspect;
  uniform vec3 uShadowTint, uHighTint;

  vec3 aces( vec3 c ) {
    c = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ) * ( c / 0.6 );
    c = ( c * ( c + 0.0245786 ) - 0.000090537 ) / ( c * ( 0.983729 * c + 0.4329510 ) + 0.238081 );
    return clamp( mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 ) * c, 0.0, 1.0 );
  }

  void main() {
    float noise = ign( gl_FragCoord.xy + fract( uTime ) * 61.0 );
    vec2 mid = vUv - vec2( 0.5, 0.46 );
    vec4 here = texture( tMap, vUv );
    vec3 c = here.rgb;
    bool still = true;

    // Velocity from where this point sat on screen a moment ago. The car travels with the camera, so it stays sharp.
    if ( here.a < 0.5 ) {
      vec3 w = worldAt( vUv, texture( tDepth, vUv ).r );
      // Other cars were somewhere else a frame ago: one that keeps pace with the player hardly smears.
      vec3 was = w;
      for ( int i = 0; i < uMovers; i ++ ) {
        vec3 o = w - uMover[ i ].xyz;
        float h = uMover[ i ].w;
        vec2 q = abs( vec2( o.x * cos( h ) - o.z * sin( h ), o.x * sin( h ) + o.z * cos( h ) ) );
        if ( o.y > 0.07 && o.y < 3.6 && all( lessThan( q, uMoverGo[ i ].zw ) ) ) was.xz -= uMoverGo[ i ].xy;
      }
      vec4 p = uPrevViewProj * vec4( was, 1.0 );
      vec2 v = p.w > 0.0 ? ( vUv - ( p.xy / p.w * 0.5 + 0.5 ) ) * uShutter : vec2( 0.0 );
      // Speed pulls at what is near; the sky, the moon and far towers stand still.
      if ( was == w ) v += mid * uRush * smoothstep( 0.2, 0.75, length( mid ) ) * 0.05 * smoothstep( 420.0, 60.0, distance( w, uEye ) );
      v *= min( 1.0, 0.03 / max( length( v ), 1e-5 ) );
      if ( length( v * vec2( uAspect, 1.0 ) ) > 0.0012 ) {
        float sum = 1.0;
        for ( int i = 0; i < BLUR_TAPS; i ++ ) {
          vec4 s = texture( tMap, vUv + v * ( ( float( i ) + noise ) / float( BLUR_TAPS ) - 0.5 ) );
          float k = 1.0 - s.a;
          c += s.rgb * k;
          sum += k;
        }
        c /= sum;
        still = false;
      }
    }
    if ( still ) { // bring back the crispness a smaller picture loses, never beyond its neighbours
      vec2 t = 1.0 / vec2( textureSize( tMap, 0 ) );
      vec3 n = texture( tMap, vUv + vec2( 0.0, t.y ) ).rgb, s = texture( tMap, vUv - vec2( 0.0, t.y ) ).rgb;
      vec3 e = texture( tMap, vUv + vec2( t.x, 0.0 ) ).rgb, w = texture( tMap, vUv - vec2( t.x, 0.0 ) ).rgb;
      c = clamp( c + ( c - ( n + s + e + w ) * 0.25 ) * uSharp, min( c, min( min( n, s ), min( e, w ) ) ), max( c, max( max( n, s ), max( e, w ) ) ) );
    }

    c += texture( tBloom, vUv ).rgb * uBloom;
    c = aces( c * uExposure );

    // Grade: split toning, contrast around mid grey, then saturation.
    float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    c *= mix( uShadowTint, uHighTint, smoothstep( 0.02, 0.6, l ) );
    c = pow( max( c, 0.0 ), vec3( 1.0 / 2.2 ) );
    c = mix( c, c * c * ( 3.0 - 2.0 * c ), uContrast );
    l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    c = mix( vec3( l ), c, uSaturation );
    c *= 1.0 - uVignette * smoothstep( 0.35, 0.95, length( mid ) );
    c += ( noise - 0.5 ) * ( uGrain * ( 1.0 - l ) + 1.0 / 255.0 );
    outColor = vec4( c, 1.0 );
  }`;

const target = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });

const FOG_LAMP = new THREE.Color('#ffc23a');

export class Post {
  /** o: { samples, ao, fog, blur } sample counts from the quality tier. */
  constructor(renderer, scene, camera, o) {
    Object.assign(this, { renderer, scene, camera });
    this.sceneRT = target({ samples: o.samples, depthBuffer: true });
    this.sceneRT.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.airRT = target({ count: 2 });
    this.mixRT = target();
    this.bloomRT = [0, 1, 2, 3, 4].map(() => target({ type: THREE.HalfFloatType }));

    const u = (v) => ({ value: v });
    const invViewProj = (this.invViewProj = u(new THREE.Matrix4()));
    const depth = u(this.sceneRT.depthTexture);
    const eye = (this.eye = u(new THREE.Vector3()));
    const fwd = (this.fwd = u(new THREE.Vector3()));
    const pass = (fragmentShader, uniforms, extra = {}) =>
      new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

    this.air = pass(ATMOSPHERE, {
      tDepth: depth, uInvViewProj: invViewProj, uEye: eye, uFwd: fwd, tNoise: shared.tNoise, uTime: shared.uTime,
      tShadow: u(null), uShadowMatrix: u(new THREE.Matrix4()), uShadowOn: u(0), uProj: u(new THREE.Matrix4()),
      uSunDir: u(new THREE.Vector3()), uSunColor: u(new THREE.Color()), uMistColor: u(new THREE.Color()),
      uHeadPos: u(new THREE.Vector3()), uHeadDir: u(new THREE.Vector3(0, 0, 1)), uHeadColor: u(new THREE.Color()), uLampColor: u(new THREE.Color()),
      uLamps: u(Array.from({ length: MAX_LAMPS }, () => new THREE.Vector3())), uLampCount: u(0),
      uTexel: u(new THREE.Vector2()), uMist: u(0), uMistHeight: u(8), uGround: u(0), uFrame: u(0),
    }, { defines: { AO_TAPS: o.ao, FOG_STEPS: o.fog, HEADLIGHTS: 1 } });
    this.mix = pass(COMPOSITE, {
      tDepth: depth, uInvViewProj: invViewProj, uEye: eye, uFwd: fwd,
      tScene: u(this.sceneRT.texture), tAo: u(this.airRT.textures[0]), tFog: u(this.airRT.textures[1]),
      uHalfTexel: u(new THREE.Vector2()), uCarInv: u(new THREE.Matrix4()), uSlope: u(0), uAo: u(0.85),
    });
    this.down = pass(BLOOM_DOWN, { tMap: u(null), uTexel: u(new THREE.Vector2()), uThreshold: u(0) });
    this.up = pass(BLOOM_UP, { tMap: u(null), uTexel: u(new THREE.Vector2()) }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor });
    this.final = pass(FINAL, {
      tDepth: depth, uInvViewProj: invViewProj, tMap: u(this.mixRT.texture), tBloom: u(this.bloomRT[0].texture), uPrevViewProj: u(new THREE.Matrix4()), uMovers: u(0), uMover: u(Array.from({ length: 6 }, () => new THREE.Vector4())), uMoverGo: u(Array.from({ length: 6 }, () => new THREE.Vector4())),
      uSharp: u(0.2), uShutter: u(0), uRush: u(0), uBloom: u(0.3), uExposure: u(1), uTime: shared.uTime, uSaturation: u(1), uContrast: u(0), uVignette: u(0.3), uGrain: u(0.03), uAspect: u(1.7),
      uShadowTint: u(new THREE.Vector3(1, 1, 1)), uHighTint: u(new THREE.Vector3(1, 1, 1)),
    }, { defines: { BLUR_TAPS: o.blur } });

    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(tri, this.final);
    this.quad.frustumCulled = false;
    this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.viewProj = new THREE.Matrix4();
    this.fresh = true;
  }

  /** How finely edges are smoothed. The next resize or frame builds the new picture. */
  setSamples(n) {
    if (this.sceneRT.samples === n) return;
    this.sceneRT.samples = n;
    this.sceneRT.dispose();
  }

  /** scale: how much smaller than the screen this is. */
  setSize(w, h, scale = 1) {
    this.final.uniforms.uSharp.value = 0.2 + (1 - scale) * 1.4;
    this.sceneRT.setSize(w, h);
    this.mixRT.setSize(w, h);
    const [hw, hh] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    this.airRT.setSize(hw, hh);
    this.air.uniforms.uTexel.value.set(1 / hw, 1 / hh);
    this.mix.uniforms.uHalfTexel.value.set(1 / hw, 1 / hh);
    this.bloomRT.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2))));
    this.final.uniforms.uAspect.value = w / h;
    this.fresh = true;
  }

  /** t: a look from weather.js. flash: brightness of the lightning. */
  setTime(t, flash = 0) {
    const a = this.air.uniforms;
    const f = this.final.uniforms;
    a.uSunDir.value.copy(t.sunDir);
    a.uSunColor.value.copy(t.light).multiplyScalar(t.lightPower * t.shafts);
    a.uMistColor.value.copy(t.mistColor).multiplyScalar(t.mistGlow + flash * 1.6);
    a.uMist.value = t.mist;
    a.uMistHeight.value = t.mistHeight;
    a.uLampColor.value.set('#ffc07a').multiplyScalar(0.085 * t.halo);
    this.threshold = t.bloomThreshold;
    f.uBloom.value = t.bloom;
    f.uExposure.value = t.exposure;
    f.uSaturation.value = t.grade.saturation;
    f.uContrast.value = t.grade.contrast;
    f.uShadowTint.value.fromArray(t.grade.shadows);
    f.uHighTint.value.fromArray(t.grade.highlights);
    f.uGrain.value = t.grade.grain;
    f.uVignette.value = t.grade.vignette;
  }

  #draw(material, to) {
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quad, this.flat);
  }

  /** f: { dt, rush, sun, pose, lamps } for this frame. */
  render(f) {
    const { renderer: r, camera, air, mix, down, up, final } = this;
    const shadows = r.shadowMap.enabled;
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(this.scene, camera);

    // Camera state, and the previous frame's for motion blur.
    camera.getWorldPosition(this.eye.value);
    camera.getWorldDirection(this.fwd.value);
    const last = final.uniforms.uPrevViewProj.value;
    last.copy(this.viewProj);
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.fresh || f.cut) last.copy(this.viewProj);
    this.fresh = false;
    this.invViewProj.value.copy(this.viewProj).invert();

    const a = air.uniforms;
    a.uProj.value.copy(camera.projectionMatrix);
    const map = f.sun.shadow.map;
    a.uShadowOn.value = shadows && f.sun.castShadow && map ? 1 : 0;
    if (map) {
      a.tShadow.value = map.depthTexture;
      a.uShadowMatrix.value.copy(f.sun.shadow.matrix);
    }
    a.uGround.value = Math.min(0, f.pose.y - 6);
    const sh = Math.sin(f.pose.heading);
    const ch = Math.cos(f.pose.heading);
    a.uHeadPos.value.set(f.pose.x + sh * 1.9, f.pose.y + 0.7, f.pose.z + ch * 1.9);
    a.uHeadDir.value.set(sh, f.pose.slope - 0.04, ch).normalize();
    a.uHeadColor.value.set('#fff0d8').lerp(FOG_LAMP, f.yellow || 0).multiplyScalar(2.4 * (f.beam || 0));
    a.uLampCount.value = f.lamps.length;
    f.lamps.forEach((l, i) => a.uLamps.value[i].copy(l.p));

    const auto = r.autoClear;
    const auto2 = r.shadowMap.autoUpdate;
    r.autoClear = false;
    r.shadowMap.autoUpdate = false;
    this.#draw(air, this.airRT);
    mix.uniforms.uCarInv.value.makeRotationY(f.pose.heading).setPosition(f.pose.x, f.pose.y, f.pose.z).invert();
    mix.uniforms.uSlope.value = f.pose.slope;
    this.#draw(mix, this.mixRT);

    let src = this.mixRT;
    this.bloomRT.forEach((t, i) => {
      down.uniforms.tMap.value = src.texture;
      down.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      down.uniforms.uThreshold.value = i ? 0 : this.threshold;
      this.#draw(down, t);
      src = t;
    });
    for (let i = this.bloomRT.length - 1; i > 0; i--) {
      up.uniforms.tMap.value = this.bloomRT[i].texture;
      up.uniforms.uTexel.value.set(1 / this.bloomRT[i].width, 1 / this.bloomRT[i].height);
      this.#draw(up, this.bloomRT[i - 1]);
    }

    // The shutter stays open for the same time whatever the frame rate.
    final.uniforms.uShutter.value = Math.min(0.9, 0.0062 / Math.max(f.dt, 0.004));
    final.uniforms.uRush.value = f.rush;
    const movers = f.movers || [];
    final.uniforms.uMovers.value = movers.length;
    movers.forEach((m, i) => {
      final.uniforms.uMover.value[i].set(m.x, m.y, m.z, m.heading);
      final.uniforms.uMoverGo.value[i].set(m.dx || 0, m.dz || 0, m.width / 2 + 0.15, m.length / 2 + 0.2);
    });
    this.#draw(final, null);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = auto2;
  }

  dispose() {
    this.sceneRT.depthTexture.dispose();
    for (const t of [this.sceneRT, this.airRT, this.mixRT, ...this.bloomRT]) t.dispose();
    for (const m of [this.air, this.mix, this.down, this.up, this.final]) m.dispose();
    this.quad.geometry.dispose();
  }
}
