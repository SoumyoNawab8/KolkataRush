// Kolkata Rush: boot sequence, race state machine and frame loop.

import * as THREE from 'three';
import { TRACKS } from './tracks/index.js';
import { Track } from './core/track.js';
import { OpenTrack } from './core/openTrack.js';
import { View, QUALITY, hillTiers } from './core/view.js';
import { Input, isTouch } from './core/input.js';
import { Sound } from './core/audio.js';
import { Effects } from './core/effects.js';
import { Ambient } from './core/ambient.js';
import { markMirrored, MIRROR } from './core/reflection.js';
import { MAX_LAMPS } from './core/post.js';
import { CAMERAS, ChaseCamera } from './core/chaseCamera.js';
import { Atmosphere, TIMES } from './world/sky.js';
import { CHANGING, PLAINS, WEATHERS, Weather } from './world/weather.js';
import { shared } from './world/shading.js';
import { dry, setGrade } from './world/hill/cover.js';
import { World } from './world/world.js';
import { LampLight } from './world/lampLight.js';
import { createTextures, setAnisotropy } from './world/textures.js';
import { loadFoliage } from './world/foliage.js';
import { CarModel } from './vehicle/carModel.js';
import { Cockpit } from './vehicle/cockpit.js';
import { Damage } from './vehicle/damage.js';
import { carById, CARS, paintsOf } from './vehicle/designs.js';
import { CarPhysics } from './vehicle/physics.js';
import { Rivals } from './vehicle/rivals.js';
import { Traffic } from './vehicle/traffic.js';
import { GeoBuilder } from './world/geometry.js';
import { JOKES, PHRASES } from './core/cheer.phrases.js';
import { UI, ordinal } from './ui/ui.js';

const STEP = 1 / 120; // physics tick
const STORE = 'kolkata-rush';
const LEG = 8000; // metres of racing that fuel and bodywork are balanced for: over a longer race both are used up more slowly

/** The lights and weathers a map offers, as [key, label]. */
const skiesOf = (def) => ({
  times: def.times || [['day', 'Hazy day'], ['golden', 'Golden hour'], ['night', 'Night']],
  weathers: def.weathers
    ? [...def.weathers.map((k) => [k, WEATHERS[k]]), [CHANGING, 'Changing']]
    : [[CHANGING, 'Changing'], ...PLAINS.map((k) => [k, WEATHERS[k]])],
});

const store = {
  data: { best: {}, settings: { laps: 3, time: 'day', weather: CHANGING, quality: 'auto', map: '', route: '', skies: {}, car: 'jhor', paints: {}, muted: false, camera: 0 } },
  load() {
    try {
      const d = JSON.parse(localStorage.getItem(STORE));
      if (d && !d.look && d.settings?.time === 'golden') d.settings.time = 'day'; // the old default light
      if (d?.settings?.paint) d.settings.paints ??= { jhor: d.settings.paint }; // from when there was only one car
      if (d) this.data = { best: d.best || {}, settings: { ...this.data.settings, ...d.settings } };
    } catch { /* storage blocked: play on with defaults */ }
    const s = this.data.settings;
    if (![1, 2, 3].includes(s.laps)) s.laps = 3;
    // Each map keeps the light and weather it was last driven in. The address tells which map where nothing can be stored.
    const wanted = location.hash.slice(1);
    const def = TRACKS.find((t) => t.id === wanted) || TRACKS.find((t) => t.id === s.map) || TRACKS[0];
    s.map = def.id;
    s.skies = { ...s.skies };
    const { times, weathers } = skiesOf(def);
    if (s.skies[def.id] || def !== TRACKS[0]) Object.assign(s, { time: times[0][0], weather: weathers[0][0], ...s.skies[def.id] });
    if (!times.some(([k]) => k === s.time)) s.time = times[0][0];
    if (!weathers.some(([k]) => k === s.weather)) s.weather = CHANGING;
    this.def = def;
    if (s.quality !== 'auto' && !QUALITY[s.quality]) s.quality = 'auto';
    s.car = carById(s.car).id;
    s.paints = { ...s.paints };
    delete s.paint;
  },
  save() {
    const { map, skies, time, weather } = this.data.settings;
    skies[map] = { time, weather };
    try {
      localStorage.setItem(STORE, JSON.stringify({ ...this.data, look: 2 }));
    } catch { /* storage blocked: best times last for this visit only */ }
  },
};

const WRECK_SHEET = 3.4; // seconds between the blast and the sheet that says it is over

const breathe = () => new Promise((r) => setTimeout(r, 16));

class Game {
  async boot() {
    store.load();
    this.settings = store.data.settings;
    this.ui = new UI();
    this.touch = isTouch();
    document.body.classList.toggle('touch', this.touch);
    const step = async (text, f) => {
      this.ui.loading_(text, f);
      await breathe();
    };

    await step('Starting the engine', 0.05);
    if (store.def.line) hillTiers();
    this.view = new View(document.getElementById('scene'), this.settings.quality === 'low');
    const { renderer, scene } = this.view;
    setAnisotropy(Math.min(this.touch ? 4 : 12, renderer.capabilities.getMaxAnisotropy()));

    await step('Mixing paint and asphalt', 0.18);
    this.textures = createTextures();
    this.textures.foliage = await loadFoliage(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

    const { def } = store;
    this.words = { survey: 'Surveying Biswa Bangla Sarani', build: 'Building New Town', sample: 'Biswa Bangla Gate', ...def.words };
    await step(this.words.survey, 0.4);
    this.track = def.line ? new OpenTrack(def) : new Track(def);
    if (this.track.open) this.track.setRoute(this.settings.route);

    await step(this.words.build, 0.5);
    this.world = new World(scene, this.track, this.textures);
    this.world.kit.forest.bake(renderer);

    await step('Warming up the traffic', 0.72);
    this.air = new Atmosphere(renderer, scene);
    this.weather = new Weather(this.air, def.weathers);
    this.wind = { x: 0, z: 0 };
    this.shelter = 1;
    this.phys = new CarPhysics(this.track);
    this.phys.holes = this.world.kit.potholes || [];
    this.car = new CarModel(scene, this.textures, this.world.kit.mat, this.settings.car);
    this.cockpit = new Cockpit(this.car.body, document.getElementById('minimap'));
    this.damage = new Damage();
    this.signal = { side: 0, byHand: 0, held: 0, t: 0, on: false };
    this.fx = new Effects(scene, this.textures, this.car);
    this.ambient = new Ambient(scene);
    this.traffic = new Traffic(scene, this.track, this.world.kit.mat);
    this.trains = this.world.trains;
    if (this.trains) this.traffic.extra = this.trains.cars;
    this.rivals = new Rivals(scene, this.track, this.textures, this.car.wheelParts, this.settings.car);
    this.rivals.holes = this.phys.holes;
    for (const p of this.rivals.phys) p.rival = true;
    this.cam = new ChaseCamera(this.view.camera);
    this.cam.mode = this.settings.camera % CAMERAS.length;
    this.sound = new Sound();
    this.sound.muted = this.settings.muted;
    this.lampLight = new LampLight(renderer, scene, this.world.kit);
    this.fitCar();
    this.star = {};
    this.shoutAt = new THREE.Vector3();
    this.own = { length: 4.5, width: 1.86, y0: 0.22, y1: 1.12 };

    markMirrored(scene, this.world.kit.mat, [this.ambient.points, this.ambient.rain, this.ambient.splash, this.fx.particles.points, this.fx.water.points], this.world.kit.flat);
    if (this.track.hills) {
      for (const root of [this.car.root, ...this.rivals.fleet.movers]) dry(root);
      for (const root of this.traffic.meshes) dry(root, true);
      for (const c of this.trains.cars) dry(c.root, true);
    }
    // The cabin is only ever seen from inside, never in the road.
    this.cockpit.root.traverse((o) => o.layers.disable(MIRROR));

    this.phys.assist = this.touch ? 1 : 0.55;
    this.pose = {};
    this.input = new Input(document.getElementById('pad'));
    this.clock = 0;
    this.acc = 0;
    this.last = performance.now();

    this.view.hidden = [this.car.root];
    this.view.glass = this.cockpit.back;
    this.view.onMirror = (on) => {
      this.world.kit.forest.light(on);
    };
    this.view.onRear = () => {
      if (!this.inside) return;
      this.world.kit.forest.light(true);
      this.cockpit.reflect(renderer, scene, this.car, [this.car.root]);
      this.world.kit.forest.light(false);
    };
    this.view.onTier = (q) => {
      this.applyQuality(q);
      this.showTier();
    };
    this.view.onEase = (q) => {
      const { shadow, shadowReach } = this.q;
      this.q = q;
      this.world.setReach(q);
      if (q.shadow !== shadow || q.shadowReach !== shadowReach) this.air.setShadowSize(q.shadow, q.shadowReach);
      this.cockpit.every = q.turns ? 1 : 3;
      // The map of shadows is no longer drawn; the soft dark patches under the cars remain.
      this.air.sun.shadow.intensity = q.still ? 0 : 1;
      renderer.shadowMap.autoUpdate = !q.still;
    };
    this.weather.onChange = (_, fresh) => this.relight(fresh);
    this.weather.onStrike = (far) => this.sound.thunder(far);
    this.view.setQuality(this.settings.quality);
    this.applyTime();
    this.bindUI();
    this.toMenu();

    await this.view.preparing;
    await step('Rolling out the car', 0.86);
    this.frame(1 / 60);
    // Everything that is hidden now and may turn up in the middle of a race.
    this.view.warm([
      this.ambient.points, this.ambient.rain, this.ambient.splash, this.fx.water.points, this.cockpit.root,
      ...this.fx.flames, this.fx.glow, this.car.beam, this.car.tailSpill, ...this.rivals.fleet.decals, ...this.fx.fires, ...this.world.breakables.movers,
    ]);
    await step('Tuning the picture to this machine', 0.94);
    await this.view.measure();
    this.showTier();
    await this.rehearse();
    await step('Ready', 1);
    this.ui.loading.hidden = true;

    renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      location.reload();
    });
    const loop = (now) => {
      requestAnimationFrame(loop);
      // On a fast screen the menu needs no hundred pictures a second: the chip had better start the race cool.
      if (this.state !== 'race' && now - this.last < 12) return;
      const dt = Math.min(0.1, (now - this.last) / 1000);
      const real = (now - this.last) / 1000;
      this.last = now;
      if (dt <= 0 || this.view.preparing) return;
      this.view.busy = this.state === 'race' || this.state === 'paused';
      this.frame(dt);
      if (!document.hidden) this.view.adapt(real);
    };
    requestAnimationFrame(loop);
  }

  // ------------------------------------------------------------ settings

  applyQuality(q) {
    this.q = q;
    this.world.setQuality(q);
    this.car.setQuality(q);
    this.rivals.fleet.setQuality(q);
    const { renderer } = this.view;
    const shadows = q.shadow > 0;
    this.air.sun.castShadow = shadows;
    if (shadows) this.air.setShadowSize(q.shadow, q.shadowReach);
    if (shared.uTaps) shared.uTaps.value = q.post ? 9 : 4;
    renderer.shadowMap.autoUpdate = true;
    this.air.sun.shadow.intensity = 1;
    this.air.setDetail(q.sky);
    renderer.shadowMap.enabled = shadows;
    this.lampLight.configure(q.street, this.view.camera);
    this.traffic.setCount(...q.traffic);
    this.ambient.setCount(q.particles);
    this.cockpit.every = q.mirror.reach ? (q.mirror.every > 1 ? 2 : 3) : 6;
    if (this.weather.now.key || this.weather.kind) {
      this.setLamps();
      this.relight(false);
    }
    this.view.scene.traverse((o) => {
      if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true;
    });
  }

  /** Everything that depends on which car the player drives. */
  fitCar() {
    const { car, rivals } = this;
    const { design } = car;
    this.phys.fit(design.tune);
    this.fx.fit(design);
    this.sound.engine = design.engine;
    this.lampLight.movers = [car.root, ...this.traffic.meshes, ...rivals.fleet.movers, ...this.world.breakables.movers];
  }

  /** Another car was chosen in the menu; whoever drove it takes the Jhor. */
  chooseCar(id) {
    this.settings.car = id;
    const fresh = [this.car.build(id), ...this.rivals.build(id)].filter(Boolean);
    for (const g of fresh) {
      markMirrored(g, this.world.kit.mat);
      if (this.track.hills) dry(g);
    }
    this.view.ready(fresh).then(() => this.swapCar());
  }

  /** Puts the chosen car on the road, unless it is there already. */
  swapCar() {
    const { car: id } = this.settings;
    if (this.car.design.id === id || this.state !== 'menu') return;
    this.car.wear(id);
    this.rivals.field(id);
    this.fitCar();
    this.resetCar();
    this.offerPaints();
  }

  get paint() {
    const { car, paints } = this.settings;
    return paintsOf(carById(car)).find((p) => p.id === paints[car])?.id || paintsOf(carById(car))[0].id;
  }

  offerPaints() {
    this.ui.car(this.car.design, CARS);
    this.ui.paints(paintsOf(this.car.design), this.paint, (v) => {
      this.settings.paints[this.settings.car] = v;
      this.car.setPaint(v);
      this.tap();
      store.save();
    });
  }

  /** Time of day or weather was chosen in the menu. */
  applyTime() {
    this.lampsByHand = null;
    this.weather.choose(this.settings.time, this.settings.weather);
  }

  /** Hands the current mix of light, fog and weather to everything that depends on it. fresh: it changed at once. */
  relight(fresh) {
    const { now, flash } = this.weather;
    this.air.apply(now, flash);
    // On Low the ambient light stands in for the streetlamps.
    const dark = now.lightPower < 1 ? now.headlight : 0;
    if (this.settings.time === 'night') this.air.hemi.intensity *= 1 + dark * (this.q.street.count ? 0.15 : 2);
    this.world.setLook(now);
    this.fx.setLook(now);
    this.ambient.setLook(now);
    this.view.setTime(now, fresh, flash);
    if (this.weather.hills) {
      setGrade(now, !!this.view.post);
      this.air.sun.shadow.radius = 2.2 * now.soft;
    }
    this.setLamps();
  }

  /** Headlamps come on by themselves when it gets dark, unless the driver has decided otherwise. */
  setLamps() {
    const dark = this.weather.now.headlight;
    const auto = dark > 0.3;
    if (this.lampsByHand && this.lampsByHand.auto !== auto) this.lampsByHand = null;
    const on = this.lampsByHand ? this.lampsByHand.on : auto;
    if (this.lamps === on && this.lampsDark === dark && this.lampsQ === this.q) return;
    this.lamps = on;
    this.lampsDark = dark;
    this.lampsQ = this.q;
    this.car.setLights(on, dark);
  }

  toggleLamps() {
    this.lampsByHand = { on: !this.lamps, auto: this.weather.now.headlight > 0.3 };
    this.setLamps();
    this.sound.click();
  }

  /** The driver works the stalk: the same side again switches it off. */
  indicate(side) {
    const g = this.signal;
    g.byHand = g.byHand === side ? 0 : side;
    g.side = g.byHand;
    g.t = 0;
  }

  /** Indicators: worked by hand, or by themselves when the wheel is held to one side. */
  blink(dt) {
    const g = this.signal;
    const { steer, speed } = this.phys;
    const want = this.state === 'race' && this.countdown <= 0 && Math.abs(steer) > 0.45 && speed > 2 ? Math.sign(steer) : 0;
    if (want && want === g.want) g.held += dt;
    else g.held = 0;
    g.want = want;
    if (!g.byHand) {
      if (g.held > 0.22) {
        if (g.side !== want) g.t = 0;
        g.side = want;
        g.left = 0.9;
      } else if (g.side && !want && (g.left -= dt) <= 0) g.side = 0;
    }
    g.t += dt;
    const on = g.side !== 0 && g.t % 0.7 < 0.38;
    if (on !== g.on && this.cam.inside && this.state === 'race') this.sound.tick(on);
    g.on = on;
  }

  /** Runs the weather for one frame. */
  blow(dt) {
    const { weather: w, phys, view } = this;
    w.pixel = (2 * Math.tan((view.camera.fov * Math.PI) / 360)) / view.drawHeight;
    w.update(dt, this.state === 'race' && this.countdown <= 0, phys.heading);
    // Nor'westers come from ahead and to the right on this road.
    const v = w.gust * 13;
    this.wind.x = v * 0.82;
    this.wind.z = v * 0.57;
    shared.uWind.value.set(this.wind.x, w.gust, this.wind.z);
    this.shelter += (this.world.openSky(phys.road.ps) - this.shelter) * Math.min(1, dt * 9);
    shared.uWet.value = w.wet;
    shared.uRain.value = w.now.rain * this.shelter;
    const soaked = Math.max(0, w.wet - 0.35) / 0.65;
    // Snow, rime and rolling hailstones hold a tyre even less than water does.
    const { cover, stones, frost, soak } = w.lying;
    shared.uCover?.value.set(cover, stones, frost, soak);
    phys.grip = 1 - Math.max(soaked * 0.2, cover * 0.3, stones * 0.26, frost * 0.1);
    const across = this.wind.x * Math.cos(phys.heading) - this.wind.z * Math.sin(phys.heading);
    phys.gust = across * Math.max(0, w.now.wind - 0.5) * 0.5;
  }

  bindUI() {
    const { ui, settings } = this;
    const save = () => store.save();
    ui.setTrack(this.track);
    ui.segment('optMap', TRACKS.map((t) => [t.id, t.short]), settings.map, (v) => {
      if (v === settings.map) return;
      save();
      settings.map = v;
      try {
        localStorage.setItem(STORE, JSON.stringify({ ...store.data, look: 2 }));
      } catch { /* storage blocked: the address carries the choice */ }
      history.replaceState(null, '', `#${v}`);
      location.reload();
    });
    const { open, def } = this.track;
    const { times, weathers } = skiesOf(def);
    document.getElementById('raceLegend').textContent = open ? 'Route' : 'Race';
    if (open) ui.segment('optLaps', Object.entries(def.routes).map(([k, r]) => [k, r.name]), this.track.route, (v) => {
      settings.route = v;
      this.track.setRoute(v);
      ui.setTrack(this.track);
      this.resetCar();
      this.setLaps();
      this.tap();
      save();
    });
    else ui.segment('optLaps', Array.from({ length: this.track.def.maxLaps }, (_, i) => [i + 1, i ? `${i + 1} laps` : '1 lap']), settings.laps, (v) => {
      settings.laps = v;
      this.setLaps();
      this.tap();
      save();
    });
    ui.segment('optTime', times, settings.time, (v) => {
      settings.time = v;
      if (v !== 'night' && settings.weather === 'aurora') this.pick('optWeather', (settings.weather = CHANGING));
      this.applyTime();
      this.tap();
      save();
    });
    ui.segment('optWeather', weathers, settings.weather, (v) => {
      settings.weather = v;
      if (v === 'aurora' && settings.time !== 'night') this.pick('optTime', (settings.time = 'night'));
      this.applyTime();
      this.tap();
      save();
    });
    this.weather.onKind = (kind) => this.state === 'race' && ui.notify({ front: 'Kalboishakhi coming', storm: 'Kalboishakhi' }[kind] || WEATHERS[kind], 1800);
    ui.segment('optQuality', [['auto', 'Auto'], ['ultra', 'Ultra'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], settings.quality, (v) => {
      settings.quality = v;
      this.view.setQuality(v);
      this.showTier();
      this.view.measure().then(() => this.showTier());
      this.tap();
      save();
    });
    ui.segment('optCar', CARS.map((d) => [d.id, d.name]), settings.car, (v) => {
      this.chooseCar(v);
      this.tap();
      save();
    });
    this.offerPaints();

    const on = (id, fn) => (document.getElementById(id).onclick = (e) => {
      e.currentTarget.blur();
      fn();
    });
    on('btnRace', () => this.start(true));
    on('btnAgain', () => this.start());
    on('btnRetry', () => this.start());
    on('btnGiveUp', () => this.toMenu());
    on('btnRestart', () => this.start());
    on('btnResume', () => this.resume());
    on('btnQuit', () => this.toMenu());
    on('btnMenu', () => this.toMenu());
    on('btnUpright', () => this.toMenu());
    on('btnPause', () => this.pause());
    on('btnCamera', () => this.switchCamera());
    on('btnMute', () => this.toggleMute());
    on('btnSound', () => this.toggleMute());
    ui.muted(settings.muted);

    this.input.actions = {
      camera: () => this.state === 'race' && this.switchCamera(),
      pause: () => (this.state === 'paused' ? this.resume() : this.pause()),
      restart: () => ['race', 'paused', 'finished', 'wrecked'].includes(this.state) && this.start(),
      mute: () => this.toggleMute(),
      lamps: () => this.state === 'race' && this.toggleLamps(),
      left: () => this.state === 'race' && this.indicate(-1),
      right: () => this.state === 'race' && this.indicate(1),
      horn: () => this.state === 'race' && this.sound.horn(),
      weather: () => this.state === 'race' && ui.notify(WEATHERS[this.weather.next()], 1400),
      // Controllers only: getting about in the menus.
      move: (dx, dy) => ui.move(dx, dy),
      accept: () => ui.accept(),
      back: () => (this.state === 'paused' ? this.resume() : (this.state === 'finished' || this.over) && this.toMenu()),
      start: () => (this.state === 'paused' ? this.resume() : this.start(this.state === 'menu')),
    };
    this.input.onPad = (on, sony) => {
      ui.controller(on, sony, this.touch);
      if (on) ui.notify('Controller connected', 1600);
      else if (this.state === 'race') {
        this.pause();
        ui.notify('Controller unplugged', 1600);
      }
    };
    addEventListener('blur', () => this.state === 'race' && !this.debug && this.pause());

    const portrait = matchMedia('(orientation: portrait)');
    // The menus work either way up. Only driving needs the width: a phone turned upright on the road pauses the race, and
    // a race started or resumed upright waits behind the prompt until the phone is turned.
    const check = () => {
      const was = this.upright;
      this.upright = this.touch && portrait.matches;
      if (this.upright && !was && this.state === 'race') this.pause();
    };
    portrait.addEventListener?.('change', check);
    addEventListener('resize', check);
    check();
  }

  /** Auto says what it has settled on. */
  showTier() {
    const { view } = this;
    const button = document.querySelector('#optQuality [data-key=auto]');
    if (button) button.textContent = view.auto ? `Auto: ${view.q.label}` : 'Auto';
  }

  /** Shows another choice as pressed in a segmented control. */
  pick(id, key) {
    this.ui.press(id, key);
  }

  tap() {
    this.sound.unlock();
    this.sound.click();
  }

  toggleMute() {
    this.settings.muted = !this.settings.muted;
    this.sound.setMuted(this.settings.muted);
    this.ui.muted(this.settings.muted);
    store.save();
  }

  switchCamera() {
    this.ui.notify(`${this.cam.next()} camera`);
    this.settings.camera = this.cam.mode;
    store.save();
  }

  /** Phones: go full screen and hold landscape where the browser allows it. */
  async goLandscape() {
    if (!this.touch) return;
    try {
      await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
      await screen.orientation?.lock?.('landscape');
    } catch { /* iOS has no orientation lock: the rotate prompt covers it */ }
  }

  // ------------------------------------------------------------ race flow

  /** Best times are kept for each number of laps, or for each route. */
  get record() {
    return `${this.track.def.id}:${this.track.open ? this.track.route : this.track.laps}`;
  }

  setLaps() {
    const { track, phys, rivals } = this;
    track.setLaps(this.settings.laps);
    const share = LEG / track.goal;
    for (const p of [phys, ...rivals.phys]) p.thirst = share;
    this.damage.frail = rivals.frail = share;
    this.ui.race(track, store.data.best[this.record]);
  }

  resetCar() {
    this.phys.reset(this.track.grid, -1.75);
    this.trains?.reset(this.phys.road.ps);
    this.traffic.reset(this.phys);
    this.rivals.reset(this.track.grid);
    this.fx.clear();
    this.world.breakables.reset();
    this.lampLight.configure(this.q.street, this.view.camera);
    this.damage.reset();
    this.blasts = [];
    this.over = false;
    this.teased = 0;
    this.joked = '';
    this.alarm = 0;
    Object.assign(this.pose, { lift: 0, tumble: 0, lean: 0 });
    this.car.repair();
    this.car.setPaint(this.paint);
    this.car.setDamage(this.damage);
    this.phys.power = 1;
    this.phys.pull = 0;
    this.ui.damage(this.damage);
    Object.assign(this.signal, { side: 0, byHand: 0, held: 0, t: 0, on: false });
    this.phys.snapshot(1, this.pose);
    this.acc = 0;
  }

  toMenu() {
    this.state = 'menu';
    this.input.enabled = false;
    this.input.release();
    this.resetCar();
    this.world.setStartLights(0);
    this.world.setBanner('start');
    this.setLaps();
    this.ui.rushEdge.style.opacity = 0;
    this.ui.show('menu', this.touch);
  }

  /**
   * Shows everything the race writes on the screen once behind the loading screen. On a first visit the browser builds
   * its own shaders for each of these as it appears, and would do so during the countdown.
   */
  async rehearse() {
    const { ui, phys } = this;
    ui.loading.style.opacity = 0.99; // behind an opaque sheet nothing would be drawn
    ui.resetRace();
    ui.show('race', this.touch);
    const show = [
      () => ui.countdown('3'), () => ui.countdown('2'), () => ui.countdown('1'), () => ui.countdown('Go'),
      () => ui.notify('Near miss, nitro up'),
      () => ui.notify('1st 2nd 3rd 4th place'),
      () => ui.checkpoint(-1, this.words.sample, 61.23, -1.5),
      () => ui.checkpoint(-1, this.words.sample, 84.56, 0.5),
      () => ui.driftResult(790),
      () => ui.damage({ front: 0.2, rear: 0.5, left: 0.9, right: 0.2, total: 0.48 }),
      () => ui.shout('সাবাশ!', 0.3, 0.4),
      () => ui.shout('হুররে!', 0.7, 0.4),
    ];
    for (let i = 0; i < 27; i++) {
      show[i / 2]?.();
      const k = (i % 9) / 9;
      const car = Object.create(phys);
      for (const [key, value] of Object.entries({ speed: 3 + i * 3.1, vf: 5, gear: 1 + (i % 6), rpm: 0.4 + k * 0.6, nitro: 1 - k, nitroOn: i % 9 > 5 })) Object.defineProperty(car, key, { value });
      ui.update({ time: i * 12.34, car, progress: i / 27, lap: 1 + (i % 3), driftRun: i > 12 ? i * 40 : 0, place: { at: 1 + (i % 4), note: `Rajbari GT ${i * 35} m ahead` }, rivals: this.rivals.list });
      this.frame(1 / 60);
      await new Promise((r) => setTimeout(r, 34));
    }
    document.getElementById('shouts').textContent = '';
    ui.damage(this.damage);
    ui.resetRace();
    ui.update({ time: 0, car: phys, progress: 0, lap: 1, driftRun: 0, place: { at: 3, note: '' }, rivals: this.rivals.list }); // or the next race would open with these numbers
    this.toMenu();
    ui.loading.style.opacity = '';
    this.view.frames.length = this.view.costs.length = 0;
  }

  start(fromMenu = false) {
    this.sound.unlock();
    this.swapCar(); // chosen a moment ago, perhaps
    if (fromMenu) this.goLandscape();
    this.resetCar();
    this.cam.snap(this.pose);
    this.input.release();
    this.input.enabled = true;
    this.state = 'race';
    this.time = 0;
    this.countdown = 3.6;
    this.lightState = 0;
    this.setLaps();
    // Everything the player has to pass, in order: the checkpoints of every lap, and the line between two laps.
    const { track } = this;
    this.course = Array.from({ length: track.laps }, (_, lap) => [
      ...track.checkpoints.map((c, pin) => ({ name: c.name, pin, s: c.s + lap * track.lap })),
      ...(lap < track.laps - 1 ? [{ name: `Lap ${lap + 1}`, lap: lap + 1, s: (lap + 1) * track.lap }] : []),
    ]).flat();
    this.nextCp = 0;
    this.lapTimes = [];
    this.lapStart = 0;
    this.bannered = false;
    this.placing = { at: 0, held: 0, told: 0, note: '' };
    this.splits = [];
    this.best = store.data.best[this.record] || null;
    this.wrongWay = 0;
    this.world.setStartLights(0);
    this.world.setBanner('start');
    this.lampsByHand = null;
    this.weather.begin();
    this.ui.resetRace();
    this.ui.show('race', this.touch);
  }

  pause() {
    if (this.state !== 'race') return;
    this.state = 'paused';
    this.input.release();
    this.ui.show('pause', this.touch);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'race';
    this.sound.unlock();
    this.ui.show('race', this.touch);
  }

  finish(overshoot) {
    const { phys } = this;
    const time = this.time - overshoot;
    this.lapTimes.push(time - this.lapStart);
    const previous = this.best?.time;
    const isBest = !previous || time < previous;
    if (isBest) {
      store.data.best[this.record] = { time, splits: this.splits.map((s) => s.time), laps: this.lapTimes };
      store.save();
    }
    this.state = 'finished';
    this.finalTime = time;
    this.ranked = 0;
    this.input.enabled = false;
    this.sound.finish();
    this.phys.driftScore += this.phys.driftRun;
    this.phys.driftRun = 0;
    this.ui.rushEdge.style.opacity = 0;
    this.ui.results({
      time, previous, isBest,
      best: isBest ? time : previous,
      // One lap is told by its checkpoints, more of them by the laps.
      splits: this.lapTimes.length === 1 ? this.splits : this.lapTimes.map((t, i) => ({ name: `Lap ${i + 1}`, time: t, delta: this.best?.laps?.[i] == null ? null : t - this.best.laps[i] })),
      topSpeed: this.phys.topSpeed,
      drift: this.phys.driftScore,
      damage: this.damage.total,
      broken: this.world.breakables.count,
      bill: this.world.breakables.bill + Math.round(this.damage.total * 340) * 1000,
      finishName: this.track.landmarks.at(this.track.open ? -1 : 0).name,
      order: this.rivals.order(phys, time),
    });
    this.ui.show('finish', this.touch);
  }

  /** The player's car has had all it can take. */
  wreck() {
    const { phys, damage, car } = this;
    if (this.state !== 'race') return;
    this.state = 'wrecked';
    this.input.enabled = false;
    this.input.release();
    phys.driftRun = 0;
    this.signal.side = this.signal.byHand = 0;
    this.lostAt = this.placing.at;
    Object.assign(damage, { front: 1, rear: 1, left: 1, right: 1, headL: false, headR: false, tailL: false, tailR: false, crack: 1, burnt: true });
    for (const k of ['wing', 'mirrorL', 'mirrorR']) {
      const piece = car.detach(k);
      if (piece) this.world.breakables.toss(piece.mesh, piece.half, { x: phys.vx * 0.5 + (Math.random() - 0.5) * 12, y: 7 + Math.random() * 4, z: phys.vz * 0.5 + (Math.random() - 0.5) * 12, floor: phys.y });
    }
    car.burn();
    phys.vx *= 0.42;
    phys.vz *= 0.42;
    car.setDamage(damage);
    this.blast(phys, this.pose, this.car.color, 1);
    this.input.rumble(1, 1, 900);
    if (this.touch) navigator.vibrate?.([120, 40, 260]);
    this.ui.rushEdge.style.opacity = 0;
    this.ui.show('wreck', this.touch);
  }

  /** A car blows up. pose: where it is drawn, which the blast throws into the air. near: 0..1, how loud. */
  blast(p, pose, color, near) {
    const { fx, world } = this;
    fx.explode(p.x, p.y, p.z, p.vx, p.vz);
    this.sound.explode(near);
    this.cam.bump(near * 1.2);
    world.breakables.spray(p.x, p.y + 0.7, p.z, p.vx * 0.5, p.vz * 0.5, 70, [color, '#111214', '#1c1d20', '#8e979e'], { size: 0.13, up: 11 });
    const paint = world.kit.mat.paint;
    const throwOut = (g, half, up) => {
      const mesh = new THREE.Mesh(g, paint);
      mesh.castShadow = true;
      mesh.position.set(p.x, p.y + 0.9, p.z);
      this.view.scene.add(mesh);
      world.breakables.toss(mesh, half, { x: p.vx * 0.4 + (Math.random() - 0.5) * 15, y: up, z: p.vz * 0.4 + (Math.random() - 0.5) * 15, floor: p.y });
    };
    // Bonnet, a door, the engine cover and a wheel.
    for (const [w, d, c] of [[1.3, 0.95, color], [1.05, 0.62, color], [1.1, 0.8, '#141416']]) throwOut(new GeoBuilder().box(w, 0.035, d, c, 0, 0, 0).box(w * 0.9, 0.03, d * 0.3, '#0c0c0d', 0, 0.03, 0.1, 0.3).build(), [w / 2, 0.05, d / 2], 8 + Math.random() * 6);
    throwOut(new GeoBuilder().cyl(0.34, 0.34, 0.26, '#0b0b0c', 0, 0, 0, 20).cyl(0.22, 0.22, 0.28, '#6f7478', 0, 0, 0, 14).build(), [0.34, 0.13, 0.34], 9);
    this.blasts.push({ p, pose, t: 0, v: 6.4, turn: Math.random() < 0.5 ? -1 : 1 });
  }

  /** Wrecks in the air, and the fires that burn on them afterwards. */
  burning(dt) {
    const { fx, phys, damage } = this;
    const fires = [];
    for (const b of this.blasts) {
      const { pose } = b;
      b.t += dt;
      b.v -= 15 * dt;
      pose.lift = Math.max(0, (pose.lift || 0) + b.v * dt);
      if (pose.lift === 0 && b.v < 0) b.v = b.v < -2.5 ? -b.v * 0.28 : 0;
      const up = Math.min(1, pose.lift / 0.5);
      pose.tumble = -0.34 * up * Math.sin(Math.min(1, b.t / 0.85) * Math.PI);
      pose.lean = b.turn * (0.3 * up * Math.sin(Math.min(1, b.t / 0.85) * Math.PI) + 0.045 * Math.min(1, b.t));
      const size = Math.max(0.35, 1 - b.t / 40);
      const away = Math.hypot(b.p.x - phys.x, b.p.z - phys.z);
      if (away < 260) {
        fx.burn(dt, b.p.x, b.p.y + pose.lift, b.p.z, size, b);
        fires.push({ x: b.p.x, y: b.p.y, z: b.p.z, heat: size * 0.8 + Math.max(0, 1 - b.t * 1.6) * 2 });
      }
    }
    // Before that there are flames over the engine: the last warning.
    if (this.state === 'race' && damage.total > 0.8) {
      const s = Math.sin(phys.heading);
      const c = Math.cos(phys.heading);
      const k = (damage.total - 0.8) * 3;
      if (!this.inside) fx.burn(dt, phys.x - s * 1.5 + phys.vx * dt, phys.y + 0.35, phys.z - c * 1.5 + phys.vz * dt, 0.12 + k * 0.4, this.embers ??= {});
      fires.push({ x: phys.x - s * 1.6, y: phys.y, z: phys.z - c * 1.6, heat: 0.15 + k * 0.4 });
      if (this.alarm < this.time) {
        this.ui.notify('Engine on fire, one more crash and it blows', 2000);
        this.alarm = this.time + 14;
      }
    }
    fx.firelight(fires);
  }

  /** The sheet after a blast. */
  gameOver() {
    const { track, phys } = this;
    this.over = true;
    const done = Math.max(0, phys.s);
    const { ps } = phys.road;
    const near = track.landmarks.reduce((a, b) => (Math.abs(b.s - ps) < Math.abs(a.s - ps) ? b : a));
    this.ui.gameOver({
      done, left: Math.max(0, track.goal - phys.s), near: near.name, lap: track.laps > 1 ? track.lapOf(phys.s) : 0, time: this.time, place: this.lostAt,
      topSpeed: phys.topSpeed, broken: this.world.breakables.count, bill: this.world.breakables.bill + 34000000, joke: PHRASES[JOKES.hurt + Math.floor(Math.random() * (JOKES.losing - JOKES.hurt))],
    });
    this.ui.show('over', this.touch);
  }

  /** Red, yellow, green: the car is held until green. */
  lights(dt) {
    if (this.countdown <= -1) return;
    this.countdown -= dt;
    const n = this.countdown > 3 ? 0 : this.countdown > 1 ? 1 : this.countdown > 0 ? 2 : 3;
    const beat = Math.ceil(this.countdown);
    if (beat !== this.beat && this.countdown < 3 && this.countdown > -0.5) {
      this.beat = beat;
      const go = beat <= 0;
      this.ui.countdown(go ? 'Go' : String(beat));
      this.sound.countdown(go);
    }
    if (n !== this.lightState) {
      this.lightState = n;
      this.world.setStartLights(n);
    }
  }

  step(dt) {
    const { phys } = this;
    let input = this.input.read();
    if (this.autopilot) input = this.autopilot(phys);
    if (this.state === 'race') {
      this.lights(dt);
      if (this.countdown > 0) {
        // Rev on the line, but stay put.
        phys.rpm += ((input.gas ? 0.72 : 0.15) - phys.rpm) * dt * 5;
        phys.throttle = input.gas;
        return;
      }
      this.time += dt;
    } else input = { steer: 0, gas: 0, brake: phys.vf > 1 ? (this.state === 'wrecked' ? 0.8 : 0.55) : 0, handbrake: 0, nitro: 0 };

    const wasNitro = phys.nitroOn;
    phys.step(dt, input);
    if (phys.nitroOn && !wasNitro) this.sound.nitro();
    this.trains?.update(dt, phys, this.state === 'race');
    this.traffic.update(dt, phys, this.rivals.phys);
    this.rivals.update(dt, phys, this.trains ? [...this.traffic.cars, ...this.trains.cars] : this.traffic.cars);
    if (this.state === 'race') for (const h of this.world.breakables.touch(phys)) this.smash(h);
    for (const p of this.rivals.phys) {
      const away = Math.abs(this.track.gap(p.s, phys.s));
      if (away > 160) continue;
      for (const h of this.world.breakables.touch(p)) {
        p.vx *= 1 - h.slow;
        p.vz *= 1 - h.slow;
        this.lampLight.changed(h.x, h.z);
        if (away < 45) this.sound.smash(h.sound, p.speed * 0.5);
      }
    }

    if (this.state === 'race') {
      const cp = this.course[this.nextCp];
      if (cp && phys.s >= cp.s) {
        const t = this.time;
        const ref = this.best?.splits?.[this.nextCp];
        const delta = ref == null ? null : t - ref;
        this.splits.push({ name: cp.name, time: t, delta });
        if (cp.lap) this.lapped(cp.lap, delta);
        else this.ui.checkpoint(cp.pin, cp.name, t, delta);
        this.sound.checkpoint();
        this.nextCp++;
      }
      if (!this.track.open && !this.bannered && phys.s % this.track.lap > 250) this.banner();
      const over = phys.s - this.track.goal;
      if (over >= 0) this.finish(over / Math.max(phys.speed, 1));

      const rel = Math.cos(phys.heading - phys.road.heading);
      this.wrongWay = rel < -0.3 && phys.vf > 2 ? this.wrongWay + dt : 0;
      if (this.wrongWay > 1.2) {
        this.ui.notify('Wrong way, turn around', 900);
        this.wrongWay = 0.4;
      }
    }
  }

  /** The player has crossed the line with more laps to go. n: laps done. */
  lapped(n, delta) {
    const { laps } = this.track;
    const t = this.time - this.lapStart;
    this.lapStart = this.time;
    this.lapTimes.push(t);
    this.ui.lap(n, t, delta);
    this.ui.notify(n === laps - 1 ? 'Final lap' : `Lap ${n + 1} of ${laps}`, 2200);
    this.bannered = false;
  }

  /** What the gantry will say when the player comes round to it again. It changes once they are out of sight. */
  banner() {
    const { laps } = this.track;
    const lap = this.track.lapOf(this.phys.s);
    this.bannered = true;
    this.world.setBanner(lap === laps ? 'finish' : lap === laps - 1 ? 'last' : 'start');
  }

  /** Who is where, and who is next up the road or right behind. */
  rank(dt) {
    const g = this.placing;
    const order = this.rivals.order(this.phys);
    const at = order.findIndex((e) => e.player) + 1;
    g.held = at === g.at ? g.held + dt : 0;
    g.at = at;
    // Said aloud once a change of places has lasted: side by side it may flip many times a second.
    if (this.time > 6 && g.held > 0.9 && g.told !== at) {
      if (g.told) this.ui.notify(at === 1 ? 'You take the lead' : at < g.told ? `Up to ${ordinal(at)}` : `Down to ${ordinal(at)}`, 1300);
      g.told = at;
    } else if (this.time <= 6) g.told = at;
    if ((g.wait = (g.wait || 0) - dt) <= 0) {
      g.wait = 0.25;
      const next = order[at - 2] || order[1];
      const m = Math.abs(next.s - this.phys.s);
      g.note = this.time <= 0 || next.out ? '' : `${next.name} ${m < 10 ? `${Math.round(m)} m` : m < 1000 ? `${Math.round(m / 5) * 5} m` : `${(m / 1000).toFixed(1)} km`} ${at > 1 ? 'ahead' : 'behind'}`;
    }
    return g;
  }

  /** What happens to the rivals is seen, heard and felt from the player's car. */
  watch(dt) {
    const { rivals, phys, fx, sound, world } = this;
    const live = ['race', 'finished', 'wrecked'].includes(this.state);
    const cam = this.view.camera;
    const heard = [];
    for (const r of rivals.list) {
      const p = r.phys;
      const away = Math.hypot(p.x - phys.x, p.z - phys.z);
      const near = Math.max(0, 1 - away / 70);
      const ear = this.shoutAt.set(p.x, p.y + 0.6, p.z).applyMatrix4(cam.matrixWorldInverse);
      const d = Math.max(3, ear.length());
      const [dx, dz] = [(phys.x - p.x) / Math.max(away, 1), (phys.z - p.z) / Math.max(away, 1)];
      heard.push({ engine: r.engine, rpm: r.out ? 0 : p.rpm, throttle: r.out ? 0 : p.throttle, away: r.out ? 1e4 : d, side: (ear.x / d) * 0.9, closing: (p.vx - phys.vx) * dx + (p.vz - phys.vz) * dz });
      for (const e of p.events) {
        if (e.type !== 'wall' && e.type !== 'car') continue;
        const lx = e.at ? e.at[0] : (p.road.rx * Math.cos(p.heading) - p.road.rz * Math.sin(p.heading)) * e.side * 0.9;
        const lz = e.at ? e.at[1] : 1.2;
        const force = rivals.hurt(r, lx, lz, e.impact);
        if (r.hurt >= 1 && !r.out && live) {
          r.out = true;
          rivals.fleet.burn(r.i, true);
          p.vx *= 0.42;
          p.vz *= 0.42;
          this.blast(p, r.pose, r.dot, near);
          if (this.state === 'race') this.ui.notify(`${r.name} is out of the race`, 2000);
        }
        if (near <= 0) continue;
        if (e.impact > 1.5) sound.thud(e.impact * near * 0.6);
        const s = Math.sin(p.heading);
        const c = Math.cos(p.heading);
        fx.sparks(p.x + lx * c + lz * s, p.y, p.z - lx * s + lz * c, p.vx, p.vz, 4 + Math.round(Math.min(1, e.impact / 14) * 16));
        if (force > 0.1) world.breakables.spray(p.x + lx * c + lz * s, p.y + 0.6, p.z - lx * s + lz * c, p.vx * 0.7, p.vz * 0.7, Math.round(force * 12), [r.dot, '#1a1b1d'], { size: 0.06 });
      }
      p.events.length = 0;
      if (live && near > 0 && !r.out) fx.spray(dt, r.pose, p, r, 34);
    }
    sound.rivals(heard, this.state === 'race' ? 1 : this.state === 'finished' ? 0.6 : this.state === 'wrecked' ? 0.7 : 0, this.inside);
  }

  /** The car has run into standing water. */
  wade() {
    const { hit } = this.fx.water;
    if (!hit || this.state !== 'race') return;
    this.sound.splash(hit.force, hit.side, this.inside);
    if (hit.force > 0.35) {
      this.input.rumble(hit.force * 0.3, 0.2, 140);
      this.cam.bump(hit.force * 0.07);
    }
  }

  /** What the people at the roadside make of the driver: fresh dents and a place at the back get jokes, anything else cheers. */
  mood() {
    if (this.state === 'finished') return this.placing.at > 2 ? 'losing' : 'cheer';
    const losing = this.state === 'race' && this.time > 12 && this.placing.at > 2;
    // With both to laugh about, they take turns.
    if (this.damage.total > this.teased + 0.05 && !(losing && this.joked === 'hurt')) return 'hurt';
    return losing ? 'losing' : 'cheer';
  }

  /** The crowd is heard from where it stands, and what it calls is written over its heads. */
  cheer() {
    const { crowd } = this.world.kit;
    const cam = this.view.camera;
    const at = this.shoutAt.copy(crowd.center).applyMatrix4(cam.matrixWorldInverse);
    const loud = { race: 1, finished: 0.7, wrecked: 0.8 }[this.state] ?? 0;
    const moving = this.state === 'finished' || this.phys.speed > 6;
    const mood = this.mood();
    const text = this.sound.crowd(crowd.level, (at.x / Math.max(4, at.length())) * 0.9, this.inside, loud, moving, mood);
    if (text) this.joked = mood;
    if (text && mood === 'hurt') this.teased = this.damage.total;
    if (!text || this.state !== 'race' || at.z > -4) return;
    at.applyMatrix4(cam.projectionMatrix);
    if (Math.abs(at.x) < 0.96 && Math.abs(at.y) < 0.8) this.ui.shout(text, (at.x + 1) / 2, (1 - at.y) / 2);
  }

  /** Something at the roadside broke against the car. */
  smash(h) {
    const { phys, damage } = this;
    const v = phys.speed;
    phys.vx *= 1 - h.slow;
    phys.vz *= 1 - h.slow;
    if (h.fixed) phys.give(h.side);
    this.sound.smash(h.sound, v);
    this.lampLight.changed(h.x, h.z);
    this.cam.bump(0.08 + h.slow * 3);
    if (h.sound === 'concrete') this.fx.dust(h.x, h.y, h.z, phys.vx, phys.vz, 7);
    else if (h.sound === 'metal' || h.sound === 'pole') this.fx.sparks(h.x, h.y, h.z, phys.vx * 0.6, phys.vz * 0.6, h.sound === 'pole' ? 26 : 9);
    if (h.sound === 'pole' && this.touch) navigator.vibrate?.(60);
    // Where on the car it struck: in line with the object, at the front corner.
    const dx = h.x - phys.x;
    const dz = h.z - phys.z;
    const s = Math.sin(phys.heading);
    const c = Math.cos(phys.heading);
    const x = Math.max(-0.9, Math.min(0.9, dx * c - dz * s));
    const z = Math.max(-2.1, Math.min(2.1, dx * s + dz * c));
    this.hurt(x, Math.abs(x) > 0.85 ? z : Math.sign(z || 1) * 2.15, h.hurt > 0 ? 2.4 + h.hurt * (v / 28) : 0, h.sound === 'pole' ? 0.7 : 0.45);
  }

  /** The car takes a blow at x, z (metres to its left, metres ahead). */
  hurt(x, z, impact, y = 0.6) {
    const { damage, car, phys } = this;
    const before = { ...damage };
    const force = damage.hit(x, z, impact);
    if (!force) return;
    car.panels.dent(x, y, z, force);
    let glass = damage.crack > before.crack + 0.05;
    for (const k of ['headL', 'headR', 'tailL', 'tailR']) {
      if (!before[k] || damage[k]) continue;
      glass = true;
      const [lx, lz] = [k.endsWith('L') ? 0.56 : -0.56, k.startsWith('head') ? 2.15 : -2.2];
      const s = Math.sin(phys.heading);
      const c = Math.cos(phys.heading);
      this.world.breakables.spray(phys.x + lx * c + lz * s, phys.y + 0.6, phys.z - lx * s + lz * c, phys.vx * 0.8, phys.vz * 0.8, 9, k.startsWith('head') ? ['#e8f1f6', '#cfdde6'] : ['#c4120a', '#7c0b06'], { size: 0.05 });
    }
    if (glass) this.sound.glass();
    for (const k of ['wing', 'mirrorL', 'mirrorR']) {
      if (damage[k]) continue;
      const piece = car.detach(k);
      if (!piece) continue;
      const out = k === 'wing' ? 0 : k === 'mirrorL' ? 2.5 : -2.5;
      this.world.breakables.toss(piece.mesh, piece.half, {
        x: phys.vx * 0.72 + Math.cos(phys.heading) * out, y: 3.2, z: phys.vz * 0.72 - Math.sin(phys.heading) * out, floor: phys.y,
      });
    }
    // A hard blow also chips the paint.
    if (force > 0.15) {
      const s = Math.sin(phys.heading);
      const c = Math.cos(phys.heading);
      this.world.breakables.spray(phys.x + x * c + z * s, phys.y + 0.6, phys.z - x * s + z * c, phys.vx * 0.7, phys.vz * 0.7, Math.round(force * 14), [`#${car.paint.color.getHexString()}`, '#1a1b1d'], { size: 0.06 });
    }
    phys.power = damage.power;
    phys.pull = damage.pull;
    car.setDamage(damage);
    this.ui.damage(damage);
    if (damage.total >= 1) this.wreck();
    else if (force > 0.55) this.ui.notify('Heavy damage', 1200);
  }

  /** Smoke from the player's engine and from wrecked traffic. */
  fumes(dt) {
    const { damage, phys, fx, traffic, track } = this;
    this.fumeAcc = (this.fumeAcc || 0) + dt * 30;
    while (this.fumeAcc > 1) {
      this.fumeAcc -= 1;
      if (this.state !== 'wrecked' && Math.random() < damage.smoke) {
        // The engine sits behind the seats; in the cockpit its smoke stays out of sight.
        fx.fume(phys.x - Math.sin(phys.heading) * 1.4, phys.y + 1, phys.z - Math.cos(phys.heading) * 1.4, phys.vx, phys.vz, damage.smoke);
      }
      for (const c of traffic.cars) {
        if (c.wreck < 0.4 || Math.random() > c.wreck * 0.5) continue;
        const p = track.C.at(c.s + (c.dent[1] > 0 ? c.type.length * 0.4 : -c.type.length * 0.3), c.lat);
        fx.fume(p.x, p.y + 0.9, p.z, 0, 0, c.wreck * 0.7);
      }
    }
  }

  events() {
    const { phys, sound, fx, cam } = this;
    for (const e of phys.events) {
      if (e.type === 'wall' || e.type === 'car') {
        const k = Math.min(1, e.impact / 14);
        sound.thud(e.impact);
        this.input.rumble(0.3 + e.impact / 16, 0.4, 160 + Math.min(260, e.impact * 16));
        cam.bump(0.2 + k);
        const sx = phys.road.rx * e.side;
        const sz = phys.road.rz * e.side;
        fx.sparks(phys.x + sx, phys.y, phys.z + sz, phys.vx, phys.vz, 6 + Math.round(k * 24));
        if (k > 0.5 && this.touch) navigator.vibrate?.(40);
        if (e.type === 'wall') {
          const broke = this.world.breakables.crash(phys, e.impact, e.side);
          for (const h of broke) {
            sound.smash(h.sound, phys.speed);
            this.lampLight.changed(h.x, h.z);
            if (h.sound === 'concrete') fx.dust(h.x, h.y, h.z, phys.vx, phys.vz, 9);
            if (h.fixed) phys.give(e.side);
          }
          // Turn "to the right of the road" into the car's own directions to find the corner that hit.
          const s = Math.sin(phys.heading);
          const c = Math.cos(phys.heading);
          const lx = sx * c - sz * s;
          const lz = sx * s + sz * c;
          const lead = Math.abs(lz) > 0.12 ? Math.sign(lz) * 2.05 : Math.sign(phys.vf || 1) * 1.2;
          this.hurt(Math.sign(lx) * (Math.abs(lz) > 0.75 ? 0.3 : 0.88), lead, e.impact * 0.9);
        } else if (e.at) this.hurt(e.at[0], e.at[1], e.impact);
      } else if (e.type === 'nearMiss') {
        this.ui.notify('Near miss, nitro up');
        sound.horn();
      } else if (e.type === 'driftEnd') this.ui.driftResult(e.points);
      else if (e.type === 'shift') this.car.design.electric || sound.shift();
      else if (e.type === 'pothole') {
        sound.thud(2 + e.impact * 5);
        if (this.weather.wet > 0.45) fx.water.burst(this.pose, phys, e.side, Math.min(1, 0.35 + e.impact));
        this.input.rumble(0.25 + e.impact * 0.5, 0.3, 130);
        cam.bump(0.1 + e.impact * 0.28);
      } else if (e.type === 'kerb') {
        sound.thud(3);
        cam.bump(0.12);
      }
    }
    phys.events.length = 0;
    if (phys.scrape > 0.6 && phys.speed > 12 && Math.random() < 0.5) {
      const side = Math.sign(phys.lat);
      fx.sparks(phys.x + phys.road.rx * side, phys.y, phys.z + phys.road.rz * side, phys.vx, phys.vz, 2);
    }
  }

  /** Moves the player in or out of the driver's seat and keeps the instruments alive. */
  seat(dt) {
    const inside = this.cam.inside && (this.state === 'race' || this.state === 'paused');
    if (this.inside !== inside) {
      this.inside = inside;
      this.cockpit.setVisible(inside);
      this.car.setInside(inside);
      document.body.classList.toggle('inside', inside);
    }
    if (!inside || !dt) return;
    const { now, wet, kind } = this.weather;
    this.sky ??= new THREE.Color();
    this.sky.copy(now.hemiSky).multiplyScalar(now.hemi * 0.55);
    this.cockpit.update({
      phys: this.phys, dt, clock: this.clock, lamps: this.lamps, dark: now.headlight, rain: Math.min(1, (now.rain + now.snow * 0.3 + now.hail * 0.2) * this.shelter + (now.rain > 0.02 ? this.fx.water.glass * 0.8 : 0)), wet,
      signal: this.signal.side, blinkOn: this.signal.on, damage: this.damage, light: this.sky,
      weather: kind === 'front' ? 'Dust storm' : WEATHERS[kind] || '', ice: Math.max(this.weather.lying.cover, this.weather.lying.stones),
    });
  }

  /** The rivals and traffic nearest to a place. */
  neighbours({ x, z }, count) {
    const d = (c) => (c.x - x) ** 2 + (c.z - z) ** 2;
    return [...this.rivals.near(x, z, 90).map((r) => r.at), ...this.traffic.nearest(x, z, count)].sort((a, b) => d(a) - d(b)).slice(0, count);
  }

  /** The toy train is heard from where it is, and announced where it is about to cross the road. */
  railway(dt) {
    const { trains, phys } = this;
    for (const e of trains.events) {
      const { x, z } = e.t.cars[0].at;
      const near = Math.max(0, 1 - Math.hypot(x - phys.x, z - phys.z) / 420) ** 1.5;
      if (this.state === 'race') this.sound.whistle(near, e.t === trains.steam);
    }
    trains.events.length = 0;
    const { ps } = phys.road;
    const next = this.state === 'race' && trains.plan.crossings.find(([a, b]) => ps < b && ps > a - 260);
    if (next && trains.onCrossing(next)) {
      if (this.crossing !== next) this.ui.notify('Toy train on the crossing', 1800);
      this.crossing = next;
      this.ding = (this.ding || 0) - dt;
      if (this.ding <= 0) {
        this.ding = 0.5;
        this.sound.bell(Math.max(0.1, 1 - Math.abs(next[0] - ps) / 280));
      }
    } else if (!next) this.crossing = null;
  }

  /** Banks of fog drift across a mountain road, and yellow lamps cut through them. */
  banks(ps) {
    const { now } = this.weather;
    if (now.banks > 0.01 || this.banked) {
      const thick = 1 + (this.world.fogBank(ps, this.clock) - 1) * now.banks;
      this.view.scene.fog.density = now.fogDensity * thick;
      this.banked = now.banks > 0.01;
    }
    const yellow = now.fogLamps || 0;
    if (yellow === this.yellow) return;
    this.yellow = yellow;
    shared.uBeamColor?.value.setRGB(1 + 0.9 * yellow, 0.95 + 0.25 * yellow, 0.86 - 0.6 * yellow);
    this.car.beam.material.color.setRGB(1, 0.87 - 0.27 * yellow, 0.63 - 0.5 * yellow);
  }

  // ------------------------------------------------------------ frame

  frame(dt) {
    const { phys, pose, state } = this;
    const turn = this.upright && state === 'race';
    if (this.ui.rotate.hidden === turn) this.ui.rotate.hidden = !turn;
    const live = (state === 'race' && !turn) || state === 'finished' || state === 'wrecked';
    if (state === 'wrecked') {
      // The first moment of the blast is seen in slow motion.
      this.blastAt = (this.blastAt || 0) + dt;
      if (this.blastAt < 1.5) dt *= 0.38;
      else if (this.blastAt > WRECK_SHEET && !this.over) this.gameOver();
    } else this.blastAt = 0;
    this.input.poll(state !== 'race');
    if (live) {
      this.clock += dt;
      this.acc += dt;
      while (this.acc >= STEP) {
        this.acc -= STEP;
        this.step(STEP);
        if (this.state !== state && this.state !== 'finished' && this.state !== 'wrecked') break;
      }
      phys.snapshot(this.acc / STEP, pose);
      this.events();
    } else if (state === 'menu') {
      this.clock += dt;
      phys.snapshot(1, pose);
    }

    const shown = live || state === 'menu' ? dt : 0;
    if (shown) {
      this.blow(dt);
      this.blink(dt);
      this.world.breakables.update(dt);
      this.fumes(dt);
      this.burning(dt);
    }
    this.car.update(pose, shown, this.signal.on ? this.signal.side : 0);
    this.traffic.clock = this.clock;
    this.traffic.render(live ? this.acc : 0);
    this.rivals.render(live ? this.acc / STEP : 1, shown, { lamps: this.weather.now.headlight > 0.3, dark: this.weather.now.headlight });
    this.trains?.render(shown, this.clock, this.wind, this.view.camera, this.view.drawHeight);
    if (shown && this.trains) this.railway(dt);
    if (shown) this.watch(dt);
    if (state === 'finished') {
      // The sheet fills in as the others come home.
      const home = this.rivals.list.filter((r) => r.time !== null || r.out).length;
      if (home !== this.ranked) this.ui.standings(this.rivals.order(phys, this.finalTime));
      this.ranked = home;
    }
    if (shown) {
      this.fx.update(dt, this.clock, pose, phys, { wet: this.weather.wet, half: this.track.half, lamps: this.weather.now.lamps });
      this.wade();
    }

    if (this.state === 'menu') this.cam.menu(pose, dt, this.ui.room(this.clock));
    else if (this.state === 'finished') this.cam.menu(pose, dt);
    else if (this.state === 'wrecked') this.cam.wreck(pose, dt, this.blastAt, this.clock);
    else if (this.state === 'race') this.cam.drive(pose, phys, dt, this.clock, this.car.body);
    this.seat(shown);

    const { ps } = phys.road;
    if (this.track.hills) this.banks(ps);
    this.world.update(this.clock, ps, this.view.camera, Object.assign(this.star, { x: pose.x, y: pose.y, z: pose.z, s: ps }));
    this.air.follow(pose.x, pose.y, pose.z, pose.heading);
    this.lampLight.update(phys.road, this.weather.now.lamps);
    this.lampLight.boxes([Object.assign(this.own, { x: pose.x, y: pose.y, z: pose.z, heading: pose.heading }), ...this.neighbours(pose, 3)]);
    this.fx.setViewport(this.view.drawHeight, this.view.camera.fov);
    shared.uTime.value = this.clock % 3600;
    const beam = this.lamps ? (0.12 + 0.88 * this.weather.now.headlight) * this.car.beamLeft : 0;
    const { headL, headR } = this.car.ok;
    this.lampLight.beam(pose, beam, headL === headR ? 0 : headL ? 0.56 : -0.56);
    this.ambient.update({ fall: this.weather.now.fall, time: this.clock % 3600, dt: shown, scale: this.fx.viewScale, vx: phys.vx, vz: phys.vz, wind: this.wind, shelter: this.shelter, beam, pose });
    this.sound.update(phys, this.state === 'race' ? 1 : this.state === 'finished' ? 0.45 : 0, { rain: this.weather.now.rain * (0.3 + 0.7 * this.shelter), wind: this.weather.gust, wet: this.weather.wet, hail: this.weather.now.hail * this.shelter, water: this.fx.water.depth, inside: this.inside });

    this.cheer(dt);
    if (this.state === 'race') {
      const v = Math.min(1, phys.speed / 76);
      const target = (Math.max(0, v - 0.45) * 0.9 + (phys.nitroOn ? 0.6 : 0)) * (this.inside ? 0.35 : 1);
      this.view.speed += (target - this.view.speed) * Math.min(1, dt * 5);
      this.ui.update({ time: this.time, car: phys, progress: this.track.progress(phys.s), lap: this.track.lapOf(phys.s), driftRun: phys.driftRun, place: this.rank(dt), rivals: this.rivals.list });
    } else this.view.speed = 0;
    // Where the cars round about have moved since the last picture, for the motion blur.
    const movers = this.neighbours(pose, 6);
    for (const c of movers) {
      [c.dx, c.dz] = c.seen === this.view.frame - 1 ? [c.x - c.px, c.z - c.pz] : [0, 0];
      Object.assign(c, { px: c.x, pz: c.z, seen: this.view.frame });
    }
    this.view.frame++;
    this.view.render({
      yellow: this.yellow, dt, movers, sun: this.air.sun, pose, beam: beam * (this.inside ? 0.5 : 1), // less glare for eyes right behind the lamps
      lamps: this.weather.now.halo > 0.05 ? this.world.lampsNear(phys.road, MAX_LAMPS) : [],
    });
  }
}

const game = new Game();
if (new URLSearchParams(location.search).has('debug')) {
  window.rush = game;
  game.debug = true;
}
game.boot().catch((err) => {
  console.error(err);
  document.getElementById('loadText').textContent = /webgl/i.test(err.message)
    ? 'This browser could not start WebGL. Turn on hardware acceleration, or try the latest Chrome, Edge, Firefox or Safari.'
    : `The game could not start: ${err.message}`;
});
