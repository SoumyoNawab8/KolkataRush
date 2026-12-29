// What the crowd says and how many voices become a crowd. The voices are recordings (tools/record_crowd.mjs); only the
// applause is made in code.

import { clips } from './cheer.data.js';
import { moodOf, PHRASES } from './cheer.phrases.js';

const between = (a, b) => a + Math.random() * (b - a);

let since = 0;
/** Lets the game draw whenever a few milliseconds have been spent. */
const rest = async () => {
  if (performance.now() - since < 4) return;
  await new Promise((r) => setTimeout(r, 12));
  since = performance.now();
};

/** Turns samples into a buffer whose loudest moment is always the same. */
function pack(ctx, data) {
  let top = 1e-6;
  for (const v of data) top = Math.max(top, Math.abs(v));
  for (let i = 0; i < data.length; i++) data[i] *= 0.9 / top;
  const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
  b.copyToChannel(data, 0);
  return b;
}

async function decode(ctx, base64) {
  const text = atob(base64);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return ctx.decodeAudioData(bytes.buffer);
}

/** Six seconds of many people talking and shouting at once, too many to follow. It loops. */
async function babble(ctx, all) {
  const long = 6 * ctx.sampleRate;
  const out = new Float32Array(long);
  for (let k = 0; k < 46; k++) {
    const from = all[Math.floor(Math.random() * all.length)].getChannelData(0);
    const at = Math.floor(Math.random() * long);
    const g = between(0.2, 1) ** 2;
    const rate = between(0.9, 1.12);
    let low = 0;
    for (let i = 0; i * rate < from.length - 1; i++) {
      low += (from[Math.floor(i * rate)] - low) * 0.35; // the far side of a crowd is duller
      out[(at + i) % long] += low * g;
    }
    await rest();
  }
  return pack(ctx, out);
}

async function applause(ctx) {
  const rate = ctx.sampleRate;
  const long = 5 * rate;
  const out = new Float32Array(long);
  const size = Math.round(rate * 0.019);
  const soft = 22050 / rate;
  for (let k = 0; k < 34; k++) {
    const every = between(0.19, 0.27);
    const tone = between(0.25, 0.6) * soft;
    const g = between(0.25, 1);
    for (let t = Math.random() * every; t < 5; t += every * between(0.93, 1.07)) {
      const a = Math.floor(t * rate);
      let low = 0;
      let lower = 0;
      for (let i = 0; i < size; i++) {
        low += (Math.random() * 2 - 1 - low) * tone;
        lower += (low - lower) * 0.12 * soft;
        out[(a + i) % long] += (low - lower) * g * Math.exp((-i / size) * 6.8) * Math.min(1, i / 12);
      }
    }
    await rest();
  }
  return pack(ctx, out);
}

/** Prepares every sound of the crowd, a little at a time so that nothing stutters. A clip that will not play is left out. */
export async function crowdVoices(ctx) {
  const claps = await applause(ctx);
  const calls = PHRASES.map((text, i) => ({ text, mood: moodOf(i), takes: [] }));
  for (const [phrase, , data] of clips) {
    const take = await decode(ctx, data).catch(() => null);
    if (take) calls[phrase]?.takes.push(take);
    await rest();
  }
  const all = calls.flatMap((c) => c.takes);
  return { calls: calls.filter((c) => c.takes.length || c.mood !== 'cheer' || !all.length), // jokes without a recording are still written on the screen
    claps, babble: all.length ? await babble(ctx, all) : null };
}

/** The way from a studio microphone to the far pavement: no boom, some bite, a throat that strains, walls that answer. */
export function street(ctx, to) {
  const thin = Object.assign(ctx.createBiquadFilter(), { type: 'highpass' });
  thin.frequency.value = 260;
  const bite = Object.assign(ctx.createBiquadFilter(), { type: 'peaking' });
  bite.frequency.value = 2700;
  bite.Q.value = 0.8;
  bite.gain.value = 6;
  const strain = ctx.createWaveShaper();
  strain.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 2.2) / Math.tanh(2.2));
  const out = ctx.createGain();
  out.gain.value = 0.75;
  thin.connect(bite).connect(strain).connect(out).connect(to);
  for (const [seconds, gain] of [[0.037, 0.24], [0.081, 0.16], [0.149, 0.1]]) {
    const wall = ctx.createDelay(0.3);
    const g = ctx.createGain();
    wall.delayTime.value = seconds;
    g.gain.value = gain;
    strain.connect(wall).connect(g).connect(to);
  }
  return thin;
}

/** Several people call the same thing, almost together: one or two near, the rest behind. Returns how long it takes. */
export function shout(ctx, to, takes, count = 3 + Math.floor(Math.random() * 4)) {
  const people = takes.slice().sort(() => Math.random() - 0.5).slice(0, count);
  let end = 0;
  people.forEach((buffer, i) => {
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    const late = i ? between(0.02, 0.24) : 0;
    s.buffer = buffer;
    s.playbackRate.value = between(0.97, 1.07);
    g.gain.value = i < 2 ? between(0.6, 0.85) : between(0.2, 0.45);
    s.connect(g).connect(to);
    s.onended = () => g.disconnect();
    s.start(ctx.currentTime + late);
    end = Math.max(end, late + buffer.duration);
  });
  return end;
}
