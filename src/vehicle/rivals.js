// Three rivals on the grid. Each drives a car with the player's own physics, so they slide, run wide and get hurt by
// the same rules; what follows here is what goes on in their heads, and what happens when cars touch.

import { squeeze } from '../core/track.js';
import { CarPhysics, TUNING } from './physics.js';
import { wear } from './damage.js';
import { rivalsTo } from './designs.js';
import { RivalFleet } from './rivalModel.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Places on the grid, metres from the player's: ahead, and to the right of the road's middle.
const GRID = [[7, 1.75], [3.5, -5.25], [-3.5, 5.25]];
// pace: top speed they aim for, m/s. bend: share of the grip they use. home: where they like to drive.
// lead: how far ahead of the player they pull before they take it easier.
const DRIVERS = [
  { pace: 68, bend: 0.9, home: 0.9, lead: 60, wake: 0.12 },
  { pace: 65, bend: 0.82, home: -2.5, lead: 10, wake: 0.3 },
  { pace: 66.5, bend: 0.86, home: 2.6, lead: 35, wake: 0.2 },
];
const LINES = [-6, -4.4, -2.7, -0.9, 0.9, 2.7, 4.4, 6];
const SWING = 2.5; // how briskly a car settles on a new line, 1/s
const WRECKED = { steer: 0, gas: 0, brake: 0.6, handbrake: 0, nitro: 0 };
const NOBODY = { steer: 0, gas: 0, brake: 0, handbrake: 0, nitro: 0 };

/** How far a car reaches along and across the road, given which way it points. */
const reach = (p) => {
  const rel = p.heading - p.road.heading;
  const c = Math.abs(Math.cos(rel));
  const s = Math.abs(Math.sin(rel));
  return [c * TUNING.halfLength + s * TUNING.halfWidth, c * TUNING.halfWidth + s * TUNING.halfLength];
};

/** Two racing cars touch: they are pushed apart and trade speed. Both are told where they were struck. */
export function bump(a, b) {
  const dl = b.lat - a.lat;
  const wide = squeeze(a.road, a.lat + dl / 2);
  const ds = a.track.gap(a.s, b.s) * wide;
  if (Math.abs(ds) > 5.2 || Math.abs(dl) > 5.2) return 0;
  const [al, aw] = reach(a);
  const [bl, bw] = reach(b);
  const os = al + bl - Math.abs(ds);
  const ol = aw + bw - Math.abs(dl);
  if (os <= 0 || ol <= 0) return 0;
  const { rx, rz } = a.road;
  const aside = ol < os * 0.6;
  const sign = (aside ? Math.sign(dl) : Math.sign(ds)) || 1;
  const nx = (aside ? rx : rz) * sign;
  const nz = (aside ? rz : -rx) * sign;
  const push = (aside ? ol : os) / 2;
  for (const [p, k] of [[a, -push], [b, push]]) {
    p.x += nx * k;
    p.z += nz * k;
    if (aside) p.lat += k * sign;
    else p.s += (k * sign) / wide;
  }
  const closing = Math.max(0, (a.vx - b.vx) * nx + (a.vz - b.vz) * nz);
  const j = closing * 0.6;
  a.vx -= nx * j;
  a.vz -= nz * j;
  b.vx += nx * j;
  b.vz += nz * j;
  const rub = aside ? Math.hypot(a.vx - b.vx, a.vz - b.vz) * 0.05 : 0;
  const impact = closing + rub;
  if (impact < 0.8) return impact;
  const side = Math.sign(dl) || 1;
  const long = clamp(ds, -1.7, 1.7);
  const off = clamp(dl * 0.5, -0.7, 0.7);
  a.events.push({ type: 'car', impact, side, at: aside ? [-side * 0.92, long] : [-off, sign * 2.15] });
  b.events.push({ type: 'car', impact, side: -side, at: aside ? [side * 0.92, -long] : [off, -sign * 2.15] });
  return impact;
}

export class Rivals {
  /** car: the id of the one the player drives. */
  constructor(scene, track, tex, wheel, car) {
    this.track = track;
    this.narrow = track.half / 8; // the places and lines below are for a carriageway sixteen metres wide
    this.lines = LINES.map((l) => l * this.narrow);
    if (track.open) this.lines.push(0); // down the middle, between the two lanes of traffic
    const designs = rivalsTo(car);
    this.fleet = new RivalFleet(scene, tex, wheel, designs);
    this.list = designs.map((design, i) => ({
      i, name: design.name, dot: design.dot, engine: design.engine, ...DRIVERS[i], home: DRIVERS[i].home * this.narrow,
      phys: new CarPhysics(track), pose: {}, input: { ...NOBODY },
      at: { x: 0, y: 0, z: 0, heading: 0, length: 4.55, width: 1.92, y0: 0.22, y1: 1.12 },
    }));
    this.phys = this.list.map((r) => r.phys);
    this.clock = 0;
    this.playerPace = 40; // how fast the player has been going lately, m/s
    this.frail = 1; // how much a blow counts: less in a longer race
  }

  /** Builds whatever the player's change to this car will need. Returns the new bodies, still unseen. */
  build(car) {
    return this.fleet.build(rivalsTo(car));
  }

  /** The player has changed cars. */
  field(car) {
    const designs = rivalsTo(car);
    for (const r of this.list) {
      const { name, dot, engine } = designs[r.i];
      Object.assign(r, { name, dot, engine });
    }
    this.fleet.field(designs);
  }

  set holes(h) {
    for (const p of this.phys) p.holes = h;
  }

  reset(s) {
    this.clock = 0;
    this.playerPace = 40;
    for (const r of this.list) {
      const ahead = GRID[r.i][0];
      const lat = GRID[r.i][1] * this.narrow;
      r.phys.reset(s + ahead, lat);
      Object.assign(r, { want: lat, think: r.i * 0.011, react: 0.12 + Math.random() * 0.25, time: null, stuck: 0, back: 0, hurt: 0, mood: Math.random(), wave: Math.random() * 9 });
      r.out = false;
      Object.assign(r.pose, { lift: 0, tumble: 0, lean: 0 });
      this.fleet.burn(r.i, false);
      this.fleet.shells[r.i].dent.set(0, 0, 0, 0);
      r.phys.snapshot(1, r.pose);
      Object.assign(r.at, { x: r.pose.x, y: r.pose.y, z: r.pose.z, heading: r.pose.heading });
    }
  }

  /** One physics step. player: the player's car. traffic: every other vehicle. */
  update(dt, player, traffic) {
    this.clock += dt;
    this.playerPace += (player.speed - this.playerPace) * Math.min(1, dt / 5);
    for (const r of this.list) {
      const p = r.phys;
      p.grip = player.grip;
      if (r.out) {
        // A burnt-out car rolls to a stop where it is.
        p.step(dt, p.vf > 1 ? WRECKED : NOBODY);
        continue;
      }
      r.think -= dt;
      if (r.think <= 0) {
        r.think += 0.033;
        this.#think(r, player, traffic);
      }
      const input = this.clock < r.react ? NOBODY : this.#drive(r, dt);
      p.step(dt, input);
      const over = p.s - this.track.goal;
      if (r.time === null && over >= 0) r.time = this.clock - over / Math.max(p.speed, 1);
    }
    const all = [player, ...this.phys];
    for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length; k++) bump(all[i], all[k]);
  }

  /** Everything ahead of or beside a rival, seen as boxes on the road. */
  #around(p, player, traffic) {
    const far = 45 + p.speed * 2.6;
    const seen = [];
    for (const c of traffic) {
      const ds = this.track.gap(p.s, c.s);
      if (ds > -12 && ds < far) seen.push({ ds, lat: c.lat, drift: c.vLat, v: c.speed * (c.way ?? 1), hl: c.type.length / 2, hw: c.type.width / 2 });
    }
    for (const o of [player, ...this.phys]) {
      if (o === p) continue;
      const ds = this.track.gap(p.s, o.s);
      if (ds > -14 && ds < far) seen.push({ ds, lat: o.lat, drift: o.vx * o.road.rx + o.vz * o.road.rz, v: o.vf, hl: TUNING.halfLength, hw: TUNING.halfWidth });
    }
    return seen;
  }

  /**
   * When a swing over to line l would run into o, in seconds, or Infinity. off: metres from here to that line, drift:
   * how fast the car is moving sideways already. The car closes on its line the way a damped spring settles.
   */
  #meets(o, off, drift, l, v) {
    const long = o.hl + TUNING.halfLength + 0.8;
    const need = o.hw + TUNING.halfWidth + 0.35;
    const dv = v - o.v;
    // Between these two times the cars are abreast.
    let from = 0;
    let to = 2.5;
    if (Math.abs(dv) > 0.3) {
      const [a, b] = [(o.ds - long) / dv, (o.ds + long) / dv];
      from = Math.max(0, Math.min(a, b));
      to = Math.min(to + from, Math.max(a, b));
    } else if (Math.abs(o.ds) > long) return Infinity;
    if (to <= from) return Infinity;
    const beside = Math.abs(o.ds) < long - 0.9;
    const now = Math.abs(o.lat - l - off);
    for (let i = 0; i <= 4; i++) {
      const t = from + ((to - from) * i) / 4;
      const at = l + (off + (drift + SWING * off) * t) * Math.exp(-SWING * t);
      const room = Math.abs(o.lat + o.drift * Math.min(t, 0.6) - at);
      // Two cars already closer than that may stay so, but not lean on each other.
      if (room < need && !(beside && room > now - 0.05)) return t;
    }
    return Infinity;
  }

  /** Picks a line down the road and the speed it allows. */
  #think(r, player, traffic) {
    const { track } = this;
    const p = r.phys;
    const v = Math.max(p.speed, 6);
    const seen = this.#around(p, player, traffic);
    // Bends are taken on the inside; on the straight everyone has a place of their own. A U-turn is entered wide.
    const { k: bend } = track.C.at(p.s + 12 + v * 0.9, 0, (r.ahead ??= {}));
    const hairpin = Math.abs(bend) > 0.05 || Math.abs(p.road.k) > 0.05;
    const line = hairpin ? r.home * 0.6 - 1.5 * this.narrow : clamp(r.home - bend * 420, -5 * this.narrow, 5 * this.narrow);
    let best = -Infinity;
    let want = r.want;
    const drift = p.vx * p.road.rx + p.vz * p.road.rz;
    for (const l of this.lines) {
      let time = 4.5;
      for (const o of seen) {
        time = Math.min(time, this.#meets(o, p.lat - l, drift, l, v));
      }
      const score = time * 9 - Math.abs(l - p.lat) * 0.5 - Math.abs(l - line) * 0.45 + (l === r.want ? 2.5 : 0);
      if (score > best) [best, want] = [score, l];
    }
    r.want = want;

    // How fast the road ahead may be taken.
    const grip = 17 * r.bend * p.grip;
    let limit = 90;
    for (let a = 0; a < v * 1.8; a += 8) {
      const k = Math.abs(track.C.at(p.s + a, 0, r.ahead).k);
      limit = Math.min(limit, Math.sqrt(grip / Math.max(k, 1e-4) + a * 16 * p.grip));
    }
    // Far ahead they ease off, and let nobody get away for good. Over the last stretch it is every car for itself.
    const gap = p.s - player.s;
    const left = track.goal - p.s;
    let pace = r.pace + Math.sin(this.clock * 0.21 + r.wave) * 1.6;
    if (gap > r.lead && left > 280) {
      const easy = Math.max(27, this.playerPace * 0.9);
      pace += (Math.min(easy, pace) - pace) * clamp((gap - r.lead) / 60, 0, 1);
    } else if (gap < -40) pace += clamp((-gap - 40) / 40, 0, 7);
    r.limit = Math.min(limit, pace);
    p.power = (1 - r.hurt * 0.12) * (gap < -60 ? 1.08 : 1);
    if (r.time !== null) {
      // Home: roll out and stop clear of the line, each in a place of its own.
      r.want = r.home;
      r.limit = Math.sqrt(Math.max(0, track.goal + 62 + r.i * 9 - p.s) * 12);
    }
    // Whatever cannot be steered round is followed.
    for (const o of seen) {
      const free = o.ds - o.hl - TUNING.halfLength;
      if (free > -0.5 && this.#meets(o, p.lat - want, drift, want, v) < Infinity) r.limit = Math.min(r.limit, Math.max(0, o.v) + Math.sqrt(Math.max(0, free - 2) * 17 * p.grip));
    }
    const straight = Math.abs(bend) < 0.0025;
    r.boost = r.time === null && this.clock > 2.5 && straight && v < Math.min(limit, 74) - 8 && p.nitro > (r.boost ? 0.08 : 0.55 + r.mood * 0.3) && gap < r.lead;
  }

  /** Turns that decision into wheel and pedals. */
  #drive(r, dt) {
    const { track } = this;
    const p = r.phys;
    const { input } = r;
    const v = Math.max(p.speed, 5);
    const ahead = Math.abs(p.road.k) > 0.05 ? 5 + v * 0.2 : 8 + v * 0.42; // in a hairpin the eyes are on the next few metres
    const t = track.C.at(p.s + ahead, r.want - (p.vx * p.road.rx + p.vz * p.road.rz) * 0.12, r.to || (r.to = {}));
    const d = turn(Math.atan2(t.x - p.x, t.z - p.z) - p.heading);
    input.steer = clamp(-d * 3.4, -1, 1);
    input.gas = v < r.limit ? 1 : 0;
    input.brake = v > r.limit + 1.5 ? clamp((v - r.limit) / 7, 0.25, 1) : 0;
    input.nitro = r.boost && Math.abs(d) < 0.1 ? 1 : 0;
    input.handbrake = 0;
    if (r.time !== null) {
      if (r.limit < 3) Object.assign(input, { gas: 0, brake: p.vf > 1 ? 1 : 0, steer: 0 });
      return input;
    }
    // Wedged against something: back out, then try again. As a last resort the marshals put the car straight.
    r.stuck = p.speed < 1.8 ? r.stuck + dt : Math.max(0, r.stuck - dt * 0.7);
    if (r.stuck > 1.6 && r.back <= 0 && r.stuck < 5) r.back = 1.1;
    if (r.back > 0) {
      r.back -= dt;
      Object.assign(input, { gas: 0, brake: 1, steer: -input.steer });
    }
    if (r.stuck > 6 || Math.abs(turn(p.heading - p.road.heading)) > 2.2) this.#rescue(r);
    return input;
  }

  #rescue(r) {
    const p = r.phys;
    const { nitro, topSpeed, fuel } = p;
    p.reset(p.s, clamp(r.stuck > 6 ? r.want : p.lat, -5.5 * this.narrow, 5.5 * this.narrow));
    Object.assign(p, { nitro, topSpeed, fuel });
    r.stuck = r.back = 0;
  }

  /** A rival takes a blow at x, z of its own metres. */
  hurt(r, x, z, impact) {
    const force = Math.min(1, Math.max(0, impact - 2.4) / 27);
    if (force <= 0) return 0;
    r.hurt = Math.min(1, r.hurt + wear(force) * 0.7 * this.frail);
    const { dent } = this.fleet.shells[r.i];
    if (force > dent.z) dent.set(x, z, force, 0.6 + force);
    else dent.z = Math.min(1, dent.z + force * 0.25);
    return force;
  }

  /** Everyone in order, the player among them as { player: true }. Wrecks come last. */
  order(player, time = null) {
    const field = [{ player: true, name: 'You', s: player.s, time }, ...this.list.map((r) => ({ name: r.name, dot: r.dot, s: r.phys.s, time: r.time, out: r.out }))];
    const when = (e) => e.time ?? (e.out ? 2e9 : 1e9);
    return field.sort((a, b) => when(a) - when(b) || b.s - a.s);
  }

  /** Those nearest to the player first. */
  near(x, z, within) {
    const d = (r) => (r.at.x - x) ** 2 + (r.at.z - z) ** 2;
    return this.list.filter((r) => d(r) < within * within).sort((a, b) => d(a) - d(b));
  }

  /** dt: 0 while the picture stands still. */
  render(alpha, dt, light) {
    for (const r of this.list) {
      r.phys.snapshot(alpha, r.pose);
      const { x, y, z, heading } = r.pose;
      Object.assign(r.at, { x, y, z, heading });
      this.fleet.place(r.i, r.pose, dt, { ...light, nitro: r.phys.nitroOn });
    }
    this.fleet.done();
  }
}
