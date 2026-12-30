// Tyre smoke, sparks, skid marks and nitro flames.

import * as THREE from 'three';
import { WHEEL } from '../vehicle/carModel.js';
import { Splash } from './splash.js';

const MAX_P = 720;
const MAX_SKID = 900;

/** One pooled particle system. Smoke is blended, sparks are additive, both in a single draw call. */
class Particles {
  constructor(scene, tex) {
    this.pos = new Float32Array(MAX_P * 3);
    this.col = new Float32Array(MAX_P * 4); // premultiplied rgb + coverage
    this.size = new Float32Array(MAX_P);
    this.puff = new Float32Array(MAX_P); // 0: a soft disc; above: a torn cloud, turned by that much
    this.list = Array.from({ length: MAX_P }, () => ({ life: 0 }));
    this.next = 0;
    const g = (this.geometry = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aPuff', new THREE.BufferAttribute(this.puff, 1).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex.softDisc }, cloud: { value: tex.puff }, scale: { value: 800 } },
      vertexShader: `attribute vec4 aColor; attribute float aSize, aPuff; uniform float scale; varying vec4 vC; varying float vPuff;
        void main(){ vC = aColor; vPuff = aPuff; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = min(900., aSize * scale / -mv.z); gl_Position = projectionMatrix * mv;
          // Depth-test a puff as if it were nearer by its own radius, so the road does not slice it flat.
          vec4 near = projectionMatrix * vec4(mv.xy, min(-.3, mv.z + aSize * .75), 1.);
          gl_Position.z = near.z / near.w * gl_Position.w; }`,
      fragmentShader: `uniform sampler2D map, cloud; varying vec4 vC; varying float vPuff;
        void main(){
          if (vPuff > 0.) {
            vec2 p = gl_PointCoord - .5; float s = sin(vPuff), c = cos(vPuff);
            vec4 q = texture2D(cloud, vec2(c * p.x - s * p.y, s * p.x + c * p.y) * .98 + .5);
            // r: how dense, g: light and dark folds. Hot gas keeps its folds, so flames have tongues in them.
            gl_FragColor = vec4(vC.rgb * (.25 + 1.5 * q.g * q.g), vC.a) * q.r;
          } else { float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vC * a * a; }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }

  emit(o) {
    Object.assign(this.list[this.next], { fire: 0, puff: 0, turn: 0 }, o, { age: 0 });
    this.next = (this.next + 1) % MAX_P;
  }

  update(dt) {
    for (let i = 0; i < MAX_P; i++) {
      const p = this.list[i];
      if (p.life <= 0) {
        this.size[i] = 0;
        this.col[i * 4 + 3] = 0;
        continue;
      }
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.life = 0;
        this.size[i] = 0;
        continue;
      }
      p.vy += p.g * dt;
      const drag = Math.exp(-p.drag * dt);
      p.vx *= drag;
      p.vz *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < p.floor) {
        p.y = p.floor;
        p.vy *= -0.4;
      }
      this.pos[i * 3] = p.x;
      this.pos[i * 3 + 1] = p.y;
      this.pos[i * 3 + 2] = p.z;
      const a = p.alpha * (1 - t) * Math.min(1, t * 8);
      // Burning gas goes from white-hot through orange to soot.
      const heat = p.fire ? Math.max(0, 1 - t / p.fire) : 0;
      this.col[i * 4] = (p.r + heat * 4.4) * a;
      this.col[i * 4 + 1] = (p.gr + heat ** 1.7 * 1.5) * a;
      this.col[i * 4 + 2] = (p.b + heat ** 4 * 0.35) * a;
      this.col[i * 4 + 3] = a * p.cover * (1 - heat * 0.15);
      this.puff[i] = p.puff ? p.puff + p.age * p.turn : 0;
      this.size[i] = p.s0 + (p.s1 - p.s0) * Math.sqrt(t);
    }
    for (const n of ['position', 'aColor', 'aSize', 'aPuff']) this.geometry.attributes[n].needsUpdate = true;
  }

  clear() {
    for (const p of this.list) p.life = 0;
  }
}

/** Ring buffer of quads laid on the road behind the rear wheels. */
class SkidMarks {
  constructor(scene) {
    this.pos = new Float32Array(MAX_SKID * 4 * 3);
    this.alpha = new Float32Array(MAX_SKID * 4 * 4);
    const idx = [];
    for (let i = 0; i < MAX_SKID; i++) idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3);
    const g = (this.geometry = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.alpha, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0a0a0b, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.frustumCulled = false;
    m.renderOrder = 1;
    scene.add(m);
    this.next = 0;
    this.last = [null, null];
  }

  /** Extends one wheel's mark to a new contact point, or lifts it when strength is 0. */
  mark(w, x, y, z, rx, rz, strength) {
    if (strength <= 0.02) {
      this.last[w] = null;
      return;
    }
    const half = 0.12;
    const cur = { x, z, l: [x + rx * half, y, z + rz * half], r: [x - rx * half, y, z - rz * half], a: strength };
    const prev = this.last[w];
    if (prev) {
      if (Math.hypot(x - prev.x, z - prev.z) < 0.35) return;
      const i = this.next;
      this.pos.set([...prev.l, ...prev.r, ...cur.l, ...cur.r], i * 12);
      for (let k = 0; k < 4; k++) this.alpha.set([1, 1, 1, k < 2 ? prev.a : cur.a], (i * 4 + k) * 4);
      this.next = (i + 1) % MAX_SKID;
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.color.needsUpdate = true;
    }
    this.last[w] = cur;
  }

  clear() {
    this.alpha.fill(0);
    this.geometry.attributes.color.needsUpdate = true;
    this.last = [null, null];
  }
}

function flame() {
  const m = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, power: { value: 0 } },
    vertexShader: 'varying vec2 vUv; uniform float time, power; void main(){ vUv = uv; vec3 p = position; float k = 1. - uv.y; p.xy *= 1. + .25 * sin(time * 70. + p.z * 9.) * uv.y; p.z *= power * (.85 + .15 * sin(time * 91.)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
    fragmentShader: `varying vec2 vUv; uniform float time, power;
      void main(){ float t = vUv.y; vec3 c = mix(vec3(2.6,2.9,3.4), vec3(.12,.5,3.2), smoothstep(0.,.35,t)); c = mix(c, vec3(.5,.12,1.6), smoothstep(.5,1.,t));
        float a = (1.-t) * (.75 + .25*sin(vUv.x*37.+time*60.)) * power; gl_FragColor = vec4(c*a, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const g = new THREE.CylinderGeometry(0.012, 0.075, 1.5, 12, 6, true).translate(0, 0.75, 0).rotateX(-Math.PI / 2);
  return { g, m };
}

export class Effects {
  constructor(scene, tex, car) {
    this.particles = new Particles(scene, tex);
    this.skids = new SkidMarks(scene);
    this.water = new Splash(scene);
    const f = flame();
    this.flame = f.m;
    this.flames = [-0.33, 0.33].map((x) => {
      const m = new THREE.Mesh(f.g, f.m);
      m.position.set(x, 0.4, -2.34);
      m.renderOrder = 6;
      car.body.add(m);
      return m;
    });
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0x3f8dff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    glow.position.set(0, 0.46, -2.6);
    car.body.add(glow);
    this.glow = glow;
    this.power = 0;
    this.acc = 0;
    // What a fire throws on the road around it.
    this.fires = Array.from({ length: 4 }, () => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: tex.glow, color: 0xff7a1e, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
      );
      m.renderOrder = 2;
      m.visible = false;
      scene.add(m);
      return m;
    });
    this.smokeTint = [0.85, 0.83, 0.82];
    this.wet = 0;
  }

  /** t: a look from weather.js. */
  setLook(t) {
    const k = Math.min(1, t.hemi * (t.hemiSky.r + t.hemiSky.g + t.hemiSky.b) * 0.3 + t.lightPower * 0.09);
    this.smokeTint = [0.12 + 0.42 * k, 0.12 + 0.4 * k, 0.15 + 0.34 * k];
    this.wet = t.wet;
  }

  setViewport(h, fov) {
    this.viewScale = this.water.uniforms.uScale.value = this.particles.material.uniforms.scale.value = h / (2 * Math.tan((fov * Math.PI) / 360));
  }

  sparks(x, y, z, vx, vz, count) {
    for (let i = 0; i < count; i++) {
      this.particles.emit({
        x, y: y + 0.4 + Math.random() * 0.3, z,
        vx: vx * 0.7 + (Math.random() - 0.5) * 9, vy: 1 + Math.random() * 5, vz: vz * 0.7 + (Math.random() - 0.5) * 9,
        g: -14, drag: 0.6, floor: y, life: 0.25 + Math.random() * 0.45, s0: 0.1, s1: 0.03,
        r: 5, gr: 2.4, b: 0.6, alpha: 1, cover: 0,
      });
    }
  }

  /** Smoke from a broken engine: thin and white at first, thick and black when it is bad. bad: 0..1. */
  fume(x, y, z, vx, vz, bad) {
    const k = 1 - bad * 0.82;
    this.particles.emit({
      x: x + (Math.random() - 0.5) * 0.6, y, z: z + (Math.random() - 0.5) * 0.6,
      vx: vx * 0.35 + (Math.random() - 0.5), vy: 1.2 + Math.random() * 1.2, vz: vz * 0.35 + (Math.random() - 0.5),
      g: 0.6, drag: 1.1, floor: y - 1, life: 0.9 + Math.random() * 1.1, s0: 0.35, s1: 2.6 + bad * 1.6,
      r: this.smokeTint[0] * k, gr: this.smokeTint[1] * k, b: this.smokeTint[2] * k, alpha: 0.22 + bad * 0.34, cover: 1,
    });
  }

  /** A car blows up: a flash, a rolling ball of fire that turns to soot, sparks, and dust driven out along the road. */
  explode(x, y, z, vx, vz) {
    const any = (k) => (Math.random() - 0.5) * 2 * k;
    const emit = (o) => this.particles.emit({ puff: 7 + Math.random() * 6, turn: any(0.9), x, y: y + 0.7, z, vx: 0, vy: 0, vz: 0, g: 0, drag: 1, floor: y, r: 0.02, gr: 0.018, b: 0.016, alpha: 1, cover: 1, ...o });
    for (let i = 0; i < 2; i++) emit({ life: 0.09 + i * 0.05, s0: 5, s1: 11, r: 9, gr: 6, b: 3, alpha: 0.7, cover: 0, vx, vz });
    for (let i = 0; i < 110; i++) {
      const a = Math.random() * 6.283;
      const up = Math.random();
      const v = 3 + Math.random() * 9;
      emit({
        x: x + any(0.9), y: y + 0.4 + Math.random() * 0.9, z: z + any(0.9),
        vx: vx * 0.45 + Math.cos(a) * v * (1 - up * 0.6), vy: 1.5 + up * 8.5, vz: vz * 0.45 + Math.sin(a) * v * (1 - up * 0.6),
        g: -1.5, drag: 2.3, life: 1.3 + Math.random() * 2.4, s0: 1 + Math.random(), s1: 3.4 + Math.random() * 3.4, alpha: 0.95, fire: 0.3 + Math.random() * 0.3,
      });
    }
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * 6.283;
      emit({
        y: y + 0.25, vx: vx * 0.3 + Math.cos(a) * 17, vy: 0.4 + Math.random() * 0.8, vz: vz * 0.3 + Math.sin(a) * 17, drag: 3.4, life: 0.7 + Math.random() * 0.5, s0: 0.8, s1: 3.2,
        r: this.smokeTint[0], gr: this.smokeTint[1] * 0.92, b: this.smokeTint[2] * 0.8, alpha: 0.32,
      });
    }
    for (let i = 0; i < 90; i++) {
      emit({ vx: vx * 0.5 + any(15), vy: 3 + Math.random() * 13, vz: vz * 0.5 + any(15), g: -13, drag: 0.5, life: 0.7 + Math.random() * 1.4, s0: 0.17, s1: 0.04, r: 7, gr: 3, b: 0.7, cover: 0, puff: 0 });
    }
  }

  /** Moves the nitro's flames to the exhausts of a design. Electric cars have a glow only. */
  fit({ pipes, spec, electric }) {
    this.electric = !!electric;
    const [x, y] = pipes.reduce(([a, b], [c, d]) => [a + c / pipes.length, b + d / pipes.length], [0, 0]);
    this.flames.forEach((f, i) => f.position.set(i ? x : -x, y, spec.rear - 0.14));
    this.glow.position.set(0, electric ? 0.4 : y + 0.06, spec.rear - 0.4);
  }

  /** Flames and a column of black smoke over a burning car. size: 0..1. */
  burn(dt, x, y, z, size, own) {
    own.flame = (own.flame || 0) + dt * (14 + size * 62);
    while (own.flame > 1) {
      own.flame -= 1;
      const smoke = Math.random() < 0.34;
      this.particles.emit({
        puff: 7 + Math.random() * 6, turn: (Math.random() - 0.5) * 1.6,
        x: x + (Math.random() - 0.5) * 1.5 * size, y: y + 0.5 + Math.random() * 0.4, z: z + (Math.random() - 0.5) * 2.4 * size,
        vx: (Math.random() - 0.5) * 0.8, vy: smoke ? 2.2 + Math.random() : 1.4 + Math.random() * 2.2 * size, vz: (Math.random() - 0.5) * 0.8,
        g: smoke ? 0.5 : 1.2, drag: 0.5, floor: y, life: smoke ? 2.4 + Math.random() * 2 : 0.45 + Math.random() * 0.5, s0: smoke ? 0.8 : 0.6 + size * 0.9, s1: smoke ? 2.4 + size * 4 : 0.4 + size * 0.7,
        r: 0.02, gr: 0.018, b: 0.016, alpha: smoke ? 0.8 : 0.95, cover: smoke ? 1 : 0.35, fire: smoke ? 0.12 : 1.1,
      });
    }
  }

  /** Lights up the road around the fires: [{ x, y, z, heat }]. */
  firelight(list) {
    this.fires.forEach((m, i) => {
      const f = list[i];
      m.visible = !!f && f.heat > 0.01;
      if (!m.visible) return;
      m.position.set(f.x, f.y + 0.06, f.z);
      m.scale.setScalar(9 + f.heat * 9);
      m.material.opacity = Math.min(1, f.heat) * (0.42 + Math.random() * 0.2);
    });
  }

  /** A puff of dust where something gave way. */
  dust(x, y, z, vx, vz, count) {
    for (let i = 0; i < count; i++) {
      this.particles.emit({
        x: x + (Math.random() - 0.5) * 1.2, y: y + 0.3, z: z + (Math.random() - 0.5) * 1.2,
        vx: vx * 0.3 + (Math.random() - 0.5) * 3, vy: 0.5 + Math.random() * 1.4, vz: vz * 0.3 + (Math.random() - 0.5) * 3,
        g: -0.6, drag: 1.8, floor: y, life: 0.6 + Math.random() * 0.7, s0: 0.5, s1: 2.4,
        r: this.smokeTint[0] * 1.05, gr: this.smokeTint[1] * 0.95, b: this.smokeTint[2] * 0.8, alpha: 0.3, cover: 1,
      });
    }
  }

  update(dt, time, state, phys, { wet, half, lamps }) {
    // Skids and smoke from the rear contact patches.
    const { heading: h, x, z, y } = state;
    const sin = Math.sin(h);
    const cos = Math.cos(h);
    const slide = phys.speed > 5 ? Math.min(1, Math.abs(phys.slip) * 2.6) : 0;
    const lock = phys.braking && phys.speed > 14 ? 0.45 : 0;
    const launch = phys.throttle > 0.6 && phys.vf > 0.4 && phys.vf < 8 ? 0.5 : 0;
    const strength = phys.drifting ? Math.max(0.35, slide) : Math.max(lock, launch);
    [WHEEL.track, -WHEEL.track].forEach((lx, i) => {
      const wx = x + cos * lx + sin * WHEEL.rear;
      const wz = z - sin * lx + cos * WHEEL.rear;
      this.skids.mark(i, wx, y + 0.02, wz, cos, -sin, strength * 0.72);
    });
    // On a wet road the tyres throw up spray instead of smoke.
    const soaked = Math.max(0, (this.wet - 0.45) / 0.55);
    this.spray(dt, state, phys, this, 46);
    const rate = (phys.drifting ? 26 + slide * 60 : launch * 50) * (1 - soaked * 0.75);
    this.acc += rate * dt;
    while (this.acc > 1) {
      this.acc -= 1;
      const lx = Math.random() < 0.5 ? WHEEL.track : -WHEEL.track;
      this.particles.emit({
        x: x + cos * lx + sin * WHEEL.rear, y: y + 0.2, z: z - sin * lx + cos * WHEEL.rear,
        vx: phys.vx * 0.25 + (Math.random() - 0.5) * 2, vy: 0.7 + Math.random() * 0.9, vz: phys.vz * 0.25 + (Math.random() - 0.5) * 2,
        g: 0.3, drag: 1.4, floor: y, life: 0.7 + Math.random() * 0.8, s0: 0.7, s1: 3.6,
        r: this.smokeTint[0], gr: this.smokeTint[1], b: this.smokeTint[2], alpha: 0.42, cover: 1,
      });
    }
    this.particles.update(dt);
    this.water.update(dt, state, phys, wet, half, this.smokeTint, lamps);

    this.power += ((phys.nitroOn ? 1 : 0) - this.power) * Math.min(1, dt * 14);
    const on = this.power > 0.02;
    for (const f of this.flames) f.visible = on && !this.electric;
    this.flame.uniforms.time.value = time % 100;
    this.flame.uniforms.power.value = this.power;
    this.glow.visible = on;
    this.glow.material.opacity = this.power * (0.5 + Math.random() * 0.25);
    this.glow.scale.setScalar(1.8 + Math.random() * 0.4);
  }

  /** Water flung up by the rear wheels of any racing car. own: whatever remembers how much is still to come. */
  spray(dt, { heading, x, y, z }, phys, own, rate) {
    const soaked = Math.max(0, (this.wet - 0.45) / 0.55);
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    own.mist = (own.mist || 0) + soaked * Math.min(1, phys.speed / 45) * rate * dt;
    while (own.mist > 1) {
      own.mist -= 1;
      const lx = (Math.random() < 0.5 ? 1 : -1) * WHEEL.track;
      this.particles.emit({
        x: x + cos * lx + sin * -1.7, y: y + 0.12, z: z - sin * lx + cos * -1.7,
        vx: phys.vx * 0.45 + (Math.random() - 0.5) * 2.4, vy: 1.3 + Math.random() * 1.5, vz: phys.vz * 0.45 + (Math.random() - 0.5) * 2.4,
        g: -3, drag: 1.6, floor: y, life: 0.35 + Math.random() * 0.4, s0: 0.35, s1: 1.9,
        r: this.smokeTint[0] * 1.2, gr: this.smokeTint[1] * 1.25, b: this.smokeTint[2] * 1.35, alpha: 0.2, cover: 1,
      });
    }
  }

  clear() {
    this.particles.clear();
    this.skids.clear();
    this.water.clear();
    this.firelight([]);
    this.power = 0;
  }
}
