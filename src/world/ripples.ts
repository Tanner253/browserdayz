// The water stirred (2026-12-27; the owner: "real water like with physics and stuff"): a field of heights moving as
// water's skin does, RIPPLE.size metres a side about the eye, worked out on the card. Whatever touches the water puts a
// dent in it (`stir`): legs, a bullet, a thing thrown, an animal, a wheel, a fishing float; the dent runs out as rings,
// which cross, and die away. Every water in the field's square reads it (src/world/water-shade.ts): its slope bends
// what is mirrored and what is seen through it, and catches the sun.
//
// Two pictures of RIPPLE.res points a side, height and how fast it is changing, each worked out from the other a
// fixed sixty times a second. The square moves with the eye by whole points, so that nothing in it slides. It rests
// (no drawing at all) once nothing has touched the water for RIPPLE.rest seconds, or with no water near.

import * as THREE from 'three';

export const RIPPLE = {
  res: 256,
  size: 24,
  /** how fast a ring runs, as the share of a point's neighbours' pull taken up each step (0.06: some 1.4 m a second) */
  pull: 0.062,
  /** what is left of the movement after a step, and of the height (still water a few seconds on) */
  keep: 0.988,
  sink: 0.9985,
  /** the most dents a step takes */
  dents: 16,
  rest: 7,
};

/** the field as the waters read it: its picture, its square's near corner and one over its size, and whether it moves */
export const RIPPLES = {
  uRipple: { value: null as THREE.Texture | null },
  uRippleAt: { value: new THREE.Vector4(0, 0, 1 / RIPPLE.size, 0) },
};

interface Dent { x: number; z: number; r: number; h: number }

export class Ripples {
  private a: THREE.WebGLRenderTarget;
  private b: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private material: THREE.ShaderMaterial;
  private waiting: Dent[] = [];
  private x0 = 0;
  private z0 = 0;
  private spare = 0;
  private still = Infinity;
  private clear = true;

  constructor() {
    const o = { type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false } as const;
    this.a = new THREE.WebGLRenderTarget(RIPPLE.res, RIPPLE.res, o);
    this.b = new THREE.WebGLRenderTarget(RIPPLE.res, RIPPLE.res, o);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uFrom: { value: null },
        uShift: { value: new THREE.Vector2() },
        uDents: { value: Array.from({ length: RIPPLE.dents }, () => new THREE.Vector4()) },
        uCount: { value: 0 },
      },
      vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uFrom;
        uniform vec2 uShift;
        uniform vec4 uDents[ ${RIPPLE.dents} ];
        uniform int uCount;
        vec2 at( ivec2 q ) {
          if ( q.x < 0 || q.y < 0 || q.x >= ${RIPPLE.res} || q.y >= ${RIPPLE.res} ) return vec2( 0.0 );
          return texelFetch( uFrom, q, 0 ).rg;
        }
        void main() {
          ivec2 here = ivec2( gl_FragCoord.xy ), q = here + ivec2( uShift );
          vec2 w = at( q );
          // (its neighbours, the corners counting half: with the four alone a ring comes out a square)
          float round = ( at( q + ivec2( 1, 0 ) ).r + at( q - ivec2( 1, 0 ) ).r + at( q + ivec2( 0, 1 ) ).r + at( q - ivec2( 0, 1 ) ).r ) / 6.0
            + ( at( q + ivec2( 1, 1 ) ).r + at( q - ivec2( 1, 1 ) ).r + at( q + ivec2( 1, -1 ) ).r + at( q + ivec2( -1, 1 ) ).r ) / 12.0;
          w.g = ( w.g + ( round - w.r ) * ${(RIPPLE.pull * 4).toFixed(4)} ) * ${RIPPLE.keep.toFixed(4)};
          w.r = ( w.r + w.g ) * ${RIPPLE.sink.toFixed(4)};
          for ( int i = 0; i < uCount; i ++ ) {
            vec2 d = ( vec2( here ) + 0.5 - uDents[ i ].xy ) / uDents[ i ].z;
            float n = dot( d, d );
            // (pushed down in its middle and up about it: no water is made)
            if ( n < 9.0 ) w.r += uDents[ i ].w * ( 1.0 - n ) * exp( - n );
          }
          // (let go toward the square's sides, so that a ring does not come back off them)
          vec2 side = min( vec2( here ), vec2( ${RIPPLE.res - 1} ) - vec2( here ) );
          w *= 0.9 + 0.1 * smoothstep( 0.0, 14.0, min( side.x, side.y ) );
          gl_FragColor = vec4( clamp( w, -0.4, 0.4 ), 0.0, 1.0 );
        }`,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const mesh = new THREE.Mesh(tri, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  /** The water touched at a point: how wide the dent (metres) and how deep (metres, under 0 pushed up). */
  stir(x: number, z: number, r = 0.15, h = 0.03) {
    if (Math.abs(x - this.x0 - RIPPLE.size / 2) > RIPPLE.size / 2 || Math.abs(z - this.z0 - RIPPLE.size / 2) > RIPPLE.size / 2) return;
    if (this.waiting.length < 64) this.waiting.push({ x, z, r: Math.max(r, 0.1), h });
    this.still = 0;
  }

  /** Each frame, before the world is drawn: the square follows the eye, and the water moves on by the time gone. */
  update(renderer: THREE.WebGLRenderer, dt: number, eye: THREE.Vector3) {
    const cell = RIPPLE.size / RIPPLE.res, half = RIPPLE.size / 2;
    const x0 = Math.round((eye.x - half) / cell), z0 = Math.round((eye.z - half) / cell);
    let sx = x0 - Math.round(this.x0 / cell), sz = z0 - Math.round(this.z0 / cell);
    this.x0 = x0 * cell;
    this.z0 = z0 * cell;
    RIPPLES.uRippleAt.value.set(this.x0, this.z0, 1 / RIPPLE.size, 0);
    this.still += dt;
    if (this.still > RIPPLE.rest) {
      this.waiting.length = 0;
      this.clear = true;
      return;
    }
    // (stopped as three's own passes leave it: what is being drawn into, and nothing else of the renderer's)
    const target = renderer.getRenderTarget(), auto = renderer.autoClear;
    renderer.autoClear = false;
    if (this.clear) {
      this.clear = false;
      for (const t of [this.a, this.b]) {
        renderer.setRenderTarget(t);
        renderer.clear(true, false, false);
      }
      this.spare = 1 / 60;
    }
    this.spare = Math.min(this.spare + dt, 3 / 60);
    const u = this.material.uniforms;
    // (a step is taken whenever the square has moved, whatever the time: what is read is where the square is now)
    for (let k = 0; this.spare >= 1 / 60 || sx || sz || k === 0; k++) {
      if (k > 3) break;
      if (k > 0 && this.spare < 1 / 60) break;
      this.spare = Math.max(0, this.spare - 1 / 60);
      u.uFrom.value = this.a.texture;
      u.uShift.value.set(sx, sz);
      sx = sz = 0;
      const now = this.waiting.splice(0, RIPPLE.dents);
      now.forEach((d, i) => (u.uDents.value as THREE.Vector4[])[i].set((d.x - this.x0) / cell, (d.z - this.z0) / cell, d.r / cell, -d.h));
      u.uCount.value = now.length;
      renderer.setRenderTarget(this.b);
      renderer.render(this.scene, this.camera);
      [this.a, this.b] = [this.b, this.a];
    }
    renderer.setRenderTarget(target);
    renderer.autoClear = auto;
    RIPPLES.uRipple.value = this.a.texture;
    RIPPLES.uRippleAt.value.w = 1 - THREE.MathUtils.smoothstep(this.still, RIPPLE.rest - 1.5, RIPPLE.rest);
  }
}
