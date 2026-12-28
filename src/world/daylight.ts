import { Uniform } from 'three';
import { BlendFunction, Effect } from 'postprocessing';

// The curve by itself, for a page that shows one thing in the game's own light (src/dev/sky.ts).
// Keep the demo's middle grey and shoulder. Give the toe a little more room for
// moonlight and moving players in shade. Zero stays zero in an unlit bunker.
export const FILM_TONE = /* glsl */ `
vec3 filmTone(vec3 rgb, float l, float colour) {
  // One gain for all channels keeps the colour of the light through the shoulder.
  float gain = (l + 0.061) / (l * (l + 0.53) + 0.108);
  float grey = l * gain;
  // Steepen the middle without moving the toe or clipping snow.
  float contrast = 1.0 + 0.23 * smoothstep(0.055, 0.16, grey) * (grey - 0.255) * (1.0 - grey);
  gain *= contrast;
  grey *= contrast;
  vec3 chroma = (rgb * gain - grey) * colour;
  float peak = max(max(chroma.r, chroma.g), chroma.b);
  float headroom = max(1.0 - grey, 0.00001);
  chroma *= headroom / max(headroom, peak);
  return grey + chroma;
}`;

const film = /* glsl */ `
uniform float colour;
uniform float corners;
uniform float eye;
${FILM_TONE}

void mainImage(const in vec4 src, const in vec2 uv, out vec4 dst) {
  const vec3 Y = vec3(0.2126, 0.7152, 0.0722);
  vec3 rgb = max(src.rgb, vec3(0.0)) * eye;
  float l = dot(rgb, Y);

  // Recover fine texture without outlining a dark silhouette against the sky.
  vec2 dx = vec2(texelSize.x, 0.0), dy = vec2(0.0, texelSize.y);
  vec3 surround = texture2D(inputBuffer, uv - dx).rgb + texture2D(inputBuffer, uv + dx).rgb
                + texture2D(inputBuffer, uv - dy).rgb + texture2D(inputBuffer, uv + dy).rgb;
  float delta = l - dot(surround, Y * 0.25);
  float edge = delta / (l + abs(delta) * 3.0 + 0.035);
  rgb *= 1.0 + 0.32 * edge;
  l *= 1.0 + 0.32 * edge;

  vec3 toned = filmTone(rgb, l, colour);
  vec2 p = uv * 2.0 - 1.0;
  float r2 = dot(p,p) * 0.5;
  vec3 display = toned * (1.0 - corners * r2 * r2);
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  dst = vec4(max(display + grain * (0.0035 * sqrt(dot(toned, Y))), vec3(0.0)), src.a);
}`;

export class Film extends Effect {
  constructor() {
    super('Film', film, {
      blendFunction: BlendFunction.SRC,
      uniforms: new Map([['colour', new Uniform(0.965)], ['corners', new Uniform(0.04)], ['eye', new Uniform(1)]]),
    });
  }

  set saturation(value: number) { this.uniforms.get('colour')!.value = 1 + value; }
  /**
   * The eye opens under a roof by day and closes again out of doors, about a second either way: a room graded for full
   * sun was all one grey. `open` 0 to 1; at night and underground it is 0, so the dark hides whoever it hid.
   */
  look(open: number, dt: number) {
    const eye = this.uniforms.get('eye')!, to = 1 + 0.75 * open;
    eye.value += (to - eye.value) * (1 - Math.exp(-dt * 2.6));
  }

  set darkness(value: number) { this.uniforms.get('corners')!.value = value; }
}
