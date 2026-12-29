// Builds one track's scenery and owns everything about it that changes at run time.

import { Breakables } from './breakables.js';
import { CityKit } from './kit.js';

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

  /** 1 in the open, 0 under a station deck. */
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
    this.kit.inst.setDensity(q.density);
    for (const m of this.kit.mat.detailed) {
      m.userData.normalMap ??= m.normalMap;
      m.normalMap = q.normalMaps ? m.userData.normalMap : null;
      m.needsUpdate = true;
    }
  }

  /** The nearest streetlamps to a position along the track, for the travelling point lights. */
  lampsNear(s, count) {
    const { lampSpots } = this.kit;
    let i = lampSpots.findIndex((l) => l.s > s - 9);
    if (i < 0) i = lampSpots.length - count;
    return lampSpots.slice(i, i + count);
  }

  setStartLights(n) {
    this.hooks.setStartLights?.(n);
  }

  update(time, playerS, camera, star) {
    camera.updateMatrixWorld();
    this.kit.forest.update(camera, playerS);
    this.kit.crowd.update(camera, star);
    this.kit.inst.update(playerS, this.near, this.far);
    this.kit.update(time);
  }
}
