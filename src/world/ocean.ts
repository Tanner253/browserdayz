// THE SEA off the west coast (2026-10-16: "from west to east itll be ocean, beach, desert, plains, mountains"), and the
// lakes and the swamp, which are the same water in another look (src/world/water.ts lays them).
//
//   const sea = new Ocean(scene, atmo, { seaLevel, x0, x1, z0, z1, depthAt });   // after atmo.init, while loading
//   sea.update(dt, camera.position, camera);                                       // each frame
//   sea.reach = drawDistance;                                                      // tiles further off are not drawn
//
// Laid in tiles of TILE metres, so that a tile out of the view or out of reach is not drawn at all, and what is behind a
// hill is stopped by the hill before its shader runs. The shallows are drawn after everything solid, over the picture of
// it (src/world/water-behind.ts); deep water solid and first, so that the sea floor under it is never painted
// (OCEAN.solid). What it looks like is src/world/water-shade.ts, one shader for every water. This says what is where:
// how deep it is and how far from the shore (a picture read once from the world's ground), the rooms standing in it,
// and the sea's white. The sea's own surface moves (2026-12-27): swell, and breakers coming in along the shore's line
// (SEA_GLSL), so its tiles near the eye are laid finely; its edge runs up the sand and back with them.
//
// It is only to be looked at (the owner, 2026-10-16: "we want pretty water, no need to go into it or swim can put
// barrier on beach"): nothing here is a rule. Drawn from above only.

import * as THREE from 'three';
import type { Atmosphere } from './atmosphere';
import { depthGrid, oceanTiles, shallowestIn, shoreField, waveMap, type Rect, type Waves } from './ocean-waves';
import { keptDry, type WaterRoom } from '../sim/water';
import { SEA_GLSL, SEA_LOOK, SURF, WATER_MAIN, WATER_PARS, lookOf, wetMaterial, type WaterLook } from './water-shade';
import { behind } from './water-behind';
import { weatherUniforms } from './weather-paint';

export interface OceanOptions extends Rect {
  /** the height of the water's surface */
  seaLevel: number;
  /** how deep the water is at a point: the sea level less the ground's height there (below 0 on land) */
  depthAt: (x: number, z: number) => number;
  /** metres a side of a tile (TILE) */
  tile?: number;
  /** metres between the points the depth is read at (4: the sea's colour is soft; a wider sea is read more coarsely) */
  cell?: number;
  /** of the picture the waves are drawn from: how much the card filters it at a slant (8) */
  anisotropy?: number;
  /**
   * Metres to carry the sea on past the rectangle's sides, as open deep water, so that from a hill the sea runs to the
   * skyline and has no far edge (from 60 m up, 2.5 km of it had an edge the haze did not hide). Laid in tiles of
   * BEYOND_TILE, always solid; its colour is the rectangle's edge's, carried on. The rectangle itself stays as narrow
   * as the coast needs: its depths are read finely. Only open-sea sides: what is beyond is drawn over nothing.
   */
  beyond?: { west?: number; east?: number; north?: number; south?: number };
  /** another look than the sea's (a lake: LAKE in src/world/water.ts), and `cut`: no water where `depthAt` is under -0.4 */
  look?: WaterLook & { cut?: boolean };
  /** the buildings and rooms standing in it (see WaterRoom): none drawn in a dry one, still and dark under a roof */
  rooms?: WaterRoom[];
}

/** the most rooms one water takes (a flooded hamlet's buildings, a room or a few each): the nearest to its middle */
export const MOST_ROOMS = 32;

/** A water's rooms within its box, as its shaders take them (dry or not, by their floors over its `level`). */
export function roomsFor(rooms: WaterRoom[] | undefined, r: Rect, level: number) {
  const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
  const near = (rooms ?? [])
    .filter((q) => {
      const reach = Math.hypot(q.hx, q.hz);
      return q.x + reach > r.x0 && q.x - reach < r.x1 && q.z + reach > r.z0 && q.z - reach < r.z1;
    })
    .sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))
    .slice(0, MOST_ROOMS);
  return {
    defines: near.length ? { SEA_ROOMS: String(near.length) } : {},
    uniforms: {
      uRoomA: { value: near.map((q) => new THREE.Vector4(q.x, q.z, Math.cos(q.rot), Math.sin(q.rot))) },
      uRoomB: { value: near.map((q) => new THREE.Vector4(q.hx, q.hz, keptDry(q, level) ? 1 : 0, 0)) },
    },
  };
}

/** The rooms in a shader: how far outside room i's walls a point is (under 0 inside), as fromRoom in src/sim/water.ts. */
export const ROOMS_GLSL = /* glsl */ `
  #ifdef SEA_ROOMS
    uniform vec4 uRoomA[ SEA_ROOMS ];
    uniform vec4 uRoomB[ SEA_ROOMS ];
    float fromRoom( int i, vec2 p ) {
      vec2 d = p - uRoomA[ i ].xy;
      vec2 q = abs( vec2( d.x * uRoomA[ i ].z - d.y * uRoomA[ i ].w, d.x * uRoomA[ i ].w + d.y * uRoomA[ i ].z ) ) - uRoomB[ i ].xy;
      return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 );
    }
  #endif`;

/** metres a side of the tiles of open sea past the rectangle (few: what is drawn of them is a strip at the skyline) */
export const BEYOND_TILE = 2048;

/** metres a side of a tile: big enough to be few, small enough that what is out of view is mostly left out */
export const TILE = 256;

/** What of the sea is not its look (that is SEA_LOOK, src/world/water-shade.ts). */
export const OCEAN = {
  /**
   * A tile all of whose water is deeper than this is drawn solid and before the ground: nothing of the sea floor shows
   * through that much water, and the floor under it is then never painted. Filling half the picture with water costs as
   * much whatever the water's shader does (measured 2026-10-16), so this is where the cost is saved.
   */
  solid: 15,
  /** the tiles as they are laid, by how far off: so many squares a side within so many metres (the sea's surface moves; past the last it is flat) */
  fine: [[170, 128], [460, 40], [Infinity, 1]] as [number, number][],
};

let waves: { tex: THREE.DataTexture; slope: number; rise: number } | null = null;
let given: Waves | null = null;
/** the waves' picture as a worker has made it, before any water is */
export const giveWaves = (w: Waves) => void (given = w);
/** The picture every water's waves are drawn from: made once, the sea, lakes and rivers all reading it. */
export function sharedWaves(anisotropy = 8) {
  if (waves) return waves;
  const w = given ?? waveMap(), tex = new THREE.DataTexture(w.data, w.res, w.res, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return (waves = { tex, slope: w.slope, rise: w.rise });
}

/**
 * Gives water materials the sky's own light to reflect, once the atmosphere has made it (in Atmosphere.init: water made
 * before it waits for it): its picture, and what three works out for its own materials from the same picture
 * (WebGLProgram generateCubeUVSize). The materials share one `envMap` uniform. Says whether it was done.
 */
export function skyOf(atmo: Atmosphere, ...mats: THREE.ShaderMaterial[]) {
  const env = atmo.envMap as THREE.Texture | undefined;
  if (!env || mats[0].uniforms.envMap.value === env) return !!env;
  const h = (env.image as { height: number }).height, maxMip = Math.log2(h) - 2;
  mats[0].uniforms.envMap.value = env;
  for (const m of mats) {
    Object.assign(m.defines, {
      SEA_SKY: '',
      ENVMAP_TYPE_CUBE_UV: '',
      CUBEUV_TEXEL_WIDTH: (1 / (3 * Math.max(Math.pow(2, maxMip), 7 * 16))).toFixed(10),
      CUBEUV_TEXEL_HEIGHT: (1 / h).toFixed(10),
      CUBEUV_MAX_MIP: maxMip.toFixed(1),
    });
    m.needsUpdate = true;
  }
  return true;
}

export class Ocean {
  /** what it draws: a tile each */
  readonly group = new THREE.Group();
  /** tiles further than this from the eye (across the ground) are not drawn: the draw distance */
  reach = Infinity;
  /** the shallows', seen through; and deep water's, solid (see OCEAN.solid). One set of uniforms between them. */
  readonly material: THREE.ShaderMaterial;
  readonly solid: THREE.ShaderMaterial;
  /** the wet ground just over its edge (see wetMaterial) */
  readonly wet: THREE.ShaderMaterial;
  private tiles: { mesh: THREE.Mesh; wet: THREE.Mesh | null; r: Rect; box: THREE.Box3; moves: boolean }[] = [];
  private squares: THREE.BufferGeometry[] = [];
  private frustum = new THREE.Frustum();
  private seen = new THREE.Matrix4();
  private waves: THREE.DataTexture;
  private depthTex: THREE.DataTexture;
  private time = 0;

  constructor(
    scene: THREE.Scene,
    private atmo: Atmosphere,
    o: OceanOptions,
  ) {
    const rect: Rect = { x0: o.x0, x1: o.x1, z0: o.z0, z1: o.z1 };
    const g = depthGrid(rect, o.cell ?? 4, o.depthAt), shore = shoreField(g);
    // Each point: how deep, how far from the water's edge, and the way out from it (as half floats: read between points
    // by the card, which it will do with these and not with whole floats).
    const half = new Uint16Array(g.data.length * 4), H = THREE.DataUtils.toHalfFloat;
    for (let i = 0; i < g.data.length; i++) {
      half[i * 4] = H(Math.max(-60, Math.min(60, g.data[i])));
      half[i * 4 + 1] = H(shore.dist[i]);
      half[i * 4 + 2] = H(shore.ax[i]);
      half[i * 4 + 3] = H(shore.az[i]);
    }
    this.depthTex = new THREE.DataTexture(half, g.nx, g.nz, THREE.RGBAFormat, THREE.HalfFloatType);
    this.depthTex.magFilter = this.depthTex.minFilter = THREE.LinearFilter;
    this.depthTex.wrapS = this.depthTex.wrapT = THREE.ClampToEdgeWrapping;
    this.depthTex.needsUpdate = true;

    const w = sharedWaves(o.anisotropy);
    this.waves = w.tex;

    const fog = scene.fog as THREE.FogExp2 | null, L: WaterLook = o.look ?? SEA_LOOK, moves = !o.look, rooms = roomsFor(o.rooms, rect, o.seaLevel);
    const uniforms = {
      ...rooms.uniforms,
      ...lookOf(L),
      uWaves: { value: this.waves },
      uDepth: { value: this.depthTex },
      // (where the depth grid's first point is, less half a cell, and one over its width and length: a point's place in it)
      uDepthMap: { value: new THREE.Vector4(g.x0 - g.cell / 2, g.z0 - g.cell / 2, 1 / (g.cell * g.nx), 1 / (g.cell * g.nz)) },
      uTime: { value: 0 },
      uSunDir: { value: atmo.sunDir },
      uSun: { value: new THREE.Color() },
      uSky: { value: 1 },
      envMap: { value: null },
      // (the hour's air, the very object the haze has, and the seconds gone by: see Atmosphere.seconds)
      fogColor: { value: fog ? fog.color : new THREE.Color() },
      fogDensity: atmo.seconds,
      uWeather: weatherUniforms.uWeather,
    };
    const sea: Record<string, string> = moves ? { WATER_SEA: '', SWELL_RISE: (w.rise * 0.0093).toFixed(5) } : {};
    const made = (solid: boolean) =>
      new THREE.ShaderMaterial({
        uniforms,
        defines: { ...(fog ? { USE_FOG: '', FOG_EXP2: '' } : {}), ...sea, ...(solid ? { WATER_SOLID: '' } : {}), ...(o.look?.cut ? { SEA_CUT: '' } : {}), ...rooms.defines },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: !solid,
        premultipliedAlpha: true,
        depthWrite: true,
        fog: false,
      });
    this.material = made(false);
    this.solid = made(true);
    this.wet = wetMaterial(uniforms, sea, VERTEX, moves);
    this.useSky();

    // flat squares, laid in the plane of the ground, of as many pieces as a tile so far off needs; each tile is one of
    // them, stretched to its own size
    this.squares = (moves ? OCEAN.fine : [[Infinity, 1]]).map(([, n]) => new THREE.PlaneGeometry(1, 1, n, n).rotateX(-Math.PI / 2));
    const square = this.squares[this.squares.length - 1];
    // (the open sea past the rectangle: a strip each side it is asked for, the west and east ones the full length)
    const b = o.beyond ?? {}, Z0 = rect.z0 - (b.north ?? 0), Z1 = rect.z1 + (b.south ?? 0);
    const open = [
      b.west && { x0: rect.x0 - b.west, x1: rect.x0, z0: Z0, z1: Z1 },
      b.east && { x0: rect.x1, x1: rect.x1 + b.east, z0: Z0, z1: Z1 },
      b.north && { x0: rect.x0, x1: rect.x1, z0: Z0, z1: rect.z0 },
      b.south && { x0: rect.x0, x1: rect.x1, z0: rect.z1, z1: Z1 },
    ].filter((r): r is Rect => !!r);
    const laid = [...oceanTiles(rect, o.tile ?? TILE).map((r) => ({ r, solid: shallowestIn(g, r) > OCEAN.solid })), ...open.flatMap((s) => oceanTiles(s, BEYOND_TILE).map((r) => ({ r, solid: true })))];
    for (const { r, solid } of laid) {
      const mesh = new THREE.Mesh(square, solid ? this.solid : this.material);
      // (deep water before anything else solid: the ground under it is then hidden before it is painted)
      if (solid) mesh.renderOrder = -1;
      mesh.position.set((r.x0 + r.x1) / 2, o.seaLevel, (r.z0 + r.z1) / 2);
      mesh.scale.set(r.x1 - r.x0, 1, r.z1 - r.z0);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.name = solid ? 'sea (deep)' : 'sea';
      this.group.add(mesh);
      let wet: THREE.Mesh | null = null;
      if (!solid) {
        behind.watch(mesh);
        wet = new THREE.Mesh(square, this.wet);
        wet.matrixAutoUpdate = false;
        wet.matrix.copy(mesh.matrix);
        // (after the water itself: where that lies, its own depth keeps this off it)
        wet.renderOrder = 1;
        wet.name = 'wet edge';
        this.group.add(wet);
      }
      const up = moves ? 1.2 : 0.01;
      this.tiles.push({ mesh, wet, r, moves, box: new THREE.Box3(new THREE.Vector3(r.x0, o.seaLevel - up, r.z0), new THREE.Vector3(r.x1, o.seaLevel + up, r.z1)) });
    }
    this.group.name = 'ocean';
    scene.add(this.group);
  }

  /** The sky's light, once the atmosphere has made it (it is made in Atmosphere.init: the sea made before it waits for it). */
  private useSky() {
    skyOf(this.atmo, this.material, this.solid, this.wet);
  }

  /**
   * Each frame: the waves on by the time gone, the hour's light, and the tiles out of reach left out. Given the camera,
   * the tiles out of its view are left out here, by their own flat boxes (three's own test is by a ball round each,
   * which for a tile a quarter of a kilometre wide takes in the tiles behind the eye).
   */
  update(dt: number, eye: THREE.Vector3, camera?: THREE.Camera) {
    this.time += dt;
    const u = this.material.uniforms;
    // (kept small: the waves' layers are scrolled by it, and a float of many thousands of seconds loses the step)
    u.uTime.value = this.time % 3600;
    u.uSun.value.copy(this.atmo.sunTint).multiplyScalar(this.atmo.sunNow);
    u.uSky.value = this.atmo.skySeen;
    if (!u.envMap.value) this.useSky();
    else u.envMap.value = this.atmo.skyLight;
    if (camera) this.frustum.setFromProjectionMatrix(this.seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const t of this.tiles) {
      const dx = Math.max(t.r.x0 - eye.x, 0, eye.x - t.r.x1), dz = Math.max(t.r.z0 - eye.z, 0, eye.z - t.r.z1);
      t.mesh.visible = dx * dx + dz * dz < this.reach * this.reach && (!camera || this.frustum.intersectsBox(t.box));
      t.mesh.frustumCulled = !camera;
      const far = Math.sqrt(dx * dx + dz * dz);
      if (t.moves) t.mesh.geometry = this.squares[OCEAN.fine.findIndex(([m]) => far < m)];
      if (!t.wet) continue;
      t.wet.visible = t.mesh.visible && far < (t.moves ? 280 : 70) && behind.inSight;
      t.wet.geometry = t.mesh.geometry;
      t.wet.frustumCulled = false;
    }
  }

  dispose() {
    this.group.removeFromParent();
    for (const t of this.tiles) behind.forget(t.mesh);
    for (const g of this.squares) g.dispose();
    this.material.dispose();
    this.solid.dispose();
    this.wet.dispose();
    this.depthTex.dispose();
  }
}

/** how far off the sea's surface is let lie flat, metres (from, to): where its tiles get coarse */
const FLAT = [260, 440];

const VERTEX = /* glsl */ `
  varying vec3 vSea;
  #ifdef USE_FOG
    varying vec3 vFogWorldPos;
  #endif
  #ifdef WATER_SEA
    uniform sampler2D uWaves;
    uniform sampler2D uDepth;
    uniform vec4 uDepthMap;
    uniform float uTime;
    // how high its surface is lifted here, how high up the sand the last sheet ran, how lately, and if it is running up
    varying vec4 vRun;
    ${SEA_GLSL}
  #endif
  void main() {
    vec4 w = modelMatrix * vec4( position, 1.0 );
    #ifdef WATER_SEA
      vRun = vec4( 0.0 );
      float off = distance( w.xz, cameraPosition.xz );
      if ( off < ${FLAT[1].toFixed(1)} ) {
        vec2 p = w.xz;
        vec4 here = textureLod( uDepth, ( p - uDepthMap.xy ) * uDepthMap.zw, 0.0 );
        vec2 turn = surfTurn( p, here.g, uTime );
        vRun = surfRun( p, turn.y );
        // (as wide as two of its squares, or its crest goes up and down as it passes from one to the next)
        vRun.x = vRun.x * exp( -here.g * 0.11 ) * min( length( here.ba ), 1.0 ) + surfAt( p, here, turn.x, 0.0, 0.22 ).x
          + ( textureLod( uWaves, swellAt( p, uTime ), 0.0 ).b - 0.5 ) * swellOf( here.g );
        vRun.x *= 1.0 - smoothstep( ${FLAT[0].toFixed(1)}, ${FLAT[1].toFixed(1)}, off );
        w.y += vRun.x;
      }
    #endif
    vSea = w.xyz;
    #ifdef USE_FOG
      vFogWorldPos = w.xyz;
    #endif
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uDepth;
  uniform vec4 uDepthMap;
  ${WATER_PARS}
  ${ROOMS_GLSL}
  #ifdef WATER_SEA
    varying vec4 vRun;
    ${SEA_GLSL}
  #endif

  void main() {
    vec3 toEye = cameraPosition - vSea;
    float dist = length( toEye );
    vec3 V = toEye / max( dist, 1e-4 );
    vec2 p = vSea.xz;
    vec4 here = texture2D( uDepth, ( p - uDepthMap.xy ) * uDepthMap.zw );
    float depth = here.r, fromShore = here.g;
    #ifdef SEA_CUT
      // (a lake's box past its shore: the water is not there, whatever the ground)
      if ( depth < -0.4 ) discard;
    #endif
    float foot = dist * uPix / max( V.y, 0.12 );

    // The rooms standing in it: none of it in a dry one; under a roof, still and dark (\`still\`); and how near the
    // nearest wall is, on whichever side of it (\`wall\`: inside, from the wall's inner face, a hand's breadth in).
    float still = 0.0, wall = 1e3, shown = 1.0;
    #ifdef SEA_ROOMS
      for ( int i = 0; i < SEA_ROOMS; i++ ) {
        float sd = fromRoom( i, p );
        if ( uRoomB[ i ].z > 0.5 && sd < 0.0 ) discard;
        if ( uRoomB[ i ].z < 0.5 ) still = max( still, 1.0 - smoothstep( -0.3, 0.0, sd ) );
        wall = min( wall, sd >= 0.0 ? sd : max( -sd - 0.22, 0.0 ) );
      }
    #endif

    // the waves, four sizes; lying down where it is shallow; and on a lake, sheltered patches nearly smooth
    vec2 slope = vec2( 0.0 );
    float rough = 0.0, crest = 0.0, lift = 0.0, big = 0.0;
    wave( p, uWave[ 0 ], uSteep.x, foot, slope, rough, crest );
    big = crest;
    wave( p, uWave[ 1 ], uSteep.y, foot, slope, rough, crest );
    wave( p, uWave[ 2 ], uSteep.z, foot, slope, rough, crest );
    wave( p, uWave[ 3 ], uSteep.w, foot, slope, rough, crest );
    float calm = mix( 0.35, 1.0, smoothstep( 0.35, 0.65, texture2D( uWaves, p * 0.0041 + vec2( uTime * 0.0011, 0.0 ) ).b ) );
    #ifdef WATER_SEA
      calm = 0.7 + 0.3 * calm;
    #endif
    calm *= ( 0.35 + 0.65 * smoothstep( 0.0, 1.0, depth ) ) * ( 1.0 - 0.9 * still );
    slope *= calm;
    rough *= calm * calm;

    float foam = 0.0, weed = 0.0;
    // (two sizes of the net drifting apart: one alone was a honeycomb)
    #ifdef WATER_SEA
      vec2 turn = surfTurn( p, fromShore, uTime );
      float blur = fwidth( turn.x );
      vec4 surf = surfAt( p, here, turn.x, blur, 0.0 );
      vec2 swell = ( texture2D( uWaves, swellAt( p, uTime ) ).rg * 2.0 - 1.0 ) * swellOf( fromShore ) * SWELL_RISE;
      float shelter = min( length( here.ba ), 1.0 ), past = surf.z;
      slope += here.ba * surf.y + swell * mix( 0.6, 1.0, 1.0 - smoothstep( ${FLAT[0].toFixed(1)}, ${FLAT[1].toFixed(1)}, dist ) );
      lift = max( surf.x, 0.0 ) * 1.6 + big * 0.05;
      // (what the ground gives as its depth is the still sea's: here it is as the wave stands)
      float stood = depth;
      depth += vRun.x;
      // Where a breaker goes over: a thin white lip, and behind it what it left, drawn out into lace and gone before the
      // next; where it does not, nothing. And the sheet's own front as it runs up, with a little left on it.
      float breaks = smoothstep( ${SURF.breaks.toFixed(1)}, ${(SURF.breaks * 0.55).toFixed(1)}, fromShore ) * shelter * smoothstep( 0.4, 0.8, surf.w ) * smoothstep( 0.02, 0.2, stood );
      // (a net with holes in it, three sizes drifting apart, thicker in some places: a share \`cover\` of it is white)
      float a1 = texture2D( uWaves, p * 0.43 + vec2( uTime * 0.02, 0.0 ) ).a, a2 = texture2D( uWaves, p * 0.151 - vec2( 0.0, uTime * 0.009 ) ).a, a3 = texture2D( uWaves, p * 1.53 + slope * 0.1 ).a;
      float net = a1 * 0.46 + a2 * 0.26 + a3 * 0.28 + ( texture2D( uWaves, p * 0.027 ).b - 0.5 ) * 0.5;
      float thin = sqrt( 0.0007 + blur * blur * 0.35 ), at = past + 0.02 + ( a2 - 0.6 ) * 0.05, lip = exp( -at * at / ( thin * thin ) ) * 0.026 / thin * ( 0.7 + 0.4 * a1 );
      float left = max( past, 0.0 ), lace = ( 0.3 * exp( -left * 10.0 ) + 0.4 * exp( -left * 2.6 ) ) * smoothstep( -0.05, 0.05, past );
      float cover = breaks * max( min( lip, 0.95 ), lace );
      float front = ( 1.0 - smoothstep( 0.012, 0.07, depth ) ) * shelter * step( stood, 0.12 );
      cover = max( cover, front * ( 0.24 + 0.36 * vRun.w ) );
      cover = max( cover, smoothstep( 0.86, 0.97, big * crest ) * 0.3 * smoothstep( 60.0, 120.0, fromShore ) );
      float bare = 1.04 - 0.76 * cover;
      foam = smoothstep( bare - 0.14, bare + 0.24, net ) * smoothstep( 0.0, 0.08, cover ) * ( 0.66 + 0.3 * a3 );
      foam *= 1.0 - 0.35 * smoothstep( 200.0, 900.0, dist );
    #else
      float net = texture2D( uWaves, p * 0.37 + vec2( uTime * 0.006, 0.0 ) ).a;
      // (a few dirty bubbles caught against reeds and walls, nothing like a line)
      float caught = max( 1.0 - smoothstep( 0.0, 0.09, max( depth, 0.0 ) ), 1.0 - smoothstep( 0.02, 0.3, wall ) );
      foam = uFoam * caught * smoothstep( 0.72, 0.9, net * ( 0.6 + 0.5 * texture2D( uWaves, p * 0.031 ).b ) ) * ( 1.0 - lost( foot, 0.37 * 3.0 ) );
      if ( uWeed > 0.0 ) {
        // (duckweed and scum: in drifts the size of a pond, broken into bits, thickest where it is shallowest and by walls)
        float drift = smoothstep( 0.42, 0.72, texture2D( uWaves, p * 0.013 + 0.31 ).b );
        weed = smoothstep( 0.52, 0.8, net * 0.55 + drift * 0.5 + ( 1.0 - smoothstep( 0.0, 0.5, depth ) ) * 0.25 + ( 1.0 - smoothstep( 0.03, 0.45, wall ) ) * 0.3 ) * uWeed;
        crest = texture2D( uWaves, p * 1.9 ).a;
        slope *= 1.0 - 0.7 * weed;
      }
    #endif

    ${WATER_MAIN}
    #include <colorspace_fragment>
  }`;
