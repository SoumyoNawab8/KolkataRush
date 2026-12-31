// Arcade-sim vehicle model. The car has real momentum: heading and velocity are separate, tyre grip
// pulls them together, and the handbrake lets the rear step out into a controllable drift.
//
// Axes: forward = (sin h, cos h), left = (cos h, -sin h) in (x, z). Steering input +1 is right.

import { MathUtils } from 'three';

const { clamp, lerp } = MathUtils;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

export const TUNING = {
  halfWidth: 0.96,
  halfLength: 2.25,
  power: 440, // W/kg: sets acceleration once past the traction limit
  traction: 9.6, // m/s^2 off the line
  nitroPower: 420,
  drag: 0.0019,
  roll: 0.3,
  brake: 17,
  reverse: 9,
  grip: 20.5, // lateral m/s^2 available before the front washes wide
  minRadius: 6.5,
  nitroDrain: 0.27,
  nitroFill: 0.05,
  gears: [0, 15.5, 25, 35, 45.5, 57, 90], // top speed of each gear, m/s
};

export class CarPhysics {
  constructor(track) {
    this.track = track;
    this.events = [];
    this.holes = []; // potholes, sorted along the lap
    this.road = {};
    this.assist = 0.5;
    this.grip = 1; // of the road: 1 dry, less when wet
    this.gust = 0; // sideways push of the wind, m/s^2
    this.tune = { power: 1, traction: 1, grip: 1, drag: 1 }; // how this car differs from TUNING
    this.thirst = 1; // how fast the tank empties: less in a longer race
    this.reset(track.grid);
  }

  /** s: metres along the circuit. It keeps counting from lap to lap. */
  reset(s, lat = 0) {
    const p = this.track.C.at(s, lat);
    Object.assign(this, {
      x: p.x, z: p.z, y: p.y, heading: p.heading, slope: 0,
      vx: 0, vz: 0, vf: 0, vl: 0, speed: 0, yaw: 0, steer: 0, slip: 0,
      s, lat, hint: p.i, gear: 1, rpm: 0.15, shift: 0, throttle: 0,
      nitro: 0.6, nitroOn: false, drifting: false, gripK: 10, braking: false, handbrake: false,
      roll: 0, pitch: 0, rollV: 0, pitchV: 0, heave: 0, drop: 0, dropV: 0, ax: 0, scrape: 0,
      driftScore: 0, driftRun: 0, topSpeed: 0,
      room: 0, roomSide: 0, kerb: 0, fuel: 0.82, heat: 0.45, power: 1, pull: 0,
    });
    this.events.length = 0;
    this.road = p; // others may ask which way it runs before the first step
    this.prev = { x: this.x, z: this.z, y: this.y, heading: this.heading };
  }

  step(dt, input) {
    const T = TUNING;
    const { prev, tune } = this;
    prev.x = this.x;
    prev.z = this.z;
    prev.y = this.y;
    prev.heading = this.heading;

    let sin = Math.sin(this.heading);
    let cos = Math.cos(this.heading);
    let vf = this.vx * sin + this.vz * cos;
    let vl = this.vx * cos - this.vz * sin;
    const v = Math.hypot(vf, vl);

    // ---- steering: quick to respond, quicker to centre, calmer at speed
    const rate = Math.abs(input.steer) > Math.abs(this.steer) ? lerp(7.5, 4.6, clamp(v / 60, 0, 1)) : 9;
    // A bent wheel pulls to one side.
    this.steer = damp(this.steer, clamp(input.steer + this.pull * Math.min(1, v / 20), -1, 1), rate, dt);

    // ---- a full tank lasts about two races of any length; a hurt engine runs hot
    this.fuel = Math.max(0, this.fuel - (0.0005 + this.throttle * 0.0022 + (this.nitroOn ? 0.0035 : 0)) * this.thirst * dt);
    this.heat = damp(this.heat, 0.42 + this.rpm * 0.12 + (1 - this.power) * 0.9, 0.12, dt);

    // ---- engine, gearbox, brakes
    this.throttle = damp(this.throttle, input.gas, 9, dt);
    this.handbrake = input.handbrake > 0;
    const gearTop = T.gears[this.gear];
    if (this.shift > 0) this.shift -= dt;
    else if (vf > gearTop * 0.985 && this.gear < 6) {
      this.gear++;
      this.shift = 0.13;
      this.events.push({ type: 'shift' });
    } else if (this.gear > 1 && vf < T.gears[this.gear - 1] * 0.86) this.gear--;
    const lo = this.gear === 1 ? 0 : T.gears[this.gear - 1] * 0.5;
    const target = clamp((Math.abs(vf) - lo) / (T.gears[this.gear] - lo), 0.12, 1);
    this.rpm = damp(this.rpm, v < 3 ? 0.12 + input.gas * 0.6 : target, 14, dt);

    this.nitroOn = input.nitro > 0 && this.nitro > 0.005 && input.gas > 0 && vf > 6;
    this.nitro = clamp(this.nitro + (this.nitroOn ? -T.nitroDrain : T.nitroFill) * dt, 0, 1);

    // On a mountain road the gradient decides. Uphill the engine has the car's weight to pull; downhill the weight leans on
    // the nose: the brakes take longer and the light tail slides further.
    const lie = this.track.hills ? clamp((this.slope * (vf < 0 ? -1 : 1)) / 0.09, -1, 1) : 0;
    const climb = Math.max(0, lie);
    const fall = Math.max(0, -lie);

    let a = 0;
    // Out of fuel the engine only coughs.
    const cut = (this.shift > 0 ? 0.25 : 1) * (this.fuel > 0 ? 1 : 0.4);
    if (vf >= -0.5) {
      a += Math.min(T.traction * tune.traction * this.grip, (T.power * tune.power * this.power) / Math.max(vf, 1)) * this.throttle * cut * (1 - 0.22 * climb);
      if (this.nitroOn) a += Math.min(7.5, T.nitroPower / Math.max(vf, 1));
    }
    this.braking = false;
    if (input.brake > 0) {
      if (vf > 1) {
        a -= T.brake * this.grip * input.brake * (1 - 0.3 * fall);
        this.braking = true;
      } else if (vf > -10) a -= T.reverse * input.brake;
    } else if (vf < -0.5) a += input.gas > 0 ? T.brake : 4;
    if (this.handbrake) {
      a -= Math.sign(vf) * Math.min(5.5, Math.abs(vf) * 3);
      this.braking = true;
    }
    a -= Math.sign(vf) * (T.drag * tune.drag * vf * vf + (Math.abs(vf) > 0.2 ? T.roll : 0) + (input.gas ? 0 : 1.4 * Math.min(1, Math.abs(vf))));
    a -= 9.8 * this.slope * (this.track.hills ? 1.15 : 0.6);
    vf += a * dt;
    if (input.gas === 0 && input.brake === 0 && Math.abs(vf) < 0.25) vf = 0;
    this.ax = a;

    // ---- drift state
    this.slip = v > 3 ? Math.atan2(vl, Math.max(Math.abs(vf), 0.1)) : 0;
    if (this.handbrake && v > 11 && Math.abs(this.steer) > 0.22) this.drifting = true;
    else if (this.drifting && ((!this.handbrake && Math.abs(this.slip) < 0.13) || v < 8)) this.drifting = false;

    // ---- yaw
    const dir = vf < -0.5 ? -1 : 1;
    let yawMax = Math.min(Math.abs(vf) / T.minRadius, (T.grip * tune.grip * this.grip) / Math.max(v, 1), 2.4);
    if (this.braking && !this.handbrake) yawMax *= 1.12;
    let yawT = -this.steer * yawMax * dir;
    if (this.drifting) {
      yawT *= this.handbrake ? 2.75 : 1.75;
      yawT += this.slip * 1.6; // the tail wants to follow the direction of travel
      const excess = Math.abs(this.slip) - 0.72;
      if (excess > 0) yawT += Math.sign(this.slip) * excess * 9;
    } else if (Math.abs(input.steer) < 0.05 && v > 8) {
      // Light lane assist: straightens the car along the road when the wheel is released.
      let d = this.road.heading - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) < 0.6) yawT += d * 2.2 * this.assist + this.road.k * vf * this.assist;
    }
    this.yaw = damp(this.yaw, yawT, this.drifting ? 5 : 11, dt);
    this.heading += this.yaw * dt;

    // ---- re-express velocity in the turned frame, then let the tyres bleed off side slip
    const wx = vf * sin + vl * cos;
    const wz = vf * cos - vl * sin;
    sin = Math.sin(this.heading);
    cos = Math.cos(this.heading);
    vf = wx * sin + wz * cos;
    vl = wx * cos - wz * sin;
    const gripT = (this.drifting ? (this.handbrake ? 1.7 : 3.4) * (1 - 0.32 * fall) : 10) * (0.35 + 0.65 * this.grip);
    this.gripK = damp(this.gripK, gripT, gripT > this.gripK ? 4 : 14, dt);
    const before = Math.hypot(vf, vl);
    vl *= Math.exp(-this.gripK * dt);
    const lost = before - Math.hypot(vf, vl);
    if (vf > 0) vf += lost * 0.72; // most of the energy goes back into forward speed

    vl += this.gust * dt * Math.min(1, v / 15);
    this.vx = vf * sin + vl * cos;
    this.vz = vf * cos - vl * sin;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    this.#road(dt);

    vf = this.vx * sin + this.vz * cos;
    vl = this.vx * cos - this.vz * sin;
    this.vf = vf;
    this.vl = vl;
    this.speed = Math.hypot(vf, vl);
    this.topSpeed = Math.max(this.topSpeed, this.speed);

    // ---- drift scoring charges the nitro
    if (this.drifting && Math.abs(this.slip) > 0.14) {
      const pts = Math.abs(this.slip) * this.speed * 22 * dt;
      this.driftRun += pts;
      this.nitro = clamp(this.nitro + 0.17 * dt, 0, 1);
    } else if (!this.drifting && this.driftRun > 0) {
      if (this.driftRun > 40) {
        this.driftScore += this.driftRun;
        this.events.push({ type: 'driftEnd', points: Math.round(this.driftRun) });
      }
      this.driftRun = 0;
    }

    // ---- body motion: spring-damper roll, pitch and a little road texture
    const latA = this.yaw * vf;
    const rollT = clamp(-latA * 0.0042, -0.1, 0.1) * -1;
    const pitchT = clamp(-a * 0.0042, -0.045, 0.06);
    this.rollV += ((rollT - this.roll) * 90 - this.rollV * 11) * dt;
    this.pitchV += ((pitchT - this.pitch) * 90 - this.pitchV * 11) * dt;
    this.roll += this.rollV * dt;
    this.pitch += this.pitchV * dt;
    // Potholes: a wheel drops in and comes out with a kick.
    const here = MathUtils.euclideanModulo(this.s, this.track.lap);
    for (const h of this.holes) {
      const d = h.s - here;
      if (d < -3) continue;
      if (d > 3) break;
      for (const [z, end] of [[1.36, 1], [-1.33, -1]]) {
        const id = `${h.s}${end}`;
        if (Math.abs(d - z) > h.r + 0.25 + this.speed * dt * 0.5 || this.lastHole === id) continue;
        const side = Math.abs(h.lat - this.lat - 0.86) < h.r + 0.12 ? 1 : Math.abs(h.lat - this.lat + 0.86) < h.r + 0.12 ? -1 : 0;
        if (!side || this.speed < 3) continue;
        this.lastHole = id;
        const k = Math.min(1, 0.3 + this.speed / 45) * Math.min(1, h.r * 1.7);
        this.rollV += side * 0.62 * k;
        this.pitchV += end * 0.5 * k;
        this.dropV -= 0.75 * k;
        this.vx *= 1 - 0.012 * k;
        this.vz *= 1 - 0.012 * k;
        this.events.push({ type: 'pothole', impact: k, side });
      }
    }
    this.dropV += (-this.drop * 260 - this.dropV * 17) * dt;
    this.drop += this.dropV * dt;
    this.heave = this.drop + Math.sin(this.s * 1.7) * Math.sin(this.s * 0.63) * 0.007 * Math.min(1, this.speed / 30);
  }

  /** Follow the road surface and collide with the kerbside barriers. */
  #road(dt) {
    const T = TUNING;
    const { C } = this.track;
    const r = C.project(this.x, this.z, this.hint, this.road, this.s);
    let rel = this.heading - r.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const reach = T.halfWidth * Math.abs(Math.cos(rel)) + T.halfLength * Math.abs(Math.sin(rel)) * 0.75;
    // Where the barrier has been knocked down the car can run on to the footpath.
    this.room = Math.max(0, this.room - dt * 1.5);
    const limit = this.track.half - Math.min(reach, 2.4) + 0.12 + (Math.sign(r.lat) === this.roomSide ? this.room : 0);
    this.scrape = Math.max(0, this.scrape - dt * 5);
    if (Math.abs(r.lat) > limit) {
      const side = Math.sign(r.lat);
      const push = Math.abs(r.lat) - limit;
      this.x -= r.rx * side * push;
      this.z -= r.rz * side * push;
      const vn = (this.vx * r.rx + this.vz * r.rz) * side;
      if (vn > 0) {
        const bounce = vn > 2 ? 1.3 : 1;
        this.vx -= r.rx * side * vn * bounce;
        this.vz -= r.rz * side * vn * bounce;
        // A hit costs speed once; leaning on the barrier only scrubs a little.
        const keep = 1 - (vn > 1.5 ? clamp(vn * 0.022, 0, 0.4) : 0) - 0.3 * dt;
        this.vx *= keep;
        this.vz *= keep;
        this.heading -= rel * clamp(vn * 0.045 + 9 * dt, 0, 0.5);
        this.scrape = 1;
        if (vn > 2.2) this.events.push({ type: 'wall', impact: vn, side });
        if (vn > 5) this.drifting = false;
      }
      r.lat = side * limit;
    }
    this.s = r.s;
    this.lat = r.lat;
    this.hint = r.hint;
    this.slope = r.slope * Math.cos(rel);
    const over = clamp((Math.abs(r.lat) + reach - this.track.half - 0.15) / 0.35, 0, 1);
    if (over > 0.5 && this.kerb < 0.1) this.events.push({ type: 'kerb' });
    this.kerb = damp(this.kerb, over, 14, dt);
    this.y = r.y + C.camber(this.x, this.z, r.lat, r.turn) + 0.13 * this.kerb;
  }

  /** A barrier gave way on one side: 1 right, -1 left. */
  give(side) {
    this.room = 1.75;
    this.roomSide = side;
  }

  /** tune: the ways in which a car is not like TUNING, from designs.js. */
  fit(tune) {
    this.tune = { power: 1, traction: 1, grip: 1, drag: 1, ...tune };
  }

  /** Smooth snapshot between the last two physics steps. */
  snapshot(alpha, out) {
    const p = this.prev;
    let d = this.heading - p.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    out.x = lerp(p.x, this.x, alpha);
    out.y = lerp(p.y, this.y, alpha);
    out.z = lerp(p.z, this.z, alpha);
    out.heading = p.heading + d * alpha;
    out.slope = this.slope;
    out.roll = this.roll;
    out.pitch = this.pitch;
    out.heave = this.heave;
    out.vf = this.vf;
    out.steerAngle = -this.steer * lerp(0.52, 0.16, clamp(this.speed / 50, 0, 1)) + (this.drifting ? this.slip * 0.7 : 0);
    out.braking = this.braking;
    out.handbrake = this.handbrake;
    out.speed = this.speed;
    return out;
  }
}
