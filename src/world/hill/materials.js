// Materials that only the Darjeeling map uses.

import * as THREE from 'three';
import { shared, weather } from '../shading.js';
import { canvas, toTexture } from '../textures.js';
import { facades } from './facades.js';
import { cliff, corrugated, flagPrint, hillRoad, mossStone, needles, shopFronts, undergrowth } from './textures.js';

/**
 * Ground cover of the hills. Vertex colour red is brightness, green how much bare rock shows, blue how much of it is
 * planted with tea: there the slope falls in terraces, each with its rows of clipped bushes and a path between.
 */
function hillside(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex.map, normalMap: tex.normal, roughness: 0.96, vertexColors: true });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHill;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvHill = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHill;\nuniform sampler2D tNoise;\nuniform float uWet;')
      .replace('#include <color_fragment>', `
        vec4 hA = texture2D( tNoise, vHill.xz / 190.0 );
        vec4 hB = texture2D( tNoise, vHill.zx / 31.0 );
        float lum = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) * 6.0;
        vec3 wild = mix( vec3( 0.052, 0.088, 0.030 ), vec3( 0.120, 0.150, 0.048 ), hA.g * 0.6 + hB.r * 0.4 ) * lum;
        float level = vHill.y / 1.65 + hA.r * 0.8;
        float row = fract( level );
        float path = smoothstep( 0.0, 0.10, row ) * ( 1.0 - smoothstep( 0.80, 0.98, row ) );
        vec3 tea = mix( vec3( 0.060, 0.052, 0.026 ), mix( vec3( 0.070, 0.165, 0.024 ), vec3( 0.150, 0.275, 0.040 ), row * 0.7 + hB.g * 0.4 ), path ) * ( 0.55 + 0.45 * lum );
        vec3 rock = vec3( 0.150, 0.130, 0.105 ) * ( 0.6 + 0.8 * hB.b ) * ( 0.6 + 0.4 * lum );
        diffuseColor.rgb = mix( mix( wild, tea, vColor.b ), rock, vColor.g ) * vColor.r * ( 1.0 - 0.28 * uWet );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * ( 1.0 - 0.3 * uWet );');
  };
  m.customProgramCacheKey = () => 'hillside';
  return m;
}

/** Cloth on a line: hangs from the top edge and flutters, more in a gust. */
function cloth(map) {
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.9 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        float ph = dot( instanceMatrix[ 3 ].xz, vec2( 0.9, 1.3 ) );
        float hang = - position.y / 0.4;
        float blow = 0.10 + uWind.y * 0.34;
        transformed.z += hang * ( blow * ( 0.5 + 0.5 * sin( uTime * 1.3 + ph * 0.13 ) ) + blow * 0.55 * sin( uTime * ( 5.0 + 4.0 * uWind.y ) + ph + position.x * 6.0 ) );
        transformed.y += hang * hang * blow * 0.22;
        transformed.x += hang * 0.05 * sin( uTime * 3.1 + ph * 1.7 );
        #endif`);
  };
  m.customProgramCacheKey = () => 'prayerflag';
  return m;
}

/** Windows of the cottages up the hill: every pane goes its own way, dark, yellow or the white of a tube. */
function panes() {
  const m = new THREE.MeshStandardMaterial({ color: 0x33424b, roughness: 0.25, metalness: 0.2, emissive: 0xffffff, emissiveIntensity: 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLamp;\nfloat chance( vec3 p ) { return fract( sin( dot( p, vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.55 ); }')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 which = floor( ( position + 0.05 ) / vec3( 1.8, 3.0, 2.5 ) + 0.5 );
        #ifdef USE_INSTANCING
        which += floor( instanceMatrix[ 3 ].xyz );
        #endif
        float k = chance( which );
        vLamp = k < 0.52 ? vec3( 0.0 ) : k > 0.93 ? vec3( 0.42, 0.55, 0.60 ) : mix( vec3( 0.60, 0.22, 0.06 ), vec3( 0.80, 0.50, 0.22 ), fract( k * 9.0 ) );`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLamp;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vLamp;');
  };
  m.customProgramCacheKey = () => 'cottage panes';
  return m;
}

export function hillMaterials(kit) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const road = hillRoad();
  const stone = mossStone();
  const rock = cliff();
  const tin = corrugated();
  const wall = facades();
  const shops = shopFronts();
  const cover = undergrowth();
  const light = toTexture(canvas(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 8; i++) r.addColorStop(i / 8, `rgba(255,255,255,${(0.5 + 0.5 * Math.cos((i / 8) * Math.PI)) ** 1.4})`);
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  }), { repeat: false });
  const m = {
    road: weather(std({ map: road.map, roughnessMap: road.rough, roughness: 1, normalMap: road.normal, normalScale: new THREE.Vector2(0.6, 0.6) }), 'road', { lanes: true }),
    // Bare asphalt between the painted edge and the wall, where the rails are let in.
    apron: weather(std({ color: 0x5b5a55, roughness: 0.95, normalMap: road.normal }), 'road'),
    stone: std({ map: stone.map, normalMap: stone.normal, roughness: 0.92 }),
    rock: std({ map: rock.map, normalMap: rock.normal, normalScale: new THREE.Vector2(1.5, 1.5), roughness: 0.9 }),
    ground: hillside(cover),
    bush: std({ map: cover.map, normalMap: cover.normal, vertexColors: true, roughness: 0.92 }),
    tin: std({ map: tin.map, normalMap: tin.normal, vertexColors: true, roughness: 0.62, metalness: 0.25, side: THREE.DoubleSide }),
    // Window panes mirror the street, the plaster between them does not.
    wall: weather(std({ map: wall.map, normalMap: wall.normal, roughnessMap: wall.polish, metalnessMap: wall.polish, vertexColors: true, roughness: 1, metalness: 1, emissiveMap: wall.lit, emissive: 0xffffff, emissiveIntensity: 0 }), 'gloss'),
    shop: std({ map: shops.map, roughness: 0.75, emissiveMap: shops.lit, emissive: 0xffffff, emissiveIntensity: 0 }),
    glass: weather(std({ color: 0x8fa3a8, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }), 'gloss'),
    paint: std({ vertexColors: true, roughness: 0.68, metalness: 0.04 }),
    steel: std({ color: 0x9a9da0, roughness: 0.3, metalness: 0.85 }),
    chrome: weather(std({ color: 0xdfe6ea, roughness: 0.04, metalness: 1 }), 'gloss'),
    groove: std({ color: 0x1b1b1c, roughness: 0.8 }),
    livery: weather(std({ vertexColors: true, roughness: 0.34, metalness: 0.18 }), 'gloss'),
    needles: std({ map: needles(), alphaTest: 0.38, side: THREE.DoubleSide, vertexColors: true, roughness: 0.86, alphaToCoverage: true }),
    cloth: cloth(flagPrint()),
    pane: panes(),
    // What a lamp or a lit shop throws on the ground before it. The first is for tiers without real street lights.
    pool: new THREE.MeshBasicMaterial({ map: light, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    spill: new THREE.MeshBasicMaterial({ map: light, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    wire: new THREE.LineBasicMaterial({ color: 0x15171a }),
  };
  weather(m.needles, 'leaf');
  m.needles.color.set('#cfe0c0');
  kit.mat.windows.push(m.wall, m.shop, m.pane);
  kit.mat.pool = m.pool;
  kit.looks.push((t) => {
    m.pool.color.set('#ff9a48').multiplyScalar(0.42 * Math.min(1, t.halo));
    m.spill.color.set('#ffb070').multiplyScalar(0.3 * Math.min(1, t.windows));
    m.pool.visible = t.halo > 0.02 && !kit.realLamps;
    m.spill.visible = t.windows > 0.05;
  });
  kit.mat.detailed.push(m.road, m.wall, m.stone, m.rock, m.ground, m.tin, m.bush);
  // The soft dark patch under whatever has wheels. It stays when there is no sun to throw a shadow.
  kit.mat.contact = new THREE.MeshBasicMaterial({ map: kit.tex.softDisc, color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  // What lies flat on the ground stays out of the mirror in the wet road.
  kit.flat = [m.road, m.apron, m.ground, m.pool, m.spill];
  return m;
}
