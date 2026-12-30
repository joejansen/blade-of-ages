import { HEADER, SPRITE_VARYINGS, MAX_LIGHTS } from './common.js';

// Metal/roughness shading for sprites, from the packed surface texture baked
// in relief.js. The tangent frame comes from the screen-space derivatives of
// the texture coordinates, so rotation, mirroring and the upside-down
// reflection camera all light correctly without per-sprite uniforms.
export const PBR_FRAG = `#extension GL_OES_standard_derivatives : enable
#define SHADER_NAME BOA_PBR_FS
${HEADER}
#define LIGHTS ${MAX_LIGHTS}
uniform sampler2D uAlbedo;
uniform sampler2D uSurface;
uniform vec3 uSky;
uniform vec3 uGround;
uniform vec3 uKeyDir;
uniform vec3 uKeyColor;
uniform float uWet;
uniform vec4 uLightPos[LIGHTS];   // x, y (GL pixels), height, radius
uniform vec4 uLightColor[LIGHTS]; // rgb * intensity
// x normal strength, y specular strength, z how much of the painted light to
// keep, w drain to monochrome
uniform vec4 uMat;
${SPRITE_VARYINGS}

float ggx(float NoH, float a) {
  float a2 = a * a;
  float d = NoH * NoH * (a2 - 1.0) + 1.0;
  return a2 / (3.14159 * d * d);
}

vec3 specular(vec3 N, vec3 L, vec3 F0, float rough) {
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float NoL = max(dot(N, L), 0.0);
  float NoH = max(dot(N, H), 0.0);
  float VoH = max(H.z, 0.0);
  float a = max(rough * rough, 0.03);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - VoH, 5.0);
  float k = (rough + 1.0) * (rough + 1.0) * 0.125;
  float vis = 1.0 / ((NoL * (1.0 - k) + k) * (max(N.z, 0.05) * (1.0 - k) + k) * 4.0);
  return F * min(ggx(NoH, a) * vis, 6.0) * NoL;
}

void main() {
  vec4 tex = texture2D(uAlbedo, outTexCoord);
  vec2 T = vec2(dFdx(outTexCoord.x), dFdy(outTexCoord.x));
  vec2 B = vec2(dFdx(outTexCoord.y), dFdy(outTexCoord.y));
  vec4 tint = vec4(outTint.bgr, outTint.a);

  if (outTintEffect > 0.5) {
    // Hit flash: solid colour, unlit, held under the bloom threshold so a
    // struck fighter stays a silhouette instead of a ball of light.
    gl_FragColor = vec4(mix(tex.rgb, tint.rgb * tint.a, tex.a) * 0.7, tex.a * tint.a);
    return;
  }
  if (tex.a < 0.004) discard;

  vec4 s = texture2D(uSurface, outTexCoord);
  vec2 nt = (s.rg * 255.0 - 128.0) / 127.0 * uMat.x;
  vec2 nxy = nt.x * T / max(length(T), 1e-7) + nt.y * B / max(length(B), 1e-7);
  vec3 N = normalize(vec3(nxy, sqrt(max(0.06, 1.0 - dot(nxy, nxy)))));

  vec3 albedo = pow(tex.rgb / tex.a * tint.rgb, vec3(2.2));
  float emissive = smoothstep(0.62, 0.95, s.a);
  // uMat.z > 0.5 is a painted plate: nothing in it is metal, and its alpha
  // is a plain glow mask.
  float painted = step(0.5, uMat.z);
  emissive = mix(emissive, s.a, painted);
  float metal = smoothstep(0.08, 0.42, s.a) * (1.0 - emissive) * (1.0 - painted);
  float rough = s.b;

  // Rain: soaked cloth darkens, everything gets slicker on its upper faces.
  float wet = uWet * (0.35 + 0.65 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * uMat.y;
  rough = clamp(mix(rough, 0.2, wet * 0.55), 0.1, 1.0);
  albedo *= 1.0 - 0.22 * wet * (1.0 - metal);

  // Painted metal is drawn dark; lift it to a plausible reflectance, but pull
  // it toward grey so bronze gleams instead of glowing yellow.
  vec3 sheen = mix(albedo, vec3(dot(albedo, vec3(0.3, 0.59, 0.11))), 0.35);
  vec3 F0 = mix(vec3(0.04), min(sheen * 2.0 + 0.05, vec3(0.8)), metal);

  // Sky/ground ambient and one distant key light.
  vec3 hemi = mix(uGround, uSky, N.y * 0.5 + 0.5);
  float key = max(dot(N, uKeyDir), 0.0);
  vec3 light = mix(hemi + uKeyColor * key, vec3(1.0), uMat.z);
  vec3 spec = specular(N, uKeyDir, F0, rough) * uKeyColor;

  // Image-based term stand-in: the same sky and ground, seen in the surface,
  // with a bright band at the horizon that slides as the plate turns.
  vec3 R = vec3(2.0 * N.z * N.xy, 2.0 * N.z * N.z - 1.0);
  vec3 env = mix(uGround, uSky * 1.25, smoothstep(-0.35, 0.6, R.y));
  env += uKeyColor * exp(-abs(R.y - 0.3) * 7.0) * 0.6;
  float fres = pow(1.0 - N.z, 4.0);
  spec += env * (F0 + (1.0 - F0) * fres * 0.5 * (1.0 - rough)) * (1.0 - rough * 0.75);

  vec3 lamps = vec3(0.0);
  for (int i = 0; i < LIGHTS; i++) {
    vec4 lp = uLightPos[i];
    if (lp.w < 1.0) continue;
    vec2 d = lp.xy - gl_FragCoord.xy;
    float r2 = dot(d, d) / (lp.w * lp.w);
    float att = clamp(1.0 - r2, 0.0, 1.0);
    att = att * att / (1.0 + 5.0 * r2);
    vec3 L = normalize(vec3(d, lp.z));
    vec3 c = uLightColor[i].rgb * att;
    lamps += c * (max(dot(N, L), 0.0) * 0.85 + 0.15);
    spec += specular(N, L, F0, rough) * c;
  }

  // Lamps saturate: standing next to one, or two at once, never burns out.
  light += lamps / (1.0 + 0.45 * max(lamps.r, max(lamps.g, lamps.b)));

  vec3 color = albedo * (1.0 - metal * 0.45) * light + spec * uMat.y;
  color = mix(color, albedo * 2.2 + 0.06 * tint.rgb, emissive);
  color = pow(color, vec3(1.0 / 2.2));
  color = mix(color, vec3(dot(color, vec3(0.3, 0.59, 0.11))) * 0.8, uMat.w);

  float alpha = tex.a * tint.a;
  gl_FragColor = vec4(min(color, 1.0) * alpha, alpha);
}
`;
