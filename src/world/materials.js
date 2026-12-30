// Shared PBR materials. Keeping these few in number keeps draw-call state changes low.

import * as THREE from 'three';
import { FACADE_TILE, railingTexture } from './textures.js';
import { weather } from './shading.js';

/** Mirror-coated curtain wall: panes that each hang a hair out of true between thin pale mullions, one texture to 8 storeys. */
function mirrorPanes() {
  const n = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  g.fillStyle = '#dfe6ea';
  g.fillRect(0, 0, n, n);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const h = ((Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1 + 1) % 1;
      const l = 78 + h * 13 - (y % 2 ? 9 : 0); // the panel across each floor slab is a little darker
      g.fillStyle = `hsl(205, 12%, ${l}%)`;
      g.fillRect(x * 64 + 1.5, y * 64 + (y % 2 ? 2 : 1), 61, y % 2 ? 60 : 62);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/**
 * Facade material for instanced unit boxes: window size stays constant whatever the building's
 * scale, because UVs are rebuilt from the instance scale in the vertex shader.
 */
function facadeMaterial(tex, vertexColors = false) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors,
    map: tex.map,
    roughnessMap: tex.orm,
    metalnessMap: tex.orm,
    roughness: 1,
    metalness: 1,
    emissiveMap: tex.lit,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    normalMap: tex.normal,
    normalScale: new THREE.Vector2(0.75, 0.75),
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n#ifdef USE_INSTANCING\nattribute vec2 aFacade;\n#endif')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        #ifdef USE_INSTANCING
          vec3 iSize = vec3( length( instanceMatrix[0].xyz ), length( instanceMatrix[1].xyz ), length( instanceMatrix[2].xyz ) );
          vec2 fUv = abs( normal.y ) > 0.5
            ? vec2( 0.004 )
            : vec2( ( abs( normal.x ) > 0.5 ? position.z * iSize.z + iSize.z * 0.5 : position.x * iSize.x + iSize.x * 0.5 ),
                    ( position.y + 0.5 ) * iSize.y ) / ${FACADE_TILE.toFixed(1)} + aFacade;
          vMapUv = fUv;
          vRoughnessMapUv = fUv;
          vMetalnessMapUv = fUv;
          vEmissiveMapUv = fUv;
          #ifdef USE_NORMALMAP
            vNormalMapUv = fUv;
          #endif
        #endif`
      );
  };
  return mat;
}

export function createMaterials(tex) {
  const lit = { lightMap: tex.lampPools, lightMapIntensity: 0 };
  const std = (o) => new THREE.MeshStandardMaterial(o);
  tex.lampPools.channel = 1;

  const signal = (c) => new THREE.MeshBasicMaterial({ color: c });
  const leaf = (map) => std({ map, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.84, metalness: 0, alphaToCoverage: true });

  const stone = { normalMap: tex.concrete.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughnessMap: tex.concrete.rough, roughness: 1 };

  const m = {
    road: std({ map: tex.road.map, roughnessMap: tex.road.rough, roughness: 1, metalness: 0, normalMap: tex.road.normal, normalScale: new THREE.Vector2(0.55, 0.55), ...lit }),
    wear: std({ map: tex.wear.map, normalMap: tex.wear.normal, roughness: 0.86, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...lit }),
    vehicle: std({ vertexColors: true, roughness: 0.32, metalness: 0.25 }),
    sideRoad: std({ map: tex.road.map, roughness: 0.92 }),
    kerb: std({ color: 0xd2c9b8, map: tex.kerb, normalMap: tex.concrete.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.7, ...lit }),
    pavers: std({ map: tex.pavers.map, normalMap: tex.pavers.normal, roughness: 0.88, ...lit }),
    grass: std({ map: tex.grass.map, normalMap: tex.grass.normal, roughness: 1 }),
    medianGrass: std({ map: tex.grass.map, normalMap: tex.grass.normal, roughness: 1, ...lit }),
    hedge: std({ color: 0xb9b295, map: tex.hedge.map, normalMap: tex.hedge.normal, roughness: 0.9, ...lit }),
    concrete: std({ map: tex.concrete.map, ...stone, ...lit }),
    plaza: std({ map: tex.concrete.map, ...stone, color: 0xa7a29a }),
    dirt: std({ map: tex.dirt.map, normalMap: tex.dirt.normal, roughness: 1 }), // bare earth of cleared plots
    railing: std({ map: railingTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3 }),
    rail: std({ color: 0xb9c0c6, roughness: 0.38, metalness: 0.85, side: THREE.DoubleSide, ...lit }),
    water: std({ color: 0x31525a, roughness: 0.07, metalness: 0.55, normalMap: tex.waterNormal, normalScale: new THREE.Vector2(0.32, 0.32) }),

    // Vertex-coloured workhorses for merged props and landmarks.
    paint: std({ vertexColors: true, roughness: 0.62, metalness: 0.05 }),
    metal: std({ vertexColors: true, roughness: 0.3, metalness: 0.8 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    glass: new THREE.MeshStandardMaterial({ color: 0x7fb4d6, roughness: 0.06, metalness: 0.7, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),

    ...Object.fromEntries(Object.entries(tex.foliage).map(([k, t]) => [k, leaf(t)])),
    facades: {},
    shops: std({ map: tex.shops.map, emissiveMap: tex.shops.lit, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.7 }),
    facadeRing: std({ vertexColors: true, roughness: 0.12, metalness: 0.55, emissive: 0xbfe0d8, emissiveIntensity: 0 }),
    mirror: std({ vertexColors: true, map: mirrorPanes(), normalMap: tex.facades.blueGlass.normal, normalScale: new THREE.Vector2(0.35, 0.35), emissiveMap: tex.facades.blueGlass.lit, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.09, metalness: 0.88 }),
    marking: std({ vertexColors: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    bark: std({ vertexColors: true, map: tex.bark.map, normalMap: tex.bark.normal, roughness: 0.95 }),
    asphalt: std({ map: tex.road.map, color: 0xb9b2a8, roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }),
    parapet: std({ map: tex.kerb, ...stone, ...lit }),
    viaduct: std({ map: tex.concrete.map, ...stone, color: 0xfffaf0 }),
    plaster: std({ map: tex.concrete.map, ...stone, color: 0xe6dcc6 }), // boundary walls
    trim: std({ vertexColors: true, roughness: 0.88 }), // slabs, parapets and balconies
    peach: std({ map: tex.concrete.map, ...stone, color: 0xf6dfcc }),
    sigR: signal(0xff1408), sigA: signal(0xffa000), sigG: signal(0x10ff58),
  };
  // The same facades twice: for instanced boxes, and for merged footprints and models with their own UVs and tints.
  m.walls = {};
  for (const [name, t] of Object.entries(tex.facades)) {
    m.facades[name] = facadeMaterial(t);
    m.walls[name] = facadeMaterial(t, true);
  }
  // Procedural weathering, wetness and leaf translucency on top of the painted maps.
  weather(m.road, 'road', { lanes: true });
  for (const k of ['asphalt', 'sideRoad', 'wear']) weather(m[k], 'road');
  for (const k of ['grass', 'medianGrass']) weather(m[k], 'grass');
  for (const k of ['pavers', 'plaza', 'dirt']) weather(m[k], 'paving');
  for (const k of ['kerb', 'concrete', 'parapet', 'viaduct', 'peach', 'plaster']) weather(m[k], 'masonry');
  weather(m.trim, 'facade');
  for (const x of [...Object.values(m.walls), ...Object.values(m.facades)]) weather(x, 'facade');
  for (const k of ['glass', 'metal', 'facadeRing', 'mirror', 'vehicle']) weather(m[k], 'gloss');
  for (const k of Object.keys(tex.foliage)) if (k !== 'litter') weather(m[k], 'leaf');
  weather(m.hedge, 'leaf', { still: true });
  m.blades.color.set('#a9bd78');
  m.kash.color.set('#d9dfc0');
  Object.assign(m.litter, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.95 });
  weather(m.water, 'water');
  m.detailed = Object.values(m).concat(Object.values(m.walls), Object.values(m.facades)).filter((x) => x.normalMap && x !== m.water);
  m.windows = [...Object.values(m.facades), ...Object.values(m.walls), m.shops, m.facadeRing, m.mirror];
  m.lightMapped = [m.road, m.wear, m.kerb, m.pavers, m.medianGrass, m.hedge, m.concrete, m.rail, m.parapet];
  m.signs = []; // unlit sign materials registered by the kit, dimmed by day and boosted by night
  return m;
}
