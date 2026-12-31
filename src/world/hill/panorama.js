// What lies beyond the road: blue forested ridges, the snows of the Kanchenjunga range behind them, and the sea of
// mist that fills the valleys. It moves with the camera, so that the mountains keep their distance.

import * as THREE from 'three';
import { shared } from '../shading.js';
import { noise2, SEA } from './ground.js';

const { lerp, smoothstep } = THREE.MathUtils;

const ridged = (x, y) => {
  let sum = 0;
  let amp = 0.5;
  let prev = 1;
  for (let o = 0; o < 5; o++) {
    const n = 1 - Math.abs(noise2(x, y));
    sum += n * n * amp * prev;
    prev = n;
    amp *= 0.5;
    [x, y] = [x * 2.07 + 5.3, y * 2.07 + 1.7];
  }
  return sum;
};

/**
 * The skyline of the snows as it stands from Darjeeling, one unbroken wall from Jannu in the west to the peaks of
 * north Sikkim: [degrees east of north, height above the eye in degrees]. Seen at nearly twice its height, as one remembers it.
 */
const SKYLINE = [
  [-88, 1.2], [-76, 3.0], [-68, 4.1], [-61, 3.7], [-54, 5.4], [-49, 5.0], [-45, 6.6], // the Singalila side
  [-41, 8.9], [-39.4, 9.5], [-37, 8.0], [-33, 7.6], // Jannu, with its shoulder
  [-29.5, 9.4], [-27.6, 10.2], [-25.6, 9.6], [-23, 11.0], [-20.8, 11.6], [-18.6, 10.9], // Rathong and the long back of Kabru
  [-16.4, 11.3], [-14.4, 13.2], [-12.4, 14.5], [-11.2, 15.3], [-9.6, 14.7], [-7.8, 14.4], [-6, 13.2], [-3.4, 11.4], // Kangchenjunga: west, main, central and south summits
  [-0.8, 9.7], [1.6, 9.0], [4.4, 10.1], [6.2, 11.6], [7.4, 10.2], [10, 8.3], // Pandim, standing before the rest
  [14, 7.6], [17.4, 9.0], [19, 8.2], [23, 6.8], [27, 7.5], [29.4, 8.8], [31, 7.6], [36, 6.0], // Narsing and Siniolchu
  [42, 6.7], [47, 5.5], [54, 5.9], [62, 4.6], [72, 3.9], [82, 2.2], [92, 1.0],
];
const skyline = (deg) => {
  const i = SKYLINE.findIndex(([d]) => d > deg);
  if (i < 1) return 1;
  const [[d0, h0], [d1, h1]] = [SKYLINE[i - 1], SKYLINE[i]];
  return lerp(h0, h1, (deg - d0) / (d1 - d0));
};

/** A sheet of land in rings round the viewer. at(degrees, 0..1 outwards, distance, x, z) gives its height; from..to in degrees. */
function rings(cols, rows, near, far, at, { from = -180, to = 180, snow = 0 } = {}) {
  const round = to - from >= 360;
  const pos = new Float32Array(cols * rows * 3);
  for (let r = 0; r < rows; r++) {
    const f = r / (rows - 1);
    const d = lerp(near, far, f);
    for (let c = 0; c < cols; c++) {
      const deg = lerp(from, to, c / (round ? cols : cols - 1));
      const a = (deg * Math.PI) / 180;
      const [x, z] = [Math.sin(a) * d, -Math.cos(a) * d];
      pos.set([x, at(deg, f, d, x, z), z], (r * cols + c) * 3);
    }
  }
  const idx = [];
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < (round ? cols : cols - 1); c++) {
    const n = (c + 1) % cols;
    const [a, b, e, g] = [r * cols + c, r * cols + n, (r + 1) * cols + c, (r + 1) * cols + n];
    idx.push(a, b, e, b, g, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSnow', new THREE.BufferAttribute(new Float32Array(cols * rows).fill(snow), 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Ranks of wooded ridges, one behind another, each higher and further than the last. */
const foothills = () => rings(960, 44, 1900, 4300, (deg, f, d, x, z) => {
  const rank = Math.sin(f * Math.PI * 3.6 + 0.4 + 1.3 * noise2(x / 1500, z / 1500));
  const spurs = ridged(x / 1250 + 0.35 * noise2(x / 500, z / 500), z / 1250);
  let h = -150 + 235 * f + 130 * rank * (0.55 + 0.45 * f) + 330 * (spurs - 0.38) + 26 * noise2(x / 190, z / 190);
  h *= deg > 60 && deg < 150 ? 1.25 : 1; // the Singalila side stands lower than the east
  return h * (1 - 0.35 * smoothstep(f, 0.8, 1));
});

/** The snows: a crest that follows the skyline, and ridges that branch as they come down from it towards the viewer. */
const snows = () => rings(1200, 72, 3300, 5400, (deg, f, d, x, z) => {
  const down = 1 - f;
  const wx = x + 260 * noise2(x / 620, z / 620);
  const wz = z + 260 * noise2(x / 620 + 9, z / 620 + 5);
  const big = ridged(wx / 1150 + 3, wz / 1150) - 0.45;
  const small = ridged(wx / 390 + 11, wz / 390 + 2) - 0.45;
  const jag = 0.75 * (ridged(deg / 2.1 + 5, 0.3) - 0.45) + 0.22 * noise2(deg * 1.9, 1.7);
  const crest = Math.tan((Math.max(0.4, skyline(deg) + jag) * Math.PI) / 180) * 5400;
  const body = f ** 1.75;
  const free = smoothstep(down, 0, 0.16) * smoothstep(f, 0, 0.3); // the crest itself is left as it is
  return -40 + (crest + 40) * body + free * (0.35 + 0.65 * f) * (560 * big + 210 * small);
}, { from: -90, to: 94, snow: 1 });

const NOISE = `
  uniform sampler2D tNoise;
  uniform vec3 uSun, uSunColor, uSky, uHorizon;
  uniform float uVeil, uTime;`;

export class Panorama {
  constructor(kit, noise) {
    const u = (this.u = {
      tNoise: { value: null }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
      uMist: { value: new THREE.Color() }, uVeil: { value: 0 }, uTime: { value: 0 }, uSea: { value: 1 }, uGlow: { value: 0 }, uWhite: { value: 0 }, uTown: { value: 0 },
      uGradeLo: shared.uGradeLo, uGradeHi: shared.uGradeHi, uGradeMix: shared.uGradeMix,
    });
    u.tNoise = noise;
    const land = new THREE.ShaderMaterial({
      uniforms: u, side: THREE.DoubleSide, transparent: true,
      vertexShader: `
        attribute float aSnow;
        varying vec3 vN, vP;
        varying float vSnow;
        void main() {
          vN = normal;
          vP = position;
          vSnow = aSnow;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: `
        ${NOISE}
        uniform vec3 uMist;
        uniform float uGlow, uWhite, uTown;
        float dice( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
        /** Villages on the ridges. x: a house here, y: how bright its lamp, z: which kind of lamp. */
        vec3 hamlets( float az, float y, float cell, float where ) {
          vec2 p = vec2( az / cell, y / ( cell * 2600.0 ) );
          vec2 id = floor( p );
          float k = dice( id );
          if ( k > where ) return vec3( 0.0 );
          vec2 q = fract( p ) - 0.5 - ( vec2( dice( id + 7.3 ), dice( id + 3.1 ) ) - 0.5 ) * 0.6;
          float e = max( length( fwidth( p ) ), 1e-4 );
          return vec3( 1.0 - smoothstep( 0.10, 0.10 + e, max( abs( q.x ), abs( q.y ) * 1.5 ) ), min( 1.0, 0.055 / max( e * e, 0.02 ) ) * ( 1.0 - smoothstep( 0.03, 0.12 + e, length( q ) ) ), dice( id + 1.7 ) );
        }
        varying vec3 vN, vP;
        varying float vSnow;
        void main() {
          float d = length( vP.xz );
          float az = atan( vP.x, - vP.z );
          // Ribs and gullies finer than the mesh, running down the faces.
          vec4 a = texture2D( tNoise, vec2( az * 3.1, vP.y / 2100.0 ) );
          vec4 b = texture2D( tNoise, vec2( az * 7.0 + vP.y / 900.0, vP.y / 640.0 ) );
          vec4 c = texture2D( tNoise, vec2( az * 24.0 - vP.y / 330.0, vP.y / 210.0 ) );
          vec4 e = texture2D( tNoise, vec2( az * 66.0 + vP.y / 170.0, vP.y / 90.0 ) );
          vec3 n = normalize( vN );
          if ( n.y < 0.0 ) n = - n;
          float steep = 1.0 - n.y;
          vec3 side = vec3( cos( az ), 0.0, sin( az ) );
          float rib = ( b.r - 0.5 ) * 1.2 + ( c.g - 0.5 ) * 1.0 + ( e.r - 0.5 ) * 0.6;
          n = normalize( n + side * rib * ( 0.35 + 0.25 * vSnow ) + vec3( 0.0, ( c.r - 0.5 ) * 0.4, 0.0 ) );
          float sun = max( dot( n, uSun ), 0.0 );
          // Snow lies down to a ragged line, and slides off whatever is too steep for it: there bands of dark rock show.
          float line = 250.0 + ( a.g - 0.5 ) * 300.0 + rib * 120.0;
          float bands = sin( ( vP.y + 90.0 * ( b.g - 0.5 ) + 40.0 * c.b ) / 26.0 ) * 0.5 + 0.5;
          float hold = 1.0 - smoothstep( 0.42, 0.66, steep + ( c.b - 0.5 ) * 0.30 + ( b.g - 0.5 ) * 0.34 + ( e.g - 0.5 ) * 0.16 + bands * 0.07 );
          float snow = vSnow * smoothstep( line - 70.0, line + 110.0, vP.y ) * mix( 0.10, 1.0, hold );
          vec3 wood = mix( vec3( 0.018, 0.034, 0.022 ), vec3( 0.052, 0.070, 0.034 ), b.g * 0.6 + e.g * 0.4 );
          float clearing = ( 1.0 - vSnow ) * smoothstep( 0.52, 0.70, a.b * 0.5 + b.b * 0.5 );
          wood = mix( wood, vec3( 0.085, 0.120, 0.042 ), clearing * 0.75 ); // tea and fields
          vec3 rock = mix( vec3( 0.070, 0.070, 0.082 ), vec3( 0.190, 0.172, 0.165 ), c.g * 0.6 + bands * 0.4 );
          // After a fall the woods of the nearer ridges are white too, down to the same height all round.
          wood = mix( wood, vec3( 0.55, 0.60, 0.67 ), uWhite * smoothstep( - 160.0, 120.0, vP.y + rib * 60.0 ) * ( 0.35 + 0.4 * n.y ) );
          float inhabited = ( 1.0 - vSnow ) * smoothstep( - 190.0, - 90.0, vP.y ) * ( 1.0 - smoothstep( 240.0, 420.0, vP.y ) );
          vec3 house = hamlets( az, vP.y, 0.0052, inhabited * ( 0.05 + 0.75 * smoothstep( 0.50, 0.72, a.r * 0.4 + b.r * 0.6 ) ) );
          wood = mix( wood, mix( vec3( 0.55, 0.53, 0.48 ), vec3( 0.30, 0.16, 0.12 ), step( 0.6, house.z ) ), house.x * 0.45 );
          vec3 bare = mix( wood, mix( vec3( 0.05, 0.06, 0.055 ), rock, smoothstep( 40.0, 260.0, vP.y ) ), vSnow );
          vec3 albedo = mix( bare, vec3( 0.88, 0.90, 0.95 ), snow );
          vec3 col = albedo * ( uSunColor * sun + uSky * ( 0.55 + 0.45 * n.y ) );
          // First light: the highest faces burn while the hills below still lie in the earth's shadow.
          col += uGlow * snow * uSunColor * smoothstep( 200.0, 1100.0, vP.y ) * ( 0.22 + 0.55 * sun );
          // Air between here and there: everything goes blue, the feet of the hills into the haze.
          float air = 1.0 - exp( - ( d - 1100.0 ) / mix( 4200.0, 17000.0, vSnow * smoothstep( 120.0, 520.0, vP.y ) ) );
          air = max( air, smoothstep( 70.0, - 230.0, vP.y ) * 0.72 );
          vec3 haze = mix( uHorizon, uSky * 1.25, 0.30 + 0.25 * smoothstep( - 100.0, 420.0, vP.y ) );
          col = mix( col, haze, clamp( air, 0.0, 1.0 ) );
          // At night the villages are strings of lamps, and are seen through more air than their roofs are by day.
          col += uTown * house.y * ( house.z > 0.8 ? vec3( 0.75, 0.90, 1.0 ) : vec3( 1.0, 0.62, 0.28 ) ) * ( 0.5 + house.z ) * exp( - ( d - 1900.0 ) / 2600.0 );
          col = mix( col, uMist, uVeil );
          gl_FragColor = vec4( col, 1.0 - smoothstep( 0.55, 1.0, uVeil ) ); // cloud does not turn them grey, it takes them away
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.land = new THREE.Group();
    // The snows first, so that the haze at their feet lies behind the nearer ridges.
    for (const [i, g] of [snows(), foothills()].entries()) {
      const m = new THREE.Mesh(g, land);
      m.frustumCulled = false;
      m.renderOrder = 989 + i;
      this.land.add(m);
    }

    // Mist: three sheets one over another, torn at the edges, so that it has depth where it meets the hillside.
    const sheet = new THREE.CircleGeometry(4600, 72).rotateX(-Math.PI / 2);
    this.mist = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const m = new THREE.ShaderMaterial({
        uniforms: { ...u, uLayer: { value: i } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `
          varying vec3 vP;
          varying vec2 vL;
          void main() {
            vec4 p = modelMatrix * vec4( position, 1.0 );
            vP = p.xyz;
            vL = position.xz;
            gl_Position = projectionMatrix * viewMatrix * p;
          }`,
        fragmentShader: `
          ${NOISE}
          uniform vec3 uMist;
          uniform float uSea, uLayer;
          varying vec3 vP;
          varying vec2 vL;
          void main() {
            float t = uTime * 0.0011 * ( 1.0 + uLayer * 0.35 );
            vec4 a = texture2D( tNoise, vP.xz / 1900.0 + vec2( t, t * 0.4 ) + uLayer * 0.31 );
            vec4 b = texture2D( tNoise, vP.zx / 620.0 - vec2( t * 1.7, t ) );
            float body = a.r * 0.62 + b.g * 0.38;
            float cover = smoothstep( 0.30 + uLayer * 0.10, 0.60 + uLayer * 0.10, body );
            float far = length( vL );
            float alpha = cover * uSea * ( 1.0 - smoothstep( 3000.0, 4600.0, far ) ) * ( 0.92 - 0.2 * uLayer );
            // Billows catch the light on the side of the sun.
            float e = texture2D( tNoise, vP.xz / 1900.0 + vec2( t, t * 0.4 ) + uLayer * 0.31 + uSun.xz * 0.012 ).r;
            float lit = clamp( 0.62 + ( a.r - e ) * 3.2 + b.r * 0.35, 0.3, 1.5 );
            vec3 col = mix( uMist, uHorizon, smoothstep( 900.0, 4200.0, far ) ) * mix( 0.8, 1.0, lit ) + uSunColor * lit * 0.055;
            col = mix( col, uMist, uVeil );
            gl_FragColor = vec4( col, alpha );
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      const s = new THREE.Mesh(sheet, m);
      s.position.y = SEA + i * 11;
      s.renderOrder = 1010 + i;
      s.frustumCulled = false;
      this.mist.add(s);
    }
    // Both keep pace with whoever looks at them; the mountains hang back a little, as distant things do.
    const at = new THREE.Vector3();
    for (const m of this.land.children) m.onBeforeRender = (_, __, camera) => {
      camera.getWorldPosition(at);
      m.matrixWorld.setPosition(at.x, at.y * 0.5, at.z);
    };
    for (const s of this.mist.children) s.onBeforeRender = (_, __, camera) => {
      camera.getWorldPosition(at);
      s.matrixWorld.setPosition(at.x, s.position.y, at.z);
    };
    kit.scene.add(this.land, this.mist);
    kit.animated.push((time) => (u.uTime.value = time));
  }

  /** t: the look of the moment, from weather.js. */
  setLook(t) {
    const { u } = this;
    const dark = t.lightPower < 1 ? 0.6 : 1;
    u.uSun.value.copy(t.sunDir);
    u.uSunColor.value.copy(t.light).multiplyScalar(t.lightPower * 0.3);
    u.uSky.value.copy(t.hemiSky).multiplyScalar(t.hemi * 0.36 * dark);
    u.uHorizon.value.copy(t.fog).multiplyScalar(0.95);
    u.uMist.value.copy(t.mistColor).lerp(t.fog, 0.4);
    u.uVeil.value = smoothstep(t.fogDensity, 0.0016, 0.0042);
    this.land.visible = u.uVeil.value < 0.995;
    u.uSea.value = t.sea ?? 0.75;
    this.mist.children.forEach((m, i) => (m.position.y = SEA + i * 11 + (t.seaLift || 0)));
    u.uWhite.value = t.cover || 0;
    u.uGlow.value = t.alpenglow ?? 0;
    u.uTown.value = 1.5 * Math.min(1, t.windows);
  }
}
