// All sound but the crowd's voices is synthesised with the Web Audio API. Nothing is created until unlock() runs inside
// the player's first tap or click, which is what iOS Safari and Chrome require.

import { crowdVoices, shout, street } from './cheer.js';

const smooth = (param, v, t, k = 0.03) => param.setTargetAtTime(v, t, k);

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.gear = 1;
    this.engine = { type: 'sawtooth', pitch: 1 }; // of the player's car
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.#build();
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  #build() {
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    this.master.connect(comp).connect(c.destination);

    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // Engine: detuned saws for body, a square sub for weight, shaped and filtered by load.
    const shaper = c.createWaveShaper();
    const curve = new Float32Array(257);
    for (let i = 0; i < 257; i++) curve[i] = Math.tanh(((i - 128) / 128) * 2.6);
    shaper.curve = curve;
    this.engineFilter = c.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.Q.value = 1.4;
    this.engineGain = c.createGain();
    this.engineGain.gain.value = 0;
    const mix = c.createGain();
    mix.gain.value = 0.5;
    this.osc = [
      ['sawtooth', 1, 0.5, 0], ['sawtooth', 1.005, 0.4, 9], ['square', 0.5, 0.42, 0], ['sawtooth', 2.01, 0.16, -6],
    ].map(([type, ratio, gain, detune]) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.detune.value = detune;
      g.gain.value = gain;
      o.connect(g).connect(mix);
      o.start();
      return { o, ratio, type };
    });
    mix.connect(shaper).connect(this.engineFilter).connect(this.engineGain).connect(this.master);

    this.intake = this.#loop('bandpass', 900, 0.8);
    this.wind = this.#loop('highpass', 1400, 0.4);
    this.tyres = this.#loop('bandpass', 1050, 7);
    this.tyres2 = this.#loop('bandpass', 1720, 9);
    this.boost = this.#loop('bandpass', 600, 0.9);
    this.scrape = this.#loop('bandpass', 2600, 1.5);
    this.rain = this.#loop('highpass', 3200, 0.3);
    this.patter = this.#loop('bandpass', 950, 0.6);
    this.gale = this.#loop('bandpass', 420, 2.6);
    this.spray = this.#loop('bandpass', 5200, 0.7);
    this.wade = this.#loop('bandpass', 1500, 0.5);
    this.others = [];
    this.splashes = [0, 1, 2, 3].map(() => this.#pour());
    this.lastSplash = 0;

    // The crowd: everything it does goes through one fader, one place in the stereo picture and one filter.
    this.fans = c.createGain();
    this.fans.gain.value = 0;
    this.fansTone = c.createBiquadFilter();
    this.fansTone.type = 'lowpass';
    this.fansTone.frequency.value = 9000;
    this.fansSide = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    this.fans.connect(this.fansTone).connect(this.fansSide).connect(this.master);
    this.nextCall = 0;
    this.decks = {}; // calls of each mood still to come before any is heard again
    crowdVoices(c).then((v) => {
      this.voices = v;
      this.fansStreet = street(c, this.fans);
      for (const [buffer, gain, to] of [[v.claps, 0.3, this.fans], [v.babble, 0.1, this.fansStreet]]) {
        if (!buffer) continue;
        const s = c.createBufferSource();
        const g = c.createGain();
        s.buffer = buffer;
        s.loop = true;
        g.gain.value = gain;
        s.connect(g).connect(to);
        s.start(0, Math.random() * 4);
      }
    });
  }

  /**
   * The people at the roadside. level 0..1, side -1 left to 1 right. mood: 'cheer', or what they make fun of, 'hurt' or 'losing'.
   * Returns what they have just begun to call, if anything.
   */
  crowd(level, side, inside, loud, moving, mood = 'cheer') {
    if (!this.ctx || this.ctx.state !== 'running' || !this.voices) return null;
    const c = this.ctx;
    const t = c.currentTime;
    smooth(this.fans.gain, Math.sqrt(level) * loud * (inside ? 0.5 : 0.85), t, 0.09);
    smooth(this.fansTone.frequency, (inside ? 1500 : 3500) + level * (inside ? 1800 : 7500), t, 0.1);
    if (this.fansSide.pan) smooth(this.fansSide.pan, Math.max(-0.85, Math.min(0.85, side)), t, 0.07);
    // A group calls once as the car goes by, some not at all, and never within a quarter of a minute of the last.
    if (level < 0.04) this.group = null;
    else if (level > 0.07 && !this.group) this.group = { near: 0.1 + Math.random() * 0.3, done: mood === 'cheer' && Math.random() < 0.25 };
    if (!this.group || this.group.done || !moving || loud < 0.1 || level < this.group.near || t < this.nextCall) return null;
    this.group.done = true;
    const { calls } = this.voices;
    const deck = (this.decks[mood] ??= []);
    if (!deck.length) deck.push(...calls.filter((k) => k.mood === mood && k !== this.lastCall).sort(() => Math.random() - 0.5));
    this.lastCall = deck.pop();
    if (!this.lastCall) return null;
    const { takes, text } = this.lastCall;
    // Everybody cheers, but a joke is one man's.
    if (takes.length) shout(c, this.fansStreet, takes, mood === 'cheer' ? undefined : 1);
    this.nextCall = t + (mood === 'cheer' ? 15 : 11) + Math.random() * 10;
    return text;
  }

  #loop(type, freq, q) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.value = 0;
    s.connect(f).connect(g).connect(this.master);
    s.start(0, Math.random());
    return { f, g };
  }

  /** A rival's engine: two voices through one filter, placed left or right. */
  #motor(engine) {
    const { type, pitch } = engine;
    const c = this.ctx;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 1.1;
    const g = c.createGain();
    g.gain.value = 0;
    const side = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    const osc = [[1, 0.6, type], [type === 'triangle' ? 1.5 : 0.5, 0.4, type === 'triangle' ? 'sine' : 'square']].map(([ratio, gain, wave]) => {
      const o = c.createOscillator();
      const k = c.createGain();
      o.type = wave;
      o.detune.value = (Math.random() - 0.5) * 24;
      k.gain.value = gain;
      o.connect(k).connect(f);
      o.start();
      return { o, ratio };
    });
    f.connect(g).connect(side).connect(this.master);
    return { f, g, side, osc, pitch, engine };
  }

  /** cars: [{ engine, rpm, throttle, away: metres, side: -1..1, closing: m/s towards the ear }]. */
  rivals(cars, level, inside) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    cars.forEach((c, i) => {
      let m = this.others[i];
      if (m?.engine !== c.engine) {
        // Another car in this place.
        if (m) {
          for (const { o } of m.osc) o.stop();
          m.side.disconnect();
        }
        m = this.others[i] = this.#motor(c.engine);
      }
      const near = 1 / (1 + (c.away / 9) ** 2);
      const doppler = 340 / (340 - Math.max(-90, Math.min(90, c.closing)));
      for (const { o, ratio } of m.osc) smooth(o.frequency, (44 + c.rpm * 172) * m.pitch * ratio * doppler, t, 0.04);
      smooth(m.f.frequency, (300 + c.rpm * 1500 + c.throttle * 1500 + (m.pitch > 2 ? 900 : 0)) * (inside ? 0.45 : 1), t, 0.05);
      smooth(m.g.gain, near < 0.004 ? 0 : level * near * (0.09 + c.throttle * 0.1) * (inside ? 0.7 : 1), t, 0.06);
      if (m.side.pan) smooth(m.side.pan, Math.max(-0.85, Math.min(0.85, c.side)), t, 0.06);
    });
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) smooth(this.master.gain, m ? 0 : 0.8, this.ctx.currentTime);
  }

  /** Called every frame with the car's state; level fades everything for menus and pause. */
  update(p, level, { rain = 0, wind = 0, wet = 0, hail = 0, water = 0, inside = false } = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (this.fitted !== this.engine) {
      // Electric motors whine, without the edge of the exhaust.
      for (const x of this.osc) x.o.type = this.engine.type === 'sawtooth' ? x.type : 'sine';
      this.fitted = this.engine;
    }
    const { pitch } = this.engine;
    const f = (42 + p.rpm * 175) * pitch;
    for (const { o, ratio } of this.osc) smooth(o.frequency, f * ratio, t, 0.02);
    // From inside the cabin the engine is duller and the wind is shut out.
    smooth(this.engineFilter.frequency, (260 + p.rpm * 1500 + p.throttle * 1500 + (p.nitroOn ? 900 : 0) + (pitch > 2 ? 900 : 0)) * (inside ? 0.6 : 1), t);
    smooth(this.engineGain.gain, level * (0.085 + p.throttle * 0.11 + p.rpm * 0.04), t);
    smooth(this.intake.f.frequency, 500 + p.rpm * 1500, t);
    smooth(this.intake.g.gain, level * p.throttle * p.rpm * 0.06, t);
    const v = Math.min(1, p.speed / 75);
    smooth(this.wind.g.gain, level * v * v * (inside ? 0.06 : 0.13), t);
    // Weather is heard in the menu too. On the roof of the car rain drums lower and louder.
    const air = 0.35 + 0.65 * level;
    smooth(this.rain.g.gain, air * rain * (inside ? 0.05 : 0.13), t, 0.4);
    smooth(this.patter.f.frequency, inside ? 520 : 950, t, 0.2);
    smooth(this.patter.g.gain, air * rain * (inside ? 0.34 : 0.15), t, 0.4);
    // Hail: every stone on the roof is heard by itself.
    if (hail > 0.05 && Math.random() < hail * 0.5) this.#burst(1800 + Math.random() * (inside ? 1400 : 4200), 0.02 + Math.random() * 0.04, air * hail * (inside ? 0.3 : 0.16) * (0.3 + Math.random()), 'bandpass');
    smooth(this.gale.f.frequency, 260 + wind * 420, t, 0.4);
    smooth(this.gale.g.gain, air * wind * wind * (inside ? 0.16 : 0.34), t, 0.3);
    smooth(this.spray.g.gain, level * Math.max(0, wet - 0.4) * v * (inside ? 0.05 : 0.12), t, 0.1);
    smooth(this.wade.f.frequency, (inside ? 520 : 1100) + v * 900, t, 0.1);
    smooth(this.wade.g.gain, level * water * (inside ? 0.3 : 0.24), t, 0.05);
    const slide = p.drifting ? Math.min(1, Math.abs(p.slip) * 2.4) : p.braking && p.speed > 16 ? 0.28 : 0;
    smooth(this.tyres.f.frequency, 860 + v * 380 + Math.sin(t * 23) * 45, t);
    smooth(this.tyres.g.gain, level * slide * 0.62, t, 0.05);
    smooth(this.tyres2.g.gain, level * slide * 0.34, t, 0.05);
    smooth(this.boost.f.frequency, p.nitroOn ? 1500 : 420, t, 0.25);
    smooth(this.boost.g.gain, level * (p.nitroOn ? 0.42 : 0), t, 0.07);
    smooth(this.scrape.g.gain, level * p.scrape * Math.min(1, p.speed / 25) * 0.2, t, 0.03);
  }

  #tone(type, f0, f1, dur, gain, when = 0) {
    if (!this.ctx) return;
    const c = this.ctx;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  #burst(freq, dur, gain, type = 'lowpass') {
    if (!this.ctx) return;
    const c = this.ctx;
    const t = c.currentTime;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur);
  }

  /** Two seconds of water: the slap of the wheel, a wall of it going up, and the drops coming down again. */
  #pour() {
    const { sampleRate: rate } = this.ctx;
    const n = 2 * rate;
    const b = this.ctx.createBuffer(1, n, rate);
    const d = b.getChannelData(0);
    const soft = 48000 / rate;
    let [low, mid, slow] = [0, 0, 0];
    const rise = 0.035 + Math.random() * 0.03;
    const fall = 0.24 + Math.random() * 0.14;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      const w = Math.random() * 2 - 1;
      const open = 0.05 + 0.42 * Math.min(1, t / rise) * Math.exp(-t / (fall * 1.3));
      mid += (w - mid) * Math.min(1, open * soft);
      low += (w - low) * 0.022 * soft;
      slow += (Math.random() * 2 - 1 - slow) * 0.004 * soft; // the wall is ragged
      d[i] = (mid - low * 0.6) * Math.min(1, t / rise) * Math.exp(-t / fall) * (1 + slow * 5) + low * 5 * Math.exp(-t / 0.07) * Math.min(1, t / 0.006);
    }
    for (let k = 0; k < 90; k++) {
      const at = 0.12 + Math.random() ** 1.5 * 1.5;
      const f = 700 + Math.random() ** 2 * 3600;
      const long = 0.006 + Math.random() * 0.022;
      const g = (0.03 + Math.random() ** 3 * 0.16) * Math.exp(-at * 1.3);
      const from = Math.floor(at * rate);
      for (let i = 0; i < long * 5 * rate && from + i < n; i++) {
        const t = i / rate;
        d[from + i] += Math.sin(6.283 * f * t * (1 + t * 9)) * g * Math.exp(-t / long) * Math.min(1, t / 0.001);
      }
    }
    let top = 1e-6;
    for (const v of d) top = Math.max(top, Math.abs(v));
    for (let i = 0; i < n; i++) d[i] *= (0.9 / top) * Math.min(1, (n - i) / (0.2 * rate));
    return b;
  }

  /** The car runs into standing water. force 0..1, side -1 left to 1 right. */
  splash(force, side, inside) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx;
    this.lastSplash = (this.lastSplash + 1 + Math.floor(Math.random() * 3)) % 4;
    const s = c.createBufferSource();
    s.buffer = this.splashes[this.lastSplash];
    s.playbackRate.value = 1.16 - force * 0.3 + (Math.random() - 0.5) * 0.14;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = inside ? 1500 : 2600 + force * 7000;
    const g = c.createGain();
    g.gain.value = (0.16 + force * 0.6) * (inside ? 0.95 : 0.8);
    const pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    if (pan.pan) pan.pan.value = side * 0.45;
    s.connect(f).connect(g).connect(pan).connect(this.master);
    s.onended = () => pan.disconnect();
    s.start();
  }

  thud(impact) {
    const k = Math.min(1, impact / 14);
    this.#tone('sine', 130, 38, 0.28, 0.25 + k * 0.6);
    this.#burst(700 + k * 1800, 0.18 + k * 0.25, 0.2 + k * 0.6);
  }

  /** Something at the roadside gave way. kind: plastic, metal, concrete or pole. */
  smash(kind, speed) {
    const k = Math.min(1, 0.35 + speed / 50);
    if (kind === 'plastic') {
      this.#tone('sine', 260, 110, 0.12, 0.3 * k);
      this.#burst(1500, 0.09, 0.3 * k);
    } else if (kind === 'concrete') {
      this.#tone('sine', 110, 42, 0.24, 0.5 * k);
      this.#burst(900, 0.35, 0.6 * k);
    } else {
      const f = kind === 'pole' ? 190 : 520 + Math.random() * 300;
      for (const [r, g] of [[1, 0.2], [1.51, 0.14], [2.37, 0.1], [3.9, 0.05]]) this.#tone('triangle', f * r, f * r * 0.97, kind === 'pole' ? 0.9 : 0.32, g * k);
      this.#burst(3400, 0.22, 0.4 * k, 'bandpass');
      if (kind === 'pole') this.#tone('sine', 90, 34, 0.4, 0.6 * k);
    }
  }

  /** A car blows up. near: 0..1. */
  explode(near = 1) {
    const c = this.ctx;
    if (!c || near <= 0) return;
    const t = c.currentTime;
    const roar = (from, to, attack, dur, gain) => {
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(from, t);
      f.frequency.exponentialRampToValueAtTime(to, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain * near, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(this.master);
      s.start(t, Math.random());
      s.stop(t + dur + 0.05);
    };
    roar(9000, 300, 0.004, 0.4, 1.1); // the crack
    roar(900, 55, 0.02, 2.6, 1.2); // the blast rolling away
    roar(2400, 700, 0.5, 4.5, 0.16); // fire
    this.#tone('sine', 95, 24, 1.1, 1.1 * near);
    this.#tone('triangle', 58, 20, 1.7, 0.6 * near);
    for (let i = 0; i < 9; i++) { // pieces coming down
      const f = 260 + Math.random() * 900;
      this.#tone('triangle', f, f * 0.95, 0.12 + Math.random() * 0.25, 0.12 * near, 0.5 + Math.random() * 1.7);
    }
    this.glass();
  }

  glass() {
    this.#burst(5200, 0.28, 0.45, 'highpass');
    for (let i = 0; i < 6; i++) this.#tone('sine', 2600 + Math.random() * 3200, 2200, 0.1, 0.05, 0.03 + Math.random() * 0.28);
  }

  /** The relay behind the dashboard. */
  tick(on) {
    this.#tone('square', on ? 1900 : 1450, on ? 1500 : 1100, 0.018, 0.05);
  }

  countdown(go) {
    this.#tone('square', go ? 880 : 440, go ? 880 : 440, go ? 0.65 : 0.2, 0.16);
  }

  checkpoint() {
    this.#tone('triangle', 660, 660, 0.14, 0.24);
    this.#tone('triangle', 990, 990, 0.26, 0.24, 0.11);
  }

  finish() {
    [523, 659, 784, 1047].forEach((f, i) => this.#tone('triangle', f, f, 0.34, 0.24, i * 0.13));
  }

  nitro() {
    this.#burst(2200, 0.45, 0.3, 'bandpass');
  }

  shift() {
    this.#burst(420, 0.07, 0.25);
  }

  /** Two-tone horn from the driver you just squeezed past. */
  horn() {
    const low = 330 + Math.random() * 110;
    for (const f of [low, low * 1.26]) {
      this.#tone('sawtooth', f * 1.03, f * 0.96, 0.34, 0.07);
      this.#tone('sawtooth', f, f * 0.93, 0.3, 0.05, 0.4);
    }
  }

  /** The toy train. near: 0..1. The steam engine's whistle is a chord with a breath of steam, the diesel has two horns. */
  whistle(near, steam) {
    if (near <= 0.01) return;
    if (!steam) {
      for (const f of [311, 370, 466]) this.#tone('sawtooth', f, f * 0.99, 1.1, 0.05 * near);
      return;
    }
    for (const [at, dur] of [[0, 0.35], [0.45, 1.2]]) for (const f of [622, 740, 932]) {
      this.#tone('triangle', f * 0.93, f, dur, 0.075 * near, at);
      this.#tone('sine', f * 2.01, f * 2.03, dur, 0.02 * near, at);
    }
  }

  /** Bell of a level crossing, one stroke. */
  bell(near) {
    this.#tone('sine', 1180, 1174, 0.42, 0.11 * near);
    this.#tone('triangle', 2740, 2730, 0.2, 0.035 * near);
  }

  /** The nearer the strike, the sooner and sharper the crack. */
  thunder(distance) {
    const c = this.ctx;
    if (!c) return;
    const near = Math.max(0, 1 - distance / 2900);
    const when = c.currentTime + Math.min(7, distance / 340);
    const roll = (at, freq, dur, gain) => {
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(freq, at);
      f.frequency.exponentialRampToValueAtTime(60, at + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(gain, at + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      s.connect(f).connect(g).connect(this.master);
      s.start(at, Math.random());
      s.stop(at + dur + 0.05);
    };
    if (near > 0.55) roll(when, 5200, 0.35, 0.5 * near);
    roll(when + 0.02, 420 + near * 900, 2.2, 0.35 + near * 0.6);
    for (let i = 0; i < 3; i++) roll(when + 0.4 + Math.random() * 1.8, 190 + Math.random() * 160, 1.6 + Math.random() * 1.6, 0.2 + Math.random() * 0.3);
  }

  click() {
    this.#tone('triangle', 520, 420, 0.07, 0.12);
  }
}
