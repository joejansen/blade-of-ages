import { HEADER, SPRITE_VARYINGS, NOISE, MAX_LIGHTS } from './common.js';

// Fog and rain between the layers of a stage. Fog is marched through a few
// drifting noise slices front to back, each lit by the stage's lights, so
// braziers bloom into it and it thins and thickens as it moves. One quad
// sits behind the fighters (uLayer 0), one in front (uLayer 1).
export const ATMOSPHERE_FRAG = `
#define SHADER_NAME BOA_ATMOSPHERE_FS
${HEADER}
#define LIGHTS ${MAX_LIGHTS}
uniform float uTime;
uniform float uLayer;
uniform vec4 uQuad;        // world x, y, width, height of the quad
uniform float uHorizon;    // world y
uniform vec4 uFog;         // rgb, density
uniform vec4 uShaft;       // rgb, strength
uniform float uRain;
uniform vec3 uRainColor;
uniform float uSlant;
uniform vec4 uRainRect;    // world x0, y0, x1, y1 the far rain is seen through
uniform float uDrain;
uniform vec4 uLightWorld[LIGHTS]; // x, y, height, radius
uniform vec4 uLightColor[LIGHTS];
${SPRITE_VARYINGS}
${NOISE}

float streaks(vec2 p, float cell, float len, float speed, float amount, float width) {
  p.x += p.y * uSlant;
  float col = floor(p.x / cell);
  float r = hash1(col + cell);
  float y = p.y / len - uTime * speed * (0.85 + 0.3 * r) + r * 31.0;
  float row = floor(y);
  float f = fract(y);
  float h = hash2(vec2(col, row));
  float x = (fract(p.x / cell) - 0.2 - 0.6 * hash2(vec2(row, col))) * cell;
  float body = smoothstep(0.0, 0.45, f) * smoothstep(1.0, 0.93, f);
  return step(1.0 - amount, h) * smoothstep(width, width * 0.2, abs(x)) * body * (0.5 + 0.5 * h);
}

void main() {
  vec2 p = uQuad.xy + outTexCoord * uQuad.zw;

  vec3 lamps = vec3(0.0);
  for (int i = 0; i < LIGHTS; i++) {
    vec4 l = uLightWorld[i];
    if (l.w < 1.0) continue;
    float d = distance(p, l.xy) / (l.w * 1.1);
    float att = clamp(1.0 - d, 0.0, 1.0);
    lamps += uLightColor[i].rgb * att * att * att;
  }

  vec3 scatter = vec3(0.0);
  float through = 1.0;
  float low = smoothstep(uHorizon - 330.0, uHorizon + 40.0, p.y);
  float density = uFog.a * mix(1.0, 0.4, uLayer);
  for (int i = 0; i < 3; i++) {
    float k = float(i) + uLayer * 3.0;
    vec2 q = p * vec2(0.0021, 0.0052) * (1.0 + k * 0.45);
    q += vec2(uTime * (0.022 + 0.014 * k) * (mod(k, 2.0) < 0.5 ? 1.0 : -0.8), k * 5.1 - uTime * 0.008);
    float n = fbm(q);
    float d = (0.16 + 0.84 * low) * smoothstep(0.28, 0.78, n) * density * 0.42;
    scatter += through * d * (uFog.rgb + lamps * 0.9);
    through *= 1.0 - d;
  }
  // Even, unbroken haze close round a flame.
  scatter += lamps * density * 0.05;

  if (uShaft.a > 0.0 && uLayer < 0.5) {
    float across = p.x * 0.94 + p.y * 0.34;
    float beam = pow(vnoise(vec2(across * 0.0105, uTime * 0.05)), 3.0) + 0.6 * pow(vnoise(vec2(across * 0.031 + 9.0, uTime * 0.09)), 4.0);
    float dust = 0.7 + 0.3 * fbm(p * 0.006 + uTime * 0.03);
    scatter += uShaft.rgb * uShaft.a * beam * dust * smoothstep(760.0, 120.0, p.y);
  }

  float rain = 0.0;
  if (uRain > 0.0) {
    if (uLayer < 0.5) {
      vec2 inside = step(uRainRect.xy, p) * step(p, uRainRect.zw);
      rain = streaks(p, 7.0, 62.0, 9.0, 0.30 * uRain, 0.7) * 0.3 + streaks(p + 90.0, 13.0, 104.0, 8.0, 0.28 * uRain, 0.95) * 0.42;
      rain *= inside.x * inside.y;
    } else {
      rain = streaks(p, 34.0, 200.0, 7.0, 0.22 * uRain, 1.1) * 0.42 + streaks(p + 300.0, 83.0, 330.0, 6.0, 0.16 * uRain, 1.7) * 0.3;
    }
  }
  vec3 color = scatter + rain * (uRainColor * 0.55 + lamps * 0.8);
  color = mix(color, vec3(dot(color, vec3(0.3, 0.59, 0.11))), uDrain);
  // Half a step of noise, or the slow gradients band.
  color += (hash2(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
  gl_FragColor = vec4(max(color, 0.0), 1.0 - through) * outTint.a;
}
`;
