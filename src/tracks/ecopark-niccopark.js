// Map 1: Eco Park Gate 1 to Nicco Park and back, along the real roads of New Town, Sector V and Salt Lake, Kolkata.
//
// The route follows Biswa Bangla Sarani south from Eco Park, turns right under Biswa Bangla Gate at
// Narkel Bagan, crosses the canal flyover past Nazrul Tirtha and the bridge into Salt Lake Sector V. Beyond
// Technopolis it bends left beside the Kestopur canal, runs below the two metro stations, takes the
// Nabadiganta flyover and follows the Salt Lake Bypass to the gate of Nicco Park. There it turns through the median and
// comes home along the other carriageway of the same roads, to turn once more at Gate 1.
// Road centre-lines, the metro lines, building footprints, water and parks come from OpenStreetMap
// (see tools/map/build_map.py and build_nicco.py). Positions are metres from the gate, x east and z south.

import { SEEN, UNMAPPED, UNMAPPED_AT } from './data/street-view.js';
import { biswaBanglaGate, ecoParkGate, startGantry, technopolis } from '../world/landmarks.js';
import { conventionCentre, frameOffice, hoardings, metroWorks, nazrulTirtha, overDeck, powerLine, ribbonOffice, siteFence, skywalk, steelFlyover, streetSigns } from '../world/places.js';
import { canalBridge, citySquare, clearedGround, concreteFrame, cornerDrum, estateGate, fillingStation, gateGarden, gateHall, moundGarden, pierOffice, policeCabin, rainbowFence, subwayPorch, vivekaTirtha, wayPylon } from '../world/townPlaces.js';
import { saltLake, saltLakeGreen, saltLakeMetro } from '../world/saltLakePlaces.js';
import { roadWear } from '../world/roadWear.js';
import { streetLife } from '../world/streetLife.js';
import { GROUND_Y } from '../world/kit.js';
import { makeRng } from '../core/rng.js';
import { textPanel } from '../world/textures.js';
import newTown from './data/new-town.js';
import niccoPark from './data/nicco-park.js';
import { joinMaps } from './data/join.js';

const map = joinMaps(newTown, niccoPark);

// Invented companies for the rooftop signs and hoardings.
const ROOFTOP_NAMES = [
  { text: 'SUNDARBAN SOFT', color: '#7fe0a0' },
  { text: 'HOOGHLY SYSTEMS', color: '#8cc8ff' },
  { text: 'MISHTI CLOUD', color: '#ffd35a' },
  { text: 'নিউ টাউন টেক', color: '#ffffff', bengali: true },
  { text: 'HOWRAH LOGIC', color: '#ff9d7a' },
  { text: 'SHIULI LABS', color: '#ffffff' },
  { text: 'TERRACOTTA.AI', color: '#ff8a5c' },
];
const ADS = [
  ['#d8231c', '#fff3c9', 'দার্জিলিং চা', 'KANCHAN TEA'],
  ['#0d3b8c', '#ffd23a', 'পাড়ার মিষ্টি দই', 'PARAR MISHTI DOI'],
  ['#f2b10c', '#5b1f12', 'শারদ উৎসব', 'PUJO SALE 50%'],
  ['#0b6b52', '#ffffff', 'নতুন ফ্ল্যাট', 'SHIULI HEIGHTS 2 & 3 BHK'],
  ['#5a1470', '#ffffff', 'সোনার গয়না', 'SWARNA JEWELLERS'],
  ['#ecece6', '#b3231c', 'গরম রসগোল্লা', 'ROSOGOLLA HOUSE'],
];

export default {
  id: 'eco-park-nicco-park-circuit',
  number: 1,
  short: 'Kolkata',
  name: 'Eco–Nicco Park circuit',
  via: 'Eco Park to Nicco Park and back',
  seed: 2026,

  roadHalf: 8, // half width of the player's carriageway
  axis: map.axis,
  gate: map.gate,

  // Race: out along one carriageway, back along the other, with a U-turn at either end. The one at Nicco Park is mapped
  // there, thirty-odd metres before the entrance; at Gate 1 it is the opening in the median that the police keep shut.
  startS: map.startS + 19,
  finishS: map.finishS,
  turns: { far: 8456, home: 512 },
  maxLaps: 3,
  checkpoints: [
    { name: 'Convention Centre', at: 1900 },
    { name: 'Biswa Bangla Gate', at: 'gate' },
    { name: 'Nazrul Tirtha', at: 4409 },
    { name: 'Sector V bridge', at: 5250 },
    { name: 'Technopolis', at: 5964 },
    { name: 'Nabadiganta flyover', at: 7130 },
    { name: 'Nicco Park', at: 'turn' },
    { name: 'Technopolis', at: 5964, home: true },
    { name: 'Nazrul Tirtha', at: 4409, home: true },
    { name: 'Biswa Bangla Gate', at: 'gate', home: true },
    { name: 'Convention Centre', at: 1900, home: true },
  ],
  landmarks: [
    { name: 'Eco Park Gate 1', at: map.startS + 19 },
    { name: 'Biswa Bangla Gate', at: 'gate', label: 'below' },
    { name: 'Technopolis', at: 5964, label: 'above' },
    { name: 'Nicco Park', at: 8456, label: 'below' },
  ],

  /** Describes the surroundings with the city kit. Returns hooks the game calls during a race. */
  build(kit) {
    const { track } = kit;
    const S = track.startS;
    const gate = track.gateS;
    const F = track.finishS;
    const L = track.length;
    const at = (ref) => track.sOf(ref);
    const W = at(6090); // where the second survey takes over
    const list = (l) => l.map(([s, w]) => [at(s), w]);

    // Stretches of the median where some railing panels are painted yellow.
    const yellow = (s) => [[2600, 2640], [2925, 2960], [4040, 4100], [4500, 4560], [4600, 4660], [4860, 4900]].some(([a, b]) => s > at(a) && s < at(b));

    kit.ground();
    kit.road({ openings: { L: list(map.opens.L), R: list(map.opens.R) }, medianFence: (s) => s > gate && (s < at(6530) || s > at(7742) || (s > at(6880) && s < at(7094))), medianRail: (s) => s < at(5340), farRail: (s) => (s > at(2990) && s < at(3440)) || (s > at(3570) && s < at(5030)), bridge: (s) => s > at(1816) && s < at(1888), yellow, cream: (s) => s > at(2790) && s < at(3080), nearRail: (s) => s < at(6120),
      shortKerb: (s) => s > W,
      planted: (s) => (s > at(7690) && s < at(8132)) || s > at(8536), // hedge and palms right up to the kerb
    });
    kit.streets(map.roads);
    kit.water(map.water, map.canals);

    // Landmarks first, so buildings and trees keep clear of them.
    const hooks = startGantry(kit, S - track.grid);
    ecoParkGate(kit, at(583));
    biswaBanglaGate(kit);
    for (const t of track.turns) kit.uTurn(t);
    technopolis(kit, -3491, -118, 2.696);
    steelFlyover(kit, at(1828));
    skywalk(kit, at(1868), at(2052), at(1986));
    conventionCentre(kit, at(2008), at(2146));
    ribbonOffice(kit, at(1362), track.half * 2 + 62);
    nazrulTirtha(kit, -2390, -366);
    frameOffice(kit, at(4538), -78);
    const fin = track.P.at(at(1290), -48);
    kit.place('fin_tower', fin.x, GROUND_Y, fin.z, fin.heading - Math.PI / 2, at(1290));
    kit.block(fin.x, fin.z, 26);

    vivekaTirtha(kit, 78, -1623);
    concreteFrame(kit, 183, -876);
    concreteFrame(kit, -494.5, -324, { w: 15, d: 13, floors: 10 }); // behind the trees across from CB Block
    cornerDrum(kit, 337, -698);
    pierOffice(kit, -1641, -409);
    estateGate(kit, -2158, -359.5);
    subwayPorch(kit, -2133.7, -354.5);
    policeCabin(kit, 249.5, -642.8);
    gateGarden(kit, [62, -93], [54, -101], [at(2318), at(2388), -track.half - 11]);
    wayPylon(kit, -280, -83);
    canalBridge(kit, at(1818), at(1886));
    moundGarden(kit, at(2590), -46, [at(2558), at(2602), -27.5]);
    gateHall(kit, at(2511), -21);
    const cycles = citySquare(kit, { tower: [-1323, -330], letters: [-1433, -316], gate: [-1303, -297], dock: [-1326, -295], boards: [at(3812), at(3972), 46] });
    fillingStation(kit, -1598, -351);
    rainbowFence(kit, at(4300), at(4386), 45);

    // Metro: Orange Line along the whole route, Green Line crossing beyond Technopolis.
    // It climbs over the steel flyover and drops to the Convention Centre platforms.
    const ramp = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a))) ** 2 * (3 - 2 * Math.min(1, Math.max(0, (v - a) / (b - a))));
    const metro = map.metro.map(([x, z, y]) => {
      const s = track.P.project(x, z).s;
      return [x, z, y + 4.6 * ramp(s, at(1690), at(1800)) * (1 - ramp(s, at(1850), at(1948)))];
    });
    // Between the station that is being built in front of Technopolis and the finished track further on, only the piers stand so far.
    let run = 0;
    const cut = metro.findIndex((p, i) => i && (run += Math.hypot(p[0] - metro[i - 1][0], p[1] - metro[i - 1][1])) > map.stations.at(-1).m + 74);
    kit.viaduct(metro.slice(0, cut + 1), { stations: map.stations.map((q, i, all) => ({ ...q, raw: i === all.length - 1 })) });
    const on = metro.findIndex((p, i) => i > cut && p[0] < -3530);
    kit.bareViaduct(metro.slice(cut, on + 1));
    const lines = saltLakeMetro(kit, map.beyond);
    overDeck(kit, at(5700), at(5835));
    overDeck(kit, at(3372), at(3452), 0.88); // the station box over Street 240
    overDeck(kit, at(4384), at(4448), 0.88); // and the one at the Nazrul Tirtha crossing
    metroWorks(kit, at(5592), at(5690));
    for (const [ref, side] of [[1130, -1], [2070, 1], [4350, -1]]) {
      const lat = side < 0 ? -track.half - 25 : track.half + 25;
      const path = side < 0 ? track.P : track.O;
      const s = side < 0 ? at(ref) : track.O.s[track.P.indexAt(at(ref))];
      const p = path.at(s, lat);
      kit.place('station_entry', p.x, GROUND_Y, p.z, p.heading + (side < 0 ? -Math.PI / 2 : Math.PI / 2), at(ref));
      kit.block(p.x, p.z, 8);
    }

    saltLake(kit, map, lines);

    // Junctions, stops and signs.
    for (const s of map.signals) {
      const q = at(s);
      if (q > S + 40 && Math.abs(q - F) > 40 && q < L - 30) kit.junction(q);
    }
    // Bus stops of OpenStreetMap, and the ones that only Google Maps shows.
    for (const [s, side] of map.stops) if (s > 60) kit.busStop(at(s), side === 'L' ? 'left' : 'right');
    for (const s of [642, 789, 1177, 1806, 2558, 3567, 5782]) kit.busStop(at(s), 'left');
    for (const s of [2520, 2947, 3443, 5700]) kit.busStop(at(s), 'right');
    kit.inst.add('bus_shelter', kit.matrix(at(3734), 43.6, { y: GROUND_Y + 0.12, yaw: Math.PI / 2 }), at(3734)); // on the service road, below the flyover
    kit.highwaySign(at(880), [
      { bn: 'বিশ্ব বাংলা গেট', en: 'Biswa Bangla Gate', arrow: 'up' },
      { bn: 'সল্টলেক সেক্টর ৫', en: 'Salt Lake Sector V', km: '5 km' },
    ]);
    kit.highwaySign(gate - 290, [
      { bn: 'সল্টলেক সেক্টর ৫', en: 'Salt Lake Sector V', arrow: 'right' },
      { bn: 'নিক্কো পার্ক', en: 'Nicco Park', km: '6.3 km' },
    ]);
    kit.highwaySign(gate + 330, [{ bn: 'টেকনোপলিস', en: 'Technopolis', km: '3.2 km' }]);
    kit.highwaySign(at(4900), [{ bn: 'টেকনোপলিস', en: 'Technopolis', km: '1 km' }]);
    kit.highwaySign(at(6050), [
      { bn: 'নিক্কো পার্ক', en: 'Nicco Park', arrow: 'up', km: '2.4 km' },
      { bn: 'সল্টলেক', en: 'Salt Lake', arrow: 'right' },
    ]);
    kit.highwaySign(at(7072), [
      { bn: 'নবদিগন্ত উড়ালপুল', en: 'Nabadiganta Flyover', arrow: 'up' },
      { bn: 'নিক্কো পার্ক', en: 'Nicco Park', km: '1.4 km' },
    ]);
    kit.highwaySign(at(7950), [{ bn: 'নিক্কো পার্ক', en: 'Nicco Park', km: '500 m' }]);
    kit.highwaySign(at(8290), [{ bn: 'ইউ-টার্ন', en: 'U-turn', arrow: 'uturn', km: '' }]);
    kit.chevrons(gate - 34, gate + 24);
    // The same for the way back, read in the other direction.
    const home = (s, lines) => kit.highwaySign(s, lines, { home: true });
    home(at(8230), [
      { bn: 'নিউ টাউন', en: 'New Town', arrow: 'up' },
      { bn: 'ইকো পার্ক', en: 'Eco Park Gate 1', km: '7.8 km' },
    ]);
    home(at(6700), [{ bn: 'টেকনোপলিস', en: 'Technopolis', km: '700 m' }]);
    home(at(5640), [
      { bn: 'বিশ্ব বাংলা গেট', en: 'Biswa Bangla Gate', km: '3.2 km' },
      { bn: 'ইকো পার্ক', en: 'Eco Park Gate 1', km: '5.2 km' },
    ]);
    home(at(4700), [{ bn: 'নজরুল তীর্থ', en: 'Nazrul Tirtha', km: '300 m' }]);
    home(gate + 290, [
      { bn: 'ইকো পার্ক', en: 'Eco Park Gate 1', arrow: 'left' },
      { bn: 'বিমানবন্দর', en: 'Airport', arrow: 'left' },
    ]);
    home(at(1500), [{ bn: 'ইকো পার্ক', en: 'Eco Park Gate 1', arrow: 'up', km: '1 km' }]);
    home(at(690), [{ bn: 'ইউ-টার্ন', en: 'U-turn', arrow: 'uturn', km: '' }]);
    const bend = (s) => track.O.s[track.P.indexAt(s)];
    kit.chevrons(bend(gate - 24), bend(gate + 34), 7, { path: track.O, lat: -track.half - 1.4, home: true });

    const ads = ADS.map(([bg, fg, bn, en]) => textPanel(1024, 546, { bg, border: '#f6f3ea', items: [{ text: bn, bengali: true, size: 150, y: 0.34, color: fg, max: 0.86 }, { text: en, size: 118, y: 0.73, color: fg, max: 0.88 }] }));
    [[1480, 'left'], [2290, 'left'], [2700, 'left'], [3330, 'right'], [3860, 'right'], [4640, 'left'], [4990, 'right'], [5560, 'left']].forEach(([s, side], i) => kit.billboard(at(s), side, ads[i % ads.length], side === 'left' && s > 2600 ? 21 : 9));
    // The approach to the Sector V bridge is lined with hoardings on scaffolds; one stands on a house roof.
    hoardings(kit, [[at(5128), 27.2, 9, 5, 7], [at(5150), 27.2, 12, 6, 4], [at(5172), 27.2, 8, 8, 4], [at(5192), 27.2, 13, 6, 5], [at(5214), 27.2, 7, 9, 4], [at(5232), 27.2, 13, 6.5, 4.5], [at(5252), 27.2, 8, 10, 4], [at(5272), 27.2, 14, 7, 5], [at(5290), 27.2, 10, 6, 6], [at(5318), 27.2, 12, 7, 4], [at(5338), 27.2, 8, 9, 4], [at(5380), 27.2, 12, 6, 6], [at(5402), 27.2, 14, 7, 5], [at(5484), 27.2, 12, 7, 5], [at(5520), 27.2, 9, 8, 5], [at(5562), 27.2, 13, 6.5, 5], [at(5612), 34, 14, 8, 8]], ads);
    powerLine(kit, [[at(5246), -78], [at(5398), -52], [at(5530), 66], [at(5668), 92]]);
    siteFence(kit, at(1215), at(1340), -track.half - 14);

    streetSigns(kit, [[at(640), 'zone'], [at(1120), 'slow'], [at(1420), 'works'], [at(1560), 'zone', 'right'], [at(2168), 'up'], [at(2205), 'up', 'right'], [at(2820), 'slow'], [at(3060), 'zone'], [at(4585), 'works'], [at(4700), 'zone', 'right'], [at(4960), 'slow'], [at(5180), 'works']]);

    // Loose things at the kerb, where Street View shows them.
    const { half } = track;
    const row = (name, from, to, step, lat, yaw = 0) => {
      for (let s = at(from); s < at(to); s += step) kit.loose(name, s, lat, { yaw });
    };
    row('bollard', 2092, 2150, 2.6, -half + 0.5);
    row('planter', 2152, 2200, 3.1, -half + 0.35, Math.PI / 2);
    row('hoarding', 5592, 5700, 2.7, half - 0.55, Math.PI / 2);
    row('cone', 5560, 5592, 4, half - 0.4);
    for (let s = at(5835) + 6; s < at(6100); s += 2.7) kit.loose('hoarding', s, half - 0.55, { yaw: Math.PI / 2 });
    row('cone', 1405, 1440, 5, -half + 0.6);
    row('drum', 5005, 5030, 4.5, half - 0.6);
    row('hoarding', 5008, 5026, 2.7, -half + 0.45, Math.PI / 2);
    row('drum', 2860, 2880, 5, -half + 0.6);
    row('cone', 3340, 3372, 4, -half + 0.5);
    row('bollard', 4455, 4490, 3, -half + 0.45);
    row('cone', 4880, 4900, 4, half - 0.5);
    row('drum', 1812, 1822, 3, -half + 0.6);

    // Real footprints near the road, simpler blocks beyond.
    // What Street View shows for each building that can be recognised from the road, and a few that the map lacks.
    for (const b of map.buildings) {
      const seen = SEEN[`${b[3]},${b[4]}`];
      if (!seen) {
        // Between Nazrul Tirtha and the Sector V bridge nothing else rises above the trees.
        if (b[0] > 4590 && b[0] < 5420 && b[1] > 7) [b[1], b[2]] = [4 + (b[1] % 3), b[2] % 2 ? 7 : 6];
        else if (b[0] >= 5420 && b[0] < 5700) b[1] = Math.min(b[1], 8);
        continue;
      }
      const [floors, style, tint, more] = seen;
      b[1] = floors;
      b[2] = style;
      b.look = { ...more, tint };
    }
    const extra = UNMAPPED.map(([ref, lat, w, d, floors, style, tint, more]) => kit.plot(at(ref), lat, w, d, floors, style, { ...more, tint }));
    for (const on of UNMAPPED_AT) extra.push(Object.assign([0, 0, 0, on[0] * 10, on[1] * 10], { s: track.P.project(on[0], on[1]).s, look: { on: [on] } }));
    kit.footprints([...map.buildings, ...extra], { signs: ROOFTOP_NAMES.length });
    kit.distant(map.far);
    clearedGround(kit, at(950), at(1318));

    streetLife(kit, 20, L - 40);
    // Traffic held up behind the barricades, on the carriageway that leads to them, until the race is over.
    const held = [
      [['taxi', 5.4, 0], ['private', 8.4, 1], ['auto', 4.6, 2], ['hatch', 5.2, 3], ['cab', 12, 0], ['taxi', 11.4, 2], ['minibus', 14.5, 3], ['auto', 16, 1], ['auto', 19.4, 1], ['coach', 23, 0], ['cab', 17.5, 2]],
      [['minibus', 6.6, 0], ['cab', 5, 1], ['taxi', 5.6, 2], ['auto', 4.4, 3], ['auto', 8, 3], ['hatch', 11.2, 1], ['private', 14.6, 2], ['taxi', 14, 0]],
    ];
    track.turns.forEach((t, k) => {
      const path = t.sign > 0 ? track.O : track.P;
      const [s, out] = [path.s[t.i], t.sign * (t.radius + track.half + 1.6)];
      for (const [name, back, lane] of held[k]) {
        const lat = -5.25 + lane * 3.5;
        const p = path.at(s + out + t.sign * back, lat);
        kit.place(`parked_${name}`, p.x, p.y + 0.07 * (1 - Math.abs(lat) / track.half), p.z, p.heading + (t.sign > 0 ? Math.PI : 0) + 0.03 * (((back * 7) % 3) - 1), track.P.s[p.i]);
      }
    });
    for (const [p, dock] of cycles) kit.place('bicycle', p.x, p.y, p.z, dock.yaw, dock.s);
    // Autos waiting for passengers by the garden before the gate.
    for (let i = 0; i < 6; i++) {
      const p = track.P.at(at(2330) + i * 4.4, -track.half - 6.4 - (i % 2) * 0.5);
      if (!kit.isBlocked(p.x, p.z, 1)) kit.place('parked_auto', p.x, GROUND_Y + 0.1, p.z, p.heading + Math.PI + 0.04 * (i % 3), at(2330));
    }

    // Crowds where people would gather, small knots of them in between, and somebody at every tea stall.
    const { crowd } = kit;
    crowd.line(S - 22, S + 62, 3);
    for (const c of track.checkpoints) if (c.dir > 0) crowd.line(c.ps - 78, c.ps - 24, 3);
    crowd.line(gate + 24, gate + 74, 3);
    const [far, home1] = track.turns;
    crowd.line(far.ps - 95, far.ps + 6, 3, 0.92);
    const some = makeRng(77);
    for (let s = S + 190; s < F - 140; s += some.range(130, 260)) crowd.line(s, s + some.range(4, 15), some.int(1, 2), 0.8);
    // The other footpath sees the race come home.
    for (const c of track.checkpoints) if (c.dir < 0) crowd.line(c.ps + 24, c.ps + 74, 2, 0.8, true);
    crowd.line(far.ps - 60, far.ps - 4, 2, 0.85, true);
    crowd.line(home1.ps + 6, home1.ps + 90, 2, 0.85, true);
    for (let s = S + 240; s < F - 240; s += some.range(170, 320)) crowd.line(s, s + some.range(4, 13), some.int(1, 2), 0.8, true);
    for (const t of kit.stalls) crowd.atStall(t);
    crowd.stroll(S - 20, F, 70);
    crowd.stroll(S + 20, F, 46, true);

    // Lamps and planting, following what lines each stretch.
    kit.lamps(18, L - 30, { single: (s) => s > at(6000) && s < at(8480), grey: (s) => s >= at(8480) });
    // Weighted by repetition.
    const shade = ['rain_tree', 'neem', 'kadam', 'rain_tree2', 'chhatim', 'neem', 'rain_tree', 'gulmohar'];
    const palms = ['royal_palm', 'royal_palm', 'date_palm'];
    kit.avenue({ from: 10, to: at(1000), every: 11, side: 'left', lat: 3.6, kinds: ['royal_palm', 'royal_palm', 'neem'], scale: [0.85, 1.1] });
    kit.avenue({ from: 10, to: at(1200), every: 12, side: 'right', lat: 3.6, kinds: ['royal_palm', 'royal_palm', 'rain_tree2', 'kadam', 'rain_tree'], scale: [0.8, 1.05] });
    kit.avenue({ from: at(1200), to: gate - 90, every: 13, side: 'right', lat: 3.5, kinds: ['kadam', 'debdaru', 'chhatim', 'gulmohar', 'rain_tree'], scale: [0.75, 1] });
    kit.avenue({ from: at(1000), to: gate - 90, every: 13, side: 'left', lat: 3.5, kinds: ['debdaru', 'chhatim', 'rain_tree2', 'debdaru', 'neem'], scale: [0.75, 1] });
    // Rows of palms stand behind the far railing in two places, mixed shade trees everywhere else.
    const rows = [[at(4020), at(4120)], [at(4545), at(4725)]];
    for (const [a, b] of [[gate + 90, rows[0][0]], [rows[0][1], rows[1][0]], [rows[1][1], W]]) kit.avenue({ from: a, to: b, every: 12, side: 'right', lat: 3.6, kinds: ['neem', 'kadam', 'rain_tree2', 'date_palm', 'gulmohar', 'chhatim'], scale: [0.75, 1.05] });
    for (const [a, b] of rows) kit.avenue({ from: a, to: b, every: 5.5, side: 'right', lat: 2.6, kinds: ['royal_palm'], scale: [0.7, 0.95], jitter: 0.5 });
    kit.scatter({ from: at(4550), to: at(4730), count: 60, side: 'right', near: 5.5, far: 26, among: true, kinds: ['rain_tree', 'neem', 'kadam', 'royal_palm', 'shrub'], scale: [0.8, 1.15] });
    kit.avenue({ from: gate + 90, to: W, every: 14, side: 'left', lat: 3.4, kinds: ['small_tree', 'kadam', 'date_palm'], scale: [0.75, 1] });
    kit.medianGarden(20, gate - 110, ['small_tree', 'debdaru', 'rain_tree', 'shrub', 'flower_shrub', 'royal_palm', 'shrub']);
    // New Town proper: tall shade trees down the middle.
    kit.medianGarden(gate + 120, W, ['neem', 'kadam', 'rain_tree2', 'shrub', 'small_tree', 'chhatim'], { every: 8, row: ['neem', 'kadam', 'chhatim', 'neem', 'small_tree'] });
    kit.medianFlowers(20, gate - 100);
    // Scrubby bushes along the far kerb before the gate.
    for (let s = at(1010); s < at(1800); s += 2.6) {
      const i = track.P.indexAt(s);
      if (!kit.openR(i) && track.P.y[i] < 0.12 && kit.rng() < 0.8) kit.inst.add('shrub', kit.matrix(track.O.s[i], half + 0.95, { path: track.O, y: 0.16, yaw: kit.rng() * 6.28, scale: kit.rng.range(0.32, 0.55) }), s);
    }
    for (const side of ['left', 'right']) {
      kit.scatter({ from: 0, to: at(1050), count: 330, side, near: 7, far: 46, kinds: [...shade, 'coconut', 'shrub'] });
      kit.scatter({ from: at(1050), to: gate - 60, count: 210, side, near: 7, far: 40, kinds: [...shade, ...palms, 'shrub', 'flower_shrub'] });
      kit.scatter({ from: gate + 60, to: at(5100), count: 520, side, near: 7, far: 48, kinds: [...shade, 'date_palm', 'coconut', 'shrub', 'small_tree', 'banana'] });
      kit.scatter({ from: at(5100), to: W, count: 190, side, near: 7, far: 40, kinds: [...shade, 'coconut', 'date_palm', 'shrub'] });
    }
    for (const [a, b, every, kinds] of [
      [2180, 2330, 9, ['rain_tree', 'neem', 'kadam', 'gulmohar']],
      [2545, 2780, 11, ['neem', 'kadam', 'rain_tree2', 'small_tree']],
      [2765, 2850, 9, ['royal_palm', 'date_palm', 'neem']],
      [2860, 3150, 9, ['neem', 'kadam', 'rain_tree2', 'neem', 'debdaru']],
      [3160, 3340, 9, ['date_palm', 'royal_palm', 'date_palm', 'kadam']],
    ]) for (const lat of [3.7, 6.2]) kit.avenue({ from: at(a) + lat, to: at(b), every: every * 1.3, side: 'left', lat, kinds, scale: [0.7, 0.95], jitter: 1.4 });
    // Right up to the walls, unlike the rest of the planting.
    kit.scatter({ from: at(2150), to: at(2430), count: 90, side: 'left', near: 6.5, far: 30, among: true, kinds: ['rain_tree', 'neem', 'kadam', 'gulmohar', 'shrub'], scale: [0.9, 1.3] });
    kit.scatter({ from: at(5060), to: at(5640), count: 150, side: 'right', near: 7, far: 40, kinds: ['coconut', 'rain_tree', 'date_palm', 'neem', 'coconut', 'royal_palm'], scale: [1.15, 1.6] });
    kit.scatter({ from: at(5060), to: at(5500), count: 80, side: 'left', near: 18, far: 60, kinds: ['rain_tree', 'coconut', 'neem', 'kadam'], scale: [1.1, 1.5] });
    // A plantation that hides everything behind it, and the feathery dark trees beyond the canal.
    kit.scatter({ from: at(1555), to: at(1775), count: 210, side: 'left', near: 6.5, far: 34, kinds: ['rain_tree', 'neem', 'debdaru', 'kadam', 'rain_tree2', 'shrub'], scale: [1, 1.45] });
    kit.scatter({ from: at(4110), to: at(4290), count: 70, side: 'left', near: 9, far: 60, kinds: ['debdaru', 'debdaru', 'shrub'], scale: [0.9, 1.5] });
    kit.scatter({ from: at(4430), to: at(4620), count: 90, side: 'right', near: 6.5, far: 30, kinds: ['rain_tree', 'kadam', 'coconut', 'neem', 'royal_palm'], scale: [1, 1.35] });
    kit.parks(map.parks, shade);
    kit.meadow(0, L);
    kit.potholes = roadWear(kit, 8, L - 10);
    saltLakeGreen(kit, map);
    kit.finish({ rooftopNames: ROOFTOP_NAMES });

    return hooks;
  },
};
