import { HEADER, NOISE } from './common.js';

const POST = `
${HEADER}
uniform sampler2D uMainSampler;
varying vec2 outTexCoord;
`;

// Keep only what is brighter than the stage's threshold, with a soft knee.
export const BRIGHT_FRAG = `
#define SHADER_NAME BOA_BRIGHT_FS
${POST}
uniform vec2 uTexel;
uniform float uThreshold;
void main() {
  vec3 c = vec3(0.0);
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(-0.5, -0.5)).rgb;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(0.5, -0.5)).rgb;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(-0.5, 0.5)).rgb;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(0.5, 0.5)).rgb;
  c *= 0.25;
  float peak = max(c.r, max(c.g, c.b));
  float k = smoothstep(uThreshold - 0.12, uThreshold + 0.2, peak);
  gl_FragColor = vec4(c * k, 1.0);
}
`;

// Dual-filter blur: halve repeatedly, then widen back up.
export const DOWN_FRAG = `
#define SHADER_NAME BOA_DOWN_FS
${POST}
uniform vec2 uTexel;
void main() {
  vec3 c = texture2D(uMainSampler, outTexCoord).rgb * 4.0;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(1.0, 1.0)).rgb;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(-1.0, 1.0)).rgb;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(-1.0, -1.0)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}
`;

export const UP_FRAG = `
#define SHADER_NAME BOA_UP_FS
${POST}
uniform sampler2D uDetail;
uniform vec2 uTexel;
void main() {
  vec3 c = vec3(0.0);
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(-2.0, 0.0)).rgb;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(2.0, 0.0)).rgb;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(0.0, -2.0)).rgb;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(0.0, 2.0)).rgb;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(1.0, 1.0)).rgb * 2.0;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(-1.0, 1.0)).rgb * 2.0;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(1.0, -1.0)).rgb * 2.0;
  c += texture2D(uMainSampler, outTexCoord + uTexel * vec2(-1.0, -1.0)).rgb * 2.0;
  gl_FragColor = vec4(c / 12.0 * 0.62 + texture2D(uDetail, outTexCoord).rgb * 0.5, 1.0);
}
`;

// Light streaming from one source, broken by whatever stands in front of it.
export const RAYS_FRAG = `
#define SHADER_NAME BOA_RAYS_FS
${POST}
uniform vec2 uSource;
void main() {
  vec2 stepv = (uSource - outTexCoord) / 28.0;
  vec2 p = outTexCoord;
  vec3 sum = vec3(0.0);
  float w = 1.0;
  for (int i = 0; i < 28; i++) {
    p += stepv * 0.92;
    sum += texture2D(uMainSampler, clamp(p, 0.0, 1.0)).rgb * w;
    w *= 0.95;
  }
  gl_FragColor = vec4(sum / 15.0, 1.0);
}
`;

// Bloom, rays and the final grade.
export const GRADE_FRAG = `
#define SHADER_NAME BOA_GRADE_FS
${POST}
uniform sampler2D uBloomMap;
uniform sampler2D uRaysMap;
uniform float uBloom;
uniform float uRays;
uniform float uExposure;
uniform float uContrast;
uniform float uSaturation;
uniform vec3 uShadowTint;
uniform vec3 uLightTint;
uniform float uTime;
${NOISE}
void main() {
  vec4 scene = texture2D(uMainSampler, outTexCoord);
  vec3 c = scene.rgb;
  vec3 bloom = texture2D(uBloomMap, outTexCoord).rgb;
  vec3 rays = texture2D(uRaysMap, outTexCoord).rgb;
  // Screen, not add: glare never flattens what it falls on to solid white.
  vec3 glare = min(bloom * uBloom + rays * uRays, 0.7);
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - glare);

  c *= uExposure;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  // Contrast about a dark pivot, then a shoulder that rolls highlights off.
  c = max(vec3(0.0), mix(vec3(0.24), c, uContrast));
  c = mix(c, 0.72 + (1.0 - exp(-(c - 0.72) / 0.28)) * 0.28, step(0.72, c));
  c = mix(vec3(l), c, uSaturation);
  // Split tone: one hue in the shadows, another in the lights.
  float s = smoothstep(0.0, 0.75, l);
  c *= mix(uShadowTint, uLightTint, s);
  c += (hash2(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0) * max(scene.a, step(0.001, l));
}
`;
