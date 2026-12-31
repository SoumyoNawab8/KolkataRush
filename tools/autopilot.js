// Test driver: load the game with ?debug, import this from the console, and it laps the track.
//   (await import('/tools/autopilot.js')).attach(rush)
export function attach(game, { aggression = 1, drift = false } = {}) {
  const { track } = game;
  const wide = track.half / 8; // lanes below are those of a carriageway sixteen metres wide
  let lane = -1.75 * wide;
  game.autopilot = (p) => {
    const v = Math.max(p.speed, 5);
    // Pick the lane with the most room ahead.
    let best = -Infinity;
    let free = 90; // how fast whatever is ahead in that lane allows
    for (const l of track.open ? [-3.6, -1.6, 0, 1.6, 3.6] : [-5.25, -1.75, 1.75, 5.25]) {
      let room = 160;
      let hold = 90;
      for (const c of [...game.traffic.cars, ...game.traffic.extra]) {
        const ds = track.gap(p.s, c.s);
        // Where a train will be by the time the car gets there, and how soon that is for what comes the other way.
        const at = c.type.train ? c.lat + c.vLat * Math.min(3, Math.max(0, ds) / v) : c.lat;
        const long = c.type.train ? 8 : 5;
        if (ds > -long && ds < 220 && Math.abs(at - l) < c.type.width / 2 + (track.open ? 1.2 : 1.5)) {
          room = Math.min(room, c.way < 0 ? (ds * v) / (v + c.speed) : ds);
          if (track.open && ds > 0) hold = Math.min(hold, (c.way < 0 || c.type.train ? 0 : c.speed) + Math.sqrt(Math.max(0, ds - 9) * 17));
        }
      }
      for (const r of game.rivals?.phys || []) {
        const ds = track.gap(p.s, r.s);
        if (ds > -5 && ds < 60 && Math.abs(r.lat - l) < 2.3) room = Math.min(room, Math.max(0, ds) + Math.max(0, r.speed - v + 4) * 12);
      }
      const score = room - Math.abs(l - p.lat) * 5 - Math.abs(l) * 1.5;
      if (score > best + (l === lane ? -8 : 0)) {
        best = score;
        lane = l;
        free = hold;
      }
    }
    const tight = Math.abs(p.road.k) > 0.05 || Math.abs(track.C.at(p.s + 9 + v * 0.42).k) > 0.05;
    if (tight && !track.open) lane = -1.75;
    const t = track.C.at(p.s + (Math.abs(p.road.k) > 0.05 ? 5 + v * 0.2 : 9 + v * 0.42), lane);
    let d = Math.atan2(t.x - p.x, t.z - p.z) - p.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    let vmax = free;
    for (let a = 0; a < v * 1.8; a += 8) {
      const k = Math.abs(track.C.at(p.s + a).k);
      vmax = Math.min(vmax, Math.sqrt((17 * aggression) / Math.max(k, 1e-4) + a * 18));
    }
    return {
      steer: Math.max(-1, Math.min(1, -d * 3.4)),
      gas: v < vmax ? 1 : 0,
      brake: v > vmax + 2 ? 1 : 0,
      handbrake: drift && Math.abs(track.C.at(p.s + 15).k) > 0.0065 ? 1 : 0,
      nitro: v < vmax - 6 && p.nitro > 0.15 && Math.abs(d) < 0.08 ? 1 : 0,
    };
  };
  /** Place on the circuit for an arc length of the map survey: dir 1 on the way out, -1 on the way home. */
  game.at = (ref, dir = 1) => track.onto(track.sOf(ref), dir);
  /** Advances the simulation without drawing until arc length s (or the finish). */
  game.skipTo = (s) => {
    let n = 0;
    while (game.phys.s < s && game.state === 'race' && n++ < 120 * 1500) {
      game.step(1 / 120);
      game.phys.events.length = 0;
    }
    game.cam.snap({ heading: game.phys.heading });
    return { s: game.phys.s, t: game.time, kmh: game.phys.speed * 3.6 };
  };
  const live = game.frame.bind(game);
  /** Fast-forwards to s, plays a few real frames there, then freezes the picture for inspection. */
  game.showAt = (s, { frames = 50, time, weather, orbit = null } = {}) => {
    if (weather) game.settings.weather = weather;
    if ((time && time !== game.settings.time) || weather) {
      if (time) game.settings.time = time;
      game.applyTime();
    }
    if (game.state !== 'race' || game.phys.s > s) game.start();
    game.frame = () => {};
    const r = game.skipTo(s);
    for (let i = 0; i < frames; i++) live(1 / 60);
    if (orbit) {
      const c = game.view.camera;
      const p = game.phys;
      const h = p.heading + orbit.yaw;
      c.position.set(p.x + Math.sin(h) * orbit.d, p.y + orbit.h, p.z + Math.cos(h) * orbit.d);
      c.fov = orbit.fov || 50;
      c.updateProjectionMatrix();
      c.lookAt(p.x + Math.sin(p.heading) * (orbit.ahead || 0), p.y + (orbit.up ?? 0.6), p.z + Math.cos(p.heading) * (orbit.ahead || 0));
      game.view.speed = 0;
      game.view.render();
    }
    return r;
  };
  game.unfreeze = () => (game.frame = live);
  /** Puts the car down at s in the given light and weather, runs some frames and freezes. */
  game.place = (s, { lat = -1.75, time, weather, frames = 4, speed = 0, rivals = false } = {}) => {
    game.frame = () => {};
    if (time) game.settings.time = time;
    if (weather) game.settings.weather = weather;
    if (time || weather) game.applyTime();
    game.start();
    game.countdown = -2;
    if (weather) game.weather.choose(game.settings.time, weather);
    game.phys.reset(s, lat);
    game.traffic.reset(game.phys);
    game.nextCp = game.course.findIndex((c) => c.s > s);
    game.lapStart = 0;
    if (rivals) game.rivals.reset(s);
    game.phys.vx = Math.sin(game.phys.heading) * speed;
    game.phys.vz = Math.cos(game.phys.heading) * speed;
    game.phys.snapshot(1, game.pose);
    game.cam.snap(game.pose);
    for (let i = 0; i < frames; i++) live(1 / 60);
  };
  game.live = (frames = 1, dt = 1 / 60) => {
    for (let i = 0; i < frames; i++) live(dt);
  };
  /** Where a frame goes: milliseconds of processor and graphics time for every pass, over n frames. */
  game.profile = async (n = 20) => {
    const r = game.view.renderer;
    const gl = r.getContext();
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const sums = {};
    const asked = [];
    const draw = r.render;
    r.render = function (scene, camera) {
      const target = r.getRenderTarget();
      const m = scene.material;
      const name = m ? `post ${m.name || m.fragmentShader.length}` : target ? `scene ${target.width}x${target.height}` : 'scene';
      const e = (sums[name] ??= { cpu: 0, gpu: 0, calls: 0 });
      const k = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, k);
      const t = performance.now();
      draw.call(this, scene, camera);
      e.cpu += performance.now() - t;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      asked.push([k, e]);
      e.calls += r.info.render.calls;
    };
    let cpu = 0;
    for (let i = 0; i < n; i++) {
      gl.finish();
      const t = performance.now();
      live(1 / 60);
      cpu += performance.now() - t;
    }
    delete r.render;
    r.render = draw;
    gl.finish();
    await new Promise((f) => setTimeout(f, 300));
    let gpu = 0;
    for (const [k, e] of asked) {
      const ms = gl.getQueryParameter(k, gl.QUERY_RESULT) / 1e6;
      e.gpu += ms;
      gpu += ms;
    }
    const f = (x) => +(x / n).toFixed(2);
    return { cpu: f(cpu), gpu: f(gpu), ...Object.fromEntries(Object.entries(sums).map(([k, e]) => [k, `cpu ${f(e.cpu)} gpu ${f(e.gpu)} calls ${f(e.calls)}`])) };
  };
  /** Free camera: pos is [lat, up] at s, look is [ahead, lat, up]; s is metres along the circuit. */
  game.shot = (s, pos, look, { fov = 74, ...o } = {}) => {
    game.place(s, o);
    const c = game.view.camera;
    c.fov = fov;
    c.updateProjectionMatrix();
    const a = track.C.at(s, pos[0]);
    const b = track.C.at(s + look[0], look[1]);
    c.position.set(a.x, a.y + pos[1], a.z);
    c.lookAt(b.x, a.y + look[2], b.z);
    game.view.speed = 0;
    c.updateMatrixWorld();
    game.world.kit.crowd.last.set(1e9, 0, 0);
    game.world.update(game.clock, a.ps, c, game.star);
    for (let i = 0; i < 3; i++) game.view.render();
    return s;
  };
  /** Several shots on one sheet: [[label, () => rush.shot(...)], ...]. Shown over the page until rush.sheet() is called without any. */
  game.sheet = (list, { cols = 2, width = 600 } = {}) => {
    document.getElementById('sheet')?.remove();
    if (!list) return;
    const c = document.createElement('canvas');
    c.id = 'sheet';
    const src = game.view.renderer.domElement;
    const h = Math.round((width * src.height) / src.width);
    c.width = cols * width;
    c.height = Math.ceil(list.length / cols) * h;
    c.style.cssText = 'position:fixed;left:0;top:0;width:100vw;z-index:99;visibility:visible';
    const g = c.getContext('2d');
    g.font = '600 18px sans-serif';
    list.forEach(([label, f], i) => {
      f();
      const x = (i % cols) * width;
      const y = Math.floor(i / cols) * h;
      g.drawImage(src, x, y, width, h);
      g.fillStyle = '#000';
      g.fillText(label, x + 11, y + 23);
      g.fillStyle = '#fff';
      g.fillText(label, x + 10, y + 22);
    });
    document.body.append(c);
  };
  /** Waits for the menu, then hides the page over the canvas so that screenshots show only the picture. */
  game.bare = (on = true) => document.querySelectorAll('body > *:not(canvas):not(script)').forEach((e) => (e.style.visibility = on ? 'hidden' : ''));
  /** Materials whose shader did not compile. */
  game.broken = () => game.view.renderer.info.programs.filter((p) => p.diagnostics && !p.diagnostics.runnable).map((p) => `${p.name}: ${p.diagnostics.vertexShader.log}${p.diagnostics.fragmentShader.log}`.slice(0, 700));
  /** Milliseconds per drawn frame, with the graphics card made to finish. */
  game.flow = (n = 60) => {
    const g = game.view.renderer.getContext();
    const p = new Uint8Array(4);
    const wait = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, p);
    wait();
    const t = performance.now();
    for (let i = 0; i < n; i++) game.view.render();
    wait();
    return +((performance.now() - t) / n).toFixed(1);
  };
}
