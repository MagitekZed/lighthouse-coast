import { WORLD_H, WORLD_W } from '../game/tuning';

// Textures have no mipmaps; an explicit lod keeps the Direct3D shader compiler quick.

export const QUAD_VERT = /* glsl */ `#version 300 es
in vec2 aPosition;
out vec2 vCss;
out vec2 vUv;
uniform mat3 uProjectionMatrix;
uniform vec2 uSize;
void main() {
  vUv = aPosition;
  vCss = aPosition * uSize;
  gl_Position = vec4((uProjectionMatrix * vec3(vCss, 1.0)).xy, 0.0, 1.0);
}`;

// How much of the night plate has been taken away at this pixel: by a beam, by its
// afterimage, or by the sun. Shared by the chart and by every symbol on it.
const PLATE = /* glsl */ `
uniform sampler2D uMask;
uniform sampler2D uGhost;
uniform vec2 uSize;
uniform vec4 uView;   // scale, offset x, offset y, device px per world unit
uniform vec3 uSun;    // wipe front 0..1, flat amount, use flat
uniform float uLight; // beam strength

/** 0 night, 1 day; between them the plate is ruled, not greyed. */
float sun(vec2 css) {
  if (uSun.z > 0.5) return uSun.y;
  float x = (css.x + (css.y - uSize.y * 0.5) * 0.16) / uSize.x;
  float front = mix(-0.32, 1.32, uSun.x);
  return clamp(0.5 + (x - front) / 0.42, 0.0, 1.0);
}
float beam(vec2 uv) {
  // Light stops at the neat line; the printed border is not part of the coast.
  vec2 w = (uv * uSize - uView.yz) / uView.x;
  float framed = step(17.0, min(min(w.x, w.y), min(${WORLD_W}.0 - w.x, ${WORLD_H}.0 - w.y)));
  float g = tex(uGhost, uv).r;
  return max(tex(uMask, uv).r, g * 0.46) * uLight * framed;
}
`;

export const CHART_FRAG = /* glsl */ `#version 300 es
precision highp float;
#define tex(s, uv) textureLod(s, uv, 0.0)
in vec2 vCss;
in vec2 vUv;
out vec4 frag;
uniform sampler2D uField;  // signed distances: land, ridge, reef, meadow
uniform sampler2D uNoise;
uniform sampler2D uType;   // r: lettering, g: clearing around it
uniform vec4 uTide;        // direction xy, speed, distance drifted
uniform vec2 uAir;         // time, fog
${PLATE}
const vec2 WORLD = vec2(${WORLD_W}.0, ${WORLD_H}.0);
vec3 hex(int c) { return vec3(float((c >> 16) & 255), float((c >> 8) & 255), float(c & 255)) / 255.0; }
vec3 field3(vec2 p) { return tex(uField, clamp(p, vec2(1.0), WORLD - 1.0) / WORLD).rgb; }

float pxw;
float slope(float d) { return max(length(vec2(dFdx(d), dFdy(d))), pxw * 0.5); }
/** Coverage of a line of half-width hw (world units) centred where d is zero. */
float line(float d, float hw) {
  float hp = hw / pxw;
  return clamp(max(hp, 0.5) - abs(d) / slope(d) + 0.5, 0.0, 1.0) * min(1.0, hp / 0.5);
}
float over(float d) { return clamp(d / slope(d) + 0.5, 0.0, 1.0); }
/** Ruled lines, one per whole step of p; duty is how much of each step is ink. */
float rule(float p, float duty) {
  float fw = max(length(vec2(dFdx(p), dFdy(p))), 1e-4);
  float hp = duty * 0.5 / fw;
  float c = clamp(max(hp, 0.5) - abs(fract(p) - 0.5) / fw + 0.5, 0.0, 1.0) * min(1.0, hp / 0.5);
  return mix(c, duty, smoothstep(0.36, 0.6, fw));
}
/** Darkness built the engraver's way: one set of lines, then a second across it. */
float crosshatch(vec2 css, float k) {
  float q = clamp(k, 0.0, 1.0);
  vec2 r = vec2(dot(css, vec2(0.819, 0.574)), dot(css, vec2(-0.342, 0.940))) / 4.6;
  float a = clamp(q * 1.55, 0.0, 1.0), b = clamp(q * 1.9 - 0.9, 0.0, 1.0);
  float ca = clamp((a * 0.5 - abs(fract(r.x) - 0.5)) * 4.6 * uView.w / uView.x + 0.5 * step(0.001, a), 0.0, 1.0);
  float cb = clamp((b * 0.5 - abs(fract(r.y) - 0.5)) * 4.6 * uView.w / uView.x + 0.5 * step(0.001, b), 0.0, 1.0);
  return max(1.0 - (1.0 - ca) * (1.0 - cb), smoothstep(0.93, 1.0, q));
}

void main() {
  vec2 w = (vCss - uView.yz) / uView.x;
  pxw = 1.0 / uView.w;
  vec2 inside = clamp(w, vec2(0.0), WORLD);
  float outside = length(w - inside);
  // Beyond the neat line the coast wanders on, so a wide window never shows a bar.
  vec2 at = inside + (tex(uNoise, w / 420.0).rg - 0.5) * min(outside, 60.0) * 0.75;
  vec4 f = tex(uField, clamp(at, vec2(1.0), WORLD - 1.0) / WORLD);
  float land = f.r, ridge = f.g, reef = f.b, meadow = f.a;

  vec4 nz = tex(uNoise, w / 512.0);
  vec4 nf = tex(uNoise, w / 150.0);
  float grain = tex(uNoise, vCss / 128.0).a + tex(uNoise, vCss / 61.0).b - 1.0;
  float day = sun(vCss);
  float lit = beam(vUv);
  float m = max(day, lit);
  float pen = smoothstep(0.42, 0.62, m);
  float time = uAir.x;

  // ── Which way the ground faces: light falls from the north-west ──
  vec3 n1 = field3(at + vec2(9.0, 0.0)), n2 = field3(at - vec2(9.0, 0.0));
  vec3 n3 = field3(at + vec2(0.0, 9.0)), n4 = field3(at - vec2(0.0, 9.0));
  vec2 gl = vec2(n1.r - n2.r, n3.r - n4.r) / 18.0;
  float lee = dot(gl, vec2(0.6, 0.8));
  vec2 gr = vec2(n1.g - n2.g, n3.g - n4.g) / 18.0;
  float leeR = dot(gr, vec2(0.6, 0.8));

  // ── Waterlines: crowded at the shore, opening out to sea, always lapping in ──
  float off = min(land, reef + 1.0);
  float wander = (nz.r - 0.5) * 26.0 * smoothstep(3.0, 46.0, off) + sin(w.x * 0.05 + w.y * 0.03 + time * 0.5) * 1.1 * smoothstep(3.0, 20.0, off);
  float bank = max(off + wander, 0.0);
  float step1 = 3.5 + bank * 0.085;
  float shoreRule = rule(log(1.0 + bank * 0.085 / 3.5) / 0.085 + time * 0.11, clamp((1.3 - bank * 0.011 + 0.75 * lee) * (0.62 + 0.76 * nf.g) / step1, 0.06, 0.5));
  float edge = (58.0 + 26.0 * lee + (nz.g - 0.5) * 40.0) * (reef < land ? 0.48 : 1.0);
  float shoreA = 1.0 - smoothstep(edge * 0.55, edge, off);

  // ── Open water: long ruled swells that run the way the tide runs ──
  vec2 along = uTide.xy, across = vec2(-along.y, along.x);
  float a = dot(w, along) - uTide.w, c = dot(w, across);
  // Rolling the way a banknote's sea rolls: every line bends together, and swells where the wave turns.
  float roll = a * 0.047 + sin(c * 0.0085 + 1.3) * 2.6 + sin(c * 0.021 + a * 0.004) * 0.9;
  float sway = sin(roll) * 3.6 + sin(a * 0.013 + c * 0.011 + time * 0.15) * 5.0;
  float p = (c + sway) / 6.6;
  float row = mod(floor(p), 2.0);
  float calm = tex(uNoise, vec2(a / 1300.0 + 0.3, c / 800.0)).g;
  float thin = 1.0 - row * smoothstep(46.0, 110.0, off);
  float seaDuty = (0.055 + 0.17 * smoothstep(-0.2, 1.0, sin(roll + 0.9))) * mix(0.55, 1.25, smoothstep(0.3, 0.7, calm)) * thin;
  float seaRule = rule(p, seaDuty) * step(0.01, seaDuty);
  float seaA = smoothstep(edge * 0.5, edge * 1.05, off);

  // ── Water ──
  vec3 dWater = mix(hex(0xA9C7C4), hex(0xD9E2D6), smoothstep(0.0, 34.0, off));
  dWater = mix(dWater, hex(0xE9E8D8), smoothstep(30.0, 150.0, off + (nz.r - 0.5) * 60.0));
  vec3 nWater = mix(hex(0x0F1D27), hex(0x0A131B), smoothstep(0.0, 70.0, off));
  float water = max(shoreRule * shoreA, 0.0);
  vec3 dSeaInk = hex(0x24414C), nSeaInk = hex(0x3D5866);

  // ── Shoals: sand, dotted ──
  float shoal = 1.0 - over(reef);
  vec2 sp = w / 5.2; sp.x += 0.5 * mod(floor(sp.y), 2.0);
  vec2 sj = (tex(uNoise, (floor(sp) + 0.5) / 256.0).ra - 0.5) * 0.5;
  float grainDot = 1.0 - smoothstep(0.12, 0.12 + 1.3 * pxw / 5.2, length(fract(sp) - 0.5 - sj));
  vec3 dShoal = mix(hex(0xE6D5A2), hex(0xEFE3BD), smoothstep(-3.0, -14.0, reef));
  vec3 nShoal = hex(0x16222A);

  // ── Land: hand-tinted, with a band of colour laid along the shore ──
  float isLand = 1.0 - over(land);
  vec3 dLand = mix(hex(0xF1E6C6), hex(0xE9DDB4), smoothstep(0.35, 0.7, nz.g));
  float band = 1.0 - smoothstep(5.0, 24.0, -land + (nf.r - 0.5) * 9.0);
  dLand = mix(dLand, hex(0xC3C68B), band * 0.72);
  vec3 nLand = mix(hex(0x05080C), hex(0x0C141A), band * 0.8);
  // Shade ruled along the lee shore, so the land stands up out of the sea.
  float cliff = rule((w.x * 0.7 - w.y * 0.7) / 3.7, 0.30) * smoothstep(0.1, 0.75, lee) * (1.0 - smoothstep(5.0, 11.0 + 5.0 * nf.g, -land));
  dLand = mix(dLand, hex(0x3E3018), cliff * 0.62);
  nLand = mix(nLand, hex(0x4B626E), cliff * 0.25);

  // ── Meadow: rows of sprigs waiting for the plough ──
  float field = 1.0 - over(meadow + (nf.r - 0.5) * 9.0);
  vec2 tuftP = w / vec2(10.0, 8.0); tuftP.x += 0.5 * mod(floor(tuftP.y), 2.0);
  vec2 tc = (fract(tuftP) - 0.5) * vec2(10.0, 8.0);
  float sprig = min(abs(tc.x) + max(0.0, abs(tc.y) - 1.7) * 3.0, min(abs(tc.x - tc.y * 0.75) + max(0.0, abs(tc.y + 0.6) - 1.5) * 3.0, abs(tc.x + tc.y * 0.75) + max(0.0, abs(tc.y + 0.6) - 1.5) * 3.0));
  float tuft = clamp((0.42 - sprig) / pxw + 0.5, 0.0, 1.0) * field;
  float hedge = line(meadow + (nf.r - 0.5) * 9.0, 0.5);
  // Plots the size of a build cell, so the ground shows where a field would go.
  vec2 plot = w / 40.0;
  vec4 kind = tex(uNoise, (floor(plot) * vec2(29.0, 13.0) + 0.5) / 256.0);
  float till = step(0.5, kind.a), tone = kind.r;
  vec2 pe = abs(fract(plot) - 0.5);
  float fence = clamp((0.45 - (0.5 - max(pe.x, pe.y)) * 40.0) / pxw + 0.5, 0.0, 1.0) * step(0.45, fract((w.x + w.y) / 5.0)) * field;
  float furrow = rule((kind.a > 0.75 ? w.y : w.x) / 5.0, 0.15) * till * field * step(max(pe.x, pe.y), 0.44);
  tuft *= 1.0 - till;
  dLand = mix(dLand, mix(hex(0xF3E8B4), hex(0xDFD395), clamp(tone * 1.4 - 0.2, 0.0, 1.0)), field * 0.85);
  dLand = mix(dLand, hex(0x8A7B34), max(fence * 0.7, furrow * 0.5));
  nLand = mix(nLand, hex(0x51694F), max(fence * 0.28, furrow * 0.12));
  dLand = mix(dLand, hex(0x7C7A2C), max(tuft * 0.75, hedge * 0.7));
  nLand = mix(nLand, hex(0x0D1716), field * 0.8);
  nLand = mix(nLand, hex(0x51694F), max(tuft * 0.3, hedge * 0.5));

  // ── High ground: washed dark on the lee side; the hachures are cut on top ──
  float high = 1.0 - over(ridge);
  float crown = smoothstep(0.0, 40.0, -ridge);
  vec3 dHigh = mix(mix(hex(0xC9AE7C), hex(0xE2CD9B), crown), hex(0x8E714A), clamp(leeR * 0.75, 0.0, 1.0) * (1.0 - crown * 0.8));
  dHigh = mix(dHigh, hex(0xF3E6C2), clamp(-leeR, 0.0, 1.0) * 0.45 * (1.0 - crown));
  dLand = mix(dLand, dHigh, high);
  nLand = mix(nLand, mix(hex(0x121C24), hex(0x0E161D), crown), high);
  float foot = line(ridge, 0.65);
  dLand = mix(dLand, hex(0x35271A), foot * 0.8);
  nLand = mix(nLand, hex(0x6D8592), foot * 0.55);

  vec3 dCol = mix(mix(dWater, dShoal, shoal), dLand, isLand);
  vec3 nCol = mix(mix(nWater, nShoal, shoal), nLand, isLand);
  float sea = (1.0 - isLand) * (1.0 - shoal);

  // ── The tide: a few feathered arrows, no more than the eye needs ──
  const vec2 GRID = vec2(300.0, 210.0);
  vec2 g = vec2(a, c) / GRID;
  g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 id = floor(g);
  vec4 h = tex(uNoise, (id * vec2(37.0, 17.0) + 0.5) / 256.0);
  vec2 local = (g - id - 0.5) * GRID - (h.rg - 0.5) * vec2(110.0, 80.0);
  vec3 ground = field3(w - along * local.x - across * local.y);
  float len = clamp(uTide.z * 1.5, 12.0, 34.0);
  float shaft = length(vec2(max(abs(local.x) - len, 0.0), local.y));
  vec2 b = local - vec2(len, 0.0);
  float t = clamp(-b.x * 0.9 + abs(b.y) * 0.43, 0.0, 11.0);
  float barb = length(vec2(b.x + t * 0.9, abs(b.y) - t * 0.43)) - 0.45 * (1.0 - t / 11.0);
  float fl = local.x + len;
  float feather = length(vec2(max(abs(mod(fl + local.y * 0.8 * sign(local.y), 4.0) - 2.0) * 0.8, 0.0), max(abs(local.y) - 5.0, 0.0))) + 99.0 * step(12.0, fl) + 99.0 * step(fl, -1.0);
  float tick = clamp((0.75 - min(min(shaft, barb), feather)) / pxw + 0.5, 0.0, 1.0);
  float room = smoothstep(26.0, 44.0, min(ground.r, ground.b)) * step(0.01, uTide.z) * sea;
  tick *= room * (1.0 - tex(uType, vUv).g);
  float hush = room * (1.0 - smoothstep(3.0, 10.0, length(vec2(max(abs(local.x) - len, 0.0), local.y))));

  // ── Ink ──
  vec2 type = tex(uType, vUv).rg;
  float clearing = (1.0 - type.g * 0.92) * (1.0 - hush);
  float coast = line(land, 1.05 + 1.15 * max(lee, 0.0));
  float swellInk = seaRule * seaA;
  dCol = mix(dCol, dSeaInk, (shoreRule * shoreA * 0.86 + swellInk * 0.52) * sea * clearing);
  nCol = mix(nCol, nSeaInk, (shoreRule * shoreA * 0.40 + swellInk * 0.26) * sea * clearing);
  dCol = mix(dCol, hex(0x6B5630), grainDot * shoal * (1.0 - isLand) * 0.8);
  nCol = mix(nCol, hex(0x6B8490), grainDot * shoal * (1.0 - isLand) * 0.6);
  dCol = mix(dCol, hex(0x24414C), tick * 0.85);
  nCol = mix(nCol, hex(0x7F98A4), tick * 0.55);
  dCol = mix(dCol, hex(0x211A15), max(coast, type.r * 0.92));
  nCol = mix(nCol, hex(0x8BA3AE), max(coast * 0.72, type.r * 0.94));

  // ── One plate over the other ──
  float alone = lit * (1.0 - day);
  float core = tex(uMask, vUv).g * (1.0 - day) * uLight;
  vec3 dayPlate = dCol * mix(vec3(1.0), vec3(1.12, 1.07, 0.95), alone);
  // Close to the lamp the paper is all but burnt white.
  dayPlate = mix(dayPlate, vec3(1.0, 0.975, 0.87), core * core * 0.85);
  // Light spills a little past its edge, or it would look cut from card.
  float halo = 0.0;
  if (day < 0.99) {
    for (int i = 0; i < 8; i++) {
      float q = float(i) * 0.7854;
      vec2 o = vec2(cos(q), sin(q)) / uSize;
      halo += tex(uMask, vUv + o * 13.0).r * 0.08 + tex(uMask, vUv + o.yx * 34.0).r * 0.045;
    }
    halo *= (1.0 - day) * uLight;
    nCol += vec3(0.95, 0.66, 0.30) * halo * 0.20 * (0.35 + 0.65 * (1.0 - isLand));
  }
  float dark = crosshatch(vCss, 1.0 - m);
  vec3 col = mix(dayPlate, nCol, dark);
  // Lines flip from pale to dark at half strength instead of greying out together.
  float marks = max(coast, type.r);
  col = mix(col, mix(nCol, dayPlate, pen), marks);

  // ── Fog: fine white ruling laid over both plates ──
  if (uAir.y > 0.004) {
    vec2 fp = w + vec2(time * 5.0, time * 1.6);
    float cloud = tex(uNoise, fp / 900.0).r * 0.65 + tex(uNoise, (fp + 200.0) / 390.0).g * 0.35;
    float dens = smoothstep(0.34, 0.72, cloud) * uAir.y * (1.0 - 0.72 * alone);
    float fr = rule((w.y + sin(fp.x * 0.021 + nz.b * 6.0) * 7.0) / 5.4, dens * 0.8) * step(0.02, dens);
    vec3 fog = mix(hex(0x6B8089), hex(0xFFFBEF), m);
    col = mix(col, fog, fr * mix(0.27, 0.72, day) + dens * mix(0.08, 0.16, day));
  }

  // ── Margin and paper ──
  float margin = smoothstep(0.0, 26.0, outside);
  col = mix(col, mix(hex(0x0A121A), hex(0xEFE3C6), m), margin * 0.5);
  vec2 vig = vUv - 0.5;
  col *= 1.0 - dot(vig, vig) * mix(0.55, 0.20, m);
  float laid = sin(vCss.y * 2.1) * 0.5 + 0.5;
  col *= 1.0 + (grain * 0.05 - laid * 0.012) * mix(0.8, 1.0, m) + (nz.b - 0.5) * 0.05 * m;
  frag = vec4(col, 1.0);
}`;

export const BEAM_VERT = /* glsl */ `#version 300 es
in vec2 aPosition;
in vec2 aRel;
in vec3 aBeam;
out vec2 vRel;
flat out vec3 vBeam;
uniform mat3 uProjectionMatrix;
uniform vec4 uView;
void main() {
  vRel = aRel;
  vBeam = aBeam;
  gl_Position = vec4((uProjectionMatrix * vec3(aPosition * uView.x + uView.yz, 1.0)).xy, 0.0, 1.0);
}`;

export const BEAM_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vRel;
flat in vec3 vBeam;
out vec4 frag;
void main() {
  float d = length(vRel);
  float side = 1.0 - smoothstep(vBeam.x - 0.004, vBeam.x, abs(atan(vRel.y, vRel.x)));
  float u = d / vBeam.y;
  float reach = mix(1.0, 0.5, smoothstep(0.75, 1.0, u)) * (1.0 - smoothstep(0.985, 1.0, u));
  float v = side * reach * vBeam.z;
  frag = vec4(v, v * max(0.0, 1.0 - u * 1.5), 0.0, v);
}`;

/** Keeps the brighter of the new beam and the fading memory of the old one. */
export const GHOST_FRAG = /* glsl */ `#version 300 es
precision highp float;
#define tex(s, uv) textureLod(s, uv, 0.0)
in vec2 vCss;
in vec2 vUv;
out vec4 frag;
uniform sampler2D uMask;
uniform sampler2D uGhost;
uniform float uKeep;
void main() {
  float old = tex(uGhost, vUv).r * uKeep - (uKeep < 1.0 ? 0.003 : 0.0);
  frag = vec4(max(tex(uMask, vUv).r, old));
}`;

export const PEN_VERT = /* glsl */ `#version 300 es
in vec2 aPosition;
in vec2 aLocal;
in vec3 aShape;
in vec4 aDay;
in vec4 aNight;
out vec2 vLocal;
out vec2 vCss;
flat out vec3 vShape;
out vec4 vDay;
out vec4 vNight;
uniform mat3 uProjectionMatrix;
uniform vec4 uView;
void main() {
  vLocal = aLocal;
  vShape = aShape;
  vDay = aDay;
  vNight = aNight;
  vCss = aPosition * uView.x + uView.yz;
  gl_Position = vec4((uProjectionMatrix * vec3(vCss, 1.0)).xy, 0.0, 1.0);
}`;

// Every mark is a capsule in disguise: a line, a disc, a ring or a soft glow.
export const PEN_FRAG = /* glsl */ `#version 300 es
precision highp float;
#define tex(s, uv) textureLod(s, uv, 0.0)
in vec2 vLocal;
in vec2 vCss;
flat in vec3 vShape; // half length, radius, ring half-width (negative: glow)
in vec4 vDay;
in vec4 vNight;
out vec4 frag;
${PLATE}
void main() {
  float m = max(sun(vCss), beam(vCss / uSize));
  float d = length(vec2(max(abs(vLocal.x) - vShape.x, 0.0), vLocal.y));
  float cov;
  if (vShape.z < -1.5) {
    float hp = mix(vShape.y, -vShape.z - 2.0, clamp(vLocal.x / max(vShape.x, 1e-3) * 0.5 + 0.5, 0.0, 1.0)) * uView.w;
    cov = clamp(max(hp, 0.5) - d * uView.w + 0.5, 0.0, 1.0) * min(1.0, hp / 0.5);
  } else if (vShape.z < 0.0) {
    float k = clamp(1.0 - d / vShape.y, 0.0, 1.0);
    cov = k * k;
  } else {
    float hw = vShape.z > 0.0 ? vShape.z : vShape.y;
    float e = vShape.z > 0.0 ? abs(d - vShape.y) : d;
    // Lines thinner than a pixel stay a pixel wide and lose strength instead.
    float hp = hw * uView.w;
    cov = clamp(max(hp, 0.5) - e * uView.w + 0.5, 0.0, 1.0) * min(1.0, hp / 0.5);
  }
  vec4 c = mix(vNight, vDay, smoothstep(0.42, 0.62, m));
  frag = vec4(c.rgb, 1.0) * (c.a * cov);
}`;
