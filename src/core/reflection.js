// Reflections of the scene itself: a planar mirror in the road surface for asphalt and water, and a cube
// map of the street around the player for glass, car paint and polished metal.

import * as THREE from 'three';
import { shared } from '../world/shading.js';

/** Objects on this layer are drawn in the mirror. Small street furniture is left out to save time. */
export const MIRROR = 1;
/** Road and ground: left out of the mirror, but needed under the horizon of the street probe. */
export const GROUND = 2;

const FLAT = ['road', 'wear', 'sideRoad', 'asphalt', 'grass', 'medianGrass', 'pavers', 'plaza', 'water', 'marking', 'kerb'];
const SMALL = /^(fence|balustrade|barricade|shrub|flower_shrub|small_tree|pier_base|booth|signal_pole|water_tank|crowd)$/;

/** Marks what the mirror should draw: anything that stands up, and every light and glow. */
export function markMirrored(scene, mat, skip = [], ground = []) {
  const flat = new Set([...FLAT.map((k) => mat[k]), ...ground]);
  scene.traverse((o) => {
    if (o.isLight) o.layers.enable(MIRROR);
    if (o.material && flat.has(o.material)) o.layers.enable(GROUND);
    if (!o.material || flat.has(o.material) || SMALL.test(o.name) || skip.includes(o)) return;
    const m = [].concat(o.material)[0];
    if (m.transparent && !o.isSprite && !o.isPoints && !mat.signs.includes(m)) return;
    o.layers.enable(MIRROR);
  });
}

export class Reflection {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera();
    this.camera.layers.set(MIRROR);
    this.n = new THREE.Vector3(0, 1, 0);
    this.p = new THREE.Vector3();
    this.plane = new THREE.Plane();
    this.clip = new THREE.Vector4();
    this.q = new THREE.Vector4();
    this.on = false;
  }

  /** reach: how far the mirror sees, in metres. 0 turns it off. */
  configure({ scale, reach }) {
    this.scale = scale;
    this.reach = reach;
    this.on = reach > 0;
    if (!this.on) {
      this.rt?.dispose();
      this.rt = null;
      shared.uReflect.value = 0;
      shared.tReflect.value = null;
    }
  }

  setSize(w, h) {
    if (!this.on) return;
    const [rw, rh] = [Math.max(8, Math.round(w * this.scale)), Math.max(8, Math.round(h * this.scale))];
    if (this.rt?.width === rw && this.rt?.height === rh) return;
    this.rt?.dispose();
    this.rt = new THREE.WebGLRenderTarget(rw, rh, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    shared.tReflect.value = this.rt.texture;
  }

  /** ground: { x, y, z, heading, slope } of the road under the player. */
  render(view, ground) {
    if (!this.on || !this.rt) return;
    const { camera: c, n, p, plane, clip, q, renderer, scene } = this;
    const sl = ground.slope || 0;
    n.set(-Math.sin(ground.heading) * sl, 1, -Math.cos(ground.heading) * sl).normalize();
    p.set(ground.x, ground.y + 0.04, ground.z);
    plane.setFromNormalAndCoplanarPoint(n, p);
    view.updateMatrixWorld();
    if (plane.distanceToPoint(view.position) < 0.05) return;

    // Mirror the camera's position, target and up direction in the plane.
    const mirror = (v) => v.addScaledVector(n, -2 * plane.distanceToPoint(v));
    const eye = mirror(view.getWorldPosition(new THREE.Vector3()));
    const aim = mirror(view.getWorldDirection(new THREE.Vector3()).add(view.position));
    c.position.copy(eye);
    c.up.set(0, 1, 0).applyQuaternion(view.quaternion).reflect(n);
    c.lookAt(aim);
    c.near = view.near;
    c.far = this.reach;
    c.fov = view.fov;
    c.aspect = view.aspect;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();

    shared.uReflectMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    shared.uReflectY.value = ground.y;

    // Oblique near plane: nothing below the road may show up in the mirror.
    plane.applyMatrix4(c.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = c.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = clip.z + 1;
    e[14] = clip.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();

    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    shared.uReflect.value = 0;
    // A texture may not be read while it is being drawn to.
    shared.tReflect.value = null;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, c);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = auto;
    shared.tReflect.value = this.rt.texture;
    shared.uReflect.value = 1;
  }
}

/** Cube map of the street, refreshed one face at a time so that it never costs more than a sliver of a frame. */
export class StreetProbe {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.face = 0;
    this.tick = 0;
    this.next = new THREE.Vector3();
  }

  /** size: pixels per face, 0 turns the probe off. every: frames between two faces. */
  configure({ size, reach, every }) {
    this.on = size > 0;
    this.every = every;
    this.rt?.dispose();
    this.rt = null;
    this.filled = 0;
    shared.uProbe.value.w = 0;
    shared.tProbe.value = shared.tSky.value;
    if (!this.on) return;
    this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cube = new THREE.CubeCamera(0.4, reach, this.rt);
    this.cube.coordinateSystem = this.renderer.coordinateSystem;
    this.cube.updateCoordinateSystem();
    for (const c of this.cube.children) {
      c.layers = new THREE.Layers();
      c.layers.set(MIRROR);
      c.layers.enable(GROUND);
    }
  }

  /** How far the probe sees, without starting it afresh. */
  setReach(reach) {
    if (!this.on) return;
    for (const c of this.cube.children) {
      c.far = reach;
      c.updateProjectionMatrix();
    }
  }

  /** pose: the player's car. hide: things that must not see themselves in the reflection. */
  render(pose, hide) {
    if (!this.on || !shared.tSky.value) return;
    const jump = Math.hypot(pose.x - this.next.x, pose.z - this.next.z) > 60;
    if (jump) this.filled = 0;
    if (this.filled >= 6 && ++this.tick % this.every) return;
    const { renderer, cube, rt } = this;
    this.next.set(pose.x, pose.y + 1.5, pose.z);
    const shown = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    // While the probe is being drawn everything in it reflects plain sky and skyline.
    const { uProbe, tProbe, uReflect } = shared;
    const mirror = uReflect.value;
    tProbe.value = shared.tSky.value;
    uProbe.value.w = 0;
    uReflect.value = 0;
    const faces = this.filled >= 6 ? 1 : 6;
    for (let i = 0; i < faces; i++) {
      cube.position.copy(this.next);
      cube.updateMatrixWorld(true);
      renderer.setRenderTarget(rt, this.face);
      renderer.clear();
      renderer.render(this.scene, cube.children[this.face]);
      this.face = (this.face + 1) % 6;
      this.filled++;
    }
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = auto;
    hide.forEach((o, i) => (o.visible = shown[i]));
    uReflect.value = mirror;
    tProbe.value = rt.texture;
    uProbe.value.set(this.next.x, this.next.y, this.next.z, 1);
  }

  /** The light has changed: draw all six faces again. */
  refresh() {
    this.filled = 0;
  }
}
