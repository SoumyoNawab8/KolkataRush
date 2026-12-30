// Chase, cockpit, hood and bumper cameras, plus the slow orbit behind the menu and finish screens.

import { MathUtils, Quaternion, Vector3 } from 'three';
import { EYE } from '../vehicle/cockpit.js';

const { lerp, clamp } = MathUtils;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const CAMERAS = ['Chase', 'Cockpit', 'Hood', 'Bumper'];
const ABOUT = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI); // cameras look down -z, cars drive along +z

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.mode = 0;
    this.shake = 0;
    this.yaw = 0;
    this.fov = 62;
    this.orbit = 0.6;
    this.dist = 6;
    this.look = new Vector3();
    this.off = new Vector3();
    this.side = 0;
    this.head = { x: 0, y: 0, z: 0, turn: 0, nod: 0 };
  }

  /** True while the driver's-seat view is on. */
  get inside() {
    return CAMERAS[this.mode] === 'Cockpit';
  }

  next() {
    this.mode = (this.mode + 1) % CAMERAS.length;
    return CAMERAS[this.mode];
  }

  bump(amount) {
    this.shake = Math.min(1.2, this.shake + amount);
  }

  snap(state) {
    this.yaw = state.heading;
    this.dist = 6;
    this.shake = 0;
    this.side = 0;
  }

  #finish(fov, dt) {
    this.fov = damp(this.fov, fov, 5, dt);
    // Narrow (tall) windows need a wider vertical angle to keep the road in view.
    const wide = this.camera.aspect < 1.3 ? 1 + (1.3 - this.camera.aspect) * 0.4 : 1;
    this.camera.fov = Math.min(105, this.fov * wide);
    this.camera.updateProjectionMatrix();
  }

  /** room: the part of the window, 0 to 1 from its top left, that the car may fill; all of it if left out. */
  menu(state, dt, room = { x: 0, y: 0, w: 1, h: 1 }) {
    this.orbit += dt * 0.09;
    const a = state.heading + Math.PI * 0.82 + Math.sin(this.orbit) * 0.5;
    const c = this.camera;
    // Stand as far back as it takes to fit the car in, and turn away from it until it is in the middle of its room.
    const high = Math.tan((c.fov * Math.PI) / 360);
    const wide = high * c.aspect;
    const d = clamp(Math.max(2.3 / (wide * room.w), 1.02 / (high * room.h)), 7.4, 17);
    c.position.set(state.x + Math.sin(a) * d, state.y + 1.55 + Math.sin(this.orbit * 0.7) * 0.35, state.z + Math.cos(a) * d);
    c.lookAt(this.look.set(state.x, state.y + 0.62, state.z));
    c.rotateX(Math.atan((room.y * 2 + room.h - 1) * high));
    c.rotateY(Math.atan((room.x * 2 + room.w - 1) * wide));
    this.#finish(46, dt);
  }

  /** The car has blown up: step back from it, circle slowly, look at the fire. t: seconds since. */
  wreck(state, dt, t, time) {
    const c = this.camera;
    this.shake = damp(this.shake, 0, 2.2, dt);
    const a = state.heading + Math.PI + 0.35 + t * 0.09;
    const d = 8.2 + Math.min(3, t * 0.8);
    this.off.set(Math.sin(a) * d, 2.3 + Math.min(1.2, t * 0.3), Math.cos(a) * d);
    const k = this.shake * 0.3;
    c.position.set(state.x + this.off.x + Math.sin(time * 61) * k, state.y + this.off.y + Math.sin(time * 77) * k, state.z + this.off.z);
    c.lookAt(this.look.set(state.x, state.y + 1.3, state.z));
    this.#finish(56, dt);
  }

  /** body: the sprung part of the car, which the driver's head moves with. */
  drive(state, phys, dt, time, body) {
    const c = this.camera;
    const v = clamp(phys.speed / 76, 0, 1);
    const sin = Math.sin(state.heading);
    const cos = Math.cos(state.heading);
    this.shake = damp(this.shake, 0, 6, dt);
    const buzz = this.shake * 0.16 + (phys.nitroOn ? 0.022 : 0) + v * v * 0.006;
    const n = (k) => Math.sin(time * k) * Math.sin(time * k * 0.73 + 1.7);
    const jx = n(61) * buzz;
    const jy = n(77) * buzz;
    let fov = lerp(60, 78, v * v) + (phys.nitroOn ? 11 : 0);

    if (this.mode === 0) {
      // Trail between where the nose points and where the car is going, which shows off a drift.
      const travel = phys.speed > 4 ? state.heading + clamp(phys.slip, -0.8, 0.8) * 0.62 : state.heading;
      let d = travel - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-7.5 * dt));
      this.dist = damp(this.dist, 5.5 + v * 0.7 + (phys.nitroOn ? 0.55 : 0) + clamp(phys.ax, -12, 8) * 0.03, 4, dt);
      const s = Math.sin(this.yaw);
      const k = Math.cos(this.yaw);
      const h = 1.95 - v * 0.2;
      c.position.set(state.x - s * this.dist + k * jx, state.y + h + jy - state.slope * this.dist * 0.6, state.z - k * this.dist - s * jx);
      this.look.set(state.x + s * 7, state.y + 0.85 + jy * 0.4 + state.slope * 7, state.z + k * 7);
      c.lookAt(this.look);
      c.rotateZ(clamp(phys.yaw * phys.speed * 0.0011, -0.03, 0.03));
    } else if (this.inside) {
      // The head is thrown about by the car's own forces and looks a little into the bend.
      const h = this.head;
      const calm = Math.min(1, dt * 7);
      h.x += (clamp(phys.yaw * phys.vf * 0.0022, -0.045, 0.045) - h.x) * calm;
      h.z += (clamp(-phys.ax * 0.0035, -0.035, 0.06) - h.z) * calm;
      h.y += (clamp(-Math.abs(phys.yaw * phys.vf) * 0.0004, -0.01, 0) + phys.kerb * Math.sin(time * 48) * 0.006 * Math.min(1, v * 4) - h.y) * Math.min(1, dt * 24);
      h.turn += (clamp(-phys.steer * 0.13 + phys.slip * 0.35, -0.42, 0.42) - h.turn) * Math.min(1, dt * 4.5);
      h.nod += (clamp(phys.ax * 0.0016, -0.03, 0.02) - h.nod) * calm;
      body.updateWorldMatrix(true, false);
      c.position.set(EYE.x + h.x + jx * 0.35, EYE.y + h.y + jy * 0.35, EYE.z + h.z).applyMatrix4(body.matrixWorld);
      body.getWorldQuaternion(c.quaternion).multiply(ABOUT);
      c.rotateY(h.turn);
      c.rotateX(-0.115 + h.nod);
      fov = lerp(64, 70, v * v) + (phys.nitroOn ? 5 : 0);
      this.yaw = state.heading;
    } else {
      const hood = this.mode === 2;
      const f = hood ? 0.42 : 2.42;
      const up = hood ? 1.2 : 0.52;
      c.position.set(state.x + sin * f + cos * jx, state.y + up + state.heave + jy + state.slope * f, state.z + cos * f - sin * jx);
      this.look.set(state.x + sin * 30, state.y + up - 1.1 + state.slope * 30 - state.pitch * 14, state.z + cos * 30);
      c.lookAt(this.look);
      c.rotateZ(state.roll * 0.5);
      fov += 6;
      this.yaw = state.heading;
    }
    this.#finish(fov, dt);
  }
}
