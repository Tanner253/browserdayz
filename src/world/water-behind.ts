// What every water needs of the picture it is laid over: the world behind it, as it has just been drawn, and how far
// off each point of that is. With the two a water knows how much of itself is looked through, bends what is seen
// through it, throws the sun's web on the real ground, and finds the far bank to mirror (src/world/water-shade.ts).
//
// The world is drawn into a picture of several samples a point, and the whole of it is put together once at the end.
// It is put together here once more, early, just before the first water of the frame is drawn, into the very place it
// ends up in: nothing more is kept on the card for it. A picture of one sample a point (the low settings) is copied
// at half its size instead.
//
// It costs a fraction of a millisecond, and only while some water is truly in sight: each water asks the card whether
// any of it was seen, and with none seen for a few frames (behind a hill, a wall) nothing is copied. In the two or
// three frames until the card has answered, the water is drawn without it, by the depths the world itself says.

import * as THREE from 'three';

/** One set of these for every water there is: the uniforms are shared, so a frame's values are set once. */
export const BEHIND = {
  uScene: { value: null as THREE.Texture | null },
  uSceneDepth: { value: null as THREE.Texture | null },
  /** 1 while the two above are this frame's */
  uGrab: { value: 0 },
  /** one over the picture's width and height; the camera's near and far */
  uScreen: { value: new THREE.Vector4(1, 1, 0.08, 1800) },
  /** the ray from the eye through a point of the screen (0 to 1 each way), a metre deep */
  uRay0: { value: new THREE.Vector3() },
  uRayX: { value: new THREE.Vector3() },
  uRayY: { value: new THREE.Vector3() },
  uViewProj: { value: new THREE.Matrix4() },
  /** metres a point of the screen covers, a metre off */
  uPix: { value: 0.001 },
};

/** frames a water stays "seen" after the card last said so */
const KEEP = 8;

interface Asked { query: WebGLQuery | null; waiting: boolean }

class Behind {
  /** off (a phone): the waters are drawn by the world's own depths, and nothing is copied */
  on = true;
  private done = false;
  private seenAt = 0;
  private frame = 0;
  private asked = new Map<THREE.Object3D, Asked>();
  private copy: THREE.WebGLRenderTarget | null = null;
  private open: Asked | null = null;
  private gl: WebGL2RenderingContext | null = null;

  /** Once a frame, before anything is drawn. */
  next() {
    this.frame++;
    this.done = false;
    BEHIND.uGrab.value = 0;
    const gl = this.gl;
    if (!gl) return;
    for (const a of this.asked.values()) {
      if (!a.waiting || !gl.getQueryParameter(a.query!, gl.QUERY_RESULT_AVAILABLE)) continue;
      a.waiting = false;
      if (gl.getQueryParameter(a.query!, gl.QUERY_RESULT)) this.seenAt = this.frame;
    }
  }

  /** whether any water was in sight a moment ago */
  get inSight() {
    return this.frame - this.seenAt < KEEP;
  }

  /** A water's mesh asks for the picture behind it, and is asked after in turn: whether any of it is seen. */
  watch(mesh: THREE.Object3D, asks = true) {
    mesh.onBeforeRender = (renderer, _scene, camera) => {
      this.look(renderer as THREE.WebGLRenderer, camera as THREE.PerspectiveCamera);
      if (!asks || this.open || !this.gl) return;
      let a = this.asked.get(mesh);
      if (!a) this.asked.set(mesh, (a = { query: this.gl.createQuery(), waiting: false }));
      if (a.waiting || !a.query) return;
      this.gl.beginQuery(this.gl.ANY_SAMPLES_PASSED_CONSERVATIVE, a.query);
      this.open = a;
    };
    mesh.onAfterRender = () => {
      if (!this.open || this.asked.get(mesh) !== this.open) return;
      this.gl!.endQuery(this.gl!.ANY_SAMPLES_PASSED_CONSERVATIVE);
      this.open.waiting = true;
      this.open = null;
    };
  }

  /** The first water of the frame: where the eye is, and the picture so far taken if any water is in sight. */
  private look(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    if (this.done) return;
    this.done = true;
    this.gl ??= renderer.getContext() as WebGL2RenderingContext;
    const e = camera.matrixWorld.elements, ty = 1 / camera.projectionMatrix.elements[5], tx = 1 / camera.projectionMatrix.elements[0];
    const X = BEHIND.uRayX.value.set(e[0], e[1], e[2]).multiplyScalar(2 * tx), Y = BEHIND.uRayY.value.set(e[4], e[5], e[6]).multiplyScalar(2 * ty);
    BEHIND.uRay0.value.set(-e[8], -e[9], -e[10]).addScaledVector(X, -0.5).addScaledVector(Y, -0.5);
    BEHIND.uViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const rt = renderer.getRenderTarget() as THREE.WebGLRenderTarget | null;
    const w = rt?.width ?? renderer.domElement.width, h = rt?.height ?? renderer.domElement.height;
    BEHIND.uScreen.value.set(1 / w, 1 / h, camera.near, camera.far);
    BEHIND.uPix.value = (2 * ty) / h;
    if (!this.on || !rt?.depthTexture || !this.inSight) return;
    if (this.take(renderer, rt)) BEHIND.uGrab.value = 1;
  }

  private take(renderer: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget): boolean {
    const gl = this.gl!, props = renderer.properties as unknown as { get(o: unknown): { __webglFramebuffer?: WebGLFramebuffer; __webglMultisampledFramebuffer?: WebGLFramebuffer } };
    const from = props.get(rt), many = rt.samples > 0 && !!from.__webglMultisampledFramebuffer;
    let into = from.__webglFramebuffer, w = rt.width, h = rt.height, out = rt;
    if (!many) {
      // (one sample a point: what is being drawn into cannot be read from, so a copy, half the size each way)
      w = rt.width >> 1;
      h = rt.height >> 1;
      if (!this.copy || this.copy.width !== w || this.copy.height !== h) {
        this.copy?.dispose();
        const depth = new THREE.DepthTexture(w, h, rt.depthTexture!.type);
        depth.format = rt.depthTexture!.format;
        this.copy = new THREE.WebGLRenderTarget(w, h, { type: rt.texture.type, depthTexture: depth });
        renderer.initRenderTarget(this.copy);
      }
      out = this.copy;
      into = props.get(this.copy).__webglFramebuffer;
    }
    const source = many ? from.__webglMultisampledFramebuffer! : from.__webglFramebuffer!;
    if (!into || !source) return false;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, source);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, into);
    if (many) gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    else {
      gl.blitFramebuffer(0, 0, rt.width, rt.height, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      gl.blitFramebuffer(0, 0, rt.width, rt.height, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    }
    // (put back as three left it: it keeps its own note of what is bound, and is not told)
    gl.bindFramebuffer(gl.FRAMEBUFFER, source);
    BEHIND.uScene.value = out.texture;
    BEHIND.uSceneDepth.value = out.depthTexture;
    return true;
  }

  forget(mesh: THREE.Object3D) {
    const a = this.asked.get(mesh);
    if (a?.query) this.gl?.deleteQuery(a.query);
    this.asked.delete(mesh);
  }
}

export const behind = new Behind();
