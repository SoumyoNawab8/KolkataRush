// Every tree, bush and tuft of grass along the route. Each one picks its own level of detail, every frame:
// the full model close by, a lighter one in the middle distance, and further out a picture of itself.

import * as THREE from 'three';
import { AROUND } from './instances.js';
import { weather } from './shading.js';

const CAP = [140, 320]; // most instances of one kind drawn in full and light
const FAR_CAP = 2600;
const GROUND_CAP = 2600;
const GRID = 4; // pictures per side of the atlas
const TILE = 256;

const hash = (i) => {
  const x = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

export class Forest {
  constructor(scene, leafy) {
    this.scene = scene;
    this.leafy = leafy; // material of a leaf texture, for the pictures
    this.kinds = [];
    this.byName = new Map();
    this.items = [];
    this.near = 45;
    this.mid = 100;
    this.far = 480;
    this.lawn = 40;
    this.density = 1;
  }

  /** full and light: parts [{ geometry, material }]. Ground kinds have no light version and vanish beyond the lawn distance. */
  define(name, full, light = null, { ground = false, cast = true } = {}) {
    const box = new THREE.Box3();
    for (const p of full) {
      p.geometry.computeBoundingBox();
      box.union(p.geometry.boundingBox);
    }
    const wide = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z);
    const kind = { name, full, light, ground, cast, height: box.max.y, wide, index: this.kinds.length, n: [0, 0] };
    this.kinds.push(kind);
    this.byName.set(name, kind);
  }

  has(name) {
    return this.byName.has(name);
  }

  add(name, matrix, s) {
    this.items.push({ kind: this.byName.get(name), m: matrix.elements.slice(), s });
  }

  build() {
    const list = this.items.sort((a, b) => a.s - b.s);
    this.count = list.length;
    this.s = Float32Array.from(list, (t) => t.s);
    this.m = new Float32Array(list.length * 16);
    list.forEach((t, i) => this.m.set(t.m, i * 16));
    this.kind = Uint8Array.from(list, (t) => t.kind.index);
    this.scale = Float32Array.from(list, (t) => Math.hypot(t.m[4], t.m[5], t.m[6]));
    this.luck = Float32Array.from(list, (_, i) => hash(i));
    this.items = null;
    const total = new Array(this.kinds.length).fill(0);
    for (const k of this.kind) total[k]++;
    for (const k of this.kinds) {
      const make = (parts, cap, shadow) => parts.map((p) => {
        const mesh = new THREE.InstancedMesh(p.geometry, p.material, Math.max(1, Math.min(cap, total[k.index])));
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.name = k.name;
        mesh.castShadow = shadow && k.cast;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.count = 0;
        this.scene.add(mesh);
        return mesh;
      });
      k.meshes = [make(k.full, k.ground ? GROUND_CAP : CAP[0], !k.ground), k.light ? make(k.light, CAP[1], true) : null];
      k.cap = [k.meshes[0][0].instanceMatrix.count, k.light ? k.meshes[1][0].instanceMatrix.count : 0];
    }
  }

  /** Photographs every kind of tree from the side, for the distance. */
  bake(renderer) {
    const pictured = this.kinds.filter((k) => !k.ground);
    const size = GRID * TILE;
    const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
    const stage = new THREE.Scene();
    const cam = new THREE.OrthographicCamera();
    const tone = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    const clear = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x2c3a18, 0);
    rt.scissorTest = true;
    const plain = new Map();
    const flat = (m) => {
      if (!plain.has(m)) plain.set(m, new THREE.MeshBasicMaterial({ map: m.map, vertexColors: true, alphaTest: m.alphaTest ? 0.4 : 0, side: m.side, color: m.color }));
      return plain.get(m);
    };
    pictured.forEach((k, i) => {
      k.tile = [(i % GRID) / GRID, Math.floor(i / GRID) / GRID];
      stage.clear();
      for (const p of k.full) stage.add(new THREE.Mesh(p.geometry, flat(p.material)));
      Object.assign(cam, { left: -k.wide, right: k.wide, top: k.height, bottom: 0, near: 0.1, far: 80 });
      cam.position.set(0, 0, 40);
      cam.updateProjectionMatrix();
      const pad = 2;
      rt.scissor.set(k.tile[0] * size, k.tile[1] * size, TILE, TILE);
      rt.viewport.set(k.tile[0] * size + pad, k.tile[1] * size + pad, TILE - pad * 2, TILE - pad * 2);
      rt.texture.generateMipmaps = i === pictured.length - 1;
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(stage, cam);
    });
    renderer.setRenderTarget(null);
    renderer.toneMapping = tone;
    renderer.setClearColor(clear, alpha);
    for (const m of plain.values()) m.dispose();

    // One quad for all of them, rounded by its normals.
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([-0.7, 0.1, 0.7, 0.7, 0.1, 0.7, 0.55, 0.65, 0.5, -0.55, 0.65, 0.5], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.tiles = new THREE.InstancedBufferAttribute(new Float32Array(FAR_CAP * 2), 2);
    this.tiles.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aTile', this.tiles);
    const mat = new THREE.MeshStandardMaterial({ map: rt.texture, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.9 });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aTile;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = aTile + ( uv * ${(1 - 6 / TILE).toFixed(5)} + ${(3 / TILE).toFixed(5)} ) / ${GRID}.0;`);
    };
    weather(mat, 'leaf', { still: true });
    this.pictures = new THREE.InstancedMesh(g, mat, FAR_CAP);
    this.pictures.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.pictures.name = 'far_trees';
    this.pictures.frustumCulled = false;
    this.pictures.count = 0;
    this.scene.add(this.pictures);
    return this.pictures;
  }

  setQuality(q) {
    [this.near, this.mid, this.lawn] = q.trees;
    this.far = q.drawNear;
    this.density = q.density;
    this.s0 = null;
  }

  /** Swaps the full trees for their light versions while a mirror is being drawn, and back. */
  light(on) {
    for (const k of this.kinds) {
      if (!k.light) {
        if (k.ground) for (const m of k.meshes[0]) m.visible = !on && m.count > 0;
        continue;
      }
      k.full.forEach((p, i) => (k.meshes[0][i].geometry = on && k.light[i] ? k.light[i].geometry : p.geometry));
    }
  }

  #from(s) {
    let lo = 0;
    let hi = this.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.s[mid] < s) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  update(camera, s, { on, back } = { on: true, back: true }) {
    const e = camera.matrixWorld.elements;
    const [cx, cz] = [e[12], e[14]];
    let [fx, fz] = [-e[8], -e[10]];
    const fl = Math.hypot(fx, fz) || 1;
    fx /= fl;
    fz /= fl;
    const { m, kinds, kind, scale, luck, density } = this;
    for (const k of kinds) k.n[0] = k.n[1] = 0;
    let far = 0;
    const fm = this.pictures.instanceMatrix.array;
    const ft = this.tiles.array;
    const end = this.#from(s + (on ? this.far : AROUND));
    for (let i = this.#from(s - (back ? this.far : AROUND)); i < end; i++) {
      const k = kinds[kind[i]];
      const o = i * 16;
      const dx = m[o + 12] - cx;
      const dz = m[o + 14] - cz;
      const ahead = dx * fx + dz * fz;
      const side = Math.abs(dx * fz - dz * fx);
      const d = Math.hypot(dx, dz);
      if (k.ground) {
        if (d > this.lawn || ahead < -3 || luck[i] > density) continue;
        const n = k.n[0];
        if (n >= k.cap[0]) continue;
        const a = k.meshes[0][0].instanceMatrix.array;
        // Shrinks away before it is dropped.
        const f = Math.min(1, (this.lawn - d) / (this.lawn * 0.25));
        for (let j = 0; j < 12; j++) a[n * 16 + j] = m[o + j] * f;
        for (let j = 12; j < 16; j++) a[n * 16 + j] = m[o + j];
        k.n[0]++;
        continue;
      }
      // Outside the picture and too far away to throw a shadow into it.
      const back = ahead < -6 || side > ahead * 1.5 + 26;
      if (luck[i] > density + 0.12 && d > 25) continue;
      const big = Math.min(1.15, Math.max(0.42, (k.height * scale[i]) / 9));
      let level = d < this.near * big ? 0 : d < this.mid * big && k.light ? 1 : 2;
      if (back) level = d < 16 ? Math.max(level, k.light ? 1 : 0) : 2;
      if (level === 0 && k.n[0] >= k.cap[0]) level = k.light ? 1 : 2;
      if (level === 1 && k.n[1] >= k.cap[1]) level = 2;
      if (level < 2) {
        const n = k.n[level]++;
        for (const mesh of k.meshes[level]) {
          const a = mesh.instanceMatrix.array;
          for (let j = 0; j < 16; j++) a[n * 16 + j] = m[o + j];
        }
        continue;
      }
      if (far >= FAR_CAP || (big < 0.5 && d > 170)) continue;
      // Turned to face the eye; every other one is mirrored.
      const w = k.wide * scale[i] * (luck[i] < density * 0.5 ? 1 : -1);
      const h = k.height * scale[i];
      const rx = -dz / d;
      const rz = dx / d;
      const p = far * 16;
      fm[p] = -rx * w; fm[p + 1] = 0; fm[p + 2] = -rz * w; fm[p + 3] = 0;
      fm[p + 4] = 0; fm[p + 5] = h; fm[p + 6] = 0; fm[p + 7] = 0;
      fm[p + 8] = -dx / d; fm[p + 9] = 0; fm[p + 10] = -dz / d; fm[p + 11] = 0;
      fm[p + 12] = m[o + 12]; fm[p + 13] = m[o + 13]; fm[p + 14] = m[o + 14]; fm[p + 15] = 1;
      ft[far * 2] = k.tile[0];
      ft[far * 2 + 1] = k.tile[1];
      far++;
    }
    const show = (mesh, n) => {
      mesh.count = n;
      mesh.visible = n > 0;
      if (!n) return;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, n * 16);
      mesh.instanceMatrix.needsUpdate = true;
    };
    for (const k of kinds) for (const l of [0, 1]) if (k.meshes[l]) for (const mesh of k.meshes[l]) show(mesh, k.n[l]);
    show(this.pictures, far);
    this.tiles.clearUpdateRanges();
    this.tiles.addUpdateRange(0, far * 2);
    this.tiles.needsUpdate = far > 0;
  }
}
