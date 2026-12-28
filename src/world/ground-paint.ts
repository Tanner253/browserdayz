import { FOLD_GLSL } from './beyond';
import { BLOWN_GROUND } from './blown-sand';
import { canyonBedsGlsl } from './canyon-beds';
import { KIND_AT, KIND_NAMES, PASTURE_SATURATION, SNOW_GROUND } from './ground';
import { BELT, FORT_SNOW, RUTS, SNOW_LIFT } from './snow';
import { SNOW } from './worldgen';

const TUSSOCK_RELIEF = 0.16;
const LITTER_OPENNESS = 0.77;

// Shift adjoining copies of a scan to avoid rows of identical stones (groundTap).
export const GROUND_PARS = /* glsl */ `
precision highp sampler2DArray;
// (the kinds of ground; and the pictures held, which are those and the moss on the bank's slabs after them)
#define GROUND_KINDS ${KIND_NAMES.length}
#define GROUND_LAYERS ${KIND_NAMES.length + 1}
#define GROUND_DRY ${KIND_AT.dry}
#define GROUND_EDGE ${KIND_AT.edge}
#define GROUND_NEEDLE ${KIND_AT.needle}
#define GROUND_LEAF ${KIND_AT.leaf}
#define GROUND_MOSS ${KIND_AT.moss}
#define GROUND_TRODDEN ${KIND_AT.trodden}
#define GROUND_STONY ${KIND_AT.stony}
#define GROUND_CRAG ${KIND_AT.crag}
#define GROUND_DUNE ${KIND_AT.dune}
#define GROUND_CRACKED ${KIND_AT.cracked}
#define GROUND_CANYON ${KIND_AT.canyon}
#define GROUND_GRIT ${KIND_AT.grit}
#define GROUND_CRAG_MOSS ${KIND_NAMES.length}
uniform sampler2DArray tColour;
uniform sampler2DArray tRelief;
uniform sampler2DArray tReliefQuiet;
uniform sampler2D tKindsA;
uniform sampler2D tKindsB;
uniform sampler2D tKindsC;
uniform sampler2D tKindsD;
uniform sampler2D tKindsE;
uniform sampler2D tMacro;
uniform vec4 uSand;
uniform sampler2D tSnow;
// (how each square of the net leans: ground-work.ts)
uniform sampler2D tLean;
// (snow: its colour from far off; and whether its picture has come, which it does when somebody first goes near any)
uniform vec4 uSnowIs;
// (of each kind: one over its size in metres; how large its far copy is laid, as a share; 1 if it is laid by a steep
// face's own direction, and 2 more if its relief is in the small array; its place in the array its relief is in)
uniform vec4 uLay[GROUND_LAYERS];
// (the world's north-west corner and its size in metres; its samples across and down)
uniform vec4 uWorld;
uniform vec2 uWorldRes;
uniform vec3 uTint[GROUND_LAYERS];
uniform vec3 uMean[GROUND_LAYERS];
uniform vec2 uFlat[GROUND_LAYERS];
varying vec3 vTerrainPos;
varying vec3 vTerrainNormal;
// The ground's lean at a place, on the smooth curve through the squares about it (a cubic B-spline, in four looks). By the
// triangles' own, a canyon's ledge that ran across the net at a slant was rock and sand in the teeth of a saw (the owner,
// 2026-12-27: "canyon looks jagged and doesnt look natural and smooth").
vec2 groundLean(vec2 xz) {
  vec2 q = (xz - uWorld.xy) / uWorld.zw * (uWorldRes - 1.0) - 0.5, f = fract(q), g = 1.0 - f;
  q -= f;
  vec2 w0 = g * g * g / 6.0, w1 = 2.0 / 3.0 - 0.5 * f * f * (2.0 - f), w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3, s = (q - 0.5 + w1 / a) / uWorldRes, t = (q + 1.5 + w3 / b) / uWorldRes;
  return a.y * (a.x * texture2D(tLean, s).rg + b.x * texture2D(tLean, vec2(t.x, s.y)).rg) + b.y * (a.x * texture2D(tLean, vec2(s.x, t.y)).rg + b.x * texture2D(tLean, t).rg);
}
#define SNOW_FROM ${SNOW.from.toFixed(1)}
#define SNOW_FULL ${SNOW.full.toFixed(1)}
// (the upward part of the ground's normal on the steepest slope snow lies on)
#define SNOW_STEEP ${(1 / Math.hypot(1, SNOW.slope)).toFixed(3)}
#define SNOW_TILE ${(1 / SNOW_GROUND.size).toFixed(4)}
// (where snow lies by place: how much higher a spot is reckoned to stand than it does)
${SNOW_LIFT}
// What a snowy place's snow is like (snowPicture in src/world/snow.ts, where each number is said): tRuts is four
// pictures in one, 0 the ways to the fort, 1 the fort's foot, 2 the hollows of the lifted ground, 3 the ground
// worn bare that is no way. Of each, uSnowPicBox says the ground it covers (its corner in x and z, and one over its
// size each way) and uSnowPicAt where in the whole picture it lies (its corner, and how much of the whole it is).
// uSnowWind: the way the wind blows at the fort.
uniform sampler2D tRuts;
uniform vec4 uSnowPicBox[4];
uniform vec4 uSnowPicAt[4];
uniform vec2 uSnowWind;
// (one of the four, read between its own points and never between one of its points and another picture's)
vec4 snowPic(int k, vec2 uv) {
  vec4 at = uSnowPicAt[k];
  vec2 inset = 0.5 / vec2(textureSize(tRuts, 0));
  return textureLod(tRuts, clamp(at.xy + uv * at.zw, at.xy + inset, at.xy + at.zw - inset), 0.0);
}
#define RUT_REACH ${RUTS.reach.toFixed(2)}
#define RUT_GAUGE ${RUTS.gauge.toFixed(3)}
#define RUT_OPEN ${RUTS.wide[0].toFixed(3)}
#define RUT_SHUT ${RUTS.wide[1].toFixed(3)}
#define RUT_SPLAY ${RUTS.splay[0].toFixed(3)}
#define TROD_DRIVEN ${RUTS.trod[0].toFixed(3)}
#define TROD_WALKED ${RUTS.trod[1].toFixed(3)}
#define WORN_FEET ${RUTS.worn.feet.toFixed(2)}
#define WORN_WHEELS ${RUTS.worn.wheels.toFixed(2)}
#define FOOT_REACH ${((FORT_SNOW.reach * 255) / 254).toFixed(4)}
#define FOOT_DAMP vec2(${FORT_SNOW.damp[0].toFixed(2)}, ${FORT_SNOW.damp[1].toFixed(2)})
#define FOOT_DRIFT vec2(${FORT_SNOW.drift[0].toFixed(2)}, ${FORT_SNOW.drift[1].toFixed(2)})
#define FOOT_SCOUR vec2(${FORT_SNOW.scour[0].toFixed(2)}, ${FORT_SNOW.scour[1].toFixed(2)})
#define BELT_HOLLOW ${BELT.hollow.toFixed(2)}
#define BELT_NORTH ${BELT.north.toFixed(2)}
#define BELT_PATCHY ${BELT.patchy.toFixed(2)}
// (the noise that deals out a picture's copies is laid this many of the picture wide: its patches are then about one wide)
#define GROUND_PATCH ${(1 / 60).toFixed(5)}

vec2 tRot(vec2 uv, float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c) * uv; }
const vec2 airFlow = vec2(0.91, -0.41);
const vec2 acrossFlow = vec2(-airFlow.y, airFlow.x);
vec2 laidGrass(vec2 p) { return vec2(dot(p, airFlow), dot(p, acrossFlow)) * vec2(0.67, 1.32); }

${canyonBedsGlsl('tMacro')}

// Shift the copies on either side of a seam and let the higher surface break through.
// Level ground can reuse the noise already read for drainage. Faces need their own projection.
void groundTap(int i, vec2 uv, vec2 gx, vec2 gy, bool form, float deal, out vec4 colour, out vec3 relief) {
  float layer = float(i);
  float l = deal + layer * 0.38197;
  if (deal < 0.0) l = textureGrad(tMacro, uv * GROUND_PATCH + layer * 0.173, gx * GROUND_PATCH, gy * GROUND_PATCH).a * 8.0;
  float n = floor(l), f = l - n;
  vec2 oa = sin(vec2(3.0, 7.0) * n + layer * 1.7);
  vec2 ob = sin(vec2(3.0, 7.0) * (n + 1.0) + layer * 1.7);
  // (the canyon's rock is layered: its copies shifted along its beds only, or every seam breaks every bed in a swirl)
  if (i == GROUND_CANYON) { oa.y = 0.0; ob.y = 0.0; }
  // (how far across the seam this is by the noise alone, -1 to 1: the seam is the middle half of the way from one patch to the next)
  float e = (f - 0.5) * 4.0;
  float t = step(0.0, e);
  if (abs(e) < 1.0) {
    vec4 a = textureGrad(tColour, vec3(uv + oa, layer), gx, gy);
    vec4 b = textureGrad(tColour, vec3(uv + ob, layer), gx, gy);
    t = smoothstep(0.3, 0.7, 0.5 + 0.5 * e + (b.a - a.a) * (1.0 - e * e));
    colour = mix(a, b, t);
    colour.rgb = max(uMean[i] + (colour.rgb - uMean[i]) * inversesqrt(t * t + (1.0 - t) * (1.0 - t)), 0.0);
  } else {
    colour = textureGrad(tColour, vec3(uv + mix(oa, ob, t), layer), gx, gy);
  }
  relief = vec3(0.5, 0.5, uFlat[i].x);
  if (form) {
    float at = uLay[i].w;
    vec3 ra = relief, rb = relief;
    if (uLay[i].z > 1.5) {
      if (t < 0.999) ra = textureGrad(tReliefQuiet, vec3(uv + oa, at), gx, gy).xyz;
      if (t > 0.001) rb = textureGrad(tReliefQuiet, vec3(uv + ob, at), gx, gy).xyz;
    } else {
      if (t < 0.999) ra = textureGrad(tRelief, vec3(uv + oa, at), gx, gy).xyz;
      if (t > 0.001) rb = textureGrad(tRelief, vec3(uv + ob, at), gx, gy).xyz;
    }
    relief = t < 0.001 ? ra : (t > 0.999 ? rb : mix(ra, rb, t));
  }
}

// One kind of ground at a place: its colour and how proud it stands, which way its relief leans the ground's normal
// (as a lean in the world, to be added to the normal), and its roughness.
// Most kinds are laid from above. Rock and the stones under it are laid by the face's own direction where the ground
// is steep (side: how much of the face looks along x, up, and along z; nothing for a share too small to show), so
// that a bank or a scarp is rock seen square on and not a picture smeared down it.
void groundKind(int i, vec3 P, vec3 dx, vec3 dy, vec3 N, vec3 side, float nearKeep, float farBlend, float farShare, vec2 deals, out vec4 colour, out vec3 lean, out float rough) {
  vec4 lay = uLay[i];
  vec3 pw = mod(lay.z, 2.0) > 0.5 ? side : vec3(0.0, 1.0, 0.0);
  float bow = 0.0;
  vec3 beds = i == GROUND_CANYON ? canyonBeds(P, bow) : vec3(1.0);
  colour = vec4(0.0);
  lean = vec3(0.0);
  rough = 0.0;
  for (int p = 0; p < 3; p++) {
    float k = p == 0 ? pw.y : (p == 1 ? pw.x : pw.z);
    if (k > 0.0) {
    // (where in the picture, and which ways in the world its across and its up run: from above up is north, on a face it is up)
    vec2 uv, gx, gy;
    vec3 T, B;
    if (p == 0) { uv = P.xz; gx = dx.xz; gy = dy.xz; T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, -1.0); }
    else if (p == 1) { uv = vec2(P.z, -P.y); gx = vec2(dx.z, -dx.y); gy = vec2(dy.z, -dy.y); T = vec3(0.0, 0.0, 1.0); B = vec3(0.0, 1.0, 0.0); }
    else { uv = vec2(P.x, -P.y); gx = vec2(dx.x, -dx.y); gy = vec2(dy.x, -dy.y); T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 1.0, 0.0); }
    if (p != 0) uv.y -= bow;
    if (i == GROUND_DRY) {
      // Lay both the stalks and their relief downwind.
      uv = laidGrass(uv); gx = laidGrass(gx); gy = laidGrass(gy);
      T.xz = airFlow; B.xz = -acrossFlow;
    }
    vec4 c = vec4(uMean[i], uFlat[i].y);
    vec3 r = vec3(0.5, 0.5, uFlat[i].x);
    if (nearKeep > 0.0) {
      vec4 nc; vec3 nr;
      float deal = i == GROUND_CANYON || (i == GROUND_GRIT && p != 0) ? deals.y : (p == 0 ? deals.x : -1.0);
      // The broad mats carry relief once the finer grass normal is smaller than a pixel.
      groundTap(i, uv * lay.x, gx * lay.x, gy * lay.x, i > GROUND_DRY || farBlend < 1.0, deal, nc, nr);
      if (i <= GROUND_DRY) nr = mix(nr, vec3(0.5, 0.5, uFlat[i].x), farBlend);
      c = mix(c, nc, nearKeep);
      r = mix(r, nr, nearKeep);
    }
    // Windrows and drifts carry the middle distance. One broad copy beyond them.
    if (i <= GROUND_TRODDEN) {
      if (nearKeep < 1.0) {
        float scale = lay.x * lay.y;
        float turn = i == GROUND_DRY ? 0.0 : 0.9;
        vec2 coord = tRot(uv, turn) * scale;
        vec4 distant = textureGrad(tColour, vec3(coord, float(i)), tRot(gx, turn) * scale, tRot(gy, turn) * scale);
        c = mix(c, distant, 0.68 * (1.0 - nearKeep));
      }
    } else if (farBlend > 0.0) {
      float wide = lay.x * lay.y;
      vec4 fc; vec3 fr;
      // (turned, but the canyon's rock on a face: its beds turned would run aslant across every riser, in teeth)
      float turn = i == GROUND_CANYON && p != 0 ? 0.0 : 0.9;
      groundTap(i, tRot(uv * wide, turn), tRot(gx * wide, turn), tRot(gy * wide, turn), false, -1.0, fc, fr);
      // (a face from across the valley is its crags: what is laid by the face has the large copy's light and dark drawn out)
      fc.rgb = max(uMean[i] + (fc.rgb - uMean[i]) * (1.0 + 0.8 * step(0.5, mod(lay.z, 2.0))), 0.0);
      c = mix(c, fc, farShare);
    }
    vec2 n = r.xy * 2.0 - 1.0;
    // Both forest scans carry a tilt even across a flat patch.
    if (i == GROUND_EDGE || i == GROUND_NEEDLE) n -= 0.09 * nearKeep;
    if (i == GROUND_CRAG) {
      // The slabs of a bank, and the moss grown on them. Their relief is given more than its due, so that a ledge
      // catches the light as a ledge. Moss: in the joints (where the slabs' own picture is low), on what faces up
      // (on a face, what the relief tips toward the sky: the tops of ledges), and more of it all over on the side of
      // a hill the sun does not reach; its edge follows the moss picture's own lumps.
      n *= 1.6;
      float mt = uLay[GROUND_CRAG_MOSS].x;
      // (far off the moss is its mean colour, as every picture is: it is not looked at there)
      vec4 mc = vec4(uMean[GROUND_CRAG_MOSS], uFlat[GROUND_CRAG_MOSS].y); vec3 mr;
      if (nearKeep > 0.0) { vec4 near; groundTap(GROUND_CRAG_MOSS, uv * mt, gx * mt, gy * mt, false, -1.0, near, mr); mc = mix(mc, near, nearKeep); }
      float joints = 1.0 - smoothstep(0.4, 0.8, c.a);
      float up = clamp(N.y + (p == 0 ? 0.0 : n.y * 0.6), 0.0, 1.0);
      float shaded = clamp(-(N.x * 0.8 + N.z * 0.6) * 1.6, 0.0, 1.0);
      float grown = smoothstep(0.4, 0.6, joints * 0.8 + smoothstep(0.5, 0.92, up) * 0.4 + shaded * 0.22 + (mc.a - 0.5) * 0.35 - 0.1);
      c.rgb = mix(c.rgb, mc.rgb * uTint[GROUND_CRAG_MOSS] / uTint[i], grown);
      n *= 1.0 - 0.6 * grown;
      r.z = mix(r.z, 0.96, grown);
    }
    T -= N * dot(N, T);
    B -= N * dot(N, B);
    colour += c * k;
    lean += (T / max(length(T), 0.001) * n.x + B / max(length(B), 0.001) * n.y) * k;
    rough += r.z * k;
    }
  }
  colour.rgb *= uTint[i] * beds;
}
`;

export const GROUND_SAMPLE = /* glsl */ `
vec2 splatUv = (vTerrainPos.xz - uWorld.xy) / uWorld.zw;
// (past the map's edge its ground is turned over: src/world/beyond.ts)
${FOLD_GLSL}
splatUv = splatUv * (uWorldRes - 1.0) / uWorldRes + 0.5 / uWorldRes;
vec4 macro = texture2D(tMacro, vTerrainPos.xz / 190.0);
vec4 macro2 = texture2D(tMacro, vTerrainPos.xz / 37.0);
vec2 windUV = vec2(dot(vTerrainPos.xz, airFlow), dot(vTerrainPos.xz, acrossFlow));
// jitter the lookup of what the ground is, so that the edges between kinds are organic instead of grid-aligned
vec2 jitter = (macro2.rg - 0.5) * (2.6 / uWorld.zw);
vec4 wA = texture2D(tKindsA, splatUv + jitter);
vec4 wB = texture2D(tKindsB, splatUv + jitter);
vec4 wC = texture2D(tKindsC, splatUv + jitter);
// Keep the lee attached to the planted foot, free of the sand's UV jitter.
bool eastern = vTerrainPos.x > -1000.0;
vec4 wD = texture2D(tKindsD, eastern ? splatUv : splatUv + jitter);
vec2 shelter = eastern ? wD.rg : vec2(0.0);
if (eastern) wD = vec4(0.0);
vec4 wE = texture2D(tKindsE, splatUv + jitter);
float bankFoot = wE.b;
float desert = clamp(dot(wD, vec4(1.0)) + wE.r + wE.g, 0.0, 1.0);
float canopy = wE.a * (1.0 - desert);
float sediment = wE.a * desert;
float woods = clamp(dot(wB, vec4(1.0)) + wA.a, 0.0, 1.0);
float meadow = clamp(wA.r + wA.g + wA.b, 0.0, 1.0);
float fringe = min(1.0, 5.0 * woods * meadow);
float pasture = min(1.0, meadow + wA.a);

float camDist = length(vTerrainPos - cameraPosition);
vec3 dP3x = dFdx(vTerrainPos);
vec3 dP3y = dFdy(vTerrainPos);
vec2 dPx = dP3x.xz;
vec2 dPy = dP3y.xz;
// Leave the broad copy to carry the grain once a scan falls below pixel size.
float farBlend = smoothstep(24.0, 72.0, camDist);
float nearKeep = 1.0 - smoothstep(76.0, 140.0, camDist);
float farShare = 0.54 * farBlend + 0.32 * (1.0 - nearKeep);
float closeGrain = 1.0 - smoothstep(4.0, 16.0, camDist);
// (how a steep face is looked at: by which way it faces. Level ground is all "up" and is laid from above as ever.)
vec3 gN = normalize(vTerrainNormal);
// (A wall one cell of the ground wide has level corners at its rim and its foot: by those alone the pit's cut face was
// rock and sand in teeth. Where the face itself is a cliff it is painted as that face lies, from edge to edge; it is lit by
// its corners all the same: roundGN.)
// (On the map itself both go by the smooth lean of the ground; the triangles' own way is for the land past its edge.)
vec2 inward = min(vTerrainPos.xz - uWorld.xy, uWorld.xy + uWorld.zw - vTerrainPos.xz);
float charted = desert * smoothstep(3.0, 9.0, min(inward.x, inward.y));
if (charted > 0.0) {
  vec2 rise = groundLean(vTerrainPos.xz);
  gN = normalize(mix(gN, normalize(vec3(-rise.x, 1.0, -rise.y)), charted));
}
vec3 roundGN = gN, lie = cross(dP3x, dP3y);
lie *= inversesqrt(max(dot(lie, lie), 1e-18));
float cliff = 1.0 - abs(lie.y);
if (desert > 0.0 && cliff > 0.24) gN = normalize(mix(gN, dot(lie, gN) < 0.0 ? -lie : lie, (desert - charted) * smoothstep(0.24, 0.36, cliff)));
// The sand's long shelves are free on open grass. Run them across the wind
// so either this field or the finer one below can follow the fall of the hill.
float openGrass = meadow * (1.0 - desert);
bool swath = openGrass > 0.40;
vec2 broadScale = swath ? vec2(0.014, 0.0032) : vec2(0.00105, 0.0036);
vec4 macro3 = texture2D(tMacro, windUV * broadScale + 0.31 + (macro.rg - 0.5) * 0.045);
vec3 side = gN * gN;
side = side * side * side;
side = max(side / (side.x + side.y + side.z) - 0.1, 0.0);
side /= side.x + side.y + side.z;

// There are eighteen kinds of ground and a pixel is of one, two or three of them: the three there is most of are
// looked at (the second if there is any of it to speak of, the third only if there is a good deal), the rest not.
float kindW[GROUND_KINDS];
kindW[0] = wA.r; kindW[1] = wA.g; kindW[2] = wA.b; kindW[3] = wA.a;
kindW[4] = wB.r; kindW[5] = wB.g; kindW[6] = wB.b; kindW[7] = wB.a;
kindW[8] = wC.r; kindW[9] = wC.g; kindW[10] = wC.b; kindW[11] = wC.a;
kindW[12] = wD.r; kindW[13] = wD.g; kindW[14] = wD.b; kindW[15] = wD.a;
kindW[16] = wE.r; kindW[17] = wE.g;
// The stems lie with the wind. At grazing angles preserve the streaks between
// clumps, then fade their relief before the distant hills can shimmer.
vec2 flowUV = windUV * vec2(0.009, 0.052) + (macro.rg - 0.5) * 0.14;
vec2 flowX = dFdx(flowUV), flowY = dFdy(flowUV);
float footprint2 = max(dot(flowX, flowX), dot(flowY, flowY));
float keep = mix(1.0, inversesqrt(max(1.0, 1600.0 * footprint2)), pasture);
flowX *= keep;
flowY *= keep;
vec4 windField = textureGrad(tMacro, flowUV, flowX, flowY);
float tuft = dot(windField.rgb - 0.5, vec3(0.58, 0.36, 0.56));
float tussock = tuft + dot(macro2.rgb - 0.5, vec3(0.4, 0.58, 0.34));
if (pasture > 0.0) {
  // Fine dry stalks cross the drainage contours, with litter showing through in the gaps.
  float shift = clamp(tussock * 1.65 + 0.4 * (macro.g - 0.5), -0.72, 0.72);
  kindW[0] *= 1.0 - shift;
  kindW[1] *= 1.0 - 0.55 * abs(shift);
  kindW[2] *= 1.0 + 1.45 * shift;
  kindW[3] *= 1.0 - shift * fringe;
}
if (woods > 0.0) {
  // Loose leaves bank up across the wind. Moss follows the damp, sheltered side.
  float driftLeaf = clamp(1.8 * tuft + 0.75 * (macro2.g - 0.5), -0.63, 0.63);
  kindW[GROUND_NEEDLE] *= 1.0 - 0.75 * driftLeaf;
  kindW[GROUND_LEAF] *= 1.0 + driftLeaf;
  kindW[GROUND_MOSS] *= clamp(1.0 + 1.8 * (macro2.r - 0.5) + windField.b - 0.5, 0.28, 1.85);
}
// Sand collects in the lee. Exposed gravel follows long broken swaths across the wind.
float drift = (windField.r - 0.5) * 0.67 + (macro.g - 0.5) * 0.24 + (macro2.b - 0.5) * 0.18;
float flats = clamp(wD.r + wD.a + wE.g, 0.0, 1.0) * (1.0 - smoothstep(0.035, 0.19, 1.0 - gN.y));
float basin = (macro3.a - 0.5) * 0.88 + (macro3.r - 0.5) * 0.52 + bankFoot * 0.63;
float groundDeal = macro.a * 9.0 + macro2.a;
float faceDeal = groundDeal, apron = 0.0;
if (desert > 0.0) {
  float slope = 1.0 - gN.y;
  vec4 fold = macro2;
  if (slope > 0.10) {
    fold = textureGrad(tMacro, desertFold(vTerrainPos), desertFold(dP3x), desertFold(dP3y));
    // Share the shift among the face projections. Keep the level gravel's pattern on the flats.
    faceDeal = fold.a * 2.4 + macro.a * 3.0;
    fold = mix(macro2, fold, smoothstep(0.10, 0.20, slope));
  }
  // The red and blue channels are about four octaves apart across the two reads.
  vec3 chip = vec3(0.0);
  if (slope < 0.65 && nearKeep > 0.0) {
    chip = textureGrad(tMacro, desertChip(vTerrainPos), desertChip(dP3x), desertChip(dP3y)).rgb - 0.5;
    chip *= nearKeep * (1.0 - smoothstep(0.50, 0.65, slope));
  }
  float rubble = canyonRubble(fold.rb, chip.rb);
  float face = canyonExposure(slope, rubble);
  float foot = smoothstep(0.64, 0.97, sediment + wE.r + 0.42 * rubble);
  apron = foot * smoothstep(0.0, 0.20, slope + 0.56 * rubble + 0.13 * bankFoot);
  float scree = max(apron, smoothstep(0.12, 0.28, slope + 0.36 * rubble));
  float loose = wD.r + wE.g + wE.r;
  float scuff = drift + 0.66 * rubble + 0.15 * chip.g;
  float exposed = smoothstep(0.055, 0.245, scuff + basin * 0.26 * flats - dot(gN.xz, airFlow) * 0.43);
  float gravel = wE.g + wE.r + wD.r * exposed * 0.83 - wE.g * smoothstep(0.0, 0.33, -scuff) * 0.59;
  float crust = (loose - gravel) * bankFoot * smoothstep(-0.12, 0.19, scuff + macro2.g * 0.35 - 0.16) * 0.72;
  float sand = (1.0 - face) * (1.0 - scree);
  kindW[GROUND_DUNE] = (loose - gravel - crust) * sand;
  kindW[GROUND_CRACKED] = (wD.a + crust) * sand;
  kindW[GROUND_GRIT] = gravel * sand + (loose + wD.a) * scree * (1.0 - face);
  kindW[GROUND_CANYON] = (loose + wD.a) * face;
}
// (Nothing here is written into a list by a number that changes as the loop goes: the card's maker of shaders cannot keep a
// loop that does that a loop. It wrote all three kinds out in full, each laid three ways, and took 6 to 10 s over this
// shader, which every first picture waited for; so written it takes less than half, 2026-12-27.)
ivec3 pick = ivec3(0);
vec3 layerW = vec3(-1.0);
for (int k = 0; k < GROUND_KINDS; k++) {
  float v = kindW[k];
  if (v > layerW.x) { layerW = vec3(v, layerW.xy); pick = ivec3(k, pick.xy); }
  else if (v > layerW.y) { layerW = vec3(layerW.x, v, layerW.y); pick = ivec3(pick.x, k, pick.y); }
  else if (v > layerW.z) { layerW.z = v; pick.z = k; }
}
if (layerW.y < 0.02) layerW.y = 0.0;
if (layerW.z < 0.08) layerW.z = 0.0;

// height-based blending between the layers: the shade map stands for height
vec3 hts = vec3(-1.0);
vec4 col0 = vec4(0.0), col1 = vec4(0.0), col2 = vec4(0.0);
vec3 lean0 = vec3(0.0), lean1 = vec3(0.0), lean2 = vec3(0.0), roughs = vec3(0.0);
float maxH = 0.0;
float blendDepth = 0.32 + 0.15 * fringe;
for (int s = 0; s < 3; s++) {
  float share = s == 0 ? layerW.x : (s == 1 ? layerW.y : layerW.z);
  if (share <= 0.0) continue;
  // Skip a buried surface even if its highest pebbles were fully exposed.
  #ifndef GROUND_ALL_KINDS
  if (share + 0.46 <= maxH - blendDepth) continue;
  #endif
  int id = s == 0 ? pick.x : (s == 1 ? pick.y : pick.z);
  vec4 laid; vec3 leant; float rubbed;
  groundKind(id, vTerrainPos, dP3x, dP3y, gN, side, nearKeep, farBlend, farShare, vec2(groundDeal, faceDeal), laid, leant, rubbed);
  float high = laid.a;
  if (id >= GROUND_EDGE && id <= GROUND_MOSS) {
    // Needles average 0.45 open, leaves 0.83. Let their local detail decide what sits on top.
    float relief = high - uFlat[id].y;
    high = clamp(0.75 + 1.75 * relief, 0.0, 1.0);
    laid.a = clamp(${LITTER_OPENNESS.toFixed(2)} + 1.24 * relief, 0.0, 1.0);
  }
  // Raw occlusion averages 0.97 on the cliff and 0.47 on grit. Compare relief about each mean.
  if (id == GROUND_CANYON || id == GROUND_GRIT || id == GROUND_DUNE || id == GROUND_CRACKED) {
    high = 0.56 + 1.65 * (high - uFlat[id].y);
    if (id == GROUND_CANYON) {
      vec3 relief = normalize(gN + leant);
      float shelf = smoothstep(0.46, 0.86, relief.y) * smoothstep(0.68, 0.98, laid.a);
      float sun = 0.0;
      #ifdef ATMO_SUN_DIR
        sun = max(0.0, dot(relief, ATMO_SUN_DIR)) * uDaylight;
      #endif
      laid.rgb = canyonFinish(laid.rgb, sun, shelf);
      high -= 0.38 * shelf;
    }
    high = clamp(high, 0.0, 1.0);
  }
  float ht = share + high * 0.46;
  maxH = max(maxH, ht);
  if (s == 0) { hts.x = ht; col0 = laid; lean0 = leant; roughs.x = rubbed; }
  else if (s == 1) { hts.y = ht; col1 = laid; lean1 = leant; roughs.y = rubbed; }
  else { hts.z = ht; col2 = laid; lean2 = leant; roughs.z = rubbed; }
}
vec3 bw = smoothstep(vec3(maxH - blendDepth), vec3(maxH), hts) * step(vec3(0.0), hts);
bw /= max(bw.x + bw.y + bw.z, 1e-9);
vec4 tAlb = col0 * bw.x + col1 * bw.y + col2 * bw.z;
vec3 gLean = lean0 * bw.x + lean1 * bw.y + lean2 * bw.z;
float tRough = dot(roughs, bw);
float bedrock = dot(bw, vec3(equal(pick, ivec3(GROUND_CANYON))));
// The map holds broad changes in drainage. Break them up with the grain of the surface.
float contact = 4.0 * bedrock * (1.0 - bedrock);
float damp = clamp(bankFoot * 0.84 + wD.b + woods * canopy * 0.14 + wA.r * 0.23 + 0.66 * contact + 0.22 * apron * (1.0 - bedrock), 0.0, 1.0);
if (pasture > 0.0) {
  float luma = dot(tAlb.rgb, vec3(0.25, 0.65, 0.1));
  vec3 hay = mix(vec3(luma), tAlb.rgb, ${PASTURE_SATURATION.toFixed(3)});
  float crown = smoothstep(-0.23, 0.35, tussock + 0.44 * (macro.r - 0.5) + 0.34 * (wA.b - wA.r) - bankFoot * 0.44);
  // Carry the last band of standing grass across the open bank.
  hay *= mix(vec3(0.82, 0.96, 0.75), vec3(1.12, 1.15, 0.96), crown);
  if (swath) {
    // Clumps outlast the individual stalks. Darken the pockets between the pale mats.
    float hill = smoothstep(0.40, 0.88, openGrass) * smoothstep(5.0, 27.0, camDist);
    float across = dot(gN.xz, acrossFlow);
    float fall = across * across / (0.022 + dot(gN.xz, gN.xz));
    float row = mix(windField.a, macro3.a, fall) - 0.5;
    float mat = row + 0.66 * (macro.r - 0.5) + 0.43 * (macro3.r - 0.5);
    float cut = smoothstep(0.20, 0.46, -mat + 0.35 * (macro2.g - 0.5));
    vec3 straw = mix(vec3(0.75, 0.85, 0.74), vec3(1.17, 1.11, 0.97), smoothstep(-0.30, 0.31, mat));
    hay = mix(hay, mix(hay * straw, luma * vec3(0.81, 0.77, 0.40), cut), hill);
    damp += hill * (0.31 * cut + 0.21 * bankFoot);
  }
  // Bend the normal of the mat so the same clumps catch the sun as the blades thin out.
  gLean.xz += acrossFlow * ((windField.b - windField.g) * ${TUSSOCK_RELIEF.toFixed(3)} * pasture);
  tAlb.rgb = mix(tAlb.rgb, hay, pasture);
}
if (woods > 0.0) {
  // Crown-sized falls of rusty needles, straw tips on the high side of each small drift.
  float tips = smoothstep(-0.29, 0.36, macro2.r - 0.5 + 0.64 * tuft + 0.72 * (tAlb.a - 0.75));
  vec3 litter = mix(vec3(0.81, 0.71, 0.72), vec3(1.23, 1.30, 1.12), tips);
  tAlb.rgb *= mix(vec3(1.0), litter, woods);
  gLean.xz += (macro2.gb - 0.5) * (0.22 * woods);
}
if (wC.r > 0.0) {
  // A grey packed centre, with grit around the edges of stains left by standing water.
  float pool = smoothstep(0.59, 0.81, macro2.r + 0.28 * bankFoot + 0.35 * (macro2.b - 0.5) + 0.34 * (0.77 - tAlb.a));
  float pressed = wC.r * (1.0 - 0.42 * wC.g);
  float value = dot(tAlb.rgb, vec3(0.26, 0.64, 0.10));
  tAlb.rgb = mix(tAlb.rgb, value * vec3(1.17, 1.02, 0.8), 0.68 * pressed);
  tAlb.rgb *= 1.0 + pressed * (0.10 + 0.28 * drift - 0.32 * pool);
  damp = min(1.0, damp + pressed * pool * 0.65);
  gLean *= 1.0 - 0.35 * pressed;
}
// Grey chips on a bank, warm gravel on level yards. Canyon scree has its own layer.
float bankStone = (wC.g + wC.b) * smoothstep(0.015, 0.12, 1.0 - gN.y) * (1.0 - desert);
tAlb.rgb = mix(tAlb.rgb, vec3(1.13, 1.0, 0.84) * dot(tAlb.rgb, vec3(0.27, 0.63, 0.10)), 0.83 * bankStone);
// Fade the first projection out before the second one takes over.
float broad = (macro3.r - 0.5) * (1.0 - smoothstep(0.14, 0.40, openGrass));
tAlb.rgb *= 1.0 + 0.34 * broad + 0.26 * (macro.g - 0.5) + 0.16 * (macro2.b - 0.5);
float wash = sediment * clamp(0.42 + 0.53 * bankFoot + 0.39 * wE.g + drift, 0.0, 1.0);
tAlb.rgb *= mix(vec3(1.0), vec3(0.99, 0.73, 0.61), wash * (1.0 - bedrock));
tAlb.rgb *= 1.0 - 0.27 * damp + desert * (0.08 - 0.22 * drift);
gLean *= 1.08 + 0.48 * woods + 0.19 * desert;
if (flats > 0.0) {
  // Ochre collects below the pale rims. Keep the beach and the canyon faces out of this wash.
  float hollow = smoothstep(-0.29, 0.36, basin + 0.32 * drift);
  float grit = kindW[GROUND_GRIT];
  float rim = 1.0 - smoothstep(0.015, 0.115, abs(drift + 0.085 + 0.18 * basin));
  vec3 ochre = mix(vec3(1.08, 0.99, 0.76), vec3(0.84, 0.61, 0.41), hollow);
  ochre *= mix(vec3(1.0), vec3(0.76, 0.71, 0.66), grit);
  ochre = mix(ochre, vec3(1.12, 1.1, 0.97), rim * (0.36 + 0.49 * kindW[GROUND_CRACKED]));
  tAlb.rgb *= mix(vec3(1.0), ochre, flats);
  if (closeGrain > 0.0) {
    // Crests run across the wind. Fade them before a pixel spans a quarter wave.
    float footprint = abs(dot(dPx, airFlow)) + abs(dot(dPy, airFlow));
    float ripple = closeGrain * (1.0 - smoothstep(0.018, 0.058, footprint)) * kindW[GROUND_DUNE] * flats;
    float phase = windUV.x * 26.0 + 8.0 * macro2.r + 4.0 * windField.a + 2.0 * windField.r;
    float lean = sin(phase) * (0.045 + 0.085 * windField.g) * ripple;
    gLean.xz += airFlow * lean;
    tAlb.rgb *= 1.0 + lean * 0.32;
  }
}
if (closeGrain > 0.0 && gN.y > 0.65 && (desert > 0.0 || wC.r + wC.g > 0.12)) {
  // The yard needs sharper stone edges than sand. Reuse the same detail sample.
  float yard = wC.r + wC.g;
  vec2 detailUV = tRot(vTerrainPos.xz, 0.67) * 1.64;
  float detailLayer = yard > 0.5 ? uLay[GROUND_STONY].w : uLay[GROUND_GRIT].w;
  vec2 chip = textureGrad(tRelief, vec3(detailUV, detailLayer), tRot(dPx, 0.67) * 1.64, tRot(dPy, 0.67) * 1.64).rg;
  chip = tRot(chip * 2.0 - 1.0, -0.67);
  float fine = closeGrain * smoothstep(0.65, 0.93, gN.y);
  gLean.xz += chip * vec2(1.0, -1.0) * fine * (0.28 + 0.22 * desert + 0.24 * yard);
  tAlb.rgb *= 1.0 + fine * yard * clamp((tAlb.a - 0.85) * 0.72, -0.28, 0.1);
  tAlb.rgb *= 1.0 - fine * min(dot(chip, chip) * 0.55, 0.22);
}
// photoscans bake in near-white pebbles; real ground albedo tops out ~0.45. Soft-knee
// compression stops sunlit pebbles blooming into sparkles that flicker with motion.
{
  float lumA = dot(tAlb.rgb, vec3(0.299, 0.587, 0.114));
  float knee = mix(0.35, 0.54, desert);
  float target = lumA < knee ? lumA : knee + (lumA - knee) * 0.22;
  tAlb.rgb *= target / max(lumA, 1e-4);
}
${BLOWN_GROUND}diffuseColor.rgb *= tAlb.rgb;
tRough = clamp(tRough * 1.05, 0.35, 1.0) * (1.0 - 0.18 * damp);
float tAO = tAlb.a;
// The fort has its own snow line. Leave the ruts, bare paths and wall drifts over the wind crust.
float iceGlint = 0.0, snowCover = 0.0;
{
  float ragged = (macro.r - 0.5) * 16.0 + (macro2.b - 0.5) * 5.0;
  vec2 place = snowPlace(vTerrainPos.xz);
  float lifted = vTerrainPos.y + place.x;
  // THE LOWER EDGE OF A PLACE'S SNOW (BELT in src/world/snow.ts: "snow in hollows and on north-facing ground first,
  // thinning to nothing"). The ground is reckoned higher still where it lies in a hollow and where it faces north,
  // and lower on a knoll and facing south: so the white does not end on one line but breaks up over thirty or
  // forty metres, lying on in the low and the shaded places beyond it and gone from the humps short of it. Only
  // along a place's own edge: not in the middle of a place, where all is white, and not where there is no place.
  float belt = 0.0;
  if (place.x > 0.0 && lifted < SNOW_FULL + 12.0) {
    vec2 buv = clamp((vTerrainPos.xz - uSnowPicBox[2].xy) * uSnowPicBox[2].zw, 0.0, 1.0);
    float hollow = snowPic(2, buv).r * 2.0 - 1.0;
    belt = (hollow * BELT_HOLLOW - gN.z * BELT_NORTH + (macro2.r - 0.5) * BELT_PATCHY) * (1.0 - smoothstep(4.0, 12.0, lifted - SNOW_FULL)) * smoothstep(0.0, 10.0, place.x);
  }
  float cold = smoothstep(SNOW_FROM - 4.0, SNOW_FULL + 2.0, lifted + ragged + belt);
  float seat = gN.y + place.y;
  float rock = min(1.0, wC.b + wC.a);
  if (cold * rock > 0.001) {
    // The scan's own lips hold snow. Below each lip the wet seam freezes in narrow runs.
    float lip = clamp(gLean.y, -0.42, 0.55);
    float facing = gN.y + lip + 0.19 * (tAO - 0.78);
    float seam = smoothstep(0.31, 0.68, facing) * (1.0 - smoothstep(0.67, 0.84, facing));
    float ice = seam * smoothstep(0.47, 0.73, macro2.b + 0.36 * (0.8 - tAO));
    float face = cold * rock;
    seat = mix(seat, facing + 0.05 + 0.5 * place.y, rock);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.46, 0.53, 0.60) + ice * vec3(0.14, 0.21, 0.27), face);
    tRough = mix(tRough, 0.42 - 0.17 * ice, face);
  }
  float lies = cold * smoothstep(SNOW_STEEP - 0.115, SNOW_STEEP + 0.075, seat);
  float thin = lies;
  float frostGrain = 0.0;
  float bank = shelter.x, scourNose = shelter.y;
  vec3 snow = uSnowIs.rgb * vec3(1.09, 1.055, 0.974) * (0.96 + 0.38 * (macro.a - 0.5) + 0.15 * (macro2.r - 0.5));
  vec3 snowLean = vec3(0.0);
  float driftHeight = 0.0;
  if (lies > 0.0) {
    vec2 wind = dot(uSnowWind, uSnowWind) > 0.1 ? uSnowWind : airFlow;
    vec2 crossWind = vec2(-wind.y, wind.x);
    vec2 along = vec2(dot(vTerrainPos.xz, wind), dot(vTerrainPos.xz, crossWind));
    vec2 wx = vec2(dot(dPx, wind), dot(dPx, crossWind)), wy = vec2(dot(dPy, wind), dot(dPy, crossWind));
    float hollow = 0.41 * bankFoot + 0.38 * scourNose + 0.24 * (1.0 - macro2.a);
    float visible = (1.0 - farBlend) * (1.0 - smoothstep(0.045, 0.17, abs(wx.y) + abs(wy.y)));
    if (visible > 0.0) {
      // Isolated tongues between polished sheets. Filter the smaller octaves before taking the slope.
      vec2 scale = vec2(0.018, 0.083);
      vec2 bend = (macro.ra - 0.5) * 0.048;
      vec4 roll = textureLod(tMacro, along * scale + bend, 1.65);
      float sheet = smoothstep(0.32, 0.70, macro.g + 0.34 * (macro2.a - 0.5));
      float crest = smoothstep(0.49, 0.81, roll.a + 0.34 * (roll.r - 0.5));
      float ridge = sheet * crest * (1.0 - 0.86 * max(bank, scourNose));
      // (Its slope over a third of a metre. From one pixel to the next the picture's own 256 steps showed: a weave of dots.)
      vec4 rollA = textureLod(tMacro, (along + vec2(0.3, 0.0)) * scale + bend, 1.65), rollB = textureLod(tMacro, (along + vec2(0.0, 0.3)) * scale + bend, 1.65);
      vec2 rise = smoothstep(vec2(0.49), vec2(0.81), vec2(rollA.a + 0.34 * (rollA.r - 0.5), rollB.a + 0.34 * (rollB.r - 0.5))) - crest;
      rise *= visible * 0.35 * sheet * (1.0 - 0.86 * max(bank, scourNose));
      snowLean.xz -= (wind * rise.x + crossWind * rise.y) * inversesqrt(1.0 + 5.0 * dot(rise, rise));
      driftHeight = visible * smoothstep(0.012, 0.04, abs(wx.y) + abs(wy.y)) * (0.25 * bank - 0.045 * scourNose);
      hollow += visible * sheet * (1.0 - crest) * 0.46;
      snow *= 1.0 + vec3(0.18, 0.093, -0.045) * (visible * ridge + bank) - 0.065 * scourNose;
    }
    float close = uSnowIs.a * (1.0 - smoothstep(28.0, 60.0, camDist));
    if (close > 0.0) {
      // A single unstretched scan keeps the crust granular in the scoured patches.
      vec4 sn = textureGrad(tSnow, vTerrainPos.xz * SNOW_TILE + macro2.rg * 0.16, dPx * SNOW_TILE, dPy * SNOW_TILE);
      frostGrain = (sn.b - 0.5) * close;
      snow *= 1.0 + (0.32 + 0.26 * scourNose) * max(frostGrain, -0.12);
      // (the scan's own few splits come round every two metres: they are left as faint as the crust about them)
      float whole = smoothstep(0.40, 0.60, sn.a);
      hollow += close * clamp((0.55 - sn.a) * 3.2 - frostGrain, 0.0, 0.07);
      // Both slopes of snow_02 centre at 148/255. Remove that tilt before limiting the deepest cuts.
      vec2 crystal = (sn.rg - 0.58) * vec2(2.0, -2.0);
      snowLean.xz += crystal * (close * mix(0.16, 0.82, whole) * inversesqrt(1.0 + 17.0 * dot(crystal, crystal)));
      // A few exposed facets flash as the eye moves. Only direct light sees this term.
      vec3 eye = (cameraPosition - vTerrainPos) / max(camDist, 0.01);
      float flash = abs(dot(crystal, vec2(2.7, 4.1)) + dot(eye.xz, vec2(0.73, -0.59)));
      iceGlint = (1.0 - smoothstep(0.002, 0.024, flash)) * smoothstep(0.56, 0.66, sn.b) * 1.6 * closeGrain * uDaylight;
    }
    snow *= 1.0 - vec3(0.36, 0.17, -0.054) * min(1.0, hollow);
  }
  // Recover the world slope of the same snow surface across the whole pixel quad.
  vec2 dh = vec2(dFdx(driftHeight), dFdy(driftHeight));
  if (driftHeight != 0.0) {
    float det = dPx.x * dPy.y - dPx.y * dPy.x;
    vec2 slopeXZ = (dPx.yx * dh.y - dPy.yx * dh.x) * vec2(1.0, -1.0);
    snowLean.xz += slopeXZ * sign(det) * inversesqrt(max(1e-18, det * det + 5.0 * dot(slopeXZ, slopeXZ)));
  }
  // Snow settles in the spaces between tufts first. Use the same boundary when
  // the close snow scan fades out, so the hillside doesn't turn into a gradient.
  if (lies > 0.0 && lies < 1.0) {
    // Fill gaps in the grass while the tops of the clumps and stones are still bare.
    float pocket = 0.32 * bankFoot + 1.08 * (0.78 - tAO) + 0.46 * frostGrain
                 + pasture * (0.14 - 0.89 * tussock) - 0.16 * (wC.g + rock)
                 + 0.39 * bank - 0.28 * scourNose + 0.48 * (macro2.a - 0.5);
    float cover = lies + pocket * (4.0 * lies * (1.0 - lies));
    float width = 0.16 + 0.14 * farBlend;
    thin = mix(lies, smoothstep(0.43 - width, 0.43 + width, cover), 0.84);
    float spent = smoothstep(0.0, 0.22, lies) * pasture;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.24, 0.65, 0.11))) * vec3(0.71, 0.67, 0.6), spent * 0.72);
  }
  vec3 placeLean = vec3(0.0);
  float wet = 0.0;
  // THE WAYS to the fort (RUTS in src/world/snow.ts). A way that is driven has two ruts: in each wheel's line the
  // snow is gone to the bed, more here and less there, and what shows is the bed's own earth, wet (not the grey of
  // a road: "as on asphalt, though the bed is earth"); their edges are ragged by a hand's width; they splay on a
  // bend; and they are drifted over for a few metres every so often (the picture says where). Between them, and
  // alone on a way that is only walked, is the line feet have trodden: broken, a step at a time. Only where a
  // pixel is finer than a rut: from far off a way is white.
  vec2 wuv = (vTerrainPos.xz - uSnowPicBox[0].xy) * uSnowPicBox[0].zw;
  if (lies > 0.0 && wuv.x > 0.0 && wuv.y > 0.0 && wuv.x < 1.0 && wuv.y < 1.0) {
    vec4 wt = snowPic(0, wuv);
    if (wt.a > 0.0) {
      // (which way is across the way here: the way the picture's first number grows, a pace off each way)
      vec2 st = 0.3 * uSnowPicBox[0].zw;
      vec2 across = vec2(snowPic(0, wuv + vec2(st.x, 0.0)).r, snowPic(0, wuv + vec2(0.0, st.y)).r) - wt.r;
      across /= max(length(across), 1e-4);
      // (how far across the way one pixel reaches here, metres)
      float px = abs(dot(dPx, across)) + abs(dot(dPy, across));
      float seen = wt.a * (1.0 - smoothstep(0.2, 0.5, px));
      if (seen > 0.0) {
        float s = (wt.r - 0.5) * 2.0 * RUT_REACH;
        // (the paint's pattern laid small: lumps of a pace down to a hand's width; and smaller, and turned, blots the
        // size of a boot. Its first number only: the others run in streaks one way, and a streak is not a footprint.
        // Read as finely as a pixel is and no finer: read at its finest from ten paces off, a pattern this small
        // comes out as ripples that are not in it.)
        vec4 fine = textureGrad(tMacro, vTerrainPos.xz / 2.3, dPx / 2.3, dPy / 2.3);
        float boot = textureGrad(tMacro, vTerrainPos.zx / 0.9 + 0.37, dPx.yx / 0.9, dPy.yx / 0.9).r;
        float rag = (fine.r - 0.5) * 0.22 + (boot - 0.5) * 0.12;
        float wide = 1.0 + RUT_SPLAY * wt.g;
        // (how far from the middle of the nearer wheel's line)
        float off = abs(abs(s) - RUT_GAUGE) + rag;
        float rut = (1.0 - smoothstep(RUT_OPEN * wide, RUT_SHUT * wide + px, off)) * seen * wt.b;
        float pressed = (1.0 - smoothstep(RUT_SHUT * wide, RUT_SHUT * wide + 0.3 + px, off)) * seen * wt.b;
        // (not of one depth all the way: here the wheels have gone through to the earth, there they have only
        // pressed the snow; by the slow pattern over tens of metres, and by the lumps over a pace or two)
        float worn = 0.2 + 0.8 * smoothstep(0.32, 0.68, macro2.r * 0.55 + fine.r * 0.45);
        // (the trodden line: it wanders a hand either way over some metres, and is there for a step and not for the next)
        float tw = mix(TROD_WALKED, TROD_DRIVEN, wt.b);
        float trod = (1.0 - smoothstep(tw, tw * 2.2 + px, abs(s + (macro2.g - 0.5) * 0.7))) * seen * mix(0.9, 0.7, wt.b) * smoothstep(0.4, 0.58, boot);
        vec3 bed = uMean[GROUND_TRODDEN] * uTint[GROUND_TRODDEN] * (0.3 + 0.24 * tAlb.a);
        diffuseColor.rgb = mix(diffuseColor.rgb, bed, max(rut, 0.7 * trod));
        thin *= 1.0 - max(rut * worn * (1.0 - 0.2 * smoothstep(0.75, 1.0, lies)), 0.5 * trod);
        // (what snow is left in a rut is slush the colour of the bed; beside it, and on the trodden line, it is pressed and grey)
        snow = mix(snow, snow * vec3(0.84, 0.78, 0.72), rut) * (1.0 - 0.1 * max(pressed, trod));
        wet = max(rut * worn, 0.5 * trod) * lies;
        // (a rut has sides: a little, with no ruled edge to them)
        float wall = clamp((off - RUT_OPEN * wide) / ((RUT_SHUT - RUT_OPEN) * wide), 0.0, 1.0);
        placeLean = vec3(across.x, 0.0, across.y) * (-sign(s) * sign(abs(s) - RUT_GAUGE) * 4.0 * wall * (1.0 - wall) * 0.3 * lies * seen * wt.b);
      }
    }
  }
  // GROUND WORN BARE that is no way of its own (where carts turned, the apron before the fort's ramp, the paces
  // from a door to the way past it: the world says where, the picture how much). Trampled snow: pressed and grey
  // all over, and the earth through it in blots the size of a boot, more of them where wheels turned than where
  // feet alone went. No line to it and no edge: it thins out into the snow about it.
  vec2 nuv = (vTerrainPos.xz - uSnowPicBox[3].xy) * uSnowPicBox[3].zw;
  if (lies > 0.0 && nuv.x > 0.0 && nuv.y > 0.0 && nuv.x < 1.0 && nuv.y < 1.0) {
    vec4 nt = snowPic(3, nuv);
    if (nt.r > 0.0) {
      // (blots of two sizes: a boot's, and a few paces across, so that it is patchy and not a speckled round)
      float blots = textureGrad(tMacro, vTerrainPos.zx / 1.3 + 0.19, dPx.yx / 1.3, dPy.yx / 1.3).r * 0.55 + macro2.r * 0.45;
      float through = nt.r * smoothstep(0.46, 0.66, blots + (nt.r - 0.6) * 0.25) * mix(WORN_FEET, WORN_WHEELS, nt.g);
      vec3 bed = uMean[GROUND_TRODDEN] * uTint[GROUND_TRODDEN] * (0.3 + 0.24 * tAlb.a);
      diffuseColor.rgb = mix(diffuseColor.rgb, bed, through);
      thin *= 1.0 - through;
      snow *= 1.0 - 0.1 * nt.r;
      snowLean *= 1.0 - 0.5 * nt.r;
      wet = max(wet, 0.6 * through * lies);
    }
  }
  // THE FORT'S FOOT (FORT_SNOW in src/world/snow.ts: "one even white to the very stone: no drift on the lee side,
  // no scoured strip on the valley side, no dark damp foot to a wall"). The picture says how far from the foot a
  // spot is, how much in the lee, and which way is out. At the stone the snow is gone and the ground dark and wet;
  // in the lee a drift is banked against the wall, smooth and a little brighter, its face tipped out from the
  // wall, and it covers the damp line; on the side the wind comes at, the ground shows through in streaks drawn
  // out down the wind.
  vec2 fuv = (vTerrainPos.xz - uSnowPicBox[1].xy) * uSnowPicBox[1].zw;
  if (lies > 0.0 && fuv.x > 0.0 && fuv.y > 0.0 && fuv.x < 1.0 && fuv.y < 1.0) {
    vec4 ft = snowPic(1, fuv);
    if (ft.r < 0.998) {
      float foot = ft.r * FOOT_REACH, lee = ft.g;
      vec2 outward = ft.ba * 2.0 - 1.0;
      // (the paint's slow pattern, drawn out half a dozen times as long down the wind as across it: tails some
      // metres long behind whatever stands a little proud, and not a comb's teeth)
      vec2 crossWind = vec2(-uSnowWind.y, uSnowWind.x);
      float streak = textureGrad(tMacro, vec2(dot(vTerrainPos.xz, uSnowWind) * 0.036, dot(vTerrainPos.xz, crossWind) * 0.21), vec2(dot(dPx, uSnowWind) * 0.036, dot(dPx, crossWind) * 0.21), vec2(dot(dPy, uSnowWind) * 0.036, dot(dPy, crossWind) * 0.21)).r;
      float drift = lee * (1.0 - smoothstep(FOOT_DRIFT.x, FOOT_DRIFT.y + 2.5 * (macro2.r - 0.5), foot));
      float damp = (1.0 - smoothstep(FOOT_DAMP.x, FOOT_DAMP.y + 0.7 * (macro2.g - 0.3), foot)) * (1.0 - 0.9 * drift);
      // (streaks, and not a comb's: broken by the paint's own blots, so that no two run on side by side for long)
      float scour = (1.0 - lee) * (1.0 - smoothstep(FOOT_SCOUR.x, FOOT_SCOUR.y + 4.0 * (macro.g - 0.5), foot)) * smoothstep(0.48, 0.7, streak * 0.7 + macro2.b * 0.3);
      diffuseColor.rgb *= 1.0 - 0.45 * damp;
      thin *= (1.0 - 0.94 * damp) * (1.0 - 0.6 * scour);
      snow *= 1.0 + 0.08 * drift - 0.06 * scour;
      snowLean *= 1.0 - 0.8 * drift;
      placeLean += vec3(outward.x, 0.0, outward.y) * (0.5 * drift * smoothstep(0.0, 1.0, foot) * lies);
      wet = max(wet, damp * lies);
    }
  }
  float duff = canopy * smoothstep(0.37, 0.76, macro2.g + 0.35 * (windField.b - 0.5) + 0.4 * (1.0 - tAlb.a));
  duff *= (1.0 - 0.76 * cold) * (1.0 - bank);
  thin *= 1.0 - duff * 0.48;
  snow *= mix(vec3(1.0), vec3(0.82, 0.78, 0.71), duff);
  iceGlint *= thin * (1.0 - wet);
  snowCover = thin;
  diffuseColor.rgb = mix(diffuseColor.rgb, snow, thin);
  gLean = mix(gLean * (1.0 - 0.8 * thin), snowLean, thin) + placeLean;
  tRough = mix(mix(tRough, ${SNOW_GROUND.rough.toFixed(2)}, thin), 0.42, wet * 0.7);
  tAO = mix(tAO, 1.0, thin * 0.6) * (1.0 - 0.2 * wet);
}
`;

// (the ground's own normal, leaned by its pictures' relief: less from far off, where the relief is finer than a pixel)
export const GROUND_NORMAL = /* glsl */ `
{
  vec3 lean = gLean * mix(1.0, 0.6, farBlend);
  lean -= roundGN * dot(roundGN, lean);
  vec3 nW = normalize(roundGN + lean);
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
}
`;
