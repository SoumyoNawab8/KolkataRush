// Street furniture that gives way. Fences, barricades, cones, drums, planters and lamp posts stand as
// instances; when the car reaches one, its instance is hidden and a tumbling copy takes its place, along
// with a handful of splinters. Everything is put back when the race restarts.

import * as THREE from 'three';
import { TUNING } from '../vehicle/physics.js';
import { squeeze } from '../core/track.js';
import { GROUND_Y } from './kit.js';

/**
 * along, across: half size of the footprint along and across the road. size: half extents of the tumbling body.
 * loose: stands free on the road. post: falls over around its foot. slow: share of speed lost.
 * hurt: how much it damages the car. cost: rupees on the repair bill.
 */
const KINDS = {
  cone: { along: 0.2, across: 0.2, size: [0.18, 0.37, 0.18], loose: true, slow: 0, hurt: 0, cost: 350, sound: 'plastic', chips: ['#ff5a14'], pool: 14 },
  bollard: { along: 0.1, across: 0.1, size: [0.1, 0.48, 0.1], loose: true, slow: 0.004, hurt: 0.2, cost: 900, sound: 'plastic', chips: ['#f0501c', '#f7f7f2'], pool: 14 },
  drum: { along: 0.3, across: 0.3, size: [0.3, 0.46, 0.3], loose: true, slow: 0.03, hurt: 2.8, cost: 1500, sound: 'metal', chips: ['#1c52b0'], pool: 10 },
  hoarding: { along: 1.25, across: 0.25, size: [1.2, 0.6, 0.1], loose: true, slow: 0.02, hurt: 2.6, cost: 2800, sound: 'metal', chips: ['#2a83d6', '#f3f5f6'], pool: 12 },
  planter: { along: 0.8, across: 0.32, size: [0.75, 0.4, 0.3], loose: true, slow: 0.07, hurt: 4, cost: 3200, sound: 'concrete', chips: ['#2c5a43', '#4a7a33', '#5b4330', '#5b8a3a'], pool: 8 },
  fence: { along: 1.5, across: 0.1, size: [1.5, 0.5, 0.06], slow: 0.035, hurt: 0.8, cost: 6500, sound: 'metal', chips: ['#f1f3f4', '#1f55b5'], pool: 16 },
  barricade: { along: 1.05, across: 0.3, size: [1.0, 0.5, 0.25], slow: 0.04, hurt: 1.1, cost: 5200, sound: 'metal', chips: ['#1f55b5', '#f1f3f4'], pool: 10 },
  balustrade: { along: 1.5, across: 0.2, size: [1.5, 0.5, 0.15], slow: 0.06, hurt: 4, cost: 9000, sound: 'concrete', chips: ['#c9c2b4', '#aaa396'], pool: 8 },
  lamp_single: { along: 0.25, across: 0.32, post: 10, slow: 0.16, hurt: 9, cost: 48000, sound: 'pole', chips: ['#9aa0a6', '#fff2cf'], pool: 3 },
  lamp_tri: { along: 0.25, across: 0.32, post: 8.2, slow: 0.14, hurt: 9, cost: 62000, sound: 'pole', chips: ['#1f55b5', '#fff2cf'], pool: 3 },
  signal_pole: { along: 0.25, across: 0.25, post: 4.2, slow: 0.1, hurt: 7, cost: 85000, sound: 'pole', chips: ['#1f55b5', '#e8352a', '#f2f2ee'], pool: 3 },
};
export const BREAKABLE = Object.keys(KINDS);

const CELL = 12; // metres of the circuit per bucket of the index
const SHARDS = 220;
const UP = new THREE.Vector3(0, 1, 0);
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);
const rnd = (a) => (Math.random() - 0.5) * 2 * a;

export class Breakables {
  constructor(scene, kit) {
    this.kit = kit;
    this.track = kit.track;
    this.cells = new Map();
    this.broken = [];
    this.bodies = [];
    this.pools = {};
    this.bill = 0;
    this.count = 0;
    const { C, half, turns } = this.track;
    const at = new THREE.Vector3();
    const from = {};
    for (const name of BREAKABLE) {
      const def = KINDS[name];
      const { placed = [], parts } = kit.inst.kinds.get(name);
      for (const it of placed) {
        at.setFromMatrixPosition(it.m);
        const o = { name, def, m: it.m, refs: it.refs, x: at.x, y: at.y, z: at.z, on: false, down: false }; // on: it stands on the asphalt
        // What stands on the median can be hit on the way out and on the way back; by a U-turn, from there too.
        const known = [];
        for (const s of [this.track.onto(it.s, 1), this.track.onto(it.s, -1), ...turns.map((t) => (Math.hypot(t.x - at.x, t.z - at.z) < 45 ? t.s : null))]) {
          if (s === null) continue;
          const q = C.project(at.x, at.z, C.at(s, 0, from).i, {}, s);
          if (Math.abs(q.lat) > half + 3.2 || Math.hypot(q.x + q.rx * q.lat - at.x, q.z + q.rz * q.lat - at.z) > 1) continue; // out of the car's reach
          if (known.some((k) => Math.abs(this.track.gap(k.s, q.s)) < 2)) continue;
          known.push({ o, s: q.s, lat: q.lat });
          if (Math.abs(q.lat) < half) o.on = true;
        }
        if (!known.length) continue;
        if (def.post) this.#lightsOf(o);
        for (const k of known) {
          const c = this.#cell(k.s);
          if (!this.cells.has(c)) this.cells.set(c, []);
          this.cells.get(c).push(k);
        }
      }
      this.pools[name] = {
        next: 0,
        size: def.pool,
        used: Array(def.pool).fill(null),
        meshes: parts.map((p) => {
          const m = new THREE.InstancedMesh(p.geometry, p.material, def.pool);
          for (let i = 0; i < def.pool; i++) m.setMatrixAt(i, NONE);
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          m.frustumCulled = false;
          m.castShadow = true;
          m.receiveShadow = true;
          m.visible = false;
          scene.add(m);
          return m;
        }),
      };
    }

    // Splinters, glass and chips of paint.
    this.shards = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.15 }), SHARDS);
    this.shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shards.frustumCulled = false;
    this.shards.castShadow = false;
    this.bits = Array.from({ length: SHARDS }, () => ({ life: 0 }));
    this.nextBit = 0;
    const white = new THREE.Color('#fff');
    for (let i = 0; i < SHARDS; i++) {
      this.shards.setMatrixAt(i, NONE);
      this.shards.setColorAt(i, white);
    }
    scene.add(this.shards);
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();
    this.quat = new THREE.Quaternion();
    this.v = new THREE.Vector3();
  }

  /** The glow and the light spots that belong to a lamp post. */
  #lightsOf(o) {
    const { halos, lampSpots } = this.kit;
    o.halos = [];
    halos.forEach((h, i) => Math.hypot(h.x - o.x, h.z - o.z) < 3.6 && o.halos.push(i));
    o.spots = lampSpots.filter((l) => Math.hypot(l.p.x - o.x, l.p.z - o.z) < 3.6);
  }

  #cell(s) {
    return Math.floor(THREE.MathUtils.euclideanModulo(s, this.track.lap) / CELL);
  }

  /** What stands within reach of a place on the circuit: [{ o, s, lat }]. */
  #near(s, reach) {
    const cells = new Set([this.#cell(s - reach), this.#cell(s), this.#cell(s + reach)]); // reach is shorter than a cell
    return [...cells].flatMap((c) => this.cells.get(c) || []);
  }

  /** Every physics step: what does the car touch? Returns the things that broke. */
  touch(p) {
    const T = TUNING;
    const { half } = this.track;
    let rel = p.heading - p.road.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const long = Math.abs(Math.cos(rel)) * T.halfLength + Math.abs(Math.sin(rel)) * T.halfWidth;
    const wide = Math.abs(Math.cos(rel)) * T.halfWidth + Math.abs(Math.sin(rel)) * T.halfLength;
    const outside = Math.abs(p.lat) + wide > half + 0.18;
    const hits = [];
    for (const { o, s, lat } of this.#near(p.s, 5)) {
      if (o.down || (!o.def.loose && !outside)) continue;
      if (Math.abs(this.track.gap(p.s, s)) * squeeze(p.road, lat) > long + o.def.along || Math.abs(lat - p.lat) > wide + o.def.across) continue;
      if (p.speed < 1.2) continue;
      if (o.def.post && p.speed < 9) continue;
      hits.push(this.#smash(o, p, 1, lat));
    }
    return hits;
  }

  /** The car has run into the kerbside barrier: break the panels it hit if the blow was hard enough. */
  crash(p, impact, side) {
    const { half } = this.track;
    if (impact < 3.4) return [];
    const hits = [];
    for (const { o, s, lat } of this.#near(p.s, 6)) {
      if (o.down || o.def.loose || Math.sign(lat) !== side) continue;
      const d = this.track.gap(p.s, s) * squeeze(p.road, lat) - 1.1;
      const deep = Math.abs(lat) - half;
      if (deep > 1.7 || Math.abs(d) > o.def.along + 1.1) continue;
      if (o.def.post && (impact < 7.5 || Math.abs(d) > 1.6)) continue;
      hits.push(this.#smash(o, p, Math.min(1, impact / 12), lat));
    }
    return hits;
  }

  #smash(o, p, force, lat) {
    o.down = true;
    this.broken.push(o);
    if (!p.rival) { // the player only pays for their own mess
      this.bill += o.def.cost;
      this.count++;
    }
    for (const { mesh, i } of o.refs) {
      mesh.setMatrixAt(i, NONE);
      mesh.instanceMatrix.needsUpdate = true;
    }
    const side = Math.sign(lat - p.lat) || 1;
    const push = Math.min(p.speed, 42);
    const f = p.vx / Math.max(p.speed, 1);
    const g = p.vz / Math.max(p.speed, 1);
    const { road } = p;
    const pool = this.pools[o.name];
    const slot = pool.next;
    pool.next = (slot + 1) % pool.size;
    const old = pool.used[slot];
    if (old) this.bodies.splice(this.bodies.indexOf(old), 1);
    const scale = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const at = new THREE.Vector3();
    o.m.decompose(at, q, scale);
    const body = { o, pool, slot, scale, q, x: at.x, y: at.y, z: at.z, still: 0, floor: o.on ? o.y : Math.max(o.y, GROUND_Y) };
    if (o.def.post) {
      // Topples about its foot, away from the blow.
      const dx = f * 0.8 + road.rx * side * 0.5;
      const dz = g * 0.8 + road.rz * side * 0.5;
      const n = Math.hypot(dx, dz) || 1;
      Object.assign(body, { post: o.def.post, axis: new THREE.Vector3(dz / n, 0, -dx / n), start: q.clone(), angle: 0.02, spin: 0.35 + push * 0.018 });
      this.#dark(o, true);
    } else {
      const [hx, hy, hz] = o.def.size;
      const light = o.def.loose ? 1 : 0.62;
      body.y += hy;
      Object.assign(body, {
        h: new THREE.Vector3(hx, hy, hz).multiply(scale),
        vx: f * push * (0.55 + Math.random() * 0.35) * light + road.rx * side * (1.5 + Math.random() * 3),
        vz: g * push * (0.55 + Math.random() * 0.35) * light + road.rz * side * (1.5 + Math.random() * 3),
        vy: 1.8 + push * 0.09 * (0.5 + Math.random()) * light,
        w: new THREE.Vector3(rnd(1) * push * 0.22, rnd(1) * push * 0.18, rnd(1) * push * 0.22),
      });
    }
    pool.used[slot] = body;
    for (const m of pool.meshes) m.visible = true;
    this.bodies.push(body);
    this.spray(o.x, o.y + 0.5, o.z, f * push, g * push, Math.round(5 + force * 9), o.def.chips);
    return { kind: o.name, sound: o.def.sound, slow: o.def.slow, hurt: o.def.hurt, side, x: o.x, y: o.y, z: o.z, cost: o.def.cost, fixed: !o.def.loose };
  }

  /** Everything that tumbles about. */
  get movers() {
    return [this.shards, ...Object.values(this.pools).flatMap((p) => p.meshes)];
  }

  #dark(o, off) {
    const g = this.kit.halo.geometry.attributes.position;
    for (const i of o.halos) g.setY(i, off ? -900 : this.kit.halos[i].y);
    if (o.halos.length) g.needsUpdate = true;
    for (const l of o.spots) {
      l.up ??= l.p.y;
      l.p.y = off ? -900 : l.up;
    }
  }

  /** Throws small pieces into the air. */
  spray(x, y, z, vx, vz, count, colors, { size = 0.09, up = 4 } = {}) {
    for (let k = 0; k < count; k++) {
      const i = this.nextBit;
      this.nextBit = (i + 1) % SHARDS;
      const s = size * (0.4 + Math.random() * 1.3);
      Object.assign(this.bits[i], {
        life: 2.2 + Math.random() * 1.6, x: x + rnd(0.5), y: y + rnd(0.35), z: z + rnd(0.5),
        vx: vx * (0.35 + Math.random() * 0.5) + rnd(3.2), vy: Math.random() * up + 0.8, vz: vz * (0.35 + Math.random() * 0.5) + rnd(3.2),
        rx: Math.random() * 6, ry: Math.random() * 6, wx: rnd(16), wy: rnd(16), sx: s, sy: s * (0.15 + Math.random() * 0.5), sz: s * (0.5 + Math.random() * 1.4), floor: y - 0.5,
      });
      this.shards.setColorAt(i, this.color.set(colors[Math.floor(Math.random() * colors.length)]));
    }
    this.shards.instanceColor.needsUpdate = true;
  }

  /** Adds a one-off piece, such as a wing or a mirror torn off a car. mesh is moved by the simulation. */
  toss(mesh, half, vel) {
    this.bodies.push({
      mesh, x: mesh.position.x, y: mesh.position.y, z: mesh.position.z, q: mesh.quaternion.clone(), scale: new THREE.Vector3(1, 1, 1), still: 0,
      floor: vel.floor, h: new THREE.Vector3(...half), vx: vel.x, vy: vel.y, vz: vel.z, w: new THREE.Vector3(rnd(9), rnd(6), rnd(9)), free: true,
    });
  }

  #move(b, dt) {
    if (b.post) {
      if (b.angle >= 1.53 && Math.abs(b.spin) < 0.05) {
        b.still = 9;
        return;
      }
      b.spin += ((1.5 * 9.8) / b.post) * Math.sin(b.angle) * dt;
      b.angle += b.spin * dt;
      if (b.angle > 1.53) {
        b.angle = 1.53;
        b.spin *= -0.22;
      }
      b.q.setFromAxisAngle(b.axis, b.angle).multiply(b.start);
      return;
    }
    b.vy -= 13 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    const { q, h, w, v } = Object.assign(b, { v: this.v });
    const turn = w.length() * dt;
    if (turn > 1e-5) q.premultiply(this.quat.setFromAxisAngle(v.copy(w).normalize(), turn)).normalize();
    // How far down the turned box reaches.
    const { x, y, z, w: r } = q;
    const low = Math.abs(2 * (x * y + r * z)) * h.x + Math.abs(1 - 2 * (x * x + z * z)) * h.y + Math.abs(2 * (y * z - r * x)) * h.z;
    if (b.y - low < b.floor) {
      b.y = b.floor + low;
      if (b.vy < 0) b.vy *= b.vy < -1.2 ? -0.32 : 0;
      const rub = Math.exp(-3.4 * dt);
      b.vx *= rub;
      b.vz *= rub;
      w.multiplyScalar(Math.exp(-4.5 * dt));
      // Settles onto its broadest face.
      const thin = h.x < h.y && h.x < h.z ? v.set(1, 0, 0) : h.y < h.z ? v.set(0, 1, 0) : v.set(0, 0, 1);
      thin.applyQuaternion(q);
      if (thin.y < 0) thin.negate();
      const t = thin.cross(UP);
      w.addScaledVector(t, 26 * dt);
      b.still = Math.hypot(b.vx, b.vz) < 0.25 && t.length() < 0.06 ? b.still + dt : 0;
    }
  }

  update(dt) {
    const { dummy } = this;
    const touched = new Set();
    for (const b of this.bodies) {
      if (b.still > 0.4) continue;
      // Two short steps keep fast spinning pieces from sinking into the road.
      this.#move(b, dt / 2);
      this.#move(b, dt / 2);
      const at = b.mesh || dummy;
      at.position.set(b.x, b.y, b.z);
      at.quaternion.copy(b.q);
      if (b.mesh) continue;
      dummy.scale.copy(b.scale);
      if (!b.post) dummy.position.sub(this.v.set(0, b.o.def.size[1] * b.scale.y, 0).applyQuaternion(b.q));
      dummy.updateMatrix();
      for (const m of b.pool.meshes) {
        m.setMatrixAt(b.slot, dummy.matrix);
        touched.add(m);
      }
    }
    for (const m of touched) m.instanceMatrix.needsUpdate = true;

    let any = false;
    for (let i = 0; i < SHARDS; i++) {
      const p = this.bits[i];
      if (p.life <= 0) continue;
      any = true;
      p.life -= dt;
      p.vy -= 13 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < p.floor + 0.02) {
        p.y = p.floor + 0.02;
        p.vy *= -0.3;
        p.vx *= 0.72;
        p.vz *= 0.72;
        p.wx *= 0.6;
        p.wy *= 0.6;
      }
      p.rx += p.wx * dt;
      p.ry += p.wy * dt;
      const k = Math.min(1, Math.max(0, p.life) * 3);
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, 0);
      dummy.scale.set(p.sx * k, p.sy * k, p.sz * k);
      dummy.updateMatrix();
      this.shards.setMatrixAt(i, k > 0 ? dummy.matrix : NONE);
    }
    if (any) this.shards.instanceMatrix.needsUpdate = true;
  }

  /** Puts everything back where it stood. */
  reset() {
    for (const o of this.broken) {
      o.down = false;
      for (const { mesh, i } of o.refs) {
        mesh.setMatrixAt(i, o.m);
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (o.def.post) this.#dark(o, false);
    }
    this.broken.length = 0;
    for (const b of this.bodies) if (b.mesh) b.mesh.removeFromParent();
    this.bodies.length = 0;
    for (const pool of Object.values(this.pools)) {
      pool.used.fill(null);
      for (const m of pool.meshes) {
        for (let i = 0; i < pool.size; i++) m.setMatrixAt(i, NONE);
        m.instanceMatrix.needsUpdate = true;
        m.visible = false;
      }
    }
    for (let i = 0; i < SHARDS; i++) {
      this.bits[i].life = 0;
      this.shards.setMatrixAt(i, NONE);
    }
    this.shards.instanceMatrix.needsUpdate = true;
    this.bill = 0;
    this.count = 0;
  }
}
