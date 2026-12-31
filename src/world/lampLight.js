// Real light from the streetlamps nearest the player, and the car's headlamps.
//
// Far away, lamplight is a picture laid over the road. Close by, up to eight lamps light everything there is: each has
// a tile in one shadow atlas holding trees, fences, poles and people, drawn once when the lamp comes into range.
// Moving cars are too quick for that, so they cast the shadow of a box, worked out per pixel.

import * as THREE from 'three';
import { shared } from './shading.js';

const LAMPS = 8;
const BOXES = 4;
const NEAR = 0.6;
const FAR = 14;
const TAN = 2.15; // half the width of a lamp's shadow tile, per metre of height
const COLS = 4;
const ROWS = LAMPS / COLS;
const BACK = 46; // how far behind and ahead of the player lamps are real, metres
const AHEAD = 104;

const vec4s = (n) => Array.from({ length: n }, () => new THREE.Vector4());

Object.assign(shared, {
  uLamp: { value: vec4s(LAMPS) }, // place, and how strongly it counts
  uLampTile: { value: vec4s(LAMPS) }, // corner of its shadow tile, whether that is drawn
  uLampColor: { value: new THREE.Color() },
  uLampCount: { value: 0 },
  uLampSoft: { value: 0.0016 },
  tLampShadow: { value: null },
  uBox: { value: vec4s(BOXES) }, // x, z, sine and cosine of the heading
  uBoxSize: { value: vec4s(BOXES) }, // half length, half width, underside, roof
  uBoxCount: { value: 0 },
  uBeam: { value: new THREE.Vector4() }, // headlamps: place and strength
  uBeamDir: { value: new THREE.Vector3(0, 0, 1) },
  uBeamColor: { value: new THREE.Color(1, 0.95, 0.86) },
});

const PARS = `
  #define LAMPS ${LAMPS}
  uniform vec4 uLamp[ LAMPS ];
  uniform vec4 uLampTile[ LAMPS ];
  uniform vec3 uLampColor;
  uniform int uLampCount, uBoxCount;
  uniform float uLampSoft;
  uniform highp sampler2DShadow tLampShadow;
  uniform vec4 uBox[ ${BOXES} ];
  uniform vec4 uBoxSize[ ${BOXES} ];
  uniform vec4 uBeam;
  uniform vec3 uBeamDir, uBeamColor;
  float lampCover = 0.0;

  /** Light left after the cars between p and a lamp 'far' metres away in direction l. */
  float boxShade( vec3 p, vec3 l, float far, int from ) {
    float lit = 1.0;
    for ( int b = from; b < uBoxCount; b ++ ) {
      vec2 o = p.xz - uBox[ b ].xy;
      if ( dot( o, o ) > 200.0 ) continue;
      vec4 z = uBoxSize[ b ];
      vec2 t = uBox[ b ].zw;
      vec3 q = vec3( dot( o, vec2( t.y, - t.x ) ), p.y, dot( o, t ) );
      vec3 r = vec3( dot( l.xz, vec2( t.y, - t.x ) ), l.y, dot( l.xz, t ) );
      vec3 c = vec3( 0.0, 0.5 * ( z.z + z.w ), 0.0 );
      vec3 h = vec3( z.y, 0.5 * ( z.w - z.z ), z.x );
      if ( all( lessThan( abs( q - c ), h + vec3( 0.12, 0.14, 0.3 ) ) ) ) continue; // the car itself
      vec3 inv = 1.0 / ( r + vec3( 1e-5 ) );
      vec3 a = ( c - h - q ) * inv;
      vec3 e = ( c + h - q ) * inv;
      vec3 lo = min( a, e );
      vec3 hi = max( a, e );
      float into = max( max( lo.x, lo.y ), max( lo.z, 0.0 ) );
      float through = min( min( hi.x, hi.y ), min( hi.z, far ) ) - into;
      lit *= 1.0 - 0.94 * smoothstep( 0.0, 0.18 + 0.12 * into, through );
    }
    return lit;
  }

  float lampShade( int i, vec3 d ) {
    float h = d.y - 0.07;
    vec2 q = vec2( - d.x, d.z ) / ( d.y * ${TAN} );
    if ( uLampTile[ i ].z < 0.5 || h < ${NEAR} || max( abs( q.x ), abs( q.y ) ) > 0.97 ) return 1.0;
    float z = ${((0.5 * (FAR + NEAR)) / (FAR - NEAR) + 0.5).toFixed(6)} - ${((FAR * NEAR) / (FAR - NEAR)).toFixed(6)} / h;
    vec2 uv = uLampTile[ i ].xy + ( q * 0.5 + 0.5 ) * vec2( ${1 / COLS}, ${1 / ROWS} );
    float spin = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853;
    vec2 s = vec2( sin( spin ), cos( spin ) ) * uLampSoft;
    vec2 k = vec2( 1.0, ${COLS / ROWS}.0 );
    float lit = texture( tLampShadow, vec3( uv + s * k, z ) ) + texture( tLampShadow, vec3( uv - s * k, z ) );
    s = vec2( s.y, - s.x ) * 0.55;
    lit += texture( tLampShadow, vec3( uv + s * k, z ) ) + texture( tLampShadow, vec3( uv - s * k, z ) );
    return lit * 0.25;
  }`;

const LIGHT = `
#if defined( RE_Direct )
  if ( uLampCount > 0 || uBeam.w > 0.0 ) {
    vec3 wp = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
    vec3 wn = ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz;
    directLight.visible = true;
    for ( int i = 0; i < uLampCount; i ++ ) {
      vec4 o = uLamp[ i ];
      vec3 d = o.xyz - wp;
      float dd = dot( d, d );
      if ( o.w <= 0.0 || dd > 1225.0 ) continue;
      lampCover += o.w * ( 1.0 - smoothstep( 11.0, 20.0, length( d.xz ) ) );
      float dist = sqrt( dd );
      vec3 l = d / dist;
      #ifndef DOUBLE_SIDED
        if ( dot( wn, l ) <= 0.0 ) continue;
      #endif
      // A road lantern throws more light sideways than straight down, and none upwards. Leaves right beside it
      // get no more than the road below would: a camera set for the road shows them bright, not white.
      float power = o.w * 100.0 / max( dd, 85.0 ) * smoothstep( 0.02, 0.32, l.y ) * ( 1.9 - 0.9 * l.y ) * ( 1.0 - smoothstep( 25.0, 35.0, dist ) );
      if ( power < 0.004 ) continue;
      directLight.color = uLampColor * power * lampShade( i, d ) * boxShade( wp, l, dist, 0 );
      directLight.direction = normalize( ( viewMatrix * vec4( l, 0.0 ) ).xyz );
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
    if ( uBeam.w > 0.0 ) {
      // Dipped beam: wide and even on the road, cut off just below the horizon.
      vec3 v = wp - uBeam.xyz;
      float z = dot( v, uBeamDir );
      if ( z > 0.4 && z < 120.0 ) {
        float x = dot( v.xz, vec2( uBeamDir.z, - uBeamDir.x ) ) / z;
        float y = v.y / z - uBeamDir.y;
        float spread = 0.72 * exp( - x * x * 5.5 ) + 1.6 * exp( - x * x * 60.0 );
        float dip = y > - 0.014 ? mix( 1.0, 0.045, smoothstep( - 0.014, 0.012, y ) ) : exp( - pow( ( y + 0.014 ) / 0.125, 2.0 ) );
        float dd = max( dot( v, v ), 9.0 );
        vec3 l = normalize( vec3( 0.0, 1.1, 0.0 ) - v );
        float power = uBeam.w * spread * dip * 1300.0 / dd * ( 1.0 - smoothstep( 70.0, 120.0, z ) );
        if ( power > 0.004 ) {
          directLight.color = uBeamColor * power * boxShade( wp, normalize( - v ), sqrt( dd ), 1 );
          directLight.direction = normalize( ( viewMatrix * vec4( l, 0.0 ) ).xyz );
          RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
        }
      }
    }
  }
#endif
`;

/** Patches three's lighting so that every lit material sees the lamps. Runs once, before any material compiles. */
export function installLamps() {
  const chunk = THREE.ShaderChunk;
  if (chunk.lights_pars_begin.includes('lampCover')) return;
  const mark = '#if defined( RE_IndirectDiffuse )';
  const pool = 'lightMapTexel.rgb * lightMapIntensity';
  if (!chunk.lights_fragment_begin.includes(mark) || !chunk.lights_fragment_maps.includes(pool)) throw new Error('three.js light shader changed: update lampLight.js');
  chunk.lights_pars_begin += PARS;
  chunk.lights_fragment_begin = chunk.lights_fragment_begin.replace(mark, LIGHT + mark);
  // The painted pool of light gives way wherever the real lamp has taken over.
  chunk.lights_fragment_maps = chunk.lights_fragment_maps.replace(pool, `${pool} * ( 1.0 - 0.9 * min( lampCover, 1.0 ) )`);
  THREE.Material.prototype.onBeforeCompile = function (shader) {
    if (!this?.isShaderMaterial) Object.assign(shader.uniforms, shared);
  };
}

const ease = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Whether a lamp stands on the carriageway in use: side -1 is the way out, 1 the way back, 0 or none shines on both. */
export const lights = ({ side = 0 }, dir) => side * dir < 0.35;

export class LampLight {
  constructor(renderer, scene, kit) {
    this.kit = kit;
    this.slots = Array.from({ length: LAMPS }, () => ({ spot: null, drawn: false }));
    this.movers = []; // never part of a stored shadow
    this.on = false;

    // A light of its own that three's shadow pass can draw, one tile at a time.
    const light = (this.light = new THREE.SpotLight());
    const { shadow } = light;
    const cam = shadow.camera;
    cam.up.set(0, 0, -1);
    shadow.updateMatrices = () => {
      Object.assign(cam, { fov: THREE.MathUtils.radToDeg(2 * Math.atan(TAN)), aspect: 1, near: NEAR, far: FAR });
      cam.updateProjectionMatrix();
      const { p } = this.drawing.spot;
      cam.position.copy(p);
      cam.lookAt(p.x, p.y - 1, p.z);
      cam.updateMatrixWorld();
      this.view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      shadow.getFrustum().setFromProjectionMatrix(this.view, cam.coordinateSystem, cam.reversedDepth);
    };
    this.view = new THREE.Matrix4();

    const pass = renderer.shadowMap;
    const draw = pass.render;
    pass.render = (lights, s, camera) => {
      draw.call(pass, lights, s, camera);
      if (s !== scene || !this.on || !pass.enabled || camera !== this.camera) return;
      const slot = this.slots.find((k) => k.spot && !k.drawn);
      if (!slot) return;
      this.#draw(slot, () => draw.call(pass, [light], s, camera));
    };
  }

  /** count: lamps that light the scene, 0 for none. size: pixels across one shadow tile. */
  configure({ count, size, soft }, camera) {
    this.camera = camera;
    this.count = Math.min(LAMPS, count);
    this.size = size;
    const { shadow } = this.light;
    if (shadow.mapSize.x !== size * COLS) {
      shadow.map?.depthTexture?.dispose();
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.set(size * COLS, size * ROWS);
      shared.tLampShadow.value = null;
    }
    shared.uLampSoft.value = soft / (size * COLS);
    for (const k of this.slots) k.drawn = false;
  }

  #draw(slot, render) {
    const { shadow } = this.light;
    const i = this.slots.indexOf(slot);
    const [x, y] = [i % COLS, Math.floor(i / COLS)];
    shadow.getViewport(0).set(x / COLS, y / ROWS, 1 / COLS, 1 / ROWS);
    // The first pass makes the atlas; from then on only this tile is cleared.
    if (shadow.map) {
      shadow.map.scissorTest = true;
      shadow.map.scissor.set(x * this.size, y * this.size, this.size, this.size);
    }
    const seen = this.movers.filter((o) => o.visible);
    for (const o of seen) o.visible = false;
    this.drawing = slot;
    render();
    for (const o of seen) o.visible = true;
    slot.drawn = true;
    shared.tLampShadow.value = shadow.map.depthTexture;
    if (!shadow.map.scissorTest) for (const k of this.slots) if (k !== slot) k.drawn = false;
  }

  /** Something beside the road has changed: draw the shadows there again. */
  changed(x, z) {
    for (const k of this.slots) if (k.spot && Math.hypot(k.spot.p.x - x, k.spot.p.z - z) < 24) k.drawn = false;
  }

  /** glow: strength of the lamplight, 0 by day. road: where the player is, and which way the race runs there. */
  update({ ps, dir }, glow) {
    this.on = this.count > 0 && glow > 0.02;
    shared.uLampColor.value.setRGB(0.8, 0.58, 0.32).multiplyScalar(glow * 0.5);
    if (!this.on) {
      shared.uLampCount.value = 0;
      return;
    }
    // On the way back everything is the other way round; in a U-turn the window swings over from one to the other.
    const back = BACK + ((AHEAD - BACK) * (1 - dir)) / 2;
    const ahead = AHEAD + BACK - back;
    const mid = ps + (ahead - back) / 2;
    const inside = this.kit.lampSpots.filter((l) => l.s > ps - back && l.s < ps + ahead && l.p.y > -50 && lights(l, dir)).sort((a, b) => Math.abs(a.s - mid) - Math.abs(b.s - mid)).slice(0, this.count);
    for (const k of this.slots) if (k.spot && !inside.includes(k.spot)) k.spot = null;
    for (const l of inside) {
      if (this.slots.some((k) => k.spot === l)) continue;
      const free = this.slots.find((k) => !k.spot);
      if (free) Object.assign(free, { spot: l, drawn: false });
    }
    this.slots.forEach((k, i) => {
      const at = shared.uLamp.value[i];
      if (!k.spot) return void (at.w = 0);
      const d = k.spot.s - ps;
      // They fade out over a longer way in front than behind.
      at.set(k.spot.p.x, k.spot.p.y, k.spot.p.z, ease((d + back) / (dir < 0 ? 26 : 14)) * ease((ahead - d) / (dir < 0 ? 14 : 26)));
      shared.uLampTile.value[i].set((i % COLS) / COLS, Math.floor(i / COLS) / ROWS, k.drawn ? 1 : 0, 0);
    });
    shared.uLampCount.value = LAMPS;
  }

  /** cars: [{ x, z, heading, length, width, y0, y1 }], the player's first. */
  boxes(cars) {
    const n = (shared.uBoxCount.value = Math.min(BOXES, cars.length));
    for (let i = 0; i < n; i++) {
      const c = cars[i];
      shared.uBox.value[i].set(c.x, c.z, Math.sin(c.heading), Math.cos(c.heading));
      shared.uBoxSize.value[i].set(c.length / 2, c.width / 2, c.y0 + (c.y || 0), c.y1 + (c.y || 0));
    }
  }

  /** The player's headlamps. power: 0 off. aside: metres to the left when only one still works. */
  beam(pose, power, aside = 0) {
    const s = Math.sin(pose.heading);
    const c = Math.cos(pose.heading);
    shared.uBeam.value.set(pose.x + s * 2.1 + c * aside, pose.y + 0.68, pose.z + c * 2.1 - s * aside, power);
    shared.uBeamDir.value.set(s, pose.slope || 0, c);
  }
}
