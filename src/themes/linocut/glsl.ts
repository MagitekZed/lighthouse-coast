import { WORLD_H, WORLD_W } from '../../game/tuning';
import { BOLD, CALM, HEAD, penFrag, PLATE, SMALL, TIDE } from '../../render/glsl';

// How much of the night plate has been taken away at this pixel, by a beam or by the
// sun. Shared by the chart and by every symbol on it.
const SUN = /* glsl */ `${PLATE}
float saw(float x) { return abs(fract(x) - 0.5) * 2.0; }
float sun(vec2 css) {
  if (uSun.z > 0.5) return uSun.y;
  // Night comes in as long carved teeth from the west.
  float front = mix(-0.30, 1.30, uSun.x);
  float x = css.x / uSize.x + (css.y / uSize.y - 0.5) * 0.10;
  float row = css.y / 23.0 + sin(css.x * 0.011) * 0.35;
  float tooth = saw(row) * 0.17 + saw(row * 0.37 + 0.2) * 0.11 - 0.14;
  return clamp((x - front + tooth) * uSize.x * 0.12 + 0.5, 0.0, 1.0);
}
float beam(vec2 uv) { return tex(uMask, uv).r; }
`;

export const CHART_FRAG = /* glsl */ `${HEAD}
in vec2 vCss;
in vec2 vUv;
out vec4 frag;
uniform sampler2D uField;  // signed distances: land, ridge, reef, and last meadow on land, the edge of the shallows at sea
uniform sampler2D uNoise;
uniform sampler2D uType;   // r: lettering, g: clearing around it, b: how deep the land is cut
uniform sampler2D uPeaks;  // high ground: rg which way each plane faces, b which ink it prints in
uniform sampler2D uFlare;  // light arriving on high ground, by where it comes from: +x, -x, +y, -y
uniform vec2 uAir;         // time, fog
uniform float uPlan;       // 1 while the beams shown are only planned, by day
uniform vec4 uPulseA;      // a shock through the water: x, y, radius, strength
uniform vec4 uPulseB;
uniform vec2 uPulseInk;    // 0 paper, 1 yellow, 2 red
${SUN}${TIDE}${CALM}
const vec2 WORLD = vec2(${WORLD_W}.0, ${WORLD_H}.0);

float pxw;
/** Coverage of everything where d is above zero, d in world units. */
float over(float d) { return clamp(d / pxw + 0.5, 0.0, 1.0); }

/**
 * The sea as a carved height: 1 on the crest of a wave, 0 in the trough. Each light cuts
 * it to a different depth, so one drawing serves day, night and the inside of a beam.
 */
const float R = 13.0;
float waves(vec2 w, vec2 along) {
  vec2 across = vec2(-along.y, along.x);
  vec2 q = vec2(dot(w, along) - uTide.w - uAir.x * 1.6, dot(w, across));
  q += (tex(uNoise, w / 1300.0).rg - 0.5) * vec2(56.0, 40.0);
  float best = 0.0;
  int layers = uFine > 0.5 ? 2 : 1;
  for (int i = 0; i < layers; i++) {
    float o = float(i) * 0.5;
    float u = q.y / 74.0 + o;
    float col = floor(u);
    u = abs(fract(u) - 0.5) * 2.0;
    float v = (q.x + 21.0 * u * u) / (2.0 * R) + o;
    float row = floor(v);
    vec4 n = tex(uNoise, (vec2(row * 11.0, col * 23.0 + float(i) * 97.0) + 0.5) / 256.0);
    float h = 1.0 - abs(fract(v) - 0.5) * 2.0;
    h -= 0.66 * u * u * (0.6 + 0.8 * n.r);
    best = max(best, h + (n.g - 0.5) * 0.46);
  }
  // One set of crests stands a little higher to cover for the other.
  return uFine > 0.5 ? best : best + 0.05;
}
float shock(vec2 w, vec4 p) {
  if (p.w <= 0.0) return 0.0;
  float d = length(w - p.xy);
  return p.w * max(0.0, 1.0 - abs(d - p.z) / (16.0 + p.z * 0.16));
}

/**
 * Ripples of sand seen through shallow water: coverage of short cuts that lie still while the
 * waves run over the deep. They are never cut as rings, which mean rocks. Between 1 cuts others,
 * thicker, in the rows between.
 */
float ripples(vec2 w, float bend, float between) {
  // Coarser on a small chart, where fine cuts would only be grey.
  float k = clamp(0.72 / uView.x, 1.0, 2.0);
  vec2 q = vec2(w.x * 0.97 + w.y * 0.24, w.y * 0.97 - w.x * 0.24) / k;
  q.y += (bend - 0.5) * 34.0 + between * 5.5;
  float row = floor(q.y / 11.0);
  float c = q.x / 40.0 + fract(sin(row * 12.99 + between) * 43758.5);
  float some = fract(sin(row * 78.23 + floor(c) * 37.72) * 43758.5);
  float u = abs(fract(c) - 0.5) * 2.0;
  float bow = (fract(q.y / 11.0) - 0.5) * 11.0 + 3.0 * u * u - 1.0;
  return over((mix(0.9, 2.1, some) * (1.0 + 0.7 * between) * (1.0 - u * u / mix(0.35, 0.95, some)) - abs(bow)) * k) * step(0.34, some);
}

/** How high a point stands on the long flat cuts that the shallows break up into: 1 along the middle of one, 0 between two. */
float slivers(vec2 w, float bend) {
  float k = clamp(0.72 / uView.x, 1.0, 2.0);
  vec2 q = vec2(w.x * 0.97 + w.y * 0.24, w.y * 0.97 - w.x * 0.24) / k;
  q.y += (bend - 0.5) * 34.0;
  float best = 0.0;
  for (int i = 0; i < 2; i++) {
    float v = q.y / 13.0 + float(i) * 0.5, row = floor(v);
    float c = q.x / 58.0 + fract(sin(row * 41.31 + float(i) * 7.7) * 43758.5);
    float some = fract(sin(row * 53.17 + floor(c) * 19.19 + float(i) * 3.1) * 43758.5);
    float u = abs(fract(c) - 0.5) * 2.0;
    best = max(best, (1.0 - abs(fract(v + 0.10 * u * u) - 0.5) * 2.0) * (1.0 - u * u) * (0.55 + 0.45 * some));
  }
  return best;
}

void main() {
  vec2 w = (vCss - uView.yz) / uView.x;
  pxw = 1.0 / uView.w;
  // Past the edge of the block the surround is printed over the top: see surround.ts.
  if (any(lessThan(w, vec2(-1.0))) || any(greaterThan(w, WORLD + 1.0))) { frag = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec2 at = clamp(w, vec2(1.0), WORLD - 1.0);
  vec4 f = tex(uField, at / WORLD);
  float land = f.r, ridge = f.g, reef = f.b, meadow = f.a;
  // The colour block never quite lines up with the black one.
  float slipped = abs(land) < 24.0 ? tex(uField, clamp(at + vec2(4.4, 3.4), vec2(1.0), WORLD - 1.0) / WORLD).r : land;

  vec4 nz = tex(uNoise, w / 512.0);
  // Reading a texture is most of the cost of a pixel, so each is read only where it can tell.
  vec2 edge = min(w, WORLD - w);
  vec4 nf = min(land, reef) < 56.0 || min(edge.x, edge.y) < 14.0 ? tex(uNoise, w / 120.0) : vec4(0.5);
  vec4 ns = uFine > 0.5 || abs(land) < 20.0 ? tex(uNoise, w / 47.0) : vec4(0.5);
  // Most frames show one plate alone, so the other is not worked out. These hang on uniforms
  // only, which keeps the derivatives below sound.
  bool byDay = uSun.z < 0.5 || uSun.y > 0.0, byNight = uSun.z < 0.5 || uSun.y < 1.0;
  vec4 mask = tex(uMask, vUv);
  float day = sun(vCss);
  float struckBy = smoothstep(0.3, 0.7, mask.r);
  float lit = struckBy * (1.0 - day);
  float trail = byNight && uFine > 0.5 ? clamp(tex(uGhost, vUv).r - mask.r, 0.0, 1.0) * (1.0 - day) : 0.0;
  float dark = (1.0 - day) * (1.0 - lit);
  vec3 type = tex(uType, vUv).rgb;

  // ── Sea ──
  float off = min(land, reef + 2.0);
  float shoreward = 1.0 - smoothstep(16.0, 40.0, off + (nf.g - 0.5) * 22.0);
  float surf = 0.0;
  if (off < 52.0) {
    surf = 1.0 - saw(off / 13.0 - uAir.x * 0.16 + nz.g * 1.6);
    surf -= smoothstep(0.45, 0.62, tex(uNoise, w / 92.0 + 0.3).b) * 0.9;
  }
  float swell = land > -40.0 ? tex(uNoise, w / 760.0 + vec2(uAir.x * 0.004, 0.0)).b - 0.5 : 0.0;
  // Far enough inland no wave can show.
  float front = ahead(w) + (nz.g - 0.5) * 90.0;
  vec2 along = front < 0.0 ? uTide.xy : -uTide.xy;
  float carved = land > -40.0 ? waves(w, along) : 0.0;
  // The new tide comes in behind a row of breakers.
  float race = max(0.0, 1.0 - (front < 0.0 ? -front / 130.0 : front / 26.0));
  float hgt = mix(carved + swell * 0.34, surf, shoreward);
  float pa = shock(w, uPulseA), pb = shock(w, uPulseB);
  hgt += max(max(pa, pb), race * 0.7) * 0.55;
  float soft = pxw / R * 0.9;
  float deep = smoothstep(26.0, 150.0, off + (nz.r - 0.5) * 60.0);
  float still = type.g;
  // Flat water: no wave is cut there. By day the open sea is nearly bare too, so waves gather round it and stop.
  float calm = 0.0, round_ = 0.0, verge = 0.0, small = ${SMALL}, bold = ${BOLD};
  if (uFlat.w > 0.0) {
    float in_ = calmAt(w, uFlat);
    calm = uFlat.w * over(in_);
    // One thin cut round it, where the knife slips now and then. On a small chart it is no thinner than it can be seen.
    verge = uFlat.w * over(mix(max(0.9, 0.55 * pxw), 0.75 / uView.x, small) + 0.6 * (bold - small) / uView.x - abs(in_ - 2.0) + min(0.0, 3.0 * (nz.a - 0.42)));
    round_ = uFlat.w * (1.0 - smoothstep(20.0, 110.0, -in_)) * (1.0 - calm);
    still = max(still, calm);
  }
  // Where it might lie instead the sea is smoothed too, but paler and without a hard edge: that breaks up into long level slivers.
  float berth = 0.0;
  if (uBerth.w > 0.0) {
    float in_ = calmAt(w, uBerth);
    if (in_ > -34.0) berth = uBerth.w * over((slivers(w, nz.r) + in_ / 34.0) * 6.0) * (1.0 - calm);
    still = max(still, berth);
  }
  // A bottom falls away by degrees, so the colour wanders and breaks up into slivers on its way out. With a buoy in
  // hand it draws together and ends just where the rule does, but for slips of the knife.
  float shoal = f.a + mix((nz.b - 0.5) * 32.0 + (ns.b - 0.5) * 6.0, (nz.b - 0.5) * 2.8 + (ns.b - 0.5) * 1.2, uMoor);
  float inner = mix(-15.0, -4.0, uMoor), outer = mix(23.0, 4.0, uMoor);
  float shallow = shoal < inner ? 1.0 : 0.0;
  if (shoal >= inner && shoal < outer) {
    float cut = uMoor < 1.0 ? mix(slivers(w, nz.r), 0.5, uMoor) : 0.5;
    shallow = over((cut - (shoal - inner) / (outer - inner)) * mix(6.0, 8.0, uMoor));
  }
  // The heart of a bank, away from any shore, nearly dries: there the sand itself shows.
  float heart = max(shoal + 13.0, 74.0 - land);
  float dry = heart < 0.0 ? ripples(w, nz.r, 1.0) * (1.0 - still) * over(-heart) : 0.0;
  float sand = shoal < inner ? ripples(w, nz.r, 0.0) * (1.0 - still) * over(inner - shoal - 3.0) : 0.0;

  // By day the sea is a surface to plan on: a line or two of white water round every
  // hazard, a few crests gathering near it, and open water left almost whole.
  vec3 dSea = vec3(0.0), nSea = vec3(0.0);
  if (byDay) {
  float stir = (nz.g - 0.5) * 9.0;
  float ring1 = 1.0 - over(abs(off - 15.0 - stir * 0.6) + 1.0 - 2.5 * smoothstep(0.36, 0.52, tex(uNoise, w / 150.0 + 0.3).b));
  float ring2 = 1.0 - over(abs(off - 27.0 - stir) + 1.0 - 2.1 * smoothstep(0.46, 0.60, tex(uNoise, w / 170.0 + 0.6).r));
  float patch_ = tex(uNoise, (w - along * uTide.w * 0.6) / 1500.0 + 0.17).g;
  float near = 1.0 - smoothstep(42.0, 100.0, off + (nz.r - 0.5) * 46.0);
  near = max(near, round_);
  float gather = smoothstep(0.52, 0.66, patch_);
  float hs = carved + swell * 0.2 + max(max(pa, pb), race * 0.7) * 0.55 + mask.a * 0.16 - 0.8 * (1.0 - smoothstep(28.0, 46.0, off));
  // Crests are flat near their tops, so the edge is found from how fast the height really changes.
  float keen = clamp(fwidth(hs) * 0.75, 0.012, soft);
  float crest = smoothstep(-keen, keen, hs - mix(mix(mix(1.12, 0.94, gather), 0.84, near), 0.58, round_)) * (1.0 - still) * (1.0 - shallow * (1.0 - round_));
  vec3 open = mix(mix(hex(0x5AA0A0), hex(0x4B8F94), uMoor), mix(hex(0x7DBDB6), hex(0x9AD6CF), small), calm);
  open = mix(open, hex(0x8DC7C0), berth * mix(1.0, 0.7, smoothstep(0.35, 0.7, uView.x)));
  dSea = mix(open, mix(hex(0x8CC0B7), hex(0xF4E9CF), smoothstep(0.30, 0.42, near)), crest * (1.0 - 0.45 * uMoor));
  vec3 sandy = mix(mix(hex(0xA6D0B5), hex(0xC4DDBE), uMoor), hex(0xF1E3B9), dry);
  // Those that gather round flat water stand on the shallows too.
  dSea = mix(dSea, mix(sandy, open, sand * 0.85), shallow * (1.0 - crest * step(0.001, round_)));
  dSea = mix(dSea, hex(0xF4E9CF), max(ring1, ring2 * 0.75) * (1.0 - still));
  float foam = 1.0 - over(min(slipped - 5.0 - nf.r * 9.0, reef - 1.0));
  dSea = mix(dSea, hex(0xF4E9CF), foam);
  }

  if (byNight) {
  // In the Great Storm more of every wave is cut, and the highest of them break.
  // In the dark only the waves that stop at the edge of flat water show where it is, so they stand higher there, and more so on a small screen.
  float heap = mix(0.16, 0.34, bold);
  float nCut = smoothstep(-soft, soft, hgt - mix(0.78, 0.90, deep) + uStorm * 0.17 + trail * 0.42 + round_ * heap - still - calm * 2.0);
  vec3 nInk = mix(mix(hex(0x22505A), hex(0x14363F), deep), hex(0xB86F18), 0.5 * smoothstep(0.20, 0.23, trail) + 0.5 * smoothstep(0.46, 0.49, trail));
  nInk = mix(nInk, hex(0x7FA9A6), uStorm * deep * smoothstep(-soft, soft, hgt - 1.0));
  nInk = mix(nInk, hex(0x33707A), round_ * mix(0.55, 0.9, bold));
  nSea = mix(mix(hex(0x080C10), hex(0x0C181D), shallow), nInk, nCut);
  // Bare black there would pass for land, so it is printed in a dark ink of its own.
  nSea = mix(nSea, mix(hex(0x0E2C38), hex(0x174550), shallow), calm);
  float wash = 1.0 - over(abs(slipped - 3.4) - 1.5 * smoothstep(0.30, 0.52, ns.r));
  nSea = mix(nSea, hex(0x6FA7A6), wash);
  }

  float lTrough = smoothstep(-soft, soft, mix(0.20, -0.30, shoreward) - hgt) * (1.0 - still);
  vec3 lSea = mix(hex(0xFFF7E0), hex(0xFFC23F), smoothstep(0.3, 0.7, mask.b));
  lSea = mix(lSea, hex(0x7DB0A8), lTrough * 0.9);

  // ── Land ──
  float isLand = over(-land);
  float isRidge = over(-ridge);
  float brow = 1.0 - over(abs(ridge + 0.6) - 1.6);
  float gW = smoothstep(0.16, 0.24, type.b), gD = smoothstep(0.48, 0.60, type.b), gN = smoothstep(0.80, 0.95, type.b);
  vec3 key = hex(0x15130F);
  vec3 dLand = mix(key, mix(hex(0xC58A33), hex(0xF2AB27), over(-meadow)), gD);
  vec3 nLand = mix(hex(0x040506), hex(0x1B2A30), gN);
  vec3 lLand = mix(hex(0x3A2008), mix(hex(0xF59A1E), hex(0xFFF0CC), gN), gW);
  // Between the cuts, lit ground still shows the tool's chatter.
  // It follows the coast, and far inland, where there is none to follow, simply runs across.
  float chatter = mix(saw(-land / 9.5 + nf.r * 0.5), saw((w.y * 0.9 + w.x * 0.3) / 9.5 + nf.r * 0.5), step(190.0, -land + (nf.g - 0.5) * 60.0));
  lLand = mix(lLand, hex(0xF59A1E), (1.0 - gW) * step(0.60, chatter) * (1.0 - smoothstep(0.4, 0.6, type.r)) * 0.85);

  // ── High ground ── one carving, and only the light on it changes.
  float struckHigh = 0.0;
  if (ridge < 3.0) {
    vec3 pk = tex(uPeaks, vUv).rgb;
    float named = smoothstep(0.35, 0.65, type.g);
    float face = smoothstep(0.70, 0.82, pk.b) * (1.0 - named), front = (1.0 - smoothstep(0.18, 0.30, pk.b)) * (1.0 - named);
    vec2 n = (pk.rg - 0.5019) * 2.0;
    vec4 fl = tex(uFlare, vUv);
    // Light on a plane is light from the side it faces, less whatever comes from behind it.
    vec4 toward = vec4(max(n.x, 0.0), max(-n.x, 0.0), max(n.y, 0.0), max(-n.y, 0.0));
    float struck = dot(toward, fl) - 0.75 * dot(toward, fl.yxwz);
    float any_ = max(max(fl.x, fl.y), max(fl.z, fl.w));
    float hot = struck * 1.25 + (face - front) * 0.10 * smoothstep(0.0, 0.2, struck) - named;
    vec3 dHigh = mix(mix(key, hex(0xD9962F), front), hex(0xF4E9CF), face);
    vec3 nHigh = mix(mix(hex(0x07090B), hex(0x18343B), front), hex(0x44727A), face);
    vec3 lHigh = mix(hex(0x0B0806), hex(0x8A4A12), smoothstep(0.14, 0.18, hot));
    lHigh = mix(lHigh, hex(0xFFBE3D), smoothstep(0.34, 0.38, hot));
    lHigh = mix(lHigh, hex(0xFFF3D6), smoothstep(0.66, 0.70, hot));
    struckHigh = smoothstep(0.10, 0.16, any_);
    nHigh = mix(nHigh, lHigh, struckHigh * (1.0 - day));
    dHigh = mix(dHigh, lHigh, struckHigh * uPlan);
    dLand = mix(mix(dLand, dHigh, isRidge), hex(0xF4E9CF), brow);
    nLand = mix(mix(nLand, nHigh, isRidge), mix(hex(0x6FA0A2), hex(0xFFE7B0), struckHigh), brow);
    lLand = mix(mix(lLand, dHigh, isRidge), hex(0xFFF0CC), brow);
  }

  // By day the lamp in hand is cut into the chart as it will be cut into the night.
  dSea = mix(dSea, lSea, struckBy * uPlan);
  dLand = mix(dLand, lLand, struckBy * uPlan);
  vec3 dCol = mix(dSea, dLand, isLand);
  vec3 nCol = mix(nSea, nLand, isLand);
  vec3 lCol = mix(lSea, lLand, isLand);
  // The coast itself, cut hard.
  float coast = 1.0 - over(abs(land) - 1.7);
  dCol = mix(dCol, key, coast);
  lCol = mix(lCol, key, coast);

  // ── Lettering ──
  dCol = mix(dCol, mix(key, hex(0xF4E9CF), isLand), type.r);
  lCol = mix(lCol, mix(key, hex(0xFFF7E0), isLand), type.r);
  nCol = mix(nCol, mix(hex(0x5E9498), hex(0x9DB3A9), isLand), type.r);

  // ── Shocks through the water ──
  float struck = max(pa, pb);
  if (struck > 0.0) {
    float which = pa > pb ? uPulseInk.x : uPulseInk.y;
    vec3 tint = which > 1.5 ? hex(0xFF4F2E) : which > 0.5 ? hex(0xFFBE3D) : hex(0xF1E6CA);
    float hit = smoothstep(-soft, soft, hgt - 0.80) * (1.0 - isLand) * smoothstep(0.10, 0.14, struck);
    nCol = mix(nCol, tint, hit);
    dCol = mix(dCol, tint, hit * 0.9);
    lCol = mix(lCol, tint, hit * 0.8);
  }

  if (race > 0.0) {
    float hit = smoothstep(-soft, soft, hgt - 0.80) * (1.0 - isLand) * smoothstep(0.05, 0.12, race) * (1.0 - type.g);
    nCol = mix(nCol, hex(0xF1E6CA), hit);
    dCol = mix(dCol, hex(0xF4E9CF), hit);
    lCol = mix(lCol, hex(0xF4E9CF), hit * 0.8);
  }

  // ── Rays cut into the dark beside the beam ──
  nCol = mix(nCol, mix(hex(0xE08A1E), hex(0xFFD27A), smoothstep(0.6, 1.0, mask.g)), smoothstep(0.25, 0.75, mask.g) * (1.0 - type.r));

  lCol *= mix(0.74, 1.0, smoothstep(0.8, 1.0, uLight));
  vec3 col = mix(mix(nCol, lCol, lit), dCol, day);

  // ── Fog: long flat cuts lying across everything ──
  if (uAir.y > 0.004) {
    // Thinner where it would hide by day what a buoy needs to know.
    float thin = 1.0 - 0.4 * max(uMoor, shallow * (1.0 - isLand) * day);
    vec2 fp = w + vec2(uAir.x * 7.0, 0.0);
    float bank = tex(uNoise, fp / vec2(1500.0, 520.0)).r * 0.6 + tex(uNoise, (fp + 200.0) / vec2(900.0, 260.0)).g * 0.4;
    float dens = smoothstep(0.32, 0.74, bank) * uAir.y * (1.0 - 0.8 * lit) * thin * (1.0 - mix(0.75, 0.95, bold) * calm * (1.0 - isLand));
    float slat = saw(w.y / 11.0 + (tex(uNoise, fp / vec2(620.0, 130.0)).b - 0.5) * 2.4);
    float bars = smoothstep(-0.10, 0.10, dens * mix(0.66, 0.80, day) - slat) * step(0.02, dens);
    // By day the cuts are as pale as a name printed ashore, so they stop short of it.
    col = mix(col, mix(hex(0x2A434A), hex(0xE9E2CF), day), bars * (1.0 - max(type.r, 0.85 * day * type.g)) * 0.82);
  }

  // Over the fog, for in a fog there are no waves to be seen that stop at its edge.
  col = mix(col, mix(mix(hex(0x4F8D92), hex(0x74B0B2), bold), hex(0xF4E9CF), day), verge * (1.0 - isLand) * (1.0 - lit) * (1.0 - type.r * day) * mix(0.8, 0.95, bold));

  // ── The sheet: ink that did not quite take, and the paper round the block ──
  float grain = tex(uNoise, vCss / 128.0).a - 0.5;
  float bare = ns.g > 0.80 ? smoothstep(0.80, 0.86, ns.g) * step(0.35, tex(uNoise, vCss / 97.0).a) : 0.0;
  col = mix(col, mix(col, mix(hex(0x24343A), hex(0xF4E9CF), max(day, lit)), 0.5), bare * 0.55);
  float rim = min(edge.x, edge.y) - 7.0 - nf.r * 5.0;
  vec3 sheet = mix(hex(0x1A1C1C), hex(0xF4E9CF), day);
  col = mix(sheet, col, over(rim));
  col *= 1.0 + grain * mix(0.10, 0.05, max(day, lit));
  frag = vec4(col, 1.0);
}`;

export const BEAM_VERT = /* glsl */ `#version 300 es
in vec2 aPosition;
in vec2 aRel;
in vec3 aBeam;
out vec2 vRel;
out vec2 vAt;
flat out vec3 vBeam;
uniform mat3 uProjectionMatrix;
uniform vec4 uView;
void main() {
  vRel = aRel;
  vAt = aPosition;
  vBeam = aBeam;
  gl_Position = vec4((uProjectionMatrix * vec3(aPosition * uView.x + uView.yz, 1.0)).xy, 0.0, 1.0);
}`;

/** The fan drawn is wider than the beam: r is the light itself, g rays beside it, b hot rays within. */
export const HALO = 0.5;
export const OVERSHOOT = 1.1;
export const BEAM_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vRel;
in vec2 vAt;
flat in vec3 vBeam;   // half arc, range, glow: 2 and more is a faint light
out vec4 frag;
uniform vec4 uView;
uniform vec2 uAir;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  float px = 1.0 / uView.w;
  // Light stops at the edge of the block, so it never wakes the surround.
  if (any(lessThan(vAt, vec2(0.0))) || any(greaterThan(vAt, vec2(${WORLD_W}.0, ${WORLD_H}.0)))) { frag = vec4(0.0); return; }
  if (vBeam.z < 0.0) { frag = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float d = length(vRel), a = atan(vRel.y, vRel.x);
  float half_ = vBeam.x, range = vBeam.y, glow = vBeam.z;
  float boil = floor(uAir.x * 6.0);

  // Afterglow takes no more of the dark away than a few chips along each ray, but its edge is
  // cut whole, for a ship is still guided right up to it.
  if (glow > 1.5) {
    glow -= 2.0;
    float in_ = (half_ - abs(a)) * d;
    float inside = clamp(in_ / px + 0.5, 0.0, 1.0) * clamp((range - d) / px + 0.5, 0.0, 1.0);
    float edge = 1.0 - clamp((min(in_, range - d) - 3.2) / px + 0.5, 0.0, 1.0);
    float rays = floor(half_ / 0.036), k = (a / half_ * 0.5 + 0.5) * rays;
    float across = 1.0 - abs(fract(k) - 0.5) * 2.0;
    float along = 1.0 - abs(fract(d / 52.0 + hash(floor(k)) - uAir.x * 0.12) - 0.5) * 2.0;
    float chip = step(30.0, d) * clamp((along * across - 0.86 + glow * 0.75) * 9.0 + 0.5, 0.0, 1.0);
    frag = vec4(0.0, inside * max(edge, chip) * mix(0.72, 0.9, glow) * smoothstep(0.0, 0.25, glow), 0.0, 0.0);
    return;
  }

  // Inside: exactly the rule's wedge, its far end nicked no deeper than a fiftieth of the range.
  float n = floor(half_ / 0.034);
  float k = (a / half_ * 0.5 + 0.5) * n;
  float id = floor(k), t = 1.0 - abs(fract(k) - 0.5) * 2.0;
  float end = range * (1.0 - (0.006 + 0.012 * hash(id)) * (1.0 - t));
  float side = clamp((half_ - abs(a)) * d / px + 0.5, 0.0, 1.0);
  float lit = side * clamp((end - d) / px + 0.5, 0.0, 1.0) * smoothstep(0.0, 0.6, glow);

  // However far the light goes, it is cut with the same knife: only the wedge itself grows.
  float cut = min(range, 700.0);

  // Hot rays open with distance, each starting where the knife first bit.
  float from = 0.10 + 0.55 * hash(id + 7.0) + 0.02 * hash(id + boil);
  float open = clamp((d / cut - from) * 1.7, 0.0, 0.62) + smoothstep(0.80, 1.0, d / range) * 0.5;
  float w = n / (half_ * 2.0) / max(d, 1.0) * px * 2.0;
  float hot = smoothstep(-w, w, open - (1.0 - t));
  hot = max(hot, clamp((5.0 - (half_ - abs(a)) * d) / px + 0.5, 0.0, 1.0));

  // Beside it: splinters of light, longest near the edge. Never as wide as the light itself.
  float out_ = abs(a) - half_;
  float k2 = a / 0.058;
  float id2 = floor(k2), t2 = 1.0 - abs(fract(k2) - 0.5) * 2.0;
  float near = 1.0 - clamp((abs((id2 + 0.5) * 0.058) - half_) / ${HALO}, 0.0, 1.0);
  float len = cut * (0.12 + (0.30 + 0.62 * hash(id2 + 31.0)) * near * near) * (0.92 + 0.16 * hash(id2 + boil));
  float start = 26.0 + 60.0 * hash(id2 + 3.0);
  float v = (d - start) / max(len - start, 1.0);
  float fat = v < 0.0 || v > 1.0 ? 0.0 : min(1.0, v * 5.0) * (1.0 - v) * 0.62;
  float w2 = px / (0.058 * max(d, 1.0)) * 2.0;
  float ray = smoothstep(-w2, w2, fat - (1.0 - t2)) * step(0.02, out_) * step(0.001, fat) * step(id2 * 0.058 * sign(a), 10.0);
  frag = vec4(lit, ray * glow, hot * side, 0.0);
}`;

export const FLARE_VERT = /* glsl */ `#version 300 es
in vec2 aPosition;
in vec2 aRel;
in vec3 aFrom;
in vec3 aBeam;
out vec2 vRel;
out vec3 vFrom;
flat out vec3 vBeam;
uniform mat3 uProjectionMatrix;
uniform vec4 uView;
void main() {
  vRel = aRel;
  vFrom = aFrom;
  vBeam = aBeam;
  gl_Position = vec4((uProjectionMatrix * vec3(aPosition * uView.x + uView.yz, 1.0)).xy, 0.0, 1.0);
}`;

/** What a beam does to the ground that stops it: it climbs the near faces and dies away. */
export const FLARE_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vRel;
in vec3 vFrom;        // direction back to the lamp, and how far past the edge
flat in vec3 vBeam;   // half arc, range, glow
out vec4 frag;
uniform vec4 uView;
void main() {
  float px = 1.0 / uView.w;
  float d = length(vRel), a = atan(vRel.y, vRel.x);
  float s = clamp((vBeam.x - abs(a)) * d / px + 0.5, 0.0, 1.0) * clamp((vBeam.y - d) / px + 0.5, 0.0, 1.0);
  s *= smoothstep(0.0, 0.6, vBeam.z) * (1.0 - 0.55 * vFrom.z) * (1.0 - smoothstep(0.7, 1.0, vFrom.z));
  vec2 l = normalize(vFrom.xy);
  frag = vec4(max(l.x, 0.0), max(-l.x, 0.0), max(l.y, 0.0), max(-l.y, 0.0)) * s;
}`;

export const PEN_FRAG = penFrag(SUN);
/** The surround: everywhere but the chart itself, and only the sun turns its plate. */
export const SURROUND_FRAG = penFrag(`${SUN}
uniform vec4 uOpening; // the part of the chart inside its frame, in world units`, `vec2 at = (vCss - uView.yz) / uView.x;
  if (all(greaterThan(at, uOpening.xy)) && all(lessThan(at, uOpening.zw))) discard;
  float m = sun(vCss);`);
