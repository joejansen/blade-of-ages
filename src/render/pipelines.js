import Phaser from 'phaser';
import { fx } from './fxState.js';
import { SURFACE_FLAT } from './relief.js';
import { MAX_LIGHTS } from './shaders/common.js';
import { PBR_FRAG } from './shaders/pbr.js';
import { FLOOR_FRAG } from './shaders/floor.js';
import { ATMOSPHERE_FRAG } from './shaders/atmosphere.js';
import { BRIGHT_FRAG, DOWN_FRAG, UP_FRAG, RAYS_FRAG, GRADE_FRAG } from './shaders/post.js';

const { WebGLPipeline } = Phaser.Renderer.WebGL;
const { MultiPipeline, PostFXPipeline } = Phaser.Renderer.WebGL.Pipelines;

export const PBR = 'BoaPBR';
export const FLOOR = 'BoaFloor';
export const ATMOSPHERE = 'BoaAtmosphere';
export const GRADE = 'BoaGrade';
export const MIRROR = 'BoaMirror';

const DEFAULT_MATERIAL = [1, 1, 0, 0];
const NO_LIGHTS = new Float32Array(MAX_LIGHTS * 4);

// Upload surface data (relief.js) as a raw texture: a canvas would
// premultiply its alpha and corrupt the packing.
export function uploadSurface(renderer, data, w, h) {
  const gl = renderer.gl;
  return renderer.createTexture2D(0, gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.RGBA, data, w, h, false);
}

// Sprites drawn with a second texture on unit 1. The batch breaks whenever
// the texture pair or the object's own uniforms change.
class PairedPipeline extends MultiPipeline {
  boot() {
    // Skip MultiPipeline.boot: it fills a sampler array these shaders lack.
    WebGLPipeline.prototype.boot.call(this);
    this.set1i('uAlbedo', 0);
    this.set1i('uSurface', 1);
  }

  onRender(scene, camera) {
    this.stage = scene.stageFX ?? null;
    this.lastObject = null;
    this.prepare(this.stage, camera);
  }

  prepare() {}
  companion() { return this.renderer.whiteTexture; }
  objectUniforms() {}

  pair(texture, gameObject) {
    const second = this.companion(gameObject);
    const own = this.objectKey ? this.objectKey(gameObject) : null;
    if (this.currentBatch === null || this.currentTexture !== texture || this.currentSecond !== second || own !== this.lastObject) {
      this.flush();
      if (own !== this.lastObject) {
        this.lastObject = own;
        this.objectUniforms(own);
      }
      this.createBatch(texture);
      this.addTextureToBatch(second);
      this.currentSecond = second;
    }
    return 0;
  }

  setGameObject(gameObject, frame = gameObject.frame) {
    return this.pair(frame.source.glTexture, gameObject);
  }

  setTexture2D(texture = this.renderer.whiteTexture, gameObject) {
    return this.pair(texture, gameObject);
  }
}

class PBRPipeline extends PairedPipeline {
  constructor(game) {
    super({ game, fragShader: PBR_FRAG });
    this.flat = uploadSurface(game.renderer, new Uint8Array(SURFACE_FLAT), 1, 1);
  }

  prepare(stage, camera) {
    if (!stage) return this.#unlit();
    const { env } = stage;
    this.set3fv('uSky', env.sky);
    this.set3fv('uGround', env.ground);
    this.set3fv('uKeyDir', env.keyDir);
    this.set3fv('uKeyColor', env.keyColor);
    this.set1f('uWet', env.wet);
    this.set4fv('uLightPos', stage.lightsFor(camera));
    this.set4fv('uLightColor', stage.lightColors);
  }

  // A scene without a stage of its own: even studio light.
  #unlit() {
    this.set3fv('uSky', [0.75, 0.75, 0.78]);
    this.set3fv('uGround', [0.35, 0.33, 0.32]);
    this.set3fv('uKeyDir', [-0.4, 0.6, 0.69]);
    this.set3fv('uKeyColor', [0.7, 0.7, 0.72]);
    this.set1f('uWet', 0);
    this.set4fv('uLightPos', NO_LIGHTS);
    this.set4fv('uLightColor', NO_LIGHTS);
  }

  companion(gameObject) {
    return gameObject?.texture?.surface ?? this.flat;
  }

  objectKey(gameObject) { return gameObject?.fxMaterial ?? DEFAULT_MATERIAL; }
  objectUniforms(material) { this.set4fv('uMat', material); }
}

class FloorPipeline extends PairedPipeline {
  constructor(game) { super({ game, fragShader: FLOOR_FRAG }); }

  prepare(stage) {
    if (!stage?.floor) return;
    const { floor, env } = stage;
    this.set2f('uResolution2', this.renderer.width, this.renderer.height);
    this.set1f('uTime', stage.time);
    this.set1f('uHorizon', floor.horizonV);
    this.set1f('uWet', env.wet);
    this.set1f('uGloss', floor.gloss);
    this.set1f('uRain', env.nearRain);
    this.set1f('uDrain', stage.drain);
    this.set3fv('uSheen', env.keyColor);
  }

  companion() {
    return this.stage?.mirrorTexture() ?? this.renderer.blankTexture?.source?.[0]?.glTexture ?? this.renderer.whiteTexture;
  }
}

class AtmospherePipeline extends PairedPipeline {
  constructor(game) { super({ game, fragShader: ATMOSPHERE_FRAG }); }

  prepare(stage) {
    if (!stage) return;
    const { env } = stage;
    this.set1f('uTime', stage.time);
    this.set1f('uHorizon', stage.horizon);
    this.set4fv('uFog', env.fog);
    this.set4fv('uShaft', env.shaft);
    this.set3fv('uRainColor', env.rainColor);
    this.set1f('uSlant', env.slant);
    this.set4fv('uRainRect', env.rainRect);
    this.set1f('uDrain', stage.drain);
    this.set4fv('uLightWorld', stage.lightWorld);
    this.set4fv('uLightColor', stage.lightColors);
  }

  objectKey(gameObject) { return gameObject; }
  objectUniforms(quad) {
    if (!quad) return;
    const { env } = this.stage;
    this.set1f('uLayer', quad.fxLayer);
    this.set1f('uRain', quad.fxLayer ? env.nearRain : env.rain);
    this.set4f('uQuad', quad.x - quad.displayWidth / 2, quad.y - quad.displayHeight / 2, quad.displayWidth, quad.displayHeight);
  }
}

// Leaves the camera's image in its render target instead of on screen.
class MirrorPipeline extends PostFXPipeline {
  constructor(game) {
    super({ game, renderTarget: [{ scale: 1, autoResize: true }] });
  }

  onDraw() {
    this.renderer.popFramebuffer(false, false);
  }

  get texture() { return this.renderTargets[0].texture; }
}

const target = scale => ({ scale, autoResize: true });

class GradePipeline extends PostFXPipeline {
  constructor(game) {
    super({
      game,
      renderTarget: [target(1), target(0.5), target(0.25), target(0.125), target(0.0625), target(0.125), target(0.25), target(0.5), target(0.25)],
      shaders: [
        { name: 'bright', fragShader: BRIGHT_FRAG },
        { name: 'down', fragShader: DOWN_FRAG },
        { name: 'up', fragShader: UP_FRAG },
        { name: 'rays', fragShader: RAYS_FRAG },
        { name: 'grade', fragShader: GRADE_FRAG },
      ],
    });
  }

  pass(shader, source, dest, texelOf = source) {
    this.set2f('uTexel', 1 / texelOf.width, 1 / texelOf.height, shader);
    this.bindAndDraw(source, dest, true, true, shader);
  }

  onDraw(scene) {
    const stage = this.gameObject?.scene?.stageFX;
    const [bright, down, up, rays, grade] = this.shaders;
    const [, half, quarter, eighth, sixteenth, eighthUp, quarterUp, halfUp, raysTarget] = this.renderTargets;
    const look = stage?.grade ?? DEFAULT_GRADE;
    this.renderer.setBlendMode(Phaser.BlendModes.NORMAL);

    this.set1f('uThreshold', look.threshold, bright);
    this.pass(bright, scene, half);
    this.pass(down, half, quarter);
    this.pass(down, quarter, eighth);
    this.pass(down, eighth, sixteenth);
    this.set1i('uDetail', 1, up);
    const widen = (from, detail, to) => {
      this.bindTexture(detail.texture, 1);
      this.pass(up, from, to);
    };
    widen(sixteenth, eighth, eighthUp);
    widen(eighthUp, quarter, quarterUp);
    widen(quarterUp, half, halfUp);

    const source = stage?.raySource;
    const rayStrength = source ? look.rays : 0;
    if (rayStrength > 0) {
      this.set2f('uSource', source[0], source[1], rays);
      this.pass(rays, quarter, raysTarget);
    }

    this.set1i('uBloomMap', 1, grade);
    this.set1i('uRaysMap', 2, grade);
    this.set1f('uBloom', look.bloom, grade);
    this.set1f('uRays', rayStrength, grade);
    this.set1f('uExposure', look.exposure, grade);
    this.set1f('uContrast', look.contrast, grade);
    this.set1f('uSaturation', look.saturation, grade);
    this.set3fv('uShadowTint', look.shadows, grade);
    this.set3fv('uLightTint', look.lights, grade);
    this.set1f('uTime', stage?.time ?? 0, grade);
    this.bindTexture(halfUp.texture, 1);
    this.bindTexture(raysTarget.texture, 2);
    this.bindAndDraw(scene, null, true, true, grade);
  }
}

export const DEFAULT_GRADE = {
  threshold: 0.62, bloom: 0.8, rays: 0, exposure: 1, contrast: 1.05, saturation: 1, shadows: [1, 1, 1], lights: [1, 1, 1],
};

// Register every pipeline once per game. The look is optional: anything
// missing or failing leaves the plain renderer in charge.
export function installPipelines(game) {
  const { renderer } = game;
  const gl = renderer.type === Phaser.WEBGL ? renderer.gl : null;
  if (!gl || !gl.getExtension('OES_standard_derivatives')) {
    fx.init(false);
    return;
  }
  try {
    renderer.pipelines.add(PBR, new PBRPipeline(game));
    renderer.pipelines.add(FLOOR, new FloorPipeline(game));
    renderer.pipelines.add(ATMOSPHERE, new AtmospherePipeline(game));
    renderer.pipelines.addPostPipeline(MIRROR, MirrorPipeline);
    renderer.pipelines.addPostPipeline(GRADE, GradePipeline);
    // Phaser compiles a post pipeline when a camera first draws with it.
    // Compile a throwaway of each now, so a driver that rejects a shader is
    // caught here and not in the middle of a frame.
    for (const name of [MIRROR, GRADE]) {
      const trial = renderer.pipelines.getPostPipeline(name);
      try {
        trial.bootFX();
      } finally {
        trial.destroy();
      }
    }
    fx.init(true);
  } catch (error) {
    console.warn('Shader look unavailable, using the plain renderer.', error);
    fx.init(false);
  }
}
