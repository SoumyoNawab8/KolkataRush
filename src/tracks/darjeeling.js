// Map 2: Hill Cart Road, Darjeeling. From the tea gardens of Margaret's Deck up to Ghum, round Batasia Loop and down
// into Darjeeling, beside the rails of the toy train.
//
// The course follows the real roads (centre lines from OpenStreetMap, see tools/map/build_hill_road.py), drawn at seven
// tenths of their length and widened. One thing is not as it is on the map: at Batasia it is the railway that turns a
// full circle to lose height, and the road passes by. Here the road goes round with it, crossing under itself.
// Street View was used only to look at: what stands beside the road and what it looks like.

import * as THREE from 'three';
import { makeRng } from '../core/rng.js';
import { installCover } from '../world/hill/cover.js';
import { Ground, noise2, span } from '../world/hill/ground.js';
import { arch, batasiaHalt, darjeelingStation, ecoGarden, engineShed, ghumStation, levelCrossing, loopBridge, margaretsDeck, placeSign, skyline } from '../world/hill/landmarks.js';
import { hillMaterials } from '../world/hill/materials.js';
import { enliven, growWild } from '../world/hill/nature.js';
import { Panorama } from '../world/hill/panorama.js';
import { defineProps, flagLine, run } from '../world/hill/props.js';
import { furnish } from '../world/hill/street.js';
import { layRails, ToyTrains } from '../world/hill/train.js';
import { COLONIAL_HOUSE, house, lampAt, poles, row, Works } from '../world/hill/town.js';
import { PHONE, STAND, TALK, WARM } from '../world/crowd.js';
import { shared } from '../world/shading.js';
import { LINE, MARKS } from './hillCartRoad.data.js';

const DECK = 160; // the extended start
const GHUM = 3104;
const LOOP = 3900; // Batasia Loop station
const STATION = 6150; // Darjeeling
const FINISH = 6500;

// Height above Ghum in metres, by distance along the road.
const HEIGHTS = [
  [0, -112], [260, -110], [700, -88], [980, -82], [1480, -50], [1760, -46], [2260, -15], [2640, -7], [2980, 0], [3240, 0], [3520, -6], [3800, -13],
  [3954, -15.5], [4254, -26.5], [4460, -31], [4820, -56], [5000, -60], [5480, -97], [5680, -101], [6120, -133], [6300, -136], [6500, -142], [6680, -143],
];

// Where the rails run: metres to the right of the middle of the road. They change sides twice.
const RAIL = [[2950, 7.1], [3594, 7.1], [3672, -7.1], [3776, -7.1], [3852, 7.1], [4906, 7.1], [4984, -7.1], [5744, -7.1], [5822, 7.1], [6680, 7.1]];
const CROSSINGS = [[3608, 3658], [3790, 3838], [4920, 4970], [5758, 5808]];

// Level ground where the jeeps wait for passengers, and what is written over it.
const STANDS = [[2846, 2868, 'GHUM  SUKHIA  KURSEONG'], [6206, 6240, 'SILIGURI  MIRIK  KALIMPONG'], [6430, 6452, 'TIGER HILL  GHUM']];
// Streams that come down the cutting.
const STREAMS = [2590, 2700, 3478, 4576, 5042, 5236, 5388, 5560];

const tea = (s) => 1 - THREE.MathUtils.smoothstep(s, 2260, 2560);
const garden = (s) => span(s, MARKS.loopIn + 6, MARKS.loopOut - 74, 22);
const ghumTown = (s) => span(s, 2790, 3420, 60);
const town = (s) => Math.max(ghumTown(s), span(s, 5830, 6700, 90));

/** Level ground beside the road for houses and platforms. */
function ledge(s, side) {
  if (!side && Math.abs(s - GHUM - 14) < 44) return 12.5;
  if (!side && Math.abs(s - STATION) < 40) return 13;
  if (!side && Math.abs(s - LOOP) < 14) return 6.6;
  const patches = noise2(s / 70, side * 5 + 2) > 0.18 ? 1 : 0; // houses here and there on the way down
  if (s > 4480 && s < 5830) return patches * (side ? 7.4 : 8.6);
  if (s > 2540 && s < 2790) return patches * 8;
  return town(s) > 0.5 ? 9.4 : 0;
}

export default {
  id: 'darjeeling-hill-cart-road',
  number: 2,
  short: 'Darjeeling',
  name: 'Darjeeling Hill Cart Road',
  via: 'Toy train and spiral sprint, Ghum to Darjeeling',
  seed: 1881,
  words: { survey: 'Surveying Hill Cart Road', build: 'Planting the tea gardens', sample: 'Batasia Loop', brief: 'Darjeeling' },

  roadHalf: 5.5,
  line: LINE,
  heights: HEIGHTS,
  routes: {
    standard: { name: 'Standard sprint', from: GHUM, to: FINISH, via: 'Ghum, Batasia Loop, Darjeeling' },
    extended: { name: 'Endurance climb', from: DECK, to: FINISH, via: "Margaret's Deck to Darjeeling" },
  },
  // The weather of a whole year, from the clear days of October round to the monsoon.
  times: [['dawn', 'Himalayan dawn'], ['day', 'Day'], ['golden', 'Golden'], ['night', 'Night']],
  weathers: ['clear', 'inversion', 'mist', 'cloudy', 'frost', 'snow', 'haze', 'thunder', 'hail', 'drizzle', 'monsoon'],

  checkpoints: [
    { name: 'Tea garden bends', at: 1060 },
    { name: 'Upper estate', at: 2080 },
    { name: 'Ghum station', at: GHUM },
    { name: 'Batasia Loop station', at: LOOP },
    { name: 'Loop underpass', at: MARKS.under + 12 },
    { name: 'Prayer flag bends', at: 5060 },
    { name: 'Darjeeling station', at: STATION },
  ],
  landmarks: [
    { name: "Margaret's Deck", at: DECK },
    { name: 'Ghum', at: GHUM },
    { name: 'Batasia Loop', at: MARKS.loopOut - 120 },
    { name: 'Darjeeling', at: FINISH },
  ],

  build(kit) {
    const { track } = kit;
    const { P, half } = track;
    const rng = makeRng(2042);
    installCover();
    kit.crowd.dress('hills');
    const mats = hillMaterials(kit);
    const ground = new Ground(track, { marks: MARKS, rail: RAIL, railFrom: 2946, tea, garden, town, ledge });
    kit.hill = ground;
    defineProps(kit, mats);
    ground.build(kit, mats);
    layRails(kit, mats, ground, 2950, P.length - 4);
    const works = new Works(kit, mats);
    works.ground = ground;
    const edge = (s, side) => ground.edge[side][P.indexAt(s)];
    const near = (s, at, r) => Math.abs(s - at) < r;

    // ---------------------------------------------------------- landmarks
    margaretsDeck(works, DECK + 34);
    engineShed(works, 2954);
    ghumStation(works, GHUM + 14);
    batasiaHalt(works, LOOP);
    ecoGarden(works, MARKS.garden, MARKS);
    loopBridge(works, MARKS.over, MARKS.under);
    darjeelingStation(works, STATION);
    skyline(works, 6290, 74);
    const crossings = CROSSINGS.map(([a, b]) => levelCrossing(works, a, b));
    const starts = [
      arch(kit, DECK, { title: "MARGARET'S DECK", note: 'ENDURANCE CLIMB TO DARJEELING', bg: '#1f5a38', ink: '#f3e2a4', lights: true, ground }),
      arch(kit, GHUM, { title: 'GHUM', note: 'HILL CART ROAD   2258 m', bg: '#1f4f8f', lights: true, ground }),
    ];
    arch(kit, LOOP + 24, { title: 'BATASIA LOOP', note: 'STATION   ECO GARDEN', bg: '#7d2a26', ink: '#f7e6b8', ground });
    arch(kit, FINISH, { title: 'DARJEELING', note: 'FINISH   QUEEN OF THE HILLS', bg: '#b3201c', ink: '#fff4d8', glow: true, ground });

    for (const s of [430, 3560, 4540]) placeSign(kit, ground, s, 'ONE WAY', 'একমুখী   एकतरफ़ा', 'TO DARJEELING');
    placeSign(kit, ground, 2700, 'GHUM', 'ঘুম   घुम', '400 m');
    placeSign(kit, ground, 520, 'GHUM', 'ঘুম   घुम', '4 km');
    placeSign(kit, ground, 3462, 'BATASIA LOOP', 'বাতাসিয়া   बतासिया', '700 m');
    placeSign(kit, ground, 4500, 'DARJEELING', 'দার্জিলিং   दार्जिलिंग', '3 km');
    placeSign(kit, ground, 5880, 'DARJEELING', 'দার্জিলিং   दार्जिलिंग', '6812 ft');

    // ---------------------------------------------------------- houses
    const busy = (s, side) => (side > 0 && (near(s, GHUM + 14, 46) || near(s, STATION, 42) || near(s, LOOP, 20) || s < 2975)) || CROSSINGS.some(([a, b]) => s > a - 10 && s < b + 10) || (side < 0 && STANDS.some(([a, b]) => s > a - 6 && s < b + 6)) || near(s, GHUM, 6) || near(s, FINISH, 7);
    row(works, 2800, 3420, -1, rng, { skip: (s) => busy(s, -1), tall: [1, 3] });
    row(works, 2980, 3420, 1, rng, { skip: (s) => busy(s, 1), tall: [2, 3] });
    row(works, 2545, 2790, 1, rng, { skip: (s) => busy(s, -1), tall: [1, 2], shops: 0.5, gap: [2, 9] });
    row(works, 4484, 5820, 1, rng, { skip: (s) => busy(s, 1), tall: [1, 3], shops: 0.45, gap: [1, 9] });
    row(works, 4484, 5820, -1, rng, { skip: (s) => busy(s, -1), tall: [1, 2], shops: 0.45, gap: [2, 12] });
    row(works, 5836, 6660, 1, rng, { skip: (s) => busy(s, 1), tall: [2, 5] });
    row(works, 5836, 6660, -1, rng, { skip: (s) => busy(s, -1) || near(s, STATION, 30), tall: [1, 3] });
    // A second and third rank up the hill behind them, and the far slopes dotted with roofs.
    const roofs = ['#e9e6dc', '#b9cbc7', '#d3c08e', '#b98476', '#9db3c6', '#d9bfb2', '#b7c4ab', '#f0ede6', '#e2e4e2', '#cfd9dd'];
    const cottage = (s, lat, k = 1) => {
      const p = P.at(s, lat);
      if (track.clearance(p.x, p.z) < 13) return;
      const y = ground.height(s, lat);
      kit.place('cottage', p.x, y + 1.6 * k, p.z, p.heading + (rng() < 0.5 ? 0 : Math.PI) + Math.PI / 2 + rng.range(-0.3, 0.3), s, [k * rng.range(0.85, 1.4), k * rng.range(0.8, 1.35), k], { color: new THREE.Color(rng.pick(roofs)) });
    };
    for (let i = 0; i < 520; i++) cottage(rng.range(5560, 6660), rng.range(27, 190), rng.range(0.9, 1.35));
    for (let i = 0; i < 90; i++) cottage(rng.range(2780, 3460), rng.range(26, 95) * (rng() < 0.72 ? 1 : -1), 1);
    for (let i = 0; i < 90; i++) cottage(rng.range(5500, 6660), -rng.range(26, 120), 1);
    for (let i = 0; i < 60; i++) cottage(rng.range(4450, 5560), rng.range(28, 130) * (rng() < 0.6 ? 1 : -1), 1);
    for (let i = 0; i < 26; i++) cottage(rng.range(300, 2300), rng.range(34, 150) * (rng() < 0.5 ? 1 : -1), 0.9);

    // The market of Ghum under its umbrellas, and stalls below the station.
    const shade = ['#c6322a', '#e3b02a', '#2f8a58', '#2a6db0', '#d0662c'];
    const stall = (s, lat) => {
      const p = P.at(s, lat);
      kit.place('stall', p.x, ground.height(s, lat), p.z, p.heading + Math.PI / 2, s, 1, { color: new THREE.Color(rng.pick(shade)) });
      // The one who sells behind the goods, and now and then somebody who looks them over.
      const seller = P.at(s, lat - 0.75);
      kit.crowd.add(seller.x, ground.height(s, lat - 0.75), seller.z, p.heading - Math.PI / 2, s, { act: rng.pick([STAND, TALK, WARM]) });
      if (rng() < 0.45) {
        const buyer = P.at(s + rng.range(-0.6, 0.6), lat + 1.05);
        kit.crowd.add(buyer.x, ground.height(s, lat + 1.05), buyer.z, p.heading + Math.PI / 2 + rng.range(-0.3, 0.3), s, { act: rng.pick([STAND, TALK, PHONE]) });
      }
    };
    for (let s = 3196; s < 3330; s += 3.4) stall(s, -(edge(s, 1) - 0.55));
    for (let s = 5900; s < 6090; s += 4.4) stall(s, -(edge(s, 1) - 0.55));

    // ---------------------------------------------------------- barriers
    const open = (s) => CROSSINGS.some(([a, b]) => s > a - 14 && s < b + 14);
    const rim = (s) => (near(s, MARKS.over, 17) || near(s, MARKS.under, 16) ? null : -(edge(s, 1) - 0.2));
    run(kit, ['parapet'], 60, 330, (s) => (near(s, DECK + 34, 5.5) ? null : rim(s)));
    run(kit, ['post_rail'], 330, 2540, rim);
    run(kit, ['post_rail'], 3424, 3888, (s) => (near(s, LOOP, 10) ? null : rim(s)));
    run(kit, ['guard_white', 'guard_blue'], 3888, 5836, rim);
    run(kit, ['guard_white', 'guard_blue'], 5836, 6660, (s) => (ground.ledge[1][P.indexAt(s)] > 5 && !near(s, STATION, 34) ? null : rim(s)));
    // Black and yellow stones keep the cars off the rails, except where these cross.
    const kerb = (side) => (s) => {
      const l = ground.railLat(s);
      return s < 2946 || open(s) || Math.sign(l) !== side || Math.abs(l) < 6.9 ? null : side * (half + 0.34);
    };
    const [yellow, black] = ['#d8ad26', '#1d1d1c'].map((c) => new THREE.Color(c));
    for (const side of [1, -1]) run(kit, ['kerb_stone'], 2946, 6660, kerb(side), 1.5, { color: (n) => (n % 2 ? yellow : black) });
    // Stone balustrade between the rails and the flower beds.
    run(kit, ['post_rail'], MARKS.loopIn + 16, MARKS.loopOut - 90, (s) => (near(s, MARKS.under, 20) ? null : edge(s, 0) + 0.62), 3, { lift: 0.45 });

    // ---------------------------------------------------------- power, light and flags
    poles(works, 40, 2700, (s) => (near(s, DECK + 34, 40) ? null : -(edge(s, 1) + 0.9)), rng, { step: 44, wires: 3 });
    poles(works, 2700, 3560, (s) => edge(s, 0) - (s > 2946 ? 0.35 : 0.5), rng, { step: 27, wires: 8, lamps: (s) => !near(s, GHUM + 14, 26) });
    poles(works, 3560, 3880, (s) => (open(s) ? null : edge(s, 0) + 0.3), rng, { step: 36, wires: 4 });
    poles(works, 4440, 5830, (s) => (open(s) ? null : edge(s, 0) + 0.25), rng, { step: 34, wires: 5, lamps: (s) => ground.ledge[0][P.indexAt(s)] > 5 });
    poles(works, 5830, 6670, (s) => edge(s, 0) - 0.35, rng, { step: 25, wires: 9, lamps: (s) => !near(s, STATION, 24) });
    for (const s of [LOOP - 22, LOOP + 14, MARKS.loopIn + 60, MARKS.loopIn + 130, MARKS.loopIn + 200, MARKS.loopOut - 90]) lampAt(kit, s, -(edge(s, 1) + 0.1), P.at(s).y);
    for (const s of [DECK + 6, DECK + 60]) lampAt(kit, s, -(edge(s, 1) + 0.1), P.at(s).y);
    // Wires from house to house across the bazaars.
    for (const [a, b] of [[2990, 3410], [5860, 6640]]) for (let s = a; s < b; s += rng.range(9, 19)) {
      const p = P.at(s, edge(s, 0) + 0.4);
      const q = P.at(s + rng.range(-9, 9), -(edge(s, 1) + 0.4));
      works.wire(new THREE.Vector3(p.x, p.y + rng.range(6.2, 8.4), p.z), new THREE.Vector3(q.x, q.y + rng.range(6.2, 8.4), q.z), s, rng.range(0.3, 1));
    }
    const strung = (s, high = 6.4) => {
      const [a, b] = [P.at(s, edge(s, 0) + 0.15), P.at(s + rng.range(-7, 7), -(edge(s, 1) + 0.15))];
      kit.place('flag_post', a.x, a.y, a.z, 0, s);
      kit.place('flag_post', b.x, b.y, b.z, 0, s);
      flagLine(kit, new THREE.Vector3(a.x, a.y + high, a.z), new THREE.Vector3(b.x, b.y + high, b.z), s, { sag: rng.range(0.6, 1.1), wires: works });
    };
    for (let s = 4470; s < 6480; s += rng.range(26, 46)) if (!open(s) && !near(s, STATION, 20)) strung(s);
    for (const s of [2850, 3170, 3380, 3480, 3530, 3880, 4040, 4110, 4180]) strung(s);
    // Tall single flags on bamboo in rows, where the wind gets at them.
    for (const [a, b, side] of [[3440, 3560, 1], [4470, 4560, -1], [5010, 5100, 1], [5400, 5500, -1]]) for (let s = a; s < b; s += 5.5) {
      const lat = side * (edge(s, side > 0 ? 0 : 1) + (side > 0 ? 3.4 : 1.5));
      const p = P.at(s, lat);
      const y = ground.height(s, lat);
      kit.place('flag_post', p.x, y, p.z, 0, s, 1.1);
      const c = ['#f1efe6', '#2f63c4', '#c8262c', '#eebf2a', '#2c8a4a'][Math.round(s / 5.5) % 5];
      for (let k = 0; k < 9; k++) kit.place('tall_flag', p.x, y + 7 - k * 0.41, p.z, 0.4, s, 1, { color: new THREE.Color(c) });
    }

    // ---------------------------------------------------------- tea, trees and undergrowth
    const leaf = new THREE.Color();
    for (let s = 4; s < 2480; s += 2.86) {
      if (rng() > 1.15 * tea(s)) continue;
      const i = P.indexAt(s);
      const lim = Math.min(ground.room[1][i], P.k[i] > 0 ? 0.75 / P.k[i] : 99);
      // Two bushes deep on each of the terraces below the road.
      for (const off of [1.9, 3.1, 5.0, 6.3, 8.3, 9.6]) {
        const lat = -(ground.edge[1][i] + off);
        if (-lat > lim || near(s, DECK + 34, 27) || rng() < 0.04) continue;
        const p = P.at(s, lat);
        kit.place('tea', p.x, ground.height(s, lat) - 0.05, p.z, p.heading, s, [1, rng.range(0.85, 1.1), 1], { color: leaf.set('#9ccc42').multiplyScalar(rng.range(1.1, 1.5)).clone() });
      }
      // More of them above the cutting.
      for (const off of [9.2, 10.6]) {
        const lat = ground.edge[0][i] + off;
        if (lat > ground.room[0][i] || (P.k[i] < 0 && lat > -0.75 / P.k[i])) continue;
        const p = P.at(s, lat);
        kit.place('tea', p.x, ground.height(s, lat) - 0.05, p.z, p.heading, s, 1, { color: leaf.set('#9ccc42').multiplyScalar(rng.range(1.1, 1.5)).clone() });
      }
    }
    const plant = (name, s, lat, scale, sink = 0.3, space = 3.4) => {
      const p = P.at(s, lat);
      if (track.clearance(p.x, p.z) < space) return;
      if (Math.hypot(p.x - MARKS.garden[0], p.z - MARKS.garden[1]) < 33) return;
      kit.place(name, p.x, ground.height(s, lat) - sink, p.z, rng() * 6.28, s, scale);
    };
    for (let s = 2; s < P.length - 2; s += 0.62) {
      const t = tea(s);
      const built = town(s);
      const side = rng() < 0.56 ? 1 : -1;
      const i = P.indexAt(s);
      const k = side > 0 ? 0 : 1;
      const from = ground.edge[k][i] + ground.ledge[k][i] + (side > 0 ? 3.2 : 2.6);
      const lat = side * (from + rng() ** 1.7 * 165);
      // Tea wants the sun: only a few shade trees stand among it. The town has kept its cedars on the hill.
      if (rng() < t * 0.84 || rng() < built * 0.45 || near(s, DECK + 34, 30) && side < 0) continue;
      const cedars = noise2(s / 120, lat / 50) > -0.12;
      plant(cedars ? 'cedar' : 'hill_pine', s, lat, rng.range(0.75, 1.35) * (t > 0.5 ? 0.62 : 1), 0.4, side < 0 && Math.abs(lat) < from + 3 ? 4.6 : 3.4);
    }
    for (let s = 2; s < P.length - 2; s += 1.5) {
      const side = rng() < 0.6 ? 1 : -1;
      const i = P.indexAt(s);
      const k = side > 0 ? 0 : 1;
      if (garden(s) > 0.2 && side > 0) continue;
      const lat = side * (ground.edge[k][i] + ground.ledge[k][i] + (side > 0 ? rng.range(1.3, 12) : rng.range(1.6, 11)));
      if (tea(s) > 0.5 && (side < 0 || rng() < 0.6)) continue;
      const p = P.at(s, lat);
      if (track.clearance(p.x, p.z) < 2.6) continue;
      const g = rng.range(0.7, 1.25);
      kit.place('bush', p.x, ground.height(s, lat) - 0.1, p.z, rng() * 6.28, s, rng.range(0.45, 1.1), { color: leaf.setRGB(0.8 * g, 1.1 * g, 0.42 * g).clone() });
    }

    // People along the road through the two towns: on their way somewhere, deep in talk, or come out to see the race.
    const { crowd } = kit;
    const foot = (s, lat) => {
      const p = P.at(s, lat);
      return [p.x, ground.height(s, lat) + 0.02, p.z];
    };
    /** Metres to the side where one can walk: between the asphalt and what stands along the edge, clear of the rails. */
    const way = (s, side) => {
      const l = ground.railLat(s);
      return side * (s > 2946 && Math.sign(l) === side && Math.abs(l) > 6.4 ? Math.abs(l) + 0.95 : half + 0.42);
    };
    const stroll = (a, b, n) => {
      for (let k = 0; k < n; k++) {
        const side = rng() < 0.6 ? -1 : 1;
        const from = rng.range(a, b);
        const off = rng.range(-0.12, 0.16);
        const points = [];
        for (let s = from; s < Math.min(b, from + rng.range(18, 44)) && !open(s); s += 1.5) points.push(foot(s, way(s, side) + off * side));
        crowd.walk(points, from);
      }
    };
    stroll(2960, 3420, 22);
    stroll(5840, 6640, 44);
    stroll(4470, 4720, 7);
    stroll(5300, 5700, 7);
    for (const [a, b, n] of [[2960, 3420, 34], [5840, 6640, 62], [4470, 4560, 8]]) for (let i = 0; i < n; i++) {
      const s = rng.range(a, b);
      if (open(s)) continue;
      const side = rng() < 0.6 ? -1 : 1;
      const lat = side * (edge(s, side > 0 ? 0 : 1) - rng.range(0.1, 0.75));
      const [x, y, z] = foot(s, lat);
      if (i % 4 === 0) crowd.knot(x, y, z, s);
      else crowd.add(x, y, z, P.at(s).heading + (side * Math.PI) / 2 + rng.range(-0.5, 0.5), s, { calm: !near(s, GHUM, 60) && !near(s, STATION, 45) && !near(s, FINISH, 90) });
    }
    // Pluckers among the tea bushes.
    for (let k = 0; k < 26; k++) {
      const s = 240 + k * 76 + rng.range(-24, 24);
      const lat = -(edge(s, 1) + rng.pick([2.5, 4.1, 7.3]));
      const [x, y, z] = foot(s, lat);
      if (track.clearance(x, z) > 6.5 && !near(s, DECK + 34, 32)) crowd.add(x, y - 0.1, z, rng() * 6.28, s, { act: WARM, kind: rng.pick(['woman_chuba', 'woman_kameez', 'woman_chuba']) });
    }
    house(works, 1716, edge(1716, 0) + 14, rng, { w: 12, d: 8, storeys: 2, shops: false, foot: 9, flat: false, roof: '#8c2f26', way: COLONIAL_HOUSE }); // the manager's bungalow

    growWild(works, { tea, town, garden, open });
    furnish(works, { stands: STANDS, open, near, town, stations: [[GHUM, 9], [GHUM + 14, 46], [LOOP, 20], [STATION, 42], [FINISH, 9]] });
    enliven(works, { streams: STREAMS.filter((s) => ground.ledge[0][P.indexAt(s)] < 0.6 && !open(s)) });
    works.build();
    kit.finish();

    // ---------------------------------------------------------- what moves, and what lies beyond
    const trains = new ToyTrains(kit, mats, ground, {
      station: GHUM + 14, first: 2952, last: P.length - 8, crossings: CROSSINGS,
      // Where a train meets the player, which way it comes, and from how far off it is sent.
      meets: [
        { at: 3640, way: -1, ahead: 470 },
        { at: MARKS.loopIn + 190, way: 1, ahead: 420, steam: true },
        { at: 4950, way: -1, ahead: 620 },
        { at: 5790, way: 1, ahead: 560, steam: true },
      ],
    });
    trains.lamps = crossings;
    const view = new Panorama(kit, shared.tNoise);
    kit.looks.push((t) => view.setLook(t), (t) => trains.setLook(t));
    return { trains, setStartLights: (n) => starts.forEach((f) => f(n)) };
  },
};

