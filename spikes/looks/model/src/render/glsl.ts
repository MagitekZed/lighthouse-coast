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

const HEAD = /* glsl */ `#version 300 es
precision highp float;
#define tex(s, uv) textureLod(s, uv, 0.0)
`;

const COMMON = /* glsl */ `
const vec2 WORLD = vec2(${WORLD_W}.0, ${WORLD_H}.0);
vec3 hex(int c) { return vec3(float((c >> 16) & 255), float((c >> 8) & 255), float(c & 255)) / 255.0; }
`;

// How much light falls here: the sun, a beam, or a beam's afterimage. Shared by the
// model and by everything standing on it.
const PLATE = /* glsl */ `
uniform sampler2D uMask;
uniform sampler2D uGhost;
uniform vec2 uSize;
uniform vec4 uView;   // scale, offset x, offset y, device px per world unit
uniform vec3 uSun;    // wipe front 0..1, flat amount, use flat
uniform float uLight; // beam strength

float sun(vec2 css) {
  if (uSun.z > 0.5) return uSun.y;
  float x = (css.x + (css.y - uSize.y * 0.5) * 0.22) / uSize.x;
  float front = mix(-0.42, 1.42, uSun.x);
  return smoothstep(0.0, 1.0, clamp(0.5 + (x - front) / 0.62, 0.0, 1.0));
}
float beam(vec2 uv) {
  float g = tex(uGhost, uv).r;
  return max(tex(uMask, uv).r, g * g * 0.34) * uLight;
}
`;

const HMAX = 88;

/** First bake: how tall the model stands at every point, and what it is made of there. */
export const HEIGHT_FRAG = HEAD + /* glsl */ `
in vec2 vCss;
in vec2 vUv;
out vec4 frag;
uniform sampler2D uField;
uniform sampler2D uNoise;
uniform sampler2D uType;
uniform vec4 uView;
${COMMON}
vec4 F(vec2 p) { return tex(uField, clamp(p, vec2(1.0), WORLD - 1.0) / WORLD); }
float rnd(ivec2 c, int k) { return texelFetch(uNoise, ivec2((c.x * 37 + k * 71 + 4096) & 255, (c.y * 59 + k * 23 + 4096) & 255), 0).a; }
void main() {
  vec2 w = (vCss - uView.yz) / uView.x;
  vec4 f = F(w);
  vec4 n1 = tex(uNoise, w / 420.0), n2 = tex(uNoise, w / 150.0);
  float h = 0.0, mat = 0.0;
  if (f.r - 4.0 - n2.r * 9.0 < 0.0) { h = 1.6; mat = 1.0; }
  float in_ = -f.r;
  if (in_ > 0.0) {
    h = 7.0; mat = 2.0;
    vec4 slow = tex(uNoise, w / 1300.0);
    float wob = (slow.g - 0.5) * 120.0;
    if (in_ > 34.0 + wob * 0.45) h = 11.0;
    if (in_ > 86.0 + wob) h = 15.0;
    if (in_ > 146.0 + wob * 1.3) h = 19.0;
    if (f.a + (n2.r - 0.5) * 9.0 < 0.0) { mat = 3.0; }
  }
  float r = -f.g + 0.0;
  if (r > 0.0) {
    mat = 4.0;
    float j = (tex(uNoise, w / 520.0).g - 0.5) * 34.0;
    h = 26.0;
    if (r > 7.0 + j * 0.5) h = 35.0;
    if (r > 16.0 + j) h = 44.0;
    if (r > 27.0 + j) h = 53.0;
    if (r > 39.0 + j) h = 61.0;
    if (r > 53.0 + j) h = 68.0;
  }
  // Reefs: broken stacks standing out of the water.
  if (f.b < 5.0) {
    ivec2 g = ivec2(floor(w / 12.0));
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      ivec2 c = g + ivec2(x, y);
      vec2 o = (vec2(c) + 0.5 + (vec2(rnd(c, 0), rnd(c, 1)) - 0.5) * 0.9) * 12.0;
      float fd = F(o).b;
      if (fd > -4.5) continue;
      float k = rnd(c, 2) * 3.14;
      vec2 d = mat2(cos(k), sin(k), -sin(k), cos(k)) * (w - o);
      float m = max(max(abs(d.x), abs(d.y) * 1.15), (abs(d.x) + abs(d.y)) * 0.74);
      float rad = 4.2 + 4.0 * rnd(c, 3) + smoothstep(-6.0, -24.0, fd) * 2.6;
      float top = (1.0 - m / rad) * (12.0 + 10.0 * rnd(c, 4));
      top = min(top, 5.0 + 8.0 * rnd(c, 5) + d.x * 0.45);
      if (top > h && top > 0.0) { h = top; mat = 5.0; }
    }
  }
  float t = tex(uType, vUv).b;
  if (t > 0.02) { h = mix(h, 30.0, smoothstep(0.35, 0.65, t)); mat = t > 0.5 ? 6.0 : mat; }

  // The sea bed, cut in sheets.
  float off = min(f.r, f.b + 3.0);
  vec4 a1 = F(w + vec2(34.0, 0.0)), a2 = F(w - vec2(34.0, 0.0)), a3 = F(w + vec2(0.0, 34.0)), a4 = F(w - vec2(0.0, 34.0));
  float r4 = (min(a1.r, a1.b) + min(a2.r, a2.b) + min(a3.r, a3.b) + min(a4.r, a4.b)) * 0.25;
  float bed = mix(off, r4, 0.85 * smoothstep(20.0, 60.0, off)) + (n1.r - 0.5) * 46.0 * smoothstep(4.0, 60.0, off);
  float lev = 0.0, aa = 1.0 / uView.x;
  lev += smoothstep(-aa, aa, bed - 17.0 - n2.g * 9.0);
  lev += smoothstep(-aa, aa, bed - 46.0 - n2.r * 8.0);
  lev += smoothstep(-aa, aa, bed - 84.0);
  lev += smoothstep(-aa, aa, bed - 132.0);
  frag = vec4(h / ${HMAX}.0, mat / 8.0, lev * 0.25, 1.0);
}`;

/** Second bake: the model seen from just above and lit from the north-west. */
const surface = (pass: 'A' | 'B'): string => HEAD + /* glsl */ `
in vec2 vCss;
in vec2 vUv;
out vec4 frag;
uniform sampler2D uHeight;
uniform sampler2D uNoise;
uniform vec2 uSize;
uniform vec4 uView;
${COMMON}
float H(vec2 p) { return tex(uHeight, (p * uView.x + uView.yz) / uSize).r * ${HMAX}.0; }
float material(vec2 p) {
  ivec2 s = textureSize(uHeight, 0);
  return floor(texelFetch(uHeight, clamp(ivec2((p * uView.x + uView.yz) / uSize * vec2(s)), ivec2(0), s - 1), 0).g * 8.0 + 0.5);
}
void main() {
  vec2 p = (vCss - uView.yz) / uView.x;
  vec2 q = p;
  float h = 0.0, side = 0.0;
  for (int i = 0; i < 185; i++) {
    float z = 74.0 - float(i) * 0.4;
    vec2 c = p + vec2(0.0, z);
    float t = H(c);
    if (t >= z - 0.2 && t > 0.8) {
      h = z; q = c; side = smoothstep(1.0, 2.2, max(t, H(c - vec2(0.0, 1.2))) - z);
      break;
    }
  }
  float mat = material(q - vec2(0.0, side > 0.5 ? 1.6 : 0.0));
  if (h < 0.5) mat = 0.0;
  if (material(q) == 5.0) { mat = 5.0; side = 0.0; }
  bool water = mat < 0.5;

  // Sun: march back toward it over the model.
  float shade = 0.0;
  for (int i = 1; i <= 56; i++) {
    float t = float(i) * 1.5;
    float over = H(q + vec2(-0.80, -0.60) * t) - (h + 0.8 + t * 0.74);
    shade = max(shade, smoothstep(0.0, 1.5 + t * 0.10, over));
  }
  float ao = 0.0;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.5236 + 0.2;
    vec2 d = vec2(cos(a), sin(a));
    ao += clamp((H(q + d * 4.0) - h) / 9.0, 0.0, 1.0) * 0.55 + clamp((H(q + d * 11.0) - h) / 22.0, 0.0, 1.0) * 0.6;
  }
  ao = 1.0 - clamp(ao / 12.0, 0.0, 0.72);

  vec4 big = tex(uNoise, q / 420.0), mid = tex(uNoise, q / 130.0), fine = tex(uNoise, q / 46.0);
  float grain = tex(uNoise, vec2(q.x / 200.0, q.y / 17.0)).g;
  float speck = tex(uNoise, vCss * uView.w / uView.x / 128.0).a;
  vec3 c = vec3(0.0);
  float lift = 0.0, own = 0.0, depth = 0.0;
  if (water) {
    vec2 u = (p * uView.x + uView.yz) / uSize;
    depth = tex(uHeight, u).b;
    float cut = 0.0;
    for (int i = 1; i <= 9; i++) {
      float t = float(i) * 1.7;
      float up = tex(uHeight, ((p - vec2(0.8, 0.6) * t) * uView.x + uView.yz) / uSize).b;
      cut += clamp((depth - up) * 4.0, 0.0, 1.5) * (1.0 - float(i) / 11.0);
    }
    shade = 1.0 - (1.0 - shade * 0.62) * (1.0 - clamp(cut * 0.105, 0.0, 0.52));
  } else if (mat < 1.5) {
    c = mix(hex(0xE9D3A0), hex(0xD9BC85), mid.b) * (0.95 + 0.1 * speck);
  } else if (mat < 3.5) {
    // Sheets of painted card, greener as they climb.
    vec3 low = hex(0xE3C077), mids = hex(0xCDB763), high = hex(0xADA954), crown = hex(0x929B4C);
    float t = h + side * 0.0;
    c = t > 17.0 ? crown : t > 13.0 ? high : t > 9.0 ? mids : low;
    c *= 0.90 + 0.20 * big.b + 0.09 * (fine.r - 0.5);
    c = mix(c, hex(0x8C9A46), smoothstep(0.56, 0.80, mid.r) * 0.45);
    if (mat > 2.5) {
      c = mix(hex(0x9DB04F), hex(0x7F9A45), smoothstep(0.35, 0.65, big.r));
      float row = 0.5 + 0.5 * sin((q.x * 0.35 + q.y * 0.94) * 0.62 + big.g * 9.0);
      c *= 0.93 + 0.11 * row + 0.08 * (fine.g - 0.5);
      float fl = tex(uNoise, q / 34.0 * vec2(1.0, 1.0)).a;
      c = mix(c, hex(0xF3DE7A), step(0.965, fl) * 0.8);
    }
    c *= 0.965 + 0.07 * speck;
  } else if (mat < 4.5) {
    float t = clamp((h - 20.0) / 50.0, 0.0, 1.0);
    c = mix(hex(0xA9693C), hex(0xE9C48B), t);
    c *= 0.86 + 0.28 * grain;
    c *= 0.97 + 0.06 * speck;
  } else if (mat < 5.5) {
    c = mix(hex(0x6B6660), hex(0xBDB29F), clamp(h / 15.0, 0.0, 1.0)) * (0.8 + 0.4 * fine.b);
  } else {
    c = hex(0xFFF3D8) * (0.97 + 0.06 * grain);
    own = 1.0;
  }
  float sunlit = 1.0 - shade;
  // Raised ground just below a ridge is drawn over the ridge's own dark foot: light it from where it really lies.
  if (!water && mat < 3.5 && H(p) > 22.0) lift = h + 2.0;
  if (!water) {
    if (mat < 4.5 || mat > 5.5) {
    float edgeN = smoothstep(1.5, 4.0, h - H(q + vec2(-1.5, -1.5)));
    float edgeS = smoothstep(1.5, 4.0, h - H(q + vec2(0.0, 1.8)));
    if (side > 0.0) {
      // A cut edge: the plies show.
      vec3 ply = mat > 5.5 ? hex(0xC8432B) : mat > 4.5 ? c * 0.8 : mat > 3.5 ? c * vec3(0.80, 0.70, 0.62) : hex(0xD9AC72);
      float lam = mat > 4.5 ? 1.0 : 0.84 + 0.22 * smoothstep(0.25, 0.75, abs(fract(h / 3.4) - 0.5) * 2.0);
      c = mix(c, ply * lam, side);
      sunlit = mix(sunlit, (mat < 3.5 ? 0.62 : 0.42) * (0.65 + 0.35 * sunlit), side);
      own = mat > 5.5 ? 0.45 : 0.0;
      if (mat > 3.5 && mat < 4.5) lift = h + 5.0;
    } else {
      c = mix(c, min(c * 1.28 + 0.06, vec3(1.0)), max(edgeN * 0.55, edgeS * 0.75) * (mat < 1.5 ? 0.2 : 1.0));
    }
    }
    // Rock and faceted stone turn their faces to the light.
    if (mat > 4.5 && mat < 5.5) {
      float gx = H(q + vec2(1.4, 0.0)) - H(q - vec2(1.4, 0.0)), gy = H(q + vec2(0.0, 1.4)) - H(q - vec2(0.0, 1.4));
      sunlit *= clamp(0.62 + 0.10 * (gx * 0.8 + gy * 0.6), 0.12, 1.25);
    }
  }
  ${pass === 'A' ? 'frag = vec4(c, water ? 1.0 : 0.0);' : 'frag = vec4(sunlit * 0.8, water ? depth : lift / 88.0, ao, own);'}
}`;
export const SURFACE_A = surface('A');
export const SURFACE_B = surface('B');

export const CHART_FRAG = HEAD + /* glsl */ `
in vec2 vCss;
in vec2 vUv;
out vec4 frag;
uniform sampler2D uField;  // signed distances: land, ridge, reef, meadow
uniform sampler2D uNoise;
uniform sampler2D uWaves;  // slope xy, height, swell
uniform sampler2D uPaint;  // colour, water
uniform sampler2D uForm;   // sunlight, depth or lift, occlusion, stands out by itself
uniform sampler2D uType;   // r: lettering, g: halo around it
uniform vec4 uTide;        // direction xy, speed, distance drifted
uniform vec2 uAir;         // time, fog
${PLATE}
${COMMON}

void main() {
  vec2 w = (vCss - uView.yz) / uView.x;
  float pxw = 1.0 / uView.w;
  vec2 inside = clamp(w, vec2(0.0), WORLD);
  float outside = length(w - inside);
  vec4 paint = tex(uPaint, vUv), form = tex(uForm, vUv);
  vec4 f = tex(uField, clamp(w, vec2(1.0), WORLD - 1.0) / WORLD);
  float water = paint.a, time = uAir.x;
  float day = sun(vCss);
  // The face of a ridge is lit by what reaches its foot.
  float lift = (1.0 - water) * form.g * 88.0;
  float lit = beam(vUv + vec2(0.0, lift * uView.x / uSize.y));
  float near = tex(uMask, vUv).g;
  float dusk = 4.0 * day * (1.0 - day);

  vec4 nz = tex(uNoise, w / 512.0);
  vec4 nf = tex(uNoise, w / 150.0);
  vec3 sunCol = mix(vec3(1.0, 0.965, 0.88), vec3(1.25, 0.70, 0.38), dusk);
  vec3 skyCol = mix(vec3(0.49, 0.55, 0.61), vec3(0.42, 0.30, 0.42), dusk);
  vec3 warm = vec3(1.36, 1.14, 0.80);
  float cloud = mix(1.0, 0.80 + 0.20 * smoothstep(0.38, 0.62, tex(uNoise, (w - vec2(time * 7.0, time * 2.6)) / 1500.0).r), day);

  vec3 col;
  if (water > 0.5) {
    // ── Water ──
    vec2 flow = uTide.xy * uTide.w;
    vec2 a = mat2(0.86, -0.50, 0.50, 0.86) * w, b1 = mat2(0.99, -0.10, 0.10, 0.99) * w;
    vec4 w1 = tex(uWaves, (a * vec2(0.75, 1.2) - flow * 0.55 + vec2(time * 2.0, time * 7.0)) / 400.0);
    vec4 w2 = tex(uWaves, (b1 * vec2(0.8, 1.15) - flow.yx * 0.4 + vec2(-time * 2.0, time * 5.4)) / 290.0);
    vec4 w3 = tex(uWaves, (a.yx * vec2(1.2, 0.7) - flow * 0.8 + vec2(time * 3.0, -time * 3.0)) / 170.0);
    vec2 n = w1.rg + w2.rg * 0.7 + w3.rg * 0.25 - 0.975;
    float ht = w1.b * 0.45 + w2.b * 0.3 + w3.b * 0.25;
    float depth = form.g;
    // The bed swims a little under the ripples.
    depth = mix(depth, tex(uForm, vUv + n * 0.0035).g, 0.6);
    vec3 dCol = mix(hex(0x93D3BC), hex(0x4FAEB0), smoothstep(0.0, 0.25, depth));
    dCol = mix(dCol, hex(0x318C9C), smoothstep(0.25, 0.5, depth));
    dCol = mix(dCol, hex(0x20718A), smoothstep(0.5, 0.75, depth));
    dCol = mix(dCol, hex(0x175E7B), smoothstep(0.75, 1.0, depth));
    vec3 nCol = mix(hex(0x14323F), hex(0x0C2130), smoothstep(0.0, 0.25, depth));
    nCol = mix(nCol, hex(0x081826), smoothstep(0.25, 0.5, depth));
    nCol = mix(nCol, hex(0x06111D), smoothstep(0.5, 0.75, depth));
    nCol = mix(nCol, hex(0x040C16), smoothstep(0.75, 1.0, depth));
    float relief = dot(n, vec2(-0.75, -0.62));
    float patch_ = smoothstep(0.30, 0.72, tex(uNoise, w / vec2(620.0, 330.0) + vec2(time * 0.004, 0.0)).g);
    float sunl = form.r / 0.8;
    dCol *= (0.66 + 0.34 * sunl) * cloud * (1.0 + relief * (0.07 + 0.20 * patch_));
    float gl = smoothstep(0.58, 0.74, ht + relief * 0.12);
    dCol += vec3(1.0, 0.96, 0.84) * gl * (0.05 + 0.40 * patch_ * patch_) * sunl * cloud;
    dCol = mix(dCol, dCol * vec3(1.35, 0.72, 0.62) + vec3(0.16, 0.05, 0.0) * gl, dusk);
    nCol *= (0.75 + 0.25 * sunl) * (1.0 + relief * 0.34);
    // One path of moonlight down the middle of the model.
    float path = exp(-pow((w.x - 980.0 - (w.y - 500.0) * -0.35) / 330.0, 2.0));
    nCol += hex(0x7FA8D0) * gl * (0.03 + 0.26 * path) * (0.25 + 0.75 * patch_);
    // Inside a beam: the colour of day, burning.
    vec3 lCol = mix(hex(0xEFF0CF), hex(0xB4DCCB), smoothstep(0.0, 0.45, depth));
    lCol = mix(lCol, hex(0x7DBBBD), smoothstep(0.45, 1.0, depth));
    lCol *= vec3(1.14, 1.03, 0.80) * (0.74 + 0.26 * sunl) * (0.94 + relief * 0.26) * (0.80 + 0.42 * near);
    lCol += vec3(1.0, 0.90, 0.62) * smoothstep(0.55, 0.72, ht + relief * 0.12) * (0.30 + 0.55 * near);
    col = mix(nCol, lCol, lit);
    col = mix(col, dCol, day);

    // ── Foam at the shore and round every reef ──
    float shore = min(f.r - 4.0 - nf.r * 9.0, f.b);
    float lap = sin(time * 0.9 + nz.g * 40.0) * 0.5 + 0.5;
    float brk = tex(uNoise, w / 40.0 + vec2(time * 0.012, 0.0)).b;
    float foam = 1.0 - smoothstep(1.4 + lap * 2.6, 2.6 + lap * 4.2, shore + (brk - 0.5) * 5.0);
    float second = 1.0 - smoothstep(0.5, 1.9, abs(shore - 8.0 - lap * 5.0 - (brk - 0.5) * 9.0));
    foam = max(foam, second * smoothstep(0.40, 0.62, brk) * 0.75);
    float swash = (1.0 - smoothstep(0.0, 17.0, f.b)) * smoothstep(0.42, 0.74, brk * 0.6 + ht * 0.45);
    foam = clamp(max(foam, swash), 0.0, 1.0);
    vec3 fCol = mix(mix(hex(0x3F6379), vec3(1.25, 1.12, 0.84), lit), mix(vec3(0.97, 0.99, 0.96), vec3(1.0, 0.78, 0.62), dusk) * (0.62 + 0.38 * sunl), day);
    col = mix(col, fCol, foam * mix(0.62, 0.92, max(day, lit)));

    // ── The tide, combed into the surface ──
    vec2 along = uTide.xy, across = vec2(-along.y, along.x);
    vec2 g = vec2(dot(w, along) - uTide.w, dot(w, across)) / vec2(170.0, 74.0);
    g.x += 0.5 * mod(floor(g.y), 2.0);
    vec2 id = floor(g);
    vec4 h = texelFetch(uNoise, ivec2(int(id.x) * 37 & 255, int(id.y) * 17 & 255), 0);
    vec2 local = (g - id - 0.5) * vec2(170.0, 74.0) - vec2(h.a - 0.5, h.g - 0.5) * vec2(80.0, 60.0);
    vec2 centre = w - along * local.x - across * local.y;
    vec4 ground = tex(uField, clamp(centre, vec2(1.0), WORLD - 1.0) / WORLD);
    local.y += sin(local.x * 0.09 + h.a * 6.0) * 1.6;
    float len = clamp(uTide.z * 2.2, 8.0, 52.0);
    float body = smoothstep(-len, len, local.x) * step(abs(local.x), len);
    float streak = clamp((0.25 + 1.15 * body - abs(local.y)) / pxw + 0.5, 0.0, 1.0) * body;
    vec2 b = local - vec2(len, 0.0);
    float t = clamp(-b.x * 0.80 + abs(b.y) * 0.60, 0.0, 8.0);
    float barb = length(vec2(b.x + t * 0.80, abs(b.y) - t * 0.60));
    streak = max(streak, clamp((0.95 - barb) / pxw + 0.5, 0.0, 1.0));
    streak *= smoothstep(12.0, 28.0, min(ground.r, ground.b)) * step(0.01, uTide.z);
    col = mix(col, mix(mix(hex(0x54809A), vec3(1.2, 1.05, 0.75), lit), vec3(0.93, 0.99, 0.97), day), streak * mix(0.36, 0.42, day));
  } else {
    // ── Card, wood and stone ──
    vec3 c = paint.rgb;
    float sunl = form.r / 0.8, ao = form.b, own = form.a;
    vec3 dCol = c * (skyCol * ao * 1.05 + sunCol * sunl * 0.67 * cloud);
    vec3 grey = mix(c, vec3(dot(c, vec3(0.35, 0.5, 0.15))), 0.72);
    vec3 nCol = grey * (vec3(0.042, 0.070, 0.128) * ao + vec3(0.052, 0.082, 0.142) * sunl);
    nCol += own * c * mix(vec3(0.34, 0.40, 0.52), vec3(0.86, 0.80, 0.68), smoothstep(520.0, 60.0, w.y)) * (0.45 + 0.55 * ao) * (0.8 + 0.25 * sunl);
    vec3 lCol = mix(c, vec3(dot(c, vec3(0.34, 0.46, 0.20))), 0.24) * warm * (0.42 + 0.36 * ao + 0.26 * sunl) * (0.74 + 0.5 * near);
    col = mix(nCol, lCol, lit);
    col = mix(col, dCol, day);
  }

  // ── Fog: wool laid over the model ──
  if (uAir.y > 0.004) {
    vec2 fp = w + vec2(time * 9.0, time * 2.6);
    float bank = tex(uNoise, fp / 900.0).r * 0.55 + tex(uNoise, (fp + vec2(200.0, time * 4.0)) / 390.0).g * 0.32 + tex(uNoise, (fp - vec2(0.0, time * 6.0)) / 150.0).b * 0.13;
    float dens = smoothstep(0.32, 0.66, bank) * uAir.y;
    float puff = tex(uNoise, (fp + 4.0) / 390.0).g - tex(uNoise, (fp - 4.0) / 390.0).g;
    vec3 fog = mix(mix(hex(0x3B5468) + puff * 0.35, vec3(1.2, 1.03, 0.78), lit * 0.8), hex(0xE9EEEA) + puff * 0.8, day);
    col = mix(col, fog, dens * mix(mix(0.72, 0.40, lit), 0.72, day));
  }

  // ── Names ──
  vec2 type = tex(uType, vUv).rg;
  float m = max(day, smoothstep(0.35, 0.6, lit));
  vec3 inkD = water > 0.5 ? mix(hex(0x0E2630), vec3(1.0), smoothstep(0.3, 0.7, day)) : hex(0x2E1C0C);
  vec3 inkN = water > 0.5 ? hex(0xA3C6D8) : hex(0xB4C7D2);
  col = mix(col, water > 0.5 ? hex(0x0F4A60) : col * 1.16, min(1.0, type.g * mix(0.0, water > 0.5 ? 0.95 : 0.42, day)) * 0.85);
  col = mix(col, mix(inkN, inkD, m), type.r * mix(1.0, 0.98, m));

  // ── The case the model stands in ──
  float d = min(min(w.x, WORLD.x - w.x), min(w.y, WORLD.y - w.y));
  float lightAll = mix(0.17, 1.0, day);
  if (d < 90.0 && d > 0.0) {
    float nw = min(w.x, w.y);
    float sh = 1.0 - smoothstep(9.0, 46.0, nw);
    float se = 1.0 - smoothstep(9.0, 20.0, min(WORLD.x - w.x, WORLD.y - w.y));
    col *= 1.0 - 0.55 * sh * sh - 0.25 * se;
  }
  if (d < 11.0) {
    vec2 gu = (min(w.x, WORLD.x - w.x) < min(w.y, WORLD.y - w.y)) ? w.yx : w;
    float gr = tex(uNoise, vec2(gu.x / 260.0, gu.y / 9.0)).r;
    vec3 wood = mix(hex(0x3E2212), hex(0x7A4A28), gr);
    float bevel = smoothstep(0.0, 2.0, d) * (1.0 - smoothstep(9.0, 11.0, d));
    wood *= 0.55 + 0.6 * bevel;
    float brass = 1.0 - smoothstep(0.7, 1.5, abs(d - 8.6));
    float shine = 0.55 + 0.45 * sin((w.x + w.y) * 0.012);
    wood = mix(wood, hex(0xD9A64E) * (0.65 + 0.6 * shine), brass);
    col = wood * mix(vec3(0.24, 0.27, 0.36), vec3(1.0), day);
  }
  if (outside > 0.0) {
    float gr = tex(uNoise, vec2(w.x / 520.0, w.y / 21.0)).r * 0.7 + tex(uNoise, vec2(w.x / 200.0, w.y / 7.0)).g * 0.3;
    col = mix(hex(0x24140B), hex(0x4B2E1B), gr) * (0.35 + 0.65 * smoothstep(0.0, 60.0, outside));
    col *= mix(vec3(0.24, 0.27, 0.36), vec3(1.0), day);
  }
  vec2 vig = vUv - 0.5;
  col *= 1.0 - dot(vig, vig) * mix(0.72 * (1.0 - lit), 0.30, day);
  frag = vec4(col, 1.0);
}`;

/** Light in the air: laid over everything, so ships and towers stand inside the beam. */
export const AIR_FRAG = HEAD + /* glsl */ `
in vec2 vCss;
in vec2 vUv;
out vec4 frag;
uniform sampler2D uBloom;
${PLATE}
void main() {
  float dark = 1.0 - sun(vCss);
  float haze = tex(uMask, vUv).a * uLight;
  float bloom = tex(uBloom, vUv).r * uLight;
  vec3 c = vec3(1.0, 0.82, 0.54) * haze * 0.52 + vec3(1.0, 0.62, 0.28) * bloom * 0.13;
  frag = vec4(c * dark, 0.0);
}`;

export const BLOOM_FRAG = HEAD + /* glsl */ `
in vec2 vCss;
in vec2 vUv;
out vec4 frag;
uniform sampler2D uMask;
uniform vec2 uSize;
void main() {
  float s = 0.0, k = 0.0;
  for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
    float g = exp(-float(x * x + y * y) * 0.16);
    vec4 m = tex(uMask, vUv + vec2(float(x), float(y)) * 13.0 / uSize);
    s += (m.r * 0.55 + m.a) * g;
    k += g;
  }
  frag = vec4(s / k);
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

export const BEAM_FRAG = HEAD + /* glsl */ `
in vec2 vRel;
flat in vec3 vBeam;
out vec4 frag;
uniform vec2 uAir;
void main() {
  float d = length(vRel);
  float a = atan(vRel.y, vRel.x);
  float side = 1.0 - smoothstep(vBeam.x - 0.03, vBeam.x, abs(a));
  float u = d / vBeam.y;
  float reach = mix(1.0, 0.55, smoothstep(0.70, 1.0, u)) * (1.0 - smoothstep(0.985, 1.0, u));
  float near = exp(-u * 2.6);
  // Shafts in the haze, turning with the lens.
  float shaft = 0.80 + 0.12 * sin(a * 71.0 + uAir.x * 0.6) + 0.10 * sin(a * 133.0 - uAir.x * 0.9);
  float core = 0.65 + 0.5 * exp(-pow(a / (vBeam.x * 0.5), 2.0));
  float haze = side * reach * (0.10 + 0.95 * exp(-u * 4.6)) * shaft * core;
  frag = vec4(side * reach, side * near, 0.0, haze) * vBeam.z;
}`;

/** Keeps the brighter of the new beam and the fading memory of the old one. */
export const GHOST_FRAG = HEAD + /* glsl */ `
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

// Every mark is a capsule in disguise: a line, a disc, a ring, a blur or a light.
export const PEN_FRAG = HEAD + /* glsl */ `
in vec2 vLocal;
in vec2 vCss;
flat in vec3 vShape; // half length, radius, ring half-width (-1: blur, -2: light)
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
    cov = vShape.z < -1.5 ? k * k * k : k * k * (3.0 - 2.0 * k);
  } else {
    float hw = vShape.z > 0.0 ? vShape.z : vShape.y;
    float e = vShape.z > 0.0 ? abs(d - vShape.y) : d;
    // Lines thinner than a pixel stay a pixel wide and lose strength instead.
    float hp = hw * uView.w;
    cov = clamp(max(hp, 0.5) - e * uView.w + 0.5, 0.0, 1.0) * min(1.0, hp / 0.5);
  }
  vec4 c = mix(vNight, vDay, smoothstep(0.12, 0.62, m));
  frag = vec4(c.rgb, vShape.z < -1.5 ? 0.0 : 1.0) * (c.a * cov);
}`;
