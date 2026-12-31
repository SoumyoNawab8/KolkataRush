// Ambient Kolkata traffic: Ambassador taxis, yellow cabs, state buses, private buses and minibuses, autos, hatchbacks and motorcycles.
// The vehicles are modelled in Blender (tools/blender/build_vehicles.py). Each type is one vertex-coloured mesh and
// its lamps, drawn with one InstancedMesh each, and the same again in a plainer model for those further off.

import * as THREE from 'three';
import { mergeGeometries } from 'three';
import { POOLS, folkMaterial, outfit, seat, together } from '../world/figure.js';
import { unpack } from '../world/models.js';
import { weather } from '../world/shading.js';
import { TUNING } from './physics.js';
import { ridden } from './motorcycle.js';
import { occupants } from './occupants.js';
import { HILL_TYPES } from './hillVehicles.js';
import * as BUILT from './vehicles.data.js';
import { makeRng } from '../core/rng.js';
import { squeeze } from '../core/track.js';

const LANES = [-5.25, -1.75, 1.75, 5.25];
const HILL_LANES = [-2.9, 2.9]; // both the same way: for the day of the race the road is one-way
const BEHIND = 70; // metres: what falls further back than this is taken off the road
const AHEAD = 800;
const UNSEEN = 390; // metres from the player at which a vehicle may appear out of nothing
const HAIRPIN = 6.5; // m/s

let cache = null;

/** One Blender model as body and lamps. inside: who sits behind its glass, see occupants.js. */
function built(name, length, width, mass, inside) {
  cache ??= unpack(BUILT);
  const parts = (far = '') => cache[name + far] || cache[name];
  const join = (list) => (list.length > 1 ? mergeGeometries(list) : list[0].clone());
  const pick = (list) => ({
    body: join(list.filter((p) => p.material !== 'glow').map((p) => p.geometry)),
    lights: join(list.filter((p) => p.material === 'glow').map((p) => p.geometry)),
  });
  return { ...pick(parts()), far: pick(parts('_far')), length, width, mass, inside };
}

const ambassador = () => built('ambassador', 4.4, 1.66, 1100, { front: [[-0.33, 1.31], [0.33, 1.3]], flank: [[0.2, 1.31, true], [-0.72, 1.3]], full: 0.6, size: 0.95 });
const cab = () => built('cab', 3.65, 1.66, 950, { front: [[-0.34, 1.4], [0.34, 1.39]], flank: [[0.2, 1.4, true], [-0.62, 1.39]], full: 0.6 });
const hatchback = () => built('hatch', 3.65, 1.66, 950, { front: [[-0.34, 1.4], [0.34, 1.39]], flank: [[0.2, 1.4, true], [-0.62, 1.39]], full: 0.6 });
const bus = () => built('bus', 10.5, 2.5, 8000, { front: [[-0.62, 1.95]], flank: [-4.5, -3.8, -3.15, -2.4, -1.35, -0.3, 1.75, 2.6, 3.25].map((z) => [z, 1.92]) });
const minibus = () => built('minibus', 7.3, 2.5, 5200, { front: [[-0.62, 2.03]], flank: [-2.95, -2.2, -1.4, -0.95, -0.35, 0.3, 0.8, 1.4].map((z) => [z, 1.98]) });
const privateBus = () => built('private', 9.1, 2.5, 7000, { front: [[-0.62, 2.03]], flank: [-3.8, -2.8, -1.95, -1.25, -0.8, -0.2, 0.65, 1.65, 2.5].map((z) => [z, 1.98]) });
const auto = () => built('auto', 2.65, 1.3, 450);
/** An auto on its round: open at the sides, so all three can be seen. */
const drivenAuto = (rng) => {
  const sit = (kind, o) => seat({ kind, wear: outfit(kind, rng), own: rng(), ...o });
  return {
    ...auto(),
    folk: together([
      sit('man_shirt', { at: [0, 0.62, 0.02], size: 0.95, lean: 0.1, hands: [[0.27, 0.36, 0.42], [-0.27, 0.36, 0.42]], feet: [[0.15, -0.34, 0.42], [-0.15, -0.34, 0.42]] }),
      sit('woman_sari', { at: [0.27, 0.62, -0.62], size: 0.92, look: 0.5, feet: [[0.08, -0.34, 0.34], [-0.08, -0.34, 0.34]] }),
      sit('man_tee', { at: [-0.27, 0.62, -0.62], size: 0.94, look: -0.4, feet: [[0.1, -0.34, 0.34], [-0.1, -0.34, 0.34]] }),
    ]),
  };
};
const coach = () => built('coach', 10.5, 2.5, 8000);

/** The same vehicles standing at the kerb, their lamps out: one geometry each. */
const still = (make) => () => {
  const { body, lights } = make();
  return mergeGeometries([body, lights]);
};
export const PARKED = Object.fromEntries(Object.entries({ taxi: ambassador, cab, hatch: hatchback, auto, minibus, private: privateBus, coach }).map(([name, make]) => [name, still(make)]));
/** No two tour operators paint alike: the turquoise of the coach turned to another hue. */
const respray = (by) => () => {
  const g = PARKED.coach();
  const c = g.attributes.color;
  const q = new THREE.Color();
  const hsl = {};
  for (let i = 0; i < c.count; i++) {
    q.setRGB(c.getX(i), c.getY(i), c.getZ(i)).getHSL(hsl);
    if (hsl.s < 0.35 || hsl.h < 0.42 || hsl.h > 0.56) continue;
    q.setHSL((hsl.h + by) % 1, hsl.s, hsl.l);
    c.setXYZ(i, q.r, q.g, q.b);
  }
  return g;
};
PARKED.coach_pink = respray(0.42);
PARKED.coach_green = respray(0.84);

const PLAIN_FROM = 55; // metres from the player at which the plainer model takes over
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
    this.open = !!track.open; // a mountain road from one end to the other, instead of a circuit
    this.lanes = this.open ? HILL_LANES : LANES;
    this.extra = []; // what else is on the road and gives way to nobody: the vehicles of a train
    this.rng = makeRng(4242);
    this.material = dented(weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.12 }), 'gloss'));
    const cloth = dented(weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.08 }), 'gloss'));
    const dress = makeRng(77);
    const pool = [...new Set(this.open ? POOLS.hills : POOLS.plains)].filter((k) => k !== 'monk');
    const alone = ridden('#a3170f', dress, { kind: this.open ? 'man_jacket' : 'man_shirt', helmet: '#b51d16' });
    const pair = ridden('#15171a', dress, { kind: this.open ? 'man_jacket' : 'man_tee', helmet: '#17181a' }, { kind: this.open ? 'woman_coat' : 'woman_kameez', helmet: null });
    this.types = this.open ? [
      ...HILL_TYPES(),
      { ...hatchback(), weight: 0.16, speed: [11, 15], count: 6, tint: true },
      { ...alone, weight: 0.08, speed: [10, 14], count: 4, material: cloth },
      { ...pair, weight: 0.07, speed: [9, 13], count: 4, material: cloth },
    ] : [
      { ...ambassador(), weight: 0.17, speed: [12, 17], count: 8 },
      { ...cab(), weight: 0.12, speed: [13, 18], count: 7 },
      { ...hatchback(), weight: 0.21, speed: [14, 20], count: 12, tint: true },
      { ...bus(), weight: 0.07, speed: [9, 13], count: 5 },
      { ...minibus(), weight: 0.05, speed: [10, 14], count: 4 },
      { ...privateBus(), weight: 0.05, speed: [10, 14], count: 4 },
      { ...drivenAuto(dress), weight: 0.14, speed: [8, 12], count: 7 },
      { ...alone, weight: 0.11, speed: [11, 17], count: 8, material: cloth },
      { ...pair, weight: 0.08, speed: [10, 15], count: 6, material: cloth },
    ];
    for (const t of this.types) {
      if (t.inside) t.folk = together(occupants(t.body, { pool, rng: dress, ...t.inside }));
      t.draws = [t, t.far].filter(Boolean).map(({ body, lights, folk }) => {
        const dents = new THREE.InstancedBufferAttribute(new Float32Array(t.count * 4), 4).setUsage(THREE.DynamicDrawUsage);
        body.setAttribute('aDent', dents);
        const mesh = new THREE.InstancedMesh(body, t.material || this.material, t.count);
        const lamp = new THREE.InstancedMesh(lights, mats.glow, t.count);
        mesh.castShadow = mesh.receiveShadow = true;
        for (const m of [mesh, lamp]) {
          m.frustumCulled = false;
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          scene.add(m);
        }
        const white = new THREE.Color('#fff');
        for (let i = 0; i < t.count; i++) {
          if (t.tint) mesh.setColorAt(i, white);
          lamp.setColorAt(i, white);
        }
        // The people in it move with it: the same places, another mesh.
        const crew = folk && new THREE.InstancedMesh(folk, folkMaterial(), t.count);
        if (crew) {
          crew.instanceMatrix = mesh.instanceMatrix;
          crew.frustumCulled = false;
          crew.castShadow = crew.receiveShadow = !t.inside;
          scene.add(crew);
        }
        return { mesh, lamp, crew, dents, n: 0 };
      });
    }
    if (mats.contact) {
      const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      this.contact = new THREE.InstancedMesh(flat, mats.contact, 48);
      this.contact.frustumCulled = false;
      this.contact.renderOrder = 1;
      scene.add(this.contact);
    }
    this.focus = { x: 0, z: 0 }; // where the player is, for choosing between the two models
    this.cars = [];
    this.gain = new THREE.Color();
    this.dummy = new THREE.Object3D();
    this.pose = {};
    this.near = 14;
    this.far = 10;
  }

  /** sameWay: how many share the road ahead with the player. oncoming: how many come the other way, across a median; the one-way hill road has none, and far fewer of the others. */
  setCount(sameWay, oncoming) {
    this.near = this.open ? Math.max(3, Math.round(sameWay * 0.22)) : sameWay;
    this.far = this.open ? 0 : oncoming;
  }

  #pick() {
    let r = this.rng();
    for (const t of this.types) if ((r -= t.weight) <= 0) return t;
    return this.types[0];
  }

  /**
   * Everything drives round the same circuit as the race. What the player meets on the other carriageway is on its way
   * there: where the road doubles back it becomes traffic ahead. from, to: metres ahead of the player, along the lap for
   * those going the same way, along the road for the others.
   */
  #spawn(across, player, from, to, rivals = [], unseen = this.open ? 210 : UNSEEN) {
    const { rng, track } = this;
    const type = this.#pick();
    if (this.cars.filter((c) => c.type === type).length >= type.count) return;
    const dir = Math.sign(player.road.dir) || 1;
    for (let tries = 0; tries < 8; tries++) {
      const d = rng.range(from, to);
      const s = across ? track.onto(player.road.ps + dir * d, -dir) : player.s + d;
      if (this.open && !this.#within(s)) continue;
      if (s === null || (!across && !this.open && d > track.lap / 2)) continue;
      const lane = rng.int(0, this.lanes.length - 1);
      const half = type.length / 2;
      // Staggered spacing guarantees there is always a gap to thread.
      if (this.cars.some((c) => Math.abs(track.gap(c.s, s)) < half + c.type.length / 2 + (this.open ? 42 : c.lane === lane ? 16 : 11))) continue;
      const p = track.C.at(s, 0, this.pose);
      if (p.turn || Math.hypot(p.x - player.x, p.z - player.z) < unseen) continue;
      // Not out of thin air in front of a rival.
      if (rivals.some((r) => {
        const ahead = track.gap(r.s, s);
        return ahead > -30 && ahead < 40 + r.speed * 2;
      })) continue;
      const lat = this.lanes[lane] + (type.nimble ? rng.range(-0.9, 0.9) : 0);
      const speed = rng.range(...type.speed) + (this.open ? 0 : lane * 0.9);
      this.cars.push({
        at: { x: p.x, z: p.z, heading: p.heading, length: type.length, width: type.width, y0: 0.25, y1: type.length > 6 ? 3.3 : 1.45 }, type, s, way: 1, lane, lat, home: lat, lean: 0, speed, cruise: speed,
        yaw: 0, spin: 0, vLat: 0, hit: 0, passed: false, dent: [0, 0, 0, 0], wreck: 0, color: new THREE.Color(rng.pick(HATCH_COLORS)),
      });
      return;
    }
  }

  /** On a road with two ends: far enough from either. */
  #within(s) {
    const { C, P } = this.track;
    return s + C.line > 24 && s + C.line < P.length - 24;
  }

  /** Shares the road with the player, rather than running on the far side of the median. */
  #same(c, player) {
    const d = this.track.gap(player.s, c.s);
    return d > -BEHIND && d < AHEAD && c.way > 0;
  }

  reset(player) {
    this.cars = [];
    this.focus = player;
    for (let i = 0; i < this.near; i++) this.#spawn(false, player, 130, 720, [], 100);
    for (let i = 0; i < this.far; i++) this.#spawn(true, player, -60, 700, [], 40);
  }

  /** Moves traffic, recycles what falls behind, and resolves contact with the player and the rivals. */
  update(dt, player, rivals = []) {
    const { track } = this;
    this.focus = player;
    const racers = [player, ...rivals];
    const dir = Math.sign(player.road.dir) || 1;
    let same = 0;
    this.cars = this.cars.filter((c) => {
      if (this.open && !this.#within(c.s)) return false;
      if (this.#same(c, player)) return ++same;
      if (this.open) return false;
      const { ps, dir: way } = track.C.at(c.s, 0, this.pose);
      const ahead = (ps - player.road.ps) * dir;
      return way * dir < 0 && ahead > -BEHIND && ahead < AHEAD + 40;
    });
    if (same < this.near) this.#spawn(false, player, 430, AHEAD - 20, rivals);
    if (this.cars.length - same < this.far) this.#spawn(true, player, 450, AHEAD, rivals);

    for (const c of this.cars) {
      // Follow the vehicle in front.
      let limit = c.cruise;
      for (const o of this.cars) {
        if (o === c || o.lane !== c.lane) continue;
        const gap = track.gap(c.s, o.s) * c.way - (c.type.length + o.type.length) / 2;
        if (gap > 0 && gap < 12) limit = Math.min(limit, o.speed * (gap / 12));
      }
      // Stop for a train across the lane.
      for (const o of this.extra) {
        if (Math.abs(o.lat - c.lat) > 3.4) continue;
        const gap = track.gap(c.s, o.s) * c.way - (c.type.length + o.type.length) / 2;
        if (gap > -1 && gap < 30) limit = Math.min(limit, Math.max(0, gap - 6) * 0.5);
      }
      // Brake for a slow or stopped racer instead of shunting them along.
      for (const p of racers) {
        if (Math.abs(p.lat - c.lat) > 2.1) continue;
        const gap = track.gap(c.s, p.s) * c.way - TUNING.halfLength - c.type.length / 2;
        const see = c.way < 0 ? 45 : 16;
        if (gap > -1 && gap < see) limit = Math.min(limit, Math.max(0, p.vf * c.way) * Math.max(0, gap / 16) + (c.way < 0 ? gap * 0.16 : 0));
      }
      // Slow down in good time for a U-turn, and keep the long ones off its inside.
      const turn = track.turns.find((t) => {
        const to = track.gap(c.s, t.s);
        return to > -18 && to < 60;
      });
      if (turn) limit = Math.min(limit, HAIRPIN + Math.max(0, track.gap(c.s, turn.s) - 20) * 0.35);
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
        let want = turn ? Math.min(c.home, c.type.length > 6 ? -3.4 : 2) : c.home;
        const straight = want;
        // A motorcyclist looks in the mirror and moves over in good time.
        if (c.type.nimble) {
          for (const p of racers) {
            const ahead = track.gap(p.s, c.s);
            if (c.way < 0 || ahead < -3 || ahead > 20 + p.speed || Math.abs(p.lat - c.lat) > 2.6) continue;
            const room = track.half - 0.7;
            want = p.lat + (c.lat < p.lat ? -2.9 : 2.9);
            if (Math.abs(want) > room) want = p.lat - Math.sign(want) * 2.9;
            break;
          }
        }
        const step = clampAbs((want - c.lat) * Math.min(1, dt * (want === straight ? 0.7 : 3)), dt * 5);
        c.lat += step;
        c.lean += (step / Math.max(dt, 1e-4) * 0.09 - c.lean) * Math.min(1, dt * 6);
        c.yaw += (0 - c.yaw) * Math.min(1, dt * 1.6);
      }
      // Badly hit: it rolls to a halt with its hazard lamps going.
      if (c.wreck > 0.5) c.cruise = 0;
      const { k } = track.C.at(c.s, 0, this.pose);
      const on = c.s + (c.speed * c.way * dt) / squeeze({ k }, c.lat);
      c.s = this.open ? on : THREE.MathUtils.euclideanModulo(on, track.lap);
      for (const p of racers) this.#contact(c, p, p === player);
    }
    for (const c of this.extra) for (const p of racers) this.#contact(c, p, p === player);
  }

  /** own: it is the player, who is rewarded for close passes. */
  #contact(c, p, own) {
    const T = TUNING;
    const vs = c.speed * c.way; // along the road, against it if it comes towards us
    const wide = squeeze(p.road, (p.lat + c.lat) / 2);
    const ds = this.track.gap(p.s, c.s) * wide;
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
      if (c.hit <= 0 && gap < 1.15 && p.speed - vs > 14) {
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
      impact = rv + Math.abs(along - vs) * (c.way < 0 ? 0.03 : 0.06);
      p.vx -= road.rx * side * rv * share * 1.3 + p.vx * 0.012;
      p.vz -= road.rz * side * rv * share * 1.3 + p.vz * 0.012;
      c.vLat = side * (rv * (1 - share) * 1.3 + 1.2);
      c.spin = side * -0.25;
      at = [-side * 0.92, Math.max(-1.7, Math.min(1.7, ds))];
      this.#dent(c, side * c.type.width * 0.5 * c.way, -ds * c.way, impact);
    } else {
      // Nose-to-tail.
      const front = Math.sign(ds);
      p.x -= tx * front * os * share;
      p.z -= tz * front * os * share;
      c.s += (front * os * (1 - share)) / wide;
      const rv = Math.max(0, (along - vs) * front);
      impact = c.way < 0 ? rv * 0.55 : rv; // meeting head on would end every race
      p.vx -= tx * front * rv * share * 1.15;
      p.vz -= tz * front * rv * share * 1.15;
      c.speed = c.way < 0 ? c.speed - front * rv * (1 - share) * 1.1 : Math.max(0, c.speed + front * rv * (1 - share) * 1.1);
      const off = dl || 0.1;
      c.vLat = clampAbs(off * rv * 0.12, 4);
      c.spin = clampAbs(-off * rv * 0.05, 1.6);
      at = [clampAbs(-dl * 0.5, 0.7), front * 2.15];
      this.#dent(c, clampAbs(dl * 0.5, c.type.width * 0.4) * c.way, -front * c.type.length * 0.5 * c.way, impact);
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
    return this.types.flatMap((t) => t.draws.flatMap((d) => [d.mesh, d.lamp, d.crew].filter(Boolean)));
  }

  /** Where the vehicles closest to a point stand, as last drawn. */
  nearest(x, z, count) {
    const d = (c) => (c.at.x - x) ** 2 + (c.at.z - z) ** 2;
    return [...this.cars, ...this.extra].filter((c) => d(c) < 4900).sort((a, b) => d(a) - d(b)).slice(0, count).map((c) => c.at);
  }

  /** Writes instance transforms. extrapolate = seconds since the last physics step. */
  render(extrapolate) {
    for (const t of this.types) for (const d of t.draws) d.n = 0;
    const { dummy, pose, track } = this;
    let under = 0;
    for (const c of this.cars) {
      const t = c.type;
      track.C.at(c.s + c.speed * c.way * extrapolate, c.lat, pose);
      const heading = pose.heading + c.yaw + (c.way < 0 ? Math.PI : 0);
      const d = t.draws[Math.hypot(pose.x - this.focus.x, pose.z - this.focus.z) < PLAIN_FROM ? 0 : t.draws.length - 1];
      if (d.n >= t.count) continue;
      dummy.position.set(pose.x, pose.y + 0.03, pose.z);
      Object.assign(c.at, { x: pose.x, y: pose.y, z: pose.z, heading });
      dummy.rotation.set(0, heading, 0);
      dummy.rotateX(-Math.atan(pose.slope) * c.way);
      if (c.lean) dummy.rotateZ(c.lean);
      dummy.updateMatrix();
      d.mesh.setMatrixAt(d.n, dummy.matrix);
      d.lamp.setMatrixAt(d.n, dummy.matrix);
      d.dents.setXYZW(d.n, ...c.dent);
      // Hazard lamps blink on a car that has been hit; a wreck's are half dead.
      const blink = c.hit > 0 || c.wreck > 0.5 ? (Math.sin((this.clock || 0) * 9) > 0 ? 1.5 : 0.12) : 1;
      d.lamp.setColorAt(d.n, this.gain.setScalar(blink * (1 - c.wreck * 0.6)));
      if (t.tint) d.mesh.setColorAt(d.n, c.color);
      d.n++;
      if (this.contact && under < 48) {
        dummy.scale.set(t.width * 1.5, 1, t.length * 1.22);
        dummy.updateMatrix();
        this.contact.setMatrixAt(under++, dummy.matrix);
        dummy.scale.set(1, 1, 1);
      }
    }
    if (this.contact) {
      this.contact.count = under;
      this.contact.visible = under > 0;
      this.contact.instanceMatrix.needsUpdate = true;
    }
    for (const t of this.types) for (const { mesh, lamp, crew, dents, n } of t.draws) {
      mesh.count = lamp.count = n;
      mesh.visible = lamp.visible = n > 0;
      if (crew) {
        crew.count = n;
        crew.visible = n > 0;
      }
      if (!n) continue;
      mesh.instanceMatrix.needsUpdate = lamp.instanceMatrix.needsUpdate = true;
      dents.needsUpdate = lamp.instanceColor.needsUpdate = true;
      if (t.tint) mesh.instanceColor.needsUpdate = true;
    }
  }
}

const clampAbs = (v, m) => Math.max(-m, Math.min(m, v));
