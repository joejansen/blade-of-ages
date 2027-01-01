import * as THREE from 'three';

// What use has done to a fighter's kit, added to a material in its shader:
// scratches, rust, dried blood, dirt, faded dye and rubbed edges, torn hems,
// and strands standing off fur and hair.
//
// The marks are noise in the piece's own space (the aWear attribute that
// Piece.seal() writes), so they stay put on the piece as it moves and cost no
// texture memory. aWear.w is how much dirt that part of the figure gathers:
// boots and hems more than shoulders.

const NOISE = /* glsl */`
float wHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float wNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(wHash(i), wHash(i + vec3(1, 0, 0)), f.x), mix(wHash(i + vec3(0, 1, 0)), wHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(wHash(i + vec3(0, 0, 1)), wHash(i + vec3(1, 0, 1)), f.x), mix(wHash(i + vec3(0, 1, 1)), wHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float wFbm(vec3 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) { sum += amp * wNoise(p); p = p * 2.03 + 11.7; amp *= 0.5; }
  return sum / 0.9375;
}
// A thin line where a noise field crosses a level: a scratch, a crack.
float wLine(float n, float level, float width) {
  float d = abs(n - level);
  float w = max(width, fwidth(n) * 0.75);
  return (1.0 - smoothstep(w * 0.5, w, d)) * min(1.0, width / w * 1.5);
}
`;

const VERTEX_PARS = /* glsl */`
attribute vec4 aWear;
varying vec4 vWear;
varying vec2 vRawUv;
#ifdef FUZZ
  attribute float aShell;
  uniform vec4 uFuzz;
  varying float vShell;
  varying vec3 vFuzzN;
#endif
`;

// Each layer of a coat of strands stands further off the skin, and hangs.
const VERTEX = /* glsl */`
vWear = aWear;
vRawUv = uv;
#ifdef FUZZ
  vShell = aShell;
  vFuzzN = objectNormal;
  transformed += objectNormal * (uFuzz.x * aShell) + vec3(uFuzz.z, -uFuzz.y, 0.0) * (aShell * aShell);
#endif
`;

const FRAGMENT_PARS = /* glsl */`
varying vec4 vWear;
varying vec2 vRawUv;
uniform vec4 uWear;   // scratches, rust, blood, dirt
uniform vec4 uWear2;  // fade, rubbed edges, relief, wounds
uniform float uWet;   // 0 dry .. 1 soaked by rain
float gWearH = 0.0;
float gTorn = 1.0;
#ifdef FRAY
  uniform vec4 uFray; // depth in v, teeth round u, holes, seed
#endif
#ifdef FUZZ
  uniform vec4 uFuzz; // depth, droop, sweep, strands per unit
  uniform vec4 uComb; // strands round u (0: tufts standing off), waves along v, how far locks wander, seed
  varying float vShell;
  varying vec3 vFuzzN;
  float gStrand = 0.5;
#endif
${NOISE}
`;

// Before the alpha test: what is torn away, and which strands are there.
const ALPHA = /* glsl */`
#ifdef FRAY
{
  float t1 = wNoise(vec3(vRawUv.x * uFray.y, uFray.w, 1.3));
  float t2 = wNoise(vec3(vRawUv.x * uFray.y * 3.7, uFray.w, 7.9));
  float tooth = t1 * 0.7 + t2 * 0.3;
  float hem = uFray.x * (0.1 + 1.8 * tooth * tooth);
  float keep = clamp((vRawUv.y - hem) / max(fwidth(vRawUv.y), 1e-5) + 0.5, 0.0, 1.0);
  float low = 1.0 - smoothstep(0.0, 0.8, vRawUv.y);
  float moth = wFbm(vWear.xyz * 0.42 + uFray.w);
  float limit = 1.0 - uFray.z * low * 0.5;
  keep *= 1.0 - smoothstep(limit, limit + 0.015, moth);
  gTorn = smoothstep(hem, hem + uFray.x * 0.6 + 0.03, vRawUv.y) * (1.0 - smoothstep(limit - 0.07, limit, moth));
  diffuseColor.a *= keep;
}
#endif
#ifdef FUZZ
if (uComb.x > 0.0) {
  // Combed hair: every layer is a sheet of strands running root to tip, each
  // with its own strands, so the coat has depth and no layer shows as dots.
  float layer = floor(vShell * 32.0 + 0.5);
  float u = vRawUv.x * uComb.x;
  float wander = wNoise(vec3(u * 0.09, vRawUv.y * uComb.y, layer * 1.7 + uComb.w)) - 0.5;
  float lock = wNoise(vec3(u * 0.022 + 5.0, vRawUv.y * uComb.y * 0.45, uComb.w)) - 0.5;
  float curl = sin(vRawUv.y * uComb.y * 7.0 + layer * 2.1 + floor(u * 0.2) * 1.7) * 0.06 * uComb.z;
  float across = u + wander * (1.6 + uComb.z * 0.35) + lock * uComb.z * 1.5 + curl + layer * 0.37;
  float id = floor(across);
  float rnd = wHash(vec3(id, layer, 3.7 + uComb.w));
  gStrand = rnd;
  if (vShell > 0.0) {
    float d = abs(fract(across) - 0.5) * 2.0;
    // Outer layers are the flyaways: fewer strands, thinner, ending sooner.
    float ends = smoothstep(0.0, 0.22, vRawUv.y - rnd * rnd * vShell * 0.55);
    float w = mix(0.94, 0.34, vShell) * mix(0.5, 1.0, rnd) * ends;
    float fw = max(fwidth(across) * 2.0, 1e-4);
    float cover = clamp((w - d) / fw + 0.5, 0.0, 1.0);
    // Too far off to see a strand: the inner layers close up, the outer go.
    diffuseColor.a *= mix(cover, w + 0.12, clamp(fw - 0.7, 0.0, 1.0));
  }
} else {
  vec3 an = abs(vFuzzN);
  vec2 sp = (an.y > an.x && an.y > an.z) ? vWear.xz : (an.x > an.z ? vWear.yz : vWear.xy);
  sp *= uFuzz.w;
  vec2 cell = floor(sp);
  float rnd = wHash(vec3(cell, 3.7));
  gStrand = rnd;
  if (vShell > 0.0) {
    vec2 f = fract(sp) - 0.5 - (vec2(wHash(vec3(cell, 17.1)), wHash(vec3(cell, 43.3))) - 0.5) * 0.45;
    float len = mix(0.35, 1.0, rnd);
    float taper = 1.0 - vShell / len;
    if (taper <= 0.0 || length(f) > 0.48 * sqrt(taper)) discard;
  }
}
#endif
`;

// After colour, roughness and metalness are read: the wear itself.
const WEAR = /* glsl */`
{
  vec3 wp = vWear.xyz;
  float big = wFbm(wp * 0.15);
  float mid = wFbm(wp * 0.5 + 31.0);
  float fine = wNoise(wp * 3.3 + 7.0);
  vec3 base = diffuseColor.rgb;

  #ifdef FUZZ
    // Strands differ in shade, and the coat is dark at the roots.
    if (uComb.x > 0.0) {
      base *= mix(0.5, 1.1, vShell) * (0.62 + 0.72 * gStrand);
      // Hair shines where it turns away from the eye.
      float turn = 1.0 - abs(dot(normalize(vViewPosition), normalize(vNormal)));
      base += base * turn * turn * 0.8;
    } else {
      base *= mix(0.42, 1.12, vShell) * (0.78 + 0.5 * gStrand);
    }
  #endif

  // Dye faded in patches, and dark with old sweat and damp.
  float fade = uWear2.x * smoothstep(0.42, 0.78, big);
  base = mix(base, vec3(dot(base, vec3(0.3, 0.55, 0.15))) * 1.2 + 0.015, fade * 0.55);
  base *= 1.0 - uWear2.x * 0.4 * smoothstep(0.5, 0.8, wFbm(wp * 0.27 + 17.0));
  // The torn edge of cloth is dark and thin.
  base *= mix(0.45, 1.0, gTorn);

  // Edges rubbed bright: curvature from how the normal turns across a pixel.
  vec3 wn = normalize(vNormal);
  vec3 dpx = dFdx(-vViewPosition);
  vec3 dpy = dFdy(-vViewPosition);
  float curve = (dot(dFdx(wn), dpx) + dot(dFdy(wn), dpy)) / (dot(dpx, dpx) + dot(dpy, dpy) + 1e-5);
  float rubbed = uWear2.y * smoothstep(0.12, 0.6, curve) * (0.45 + 0.8 * mid);
  base = mix(base, base * 1.7 + 0.05, clamp(rubbed, 0.0, 1.0));
  roughnessFactor *= 1.0 - 0.35 * clamp(rubbed, 0.0, 1.0);

  // Scratches: long thin cuts in two directions, in patches.
  if (uWear.x > 0.0) {
    vec3 a = vec3(wp.x * 0.93 - wp.y * 0.37, wp.x * 0.37 + wp.y * 0.93, wp.z);
    vec3 b = vec3(wp.x * 0.8 + wp.y * 0.6, -wp.x * 0.6 + wp.y * 0.8, wp.z + 19.0);
    float s1 = wLine(wNoise(a * vec3(1.7, 0.045, 1.7)), 0.5, 0.01) * smoothstep(0.42, 0.6, wNoise(a * vec3(0.5, 0.2, 0.5) + 3.0));
    float s2 = wLine(wNoise(b * vec3(2.5, 0.07, 2.5)), 0.45, 0.009) * smoothstep(0.5, 0.66, wNoise(b * vec3(0.6, 0.3, 0.6) + 9.0));
    float s3 = wLine(wNoise(wp.yxz * vec3(1.3, 0.04, 1.3) + 40.0), 0.55, 0.013) * smoothstep(0.55, 0.7, mid);
    float scratch = clamp((s1 + s2 + s3) * uWear.x * (0.5 + big), 0.0, 1.0);
    base = mix(base, base * 1.7 + 0.05, scratch * 0.6);
    roughnessFactor = mix(roughnessFactor, min(1.0, roughnessFactor + 0.3), scratch);
    gWearH -= scratch;
    // Dents and hammer marks under them.
    gWearH += (mid - 0.5) * 0.5 * uWear.x;
  }

  // Rust: blooms from the pits outward, orange at the edge, dark in the core.
  if (uWear.y > 0.0) {
    float field = big * 0.5 + mid * 0.4 + fine * 0.1;
    float rust = smoothstep(0.76 - uWear.y * 0.42, 0.9 - uWear.y * 0.42, field);
    float core = smoothstep(0.8 - uWear.y * 0.42, 0.96 - uWear.y * 0.42, field);
    vec3 tint = mix(vec3(0.2, 0.082, 0.03), vec3(0.06, 0.026, 0.014), core) * (0.65 + 0.7 * fine);
    base = mix(base, tint, rust * 0.92);
    roughnessFactor = mix(roughnessFactor, 1.0, rust);
    metalnessFactor *= 1.0 - rust * 0.92;
    gWearH += rust * (fine - 0.75) * 1.4;
  }

  // Dirt: heaviest where the figure meets the ground, caked in patches.
  float soil = clamp(uWear.w * vWear.w, 0.0, 1.0);
  if (soil > 0.0) {
    float dirt = smoothstep(0.78 - soil, 1.05 - soil, mid * 0.62 + fine * 0.18 + big * 0.2);
    vec3 mud = mix(vec3(0.032, 0.024, 0.017), vec3(0.082, 0.065, 0.046), fine);
    base = mix(base, mud, dirt * 0.8);
    roughnessFactor = mix(roughnessFactor, 1.0, dirt);
    metalnessFactor *= 1.0 - dirt * 0.9;
    gWearH += dirt * (fine - 0.3) * 0.8;
  }

  // Blood: a spray of drops round a soaked patch that has run downward. Old
  // blood is brown and dull; wounds taken this fight are red and wet.
  float gore = uWear.z + uWear2.w;
  if (gore > 0.0) {
    float region = wFbm(wp * 0.1 + 90.0);
    float near = smoothstep(0.7 - gore * 0.2, 0.82 - gore * 0.2, region);
    float soaked = smoothstep(0.8 - gore * 0.2, 0.87 - gore * 0.2, region);
    float drops = smoothstep(0.7, 0.76, wNoise(wp * 1.9 + 50.0)) + smoothstep(0.74, 0.78, wNoise(wp * 4.3 + 70.0));
    float runs = smoothstep(0.6, 0.68, wNoise(vec3(wp.x * 1.5, wp.y * 0.16, wp.z * 1.5) + 120.0)) * smoothstep(0.6, 0.78, region + gore * 0.18);
    float blood = clamp(max(soaked, near * min(1.0, drops + runs)), 0.0, 1.0);
    float fresh = uWear2.w / max(gore, 1e-4);
    vec3 stain = mix(vec3(0.075, 0.012, 0.008), vec3(0.2, 0.007, 0.007), fresh) * (0.6 + 0.8 * fine);
    base = mix(base, stain, blood * 0.93);
    roughnessFactor = mix(roughnessFactor, mix(0.7, 0.22, fresh), blood);
    metalnessFactor *= 1.0 - blood;
    gWearH += blood * 0.4;
  }

  // Rain: cloth, hide, hair and skin darken as they soak, and everything
  // shines where the water sheets on it.
  if (uWet > 0.0) {
    base *= 1.0 - 0.28 * uWet * (1.0 - metalnessFactor);
    float sheet = uWet * (0.5 + 0.5 * smoothstep(0.3, 0.7, wNoise(vec3(wp.x * 1.4, wp.y * 0.3, wp.z * 1.4) + 200.0)));
    // Wet metal is only a little brighter than dry: a mirror would blow out.
    float slick = max(roughnessFactor * mix(0.42, 0.8, metalnessFactor), 0.24);
    roughnessFactor = mix(roughnessFactor, min(roughnessFactor, slick), sheet);
  }

  diffuseColor.rgb = base;
}
`;

// After the normal map: the wear's own relief, as a bump.
const RELIEF = /* glsl */`
{
  vec3 sx = normalize(dFdx(-vViewPosition));
  vec3 sy = normalize(dFdy(-vViewPosition));
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 grad = sign(det) * (dFdx(gWearH) * r1 + dFdy(gWearH) * r2);
  normal = normalize(abs(det) * normal - grad * uWear2.z);
}
`;

// Each torn hem is torn differently.
let torn = 0;

// How wet the fighters are, 0..1: the stage sets it from its weather.
export const soak = { value: 0 };

// Adds wear to a MeshStandardMaterial and returns it.
//   scratches, rust, blood, dirt, fade, edge: 0..1 each.
//   fray:  { depth, teeth, holes } tears the hem (v = 0) and eats holes above it.
//   fuzz:  { depth, droop, sweep, density, layers } a coat of strands (Piece.seal()).
//          With comb (strands round the form), wave and clump it is hair lying
//          along the form from v = 1 to its ends at v = 0.
//   wounds: how much fresh blood a beaten fighter shows on this (see setWounds).
export function detail(material, {
  scratches = 0, rust = 0, blood = 0, dirt = 0, fade = 0, edge = 0, relief = 0.35, wounds = 0, fray = null, fuzz = null,
} = {}) {
  const uniforms = {
    uWear: { value: new THREE.Vector4(scratches, rust, blood, dirt) },
    uWear2: { value: new THREE.Vector4(fade, edge, relief, 0) },
    uWet: soak,
  };
  material.defines = { ...material.defines };
  if (fray) {
    uniforms.uFray = { value: new THREE.Vector4(fray.depth ?? 0.1, fray.teeth ?? 26, fray.holes ?? 0, fray.seed ?? (torn += 7.3)) };
    material.defines.FRAY = '';
    material.alphaTest = 0.5;
    material.alphaToCoverage = true;
    material.side = THREE.DoubleSide;
  }
  if (fuzz) {
    uniforms.uFuzz = { value: new THREE.Vector4(fuzz.depth ?? 1.2, fuzz.droop ?? 0.4, fuzz.sweep ?? 0, fuzz.density ?? 2) };
    uniforms.uComb = { value: new THREE.Vector4(fuzz.comb ?? 0, fuzz.wave ?? 3, fuzz.clump ?? 5, torn += 3.1) };
    material.defines.FUZZ = '';
    if (fuzz.comb) {
      material.alphaTest = 0.5;
      material.alphaToCoverage = true;
    }
    material.userData.fuzz = { layers: fuzz.layers ?? 7 };
  }
  material.userData.wear = { uniforms, wounds };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
      .replace('#include <alphatest_fragment>', `${ALPHA}\n#include <alphatest_fragment>`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${WEAR}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${RELIEF}`);
  };
  material.customProgramCacheKey = () => 'fighter-detail';
  return material;
}

// How beaten a fighter is, 0..1: fresh blood on every material that takes it.
export function setWounds(materials, k) {
  for (const material of materials) {
    const wear = material.userData.wear;
    if (wear) wear.uniforms.uWear2.value.w = wear.wounds * k;
  }
}
