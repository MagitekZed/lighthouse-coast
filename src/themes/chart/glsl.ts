import { WORLD_H, WORLD_W } from '../../game/tuning';
import { BOLD, CALM, HEAD, penFrag, PLATE, SMALL, TIDE } from '../../render/glsl';

// How much of the night plate has been taken away at this pixel: by a beam, by its
// afterimage, or by the sun. Shared by the chart and by every symbol on it.
const SUN = /* glsl */ `${PLATE}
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

export const CHART_FRAG = /* glsl */ `${HEAD}
in vec2 vCss;
in vec2 vUv;
out vec4 frag;
uniform sampler2D uField;  // signed distances: land, ridge, reef, and last meadow on land, the edge of the shallows at sea
uniform sampler2D uNoise;
uniform sampler2D uType;   // r: lettering, g: clearing around it, b: names
uniform vec2 uAir;         // time, fog
${SUN}${TIDE}${CALM}
const vec2 WORLD = vec2(${WORLD_W}.0, ${WORLD_H}.0);
vec4 field4(vec2 p) { return tex(uField, clamp(p, vec2(1.0), WORLD - 1.0) / WORLD); }

/** What flat water makes of the tint under it, by day. */
const vec3 STILL = vec3(0.84, 0.84, 0.94), STILL_SMALL = vec3(0.71, 0.73, 0.91);

float pxw;
float slope(float d) { return max(length(vec2(dFdx(d), dFdy(d))), pxw * 0.5); }
/** Coverage of a line of half-width hw (world units) centred where d is zero. */
float line(float d, float hw) {
  float hp = hw / pxw;
  return clamp(max(hp, 0.5) - abs(d) / slope(d) + 0.5, 0.0, 1.0) * min(1.0, hp / 0.5);
}
float over(float d) { return clamp(d / slope(d) + 0.5, 0.0, 1.0); }
/** To the edge of the shallows. The last channel is the meadow's up to the shore, so there it is made up. */
float shoalOf(vec4 f) { return f.r < 3.0 ? f.r - uShelf : f.a; }
/** Sand: grains strewn at random, one to a cell, in as many cells as there is sand for. */
float grains(vec2 w, float cell, float sand) {
  vec2 q = w / cell, id = floor(q);
  vec4 h = tex(uNoise, (id * vec2(61.0, 23.0) + 0.5) / 256.0);
  vec4 k = tex(uNoise, (id.yx * vec2(47.0, 91.0) + 7.5) / 256.0);
  float d = length(q - id - 0.25 - 0.5 * vec2(h.a, k.a)) * cell;
  return clamp((0.75 - d) / pxw + 0.5, 0.0, 1.0) * step(tex(uNoise, (id * vec2(13.0, 57.0) + 3.5) / 256.0).a, sand);
}

void main() {
  vec2 w = (vCss - uView.yz) / uView.x;
  pxw = 1.0 / uView.w;
  vec2 inside = clamp(w, vec2(0.0), WORLD);
  float outside = length(w - inside);
  // Beyond the neat line the coast wanders on, so a wide window never shows a bar.
  vec2 at = inside + (tex(uNoise, w / 420.0).rg - 0.5) * min(outside, 60.0) * 0.75;
  vec4 f = field4(at);
  // But only the land does. The shallows and the rocks end soon after the line, or they would run on down the page.
  float land = f.r, ridge = f.g, reef = f.b + outside * 2.0, meadow = f.a;

  vec4 nz = tex(uNoise, w / 512.0);
  vec4 nf = tex(uNoise, w / 150.0);
  float grain = tex(uNoise, vCss / 128.0).a + tex(uNoise, vCss / 61.0).b - 1.0;
  float day = sun(vCss);
  float lit = beam(vUv);
  float m = max(day, lit);
  float pen = smoothstep(0.42, 0.62, m);

  // ── Water ──
  // The deeper, the darker. The edge of the shallows is drawn just where the rule has it. Rocks stand up out of deep water and tint nothing.
  float shoal = shoalOf(f) + outside * 2.0;
  // Averaged a little, or the middle of every channel would show as a crease.
  float round4 = shoal;
  if (uFine > 0.5) {
    round4 = (shoalOf(field4(at + vec2(34.0, 0.0))) + shoalOf(field4(at - vec2(34.0, 0.0)))
      + shoalOf(field4(at + vec2(0.0, 34.0))) + shoalOf(field4(at - vec2(0.0, 34.0)))) * 0.25 + outside * 2.0;
  }
  float bed = mix(shoal, round4, 0.85 * smoothstep(10.0, 50.0, shoal)) + (nz.r - 0.5) * 46.0 * smoothstep(10.0, 60.0, shoal);
  // Where it is deep right up to the cliffs the deepest tint begins there too, or it would only be a patch in the widest water.
  float c1 = shoal + 30.0 + nf.g * 12.0, c2 = shoal, c3 = bed - (uShelf > 0.0 ? 74.0 : 10.0);
  float a1 = over(c1), a2 = over(c2), a3 = over(c3);
  vec3 dWater = mix(mix(hex(0xF1F2E4), hex(0xE3EEE8), a1), hex(0xBBDAE0), a2);
  dWater = mix(dWater, hex(0xA9CFD9), a3);
  // Under a beam it is the light that tells, so there the deep is hardly tinted.
  dWater = mix(dWater, mix(mix(hex(0xFAF8EA), hex(0xF3F5EA), a1), mix(hex(0xDCE9E6), hex(0xD5E5E4), a3), a2), lit * (1.0 - day));
  vec3 nWater = mix(mix(hex(0x1D4A54), hex(0x1A4450), a1), hex(0x143945), a2);
  nWater = mix(nWater, hex(0x123440), a3);
  float edge = line(c2, 0.7);
  float contour = max(edge, max(line(c1, 0.5) * 0.45, line(c3, 0.5) * 0.5));
  float sand = uFine > 0.5 && shoal < 0.0 ? grains(w, 7.0, 0.5 * smoothstep(0.0, -30.0, shoal)) : 0.0;

  // With a buoy in hand the shallows come forward and the deep draws back.
  float moor = uMoor * (1.0 - a2), rest = uMoor * a2;
  dWater = mix(dWater, mix(hex(0xFBF6DF), hex(0xF6F3DC), a1), moor);
  dWater = mix(dWater, hex(0x8FBCC9), rest * 0.75);
  edge = max(edge, line(c2, 1.1) * uMoor);
  contour = max(edge, contour * (1.0 - rest * 0.6));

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
  // Judged by the middle of the stroke's own cell, so the new tide turns each stroke whole.
  float front = ahead(w), coming = front + (nz.g - 0.5) * 50.0;
  vec2 along = uTide.xy, across = vec2(-along.y, along.x);
  if (abs(front) < 200.0) front = ahead(w - along * ((fract((dot(w, along) - uTide.w) / 112.0) - 0.5) * 112.0));
  if (front > 0.0) { along = -along; across = -across; }
  vec2 g = vec2(dot(w, along) - uTide.w, dot(w, across)) / vec2(112.0, 62.0);
  g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 id = floor(g);
  vec4 h = tex(uNoise, (id * vec2(37.0, 17.0) + 0.5) / 256.0);
  vec2 local = (g - id - 0.5) * vec2(112.0, 62.0) - (h.rg - 0.5) * vec2(40.0, 32.0);
  vec2 centre = w - along * local.x - across * local.y;
  vec4 ground = field4(centre);
  float len = clamp(uTide.z * 1.5, 5.0, 38.0);
  float shaft = length(vec2(max(abs(local.x) - len, 0.0), local.y));
  vec2 b = local - vec2(len, 0.0);
  float t = clamp(-b.x * 0.76 + abs(b.y) * 0.65, 0.0, 7.0);
  float barb = length(vec2(b.x + t * 0.76, abs(b.y) - t * 0.65));
  float tick = clamp((0.42 + uTide.z * 0.017 - min(shaft, barb)) / pxw + 0.5, 0.0, 1.0);
  tick *= smoothstep(10.0, 26.0, min(ground.r, ground.b)) * step(0.01, uTide.z) * sea;
  // A stroke wears thin toward its tail, so it reads as moving even in a still.
  tick *= (0.35 + 0.65 * smoothstep(-len, len, local.x)) * (1.0 - 0.5 * rest);

  // ── Moonless shimmer: engraved ripples, only where there is light to catch ──
  float rip = sin(w.y * 0.62 + nz.b * 26.0 + sin(w.x * 0.031 + uAir.x * 0.7) * 1.6 + uAir.x * 0.5);
  float glint = smoothstep(0.90, 0.99, rip) * smoothstep(0.52, 0.70, tex(uNoise, w / vec2(230.0, 90.0) + vec2(uAir.x * 0.006, 0.0)).g);
  glint *= sea * smoothstep(0.3, 0.9, lit) * (1.0 - day);

  // ── A tide that has just turned comes in behind a ripple; and the Great Storm raises the whole sea ──
  float race = max(0.0, 1.0 - (coming < 0.0 ? -coming / 110.0 : coming / 24.0));
  float rough = 0.0;
  if (max(race, uStorm) > 0.0) {
    vec2 across_ = vec2(-uTide.y, uTide.x);
    float bow = dot(w, uTide.xy) - uTide.w * 0.5, side = dot(w, across_);
    // Short crests, set like the scales of a fish, with bare water between.
    float crest = abs(fract(bow / 15.0 + 0.30 * sin(side / 8.5 + 3.14159 * floor(bow / 15.0)) + nz.b * 2.0) - 0.5) * 15.0;
    float some = smoothstep(0.50, 0.60, tex(uNoise, (w - uTide.xy * uTide.w) / 260.0).g);
    rough = clamp((0.55 + 1.3 * race - crest) / pxw + 0.5, 0.0, 1.0) * max(race, uStorm * some * 0.85) * sea * step(12.0, min(land, reef));
  }

  // ── Flat water: a tint of its own laid over the others, so that a bank still shows through it and is not taken for one. No tide or
  // depths are printed on it, and nothing catches the light. Its edge is dotted in.
  float calm = 0.0, verge = 0.0, small = ${SMALL}, bold = ${BOLD};
  if (uFlat.w > 0.0) {
    float in_ = calmAt(w, uFlat);
    calm = uFlat.w * clamp(in_ / pxw + 0.5, 0.0, 1.0);
    tick *= 1.0 - calm;
    glint *= 1.0 - calm;
    sand *= 1.0 - calm * (1.0 - day);
    rough *= 1.0 - calm;
    vec2 d = w - uFlat.xy;
    verge = uFlat.w * sea * step(0.5, fract(atan(d.y, d.x) * 20.0)) * clamp((mix(max(0.7, 0.5 * pxw), 0.7 / uView.x, small) + 0.45 * (bold - small) / uView.x - abs(in_)) / pxw + 0.5, 0.0, 1.0);
    contour = max(contour * (1.0 - calm * (1.0 - day)), verge * day);
    dCol = mix(dCol, dCol * mix(STILL, STILL_SMALL, small), calm * sea);
    nCol = mix(nCol, mix(hex(0x0D2630), hex(0x0A1B3C), bold), calm * sea * mix(0.7, 0.9, bold));
  }

  // Where it might lie instead: the same tint laid on thinly, and rubbed away toward the edge.
  float berth = 0.0;
  if (uBerth.w > 0.0) {
    berth = uBerth.w * smoothstep(-8.0, 46.0, calmAt(w, uBerth)) * (1.0 - calm);
    tick *= 1.0 - berth;
    dCol = mix(dCol, dCol * mix(STILL, STILL_SMALL, small), berth * sea * mix(0.62, 0.72, small));
  }
  float bare = max(calm, berth);

  // ── Ink ──
  vec3 type = tex(uType, vUv).rgb;
  type.r *= 1.0 - bare * (1.0 - type.b);
  float clearing = 1.0 - type.g * 0.85;
  float coast = line(land, 1.25);
  dCol = mix(dCol, hex(0x7C8F7E), sand * sea * 0.6 * clearing);
  nCol = mix(nCol, hex(0x4F7F86), sand * sea * 0.35 * clearing);
  dCol = mix(dCol, mix(hex(0x5F8F9D), hex(0x2F6C80), edge * uMoor), contour * sea * 0.85 * clearing);
  nCol = mix(nCol, hex(0x3A6B76), contour * sea * 0.62 * clearing);
  dCol = mix(dCol, hex(0x2C4F7C), verge * small * 0.8 * clearing);
  dCol = mix(dCol, hex(0x5F7D5C), shoreLine * 0.8);
  nCol = mix(nCol, hex(0x4F8478), shoreLine * 0.6);
  dCol = mix(dCol, hex(0x4C8091), tick * 0.7 * clearing);
  nCol = mix(nCol, hex(0x6F9CA0), tick * 0.55 * clearing);
  dCol = mix(dCol, hex(0x2F6C80), rough * 0.8 * clearing);
  nCol = mix(nCol, mix(hex(0x8FB9BA), hex(0xE8EFE4), race), rough * mix(0.7, 1.0, race) * clearing);
  dCol = mix(dCol, hex(0x1D2B36), max(coast, type.r * mix(0.86, 1.0, type.b)));
  nCol = mix(nCol, mix(hex(0x86B2B4), hex(0xC6DCD6), type.b), max(coast * 0.85, type.r * mix(0.92, 1.0, type.b)));

  // ── One plate over the other ──
  vec3 warm = mix(vec3(1.0), vec3(1.0, 0.953, 0.812), lit * (1.0 - day) * (1.0 - 0.75 * isLand));
  vec3 dayPlate = dCol * warm + glint * 0.10;
  vec3 col = mix(nCol, dayPlate, m);
  // Lines flip from pale to dark at half strength instead of greying out together.
  float marks = max(coast, type.r);
  col = mix(col, mix(nCol, dayPlate, pen), marks);

  // ── Afterglow ──
  col = mix(col, hex(0xF2B45A), tex(uMask, vUv).g * (1.0 - m) * 0.9);

  // ── Fog: a halftone screen laid over both plates ──
  if (uAir.y > 0.004) {
    vec2 fp = w + vec2(uAir.x * 5.0, uAir.x * 1.6);
    float bank = tex(uNoise, fp / 900.0).r * 0.65 + tex(uNoise, (fp + 200.0) / 390.0).g * 0.35;
    float dens = smoothstep(0.34, 0.72, bank) * uAir.y * (1.0 - 0.72 * lit * (1.0 - day)) * (1.0 - mix(0.75, 0.95, bold) * calm * sea);
    vec2 fr = mat2(0.866, -0.5, 0.5, 0.866) * fp / 9.0;
    float dotR = length(fract(fr) - 0.5) * 9.0;
    float rad = sqrt(dens) * 4.3;
    float dots = clamp((rad - dotR) / pxw + 0.5, 0.0, 1.0) * step(0.02, dens);
    vec3 fog = mix(hex(0x6C9298), mix(hex(0xFBFBF4), hex(0xC3D2D3), day), m);
    col = mix(col, fog, (dots * mix(0.33, 0.55, day) + dens * 0.12) * (1.0 - 0.7 * type.b));
  }

  // By night it is dotted over the fog, for in the dark one bare tint is much like another.
  col = mix(col, mix(hex(0x7FAFB3), hex(0xA6CDCE), bold), verge * (1.0 - m) * mix(0.7, 0.9, bold));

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
flat in vec3 vBeam;   // half arc, range, glow: 2 and more is a faint light
out vec4 frag;        // r: light, g: the engraving on a faint one
uniform vec4 uView;
void main() {
  float d = length(vRel);
  if (vBeam.z > 1.5) {
    // Afterglow: a thin even wash, too weak to turn the plate, ruled across and firmly edged,
    // for a ship is still guided right up to where it ends.
    float px = 1.0 / uView.w, glow = vBeam.z - 2.0, gone = smoothstep(0.0, 0.25, glow);
    float in_ = min((vBeam.x - abs(atan(vRel.y, vRel.x))) * d, vBeam.y - d);
    float edge = 1.0 - clamp((in_ - 1.8) / px + 0.5, 0.0, 1.0);
    float rule = clamp((0.7 - abs(fract(d / 13.0) - 0.5) * 13.0) / px + 0.5, 0.0, 1.0);
    frag = vec4((0.16 + 0.24 * glow) * gone, max(edge, rule * (0.25 + 0.6 * glow)) * gone, 0.0, 1.0) * clamp(in_ / px + 0.5, 0.0, 1.0);
    return;
  }
  float side = 1.0 - smoothstep(vBeam.x - 0.035, vBeam.x, abs(atan(vRel.y, vRel.x)));
  float u = d / vBeam.y;
  float reach = mix(1.0, 0.5, smoothstep(0.75, 1.0, u)) * (1.0 - smoothstep(0.985, 1.0, u));
  frag = vec4(side * reach * vBeam.z, 0.0, 0.0, 1.0);
}`;

export const PEN_FRAG = penFrag(SUN);
