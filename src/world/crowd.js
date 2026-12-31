// The people at the roadside. Some have come out to watch: they clap, wave, jump, film and hold up placards, turn their
// heads after the car, and grow louder as it comes near. Others have a day of their own: they walk along the pavement
// with their shopping, stand talking, sit on a bench, telephone, or warm their hands. What they look like and how they
// bend is in figure.js; every movement is worked out in the vertex shader, so a hundred of them cost a handful of draw calls.

import * as THREE from 'three';
import { CARRY, CLAP, FILM, HOLD, JUMP, PHONE, POOLS, POSE, SIT, STAND, STRIDE, TALK, WALK, WARM, WAVE, body, clothe, inSkirt, outfit } from './figure.js';
import { GeoBuilder } from './geometry.js';
import { shared } from './shading.js';
import { BENGALI_FONT } from './textures.js';
import { makeRng } from '../core/rng.js';

const NEAR_CAP = 40;
const MID_CAP = 40;
const FAR_CAP = 90;
const TURN = 1.1; // seconds a walker takes to turn round

const SIZE = 'length( instanceMatrix[ 1 ].xyz )';
const PLACE = `#include <begin_vertex>
  { vec3 un = vec3( 0.0, 1.0, 0.0 ); act( transformed, un, instanceMatrix[ 3 ].xyz, ${SIZE} ); }`;

const CALLS = ['সাবাশ!', 'জোরে চালাও!', 'এগিয়ে চলো!', 'দারুণ!', 'কলকাতা রাশ', 'আমাদের চ্যাম্পিয়ন'];

/** Hand-lettered placards, two across and three down; a strip of plain cloth colours for flags beneath. */
function placards() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext('2d');
  const rng = makeRng(31);
  const looks = [['#f7f3e6', '#c3161c'], ['#ffd21f', '#1b2a6b'], ['#f7f3e6', '#1b57b0'], ['#c3161c', '#fff6d8'], ['#1b57b0', '#ffffff'], ['#f7f3e6', '#14733a']];
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  CALLS.forEach((text, i) => {
    const [x, y] = [(i % 2) * 512, Math.floor(i / 2) * 256];
    g.fillStyle = looks[i][0];
    g.fillRect(x, y, 512, 256);
    g.strokeStyle = looks[i][1];
    g.lineWidth = 9;
    g.strokeRect(x + 14, y + 14, 484, 228);
    g.save();
    g.translate(x + 256, y + 134);
    g.rotate(rng.range(-0.04, 0.04));
    g.fillStyle = looks[i][1];
    let size = 118;
    do g.font = `700 ${(size -= 4)}px ${BENGALI_FONT}`;
    while (g.measureText(text).width > 440);
    g.fillText(text, 0, 0);
    g.restore();
  });
  ['#ff8a14', '#f7f7f2', '#1b57b0', '#ffd21f', '#c3161c', '#14733a'].forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect(i * 170, 768, 171, 256);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Crowd {
  constructor(scene, kit) {
    this.kit = kit;
    this.scene = scene;
    this.people = [];
    this.walkers = [];
    this.pool = POOLS.plains;
    this.rng = makeRng(2604);
    this.level = 0; // how loud the nearest group is, 0..1
    this.center = new THREE.Vector3();
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    this.material.onBeforeCompile = (shader) => {
      clothe(shader);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${POSE}\nattribute vec4 aOne, aTwo;\nvarying vec4 vOne, vTwo;\nvarying vec3 vRest;\nvarying vec2 vPart, vMood;`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nvec3 posed = position;\nact( posed, objectNormal, instanceMatrix[ 3 ].xyz, ${SIZE} );`)
        .replace('#include <begin_vertex>', 'vec3 transformed = posed;\nvOne = aOne; vTwo = aTwo; vRest = position; vPart = uv; vMood = mood( aAct.x, aAct.y );');
    };
    this.material.customProgramCacheKey = () => 'crowd';
    this.depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    this.depth.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uTime: shared.uTime, uStar: shared.uStar });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${POSE}`).replace('#include <begin_vertex>', PLACE);
    };
    this.depth.customProgramCacheKey = () => 'crowd shadow';
    this.meshes = {}; // by kind, as they are wanted
    const instanced = (...a) => this.#instanced(...a);

    // Placards on sticks, small flags, and the telephones of those who film.
    const board = new GeoBuilder();
    board.box(0.86, 0.46, 0.012, '#ffffff', 0, 2.16, 0.36, -0.06);
    board.bar([0, 1.62, 0.375], [0, 1.98, 0.35], 0.014, '#a88a52', 6);
    const flag = new GeoBuilder();
    flag.add(new THREE.PlaneGeometry(0.62, 0.4, 10, 4).translate(0.33, 2.36, 0.36), '#ffffff');
    flag.bar([0, 1.6, 0.375], [0, 2.58, 0.36], 0.009, '#c9b48a', 6);
    // The telephone lies in the right hand of the standing figure, so it follows the arm like any other part of it.
    const phone = new THREE.BoxGeometry(0.008, 0.15, 0.074).rotateZ(-0.349).translate(0.185 + 0.9397 * 0.645, 1.4 - 0.342 * 0.645, 0);
    phone.attributes.uv.array.fill(12.5);
    phone.setAttribute('color', new THREE.BufferAttribute(new Float32Array(72).fill(1), 3));
    this.phone = instanced(phone, 40, this.material, ['aAct', 'aOne', 'aTwo']);
    this.phone.customDepthMaterial = this.depth;
    this.propMaterial = new THREE.MeshStandardMaterial({ map: placards(), vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
    const prop = (shader) => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aAct, aTile;\nuniform float uTime;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = color.r > 0.98 ? aTile.xy + uv * aTile.zw : vec2( 0.25, 0.1 );\n#endif')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float T = uTime * aAct.z + aAct.y * 6.2831;
          transformed.y += 0.05 * sin( T * 4.0 );
          float flap = aAct.x > 0.5 ? max( 0.0, transformed.x ) : 0.0;
          transformed.z += flap * 0.22 * sin( uTime * 11.0 - transformed.x * 9.0 + aAct.y * 9.0 );
          float lean = 0.10 * sin( T * 2.0 );
          transformed.x += ( transformed.y - 1.5 ) * lean;`);
    };
    this.propMaterial.onBeforeCompile = prop;
    this.props = {
      board: instanced(board.build(), 40, this.propMaterial, ['aAct', 'aTile']),
      flag: instanced(flag.build(), 40, this.propMaterial, ['aAct', 'aTile']),
    };
    this.dummy = new THREE.Object3D();
    this.last = new THREE.Vector3(1e9, 0, 0);
    this.reach = 150;
    this.near = 26;
    this.share = 1;
  }

  /** Who lives here: 'plains' or 'hills'. */
  dress(where) {
    this.pool = POOLS[where];
  }

  #instanced(geometry, cap, material, extra) {
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv', 'color']) if (geometry.attributes[k]) g.setAttribute(k, geometry.attributes[k]);
    g.setIndex(geometry.index);
    for (const k of extra) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(g, material, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.castShadow = m.receiveShadow = true;
    m.count = 0;
    m.name = 'crowd';
    this.scene.add(m);
    return m;
  }

  /** Fine, middling and plain model of one kind of person. */
  #bodies(kind) {
    return (this.meshes[kind] ??= [['', NEAR_CAP], ['.lod', MID_CAP], ['.far', FAR_CAP]].map(([lod, cap]) => {
      const m = this.#instanced(body(kind, lod), cap, this.material, ['aAct', 'aOne', 'aTwo']);
      m.customDepthMaterial = this.depth;
      m.castShadow = lod !== '.far';
      return m;
    }));
  }

  /** One person at a world position, facing yaw. sit: height of the seat over y. calm: not here for the race. */
  add(x, y, z, yaw, s, { act = null, kind = null, scale = null, sit = 0.46, calm = false } = {}) {
    const { rng } = this;
    kind ??= rng.pick(this.pool);
    act ??= calm
      ? rng.pick([STAND, STAND, TALK, TALK, TALK, PHONE, PHONE, FILM, WAVE, ...(this.pool === POOLS.hills ? [WARM, WARM] : [])])
      : rng.pick([CLAP, CLAP, CLAP, WAVE, WAVE, JUMP, JUMP, HOLD, HOLD, FILM]);
    if (kind === 'monk' && [JUMP, HOLD, CLAP].includes(act)) act = STAND;
    if (inSkirt(kind) && act === JUMP) act = WAVE;
    const grown = inSkirt(kind) || ['man_kurta', 'man_topi', 'monk'].includes(kind) || [PHONE, CARRY].includes(act);
    const child = scale === null && !grown && rng() < 0.13;
    const size = scale ?? (child ? rng.range(0.66, 0.82) : rng.range(0.93, 1.05) * (kind.startsWith('woman') ? 0.94 : 1));
    const build = new THREE.Vector3(size * rng.range(0.95, 1.09), size, size * rng.range(0.96, 1.12));
    const person = {
      m: new THREE.Matrix4(), x, y, z, s, kind, build, order: rng(), mesh: null, at: 0,
      act: [act + (inSkirt(kind) ? 0.4 : 0), act === FILM ? 0.08 + 0.05 * rng() : rng(), act === SIT ? sit / size : rng.range(0.85, 1.2), yaw], // a filming arm is always the right
      ...outfit(kind, rng, child),
      prop: act !== HOLD ? null : rng() < 0.55 ? 'board' : 'flag',
      tile: rng.int(0, 5),
    };
    this.#stand(person, x, y, z, yaw);
    this.people.push(person);
    return person;
  }

  #stand(p, x, y, z, yaw) {
    const { dummy } = this;
    p.x = x;
    p.y = y;
    p.z = z;
    p.act[3] = yaw;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.copy(p.build);
    dummy.updateMatrix();
    p.m.copy(dummy.matrix);
  }

  /** Two to four people in a ring, deep in talk. */
  knot(x, y, z, s, n = this.rng.int(2, 3)) {
    const from = this.rng() * 6.283;
    const r = n === 2 ? 0.44 : 0.56;
    for (let k = 0; k < n; k++) {
      const a = from + (k / n) * 6.283 + this.rng.range(-0.2, 0.2);
      this.add(x + Math.sin(a) * r, y, z + Math.cos(a) * r, a + Math.PI + this.rng.range(-0.25, 0.25), s, { act: this.rng.pick([TALK, TALK, TALK, STAND]) });
    }
  }

  /** Somebody who goes up and down a path of [x, y, z] points about a metre and a half apart. s: where along the road. */
  walk(points, s, { act = null, kind = null } = {}) {
    if (points.length < 5) return null;
    const { rng } = this;
    const p = this.add(...points[0], 0, s, { act: act ?? (rng() < 0.25 ? CARRY : WALK), kind });
    const way = [0];
    for (let i = 1; i < points.length; i++) way.push(way[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]));
    const pace = rng.range(0.95, 1.45) * (inSkirt(p.kind) ? 0.75 : 1) * Math.min(1, p.build.y + 0.05);
    const stride = STRIDE * p.build.y * (inSkirt(p.kind) ? 0.6 : 1);
    p.act[2] = (pace / stride) * 6.2831;
    p.walk = { points, way, pace, length: way.at(-1), from: rng() * 1000 };
    this.walkers.push(p);
    return p;
  }

  /** Where a walker is by now. */
  #step(p, time) {
    const { points, way, pace, length, from } = p.walk;
    const leg = length / pace + TURN;
    const t = (time + from) % (leg * 2);
    const back = t >= leg;
    const u = (back ? t - leg : t) * pace;
    const d = back ? Math.max(0, length - u) : Math.min(length, u);
    let i = Math.min(points.length - 2, Math.floor((d / length) * (points.length - 1)));
    while (i > 0 && way[i] > d) i--;
    while (i < points.length - 2 && way[i + 1] < d) i++;
    const f = (d - way[i]) / (way[i + 1] - way[i]);
    const [a, b] = [points[i], points[i + 1]];
    // Round a bend the heading comes over from the one before.
    const c = points[Math.min(points.length - 1, i + 2)];
    const h0 = Math.atan2(b[0] - a[0], b[2] - a[2]);
    const h1 = Math.atan2(c[0] - b[0], c[2] - b[2]) || h0;
    let yaw = h0 + (i + 2 < points.length ? Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0)) * f : 0);
    const over = Math.max(0, u - length) / (pace * TURN);
    yaw += Math.PI * ((back ? 1 : 0) + THREE.MathUtils.smoothstep(over, 0, 1));
    this.#stand(p, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, yaw);
  }

  /** A row of people two or three deep on the footpath, behind the fence, from s0 to s1. home: beside the way back. */
  line(s0, s1, rows = 2, fill = 0.85, home = false) {
    const { kit, rng } = this;
    const { P, O, half } = kit.track;
    const path = home ? O : P;
    const open = home ? kit.openR : kit.openL;
    const out = home ? 1 : -1;
    for (let r = 0; r < rows; r++) {
      for (let s = s0 + r * 0.3; s < s1; s += rng.range(0.6, 0.86)) {
        if (rng() > fill) continue;
        const i = P.indexAt(s);
        if (P.y[i] > 0.12 || open(i) || open(Math.min(P.n - 1, i + 1))) continue;
        const p = path.at(home ? O.s[i] + s - P.s[i] : s, out * (half + 2.35 + r * 0.8 + rng.range(0, 0.25)));
        if (kit.isBlocked(p.x, p.z, 0.35)) continue;
        this.add(p.x, 0.2, p.z, p.heading + (out * Math.PI) / 2 + rng.range(-0.3, 0.3), s);
        kit.block(p.x, p.z, 0.3);
      }
    }
  }

  /** People on their way along the footpath between s0 and s1, wherever nothing stands on it. */
  stroll(s0, s1, n, home = false) {
    const { kit, rng } = this;
    const { P, O, half } = kit.track;
    const path = home ? O : P;
    const open = home ? kit.openR : kit.openL;
    const out = home ? 1 : -1;
    for (let k = 0, tries = 0; k < n && tries < n * 6; tries++) {
      const from = rng.range(s0, s1);
      const lat = out * (half + rng.range(2.3, 3.7));
      const points = [];
      for (let s = from; s < from + 34; s += 1.5) {
        const i = P.indexAt(s);
        if (i >= P.n - 2 || P.y[i] > 0.12 || open(i)) break;
        const p = path.at(home ? O.s[i] + s - P.s[i] : s, lat);
        if (kit.isBlocked(p.x, p.z, 0.42)) break;
        points.push([p.x, 0.2, p.z]);
      }
      if (this.walk(points, from)) k++;
    }
  }

  /** Customers of a tea stall: some lean at the counter, others have walked up to the fence. */
  atStall({ x, z, heading, side }) {
    const { rng } = this;
    const f = side === 0 ? -Math.PI / 2 : Math.PI / 2;
    const yaw = heading + f;
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    const s = this.kit.track.P.project(x, z).s;
    this.add(x - fx * 0.35, 0.2, z - fz * 0.35, yaw, s, { act: STAND, kind: rng.pick(['man_shirt', 'man_kurta']) });
    for (const [a, d] of [[-1.05, 1.75], [-0.45, 1.75], [0.6, 1.6], [1.15, 1.6]]) {
      if (rng() < 0.45) this.add(x + fx * d + fz * a, 0.2, z + fz * d - fx * a, yaw + Math.PI + rng.range(-0.15, 0.15), s, { act: SIT, sit: 0.465 });
    }
    for (let k = rng.int(1, 3); k > 0; k--) {
      const a = rng.range(-1.7, 1.7);
      const d = rng.range(2.3, 2.9);
      this.add(x + fx * d + fz * a, 0.2, z + fz * d - fx * a, yaw + rng.range(-0.4, 0.4), s, { act: rng.pick([TALK, TALK, STAND, PHONE, WAVE, FILM]) });
    }
  }

  setQuality(q) {
    this.reach = q.crowd[1];
    this.near = q.crowd[0];
    this.share = q.crowd[2];
    this.last.set(1e9, 0, 0);
  }

  /** Decides who is drawn, and how finely. star: the player's car. */
  update(camera, star) {
    shared.uStar.value.set(star.x, star.y, star.z);
    const eye = camera.position;
    const time = shared.uTime.value;
    for (const p of this.walkers) {
      // Out of sight they need not be asked every time.
      if (p.mesh || (this.tick = (this.tick || 0) + 1) % 7 === 0) this.#step(p, time);
    }
    if (eye.distanceToSquared(this.last) > 4 || time - this.when > 1.5) {
      this.last.copy(eye);
      this.when = time;
      const all = [...Object.values(this.meshes).flat(), ...Object.values(this.props), this.phone];
      for (const m of all) m.count = 0;
      const seen = [];
      for (const p of this.people) {
        p.mesh = null;
        const d = Math.hypot(p.x - eye.x, p.z - eye.z);
        if (d < this.reach && p.order < this.share) seen.push([d, p]);
      }
      seen.sort((a, b) => a[0] - b[0]);
      for (const [d, p] of seen) {
        const [fine, mid, far] = this.#bodies(p.kind);
        const m = d < this.near && fine.count < NEAR_CAP ? fine : d < 12 + this.near * 1.4 && mid.count < MID_CAP ? mid : far;
        if (m === far && far.count >= FAR_CAP) continue;
        p.mesh = m;
        p.at = m.count;
        this.#put(m, p, { aAct: p.act, aOne: p.one, aTwo: p.two });
        const act = Math.floor(p.act[0] + 0.1);
        if ((act === FILM || act === PHONE) && this.phone.count < 40) this.#put(this.phone, p, { aAct: p.act, aOne: p.one, aTwo: p.two });
        const prop = p.prop && this.props[p.prop];
        if (!prop || prop.count >= 40) continue;
        const t = p.tile;
        this.#put(prop, p, {
          aAct: [p.prop === 'flag' ? 1 : 0, p.act[1], p.act[2], 0],
          aTile: p.prop === 'flag' ? [(t * 170 + 20) / 1024, 0.03, 0.1, 0.18] : [(t % 2) / 2, 1 - (Math.floor(t / 2) + 1) / 4, 0.5, 0.25],
        });
      }
      for (const m of all) {
        m.visible = m.count > 0;
        m.instanceMatrix.needsUpdate = true;
        for (const a of Object.values(m.geometry.attributes)) if (a.isInstancedBufferAttribute) a.needsUpdate = true;
      }
    }
    for (const p of this.walkers) if (p.mesh) {
      p.mesh.setMatrixAt(p.at, p.m);
      p.mesh.geometry.attributes.aAct.setW(p.at, p.act[3]);
      p.mesh.instanceMatrix.needsUpdate = p.mesh.geometry.attributes.aAct.needsUpdate = true;
    }
    // How much of the crowd the driver can hear, and where it stands.
    let sum = 0;
    this.center.set(0, 0, 0);
    for (const p of this.people) {
      if (Math.abs(p.s - star.s) > 120 || p.act[0] >= STAND) continue;
      const w = 1 / (1 + ((p.x - star.x) ** 2 + (p.z - star.z) ** 2) / 420);
      sum += w;
      this.center.x += p.x * w;
      this.center.y += (p.y + 1.9) * w;
      this.center.z += p.z * w;
    }
    if (sum > 0) this.center.divideScalar(sum);
    this.level = Math.min(1, sum / 9);
  }

  #put(mesh, p, values) {
    const i = mesh.count++;
    mesh.setMatrixAt(i, p.m);
    for (const [k, v] of Object.entries(values)) mesh.geometry.attributes[k].setXYZW(i, ...v);
  }
}

export { CARRY, CLAP, FILM, HOLD, JUMP, PHONE, SIT, STAND, TALK, WALK, WARM, WAVE };
