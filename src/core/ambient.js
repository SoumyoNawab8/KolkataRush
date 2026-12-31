// What the air carries: golden dust and drifting leaves, thicker when a nor'wester blows, rain, snow and hail.
// Everything is animated in the vertex shader inside a box that wraps around the camera: two draw calls.

import * as THREE from 'three';
import { makeRng } from './rng.js';

const COUNT = 1500;
const DROPS = 9000;
const SPLASHES = 900;
const BOX = new THREE.Vector3(46, 13, 46);
const RAIN_BOX = new THREE.Vector3(30, 14, 30);

export class Ambient {
  constructor(scene) {
    const rng = makeRng(404);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: COUNT * 3 }, () => rng()), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: COUNT * 2 }, () => rng()), 2));
    this.uniforms = {
      uTime: { value: 0 }, uScale: { value: 800 }, uSun: { value: new THREE.Vector3() }, uLight: { value: new THREE.Color() }, uSand: { value: new THREE.Color() },
      uDrift: { value: new THREE.Vector3() }, uStorm: { value: 0 }, uCalm: { value: 1 },
    };
    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `
        attribute vec2 aSeed;
        uniform float uTime, uScale, uStorm, uCalm;
        uniform vec3 uSun, uLight, uDrift, uSand;
        varying vec4 vC; varying vec3 vShape;
        void main() {
          float leaf = step( aSeed.x, 0.07 + 0.16 * uStorm );
          vec3 box = vec3( ${BOX.x.toFixed(1)}, ${BOX.y.toFixed(1)}, ${BOX.z.toFixed(1)} );
          vec3 p = position * box + uDrift * ( 0.7 + 0.6 * aSeed.y );
          p.y -= leaf * 0.9 * uTime;
          float w = uTime * ( 0.5 + aSeed.y ) * ( 1.0 + 2.5 * uStorm ) + aSeed.x * 60.0;
          p += vec3( sin( w ), ( 0.35 + 0.5 * uStorm ) * sin( w * 1.7 ), cos( w * 0.8 ) ) * ( 0.4 + leaf );
          p = mod( p - cameraPosition, box ) - box * 0.5 + cameraPosition;
          p.y += 1.5;
          vec4 mv = viewMatrix * vec4( p, 1.0 );
          gl_Position = projectionMatrix * mv;
          float d = max( -mv.z, 0.2 );
          // In a storm the grains become puffs of driven sand.
          float size = mix( mix( 0.014 + 0.018 * aSeed.y, 0.05 + 0.9 * aSeed.y * aSeed.y, uStorm ), 0.12, leaf );
          float px = size * uScale / d;
          gl_PointSize = clamp( px, 1.6, 90.0 );
          float fade = smoothstep( 0.8, 3.0, d ) * ( 1.0 - smoothstep( 14.0, 22.0, d ) );
          float glint = pow( max( dot( normalize( p - cameraPosition ), uSun ), 0.0 ), 6.0 );
          vec3 dust = mix( uLight * ( 0.10 + 1.1 * glint ), uSand, uStorm );
          vec3 leafC = mix( vec3( 0.42, 0.33, 0.07 ), vec3( 0.5, 0.12, 0.03 ), step( 0.6, aSeed.y ) ) * ( uLight * 0.42 + uSand * 0.5 * uStorm );
          float soft = mix( 0.5, 0.5 / ( 1.0 + size * 9.0 ), uStorm );
          vC = vec4( mix( dust, leafC, leaf ), fade * mix( soft, 1.0, leaf ) * min( 1.0, px / 1.6 ) * mix( uCalm, 1.0, uStorm ) );
          vShape = vec3( leaf, w * 1.6, sin( w * 2.3 ) );
        }`,
      fragmentShader: `
        varying vec4 vC; varying vec3 vShape;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float c = cos( vShape.y ), s = sin( vShape.y );
          q = mat2( c, -s, s, c ) * q;
          float a = vShape.x > 0.5
            ? step( abs( q.x ) / ( 0.06 + 0.16 * abs( vShape.z ) ) + abs( q.y ) * 2.2, 1.0 )
            : 1.0 - smoothstep( 0.1, 0.5, length( q ) );
          gl_FragColor = vec4( vC.rgb, vC.a * a );
          if ( gl_FragColor.a < 0.004 ) discard;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    scene.add(this.points);

    // Rain: thin quads stretched along the way each drop travels past the camera.
    const r = new THREE.InstancedBufferGeometry();
    r.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    r.setIndex([0, 1, 2, 2, 1, 3]);
    r.setAttribute('aDrop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: DROPS * 4 }, () => rng()), 4));
    this.rainUniforms = {
      uDrift: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(0, -9, 0) }, uLight: { value: new THREE.Color() },
      uHead: { value: new THREE.Vector4() }, uHeadDir: { value: new THREE.Vector3(0, 0, 1) }, uPixel: { value: 0.002 }, uTime: this.uniforms.uTime,
      // How many of the drops are flakes or stones, and how those move and look: width, spread of it, seconds of streak, least length.
      uWhite: { value: 0 }, uDriftB: { value: new THREE.Vector3() }, uVelB: { value: new THREE.Vector3(0, -1.4, 0) }, uShapeB: { value: new THREE.Vector4() }, uLightB: { value: new THREE.Color() }, uSway: { value: 0 },
    };
    this.rain = new THREE.Mesh(r, new THREE.ShaderMaterial({
      uniforms: this.rainUniforms,
      vertexShader: `
        attribute vec4 aDrop;
        uniform vec3 uDrift, uVel, uLight, uHeadDir, uDriftB, uVelB, uLightB;
        uniform vec4 uHead, uShapeB;
        uniform float uPixel, uWhite, uSway, uTime;
        varying vec4 vC; varying float vX, vY;
        void main() {
          // A third of the drops fall close by, the rest fill a wider box: streaks near, a veil further off.
          float wideBox = 1.0 + 1.5 * step( 0.34, fract( aDrop.w * 7.31 ) );
          vec3 box = vec3( ${RAIN_BOX.x.toFixed(1)}, ${RAIN_BOX.y.toFixed(1)}, ${RAIN_BOX.z.toFixed(1)} ) * vec3( wideBox, 1.0, wideBox );
          float white = step( fract( aDrop.w * 13.71 + aDrop.x * 7.3 ), uWhite - 0.001 );
          vec3 sway = white * uSway * vec3( sin( uTime * ( 0.7 + aDrop.w ) + aDrop.y * 50.0 ), 0.0, cos( uTime * ( 0.5 + aDrop.w ) + aDrop.x * 70.0 ) );
          vec3 p = mod( aDrop.xyz * box + mix( uDrift, uDriftB, white ) * ( 0.85 + 0.3 * aDrop.w ) + sway - cameraPosition, box ) - box * 0.5 + cameraPosition;
          p.y += 3.0;
          vec3 vel = mix( uVel, uVelB, white );
          float speed = length( vel );
          vec3 dir = vel / speed;
          vec3 to = p - cameraPosition;
          float d = length( to );
          vec3 side = normalize( cross( dir, to ) );
          // Never thinner than a pixel; fainter instead.
          vec4 shape = mix( vec4( 0.0016, 0.0022, 0.020, 0.16 ), uShapeB, white );
          float wide = shape.x + shape.y * aDrop.w * aDrop.w;
          float least = d * uPixel * 0.6;
          p += dir * position.y * clamp( speed * shape.z, shape.w, 1.0 ) * ( 0.75 + 0.5 * aDrop.w ) + side * position.x * max( wide, least );
          gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
          vec3 h = p - uHead.xyz;
          float hd = length( h );
          float beam = uHead.w * smoothstep( 0.86, 0.98, dot( h / max( hd, 0.01 ), uHeadDir ) ) / ( 1.0 + hd * hd * 0.02 );
          vC = vec4( mix( uLight, uLightB, white ) + vec3( 1.0, 0.95, 0.85 ) * beam * mix( 2.4, 1.1, white ), mix( 0.62, 0.95, white ) * smoothstep( 1.0, 2.6, d ) * ( 1.0 - smoothstep( 11.0 * wideBox, 16.0 * wideBox, d ) ) * pow( min( 1.0, wide / least ), 0.65 ) );
          vX = position.x;
          vY = position.y;
        }`,
      fragmentShader: `
        varying vec4 vC; varying float vX, vY;
        void main() {
          // A drop is a tiny lens: the streak is brighter at its head and fades out behind.
          gl_FragColor = vec4( vC.rgb, vC.a * ( 1.0 - vX * vX ) * smoothstep( 0.0, 0.25, vY ) * smoothstep( 1.0, 0.7, vY ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 4;
    scene.add(this.rain);

    // Splashes: little crowns of water thrown up wherever a drop hits the road around the car.
    const sp = new THREE.InstancedBufferGeometry();
    sp.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    sp.setIndex([0, 1, 2, 2, 1, 3]);
    sp.setAttribute('aDrop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SPLASHES * 4 }, () => rng()), 4));
    this.splashUniforms = { uTime: this.uniforms.uTime, uLight: this.rainUniforms.uLight, uHead: this.rainUniforms.uHead, uHeadDir: this.rainUniforms.uHeadDir, uWhite: { value: 0 }, uGround: { value: new THREE.Vector4() }, uAt: { value: new THREE.Vector4() } };
    this.splash = new THREE.Mesh(sp, new THREE.ShaderMaterial({
      uniforms: this.splashUniforms,
      vertexShader: `
        attribute vec4 aDrop;
        uniform float uTime, uWhite;
        uniform vec3 uLight, uHeadDir;
        uniform vec4 uHead, uGround, uAt; // height and slope of the road; middle of the field
        varying vec2 vQ; varying vec4 vC; varying float vStone;
        void main() {
          float t = uTime * ( 2.6 + 1.2 * aDrop.w ) + aDrop.z * 9.0;
          float n = floor( t );
          float age = t - n;
          // A new spot every time.
          vec2 r = fract( aDrop.xy + vec2( 0.7548, 0.5698 ) * n );
          vec2 at = mod( r * 26.0 - uAt.xy, 26.0 ) - 13.0 + uAt.xy;
          vec2 o = at - uGround.xz;
          vec3 p = vec3( at.x, uGround.y + 0.03 + dot( o, uAt.zw ), at.y );
          vec3 right = normalize( vec3( viewMatrix[ 0 ][ 0 ], 0.0, viewMatrix[ 2 ][ 0 ] ) );
          float size = ( 0.022 + 0.035 * aDrop.w ) * ( 0.5 + age );
          // A hailstone bounces instead, twice, off to one side.
          vStone = step( fract( aDrop.w * 13.71 ), uWhite - 0.001 );
          size = mix( size, 0.011 + 0.008 * aDrop.w, vStone );
          p += vStone * vec3( ( aDrop.x - 0.5 ) * age, ( age < 0.62 ? 0.9 * age * ( 0.62 - age ) * ( 1.0 + 2.0 * aDrop.y ) : 0.5 * ( age - 0.62 ) * ( 1.0 - age ) ), ( aDrop.z - 0.5 ) * age );
          p += right * position.x * size + vec3( 0.0, position.y * size * 1.7 * ( 1.0 - age * 0.5 ), 0.0 );
          vec3 h = p - uHead.xyz;
          float hd = length( h );
          float beam = uHead.w * smoothstep( 0.80, 0.97, dot( h / max( hd, 0.01 ), uHeadDir ) ) / ( 1.0 + hd * hd * 0.02 );
          float d = distance( p, cameraPosition );
          vC = vec4( uLight + vec3( 1.0, 0.95, 0.85 ) * beam * 1.6, ( 1.0 - age ) * 0.55 * smoothstep( 1.2, 3.0, d ) * ( 1.0 - smoothstep( 9.0, 13.0, d ) ) );
          vQ = vec2( position.x, position.y );
          gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
        }`,
      fragmentShader: `
        varying vec2 vQ; varying vec4 vC; varying float vStone;
        void main() {
          // Two horns of spray leaning outwards.
          float lean = abs( abs( vQ.x ) - 0.30 - 0.45 * vQ.y );
          float a = ( 1.0 - smoothstep( 0.05, 0.24, lean ) ) * ( 1.0 - vQ.y ) + 0.7 * ( 1.0 - smoothstep( 0.0, 0.12, vQ.y ) ) * ( 1.0 - abs( vQ.x ) );
          a = mix( a, 1.7 * ( 1.0 - smoothstep( 0.55, 1.0, length( vec2( vQ.x, vQ.y * 2.0 - 1.0 ) ) ) ), vStone );
          gl_FragColor = vec4( vC.rgb, vC.a * a );
          if ( gl_FragColor.a < 0.01 ) discard;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this.splash.frustumCulled = false;
    this.splash.renderOrder = 4;
    scene.add(this.splash);
    this.density = 1;
  }

  /** t: a look from weather.js. */
  setLook(t) {
    const u = this.uniforms;
    u.uSun.value.copy(t.sunDir);
    u.uLight.value.copy(t.light).multiplyScalar(t.lightPower * 0.32);
    u.uSand.value.copy(t.fog).multiplyScalar(0.95);
    u.uStorm.value = t.dust;
    u.uCalm.value = Math.max(0, 1 - t.rain * 3) * (t.lightPower > 1 ? 1 : 0.3);
    this.rainUniforms.uLight.value.copy(t.fog).lerp(t.hemiSky, 0.35).multiplyScalar(1.25);
    // Flakes and stones are white in whatever light there is.
    this.rainUniforms.uLightB.value.copy(t.hemiSky).multiplyScalar(t.hemi * 1.05).lerp(this.rainUniforms.uLight.value, 0.2);
    this.now = { rain: t.rain, snow: t.snow || 0, hail: t.hail || 0 };
  }

  setCount(n) {
    this.density = n;
    this.points.visible = n > 0;
    this.points.geometry.setDrawRange(0, Math.round(n * COUNT));
  }

  /** f: { time, dt, scale, vx, vz (of the car), fall: speed of the rain in m/s, wind: { x, z }, shelter 0..1, beam, pose } */
  update({ time, dt, scale, vx, vz, wind, shelter, beam, pose, fall: rate = 9.5 }) {
    const u = this.uniforms;
    u.uTime.value = time;
    u.uScale.value = scale;
    const wrap = (v, b, d) => ((v + d) % (b * 1000));
    u.uDrift.value.set(wrap(u.uDrift.value.x, BOX.x, (1 + wind.x) * dt), wrap(u.uDrift.value.y, BOX.y, -0.05 * dt), wrap(u.uDrift.value.z, BOX.z, (0.6 + wind.z) * dt));

    const { rain = 0, snow = 0, hail = 0 } = this.now || {};
    const all = rain + snow + hail;
    const amount = Math.min(1, all) * shelter;
    const r = this.rain;
    // Always submitted, so that the shader is ready long before the first drop falls.
    r.geometry.instanceCount = amount > 0.02 ? Math.round(DROPS * amount * (0.35 + 0.65 * this.density)) : 0;
    this.splash.geometry.instanceCount = amount > 0.02 ? Math.round(SPLASHES * Math.min(1, rain + hail) * shelter * (0.35 + 0.65 * this.density)) : 0;
    if (!r.geometry.instanceCount) return;
    const q = this.rainUniforms;
    const fall = -rate;
    // Snow floats down in curves; hail comes like shot.
    const flake = snow > hail;
    const drop = flake ? -1.35 : -17;
    q.uWhite.value = (snow + hail) / all;
    this.splashUniforms.uWhite.value = hail / Math.max(0.01, rain + hail);
    q.uSway.value = flake ? 0.55 : 0;
    if (flake) q.uShapeB.value.set(0.009, 0.017, 0.008, 0.036);
    else q.uShapeB.value.set(0.0042, 0.004, 0.007, 0.03);
    const blow = flake ? 0.8 : 0.5;
    q.uDriftB.value.x += wind.x * blow * dt;
    q.uDriftB.value.y += drop * dt;
    q.uDriftB.value.z += wind.z * blow * dt;
    q.uVelB.value.set(wind.x * blow - vx, drop, wind.z * blow - vz);
    q.uDrift.value.x += wind.x * dt;
    q.uDrift.value.y += fall * dt;
    q.uDrift.value.z += wind.z * dt;
    q.uVel.value.set(wind.x - vx, fall, wind.z - vz);
    q.uPixel.value = 1 / scale;
    const s = Math.sin(pose.heading);
    const c = Math.cos(pose.heading);
    q.uHead.value.set(pose.x + s * 2, pose.y + 0.7, pose.z + c * 2, beam);
    q.uHeadDir.value.set(s, 0, c);
    this.splashUniforms.uGround.value.set(pose.x, pose.y, pose.z, 0);
    this.splashUniforms.uAt.value.set(pose.x + s * 7, pose.z + c * 7, s * pose.slope, c * pose.slope);
  }
}
