// The hillside close to: ferns, boulders and rhododendrons beside the road, streams that come down the cuttings and
// swell in the monsoon, pluckers among the tea, kites over the valley, and smoke from the chimneys.

import * as THREE from 'three';
import { makeRng } from '../../core/rng.js';
import { GeoBuilder } from '../geometry.js';
import { shared } from '../shading.js';
import { canvas, toTexture } from '../textures.js';
import { crown } from './props.js';
import { steamPuff } from './textures.js';

function defineNature(kit, mat) {
  const { inst } = kit;
  const rng = makeRng(77);
  inst.define('fern', [{ geometry: crown([[0.34, 0.85, 0.62, 8], [0.42, 0.55, 0.2, 5]], rng, { width: 0.62, shade: 1.25 }), material: mat.needles, cast: false }], { thin: true });

  const rock = new THREE.IcosahedronGeometry(1, 1);
  const { position: at } = rock.attributes;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const k = 0.82 + 0.3 * Math.abs(Math.sin(x * 3.1 + z * 2.3) * Math.cos(y * 2.7 + x));
    at.setXYZ(i, x * k * 1.15, Math.max(-0.4, y * k * 0.78), z * k);
  }
  rock.computeVertexNormals();
  inst.define('boulder', [{ geometry: rock, material: mat.rock }], { thin: true });

  const flowers = new GeoBuilder();
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4;
    const u = 0.18 + 0.8 * ((i * 0.618) % 1);
    const r = 1.13 * Math.sqrt(1 - (u * 0.74) ** 2);
    flowers.put(new THREE.IcosahedronGeometry(0.105, 0), ['#d8203a', '#c2183a', '#ee4a5a'][i % 3], Math.sin(a) * r, u * 0.98, Math.cos(a) * r);
  }
  inst.define('rhododendron', [...mat.shrub, { geometry: flowers.build(), material: mat.paint, tint: false, cast: false }], { thin: true });

  // A tea plucker, up to her waist in the bushes: shawl, and the basket hanging from a band over her head.
  const cloth = new GeoBuilder().cyl(0.17, 0.27, 0.85, '#ffffff', 0, 0.42, 0, 9).cyl(0.13, 0.2, 0.52, '#ffffff', 0, 1.06, 0.04, 9, 0.2).put(new THREE.SphereGeometry(0.135, 10, 8), '#ffffff', 0, 1.5, 0.1);
  for (const e of [-1, 1]) cloth.bar([e * 0.18, 1.25, 0.08], [e * 0.22, 0.98, 0.42], 0.05, '#ffffff', 6);
  const rest = new GeoBuilder().put(new THREE.SphereGeometry(0.105, 9, 7), '#7a4e33', 0, 1.48, 0.15).cyl(0.27, 0.17, 0.62, '#a47a44', 0, 1.02, -0.32, 10, 0.12).put(new THREE.SphereGeometry(0.24, 9, 5), '#5f9a30', 0, 1.32, -0.35, 0, 0, 0, 1, 0.5, 1);
  for (const e of [-1, 1]) rest.bar([e * 0.13, 1.55, 0.06], [e * 0.2, 1.2, -0.25], 0.014, '#d8c9a4', 4).put(new THREE.SphereGeometry(0.045, 6, 5), '#7a4e33', e * 0.22, 0.97, 0.45);
  inst.define('plucker', [{ geometry: cloth.build(), material: mat.paint }, { geometry: rest.build(), material: mat.paint, tint: false }]);
}

/** Water running down the rock. It scrolls in the shader, and fills its bed as the ground soaks. */
function streamMaterial() {
  const rng = makeRng(12);
  const map = toTexture(canvas(128, 256, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 170; i++) {
      const v = rng.int(60, 255);
      g.fillStyle = `rgba(${v},${v},${v},.5)`;
      g.fillRect(rng() * 128, rng() * 256, rng.range(1, 4), rng.range(14, 80));
    }
  }), { srgb: false });
  const m = new THREE.MeshStandardMaterial({ color: 0xdfeaf0, roughness: 0.25, transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: { NO_COVER: '' } });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, { tFall: { value: map } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRun = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRun;\nuniform sampler2D tFall;\nuniform float uTime;') // uCover is declared for every lit material, see cover.js
      .replace('#include <color_fragment>', `
        float full = 0.30 + 0.70 * uCover.w;
        float a = texture2D( tFall, vec2( vRun.x * 0.45, vRun.y * 0.22 + uTime * 0.85 ) ).r;
        float b = texture2D( tFall, vec2( vRun.x * 0.8 + 0.3, vRun.y * 0.13 + uTime * 0.6 ) ).r;
        float bed = 1.0 - smoothstep( full * 0.55, full, abs( vRun.x ) + 0.16 * sin( vRun.y * 2.1 ) );
        diffuseColor.a = bed * clamp( a * 0.9 + b * 0.75 - 0.12 + 0.3 * uCover.w, 0.0, 0.92 );`);
  };
  m.customProgramCacheKey = () => 'hillstream';
  return m;
}

/** One stream down the cutting at s, following the wall and the bank above it. */
function stream(kit, ground, material, s) {
  const { P } = kit.track;
  const pts = ground.section(P.indexAt(s), 0).slice(0, 7);
  const path = [];
  for (let j = pts.length - 1; j > 0; j--) for (let k = 0; k < 3; k++) path.push([pts[j][0] + ((pts[j - 1][0] - pts[j][0]) * k) / 3, pts[j][1] + ((pts[j - 1][1] - pts[j][1]) * k) / 3]);
  path.push(pts[0]);
  const [pos, uv, idx] = [[], [], []];
  let run = 0;
  path.forEach(([l, h], r) => {
    if (r) run += Math.hypot(l - path[r - 1][0], h - path[r - 1][1]);
    for (let c = 0; c <= 4; c++) {
      const u = c / 2 - 1;
      const p = P.at(s + u * 1.25 + 0.35 * Math.sin(run * 0.7), l - 0.16);
      pos.push(p.x, p.y + h + 0.1, p.z);
      uv.push(u, -run);
      if (r && c) idx.push(r * 5 + c, r * 5 + c - 1, r * 5 + c - 6, r * 5 + c, r * 5 + c - 6, r * 5 + c - 5);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  kit.chunk(g, material, s - 20, s + 20);
  kit.inst.chunks.at(-1).range = 'near';
  // Wet boulders at the foot, and a stone channel that takes it away under the road.
  for (const [d, k] of [[-1.7, 0.42], [1.8, 0.5], [-0.9, 0.24]]) {
    const p = P.at(s + d, pts[0][0] + 0.05);
    kit.place('boulder', p.x, p.y, p.z, d * 3, s, k);
  }
}

/** Kites and crows, turning over the valley. Everything they do is done in the vertex shader. */
function birds(kit) {
  const { P } = kit.track;
  const rng = makeRng(303);
  const g = new THREE.BufferGeometry();
  // Two wings of two panels each, body and tail; z forward.
  const t = [
    [0, 0, 0.2], [0.5, 0.02, 0.12], [0.45, 0.02, -0.16], [0, 0, 0.2], [0.45, 0.02, -0.16], [0, 0, -0.18], [0.5, 0.02, 0.12], [1.15, 0, -0.1], [0.45, 0.02, -0.16],
    [0, 0, 0.2], [-0.45, 0.02, -0.16], [-0.5, 0.02, 0.12], [0, 0, 0.2], [0, 0, -0.18], [-0.45, 0.02, -0.16], [-0.5, 0.02, 0.12], [-0.45, 0.02, -0.16], [-1.15, 0, -0.1],
    [0, 0.03, 0.42], [0.07, 0, 0], [-0.07, 0, 0], [0, 0, -0.15], [0.17, 0, -0.52], [-0.17, 0, -0.52],
  ].flat();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3));
  const n = 34;
  const ring = new Float32Array(n * 4);
  const way = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const s = (Math.floor(i / 3) + 0.5) * (P.length / Math.ceil(n / 3));
    const p = P.at(s, rng.range(-70, 10));
    const crow = i % 3 === 2;
    ring.set([p.x, p.y + (crow ? rng.range(11, 17) : rng.range(20, 46)), p.z, crow ? rng.range(12, 24) : rng.range(22, 52)], i * 4);
    way.set([(crow ? 7 : 9) * (rng() < 0.5 ? 1 : -1), rng() * 6.28, crow ? 0.42 : rng.range(0.75, 1), crow ? 1 : 0], i * 4);
  }
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: shared.uTime, uFog: { value: new THREE.Color() }, uDense: { value: 0 } },
    vertexShader: `
      attribute vec4 aRing, aWay;
      uniform float uTime;
      varying float vFar, vEdge;
      void main() {
        float turn = aWay.y + uTime * aWay.x / aRing.w;
        float beat = aWay.w > 0.5 ? sin( uTime * 13.0 + aWay.y * 9.0 ) * 0.6 : sin( uTime * 7.0 + aWay.y ) * 0.4 * smoothstep( 0.55, 0.9, sin( uTime * 0.5 + aWay.y * 3.0 ) );
        vec3 p = position * aWay.z;
        p.y += abs( position.x ) * ( 0.16 + beat ) * aWay.z;
        float d = sign( aWay.x );
        p.y += p.x * 0.35 * d;
        vec2 c = vec2( cos( turn ), sin( turn ) );
        vec2 ahead = vec2( - c.y, c.x ) * d;
        vec3 w = aRing.xyz + vec3( c.x, 0.0, c.y ) * aRing.w + vec3( ahead.x, 0.0, ahead.y ) * p.z + vec3( ahead.y, 0.0, - ahead.x ) * p.x + vec3( 0.0, p.y + 2.5 * sin( uTime * 0.21 + aWay.y * 5.0 ), 0.0 );
        vec4 v = viewMatrix * vec4( w, 1.0 );
        vFar = - v.z;
        vEdge = abs( position.x );
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      uniform vec3 uFog;
      uniform float uDense;
      varying float vFar, vEdge;
      void main() {
        vec3 c = mix( vec3( 0.045, 0.032, 0.022 ), vec3( 0.12, 0.085, 0.055 ), vEdge );
        gl_FragColor = vec4( mix( c, uFog, 1.0 - exp( - uDense * uDense * vFar * vFar ) ), 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  g.setAttribute('aRing', new THREE.InstancedBufferAttribute(ring, 4));
  g.setAttribute('aWay', new THREE.InstancedBufferAttribute(way, 4));
  const mesh = new THREE.InstancedMesh(g, m, n);
  const one = new THREE.Matrix4();
  for (let i = 0; i < n; i++) mesh.setMatrixAt(i, one);
  mesh.frustumCulled = false;
  kit.scene.add(mesh);
  // They sit out rain, hail and snow, and sleep at night.
  kit.looks.push((look) => {
    m.uniforms.uFog.value.copy(look.fog);
    m.uniforms.uDense.value = look.fogDensity;
    mesh.visible = !(look.rain > 0.15 || look.snow > 0.15 || look.hail > 0.15 || look.halo > 0.5);
  });
}

/** Smoke from the chimneys and steam from the momo pots. list: [x, y, z, size] */
function vapour(kit, list) {
  const EACH = 7;
  const n = list.length * EACH;
  const at = new Float32Array(n * 3);
  const how = new Float32Array(n * 2);
  list.forEach(([x, y, z, size], i) => {
    for (let k = 0; k < EACH; k++) {
      at.set([x, y, z], (i * EACH + k) * 3);
      how.set([size, k / EACH + i * 0.37], (i * EACH + k) * 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('aHow', new THREE.BufferAttribute(how, 2));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: shared.uTime, uWind: shared.uWind, tPuff: { value: steamPuff() }, uLight: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uDense: { value: 0 }, uScale: { value: 620 } },
    vertexShader: `
      attribute vec2 aHow;
      uniform float uTime, uScale;
      uniform vec3 uWind;
      varying float vA, vFar;
      void main() {
        float life = fract( uTime * 0.17 + aHow.y );
        float up = life * ( 1.4 + 2.6 * aHow.x );
        vec3 p = position + vec3( uWind.x * 0.42 * up + 0.2 * sin( aHow.y * 40.0 + uTime * 0.7 ) * life, up, uWind.z * 0.42 * up );
        vec4 v = modelViewMatrix * vec4( p, 1.0 );
        vFar = - v.z;
        gl_Position = projectionMatrix * v;
        gl_PointSize = vFar > 190.0 ? 0.0 : min( ( 0.25 + 1.9 * life ) * aHow.x * uScale / max( 1.0, vFar ), 260.0 );
        vA = smoothstep( 0.0, 0.12, life ) * pow( 1.0 - life, 1.4 ) * 0.55 * ( 1.0 - smoothstep( 120.0, 190.0, vFar ) ) * smoothstep( 1.5, 6.0, vFar );
      }`,
    fragmentShader: `
      uniform sampler2D tPuff;
      uniform vec3 uLight, uFog;
      uniform float uDense;
      varying float vA, vFar;
      void main() {
        float a = texture2D( tPuff, gl_PointCoord ).a * vA;
        if ( a < 0.004 ) discard;
        gl_FragColor = vec4( mix( uLight * ( 1.1 - 0.35 * gl_PointCoord.y ), uFog, 1.0 - exp( - uDense * uDense * vFar * vFar ) ), a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  points.renderOrder = 1090;
  kit.scene.add(points);
  const shade = new THREE.Color();
  kit.looks.push((t) => {
    m.uniforms.uLight.value.copy(t.light).multiplyScalar(t.lightPower * 0.15).add(shade.copy(t.hemiSky).multiplyScalar(t.hemi * 0.3));
    m.uniforms.uFog.value.copy(t.fog);
    m.uniforms.uDense.value = t.fogDensity;
  });
}

/** Before the scenery is built: everything that is placed in numbers. */
export function growWild(works, { tea, town, garden, open }) {
  const { kit, ground, mats } = works;
  const { track } = kit;
  const { P } = track;
  const rng = makeRng(911);
  const c = new THREE.Color();
  defineNature(kit, mats);
  const put = (name, s, lat, scale, sink, color, space = 1.6) => {
    const p = P.at(s, lat);
    if (track.clearance(p.x, p.z) < space) return;
    kit.place(name, p.x, ground.height(s, lat) - sink, p.z, rng() * 6.28, s, scale, { color });
  };
  for (let s = 3; s < P.length - 3; s += 1.35) {
    const i = P.indexAt(s);
    if (open(s) || ground.crossing(s) || rng() < town(s) * 0.7) continue;
    const side = rng() < 0.62 ? 1 : -1;
    const k = side > 0 ? 0 : 1;
    if (side > 0 && garden(s) > 0.2) continue;
    const from = ground.edge[k][i] + ground.ledge[k][i];
    const r = rng();
    // Ferns grow out of the wall top and along the drop; boulders and flowering bushes further up.
    if (r < 0.66) put('fern', s, side * (from + (side > 0 ? rng.range(0.75, 2.6) : rng.range(0.5, 2))), rng.range(0.6, 1.35), 0.06, c.setRGB(0.8, 1.05, 0.55).multiplyScalar(rng.range(0.85, 1.3)).clone());
    else if (r < 0.82) put('boulder', s, side * (from + rng.range(1.2, 9)), [rng.range(0.25, 0.9), rng.range(0.25, 0.7), rng.range(0.25, 0.9)], 0.05, null);
    else if (tea(s) < 0.5) put('rhododendron', s, side * (from + rng.range(1.8, 9)), rng.range(0.6, 1.5), 0.1, c.setRGB(0.62, 0.86, 0.36).multiplyScalar(rng.range(0.8, 1.2)).clone());
  }
  // Pluckers in groups along the terraces below the road, and a few above it.
  const shawls = ['#c6322a', '#e0a92c', '#2a6db0', '#d8507a', '#2f8a58', '#efe9da', '#7a3a8a'];
  for (let s = 210; s < 2300; s += rng.range(70, 150)) for (let n = rng.int(3, 6), k = 0; k < n; k++) {
    const at = s + rng.range(-9, 9);
    const i = P.indexAt(at);
    const lat = -(ground.edge[1][i] + rng.pick([2.5, 4.05, 5.65]));
    if (-lat < ground.room[1][i] && (P.k[i] <= 0 || -lat < 0.7 / P.k[i])) put('plucker', at, lat, rng.range(0.94, 1.05), 0, new THREE.Color(rng.pick(shawls)), 1);
  }
}

/** After it: what is made one by one. streams: metres along the road. */
export function enliven(works, { streams }) {
  const { kit, ground } = works;
  const material = streamMaterial();
  for (const s of streams) stream(kit, ground, material, s);
  birds(kit);
  if (works.smoke.length) vapour(kit, works.smoke);
}
