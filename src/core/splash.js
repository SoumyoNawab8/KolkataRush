// Water thrown up by the wheels: drops drawn as short streaks along their flight, and torn sheets of spray between them.

import * as THREE from 'three';
import { shared, puddle } from '../world/shading.js';
import { WHEEL } from '../vehicle/carModel.js';

const MAX = 640;
const between = (a, b) => a + Math.random() * (b - a);
const clamp = (v) => Math.min(1, Math.max(0, v));

export class Splash {
  constructor(scene) {
    this.pos = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.look = new Float32Array(MAX * 4); // size, opacity, 1 for a sheet, seed
    this.list = Array.from({ length: MAX }, () => ({ life: 0 }));
    this.next = 0;
    const g = (this.geometry = new THREE.BufferGeometry());
    for (const [name, data, n] of [['position', this.pos, 3], ['aVel', this.vel, 3], ['aLook', this.look, 4]]) {
      g.setAttribute(name, new THREE.BufferAttribute(data, n).setUsage(THREE.DynamicDrawUsage));
    }
    this.uniforms = { tNoise: shared.tNoise, uScale: { value: 800 }, uMove: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color() } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `
        attribute vec3 aVel; attribute vec4 aLook;
        uniform float uScale; uniform vec3 uMove;
        varying vec4 vLook; varying vec2 vAxis; varying float vThin;
        void main() {
          vec4 mv = modelViewMatrix * vec4( position, 1.0 );
          float z = max( 0.3, -mv.z );
          // How far the drop travels across the picture while the shutter is open.
          vec3 v = mat3( viewMatrix ) * ( aVel - uMove );
          vec2 path = ( v.xy + mv.xy / z * v.z ) * 0.017;
          float run = min( length( path ), 0.55 ) * ( 1.0 - aLook.z );
          vAxis = run > 1e-4 ? normalize( path ) : vec2( 0.0, 1.0 );
          float size = aLook.x + run;
          vThin = aLook.x / size;
          // Thinner than a pixel: keep a pixel and let it fade instead.
          float px = size * uScale / z;
          float fine = aLook.x * uScale / z;
          vLook = aLook;
          vLook.y *= min( 1.0, fine / 1.6 );
          vThin = max( vThin, 1.6 / max( px, 1.6 ) );
          gl_PointSize = aLook.y > 0.0 ? clamp( px, 1.6, 360.0 ) : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D tNoise; uniform vec3 uTint;
        varying vec4 vLook; varying vec2 vAxis; varying float vThin;
        void main() {
          vec2 p = vec2( gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y ) * 2.0;
          float a;
          if ( vLook.z > 0.5 ) {
            vec2 q = gl_PointCoord * 0.34 + vec2( vLook.w, vLook.w * 7.3 );
            float torn = texture2D( tNoise, q ).b * 0.6 + texture2D( tNoise, q * 2.7 ).a * 0.4;
            a = smoothstep( 1.0, 0.25, length( p ) ) * smoothstep( 0.42, 0.72, torn );
          } else {
            vec2 r = vec2( dot( p, vec2( vAxis.y, -vAxis.x ) ) / vThin, dot( p, vAxis ) );
            a = smoothstep( 1.0, 0.45, length( r ) );
          }
          a *= vLook.y;
          if ( a < 0.004 ) discard;
          gl_FragColor = vec4( uTint * a, a * 0.62 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.depth = 0; // how deep the wheels stand in water, 0..1
    this.glass = 0; // water on its way across the windscreen
    this.hit = null; // { force, side } on the frame the car runs into water
    this.wheels = [[WHEEL.track, WHEEL.front], [-WHEEL.track, WHEEL.front], [WHEEL.track, WHEEL.rear], [-WHEEL.track, WHEEL.rear]].map(([x, z]) => ({ x, z, depth: 0, owed: 0 }));
    this.calm = 0;
  }

  #drop(o) {
    Object.assign(this.list[this.next], o, { age: 0 });
    this.next = (this.next + 1) % MAX;
  }

  /** One wheel throws n lots of water. out: unit vector away from the car. */
  #throw(x, y, z, out, car, force, n) {
    const { vx, vz, speed } = car;
    const v = Math.min(speed, 45);
    for (let i = 0; i < n; i++) {
      const sheet = i % 5 === 0;
      const up = between(0.25, 1) ** 1.4;
      const side = (1.2 + v * between(0.07, 0.2)) * (0.55 + 0.45 * force);
      const along = between(0.3, 0.85);
      this.#drop({
        x: x + out[0] * 0.16 - vx * Math.random() * 0.016, y: y + between(0.03, 0.14), z: z + out[1] * 0.16 - vz * Math.random() * 0.016,
        vx: vx * along + out[0] * side, vy: (1 + v * 0.145 * up) * (0.5 + 0.5 * force), vz: vz * along + out[1] * side,
        floor: y, sheet, seed: Math.random(), drag: sheet ? 1.5 : 0.5,
        life: sheet ? between(0.35, 0.7) : between(0.45, 1), size: sheet ? between(0.45, 0.95) : between(0.014, 0.05), grow: sheet ? 1.5 : 0,
        alpha: (sheet ? between(0.3, 0.55) : between(0.6, 1)) * (0.45 + 0.55 * force),
      });
    }
  }

  /** A single heavy throw, such as a pothole full of water. side: 1 or -1 of the car. */
  burst(state, phys, side, force) {
    const [s, c] = [Math.sin(state.heading), Math.cos(state.heading)];
    const lx = side * WHEEL.track;
    this.#throw(state.x + c * lx + s * WHEEL.front, state.y, state.z - s * lx + c * WHEEL.front, [c * side, -s * side], phys, force, Math.round(24 + force * 50));
    this.hit = { force, side };
    this.calm = 0.3;
  }

  update(dt, state, phys, wet, half, tint, lamps) {
    this.hit = null;
    const { heading, x, y, z } = state;
    const [s, c] = [Math.sin(heading), Math.cos(heading)];
    const { road, speed } = phys;
    const pace = clamp((speed - 2.5) / 26);
    let most = 0;
    let push = 0;
    let lean = 0;
    for (const w of this.wheels) {
      const wx = x + c * w.x + s * w.z;
      const wz = z - s * w.x + c * w.z;
      const lat = phys.lat + w.x * (c * (road.rx ?? c) - s * (road.rz ?? -s));
      const deep = clamp((puddle(wx, wz, 0.5 - Math.abs(lat) / (2 * half), wet) - 0.21) / 0.1);
      const front = w.z > 0;
      const into = Math.max(0, deep - w.depth);
      w.depth += (deep - w.depth) * Math.min(1, dt * 9);
      if (front) {
        most = Math.max(most, deep);
        push = Math.max(push, into);
        lean += into * Math.sign(w.x);
      }
      if (!deep || !pace) continue;
      // Steady running throws a low fan; running into the edge of a pool throws a wall.
      const force = deep * pace * (0.5 + 0.5 * into);
      w.owed += dt * (front ? 95 : 36) * (0.3 + 0.7 * pace) * deep * (1 + into * 2.6);
      const n = Math.floor(w.owed);
      w.owed -= n;
      const o = Math.sign(w.x);
      if (n) this.#throw(wx, y, wz, [c * o, -s * o], phys, force, n);
    }
    this.depth = most * pace;
    this.calm -= dt;
    // Heard as a splash now and then; the heaviest ones may follow sooner. Between them there is only the wash.
    if (push > 0.5 && pace > 0.12 && this.calm < (push * pace > 0.8 ? 2.5 : 0)) {
      this.hit = { force: push * pace, side: Math.sign(lean) * Math.min(1, Math.abs(lean)) };
      this.calm = between(4, 6.5);
    }
    this.glass = Math.max(this.glass - dt * 0.9, this.hit ? this.hit.force : 0);

    this.uniforms.uMove.value.set(phys.vx, 0, phys.vz);
    // At night it is the street lamps and headlights that show it.
    this.uniforms.uTint.value.setRGB(tint[0] * 1.5 + lamps * 0.27, tint[1] * 1.58 + lamps * 0.24, tint[2] * 1.7 + lamps * 0.2);
    for (let i = 0; i < MAX; i++) {
      const p = this.list[i];
      if (p.life > 0) {
        p.age += dt;
        p.vy -= 9.8 * dt;
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vz *= k;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.age > p.life || p.y < p.floor) p.life = 0;
      }
      if (p.life <= 0) {
        this.look[i * 4 + 1] = 0;
        continue;
      }
      const t = p.age / p.life;
      this.pos.set([p.x, p.y, p.z], i * 3);
      this.vel.set([p.vx, p.vy, p.vz], i * 3);
      this.look.set([p.size * (1 + p.grow * t), p.alpha * (p.sheet ? (1 - t) * Math.min(1, t * 9) : 1 - t * t), p.sheet ? 1 : 0, p.seed], i * 4);
    }
    for (const n of ['position', 'aVel', 'aLook']) this.geometry.attributes[n].needsUpdate = true;
  }

  clear() {
    for (const p of this.list) p.life = 0;
    for (const w of this.wheels) w.depth = w.owed = 0;
    this.depth = this.glass = 0;
    this.hit = null;
  }
}
