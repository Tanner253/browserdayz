// How every loose bit is drawn (dust, smoke, chips, drops, sparks, a tracer): one card each, turned to the eye and drawn
// out along the way it goes. What the numbers of a bit are is told in strikes.ts. (Cut out of effects.ts whole, 2026-12-27.)
import { airGlsl, AIR_AT } from '../blast';

export const bitVertex = () => /* glsl */ `
  attribute vec4 iColor;
  // (its tile and how it is turned; how old it is, 0 to 1; how it is drawn: 0 a puff, 1 dust, 2 a chip)
  attribute vec4 iLook;
  // (which way it goes and how far of that is seen as a streak, metres; and how many times longer than wide it is)
  attribute vec4 iGo;
  uniform float uSheet;
  uniform vec3 uSun;
  varying vec4 vColor;
  varying vec2 vUv;
  varying vec4 vAir;
  varying vec4 vKind;
  varying vec2 vAt;
  varying vec3 vSun;
  varying float vContact;
  ${airGlsl()}
  void main() {
    // (the sheet is laid out from its top; a picture is read from its foot)
    vUv = mix(uv, (uv + vec2(mod(iLook.x, 2.0), 1.0 - floor(iLook.x * 0.5))) * 0.5, uSheet);
    vColor = iColor;
    vec3 c = instanceMatrix[3].xyz;
    float s = length(instanceMatrix[0].xyz);
    float age = iLook.z;
    vec3 path = iGo.xyz;
    bool spark = iLook.w < 0.5 && iGo.w <= 0.0;
    bool dust = iLook.w > 0.5 && iLook.w < 1.5 && abs(iGo.w - 1.0) > 0.1;
    if (spark && iGo.w < 0.0) {
      // A straight path comes from the pool. Fold it at the first floor contact.
      float t = age * 0.62, hit = -iGo.w, after = max(0.0, t - hit);
      float speed = max(0.0, hit * 9.8 - path.y / 0.018);
      c.y += -4.9 * t * t + 1.42 * speed * after;
      c.xz -= path.xz * (0.38 * after / 0.018);
      path.y += 0.018 * (1.42 * speed * step(hit, t) - 9.8 * t);
      path.xz *= 1.0 - 0.38 * step(hit, t);
      vColor.a *= 1.0 - smoothstep(0.058, 0.086, after / max(0.01, speed));
    }
    vec4 mv = viewMatrix * vec4(c, 1.0);
    vec3 line = mat3(viewMatrix) * path;
    vec2 went = line.xy;
    if (spark || dust) went += mv.xy * line.z / max(0.08, -mv.z);
    float by = length(went);
    vec2 q = position.xy;
    vec2 side = vec2(cos(iLook.y), sin(iLook.y));
    if (iLook.w > 1.5) {
      q.x *= 0.32 + 0.68 * abs(cos(iLook.y * 1.7));
      q.y *= iGo.w;
    } else if (by > (dust ? 0.00001 : max(s * 0.02, 0.00001))) {
      side = vec2(went.y, -went.x) / by;
      float stretch = by / max(0.0001, s);
      if (dust) {
        // End-on jets should open into a fan rather than a full-length stripe.
        float along = min(1.0, by / max(0.001, length(path)));
        stretch += max(0.0, iGo.w - 1.0) * along * (1.0 - age);
        stretch = min(stretch, 8.0);
      }
      q.y *= 1.0 + stretch;
    }
    vec2 along = vec2(-side.y, side.x);
    vec2 offset = (side * q.x + along * q.y) * s;
    mv.xy += offset;
    vec3 toSun = mat3(viewMatrix) * uSun;
    vSun = vec3(dot(toSun.xy, side), dot(toSun.xy, along), toSun.z);
    if (!dust && iLook.w < 1.5 && by > s * 0.02) vSun = toSun;
    vKind = vec4(iLook.w, age, iLook.y + (dust ? 7.0 * iLook.x : 0.0), iGo.w);
    vAt = position.xy * 2.0;
    vContact = 1.0;
    if (dust && iGo.w < 0.0) {
      float lift = dot(offset, viewMatrix[1].xy) - iGo.w;
      vContact = lift / max(0.022, 0.28 * s);
    }
    vec3 world = c;
    ${AIR_AT}
    gl_Position = projectionMatrix * mv;
  }`;

export const bitFragment = (additive: boolean) => /* glsl */ `
  uniform sampler2D tMap;
  uniform float uLight;
  uniform float uSheet;
  varying vec4 vColor;
  varying vec2 vUv;
  varying vec4 vAir;
  varying vec4 vKind;
  varying vec2 vAt;
  varying vec3 vSun;
  varying float vContact;

  // Continuous folds across a card. The atlas supplies the finer suspended grit.
  float dustRoll(vec2 q) {
    vec2 p = floor(q), t = fract(q);
    t = t * t * (3.0 - 2.0 * t);
    vec4 x = p.x + vec4(0.0, 1.0, 0.0, 1.0);
    vec4 y = p.y + vec4(0.0, 0.0, 1.0, 1.0);
    vec4 h = fract(x * 0.1031 + y * 0.11369);
    h *= h + 33.33;
    h = fract(h * (h + h));
    return mix(mix(h.x, h.y, t.x), mix(h.z, h.w, t.x), t.y) - 0.5;
  }
  void main() {
    vec4 t = texture2D(tMap, vUv);
    float d = mix(t.a, t.r, uSheet), a = d * vColor.a;
    vec3 lit = vec3(1.0);
    vec2 p = vAt;
    float age = vKind.y;
    if (vKind.x > 1.5) {
      // Broken faces and a tapered end keep splinters distinct from clods.
      float shard = smoothstep(2.4, 4.3, vKind.w);
      float cut = abs(p.x + p.y * 0.16) + 0.26 * abs(p.y);
      float edge = max(cut + shard * 0.31 * p.y, abs(p.y - 0.11 * p.x));
      edge = max(edge, abs(0.69 * p.x - 0.79 * p.y) + 0.14 * sin(vKind.w * 21.0));
      float w = clamp(fwidth(edge) * 0.58, 0.023, 0.39);
      a = (1.0 - smoothstep(0.79 - w, 0.79 + w, edge)) * vColor.a;
      float side = dot(p, vSun.xy) + 0.33 * sin(vKind.z * 2.0);
      lit = mix(vec3(0.31, 0.35, 0.42), vec3(1.46, 1.31, 1.12), smoothstep(-0.12, 0.09, side));
    } else if (vKind.x > 0.5 && abs(vKind.w - 1.0) > 0.1) {
      float jet = step(2.5, vKind.w);
      vec2 q = p * mix(vec2(2.31, 1.89), vec2(4.8, 1.35), jet);
      q += vec2(vKind.w * 31.7, vKind.z * 0.2 - age * 1.82);
      float roll = dustRoll(q);
      // (small on the picture, its grit and its tears are a stipple a pixel or two wide: a strike fifty metres off was an
      // ear of corn. It is a plain cloud there)
      float close = 1.0 - smoothstep(0.012, 0.055, fwidth(p.x));
      d = mix(0.46, d, close);
      float tear = dustRoll(mat2(2.53, 1.92, -1.92, 2.53) * q + vec2(roll * 1.9, age)) * mix(0.3, 1.0, close);
      float splay = mix(1.0, 1.24 - 0.63 * p.y, jet);
      vec2 bent = vec2(p.x * splay + roll * 0.43, p.y + tear * 0.24);
      float r = dot(bent, bent) + 0.34 * roll + 0.17 * tear;
      float lip = 1.0 - smoothstep(0.02, 0.31, abs(r - 0.43));
      float body = 1.0 - smoothstep(0.03, 0.94, r);
      // (the picture's grain is pulled out along a jet into bristles: hardly read there)
      float gaps = smoothstep(-0.25, 0.44, mix(d * 0.48, 0.2 + d * 0.08, jet) + roll + tear * 0.58 - 0.32 * age);
      float streaks = smoothstep(-0.21, 0.27, tear + roll * 0.66);
      float density = (body + lip * 0.23) * (0.19 + gaps * 0.81);
      density *= mix(1.0, (0.62 + 0.62 * streaks) * (1.0 - 0.75 * smoothstep(-0.1, 0.95, p.y)), jet);
      float edge = 1.0 - smoothstep(0.69, 0.995, max(abs(p.x), abs(p.y)));
      float veil = 1.0 - 0.65 * smoothstep(0.15, 0.68, age);
      a = min(0.94, vColor.a * density * edge * veil * (1.0 - 0.35 * age));
      a *= smoothstep(0.0, 1.0, vContact);
      float side = dot(p + vec2(roll, tear) * 0.87, vSun.xy) + 0.26 * vSun.z;
      lit = mix(vec3(0.34, 0.39, 0.47), vec3(1.65, 1.48, 1.21), smoothstep(-0.49, 0.62, side));
      lit *= 0.91 + 0.24 * lip + 0.16 * tear;
    } else if (vKind.x > 0.5) {
      // Keep the original response for blood spray.
      float gone = vKind.y * 0.5;
      a = smoothstep(gone, gone + 0.8, d) * vColor.a * 1.25;
      vec3 n = normalize(vec3(vAt * 0.95, sqrt(max(0.08, 1.0 - dot(vAt, vAt)))));
      float side = clamp(dot(n, vSun) * 0.55 + 0.5 + (0.45 - d) * 0.35, 0.0, 1.0);
      lit = mix(vec3(0.5, 0.56, 0.68), vec3(1.2, 1.12, 0.98), side);
    }
    if (vKind.x < 0.5 && vKind.w <= 0.0) {
      float tip = smoothstep(-1.0, 0.78, p.y);
      a = vColor.a * (1.0 - smoothstep(0.09, 0.94, abs(p.x) + 0.29 * p.y * p.y));
      a *= (0.14 + 0.86 * tip) * (1.0 - smoothstep(0.74, 1.0, p.y));
      lit = mix(vec3(1.0, 0.21, 0.02), vec3(1.0, 1.15, 1.2), tip * (1.0 - age));
    }
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor.rgb * lit * uLight * vAir.a${additive ? '' : ' + vAir.rgb'}, a);
  }`;
