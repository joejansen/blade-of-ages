import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// The air and the final look of a 3D stage, as two passes over the rendered
// frame. Both assume the fight camera: it looks straight down -z and never
// turns, so a pixel's ray comes straight from the frustum (fightCamera.js).

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

export const NOISE = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }`;

// How many lights can glow in the air at once.
export const GLOWS = 4;

// Fog with volume. Each pixel's ray is walked from the eye to the surface the
// depth buffer found, in closed form:
//  - mist that thins with height, so it pools on the ground, hazes the
//    horizon and leaves the upper sky clear, drifting in slow wisps;
//  - light scattered toward the eye from each fire. A ray that stops at a
//    fighter gathers less of it than one that runs on behind, so figures
//    stand dark against the glow and the light has a shape in the air.
const AIR = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uEye: { value: new THREE.Vector3() },
    // Frustum at the near plane: left, right, bottom, top.
    uFrustum: { value: new THREE.Vector4() },
    uClip: { value: new THREE.Vector2(1, 2) },
    uFog: { value: new THREE.Color(0x3a3f5c) },
    uSun: { value: new THREE.Color(0x8a5a4a) },
    uToSun: { value: new THREE.Vector3(-1, 0, 0) },
    uDensity: { value: 0 },
    uHeight: { value: 300 },
    uGlow: { value: new THREE.Color(0, 0, 0) },
    uLights: { value: Array.from({ length: GLOWS }, () => new THREE.Vector4()) },
    uTime: { value: 0 },
    uDim: { value: 1 },
    uDrain: { value: 0 },
  },
  vertexShader: VERTEX,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform sampler2D tDepth;
    uniform vec3 uEye; uniform vec4 uFrustum; uniform vec2 uClip;
    uniform vec3 uFog; uniform vec3 uSun; uniform vec3 uToSun; uniform vec3 uGlow;
    uniform float uDensity; uniform float uHeight; uniform float uTime; uniform float uDim; uniform float uDrain;
    uniform vec4 uLights[${GLOWS}];
    varying vec2 vUv;
    ${NOISE}
    void main() {
      vec3 scene = texture2D(tDiffuse, vUv).rgb;
      float ndc = texture2D(tDepth, vUv).x * 2.0 - 1.0;
      float depth = 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - ndc * (uClip.y - uClip.x));
      vec3 ray = vec3(mix(uFrustum.x, uFrustum.y, vUv.x), mix(uFrustum.z, uFrustum.w, vUv.y), -uClip.x) / uClip.x;
      float reach = min(depth * length(ray), 9000.0);
      vec3 dir = normalize(ray);
      vec3 end = uEye + dir * reach;

      // Mist: density falls off with height; integrate it along the ray.
      float climb = (end.y - uEye.y) / uHeight;
      float base = exp(-max(uEye.y, 0.0) / uHeight);
      float mean = abs(climb) < 0.001 ? base : base * (1.0 - exp(-climb)) / climb;
      vec2 drift = end.xz * 0.0014 + vec2(uTime * 0.013, uTime * 0.005);
      float wisps = 0.55 + 0.9 * vnoise(drift) * vnoise(drift * 2.3 + 7.0) + 0.25 * vnoise(drift * 6.0 - uTime * 0.03);
      float fog = 1.0 - exp(-uDensity * reach * mean * wisps);
      vec3 air = mix(uFog, uSun, pow(max(dot(dir, uToSun), 0.0), 3.0) * 0.7);

      // Firelight in the air.
      vec3 glow = vec3(0.0);
      for (int i = 0; i < ${GLOWS}; i++) {
        vec3 q = uEye - uLights[i].xyz;
        float b = dot(dir, q);
        float s = inversesqrt(max(dot(q, q) - b * b, 900.0));
        glow += uGlow * uLights[i].w * s * (atan((reach + b) * s) - atan(b * s));
      }
      glow *= uDensity * 4000.0;

      // The arena dims and drains for a KO or a special; its air goes with it.
      vec3 haze = mix(air, vec3(dot(air, vec3(0.299, 0.587, 0.114))), uDrain) * uDim;
      glow = mix(glow, vec3(dot(glow, vec3(0.299, 0.587, 0.114))), uDrain) * uDim;
      gl_FragColor = vec4(mix(scene, haze, fog) + glow, 1.0);
    }`,
};

export class AirPass extends ShaderPass {
  constructor() {
    super(AIR);
    // Cloning a shader shares the vectors in an array uniform; take our own.
    this.uniforms.uLights.value = Array.from({ length: GLOWS }, () => new THREE.Vector4());
  }

  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  }
}

// The grade, on the finished picture: cool shadows against warm highlights,
// a little more contrast and colour, grain, and a vignette. Rain takes the
// warmth and the colour back out.
export const GRADE = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.42 }, uTime: { value: 0 }, uRain: { value: 0 } },
  vertexShader: VERTEX,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uVignette; uniform float uTime; uniform float uRain;
    varying vec2 vUv;
    ${NOISE}
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= mix(vec3(0.93, 0.99, 1.09), vec3(1.08, 1.0, 0.91), smoothstep(0.1, 0.7, luma));
      c = (c - 0.5) * 1.1 + 0.5;
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, mix(1.14, 0.8, uRain));
      c *= mix(vec3(1.0), vec3(0.93, 0.98, 1.05), uRain);
      c = max(c, 0.0) * 0.975 + 0.012;
      vec2 p = vUv - 0.5;
      c *= mix(1.0 - uVignette, 1.0, 1.0 - smoothstep(0.25, 0.85, length(p * vec2(1.0, 0.82))));
      c += (hash(vUv * vec2(1280.0, 720.0) + fract(uTime * 7.0) * 311.0) - 0.5) * 0.028;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

// What a reflective floor adds to its own shading: the stage as a mirror at
// ground level sees it (Stage3D renders that every frame), strongest at a
// glancing angle and where the surface is smooth or holds standing water.
export const MIRROR_UNIFORMS = 'uniform sampler2D tMirror; uniform float uWet; uniform vec2 uMirrorSize;';
export const MIRROR_FRAGMENT = `
  {
    vec3 toEye = normalize(vViewPosition);
    float fresnel = 0.04 + 0.96 * pow(1.0 - saturate(dot(normal, toEye)), 4.0);
    vec3 ground = cameraPosition - vViewPosition;
    float puddle = uWet * smoothstep(0.42, 0.58, vnoise(ground.xz * 0.0042) * 0.7 + vnoise(ground.xz * 0.013) * 0.3);
    float gloss = mix(pow(1.0 - roughnessFactor, 1.5), 0.96, puddle);
    vec2 at = gl_FragCoord.xy / uMirrorSize;
    at = vec2(at.x, 1.0 - at.y) + normal.xz * vec2(0.02, 0.045) * mix(1.0, 0.1, puddle);
    vec3 seen = texture2D(tMirror, at, (1.0 - gloss) * 5.0).rgb;
    outgoingLight = outgoingLight * (1.0 - 0.4 * puddle) + seen * fresnel * gloss * mix(0.7, 1.3, uWet);
  }`;
