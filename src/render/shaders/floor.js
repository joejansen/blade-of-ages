import { HEADER, SPRITE_VARYINGS, NOISE } from './common.js';

// The wet floor. Drawn over the plate below its horizon: the plate's own wall
// and sky are mirrored about the horizon line, and everything standing on the
// floor comes from the reflection camera (StageFX), which renders the fight
// upside down about the fighters' ground line.
export const FLOOR_FRAG = `
#define SHADER_NAME BOA_FLOOR_FS
${HEADER}
uniform sampler2D uAlbedo;  // the graded plate
uniform sampler2D uSurface; // the reflection camera's image
uniform vec2 uResolution2;
uniform float uTime;
uniform float uHorizon;     // plate v of the horizon
uniform float uWet;         // 0 dry .. 1 standing water
uniform float uGloss;       // sheen between puddles (polished boards, steel)
uniform float uRain;
uniform float uDrain;
uniform vec3 uSheen;
${SPRITE_VARYINGS}
${NOISE}

// Expanding rings where drops land, as a surface slope.
vec2 ripples(vec2 p) {
  vec2 sum = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    vec2 q = p * (1.0 + fk * 0.55) + fk * 13.7;
    vec2 cell = floor(q);
    vec2 f = fract(q) - 0.5;
    float seed = hash2(cell + fk * 3.1);
    float t = fract(uTime * (0.7 + seed * 0.5) + seed * 9.0);
    float live = step(1.0 - uRain, hash2(cell + floor(uTime * (0.7 + seed * 0.5) + seed * 9.0)));
    vec2 c = f - (vec2(hash2(cell + 4.2), hash2(cell + 8.8)) - 0.5) * 0.4;
    float d = length(c);
    float ring = sin((d - t * 0.5) * 62.0) * smoothstep(0.09, 0.0, abs(d - t * 0.5)) * (1.0 - t);
    sum += c / max(d, 0.001) * ring * live;
  }
  return sum;
}

void main() {
  vec2 uv = outTexCoord;
  float below = uv.y - uHorizon;
  if (below <= 0.0) discard;

  // Perspective floor coordinates, so puddles and rings flatten with distance.
  float t = below / (1.0 - uHorizon);
  float z = 1.0 / (t + 0.16);
  vec2 ground = vec2((uv.x - 0.5) * z * 5.0, z * 3.4);

  float n = fbm(ground * 0.85 + 3.7);
  float level = mix(0.78, 0.34, uWet);
  float puddle = smoothstep(level, level + 0.09, n);
  float film = uGloss * (0.75 + 0.25 * vnoise(ground * vec2(9.0, 2.0)));
  float mirror = max(puddle * min(1.0, uWet * 2.0), film);

  vec2 slope = ripples(ground * 2.2) * uRain * puddle * 1.6;
  slope += (vec2(vnoise(ground * 5.0 + uTime * 0.5), vnoise(ground * 5.0 - uTime * 0.4 + 9.0)) - 0.5) * mix(1.2, 0.35, puddle);
  vec2 off = slope * vec2(0.006, 0.010);

  // Rougher where the film is thin; reflections also smear with distance.
  float blur = mix(0.011, 0.0022, puddle);
  vec2 screen = gl_FragCoord.xy / uResolution2;
  vec3 wall = vec3(0.0);
  vec4 figure = vec4(0.0);
  for (int i = 0; i < 7; i++) {
    float k = (float(i) - 3.0) / 3.0;
    float w = 1.0 - abs(k) * 0.6;
    vec2 j = vec2(k * k * 0.0012, k * blur * (1.0 + t * 2.0));
    wall += texture2D(uAlbedo, vec2(uv.x + off.x + j.x, uHorizon - below * 1.25 + off.y + j.y)).rgb * w;
    figure += texture2D(uSurface, screen + off + j) * w;
  }
  const float NORM = 1.0 / 4.6;
  wall *= NORM;
  figure *= NORM;

  float grazing = mix(0.85, 0.5, t);
  vec3 refl = wall * 1.15 * (1.0 - figure.a) + figure.rgb * 1.25;
  refl += uSheen * (puddle * 0.05 + pow(max(0.0, slope.x + slope.y), 2.0) * 0.5 * puddle);
  refl = mix(refl, vec3(dot(refl, vec3(0.3, 0.59, 0.11))), uDrain);

  float edge = smoothstep(0.0, 0.035, below);
  float a = mirror * grazing * edge;
  // Soaked ground is darker even where it does not mirror.
  float soak = uWet * 0.26 * edge * (1.0 - a);
  gl_FragColor = vec4(refl * a, min(1.0, a * 0.92 + soak)) * outTint.a;
}
`;
