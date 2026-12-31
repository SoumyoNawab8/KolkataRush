// Builds one track's scenery and owns everything about it that changes at run time.

import { Breakables } from './breakables.js';
import { CityKit } from './kit.js';
import { lights } from './lampLight.js';

export class World {
  constructor(scene, track, textures) {
    this.track = track;
    this.kit = new CityKit(scene, track, textures);
    this.hooks = track.def.build(this.kit) || {};
    this.breakables = new Breakables(scene, this.kit);
    this.near = 700;
    this.far = 1500;
  }

  setLook(t) {
    this.kit.setTimeOfDay(t);
  }

  /** 1 in the open, 0 under a station deck. s: metres along P. */
  openSky(s) {
    return this.kit.covers.some(([a, b]) => s > a && s < b) ? 0 : 1;
  }

  /** How far things are drawn, and how far off they are drawn in full. */
  setReach(q) {
    this.near = q.drawNear;
    this.far = q.drawFar;
    this.kit.forest.setQuality(q);
    this.kit.crowd.setQuality(q);
  }

  setQuality(q) {
    this.setReach(q);
    this.kit.realLamps = q.street.count > 0;
    this.kit.inst.setDensity(q.density);
    for (const m of this.kit.mat.detailed) {
      m.userData.normalMap ??= m.normalMap;
      m.normalMap = q.normalMaps ? m.userData.normalMap : null;
      m.needsUpdate = true;
    }
  }

  /** The next streetlamps on the player's way, for their halos. */
  lampsNear({ ps, dir }, count) {
    const lamps = this.kit.lampSpots.filter((l) => lights(l, dir));
    if (dir < 0) lamps.reverse();
    const i = lamps.findIndex((l) => (l.s - ps) * (dir < 0 ? -1 : 1) > -9);
    return i < 0 ? [] : lamps.slice(i, i + count);
  }

  /** The toy trains, on a map that has them. */
  get trains() {
    return this.hooks.trains;
  }

  /** Thickness of the fog around the player, against the usual: banks of it lie across a mountain road. */
  fogBank(s, time) {
    const a = Math.sin(s / 71 + time * 0.05) + Math.sin(s / 173 - time * 0.021 + 2) + 0.6 * Math.sin(s / 31 + 1);
    return 0.5 + 1.15 * Math.max(0, Math.min(1, a * 0.36 + 0.42));
  }

  setStartLights(n) {
    this.hooks.setStartLights?.(n);
  }

  /** The banner over the line: 'start', 'last' (lap) or 'finish'. */
  setBanner(text) {
    this.hooks.setBanner?.(text);
  }

  /** s: where the player is, in metres along P. star: the same place in the world. */
  update(time, s, camera, star) {
    camera.updateMatrixWorld();
    // The race comes back along the road it went out on: what is drawn follows from where the camera looks.
    const e = camera.matrixWorld.elements;
    const { rx, rz } = this.track.P.at(s, 0, (this.here ??= {}));
    const along = (-e[8] * rz + e[10] * rx) / (Math.hypot(e[8], e[10]) || 1);
    // A mountain road winds back past itself: what lies behind along the road may stand in plain sight ahead.
    const { open } = this.track;
    const view = { on: open || along > -0.35, back: open || along < 0.35 };
    this.kit.forest.update(camera, s, view);
    this.kit.crowd.update(camera, star);
    this.kit.inst.update(s, this.near, this.far, view);
    this.kit.update(time);
  }
}
