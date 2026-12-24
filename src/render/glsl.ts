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

float halftone(vec2 css, float cell) {
  vec2 r = mat2(0.7071, -0.7071, 0.7071, 0.7071) * css * (6.28318 / cell);
  return 0.5 + 0.25 * (cos(r.x) + cos(r.y));
}
float sun(vec2 css) {
  if (uSun.z > 0.5) return uSun.y;
  float x = (css.x + (css.y - uSize.y * 0.5) * 0.16) / uSize.x;
  float front = mix(-0.32, 1.32, uSun.x);
  float e = clamp(0.5 + (x - front) / 0.36, 0.0, 1.0);
  float aa = 0.10;
  return smoothstep(-aa, aa, e * (1.0 + 2.0 * aa) - aa - halftone(css, 8.0));
}
float beam(vec2 uv) {
  float g = tex(uGhost, uv).r;
  return max(tex(uMask, uv).r, g * 0.46) * uLight;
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

  // ── Water ──
  float off = min(land, reef + 3.0);
  // Averaged a little, or the middle of every channel would show as a crease.
  vec3 n1 = field3(at + vec2(34.0, 0.0)), n2 = field3(at - vec2(34.0, 0.0));
  vec3 n3 = field3(at + vec2(0.0, 34.0)), n4 = field3(at - vec2(0.0, 34.0));
  float round4 = (min(n1.r, n1.b) + min(n2.r, n2.b) + min(n3.r, n3.b) + min(n4.r, n4.b)) * 0.25;
  float bed = mix(off, round4, 0.85 * smoothstep(20.0, 60.0, off)) + (nz.r - 0.5) * 46.0 * smoothstep(4.0, 60.0, off);
  float c1 = bed - 17.0 - nf.g * 9.0, c2 = bed - 62.0, c3 = bed - 128.0;
  float a1 = over(c1), a2 = over(c2), a3 = over(c3);
  vec3 dWater = mix(mix(hex(0xB4D7DF), hex(0xD2E6E8), a1), hex(0xE1EDEC), a2);
  dWater = mix(dWater, hex(0xEAF1EF), a3);
  vec3 nWater = mix(mix(hex(0x1D4A54), hex(0x173E4A), a1), hex(0x143945), a2);
  nWater = mix(nWater, hex(0x123440), a3);
  float contour = max(line(c1, 0.5), max(line(c2, 0.5) * 0.8, line(c3, 0.5) * 0.55));

  // ── Shore ──
  float shore = min(land - 3.0 - nf.r * 11.0, reef);
  float dry = 1.0 - over(shore);
  float shoreLine = line(shore, 0.45) * over(land);
  float speck = smoothstep(0.62, 0.72, tex(uNoise, w / 34.0).b);
  vec3 dShore = mix(hex(0xA7BF93), hex(0x8FA97E), speck * 0.55);
  vec3 nShore = mix(hex(0x23493F), hex(0x2D594C), speck * 0.6);

  // ── Land ──
  float isLand = 1.0 - over(land);
  float inset = 1.0 - smoothstep(0.0, 15.0, -land);
  float inset2 = 1.0 - over(-land - 6.0 - nf.g * 3.0);
  vec3 dLand = hex(0xE6CC84) * (0.99 + 0.05 * (nz.g - 0.5) + 0.05 * (nf.b - 0.5));
  dLand = mix(dLand, hex(0xC9A658), inset * 0.32 + inset2 * 0.2);
  vec3 nLand = mix(hex(0x0B1E29), hex(0x12303B), inset * 0.55 + inset2 * 0.2);
  float rise = -land + (nz.b - 0.5) * 60.0;
  float relief = max(line(rise - 62.0, 0.4), max(line(rise - 118.0, 0.4), line(rise - 182.0, 0.4)));
  dLand = mix(dLand, hex(0x8C7B5A), relief * 0.34);
  nLand = mix(nLand, hex(0x2A515C), relief * 0.4);
  float field = 1.0 - over(meadow + (nf.r - 0.5) * 9.0);
  vec2 tuftP = w / 9.0; tuftP.x += 0.5 * mod(floor(tuftP.y), 2.0);
  vec2 tc = fract(tuftP) - 0.5;
  float tuft = (1.0 - smoothstep(0.10, 0.10 + 1.4 * pxw / 9.0, length(tc))) * field;
  dLand = mix(dLand, hex(0xD3CC7C), field * 0.62);
  dLand = mix(dLand, hex(0x8E9A4B), tuft * 0.5);
  nLand = mix(nLand, hex(0x14352F), field * 0.6);
  nLand = mix(nLand, hex(0x2C5A4C), tuft * 0.45);
  float high = 1.0 - over(ridge);
  float crown = smoothstep(0.0, 34.0, -ridge);
  dLand = mix(dLand, mix(hex(0xD1AE5C), hex(0xBE974A), crown), high);
  nLand = mix(nLand, mix(hex(0x102834), hex(0x173845), crown), high);

  vec3 dCol = mix(mix(dWater, dShore, dry), dLand, isLand);
  vec3 nCol = mix(mix(nWater, nShore, dry), nLand, isLand);
  float sea = (1.0 - isLand) * (1.0 - dry);

  // ── The tide, printed as drifting strokes ──
  vec2 along = uTide.xy, across = vec2(-along.y, along.x);
  vec2 g = vec2(dot(w, along) - uTide.w, dot(w, across)) / vec2(112.0, 62.0);
  g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 id = floor(g);
  vec4 h = tex(uNoise, (id * vec2(37.0, 17.0) + 0.5) / 256.0);
  vec2 local = (g - id - 0.5) * vec2(112.0, 62.0) - (h.rg - 0.5) * vec2(40.0, 32.0);
  vec2 centre = w - along * local.x - across * local.y;
  vec3 ground = field3(centre);
  float len = clamp(uTide.z * 1.5, 5.0, 38.0);
  float shaft = length(vec2(max(abs(local.x) - len, 0.0), local.y));
  vec2 b = local - vec2(len, 0.0);
  float t = clamp(-b.x * 0.76 + abs(b.y) * 0.65, 0.0, 7.0);
  float barb = length(vec2(b.x + t * 0.76, abs(b.y) - t * 0.65));
  float tick = clamp((0.42 + uTide.z * 0.017 - min(shaft, barb)) / pxw + 0.5, 0.0, 1.0);
  tick *= smoothstep(10.0, 26.0, min(ground.r, ground.b)) * step(0.01, uTide.z) * sea;
  // A stroke wears thin toward its tail, so it reads as moving even in a still.
  tick *= 0.35 + 0.65 * smoothstep(-len, len, local.x);

  // ── Moonless shimmer: engraved ripples, only where there is light to catch ──
  float rip = sin(w.y * 0.62 + nz.b * 26.0 + sin(w.x * 0.031 + uAir.x * 0.7) * 1.6 + uAir.x * 0.5);
  float glint = smoothstep(0.90, 0.99, rip) * smoothstep(0.52, 0.70, tex(uNoise, w / vec2(230.0, 90.0) + vec2(uAir.x * 0.006, 0.0)).g);
  glint *= sea * smoothstep(0.3, 0.9, lit) * (1.0 - day);

  // ── Ink ──
  vec2 type = tex(uType, vUv).rg;
  float clearing = 1.0 - type.g * 0.85;
  float coast = line(land, 1.25);
  dCol = mix(dCol, hex(0x6E9AA6), contour * sea * 0.75 * clearing);
  nCol = mix(nCol, hex(0x3A6B76), contour * sea * 0.62 * clearing);
  dCol = mix(dCol, hex(0x5F7D5C), shoreLine * 0.8);
  nCol = mix(nCol, hex(0x4F8478), shoreLine * 0.6);
  dCol = mix(dCol, hex(0x4C8091), tick * 0.7 * clearing);
  nCol = mix(nCol, hex(0x6F9CA0), tick * 0.55 * clearing);
  dCol = mix(dCol, hex(0x1D2B36), max(coast, type.r * 0.86));
  nCol = mix(nCol, hex(0x86B2B4), max(coast * 0.85, type.r * 0.92));

  // ── One plate over the other ──
  vec3 warm = mix(vec3(1.0), vec3(1.0, 0.953, 0.812), lit * (1.0 - day) * (1.0 - 0.75 * isLand));
  vec3 dayPlate = dCol * warm + glint * 0.10;
  vec3 col = mix(nCol, dayPlate, m);
  // Lines flip from pale to dark at half strength instead of greying out together.
  float marks = max(coast, type.r);
  col = mix(col, mix(nCol, dayPlate, pen), marks);

  // ── Fog: a halftone screen laid over both plates ──
  if (uAir.y > 0.004) {
    vec2 fp = w + vec2(uAir.x * 5.0, uAir.x * 1.6);
    float bank = tex(uNoise, fp / 900.0).r * 0.65 + tex(uNoise, (fp + 200.0) / 390.0).g * 0.35;
    float dens = smoothstep(0.34, 0.72, bank) * uAir.y * (1.0 - 0.72 * lit * (1.0 - day));
    vec2 fr = mat2(0.866, -0.5, 0.5, 0.866) * fp / 9.0;
    float dotR = length(fract(fr) - 0.5) * 9.0;
    float rad = sqrt(dens) * 4.3;
    float dots = clamp((rad - dotR) / pxw + 0.5, 0.0, 1.0) * step(0.02, dens);
    vec3 fog = mix(hex(0x6C9298), mix(hex(0xFBFBF4), hex(0xC3D2D3), day), m);
    col = mix(col, fog, dots * mix(0.33, 0.55, day) + dens * 0.12);
  }

  // ── Margin and paper ──
  float margin = smoothstep(0.0, 26.0, outside);
  col = mix(col, mix(hex(0x0F2C37), hex(0xEFEADB), m), margin * 0.42);
  vec2 vig = vUv - 0.5;
  col *= 1.0 - dot(vig, vig) * mix(0.22, 0.09, m);
  col *= 1.0 + grain * mix(0.055, 0.035, m);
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
  float side = 1.0 - smoothstep(vBeam.x - 0.035, vBeam.x, abs(atan(vRel.y, vRel.x)));
  float u = d / vBeam.y;
  float reach = mix(1.0, 0.5, smoothstep(0.75, 1.0, u)) * (1.0 - smoothstep(0.985, 1.0, u));
  frag = vec4(side * reach * vBeam.z);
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
  if (vShape.z < 0.0) {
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
