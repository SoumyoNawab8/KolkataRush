// The four cars of the game, all made up for it:
//   Jhor       a mid-engined coupe, good at everything
//   Baghini    a mid-engined V12 wedge with a tigress's stripes
//   Rajbari GT a long-nosed grand tourer in two tones
//   Jonaki     an electric hypercar with a light bar from side to side
// The player picks one of them, the others race against it. spec shapes the body (bodywork.js), look places the lamps,
// grilles and shut lines (rivalModel.js), tune is what the car is good at next to TUNING in physics.js: 1 is the same.

import * as THREE from 'three';

const v3 = (hex) => new THREE.Color(hex);
const v4 = (...a) => new THREE.Vector4(...a);

export const PAINTS = [
  { id: 'taxi', name: 'Taxi yellow', color: '#e3a800' },
  { id: 'red', name: 'Tram red', color: '#b3140f' },
  { id: 'blue', name: 'Kerb blue', color: '#0e4fb8' },
  { id: 'white', name: 'Marble white', color: '#e9ebec' },
  { id: 'green', name: 'Maidan green', color: '#0d5a3a' },
];

export const CARS = [
  {
    id: 'jhor',
    name: 'Jhor',
    dot: '#ffcf33',
    paint: '#e3a800',
    metal: 0.38,
    rims: '#ffffff',
    caliper: '#c4170c',
    plate: 'WB 02 KR 2026',
    wheels: { front: 1.36, rear: -1.33, track: 0.86 },
    engine: { type: 'sawtooth', pitch: 1 },
    tune: {},
    pipes: [[0.285, 0.4], [0.395, 0.4]],
    spec: {
      rear: -2.2,
      front: 2.26,
      inner: 0.64,
      width: [[-2.2, 0.8], [-2.12, 0.885], [-1.95, 0.95], [-1.4, 1.0], [-0.6, 0.93], [0.3, 0.915], [1.3, 0.995], [1.85, 0.92], [2.12, 0.8], [2.26, 0.66]],
      shoulder: [[-2.2, 0.8], [-2.1, 0.86], [-1.4, 0.89], [-0.5, 0.82], [0.4, 0.78], [1.3, 0.8], [1.8, 0.66], [2.12, 0.53], [2.26, 0.46]],
      centre: [[-2.2, 0.88], [-2.08, 0.955], [-1.5, 0.96], [-0.4, 0.92], [0.7, 0.88], [1.3, 0.84], [1.9, 0.68], [2.16, 0.55], [2.26, 0.47]],
      sill: [[-2.2, 0.44], [-1.9, 0.34], [-1.76, 0.3], [-0.8, 0.19], [1, 0.18], [2.1, 0.18], [2.26, 0.22]],
      cabin: {
        from: -1.75,
        to: 1.02,
        roof: [[-1.75, 0.95], [-1.1, 1.1], [-0.55, 1.2], [-0.1, 1.225], [0.25, 1.17], [0.7, 0.98], [1.02, 0.84]],
        belt: [[-1.75, 0.66], [-0.9, 0.78], [0, 0.8], [0.6, 0.75], [1.02, 0.66]],
        top: [[-1.75, 0.54], [-0.6, 0.55], [0.1, 0.57], [0.6, 0.6], [1.02, 0.62]],
        glassSide: (z) => (z > -0.78 && z < -0.2) || (z > -0.12 && z < 0.6),
        glassTop: (z) => z > 0.2 || (z < -0.62 && z > -1.5),
      },
    },
    // For when a rival drives it: the player's own has a shader to itself (carDetail.js).
    look: {
      uDoor: v4(0.02, 0.55, 0.64, 0.29), uBonnet: v4(1.36, 0.64, 0.5, 0.95), uInlet: v4(-0.8, 0.555, 0.075, 0.105),
      uGrille: v4(0, 0.34, 0.52, 0.075), uStyle: v4(0.9, 0, 0, 0.235),
      uHeadA: v4(0.42, 0.545, 0.6, 0.565), uHeadB: v4(0.6, 0.565, 0.76, 0.65), uHeadR: v4(0.036, 0, 0.011, 0),
      uTailA: v4(0.43, 0.725, 0.43, 0.725), uTailB: v4(0.63, 0.725, 0.63, 0.725), uTailR: v4(0.08, 0.06, 0.013, 1),
      uLow: v3('#000000'), uLowY: -1, uAccent: v3('#0b0c0d'),
    },
    extras: 'spoiler',
  },
  {
    id: 'baghini',
    name: 'Baghini',
    dot: '#ff7a1a',
    paint: '#e06a00',
    metal: 0.42,
    rims: '#54575c',
    caliper: '#e8b010',
    plate: 'WB 06 BG 0012',
    wheels: { front: 1.38, rear: -1.34, track: 0.875 },
    engine: { type: 'sawtooth', pitch: 1.16 },
    tune: { power: 1.09, grip: 0.95 },
    pipes: [[0.057, 0.6], [0.17, 0.6]],
    spec: {
      rear: -2.22, front: 2.3, inner: 0.64,
      width: [[-2.22, 0.84], [-2.1, 0.93], [-1.9, 0.985], [-1.35, 1.02], [-0.7, 0.94], [0.2, 0.905], [1.38, 1.0], [1.9, 0.95], [2.2, 0.82], [2.3, 0.68]],
      shoulder: [[-2.22, 0.82], [-2.05, 0.885], [-1.35, 0.9], [-0.5, 0.79], [0.4, 0.75], [1.0, 0.815], [1.38, 0.835], [1.85, 0.665], [2.2, 0.48], [2.3, 0.41]],
      centre: [[-2.22, 0.86], [-2.05, 0.93], [-1.4, 0.94], [-0.4, 0.9], [0.6, 0.83], [1.25, 0.755], [1.9, 0.6], [2.2, 0.49], [2.3, 0.42]],
      sill: [[-2.22, 0.46], [-1.95, 0.34], [-1.78, 0.28], [-0.8, 0.16], [1, 0.15], [2.15, 0.15], [2.3, 0.2]],
      bulge: [[0, 0.86], [0.22, 0.95], [0.5, 0.985], [0.74, 1], [0.9, 0.97], [1, 0.92]],
      cabin: {
        from: -1.6, to: 1.24,
        roof: [[-1.6, 0.94], [-1.0, 1.05], [-0.45, 1.125], [-0.02, 1.135], [0.35, 1.07], [0.8, 0.91], [1.24, 0.76]],
        belt: [[-1.6, 0.58], [-0.8, 0.73], [0, 0.77], [0.7, 0.71], [1.24, 0.6]],
        top: [[-1.6, 0.44], [-0.5, 0.49], [0.15, 0.53], [0.7, 0.55], [1.24, 0.57]],
        glassSide: (z) => (z > -0.62 && z < -0.24) || (z > -0.17 && z < 0.78),
        glassTop: (z) => z > 0.18 || (z < -0.55 && z > -1.42),
      },
    },
    look: {
      uDoor: v4(0.14, 0.52, 0.62, 0.27), uBonnet: v4(1.52, 0.58, 0.42, 1.18), uInlet: v4(-0.76, 0.56, 0.12, 0.15),
      uGrille: v4(0.5, 0.275, 0.25, 0.075), uStyle: v4(0.5, 0, 1, 0.22), // corner, bars, stripes, black below
      uHeadA: v4(0.4, 0.485, 0.8, 0.615), uHeadB: v4(0.8, 0.615, 0.7, 0.525), uHeadR: v4(0.034, 0, 0.0085, 0),
      uTailA: v4(0.34, 0.735, 0.8, 0.77), uTailB: v4(0.34, 0.735, 0.48, 0.665), uTailR: v4(0.03, 0, 0.011, 0),
      uLow: v3('#000000'), uLowY: -1, uAccent: v3('#0b0c0d'),
    },
    extras: 'wing',
  },
  {
    id: 'rajbari',
    name: 'Rajbari GT',
    dot: '#d9c391',
    paint: '#a8946a',
    metal: 0.62,
    rims: '#e2c98f',
    caliper: '#5a0d18',
    plate: 'WB 02 RJ 1905',
    wheels: { front: 1.47, rear: -1.38, track: 0.85 },
    engine: { type: 'sawtooth', pitch: 0.82 },
    tune: { power: 1.14, traction: 0.88, drag: 0.96, grip: 0.97 },
    pipes: [[0.5, 0.37], [0.6, 0.37]],
    spec: {
      rear: -2.3, front: 2.33, inner: 0.62,
      width: [[-2.3, 0.74], [-2.15, 0.86], [-1.85, 0.94], [-1.38, 0.99], [-0.6, 0.92], [0.4, 0.9], [1.47, 0.98], [1.9, 0.94], [2.2, 0.84], [2.33, 0.72]],
      shoulder: [[-2.3, 0.78], [-2.1, 0.88], [-1.38, 0.94], [-0.5, 0.87], [0.4, 0.85], [1.47, 0.88], [1.9, 0.79], [2.2, 0.67], [2.33, 0.57]],
      centre: [[-2.3, 0.84], [-2.1, 0.95], [-1.5, 1.0], [-0.5, 0.97], [0.5, 0.99], [1.3, 0.97], [1.9, 0.86], [2.2, 0.73], [2.33, 0.62]],
      sill: [[-2.3, 0.42], [-1.95, 0.31], [-0.9, 0.2], [1, 0.19], [2.15, 0.19], [2.33, 0.24]],
      cabin: {
        from: -2.02, to: 0.66,
        roof: [[-2.02, 0.95], [-1.5, 1.12], [-0.95, 1.25], [-0.5, 1.29], [-0.15, 1.265], [0.25, 1.11], [0.66, 0.955]],
        belt: [[-2.02, 0.54], [-1.0, 0.73], [-0.2, 0.77], [0.3, 0.73], [0.66, 0.66]],
        top: [[-2.02, 0.4], [-1.0, 0.52], [-0.3, 0.56], [0.2, 0.59], [0.66, 0.6]],
        glassSide: (z) => (z > -1.3 && z < -0.56) || (z > -0.49 && z < 0.3),
        glassTop: (z) => z > -0.04 || (z < -1.02 && z > -1.86),
      },
    },
    look: {
      uDoor: v4(-0.18, 0.57, 0.68, 0.3), uBonnet: v4(1.36, 0.62, 0.68, 0.72), uInlet: v4(0.92, 0.6, 0.09, 0.055),
      uGrille: v4(0, 0.425, 0.44, 0.135), uStyle: v4(0.92, 1, 0, 0.215),
      uHeadA: v4(0.6, 0.665, 0.6, 0.665), uHeadB: v4(0.755, 0.68, 0.755, 0.68), uHeadR: v4(0.062, 0.05, 0.006, 1),
      uTailA: v4(0.45, 0.7, 0.45, 0.7), uTailB: v4(0.62, 0.7, 0.62, 0.7), uTailR: v4(0.066, 0.045, 0.012, 1),
      uLow: v3('#2c040c'), uLowY: 0.735, uAccent: v3('#e7d3a0'),
    },
    extras: 'chrome',
  },
  {
    id: 'jonaki',
    name: 'Jonaki',
    dot: '#a06bff',
    paint: '#33127a',
    metal: 0.6,
    rims: '#c9ced6',
    caliper: '#19d3b0',
    plate: 'WB 10 EV 0808',
    wheels: { front: 1.36, rear: -1.4, track: 0.87 },
    engine: { type: 'triangle', pitch: 3.4 },
    tune: { power: 0.94, traction: 1.2, grip: 1.03 },
    pipes: [],
    electric: true,
    spec: {
      rear: -2.28, front: 2.24, inner: 0.64,
      width: [[-2.28, 0.76], [-2.1, 0.89], [-1.4, 1.01], [-0.5, 0.95], [0.4, 0.92], [1.36, 0.99], [1.85, 0.93], [2.12, 0.8], [2.24, 0.64]],
      shoulder: [[-2.28, 0.75], [-2.05, 0.82], [-1.4, 0.87], [-0.4, 0.78], [0.5, 0.765], [1.0, 0.83], [1.36, 0.845], [1.8, 0.71], [2.1, 0.55], [2.24, 0.45]],
      centre: [[-2.28, 0.81], [-2.0, 0.89], [-1.3, 0.94], [-0.3, 0.92], [0.7, 0.86], [1.36, 0.8], [1.85, 0.68], [2.1, 0.56], [2.24, 0.47]],
      sill: [[-2.28, 0.44], [-1.95, 0.3], [-0.9, 0.17], [1, 0.16], [2.1, 0.17], [2.24, 0.23]],
      crown: 3,
      cabin: {
        from: -2.06, to: 1.32,
        roof: [[-2.06, 0.87], [-1.4, 1.01], [-0.7, 1.14], [-0.05, 1.18], [0.4, 1.12], [0.9, 0.95], [1.32, 0.8]],
        belt: [[-2.06, 0.32], [-1.2, 0.6], [-0.2, 0.77], [0.6, 0.72], [1.32, 0.6]],
        top: [[-2.06, 0.2], [-1.2, 0.41], [-0.2, 0.55], [0.6, 0.57], [1.32, 0.56]],
        glassSide: (z) => z > -0.98 && z < 0.82,
        glassTop: (z) => z > -1.28,
      },
    },
    look: {
      uDoor: v4(0.1, 0.52, 0.7, 0.28), uBonnet: v4(1.6, 0.52, 0.32, 1.26), uInlet: v4(1.0, 0.5, 0.0, 0.0),
      uGrille: v4(0.36, 0.29, 0.3, 0.038), uStyle: v4(0.95, 0, 0, 0.235),
      uHeadA: v4(0, 0.455, 0.56, 0.505), uHeadB: v4(0.56, 0.505, 0.8, 0.63), uHeadR: v4(0.026, 0, 0.0075, 0),
      uTailA: v4(0, 0.735, 0.66, 0.735), uTailB: v4(0.66, 0.735, 0.76, 0.6), uTailR: v4(0.026, 0, 0.01, 0),
      uLow: v3('#000000'), uLowY: -1, uAccent: v3('#19d3b0'),
    },
    extras: 'fin',
  },
];

export const carById = (id) => CARS.find((d) => d.id === id) || CARS[0];

/** Who drives what: whoever's car the player has taken drives the Jhor instead. */
export const rivalsTo = (id) => CARS.slice(1).map((d) => (d.id === id ? CARS[0] : d));

/** The paints a car can have: its own first, unless that is one of the usual ones anyway. */
export const paintsOf = (d) => (d === CARS[0] ? PAINTS : [{ id: 'own', name: `${d.name}'s own colour`, color: d.paint }, ...PAINTS]);
