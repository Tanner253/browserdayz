import type { Plugin } from 'vite';

const THREE_FILE = /[\\/]three[\\/]build[\\/]three\.module\.js/;
const WAS = 'doubleSided: material.side === DoubleSide,', IS = 'doubleSided: material.side !== BackSide,';

/**
 * A thing that shows its front faces only is drawn by the same shader as one that shows both. three writes the two
 * apart: the second turns a back face's normal to the eye (`gl_FrontFacing`), which for the first is never asked for,
 * as no back face of it is drawn. So the picture is the same, and a shader is made once where it was made twice: 45 of
 * the start's 350 (2026-12-27; what is made at the start is what the loading screen waits longest for).
 *
 * Done to three's own file as it is read, for the site as it is built and for the dev page's kept copy alike; and if a
 * new three has that line written otherwise the build stops here and says so.
 */
export function oneShaderBothSides(): Plugin {
  return {
    name: 'one-shader-both-sides',
    enforce: 'pre',
    transform(code, id) {
      if (!THREE_FILE.test(id)) return null;
      if (code.split(WAS).length !== 2) throw new Error('scripts/one-shader.ts: three tells one-sided things from two-sided ones in another way now; look at WebGLPrograms.getParameters');
      return { code: code.replace(WAS, IS), map: null };
    },
  };
}
