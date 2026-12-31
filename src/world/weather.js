// Weather. Each kind of weather turns the plain light of a time of day into a "look": the same fields as
// TIMES in sky.js plus rain, wind, dust, lightning and aurora. The director fades from one look to the next
// while the race runs, and rolls the dice for lightning.

import { Color } from 'three';
import { TIMES } from './sky.js';

export const WEATHERS = {
  clear: 'Clear sky',
  cloudy: 'Cloudy',
  fog: 'Fog',
  rain: 'Rain',
  storm: 'Kalboishakhi',
  aurora: 'Northern lights',
  // In the hills only, from autumn round to the monsoon:
  inversion: 'Sea of clouds',
  mist: 'Misty mountain fog',
  frost: 'Winter frost',
  snow: 'Snowfall',
  haze: 'Spring haze',
  thunder: 'Thunderstorm',
  hail: 'Hailstorm',
  drizzle: 'Drizzle',
  monsoon: 'Monsoon rain',
};
const HILL_ONLY = ['inversion', 'mist', 'frost', 'snow', 'haze', 'thunder', 'hail', 'drizzle', 'monsoon'];
/** The weathers of the plains. */
export const PLAINS = Object.keys(WEATHERS).filter((k) => !HILL_ONLY.includes(k));
export const CHANGING = 'changing';

// Skies as seen at midday; tinted for golden hour and night below.
const PALETTE = {
  overcast: { zenith: '#8b96a1', mid: '#a7b0b8', horizon: '#c6c9c8', ground: '#7d7b75', lit: '#dfe4e8', dark: '#77828d', light: '#e4eaf0', fog: '#bfc4c5' },
  rain: { zenith: '#69737c', mid: '#838c94', horizon: '#a3a9aa', ground: '#62625f', lit: '#b2babf', dark: '#515b64', light: '#c9d3de', fog: '#949b9e' },
  fog: { zenith: '#c0c5c7', mid: '#c6caca', horizon: '#cbcecb', ground: '#b9bab5', lit: '#cfd2d1', dark: '#b2b8ba', light: '#f2f0ea', fog: '#c5c8c6' },
  dust: { zenith: '#4c4d4c', mid: '#756b5a', horizon: '#ab9468', ground: '#6b5b41', lit: '#a4957a', dark: '#2c2f33', light: '#d9bf90', fog: '#9c8660' },
  storm: { zenith: '#2c333a', mid: '#434b51', horizon: '#7f8580', ground: '#3f4240', lit: '#848d93', dark: '#1b2127', light: '#a9b8cc', fog: '#646c6f' },
  // Of the hills: snow cloud glows, hail cloud is dark with a green cast, drizzle is all one grey.
  snow: { zenith: '#b4bfca', mid: '#c0c9d2', horizon: '#cdd4da', ground: '#b9c0c6', lit: '#d9e0e7', dark: '#9ba8b5', light: '#e6eefa', fog: '#c3ccd5' },
  hail: { zenith: '#414f55', mid: '#5b6a6c', horizon: '#8f9c97', ground: '#565f5c', lit: '#97a5a4', dark: '#27343a', light: '#c0d2d6', fog: '#7f8d8d' },
  drizzle: { zenith: '#939ca1', mid: '#a0a8ab', horizon: '#b0b6b6', ground: '#7b7e7a', lit: '#bfc6c8', dark: '#828c91', light: '#d8dfe4', fog: '#a9b0b1' },
  monsoon: { zenith: '#56635f', mid: '#6d7a76', horizon: '#8a9691', ground: '#545c56', lit: '#9aa6a2', dark: '#404c4b', light: '#bccac8', fog: '#7f8c88' },
};
const TINT = { day: [1, 1, 1], golden: [1.0, 0.84, 0.75], dawn: [1.0, 0.92, 0.91], night: [0.062, 0.054, 0.052] };
// Fog and low cloud over a town never go black: they hold the light of its streetlamps.
const TOWN = { fog: [0.2, 0.158, 0.118], rain: [0.19, 0.142, 0.106], storm: [0.2, 0.15, 0.118], dust: [0.13, 0.098, 0.08], snow: [0.2, 0.172, 0.152], hail: [0.18, 0.146, 0.12], drizzle: [0.19, 0.148, 0.112], monsoon: [0.18, 0.138, 0.105] };

/**
 * mul and set change fields of the base time of day; night overrides apply after dark.
 * rain 0..1, wind 0..1, dust 0..1, strikes: lightning flashes per second.
 */
const KINDS = {
  clear: {
    wind: 0.12,
    // The day of the Street View pictures is a hazy one. Under a clear sky the haze has lifted: bluer, with a sun that throws shadows.
    byDay: {
      own: { zenith: '#4f7fbd', mid: '#96b4d3', horizon: '#dbe0e0', fog: '#cad3da', mistColor: '#c6d0d8', hemiSky: '#bdd2ee', light: '#fff0d6' },
      mul: { lightPower: 1.42, hemi: 0.74, env: 0.8, fogDensity: 0.62, mist: 0.6 }, sat: 1.08, vapour: { cover: 0.42, cirrus: 0.45 },
    },
  },
  cloudy: {
    sky: 'overcast', vapour: { cover: 0.86, base: 900, thick: 700, sheet: 0.75, cirrus: 0.3 }, wind: 0.35,
    mul: { lightPower: 0.34, hemi: 1.12, env: 1.1, fogDensity: 1.5, shafts: 0.2, mist: 1.1 }, sat: 0.92,
  },
  fog: {
    sky: 'fog', vapour: { cover: 0.3, base: 600, thick: 300, sheet: 1, cirrus: 0 }, wind: 0.04,
    mul: { lightPower: 0.16, hemi: 1.15, env: 1, shafts: 0.12, mist: 2.2 },
    set: { fogDensity: 0.0115, mistHeight: 34, wet: 0.3 }, dark: 0.7, sat: 0.82,
  },
  // Cloud drifting through the hills: banks of it lie across the road, the asphalt shines, and the yellow lamps go on.
  mist: {
    sky: 'fog', vapour: { cover: 0.5, base: 500, thick: 400, sheet: 1, cirrus: 0 }, wind: 0.22,
    mul: { lightPower: 0.2, hemi: 1.1, env: 1, shafts: 0.15, mist: 2.6 },
    set: { fogDensity: 0.0098, mistHeight: 30, wet: 0.72, banks: 1, fogLamps: 1, alpenglow: 0 }, dark: 0.85, sat: 0.88,
  },
  rain: {
    sky: 'rain', vapour: { cover: 1, base: 620, thick: 700, sheet: 1, cirrus: 0 }, wind: 0.42, rain: 0.6,
    mul: { lightPower: 0.12, hemi: 1.02, env: 0.95, fogDensity: 2.9, shafts: 0.1, mist: 1.7 },
    set: { wet: 1, mistHeight: 20 }, dark: 0.6, sat: 0.86,
  },
  front: {
    sky: 'dust', vapour: { cover: 0.97, base: 700, thick: 900, sheet: 0.85, cirrus: 0 }, wind: 1, dust: 1, strikes: 0.09,
    mul: { lightPower: 0.2, hemi: 0.85, env: 0.75, shafts: 0.2, mist: 2.2 },
    set: { fogDensity: 0.0052, mistHeight: 26 }, dark: 0.6, sat: 0.95,
  },
  storm: {
    sky: 'storm', vapour: { cover: 1, base: 480, thick: 900, sheet: 0.9, cirrus: 0 }, wind: 1, rain: 1, strikes: 0.24,
    mul: { lightPower: 0.05, hemi: 0.78, env: 0.72, shafts: 0.1, mist: 1.8, exposure: 1.06 },
    set: { fogDensity: 0.0052, mistHeight: 24, wet: 1 }, dark: 0.95, sat: 0.82,
  },
  aurora: {
    wind: 0.15, aurora: 1, vapour: { cover: 0.2, cirrus: 0 }, stars: 1.3, night: true,
    own: { sunPower: 0.9, cityGlow: '#0c0d0c', zenith: '#02040c', mid: '#060c1a', horizon: '#141c24', ground: '#0a0c10', cloudLit: '#232c38', cloudDark: '#0b0f18', fog: '#18222a', mistColor: '#24383a', hemiSky: '#5f9a96', light: '#93c9c4', city: '#141a1e', street: '#6b5038' },
    mul: { mist: 0.75, hemi: 0.95 }, set: { wet: 0.3, fogDensity: 0.001 }, sat: 1.06,
  },
  // Early morning after a cold, still night: the valleys are filled to the brim with cloud, and above it nothing is in the way.
  inversion: {
    wind: 0.05, vapour: { cover: 0.06, cirrus: 0.8 },
    mul: { fogDensity: 0.7, lightPower: 1.08, mist: 0.7 }, set: { sea: 1.3, seaLift: 44, wet: 0.2 }, sat: 1.06,
    grade: { shadows: [0.94, 0.99, 1.08], highlights: [1.03, 1, 0.97], contrast: 0.04 },
  },
  // December and January: clear, windless, white in the shade until the sun has been round.
  frost: {
    wind: 0.06, vapour: { cover: 0.1, cirrus: 0.5 },
    mul: { fogDensity: 0.85, lightPower: 0.94, hemi: 1.06, mist: 1.5 }, set: { frost: 1, wet: 0.24, sea: 1 }, sat: 0.9,
    grade: { shadows: [0.9, 0.99, 1.13], highlights: [0.99, 1, 1.02], contrast: 0.05 },
  },
  // It snows in the town a few days in some winters: large wet flakes, and everything level turns white.
  snow: {
    sky: 'snow', vapour: { cover: 1, base: 520, thick: 600, sheet: 1, cirrus: 0 }, wind: 0.26, snow: 0.85,
    mul: { lightPower: 0.26, hemi: 0.96, env: 0.9, shafts: 0.1, mist: 1.6, exposure: 0.96 },
    set: { fogDensity: 0.0052, mistHeight: 26, wet: 0.5, cover: 1, fogLamps: 0.5 }, dark: 0.55, sat: 0.74,
    grade: { shadows: [0.93, 0.99, 1.09], highlights: [0.99, 1, 1.03], contrast: 0.05 },
  },
  // March and April: smoke and dust from the plains hang in the warm air, and the snows are gone from sight.
  haze: {
    wind: 0.2, vapour: { cover: 0.2, cirrus: 0.6 },
    mul: { lightPower: 0.72, hemi: 1.12, mist: 1.7, shafts: 1.3 }, set: { fogDensity: 0.0031, mistHeight: 30, wet: 0.02, sea: 0.35, alpenglow: 0 }, sat: 0.84,
    tone: ['#d9c7a2', 0.5],
    grade: { shadows: [1.04, 1, 0.92], highlights: [1.05, 1, 0.9], contrast: -0.06 },
  },
  // April and May: the plains' heat boils up the valleys in the afternoon.
  thunder: {
    sky: 'storm', vapour: { cover: 1, base: 480, thick: 900, sheet: 0.9, cirrus: 0 }, wind: 0.95, rain: 0.8, strikes: 0.26,
    mul: { lightPower: 0.05, hemi: 0.8, env: 0.74, shafts: 0.1, mist: 1.8, exposure: 1.06 },
    set: { fogDensity: 0.0048, mistHeight: 24, wet: 1, soak: 0.9, fogLamps: 0.4 }, dark: 0.95, sat: 0.8,
    grade: { shadows: [0.9, 0.98, 1.12], highlights: [0.98, 1, 1.02], contrast: 0.08 },
  },
  hail: {
    sky: 'hail', vapour: { cover: 1, base: 520, thick: 900, sheet: 0.85, cirrus: 0 }, wind: 0.75, rain: 0.22, hail: 0.8, strikes: 0.12,
    mul: { lightPower: 0.09, hemi: 0.92, env: 0.85, shafts: 0.1, mist: 1.6 },
    set: { fogDensity: 0.0042, mistHeight: 22, wet: 0.82, stones: 1, soak: 0.6, fogLamps: 0.4 }, dark: 0.8, sat: 0.78,
    grade: { shadows: [0.92, 1.01, 1.06], highlights: [0.97, 1.01, 1.02], contrast: 0.1 },
  },
  // More floating than falling: it wets through a coat within the hour.
  drizzle: {
    sky: 'drizzle', vapour: { cover: 0.9, base: 420, thick: 500, sheet: 1, cirrus: 0 }, wind: 0.16, rain: 0.34, fall: 3.4,
    mul: { lightPower: 0.14, hemi: 1.05, env: 0.96, shafts: 0.1, mist: 2 },
    set: { fogDensity: 0.0068, mistHeight: 26, wet: 0.86, soak: 0.45, banks: 0.6, fogLamps: 0.7 }, dark: 0.62, sat: 0.84,
    grade: { shadows: [0.98, 1, 1.03], highlights: [0.99, 1, 1], contrast: -0.03 },
  },
  // June to September, three metres of it: warm, green and loud, with the drains running over.
  monsoon: {
    sky: 'monsoon', vapour: { cover: 1, base: 420, thick: 800, sheet: 1, cirrus: 0 }, wind: 0.5, rain: 1, fall: 11.5, strikes: 0.02,
    mul: { lightPower: 0.08, hemi: 0.98, env: 0.92, shafts: 0.1, mist: 1.9 },
    set: { fogDensity: 0.0066, mistHeight: 26, wet: 1, soak: 1, banks: 0.35, fogLamps: 0.6 }, dark: 0.82, sat: 0.92,
    grade: { shadows: [0.92, 1.03, 1.02], highlights: [0.99, 1.02, 0.97], contrast: 0.07 },
  },
};

/** How soft the edge of the shadows is in the hills: thin, dry air draws them sharp, haze and cloud spread the light. */
const SOFT = { clear: 1, inversion: 1, frost: 0.9, haze: 2.4, cloudy: 3, mist: 3 };
/** Grades of the weathers both maps know, given only to the hills. */
const HILL_GRADE = {
  clear: { shadows: [0.97, 1, 1.03], highlights: [1.01, 1, 0.99], contrast: 0.04 },
  cloudy: { shadows: [0.97, 1, 1.04], highlights: [1, 1, 1.01], contrast: 0.02 },
  mist: { shadows: [0.98, 1.01, 1.03], highlights: [1, 1, 0.99], contrast: -0.05 },
};

const COLORS = ['sunDisc', 'light', 'hemiSky', 'hemiGround', 'fog', 'mistColor', 'city', 'street'];
const NUMBERS = [
  'lightPower', 'hemi', 'env', 'fogDensity', 'exposure', 'mist', 'mistHeight', 'mistGlow', 'shafts', 'wet', 'reflect', 'lamps', 'windows', 'glow', 'sign',
  'halo', 'headlight', 'bloom', 'bloomThreshold', 'rain', 'wind', 'dust', 'strikes', 'aurora', 'stars', 'sunPower',
  'banks', 'fogLamps', 'alpenglow', 'sea', // mountains only, and so are these:
  'seaLift', // metres the cloud in the valleys stands higher than usual
  'snow', 'hail', 'fall', // what comes down besides rain, and how fast the rain falls in m/s
  'cover', 'stones', 'frost', 'soak', // what of it stays lying: snow, hail, rime, running water
  'soft',
];
const NOTHING = { banks: 0, fogLamps: 0, seaLift: 0, snow: 0, hail: 0, fall: 9.5, cover: 0, stones: 0, frost: 0, soak: 0, soft: 1 };
const LYING = ['cover', 'stones', 'frost', 'soak'];

/** The full look of one kind of weather at one time of day. */
export function look(time, kind, hills = false) {
  const any = KINDS[kind];
  const w = time === 'day' ? { ...any, ...any.byDay } : any;
  const base = TIMES[w.night ? 'night' : time];
  const t = { ...base, ...w.own, grade: { ...base.grade }, rain: w.rain || 0, wind: w.wind || 0, dust: w.dust || 0, strikes: w.strikes || 0, aurora: w.aurora || 0, ...NOTHING, snow: w.snow || 0, hail: w.hail || 0, fall: w.fall || NOTHING.fall, alpenglow: base.alpenglow || 0, sea: base.sea ?? 0.8 };
  for (const k of [...COLORS, 'zenith', 'mid', 'horizon', 'ground', 'sunDisc', 'sunGlow', 'cloudLit', 'cloudDark', 'cloudUnder', 'cityGlow']) t[k] = new Color(t[k]);
  t.cloudSun = new Color(t.cloudSun[0]).multiplyScalar(t.cloudSun[1]);
  t.vapour = { ...base.vapour, ...w.vapour };
  if (w.sky) {
    const p = PALETTE[w.sky];
    const tint = new Color().setRGB(...((time === 'night' && TOWN[w.sky]) || TINT[time]));
    const c = (k) => new Color(p[k]).multiply(tint);
    // Thinner cloud after dark on a cloudy night: it breaks open, and the night sky with its stars shows between the banks.
    const broken = kind === 'cloudy' && time === 'night';
    if (broken) t.vapour = { ...t.vapour, cover: 0.64, thick: 620, sheet: 0.66, cirrus: 0.15 };
    else Object.assign(t, { zenith: c('zenith'), mid: c('mid'), horizon: c('horizon') });
    Object.assign(t, { ground: c('ground'), cloudLit: c('lit'), cloudDark: c('dark'), fog: c('fog'), mistColor: c('fog'), city: c('fog').multiplyScalar(0.72) });
    if (time !== 'night') {
      t.light = c('light');
      t.hemiSky.lerp(c('light'), 0.6);
    }
    t.hdri *= 0.12;
    t.sunPower = 0;
    t.sunGlow.multiplyScalar(kind === 'cloudy' ? 0.22 : 0.05);
    t.cloudSun.multiplyScalar(kind === 'cloudy' ? 0.7 : 0.15);
    t.cloudUnder.multiplyScalar(broken ? 1.25 : time === 'night' ? 0.8 : 0.12); // lit from below by the town
  }
  t.stars = w.stars ?? t.stars * (!w.sky ? 1 : kind === 'cloudy' ? 0.8 : 0);
  if (w.sky) t.alpenglow = 0;
  for (const [k, v] of Object.entries(w.mul || {})) t[k] *= v;
  for (const [k, v] of Object.entries(w.set || {})) t[k] = v;
  if (w.tone) {
    const [tone, k] = w.tone;
    const c = new Color(tone).multiply(new Color().setRGB(...TINT[time]));
    for (const n of ['mid', 'horizon', 'fog', 'mistColor', 'city']) t[n].lerp(c, k * (n === 'mid' ? 0.5 : 1));
  }
  if (w.dark && !base.headlight) {
    // Dark enough for people to switch on lamps, signs and windows.
    t.headlight = w.dark;
    t.halo = w.dark * 0.7;
    t.lamps = w.dark * 1.6;
    t.windows = Math.max(t.windows, w.dark * 0.7);
    t.glow = 1.5;
    t.sign = 1;
    t.bloom = Math.max(t.bloom, 0.24);
    t.bloomThreshold = Math.min(t.bloomThreshold, 1.15);
  }
  t.grade.saturation *= w.sat || 1;
  const grade = w.grade || (hills && HILL_GRADE[kind]);
  if (grade) {
    t.grade.shadows = base.grade.shadows.map((v, i) => v * grade.shadows[i]);
    t.grade.highlights = base.grade.highlights.map((v, i) => v * grade.highlights[i]);
    t.grade.contrast = Math.max(0, base.grade.contrast + grade.contrast);
  }
  if (hills) t.soft = SOFT[kind] || 3;
  t.key = `${w.night ? 'night' : time}:${w.sky || kind}`;
  t.kind = kind;
  return t;
}

/** Writes the look between a and b into out. */
function blend(a, b, k, out) {
  for (const n of NUMBERS) out[n] = a[n] + (b[n] - a[n]) * k;
  for (const n of COLORS) (out[n] ||= new Color()).copy(a[n]).lerp(b[n], k);
  const g = (out.grade ||= { shadows: [], highlights: [] });
  for (const n of ['saturation', 'contrast', 'grain', 'vignette']) g[n] = a.grade[n] + (b.grade[n] - a.grade[n]) * k;
  for (const n of ['shadows', 'highlights']) for (let i = 0; i < 3; i++) g[n][i] = a.grade[n][i] + (b.grade[n][i] - a.grade[n][i]) * k;
  out.sunDir = b.sunDir;
  out.moon = b.moon;
  return out;
}

const ROUND = {
  day: ['clear', 'cloudy', 'storm', 'rain', 'fog'],
  golden: ['clear', 'cloudy', 'storm', 'rain', 'fog'],
  night: ['clear', 'aurora', 'cloudy', 'fog', 'storm', 'rain'],
};
/** What a race under "Changing" opens with: usually a clear sky, never rain. */
const OPENING = { day: ['clear', 'clear', 'cloudy'], golden: ['clear', 'clear', 'cloudy'], night: ['clear', 'clear', 'clear', 'cloudy', 'fog'] };

/** In the hills a race under "Changing" is run in one of the four seasons, with the weather that belongs to it. */
const SEASONS = [
  ['inversion', 'clear', 'cloudy', 'mist', 'clear'], // autumn
  ['frost', 'clear', 'cloudy', 'snow', 'mist'], // winter
  ['haze', 'cloudy', 'thunder', 'hail', 'clear'], // spring
  ['mist', 'drizzle', 'monsoon', 'mist', 'cloudy'], // monsoon
];
const season = () => SEASONS[Math.floor(Math.random() * SEASONS.length)];

/** A fresh order for one race. Dry weather opens it, and a storm is always followed by the rain it leaves behind. */
function shuffled(time) {
  const first = OPENING[time][Math.floor(Math.random() * OPENING[time].length)];
  const rest = ROUND[time].filter((k) => k !== first && k !== 'rain');
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  rest.splice(rest.indexOf('storm') + 1, 0, 'rain');
  return [first, ...rest];
}
const HOLD = { clear: 16, cloudy: 7, fog: 14, rain: 13, storm: 19, aurora: 18, front: 6, mist: 17, inversion: 16, frost: 16, snow: 22, haze: 14, thunder: 18, hail: 14, drizzle: 15, monsoon: 20 };

export class Weather {
  /** kinds: the weathers this map knows, keys of WEATHERS. */
  constructor(air, kinds = null) {
    this.air = air;
    this.kinds = kinds || PLAINS;
    this.hills = this.kinds.includes('mist');
    this.now = {};
    this.gust = 0;
    this.flash = 0;
    this.wet = 0;
    this.lying = { cover: 0, stones: 0, frost: 0, soak: 0 };
    this.bolt = { on: 0, azimuth: 0, seed: 0, far: 1 };
    this.onChange = null; // a new blended look is ready
    this.onStrike = null; // (distance in metres)
    this.onKind = null; // the weather has begun to turn into another kind
    this.clock = 0;
  }

  /** choice: a key of WEATHERS or CHANGING. Takes effect at once: for the menu and the start of a race. */
  choose(time, choice) {
    this.time = time;
    this.choice = choice;
    this.step = 0;
    this.held = 0;
    this.queue = [];
    this.round = this.hills ? season() : ROUND[time];
    this.#cut(choice === CHANGING ? (this.hills ? this.round[0] : 'clear') : choice);
  }

  /** At the green light a storm is still on its way: it opens with the dust front. */
  begin() {
    this.step = 0;
    this.held = 0;
    this.queue = [];
    if (!this.hills) this.round = shuffled(this.time); // the hills keep the season the menu showed
    const first = this.choice === CHANGING ? this.round[0] : this.choice;
    if (first === 'storm') this.#cut('front');
    else if (this.kind !== first) this.#cut(first);
  }

  /** The next kind after the current one, for the weather key. */
  next() {
    const names = this.kinds.filter((k) => k !== 'aurora' || this.time === 'night');
    const at = names.indexOf(this.kind === 'front' ? 'storm' : this.kind);
    const kind = names[(at + 1) % names.length];
    this.choice = kind;
    this.queue = [];
    this.turn(kind, 5);
    return kind;
  }

  #cut(kind) {
    this.kind = kind;
    this.from = this.to = look(this.time, kind, this.hills);
    this.k = 1;
    this.pending = null;
    this.air.show(this.to);
    blend(this.to, this.to, 1, this.now);
    this.wet = this.now.wet;
    for (const k of LYING) this.lying[k] = this.now[k];
    this.flash = 0;
    this.onChange?.(this.now, true);
  }

  /** Starts to change to another kind over some seconds. */
  turn(kind, seconds = 8) {
    if (kind === 'storm' && this.kind !== 'front') {
      this.queue.push(['storm', 6]);
      kind = 'front';
    }
    if (kind === this.kind && !this.pending) return;
    this.pending = { kind, seconds, look: look(this.time, kind, this.hills) };
  }

  update(dt, racing, heading) {
    this.clock += dt;
    // One sky is painted ahead of time, a face per frame; only then does the change begin.
    if (this.pending && this.k >= 1 && this.air.prepare(this.pending.look)) {
      const p = this.pending;
      this.pending = null;
      this.from = blend(this.to, this.to, 1, {});
      this.to = p.look;
      this.kind = p.kind;
      this.k = 0;
      this.rate = 1 / p.seconds;
      this.held = 0;
      this.onKind?.(p.kind);
    }
    let moved = false;
    if (this.k < 1) {
      this.k = Math.min(1, this.k + dt * this.rate);
      const e = this.k * this.k * (3 - 2 * this.k);
      blend(this.from, this.to, e, this.now);
      this.air.heavens(this.now);
      this.air.fade(e, this.k >= 1);
      moved = true;
    } else {
      this.held += dt;
      if (racing && !this.pending) {
        if (this.held > (HOLD[this.kind] || 15) && this.choice === CHANGING && this.kind !== 'front') {
          const { round } = this;
          this.step = (this.step + 1) % round.length;
          this.turn(round[this.step], 7);
        } else if (this.kind === 'front' && this.held > 4) this.turn('storm', 5);
      }
    }
    // Roads get wet within seconds and take much longer to dry.
    const target = this.now.wet;
    const wet = this.wet + (target - this.wet) * (1 - Math.exp(-dt * (target > this.wet ? 0.35 : 0.08)));
    if (Math.abs(wet - this.wet) > 1e-5) this.wet = wet;

    // Snow and hail gather while they fall and are slow to go again.
    for (const k of LYING) {
      const to = this.now[k];
      this.lying[k] += (to - this.lying[k]) * (1 - Math.exp(-dt * (to > this.lying[k] ? 0.22 : 0.1)));
    }

    // Gusts: slow swells with quicker squalls riding on them.
    const c = this.clock;
    const swell = 0.55 + 0.3 * Math.sin(c * 0.7) + 0.25 * Math.sin(c * 1.9 + 1) * Math.sin(c * 0.37);
    this.gust = this.now.wind * swell;

    if (this.now.strikes > 0 && Math.random() < this.now.strikes * dt) this.strike(heading);
    if (this.bolt.on > 0) {
      this.bolt.on -= dt;
      const t = 0.75 - this.bolt.on;
      // Two or three quick return strokes, then a dying glow.
      const stroke = Math.max(0, 1 - t * 9) + (t > 0.14 ? Math.max(0, 1 - (t - 0.14) * 7) * 0.8 : 0) + (t > 0.36 ? Math.max(0, 1 - (t - 0.36) * 4) * 0.45 : 0);
      this.flash = Math.min(1, stroke) * this.bolt.power;
      moved = true;
    } else if (this.flash) {
      this.flash = 0;
      moved = true;
    }
    this.air.sky(c, dt, this.now.wind, this.flash, this.bolt, this.pixel || 0.0012);
    if (moved) this.onChange?.(this.now, false);
  }

  strike(heading = 0) {
    const far = 250 + Math.random() ** 1.4 * 2600;
    Object.assign(this.bolt, { on: 0.75, azimuth: heading + (Math.random() - 0.5) * 1.7, seed: Math.random() * 90, far, power: 1 - (far / 2850) * 0.55 });
    this.onStrike?.(far);
  }
}
