// Renderer, quality tiers, post-processing and adaptive resolution.

import * as THREE from 'three';
import { Post } from './post.js';
import { Reflection, StreetProbe } from './reflection.js';
import { installShading, shared } from '../world/shading.js';
import { installLamps } from '../world/lampLight.js';

export const QUALITY = {
  ultra: {
    label: 'Ultra', pixelRatio: 2, shadow: 4096, shadowReach: 120, density: 1, drawNear: 900, drawFar: 1700, trees: [110, 260, 60], crowd: [60, 320, 1], sky: 1024,
    street: { count: 8, size: 1024, soft: 2.6 }, normalMaps: true, clearcoat: true, traffic: [18, 13], particles: 1,
    post: { samples: 4, ao: 18, fog: 28, blur: 16 }, mirror: { scale: 0.75, reach: 700, every: 1 }, probe: { size: 512, reach: 420, every: 1 },
  },
  high: {
    label: 'High', pixelRatio: 2, shadow: 2048, shadowReach: 85, density: 1, drawNear: 760, drawFar: 1700, trees: [70, 170, 60], crowd: [34, 220, 1], sky: 1024,
    street: { count: 8, size: 1024, soft: 2.6 }, normalMaps: true, clearcoat: true, traffic: [18, 13], particles: 1,
    post: { samples: 4, ao: 12, fog: 18, blur: 10 }, mirror: { scale: 0.5, reach: 420, every: 1 }, probe: { size: 256, reach: 420, every: 1 },
  },
  medium: {
    label: 'Medium', pixelRatio: 1.25, shadow: 1024, shadowReach: 60, density: 0.7, drawNear: 480, drawFar: 1200, trees: [30, 80, 38], crowd: [16, 140, 0.8], sky: 768,
    street: { count: 8, size: 512, soft: 1.5 }, normalMaps: true, clearcoat: true, traffic: [17, 10], particles: 0.6,
    post: { samples: 2, ao: 7, fog: 9, blur: 7 }, mirror: { scale: 0.28, reach: 200, every: 2 }, probe: { size: 128, reach: 170, every: 3 },
  },
  low: {
    label: 'Low', pixelRatio: 1, shadow: 0, shadowReach: 50, density: 0.42, drawNear: 340, drawFar: 850, trees: [10, 45, 14], crowd: [0, 80, 0.45], sky: 512,
    street: { count: 0, size: 64, soft: 1 }, normalMaps: false, clearcoat: false, traffic: [14, 6], particles: 0.25,
    post: null, mirror: { scale: 0, reach: 0, every: 1 }, probe: { size: 0 },
  },
};
/**
 * A phone's screen packs two or three pixels into each point and is held close to the eye: there a picture drawn small
 * is seen as blocks and stairs. So phones draw finely and with smoothed edges, and save on what is hard to make out at that size.
 */
const TOUCH = matchMedia('(pointer: coarse)').matches;
if (TOUCH) {
  Object.assign(QUALITY.medium, { pixelRatio: 2, drawNear: 420, drawFar: 1100, trees: [24, 70, 32], post: { samples: 2, ao: 6, fog: 7, blur: 6 }, mirror: { scale: 0.24, reach: 160, every: 2 } });
  Object.assign(QUALITY.low, { pixelRatio: 1.75 });
}
const LEAST = TOUCH ? 0.72 : 0.6; // the smallest the picture may get, as a part of its full size
const ORDER = ['low', 'medium', 'high', 'ultra'];

/**
 * What a tier gives up, one step after another, on a machine that cannot hold sixty frames a second with all of it.
 * The reflections go first: each is the whole street drawn once more, and in motion nobody counts how often they change.
 */
const FINE = [
  () => ({ turns: true }),
  (q) => ({ mirror: { ...q.mirror, scale: 0.4, reach: 240 }, probe: { ...q.probe, reach: 200 } }),
  (q) => ({
    shadow: 2048, shadowReach: 85, drawNear: 620, trees: [45, 120, 45], crowd: [24, 180, 1],
    post: { ...q.post, samples: 2 }, mirror: { ...q.mirror, scale: 0.3, reach: 200 }, probe: { ...q.probe, reach: 170 },
  }),
  () => ({ shadow: 1024, shadowReach: 60, drawNear: 480, drawFar: 1200, trees: [30, 80, 38], crowd: [16, 140, 1] }),
];
/** For a chip that has run hot in the middle of a race and is still too slow with a soft picture: what costs the same however soft it is. */
const HOT = (q) => ({
  shadowReach: 42, drawNear: 360, drawFar: 900, trees: [16, 54, 22], crowd: [6, 100, 0.8],
  post: { ...q.post, samples: 0 }, mirror: { ...q.mirror, scale: 0.22, reach: 100 }, probe: { ...q.probe, reach: 100 },
});
const EASE = {
  ultra: [...FINE, HOT],
  high: [...FINE, HOT],
  medium: [
    (q) => ({ turns: true, drawNear: 400, drawFar: 1000, trees: [20, 60, 26], crowd: [8, 110, 0.8], mirror: { ...q.mirror, reach: 130 } }),
    (q) => ({ drawNear: 340, drawFar: 850, trees: [12, 48, 18], crowd: [4, 90, 0.8], shadowReach: 45, post: { ...q.post, samples: TOUCH ? 2 : 0 }, mirror: { ...q.mirror, reach: 80 }, probe: { ...q.probe, reach: 110 } }),
  ],
  low: [],
};
/**
 * The hill road is lighter to draw than the city, which leaves Low room for a soft sun shadow and, in the wet, for a
 * small mirror in the road. A machine that cannot keep up gives them back first. To be called before the view is made.
 */
export function hillTiers() {
  Object.assign(QUALITY.low, { shadow: 1024, shadowReach: 38, mirror: { scale: 0.25, reach: 90, every: 2, wet: true } });
  EASE.low = [(q) => ({ mirror: { ...q.mirror, reach: 0 } }), () => ({ still: true })];
}
/** The steps that may be taken at any time; HOT is kept for when nothing else has helped. */
const usualSteps = (name) => EASE[name].length - (EASE[name].at(-1) === HOT ? 1 : 0);
const eased = (name, steps) => EASE[name].slice(0, steps).reduce((o, step) => ({ ...o, ...step(o) }), QUALITY[name]);

const TRIMMED = 10.5; // more than this in the menu for a trimmed Medium, and it will not hold sixty frames a second on the road
const BUDGET = 12.6; // milliseconds of graphics time per frame that leave room for sixty frames a second
const part = (a, k) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * k)];
const median = (a) => part(a, 0.5);

/** No graphics chip at all, only the processor pretending to be one. */
function softwareGpu(gl) {
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  return /SwiftShader|llvmpipe|Basic Render/i.test(name);
}

/** Where to begin on a machine that has not been measured yet. */
export function detectQuality(gl) {
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory; // Safari does not tell, and gives fewer cores than there are
  if (softwareGpu(gl) || (cores < 3 && !(TOUCH && !mem))) return 'low';
  return TOUCH && mem && (cores < 6 || mem < 4) ? 'low' : 'medium';
}

export class View {
  /** plain: the picture goes straight to the screen, so the screen itself has to smooth the edges. */
  constructor(canvas, plain = false) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: plain || TOUCH, powerPreference: 'high-performance', stencil: false }));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap; // soft, percentage-closer filtering since r18x
    installShading();
    installLamps();
    this.scene = new THREE.Scene();
    this.mirror = new Reflection(r, this.scene);
    this.probe = new StreetProbe(r, this.scene);
    this.hidden = []; // left out of the street probe: the player's own car
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.25, 6000);
    this.scale = 1; // adaptive resolution multiplier
    this.speed = 0;
    this.frames = [];
    this.costs = []; // graphics time of recent frames, in milliseconds
    this.gl = r.getContext();
    this.timer = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.asked = [];
    this.slow = 0;
    this.calm = 0;
    this.tick = 0;
    this.frame = 0;
    this.onTier = null;
    this.busy = false; // a race is on: the tier has to stay
    this.wish = null; // the tier Auto will change to after the race
    this.glass = null; // what the driver's mirrors are drawn into
    this.built = new Set(); // tiers whose shaders are there
    this.preparing = null; // the shaders of a new tier are being built: nothing can be drawn until then
    addEventListener('resize', () => this.resize());
    addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
  }

  /** choice: 'auto' or a key of QUALITY */
  setQuality(choice) {
    this.wish = null;
    this.auto = choice === 'auto';
    this.scale = 1;
    this.slow = 0; // what the last tier cost says nothing about this one
    this.frames.length = this.costs.length = 0;
    this.#tier(this.auto ? this.measured?.tier || detectQuality(this.gl) : choice);
    if (this.auto && this.measured) {
      this.scale = this.measured.scale;
      if (this.measured.ease) this.#easeTo(this.measured.ease);
      else this.resize();
    }
  }

  /** Draws everything there is once, seen or not, so that no shader or model has to be prepared during the race. */
  warm(extra = this.extra || []) {
    this.extra = extra;
    const seen = [];
    this.scene.traverse((o) => {
      if (!o.isMesh && !o.isPoints && !o.isSprite) return;
      seen.push([o, o.frustumCulled]);
      o.frustumCulled = false;
    });
    // Far stretches of the road are hidden: one mesh of each kind found there is enough.
    const kinds = new Set();
    const kind = (o) => [].concat(o.material).map((m) => m.uuid).join() + !!o.isInstancedMesh + !!o.instanceColor + Object.keys(o.geometry.attributes).join() + o.receiveShadow;
    const hidden = seen.map(([o]) => o).filter((o) => o.geometry && !o.visible && !extra.includes(o));
    seen.forEach(([o]) => o.geometry && o.visible && kinds.add(kind(o)));
    const samples = hidden.filter((o) => !kinds.has(kind(o)) && kinds.add(kind(o)));
    const shown = extra.map((o) => o.visible);
    extra.concat(samples).forEach((o) => (o.visible = true));
    this.render();
    seen.forEach(([o, c]) => (o.frustumCulled = c));
    samples.forEach((o) => (o.visible = false));
    extra.forEach((o, i) => (o.visible = shown[i]));
  }

  /**
   * Times a few real frames and picks the tier this machine can hold at sixty frames a second.
   * The limits below are for frames drawn at Medium, so a tier chosen by hand must not be timed.
   */
  async measure() {
    if (!this.auto || this.measured || this.tier !== 'medium' || this.measuring) return;
    this.measuring = true;
    await this.preparing;
    const cost = await this.#time(4, 900, 3200);
    if (!this.auto) return void (this.measuring = false); // somebody picked a tier meanwhile
    const tier = cost > (TOUCH ? 38 : 30) ? 'low' : cost > 13.5 || TOUCH ? 'medium' : cost > 3 ? 'high' : 'ultra';
    // High is within reach of a modest chip as long as it starts without the extras, and so is Medium on a large screen.
    const ease = (tier === 'high' && cost > 5.2) || (tier === 'medium' && cost > 15) ? usualSteps(tier) : 0;
    const scale = tier === 'medium' && cost > BUDGET ? Math.max(LEAST + 0.02, Math.sqrt(BUDGET / cost)) : ease ? 0.8 : 1;
    this.measured = { tier, scale, cost, ease };
    // A machine that starts with everything trimmed may need a lighter tier before long: those are built now, so that
    // changing to one during a race takes a blink.
    if (ease) {
      for (const lower of ORDER.slice(0, ORDER.indexOf(tier))) {
        if (!this.auto) break;
        this.#tier(lower);
        await this.preparing;
      }
    }
    if (this.auto) this.setQuality('auto');
    await this.preparing;
    // On some chips the size of the picture is not what costs the time. If the trimmed Medium is still too much, the
    // race starts on Low rather than changing to it halfway.
    if (ease && tier === 'medium' && this.auto) {
      this.measured.trimmed = await this.#time(6, 300, 1500);
      if (this.auto && this.measured.trimmed > TRIMMED) {
        Object.assign(this.measured, { tier: 'low', scale: 1, ease: 0 });
        this.setQuality('auto');
        await this.preparing;
      }
    }
    this.measuring = false;
  }

  /** Milliseconds of graphics time for a frame, from the best of several rounds of n frames. */
  async #time(n, least, most) {
    const { gl } = this;
    const px = new Uint8Array(4);
    const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // A graphics chip that was idling runs at a fraction of its speed and takes up to a second or two to wake up, so
    // frames are drawn in rounds until they stop getting faster, and the best round counts.
    let cost = Infinity;
    let since = 0;
    const began = performance.now();
    for (let round = 0; since < 5 && performance.now() - began < most; round++) {
      wait();
      await new Promise((r) => setTimeout(r, 0)); // timers can only be read in a new task
      this.#collect();
      this.costs.length = 0;
      const t = performance.now();
      for (let i = 0; i < n; i++) this.render();
      wait();
      const whole = (performance.now() - t) / n;
      for (let i = 0; i < 10 && this.asked.length; i++) {
        await new Promise((r) => setTimeout(r, 4));
        this.#collect();
      }
      if (!round) continue; // still preparing things, and timers from another tier may have come in
      // Without a timer the whole frame is all there is to go by; about a third of it is the processor's.
      const now = this.costs.length > 2 ? median(this.costs) : whole * 0.65;
      since = now < cost * 0.94 || performance.now() - began < least ? 0 : since + 1;
      cost = Math.min(cost, now);
    }
    return cost;
  }

  /** Reads the timers of frames the graphics chip has finished with. */
  #collect() {
    const { gl, timer } = this;
    if (!timer) return;
    const broken = gl.getParameter(timer.GPU_DISJOINT_EXT);
    while (this.asked.length && gl.getQueryParameter(this.asked[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = this.asked.shift();
      if (!broken) this.costs.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(q);
    }
    if (this.costs.length > 90) this.costs.splice(0, 45);
  }

  #tier(name) {
    this.tier = name;
    this.q = QUALITY[name];
    this.ease = 0;
    this.most = usualSteps(name);
    this.idle = 0;
    this.relaxed = false;
    this.post?.dispose();
    this.post = this.q.post ? new Post(this.renderer, this.scene, this.camera, this.q.post) : null;
    this.mirror.configure(this.q.mirror);
    this.probe.configure(this.q.probe);
    if (this.time) this.setTime(this.time);
    this.resize();
    this.onTier?.(this.q, name);
    this.#prepare();
  }

  /** Builds the shaders of things that are not seen yet. Resolves when they can be shown without a stop. */
  ready(things) {
    if (!things.length) return Promise.resolve();
    const r = this.renderer;
    const built = [];
    for (const target of this.post ? [this.post.sceneRT] : [null, this.glass]) {
      r.setRenderTarget(target);
      for (const o of things) built.push(r.compileAsync(o, this.camera, this.scene));
    }
    r.setRenderTarget(null);
    return Promise.race([Promise.all(built), new Promise((done) => setTimeout(done, 6000))]);
  }

  /** Builds the shaders of the new tier beside the game. Built while drawing, they would stop everything for seconds. */
  #prepare() {
    if (!this.last) return; // still loading, and warm() is to come
    if (this.built.has(this.tier)) {
      // Everything is there from before: the next frame only has to pick it up again.
      this.preparing = null;
      this.frames.length = this.costs.length = 0;
      return;
    }
    const r = this.renderer;
    const built = [];
    // They differ with what they draw into: the screen, or a picture such as the one in the driver's mirrors.
    for (const target of this.post ? [this.post.sceneRT] : [null, this.glass]) {
      r.setRenderTarget(target);
      built.push(r.compileAsync(this.scene, this.camera));
    }
    r.setRenderTarget(null);
    const mine = Promise.race([Promise.all(built), new Promise((done) => setTimeout(done, 15000))]).then(() => {
      if (this.preparing !== mine) return;
      this.preparing = null;
      this.built.add(this.tier);
      this.warm();
      this.frames.length = this.costs.length = 0;
    });
    this.preparing = mine;
  }

  /** Gives up or takes back some of the tier's extras without preparing any shader again. */
  #easeTo(steps) {
    this.ease = steps;
    this.q = eased(this.tier, steps);
    this.post?.setSamples(this.q.post.samples);
    this.mirror.configure(this.q.mirror);
    if (this.probe.on) this.probe.setReach(this.q.probe.reach);
    this.resize();
    this.onEase?.(this.q);
  }

  /** t: a look from weather.js. fresh: the light has changed at once, so redraw the street probe. */
  setTime(t, fresh = true, flash = 0) {
    this.time = t;
    shared.uCity.value.copy(t.city);
    shared.uStreet.value.copy(t.street);
    if (!this.probe.on) shared.tProbe.value = shared.tSky.value;
    if (fresh) this.probe.refresh();
    this.post?.setTime(t, flash);
  }

  resize() {
    if (!this.q) return; // still loading
    const w = innerWidth;
    const h = innerHeight;
    // With the picture pipeline only the scene shrinks and is sharpened on its way to the full-size screen.
    const pr = Math.min(devicePixelRatio || 1, 2, this.q.pixelRatio) * (this.post ? 1 : this.scale);
    // Giving the canvas a size makes the graphics chip finish all it has in hand, even if the size is the same.
    if (this.size !== `${w} ${h} ${pr}`) {
      this.size = `${w} ${h} ${pr}`;
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(w, h);
    }
    const px = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.post?.setSize(Math.round(px.x * this.scale), Math.round(px.y * this.scale), this.scale);
    this.mirror.setSize(px.x, px.y);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.drawHeight = h * pr * (this.post ? this.scale : 1);
  }

  /** f: { dt, sun, pose, lamps }. Kept, so that a still frame can be drawn again. */
  render(f = this.last) {
    this.last = f;
    if (this.preparing) return;
    const { gl, timer } = this;
    this.#collect();
    const q = timer && !this.asking && this.asked.length < 6 ? gl.createQuery() : null;
    if (q) gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
    this.#draw(f);
    if (!q) return;
    gl.endQuery(timer.TIME_ELAPSED_EXT);
    this.asked.push(q);
  }

  #draw(f) {
    const jump = !this.seen || Math.hypot(f.pose.x - this.seen.x, f.pose.z - this.seen.z) > 12;
    this.seen = { x: f.pose.x, z: f.pose.z };
    if (this.q.turns) {
      // One extra view of the street per frame: the road's mirror, one side of the street probe, the driver's mirrors.
      const turn = jump ? 0 : ++this.tick % 3;
      if (turn < 2) {
        this.onMirror?.(true);
        if (turn === 1 || jump) this.probe.render(f.pose, this.hidden);
        if (turn === 0) this.mirror.render(this.camera, f.pose);
        this.onMirror?.(false);
      } else this.onRear?.();
      this.#picture(f);
      return;
    }
    // Low mirrors only a road that is wet.
    const dry = this.q.mirror.wet && shared.uWet.value < 0.45;
    if (dry) shared.uReflect.value = 0;
    // On modest machines the road mirror is redrawn every other frame; its own matrix keeps it in place in between.
    if (!dry && (this.mirror.on || this.probe.on) && (jump || ++this.tick % this.q.mirror.every === 0)) {
      this.onMirror?.(true); // light trees are plenty for a reflection
      this.probe.render(f.pose, this.hidden);
      this.mirror.render(this.camera, f.pose);
      this.onMirror?.(false);
    }
    // The view behind the car, for the driver's mirrors, takes its turn on the frames in between.
    if (this.q.mirror.every === 1 || this.tick % 2) this.onRear?.();
    this.#picture(f);
  }

  #picture(f) {
    if (this.post) this.post.render({ ...f, rush: this.speed });
    else this.renderer.render(this.scene, this.camera);
  }

  /**
   * Holds sixty frames a second: gives up a little sharpness, then the tier's extras, then more sharpness, and takes
   * it back when there is time to spare. In auto mode a tier may go too.
   */
  adapt(dt) {
    if (this.measuring || this.preparing) return;
    if (this.wish && !this.busy) return this.#drop(this.wish);
    if (dt > 0.25) return;
    const f = this.frames;
    f.push(dt);
    if (f.length < 40) return;
    const usual = f.slice().sort((a, b) => a - b).slice(0, 38); // a hiccup or two says nothing about the rest
    const frame = (usual.reduce((a, b) => a + b) / usual.length) * 1000;
    f.length = 0;
    const cost = this.costs.length > 8 ? part(this.costs, 0.7) : null; // frames take turns with the heavy work
    this.costs.length = 0;
    const least = this.wish && !TOUCH ? 0.45 : this.post ? LEAST : 0.7;
    const room = this.ease < this.most;
    const floor = room ? Math.min(TOUCH ? 0.9 : 0.8, this.scale) : least;
    let to = this.scale;
    if (cost !== null) {
      const ideal = this.scale * Math.sqrt(BUDGET / cost);
      if (cost > 14.6) to = Math.max(this.scale - 0.18, ideal);
      else if (cost < 10.6) to = Math.min(this.scale + 0.05, ideal);
    } else if (frame > 19.5) {
      to = this.scale - 0.1;
      this.calm = 12;
    } else if (frame < 17.6 && --this.calm < 0) to = this.scale + 0.04;
    // Waiting for the end of the race to change tier: sharpness is all there is left to give.
    if (this.wish && frame > 17.4) to = Math.min(to, this.scale - 0.08);
    else if (this.wish) to = Math.min(to, this.scale);
    // Without the picture pipeline the canvas itself changes size, and that is felt: rarely, then, and during a race only down.
    if (!this.post && to > this.scale && this.busy) to = this.scale;
    else if (!this.post && to < this.scale) to = Math.min(to, this.scale - 0.1);
    to = Math.min(1, Math.max(floor, Math.round(to * 50) / 50));
    if (to !== this.scale) {
      this.scale = to;
      this.resize();
    } else if (room && frame > 17.4) {
      this.#easeTo(Math.min(this.most, this.ease + (frame > 24 ? 2 : 1)));
      this.idle = 0;
      return;
    } else if (this.ease && !this.relaxed && to === 1 && cost !== null && cost < 8 && frame < 17.2) {
      if (++this.idle > 12) {
        this.relaxed = true; // once: a picture that keeps changing its mind is worse than a plainer one
        this.#easeTo(this.ease - 1);
      }
    } else this.idle = 0;
    // Still slow for several seconds with nothing left to give: the machine needs a lighter tier.
    // Auto keeps High or Ultra only where it stays smooth; Medium is the better picture otherwise.
    const stuck = frame > (this.tier === 'medium' ? 19.5 : 18.2) && !room && (this.scale <= least + 0.02 || (cost !== null && cost < BUDGET));
    this.slow = stuck ? this.slow + 1 : 0;
    if (this.slow > 2 && this.most < EASE[this.tier].length) {
      this.slow = 0;
      this.most = EASE[this.tier].length;
      this.#easeTo(this.most);
      return;
    }
    if (this.auto && this.slow > 5 && this.tier !== 'low') {
      this.slow = 0;
      const tier = ORDER[ORDER.indexOf(this.tier) - 1];
      if (!this.busy || this.built.has(tier)) this.#drop(tier);
      else if (!this.wish) {
        // Another tier needs other shaders, and that would be felt. Until the race is over a softer picture has to do.
        this.wish = tier;
        if (!TOUCH) this.post?.setSamples(0);
      }
    }
  }

  #drop(tier) {
    this.wish = null;
    this.slow = 0;
    this.frames.length = this.costs.length = 0;
    this.scale = tier === 'low' ? 1 : 0.9;
    this.measured = { tier, scale: this.scale, ease: tier === 'medium' ? 1 : 0 };
    this.#tier(tier);
    if (this.measured.ease) this.#easeTo(this.measured.ease);
  }
}
