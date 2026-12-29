// Ambient Kolkata traffic: yellow Ambassador taxis, blue-and-white buses, autos, hatchbacks and motorcycles.
// Each type is one merged, vertex-coloured mesh drawn with a single InstancedMesh.

import * as THREE from 'three';
import { GeoBuilder } from '../world/geometry.js';
import { weather } from '../world/shading.js';
import { buildBody } from './bodywork.js';
import { TUNING } from './physics.js';
import { ridden } from './motorcycle.js';
import { makeRng } from '../core/rng.js';

const LANES = [-5.25, -1.75, 1.75, 5.25];
const GLASS = '#10161d';

function addWheels(b, list, r, w) {
  for (const [x, z] of list) {
    b.add(new THREE.CylinderGeometry(r, r, w, 14).rotateZ(Math.PI / 2).translate(x, r, z), '#131416');
    b.add(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 10).rotateZ(Math.PI / 2).translate(x, r, z), '#a9adb0');
  }
}

function fromSpec(spec, paint) {
  const b = new GeoBuilder();
  const parts = buildBody({ lite: true, ...spec });
  parts.paint.forEach((g) => b.add(g, paint));
  parts.glass.forEach((g) => b.add(g, GLASS));
  parts.dark.forEach((g) => b.add(g, '#0c0d0f'));
  return b;
}

/** Hindustan Ambassador: tall rounded cabin, pontoon wings, round lamps and a roof sign. */
function ambassador() {
  const wheels = [{ z: 1.3, y: 0.33, arch: 0.37 }, { z: -1.2, y: 0.33, arch: 0.36 }];
  const b = fromSpec(
    {
      rear: -2.12, front: 2.12, inner: 0.52, wheels, crown: 2.2,
      width: [[-2.12, 0.62], [-1.9, 0.76], [-1.2, 0.83], [0, 0.82], [1.3, 0.83], [1.9, 0.78], [2.12, 0.62]],
      shoulder: [[-2.12, 0.72], [-1.6, 0.86], [-0.6, 0.93], [0.6, 0.93], [1.5, 0.88], [2.12, 0.72]],
      centre: [[-2.12, 0.78], [-1.5, 1.0], [-0.8, 1.04], [0.7, 1.08], [1.5, 1.03], [2.0, 0.92], [2.12, 0.76]],
      sill: [[-2.12, 0.36], [0, 0.26], [2.12, 0.36]],
      cabin: {
        from: -1.5, to: 0.95,
        roof: [[-1.5, 1.02], [-1.15, 1.36], [-0.7, 1.52], [-0.1, 1.56], [0.4, 1.5], [0.72, 1.28], [0.95, 1.06]],
        belt: [[-1.5, 0.6], [-0.7, 0.74], [0.5, 0.74], [0.95, 0.64]],
        top: [[-1.5, 0.5], [-0.6, 0.57], [0.4, 0.57], [0.95, 0.56]],
        glassSide: (z) => (z > -1.05 && z < -0.35) || (z > -0.24 && z < 0.5),
        glassTop: (z) => z > 0.42 || z < -0.98,
      },
    },
    '#f3b40c'
  );
  addWheels(b, [[0.7, 1.3], [-0.7, 1.3], [0.7, -1.2], [-0.7, -1.2]], 0.33, 0.18);
  for (const z of [2.16, -2.16]) b.box(1.5, 0.1, 0.09, '#c9cdd0', 0, 0.48, z);
  b.box(0.72, 0.2, 0.05, '#c9cdd0', 0, 0.68, 2.12);
  b.box(1.66, 0.07, 2.6, '#1c1d1f', 0, 0.84, 0);
  b.box(0.56, 0.17, 0.2, '#f7f7f2', 0, 1.65, -0.1);
  b.box(0.44, 0.07, 0.21, '#1a1b1d', 0, 1.65, -0.1);
  const l = new GeoBuilder();
  for (const s of [-1, 1]) {
    l.add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 14).rotateX(Math.PI / 2).translate(s * 0.52, 0.74, 2.13), '#fff2cf');
    l.box(0.09, 0.16, 0.04, '#d61408', s * 0.54, 0.68, -2.13);
  }
  return { body: b.build(), lights: l.build(), length: 4.3, width: 1.66, mass: 1100 };
}

function hatchback() {
  const wheels = [{ z: 1.18, y: 0.31, arch: 0.35 }, { z: -1.2, y: 0.31, arch: 0.35 }];
  const b = fromSpec(
    {
      rear: -1.82, front: 1.86, inner: 0.55, wheels,
      width: [[-1.82, 0.74], [-1.5, 0.83], [0, 0.84], [1.3, 0.82], [1.86, 0.64]],
      shoulder: [[-1.82, 0.9], [-0.5, 0.94], [0.8, 0.88], [1.5, 0.78], [1.86, 0.62]],
      centre: [[-1.82, 0.94], [-0.5, 1.0], [0.9, 0.98], [1.6, 0.84], [1.86, 0.66]],
      sill: [[-1.82, 0.34], [0, 0.22], [1.86, 0.24]],
      cabin: {
        from: -1.78, to: 1.0,
        roof: [[-1.78, 1.04], [-1.5, 1.36], [-0.9, 1.5], [0, 1.52], [0.4, 1.42], [1.0, 1.0]],
        belt: [[-1.78, 0.7], [-0.5, 0.78], [1, 0.68]],
        top: [[-1.78, 0.6], [0, 0.6], [1, 0.6]],
        glassSide: (z) => (z > -1.35 && z < -0.4) || (z > -0.3 && z < 0.62),
        glassTop: (z) => z > 0.34 || z < -1.42,
      },
    },
    '#ffffff'
  );
  addWheels(b, [[0.72, 1.18], [-0.72, 1.18], [0.72, -1.2], [-0.72, -1.2]], 0.31, 0.19);
  b.box(1.0, 0.16, 0.05, '#0d0e10', 0, 0.42, 1.85);
  b.box(1.5, 0.2, 0.08, '#16181a', 0, 0.42, -1.82);
  const l = new GeoBuilder();
  for (const s of [-1, 1]) {
    l.box(0.3, 0.12, 0.05, '#fff6e0', s * 0.52, 0.64, 1.8, -0.3, s * 0.4);
    l.box(0.12, 0.26, 0.04, '#d61408', s * 0.68, 0.84, -1.83);
  }
  return { body: b.build(), lights: l.build(), length: 3.7, width: 1.68, mass: 950 };
}

/** State bus in white over blue with a lit destination board. */
function bus() {
  const b = new GeoBuilder();
  const blue = '#1f62b8';
  const white = '#eef1f2';
  b.box(2.5, 1.15, 10, blue, 0, 1.0, 0);
  b.box(2.5, 0.16, 10.02, '#f7b90a', 0, 1.62, 0);
  b.box(2.44, 1.05, 9.9, GLASS, 0, 2.2, 0);
  b.box(2.5, 0.55, 10, white, 0, 2.95, 0);
  b.box(2.3, 0.16, 9.6, '#dfe4e7', 0, 3.28, 0);
  b.box(1.5, 0.28, 2, '#c4cacf', 0, 3.45, -1.5);
  for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) b.box(0.05, 1.06, 0.14, white, s * 1.23, 2.2, i * 1.12);
  for (const s of [-1, 1]) for (const z of [-4.94, 4.94]) b.box(0.16, 1.1, 0.12, white, s * 1.17, 2.2, z);
  b.box(2.52, 0.34, 0.2, '#22262b', 0, 0.55, 4.96);
  b.box(2.52, 0.34, 0.2, '#22262b', 0, 0.55, -4.96);
  addWheels(b, [[1.08, 3.2], [-1.08, 3.2], [1.08, -2.9], [-1.08, -2.9]], 0.48, 0.3);
  const l = new GeoBuilder();
  l.box(1.7, 0.3, 0.04, '#ff9a1f', 0, 2.95, 5.02);
  l.box(1.2, 0.24, 0.04, '#ff9a1f', 0, 2.95, -5.02);
  for (const s of [-1, 1]) {
    l.box(0.34, 0.2, 0.05, '#fff2cf', s * 0.92, 0.95, 5.02);
    l.box(0.18, 0.46, 0.05, '#d61408', s * 1.08, 1.2, -5.02);
  }
  return { body: b.build(), lights: l.build(), length: 10, width: 2.5, mass: 8000 };
}

/** Green-and-yellow auto-rickshaw. */
function auto() {
  const b = new GeoBuilder();
  const g = '#0f7a3c';
  const y = '#f7c313';
  b.box(1.24, 0.62, 1.5, g, 0, 0.68, -0.5);
  b.box(0.95, 0.12, 1, '#17191b', 0, 0.42, 0.6);
  b.add(new THREE.CylinderGeometry(0.42, 0.56, 0.72, 14, 1, false, -Math.PI / 2, Math.PI).translate(0, 0.76, 0.85), g);
  b.box(1.02, 0.6, 0.05, GLASS, 0, 1.36, 0.86, -0.18);
  b.add(new THREE.CylinderGeometry(0.66, 0.66, 2.2, 18, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).scale(1, 0.42, 1).translate(0, 1.6, -0.15), y);
  b.box(1.28, 0.66, 0.05, y, 0, 1.3, -1.22);
  b.box(0.6, 0.28, 0.06, GLASS, 0, 1.42, -1.23);
  for (const s of [-1, 1]) {
    b.bar([s * 0.56, 0.9, 0.85], [s * 0.6, 1.66, 0.75], 0.03, '#1b1c1e', 5);
    b.bar([s * 0.6, 0.9, 0.1], [s * 0.6, 1.66, 0.1], 0.03, '#1b1c1e', 5);
  }
  b.box(1.1, 0.3, 0.4, '#27292c', 0, 1.0, -0.7);
  addWheels(b, [[0.58, -0.8], [-0.58, -0.8], [0, 1.1]], 0.23, 0.12);
  const l = new GeoBuilder();
  l.add(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 12).rotateX(Math.PI / 2).translate(0, 0.94, 1.4), '#fff2cf');
  for (const s of [-1, 1]) l.box(0.1, 0.12, 0.04, '#d61408', s * 0.52, 0.86, -1.27);
  return { body: b.build(), lights: l.build(), length: 2.7, width: 1.3, mass: 450 };
}

/** The same vehicles standing at the kerb. */
export const PARKED = { taxi: ambassador, hatch: hatchback, auto };

const HATCH_COLORS = ['#ecebe6', '#dfe0de', '#c9ccd0', '#f1f0ec', '#8c1d18', '#23364f', '#ecebe6', '#4b5157', '#7a5a3a', '#14532d'];

/**
 * Dents for instanced cars: aDent holds where the worst blow landed (x, z in the car's own metres), how hard
 * it was, and how scraped the paint is. The nearest metal is pushed in and crumpled in the vertex shader.
 */
function dented(material) {
  const inner = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    inner.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aDent;
        varying float vScrape;
        float dentAt( vec3 p ) { return pow( max( 0.0, 1.0 - length( ( p - vec3( aDent.x, 0.75, aDent.y ) ) * vec3( 1.0, 0.75, 1.0 ) ) / ( 0.75 + aDent.z * 0.75 ) ), 1.3 ) * min( 1.0, aDent.z * 3.0 ); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float dentK = dentAt( position );
        objectNormal = normalize( objectNormal + dentK * 0.9 * vec3( sin( position.z * 31.0 + position.y * 13.0 ), sin( position.x * 27.0 + position.z * 9.0 ), sin( position.x * 23.0 + position.y * 19.0 ) ) );`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 dentTo = -normalize( vec2( aDent.x, aDent.y ) + 0.0001 );
        transformed.xz += dentTo * dentK * ( 0.10 + aDent.z * 0.42 );
        transformed += dentK * 0.05 * sin( position.zxy * 24.0 );
        vScrape = dentK * aDent.w;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vScrape;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.13, 0.125, 0.12 ), clamp( vScrape * 1.5 - 0.25, 0.0, 0.8 ) );');
  };
  material.customProgramCacheKey = () => `${key}|dent`;
  return material;
}

export class Traffic {
  constructor(scene, track, mats) {
    this.track = track;
    this.rng = makeRng(4242);
    this.material = dented(weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.12 }), 'gloss'));
    const cloth = dented(weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.08 }), 'gloss'));
    const alone = ridden('#a3170f', { shirt: '#d9dce0', trousers: '#2b3442', skin: '#8a5a3c', helmet: '#b51d16' });
    const pair = ridden('#15171a', { shirt: '#3f6ea3', trousers: '#4a4438', skin: '#7a4e33', helmet: '#17181a' }, { shirt: '#c9822e', trousers: '#23252b', skin: '#94643f', helmet: null });
    this.types = [
      { ...ambassador(), weight: 0.22, speed: [12, 17], count: 10 },
      { ...hatchback(), weight: 0.31, speed: [14, 20], count: 14, tint: true },
      { ...bus(), weight: 0.11, speed: [9, 13], count: 6 },
      { ...auto(), weight: 0.13, speed: [8, 12], count: 7 },
      { ...alone, weight: 0.13, speed: [11, 17], count: 8, material: cloth },
      { ...pair, weight: 0.1, speed: [10, 15], count: 6, material: cloth },
    ];
    for (const t of this.types) {
      t.dents = new THREE.InstancedBufferAttribute(new Float32Array(t.count * 4), 4).setUsage(THREE.DynamicDrawUsage);
      t.body.setAttribute('aDent', t.dents);
      t.mesh = new THREE.InstancedMesh(t.body, t.material || this.material, t.count);
      t.lamp = new THREE.InstancedMesh(t.lights, mats.glow, t.count);
      t.mesh.castShadow = t.mesh.receiveShadow = true;
      for (const m of [t.mesh, t.lamp]) {
        m.frustumCulled = false;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        scene.add(m);
      }
      const white = new THREE.Color('#fff');
      for (let i = 0; i < t.count; i++) {
        if (t.tint) t.mesh.setColorAt(i, white);
        t.lamp.setColorAt(i, white);
      }
    }
    this.cars = [];
    this.gain = new THREE.Color();
    this.dummy = new THREE.Object3D();
    this.pose = {};
    this.near = 14;
    this.far = 10;
  }

  setCount(sameWay, oncoming) {
    this.near = sameWay;
    this.far = oncoming;
  }

  #pick() {
    let r = this.rng();
    for (const t of this.types) if ((r -= t.weight) <= 0) return t;
    return this.types[0];
  }

  #spawn(oncoming, sMin, sMax, rivals = []) {
    const { rng } = this;
    const type = this.#pick();
    if (this.cars.filter((c) => c.type === type).length >= type.count) return;
    for (let tries = 0; tries < 8; tries++) {
      const s = rng.range(sMin, sMax);
      const lane = rng.int(0, 3);
      const half = type.length / 2;
      // Staggered spacing guarantees there is always a gap to thread.
      if (this.cars.some((c) => c.oncoming === oncoming && Math.abs(c.s - s) < half + c.type.length / 2 + (c.lane === lane ? 16 : 11))) continue;
      if (!oncoming && rivals.some((r) => s - r.s > -30 && s - r.s < 40 + r.speed * 2)) continue; // not out of thin air in front of a rival
      const lat = LANES[lane] + (type.nimble ? rng.range(-0.9, 0.9) : 0);
      const speed = rng.range(...type.speed) + (oncoming ? 4 : lane * 0.9);
      this.cars.push({
        at: { x: 0, z: 0, heading: 0, length: type.length, width: type.width, y0: 0.25, y1: type.length > 6 ? 3.3 : 1.45 }, type, s, lane, oncoming, lat, home: lat, lean: 0, speed, cruise: speed,
        yaw: 0, spin: 0, vLat: 0, hit: 0, passed: false, dent: [0, 0, 0, 0], wreck: 0, color: new THREE.Color(rng.pick(HATCH_COLORS)),
      });
      return;
    }
  }

  reset(playerS) {
    this.cars = [];
    const { finishS } = this.track;
    for (let i = 0; i < this.near; i++) this.#spawn(false, playerS + 130, Math.min(playerS + 720, finishS - 60));
    for (let i = 0; i < this.far; i++) this.#spawn(true, Math.max(20, playerS - 60), playerS + 700);
  }

  /** Moves traffic, recycles what falls behind, and resolves contact with the player and the rivals. */
  update(dt, player, rivals = []) {
    const { track } = this;
    const ps = player.s;
    const racers = [player, ...rivals];
    const keep = (c) => (c.oncoming ? c.s > ps - 70 && c.s > 12 : c.s > ps - 60 && c.s < track.length - 20);
    this.cars = this.cars.filter(keep);

    let same = 0;
    for (const c of this.cars) if (!c.oncoming) same++;
    const ahead = ps + 430;
    if (same < this.near && ahead < track.finishS - 120) this.#spawn(false, ahead, Math.min(ps + 780, track.finishS - 60), rivals);
    if (this.cars.length - same < this.far && ps + 450 < track.length - 30) this.#spawn(true, ps + 450, Math.min(ps + 800, track.length - 25));

    for (const c of this.cars) {
      // Follow the vehicle in front.
      let limit = c.cruise;
      for (const o of this.cars) {
        if (o === c || o.oncoming !== c.oncoming || o.lane !== c.lane) continue;
        const gap = (c.oncoming ? c.s - o.s : o.s - c.s) - (c.type.length + o.type.length) / 2;
        if (gap > 0 && gap < 12) limit = Math.min(limit, o.speed * (gap / 12));
      }
      // Brake for a slow or stopped racer instead of shunting them along.
      if (!c.oncoming) {
        for (const p of racers) {
          if (Math.abs(p.lat - c.lat) > 2.1) continue;
          const gap = p.s - c.s - TUNING.halfLength - c.type.length / 2;
          if (gap > -1 && gap < 16) limit = Math.min(limit, Math.max(0, p.vf) * Math.max(0, gap / 16));
        }
      }
      if (c.hit > 0) {
        c.hit -= dt;
        c.speed += (0 - c.speed) * Math.min(1, dt * 0.8);
        c.lat += c.vLat * dt;
        c.vLat *= Math.exp(-2.4 * dt);
        c.yaw += c.spin * dt;
        c.spin *= Math.exp(-2.2 * dt);
        const edge = track.half - c.type.width / 2;
        if (Math.abs(c.lat) > edge) {
          c.lat = Math.sign(c.lat) * edge;
          c.vLat *= -0.3;
        }
      } else {
        c.speed += (limit - c.speed) * Math.min(1, dt * (limit < c.speed ? 3.2 : 1.4));
        let want = c.home;
        // A motorcyclist looks in the mirror and moves over in good time.
        if (c.type.nimble && !c.oncoming) {
          for (const p of racers) {
            if (c.s - p.s < -3 || c.s - p.s > 20 + p.speed || Math.abs(p.lat - c.lat) > 2.6) continue;
            const room = track.half - 0.7;
            want = p.lat + (c.lat < p.lat ? -2.9 : 2.9);
            if (Math.abs(want) > room) want = p.lat - Math.sign(want) * 2.9;
            break;
          }
        }
        const step = clampAbs((want - c.lat) * Math.min(1, dt * (want === c.home ? 0.7 : 3)), dt * 5);
        c.lat += step;
        c.lean += (step / Math.max(dt, 1e-4) * 0.09 - c.lean) * Math.min(1, dt * 6);
        c.yaw += (0 - c.yaw) * Math.min(1, dt * 1.6);
      }
      // Badly hit: it rolls to a halt with its hazard lamps going.
      if (c.wreck > 0.5) c.cruise = 0;
      c.s += (c.oncoming ? -c.speed : c.speed) * dt;
      if (!c.oncoming) for (const p of racers) this.#contact(c, p, p === player);
    }
  }

  /** own: it is the player, who is rewarded for close passes. */
  #contact(c, p, own) {
    const T = TUNING;
    const ds = c.s - p.s;
    if (Math.abs(ds) > 14) return;
    const road = p.road;
    let rel = p.heading - road.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const pl = Math.abs(Math.cos(rel)) * T.halfLength + Math.abs(Math.sin(rel)) * T.halfWidth;
    const pw = Math.abs(Math.cos(rel)) * T.halfWidth + Math.abs(Math.sin(rel)) * T.halfLength;
    const dl = c.lat - p.lat;
    const os = pl + c.type.length / 2 - Math.abs(ds);
    const ol = pw + c.type.width / 2 - Math.abs(dl);

    // Close pass at speed: reward it once.
    if (own && !c.passed && ds < -c.type.length / 2 - 1) {
      c.passed = true;
      const gap = Math.abs(dl) - T.halfWidth - c.type.width / 2;
      if (c.hit <= 0 && gap < 1.15 && p.speed - c.speed > 14) {
        p.nitro = Math.min(1, p.nitro + 0.09);
        p.events.push({ type: 'nearMiss' });
      }
    }
    if (os <= 0 || ol <= 0) return;
    if (c.type.nimble) { // riders are only ever nudged aside, never knocked down
      const edge = this.track.half - 0.4;
      const side = Math.sign(dl) || 1;
      const to = c.lat + side * ol;
      c.lat = clampAbs(to, edge);
      p.x -= road.rx * (to - c.lat);
      p.z -= road.rz * (to - c.lat);
      return;
    }

    // Forward along the road, recovered from its right vector.
    const tx = road.rz;
    const tz = -road.rx;
    const along = p.vx * tx + p.vz * tz;
    const across = p.vx * road.rx + p.vz * road.rz;
    const share = c.type.mass / (c.type.mass + 1250);
    let impact;
    let at; // where the player's car was struck: metres to its left, metres ahead
    if (ol < os * 0.6 || Math.abs(ds) < c.type.length * 0.3) {
      // Side swipe.
      const side = Math.sign(dl) || 1;
      const push = ol * share;
      p.x -= road.rx * side * push;
      p.z -= road.rz * side * push;
      c.lat += side * ol * (1 - share);
      const rv = Math.max(0, across * side - c.vLat * side);
      impact = rv + Math.abs(along - c.speed) * 0.06;
      p.vx -= road.rx * side * rv * share * 1.3 + p.vx * 0.012;
      p.vz -= road.rz * side * rv * share * 1.3 + p.vz * 0.012;
      c.vLat = side * (rv * (1 - share) * 1.3 + 1.2);
      c.spin = side * -0.25;
      at = [-side * 0.92, Math.max(-1.7, Math.min(1.7, ds))];
      this.#dent(c, side * c.type.width * 0.5, -ds, impact);
    } else {
      // Nose-to-tail.
      const front = Math.sign(ds);
      p.x -= tx * front * os * share;
      p.z -= tz * front * os * share;
      c.s += front * os * (1 - share);
      const rv = Math.max(0, (along - c.speed) * front);
      impact = rv;
      p.vx -= tx * front * rv * share * 1.15;
      p.vz -= tz * front * rv * share * 1.15;
      c.speed = Math.max(0, c.speed + front * rv * (1 - share) * 1.1);
      const off = dl || 0.1;
      c.vLat = clampAbs(off * rv * 0.12, 4);
      c.spin = clampAbs(-off * rv * 0.05, 1.6);
      at = [clampAbs(-dl * 0.5, 0.7), front * 2.15];
      this.#dent(c, clampAbs(dl * 0.5, c.type.width * 0.4), -front * c.type.length * 0.5, impact);
    }
    c.hit = Math.max(c.hit, 1.6);
    if (own) c.passed = true;
    if (impact > 0.8) p.events.push({ type: 'car', impact, side: Math.sign(dl) || 1, at });
  }

  /** x, z: where it was struck, in its own metres. The harder of two blows is the one that shows. */
  #dent(c, x, z, impact) {
    const force = Math.min(1, Math.max(0, impact - 1.5) / 22);
    if (force <= 0) return;
    c.wreck = Math.min(1, c.wreck + force * (c.type.mass > 4000 ? 0.4 : 1.1));
    if (force > c.dent[2]) c.dent = [x, z, force, 0.6 + force];
    else c.dent[2] = Math.min(1, c.dent[2] + force * 0.3);
  }

  get meshes() {
    return this.types.flatMap((t) => [t.mesh, t.lamp]);
  }

  /** Where the vehicles closest to a point stand, as last drawn. */
  nearest(x, z, count) {
    const d = (c) => (c.at.x - x) ** 2 + (c.at.z - z) ** 2;
    return this.cars.filter((c) => d(c) < 4900).sort((a, b) => d(a) - d(b)).slice(0, count).map((c) => c.at);
  }

  /** Writes instance transforms. extrapolate = seconds since the last physics step. */
  render(extrapolate) {
    for (const t of this.types) t.n = 0;
    const { dummy, pose, track } = this;
    for (const c of this.cars) {
      const t = c.type;
      if (t.n >= t.count) continue;
      const path = c.oncoming ? track.O : track.P;
      const s = c.s + (c.oncoming ? -c.speed : c.speed) * extrapolate;
      // Oncoming cars drive the O path backwards; both paths share sample indices, not arc lengths.
      const at = c.oncoming ? s * (track.O.length / track.P.length) : s;
      path.at(Math.min(path.length - 1, Math.max(0, at)), c.lat, pose);
      dummy.position.set(pose.x, pose.y + 0.03, pose.z);
      Object.assign(c.at, { x: pose.x, y: pose.y, z: pose.z, heading: pose.heading + c.yaw });
      dummy.rotation.set(0, pose.heading + c.yaw + (c.oncoming ? Math.PI : 0), 0);
      dummy.rotateX((c.oncoming ? 1 : -1) * Math.atan(pose.slope));
      if (c.lean) dummy.rotateZ(c.lean);
      dummy.updateMatrix();
      t.mesh.setMatrixAt(t.n, dummy.matrix);
      t.lamp.setMatrixAt(t.n, dummy.matrix);
      t.dents.setXYZW(t.n, ...c.dent);
      // Hazard lamps blink on a car that has been hit; a wreck's are half dead.
      const blink = c.hit > 0 || c.wreck > 0.5 ? (Math.sin((this.clock || 0) * 9) > 0 ? 1.5 : 0.12) : 1;
      t.lamp.setColorAt(t.n, this.gain.setScalar(blink * (1 - c.wreck * 0.6)));
      if (t.tint) t.mesh.setColorAt(t.n, c.color);
      t.n++;
    }
    for (const t of this.types) {
      t.mesh.count = t.lamp.count = t.n;
      t.mesh.instanceMatrix.needsUpdate = t.lamp.instanceMatrix.needsUpdate = true;
      t.dents.needsUpdate = t.lamp.instanceColor.needsUpdate = true;
      if (t.tint) t.mesh.instanceColor.needsUpdate = true;
    }
  }
}

const clampAbs = (v, m) => Math.max(-m, Math.min(m, v));
