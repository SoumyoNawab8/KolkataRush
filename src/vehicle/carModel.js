// The player's car: a mid-engined coupe with clear-coat paint, working lights, steered and
// spinning wheels, and West Bengal number plates.

import * as THREE from 'three';
import { mergeGeometries } from 'three';
import { GeoBuilder } from '../world/geometry.js';
import { weather } from '../world/shading.js';
import { textPanel } from '../world/textures.js';
import { buildBody } from './bodywork.js';
import { detailPaint, rest, wheelParts } from './carDetail.js';
import { char, Panels } from './damage.js';

export const PAINTS = [
  { id: 'taxi', name: 'Taxi yellow', color: '#e3a800' },
  { id: 'red', name: 'Tram red', color: '#b3140f' },
  { id: 'blue', name: 'Kerb blue', color: '#0e4fb8' },
  { id: 'white', name: 'Marble white', color: '#e9ebec' },
  { id: 'green', name: 'Maidan green', color: '#0d5a3a' },
];

export const WHEEL = { radius: 0.345, front: 1.36, rear: -1.33, track: 0.86 };

const SPEC = {
  rear: -2.2,
  front: 2.26,
  inner: 0.64,
  width: [[-2.2, 0.8], [-2.12, 0.885], [-1.95, 0.95], [-1.4, 1.0], [-0.6, 0.93], [0.3, 0.915], [1.3, 0.995], [1.85, 0.92], [2.12, 0.8], [2.26, 0.66]],
  shoulder: [[-2.2, 0.8], [-2.1, 0.86], [-1.4, 0.89], [-0.5, 0.82], [0.4, 0.78], [1.3, 0.8], [1.8, 0.66], [2.12, 0.53], [2.26, 0.46]],
  centre: [[-2.2, 0.88], [-2.08, 0.955], [-1.5, 0.96], [-0.4, 0.92], [0.7, 0.88], [1.3, 0.84], [1.9, 0.68], [2.16, 0.55], [2.26, 0.47]],
  sill: [[-2.2, 0.44], [-1.9, 0.34], [-1.76, 0.3], [-0.8, 0.19], [1, 0.18], [2.1, 0.18], [2.26, 0.22]],
  wheels: [{ z: WHEEL.front, y: 0.35, arch: 0.39 }, { z: WHEEL.rear, y: 0.35, arch: 0.41 }],
  cabin: {
    from: -1.75,
    to: 1.02,
    roof: [[-1.75, 0.95], [-1.1, 1.1], [-0.55, 1.2], [-0.1, 1.225], [0.25, 1.17], [0.7, 0.98], [1.02, 0.84]],
    belt: [[-1.75, 0.66], [-0.9, 0.78], [0, 0.8], [0.6, 0.75], [1.02, 0.66]],
    top: [[-1.75, 0.54], [-0.6, 0.55], [0.1, 0.57], [0.6, 0.6], [1.02, 0.62]],
    glassSide: (z) => (z > -0.78 && z < -0.2) || (z > -0.12 && z < 0.6),
    glassTop: (z) => z > 0.2 || (z < -0.62 && z > -1.5),
  },
};

/** Puts the triangles in front of the windscreen first, and returns how many vertices they use. */
function noseFirst(g) {
  const flat = g.index ? g.toNonIndexed() : g;
  const { position } = flat.attributes;
  const nose = [];
  const rest = [];
  for (let i = 0; i < position.count; i += 3) (Math.min(position.getZ(i), position.getZ(i + 1), position.getZ(i + 2)) > 0.93 ? nose : rest).push(i, i + 1, i + 2);
  const order = [...nose, ...rest];
  for (const a of Object.values(flat.attributes)) {
    const src = a.array.slice();
    const n = a.itemSize;
    order.forEach((from, to) => {
      for (let c = 0; c < n; c++) a.array[to * n + c] = src[from * n + c];
    });
  }
  return { geometry: flat, nose: nose.length };
}

export class CarModel {
  constructor(scene, tex, mats) {
    this.root = new THREE.Group(); // follows the road surface
    this.body = new THREE.Group(); // leans on its suspension
    this.root.add(this.body);
    scene.add(this.root);

    const paint = (this.paint = new THREE.MeshPhysicalMaterial({ color: PAINTS[0].color, metalness: 0.38, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25 }));
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x07090d, metalness: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.4 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.72, metalness: 0.2, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
    // Lamps that shine through the paint shader: their colours are written by setLights and update.
    this.head = { L: { color: new THREE.Color() }, R: { color: new THREE.Color() } };
    this.turn = { L: new THREE.Color(), R: new THREE.Color() };
    detailPaint(paint, { headL: this.head.L.color, headR: this.head.R.color, turnL: this.turn.L, turnR: this.turn.R });
    for (const m of [paint, glass]) weather(m, 'gloss');
    this.shiny = [paint, glass];

    const add = (g, m, cast = true, parent = this.body) => {
      const x = new THREE.Mesh(g, m);
      x.castShadow = cast;
      x.receiveShadow = true;
      parent.add(x);
      return x;
    };

    const parts = buildBody(SPEC);
    const merge = (list) => mergeGeometries(list.map((g) => { for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); return g; }), false);

    // Mirrors can be knocked off.
    const mirror = (s) => {
      const b = new GeoBuilder();
      b.put(new THREE.SphereGeometry(0.1, 12, 8), '#fff', s * 0.98, 0.93, 0.5, 0, 0, 0, 1.15, 0.72, 0.8);
      b.box(0.22, 0.028, 0.06, '#fff', s * 0.88, 0.86, 0.5, 0, 0, s * 0.65);
      const g = b.build();
      g.deleteAttribute('color');
      const m = add(rest(g, true), paint);
      add(new THREE.CircleGeometry(0.088, 20).scale(1.12, 0.68, 1).rotateY(Math.PI).translate(s * 0.98, 0.93, 0.438), this.mirrorGlass, false, m);
      return m;
    };
    this.mirrorGlass = new THREE.MeshStandardMaterial({ color: 0xaeb8c0, metalness: 1, roughness: 0.04 });
    weather(this.mirrorGlass, 'gloss');
    this.loose = { mirrorL: mirror(1), mirrorR: mirror(-1) };
    const extra = new GeoBuilder();
    // Duck-tail lip along the edge of the engine deck.
    extra.box(1.36, 0.03, 0.16, '#fff', 0, 0.955, -2.1, 0.3, 0, 0);
    const extraGeo = extra.build();
    extraGeo.deleteAttribute('color');
    // The bonnet stays in view from the driver's seat; the rest of the shell gives way to the cockpit.
    this.shell = [];
    const split = (geometry, material) => {
      const { geometry: g, nose } = noseFirst(geometry);
      const m = add(g, material);
      this.shell.push({ m, nose });
      return m;
    };
    const flat = (list) => merge(list.map((g) => (g.index ? g.toNonIndexed() : g)));
    const skin = split(flat([...parts.paint, extraGeo]), paint);
    rest(skin.geometry);
    const panes = split(flat(parts.glass), glass);

    // Black trim: splitter, grille, intakes, diffuser, tail panel.
    const trim = new GeoBuilder();
    const K = '#fff';
    trim.box(1.34, 0.035, 0.3, K, 0, 0.18, 2.12);
    const stadium = (half, radius) => {
      const sh = new THREE.Shape();
      sh.absarc(-half, 0, radius, Math.PI / 2, -Math.PI / 2, false);
      sh.absarc(half, 0, radius, -Math.PI / 2, Math.PI / 2, false);
      return new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false, curveSegments: 16 });
    };
    trim.put(stadium(0.44, 0.08), K, 0, 0.34, 2.24);
    for (const s of [-1, 1]) {
      trim.box(0.06, 0.09, 1.7, K, s * 0.9, 0.2, 0.02);
      for (let i = 0; i < 4; i++) trim.box(0.24, 0.02, 0.035, K, s * 0.42, 0.846 - i * 0.008, 1.24 + i * 0.075, 0.32, 0, 0);
    }
    // Tail panel with rounded ends, diffuser between the rear tyres, and a carbon wing on pylons.
    trim.put(stadium(0.64, 0.105), K, 0, 0.725, -2.225);
    trim.box(1.12, 0.17, 0.3, K, 0, 0.36, -2.08);
    for (let i = -2; i <= 2; i++) trim.box(0.022, 0.15, 0.36, K, i * 0.235, 0.28, -2.1);
    const foil = new THREE.Shape();
    foil.moveTo(0.17, 0.004);
    foil.quadraticCurveTo(0.1, 0.05, -0.17, 0.055);
    foil.lineTo(-0.17, 0.045);
    foil.quadraticCurveTo(0.08, 0.0, 0.17, 0.004);
    const wing = new GeoBuilder();
    wing.put(new THREE.ExtrudeGeometry(foil, { depth: 1.62, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.81).rotateY(-Math.PI / 2), K, 0, 1.13, -2.02);
    for (const s of [-1, 1]) {
      wing.box(0.016, 0.13, 0.36, K, s * 0.815, 1.135, -2.03);
      wing.box(0.025, 0.24, 0.12, K, s * 0.42, 1.04, -1.96, -0.25, 0, 0);
    }
    for (let i = 0; i < 5; i++) trim.box(0.9 - i * 0.05, 0.015, 0.05, K, 0, 1.13 - i * 0.04, -0.98 - i * 0.12, 0.3, 0, 0);
    const trimGeo = trim.build();
    trimGeo.deleteAttribute('color');
    const under = split(flat([...parts.dark, trimGeo]), dark);
    const wingGeo = wing.build();
    wingGeo.deleteAttribute('color');
    this.loose.wing = add(wingGeo, dark);
    for (const m of [skin, this.loose.mirrorL, this.loose.mirrorR]) m.userData.scuff = true;
    this.panels = new Panels([skin, panes, under, ...Object.values(this.loose)]);

    // Finds the bodywork from above, so that small parts sit on it.
    const ray = new THREE.Raycaster();
    const onto = (x, z) => {
      ray.set(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
      return ray.intersectObjects([skin, panes], false)[0]?.point.y ?? 0.8;
    };
    const bits = new GeoBuilder();
    // Wipers parked at the foot of the windscreen, shark-fin aerial, washer jets.
    for (const [x0, x1, z0, z1] of [[0.42, -0.12, 0.9, 0.74], [-0.14, -0.56, 0.93, 0.72]]) {
      const n = 6;
      for (let i = 0; i < n; i++) {
        const at = (k) => [x0 + (x1 - x0) * k, onto(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k) + 0.014, z0 + (z1 - z0) * k];
        bits.bar(at(i / n), at((i + 1) / n), 0.0075, '#0d0e10', 5);
      }
      bits.cyl(0.018, 0.022, 0.03, '#0d0e10', x0, onto(x0, z0) + 0.01, z0, 10);
    }
    const fin = new THREE.Shape();
    fin.moveTo(-0.1, 0);
    fin.lineTo(0.09, 0);
    fin.quadraticCurveTo(-0.02, 0.035, -0.08, 0.07);
    fin.closePath();
    bits.put(new THREE.ExtrudeGeometry(fin, { depth: 0.014, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.01, bevelSegments: 2 }).translate(0, 0, -0.007).rotateY(-Math.PI / 2), '#101113', 0, onto(0, -0.52) - 0.004, -0.52);
    for (const x of [-0.24, 0.24]) bits.box(0.03, 0.012, 0.022, '#0d0e10', x, onto(x, 1.02) + 0.004, 1.02);
    // Slats and badge in the mouth, tow eye below it.
    for (let i = 0; i < 4; i++) bits.box(1.0 - Math.abs(i - 1.5) * 0.05, 0.007, 0.02, '#4a4e53', 0, 0.295 + i * 0.03, 2.272);
    bits.put(new THREE.TorusGeometry(0.024, 0.007, 8, 18), '#c4170c', -0.43, 0.25, 2.29);
    // Louvres in the intakes behind the doors.
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) bits.box(0.012, 0.012, 0.13, '#26282b', s * 0.94, 0.505 + i * 0.05, -0.80, 0, 0, s * 0.5);
    add(bits.build(), mats.paint);
    const badge = textPanel(128, 128, { items: [] }).image.getContext('2d');
    badge.fillStyle = '#c9ccd0';
    badge.beginPath();
    badge.arc(64, 64, 62, 0, 7);
    badge.fill();
    badge.fillStyle = '#152a66';
    badge.beginPath();
    badge.arc(64, 64, 54, 0, 7);
    badge.fill();
    badge.fillStyle = '#f2d24a';
    badge.font = '700 74px "Nirmala UI", "Noto Sans Bengali", "Bangla Sangam MN", sans-serif';
    badge.textAlign = 'center';
    badge.textBaseline = 'middle';
    badge.fillText('ক', 64, 70);
    const badgeMap = new THREE.CanvasTexture(badge.canvas);
    badgeMap.colorSpace = THREE.SRGBColorSpace;
    const emblem = add(new THREE.CircleGeometry(0.043, 24), new THREE.MeshStandardMaterial({ map: badgeMap, roughness: 0.25, metalness: 0.4, transparent: true }), false);
    emblem.position.set(0, onto(0, 2.06) + 0.006, 2.06);
    emblem.rotation.x = -Math.PI / 2 + 0.55;

    const chrome = new GeoBuilder();
    for (const s of [-1, 1]) {
      for (const x of [0.285, 0.395]) {
        chrome.add(new THREE.CylinderGeometry(0.05, 0.046, 0.2, 24, 1, true).rotateX(-Math.PI / 2).translate(s * x, 0.4, -2.25), '#b9bdc1');
        chrome.add(new THREE.TorusGeometry(0.048, 0.005, 8, 24).translate(s * x, 0.4, -2.35), '#d5d8db');
        chrome.add(new THREE.CircleGeometry(0.045, 20).rotateY(Math.PI).translate(s * x, 0.4, -2.2), '#0a0a0b');
      }
    }
    const exhaust = add(chrome.build(), mats.metal);
    exhaust.material = mats.metal.clone();
    exhaust.material.side = THREE.DoubleSide;

    // Lights.
    // One material per lamp, so that each can fail on its own.
    const lamp = (build, color) => {
      const b = new GeoBuilder();
      build(b);
      const g = b.build();
      g.deleteAttribute('color');
      const m = new THREE.MeshBasicMaterial({ color });
      add(g, m, false).receiveShadow = false;
      return m;
    };
    this.tail = {};
    this.blinkers = {};
    for (const [k, s] of [['L', 1], ['R', -1]]) {
      this.blinkers[k] = lamp((b) => {
        b.box(0.3, 0.02, 0.02, '#fff', s * 0.53, 0.638, -2.236);
      }, 0x5a2a00);
      this.tail[k] = lamp((tailGeo) => {
      for (const x of [0.43, 0.63]) {
        tailGeo.add(new THREE.TorusGeometry(0.066, 0.013, 8, 28).translate(s * x, 0.725, -2.235), '#fff');
        tailGeo.add(new THREE.CircleGeometry(0.03, 18).rotateY(Math.PI).translate(s * x, 0.725, -2.236), '#fff');
      }
      }, 0xff1408);
    }
    this.tail.mid = lamp((b) => b.box(0.5, 0.014, 0.02, '#fff', 0, 0.8, -2.23), 0xff1408);

    const plate = textPanel(256, 64, { bg: '#f4f4ef', border: '#22252a', items: [{ text: 'WB 02 KR 2026', size: 40, y: 0.55, color: '#15181d', max: 0.86 }] });
    const plateMat = new THREE.MeshStandardMaterial({ map: plate, roughness: 0.5 });
    const rp = add(new THREE.PlaneGeometry(0.5, 0.125), plateMat, false);
    rp.position.set(0, 0.555, -2.215);
    rp.rotation.y = Math.PI;
    add(new THREE.PlaneGeometry(0.46, 0.115), plateMat, false).position.set(0, 0.235, 2.285);

    // Wheels.
    const alloy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.9 });
    weather(alloy, 'gloss');
    const wg = (this.wheelParts = wheelParts(WHEEL.radius, alloy));
    const caliper = new THREE.MeshPhysicalMaterial({ color: 0xc4170c, roughness: 0.4, clearcoat: 0.6 });
    this.wheels = [];
    for (const [x, z, front] of [[WHEEL.track - 0.02, WHEEL.front, true], [0.02 - WHEEL.track, WHEEL.front, true], [WHEEL.track, WHEEL.rear, false], [-WHEEL.track, WHEEL.rear, false]]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, WHEEL.radius, z);
      const spin = new THREE.Group();
      pivot.add(spin);
      if (x < 0) pivot.scale.x = -1;
      for (const [g, m, cast] of wg.turning) add(g, m, cast, spin);
      const cal = add(wg.caliper, caliper, false, pivot);
      cal.rotation.x = front ? Math.PI : 0;
      this.root.add(pivot);
      this.wheels.push({ pivot, spin, front, x, z });
    }

    // Contact shadow: grounds the car on every quality level.
    this.contact = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 5.3).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: tex.softDisc, color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
    );
    this.contact.position.y = 0.03;
    this.contact.renderOrder = 1;
    this.root.add(this.contact);

    // Night: pool of headlight on the road (cheap decal) and red spill behind the car.
    const pool = (w, h, color, z, op) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: tex.glow, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
      );
      m.position.set(0, 0.05, z);
      m.renderOrder = 2;
      this.root.add(m);
      return m;
    };
    this.beam = pool(11, 30, 0xfff0d0, 14, 0.5);
    this.tailSpill = pool(5, 5, 0xff1a08, -3.6, 0.4);

    // Lens glow sprites.
    const flare = (x, y, z, color, size) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      s.position.set(x, y, z);
      s.scale.setScalar(size);
      this.body.add(s);
      return s;
    };
    this.tailFlares = [flare(0.53, 0.725, -2.34, 0xff2010, 1), flare(-0.53, 0.725, -2.34, 0xff2010, 1)];
    this.blinkFlares = { L: [flare(0.57, 0.52, 2.24, 0xff8a10, 0.6), flare(0.53, 0.64, -2.34, 0xff8a10, 0.6)], R: [flare(-0.57, 0.52, 2.24, 0xff8a10, 0.6), flare(-0.53, 0.64, -2.34, 0xff8a10, 0.6)] };
    this.ok = { headL: true, headR: true, tailL: true, tailR: true };

    this.night = 0;
  }

  setPaint(id) {
    this.paint.color.set((PAINTS.find((p) => p.id === id) || PAINTS[0]).color);
  }

  /** on: headlamps lit. dark: how dark it is outside, 0..1, which sets how much of the beams one sees. */
  setLights(on, dark) {
    this.lit = [on, dark];
    // What is left of the beam once a lamp is smashed.
    const { headL, headR } = this.ok;
    const left = (headL ? 0.5 : 0) + (headR ? 0.5 : 0);
    this.beamLeft = left;
    this.night = on ? 0.25 + 0.75 * dark : 0;
    this.beam.position.x = headL === headR ? 0 : headL ? 0.56 : -0.56;
    this.beam.visible = on && left > 0;
    this.beam.material.opacity = 0.16 * dark * left;
    for (const k of ['L', 'R']) this.head[k].color.setScalar(!this.ok[`head${k}`] ? 0.03 : on ? 5 : 1.1);
  }

  /** From the driver's seat only the bonnet and the mirrors of the outer shell are drawn. */
  setInside(on) {
    if (this.inside === on) return;
    this.inside = on;
    for (const { m, nose } of this.shell) m.geometry.setDrawRange(0, on ? nose : Infinity);
  }

  /** Lamps follow the state of the car; call after every blow and after a repair. */
  setDamage(d) {
    this.ok = { headL: d.headL, headR: d.headR, tailL: d.tailL, tailR: d.tailR, tailmid: !d.burnt };
    if (this.lit) this.setLights(...this.lit);
    this.tailFlares[0].visible = d.tailL;
    this.tailFlares[1].visible = d.tailR;
  }

  /** Takes a wing or mirror off the car and returns it as a free piece in world space, or null if it is gone already. */
  detach(name) {
    const part = this.loose[name];
    if (!part.visible) return null;
    part.visible = false;
    const g = part.geometry.clone();
    g.computeBoundingBox();
    const mid = g.boundingBox.getCenter(new THREE.Vector3());
    const half = g.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    g.translate(-mid.x, -mid.y, -mid.z);
    const mesh = new THREE.Mesh(g, part.material);
    mesh.castShadow = mesh.receiveShadow = true;
    this.body.updateWorldMatrix(true, false);
    mesh.position.copy(mid).applyMatrix4(this.body.matrixWorld);
    this.body.getWorldQuaternion(mesh.quaternion);
    this.root.parent.add(mesh);
    return { mesh, half: half.toArray() };
  }

  /** Fire has had it: black all over, one front wheel gone. */
  burn() {
    this.burnt = true;
    this.paint.color.set('#0d0c0b');
    char(this.paint, true);
    this.wheels[0].pivot.visible = false;
    for (const [x, y, z] of [[0.5, 0.8, 1.9], [-0.6, 0.7, 1.2], [0.7, 0.8, -0.3], [-0.5, 0.9, -1.6], [0.3, 1.1, -0.6]]) this.panels.dent(x, y, z, 0.75);
  }

  repair() {
    if (this.burnt) char(this.paint, false);
    this.burnt = false;
    this.wheels[0].pivot.visible = true;
    for (const m of Object.values(this.loose)) m.visible = true;
    this.panels.restore();
  }

  setQuality(q) {
    for (const m of this.shiny) {
      m.clearcoat = q.clearcoat ? (this.burnt && m === this.paint ? 0.02 : 1) : 0;
      m.needsUpdate = true;
    }
  }

  /** What each camera should see: 'full', 'hood' (no wing or roof in the way) or 'none'. */
  setVisible(v) {
    this.root.visible = v;
  }

  /** state is an interpolated snapshot of the physics. */
  update(state, dt, blink = 0) {
    const { root, body } = this;
    root.position.set(state.x, state.y + (state.lift || 0), state.z);
    root.rotation.set(0, 0, 0);
    root.rotateY(state.heading);
    root.rotateX(-Math.atan(state.slope) + (state.tumble || 0));
    if (state.lean) root.rotateZ(state.lean);
    this.contact.visible = !(state.lift > 0.02);
    body.rotation.set(state.pitch, 0, state.roll);
    body.position.y = state.heave;
    for (const w of this.wheels) {
      w.pivot.rotation.y = w.front ? state.steerAngle : 0;
      const locked = !w.front && state.handbrake;
      w.spin.rotation.x += locked ? 0 : (state.vf / WHEEL.radius) * dt;
      // Suspension: the body moves, the wheel stays planted.
      w.pivot.position.y = WHEEL.radius;
    }
    const b = state.braking ? 1 : 0;
    const base = this.night ? 1.5 : 0.5;
    for (const k of ['L', 'R', 'mid']) {
      if (this.ok[`tail${k}`] === false) this.tail[k].color.setRGB(0.05, 0.004, 0.003);
      else this.tail[k].color.setRGB(base + b * 2.4, 0.03 + b * 0.12, 0.02 + b * 0.06);
    }
    for (const [k, side] of [['L', -1], ['R', 1]]) {
      const lit = blink === side || blink === 2;
      this.blinkers[k].color.setRGB(lit ? 5 : 0.28, lit ? 1.9 : 0.1, lit ? 0.1 : 0);
      this.turn[k].copy(this.blinkers[k].color);
      for (const f of this.blinkFlares[k]) f.material.opacity = lit ? 0.75 : 0;
    }
    const glow = this.night * 0.35 + b * (0.4 + this.night * 0.1);
    for (const f of this.tailFlares) {
      f.material.opacity = glow;
      f.scale.setScalar(0.7 + b * 0.35);
    }
    this.tailSpill.visible = this.night > 0;
    this.tailSpill.material.opacity = 0.12 + b * 0.2;
  }
}
