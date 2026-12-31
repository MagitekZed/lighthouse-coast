// The parts of the shaders every print shares. Textures have no mipmaps; an explicit lod
// keeps the Direct3D shader compiler quick.
import { WORLD_H, WORLD_W } from '../game/tuning';

export const HEAD = /* glsl */ `#version 300 es
precision highp float;
#define tex(s, uv) textureLod(s, uv, 0.0)
vec3 hex(int c) { return vec3(float((c >> 16) & 255), float((c >> 8) & 255), float(c & 255)) / 255.0; }
`;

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

/** What a print needs to know which plate shows at a pixel. It goes on to define `float sun(vec2 css)` and `float beam(vec2 uv)`. */
export const PLATE = /* glsl */ `
uniform sampler2D uMask;
uniform sampler2D uGhost;
uniform vec2 uSize;
uniform vec4 uView;   // scale, offset x, offset y, device px per world unit
uniform vec3 uSun;    // wipe front 0..1, flat amount, use flat
uniform float uLight; // beam strength
uniform vec4 uFlat;   // flat water: x, y, radius, how much of it there is
uniform vec4 uBerth;  // the same by day, where it does not lie tonight but would, by what may be done with the lamp in hand
uniform float uFine;  // 0 on a slow computer: leave out the small stuff
uniform float uMoor;  // 0..1: a buoy is in hand, so the shallows must stand out from the deep
uniform float uShelf; // how far out from a shore the water of this coast is shallow
`;

/** Which way the water runs, and how rough it is. */
export const TIDE = /* glsl */ `
uniform vec4 uTide;  // direction xy, speed, distance drifted
uniform float uTurn; // how far past the middle of the chart, that way, a tide that has just turned has come; beyond everything when it has not
uniform float uStorm; // 0..1: the Great Storm has broken
/** How far a point still lies ahead of the new tide. There the water runs on the other way. */
float ahead(vec2 w) { return dot(w - vec2(${WORLD_W / 2}.0, ${WORLD_H / 2}.0), uTide.xy) - uTurn; }
`;

/** How small a chart is, 0..1: from none on a laptop to all on a phone. There the marks of flat water have to be heavier to be seen at all. */
export const SMALL = /* glsl */ `(1.0 - smoothstep(0.35, 0.7, uView.x))`;
/** The same for what is drawn of it by night: in the dark, and most of all in a fog, a large chart needs more than half of that weight too. */
export const BOLD = /* glsl */ `max(small, 0.6 * (1.0 - day))`;

/** How far inside flat water, or a place where it might lie, a point is, in world units. Nothing on a chart is quite round, so its edge wanders a little. */
export const CALM = /* glsl */ `
float calmAt(vec2 w, vec4 flat_) {
  vec2 d = w - flat_.xy;
  float a = atan(d.y, d.x);
  return flat_.z - length(d) + 2.4 * sin(a * 5.0 + 1.3) + 1.6 * sin(a * 9.0 + 0.4) + 1.0 * sin(a * 23.0);
}`;

/** Takes the light off flat water, so that it is seen to go out at the edge and come back beyond. Erased from the mask. */
export const LID_FRAG = /* glsl */ `${HEAD}
in vec2 vCss;
out vec4 frag;
uniform sampler2D uField;
uniform vec4 uView;
uniform vec4 uFlat;
${CALM}
void main() {
  vec2 w = (vCss - uView.yz) / uView.x;
  float hole = clamp(calmAt(w, uFlat) * uView.x + 0.5, 0.0, 1.0) * step(0.0, tex(uField, w / vec2(1600.0, 1000.0)).r) * uFlat.w;
  frag = vec4(hole);
}`;

/** Keeps the brighter of the new beam and the fading memory of the old one. */
export const GHOST_FRAG = /* glsl */ `${HEAD}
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

/**
 * Every mark is a capsule in disguise: a line, a disc, a ring or a soft glow. `plate` is
 * the print's sun and beam; `gate` sets `m`, how much of the day plate shows here.
 */
export const penFrag = (plate: string, gate = 'float m = max(sun(vCss), beam(vCss / uSize));'): string => /* glsl */ `${HEAD}
in vec2 vLocal;
in vec2 vCss;
flat in vec3 vShape; // half length, radius, ring half-width (negative: glow)
in vec4 vDay;
in vec4 vNight;
out vec4 frag;
${plate}
void main() {
  ${gate}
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
