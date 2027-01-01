import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { AirPass, GRADE, MIRROR_FRAGMENT, MIRROR_UNIFORMS, NOISE } from './atmosphere.js';
import { GAME_WIDTH, GAME_HEIGHT, GROUND_Y } from '../config/constants.js';
import { fightCamera, viewOf } from './fightCamera.js';
import { buildStage } from './stages/index.js';
import { FLASH_REACH, LIGHT_UNIT } from './units.js';
import { soak } from './warriors/detail.js';
import { releaseRetired, retire } from './retire.js';

const TEXTURE_KEY = 'stage3d';
const FLASH_LIGHTS = 4;

// One WebGL context for every fight: a browser only allows a handful, and a
// match must not cost one.
let renderer = null;
function sharedRenderer() {
  if (renderer) return renderer;
  renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(GAME_WIDTH, GAME_HEIGHT, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  return renderer;
}

// The Three.js side of a fight: its own WebGL canvas, drawn every frame from
// the Phaser camera's point of view and handed to Phaser as a texture that
// fills the frame behind everything Phaser still draws.
export class Stage3D {
  constructor(phaserScene, arenaId) {
    this.host = phaserScene;
    this.renderer = sharedRenderer();
    this.canvas = this.renderer.domElement;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera();
    this.camera.matrixAutoUpdate = false;
    this.eye = { x: GAME_WIDTH / 2, y: 0, z: 1 };
    this.time = 0;

    // Stage materials share these: the arena drains to monochrome and dims
    // for a KO or a special while the fighters keep their light and colour.
    this.grade = { uDrain: { value: 0 }, uDim: { value: 1 } };

    this.flashes = [];
    for (let i = 0; i < FLASH_LIGHTS; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 380 * FLASH_REACH, 2);
      this.scene.add(light);
      this.flashes.push({ light, peak: 0, life: 0, duration: 1 });
    }

    // What a mirror lying on the ground sees, at half size: reflective floors
    // read it back (see reflective()). Its mip chain is the blur for rough stone.
    this.mirror = {
      camera: new THREE.PerspectiveCamera(),
      target: new THREE.WebGLRenderTarget(GAME_WIDTH / 2, GAME_HEIGHT / 2, {
        type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
      }),
      // Materials that read the mirror: they sit out its own render.
      readers: [],
    };
    this.mirror.camera.matrixAutoUpdate = false;
    this.mirror.uniforms = {
      tMirror: { value: this.mirror.target.texture },
      uWet: { value: 0 },
      uMirrorSize: { value: new THREE.Vector2(GAME_WIDTH, GAME_HEIGHT) },
    };

    const target = new THREE.WebGLRenderTarget(GAME_WIDTH, GAME_HEIGHT, {
      type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(GAME_WIDTH, GAME_HEIGHT),
    });
    this.composer = new EffectComposer(this.renderer, target);
    // The composer's second buffer is a clone, and a cloned depth texture
    // shares the first one's storage: the air pass would read the depth it
    // is drawing over.
    this.composer.renderTarget2.depthTexture = new THREE.DepthTexture(GAME_WIDTH, GAME_HEIGHT);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.air = new AirPass();
    this.composer.addPass(this.air);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(GAME_WIDTH, GAME_HEIGHT), 0.55, 0.6, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.look = new ShaderPass(GRADE);
    this.composer.addPass(this.look);

    this.stage = buildStage(this, arenaId);

    const textures = phaserScene.textures;
    if (textures.exists(TEXTURE_KEY)) textures.remove(TEXTURE_KEY);
    this.texture = textures.create(TEXTURE_KEY, this.canvas, GAME_WIDTH, GAME_HEIGHT);
    this.texture.add('__BASE', 0, 0, 0, GAME_WIDTH, GAME_HEIGHT);
    this.image = phaserScene.add.image(0, 0, TEXTURE_KEY).setOrigin(0, 0).setDepth(-100);

    // After the scene's update: the fight camera and both fighters are posed.
    phaserScene.events.on('postupdate', this.frame, this);
  }

  // Marks a material as part of the arena (not a fighter), so it follows the
  // drain and dim.
  shade(material, mirrored = false) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uDrain = this.grade.uDrain;
      shader.uniforms.uDim = this.grade.uDim;
      shader.fragmentShader = `uniform float uDrain;\nuniform float uDim;\n${shader.fragmentShader}`.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114))), uDrain) * uDim;`,
      );
      if (!mirrored) return;
      Object.assign(shader.uniforms, this.mirror.uniforms);
      shader.fragmentShader = `${MIRROR_UNIFORMS}\n${NOISE}\n${shader.fragmentShader}`.replace(
        '#include <opaque_fragment>', `${MIRROR_FRAGMENT}\n#include <opaque_fragment>`,
      );
    };
    material.customProgramCacheKey = () => (mirrored ? 'arena-mirror' : 'arena');
    return material;
  }

  // An arena material for level ground at y = 0 that reflects the stage.
  reflective(material) {
    this.mirror.readers.push(material);
    return this.shade(material, true);
  }

  // The stage's air. color: the mist; sun and toSun: its tint looking toward
  // the light; density, height: how thick and how low it lies; glow: the
  // colour fires give the air; lights: [x, y, z] of each fire.
  setAir({ color, sun, toSun, density, height, glow = 0x000000, lights = [] }) {
    const u = this.air.uniforms;
    u.uFog.value.set(color);
    u.uSun.value.set(sun);
    u.uToSun.value.set(...toSun).normalize();
    u.uHeight.value = height;
    u.uGlow.value.set(glow);
    lights.forEach(([x, y, z], i) => u.uLights.value[i].set(x, y, z, 1));
    this.mist = density;
  }

  // wet: 0 dry to 1 soaked; burning: how strongly each fire burns now.
  setWeather(wet, burning = []) {
    this.mirror.uniforms.uWet.value = wet;
    soak.value = wet;
    this.look.uniforms.uRain.value = wet;
    this.air.uniforms.uDensity.value = (this.mist ?? 0) * (1 + wet * 0.6);
    burning.forEach((k, i) => { this.air.uniforms.uLights.value[i].w = k; });
  }

  // The eye the next frame will be drawn from. Valid once the fight camera
  // has been updated for this frame.
  currentEye() {
    return fightCamera(viewOf(this.host.cameras.main)).eye;
  }

  // A burst of light at a point on the fight plane (Phaser coordinates).
  // Takes what StageFX.flash takes: a light hit and a special do not reach
  // equally far.
  flash(x, y, color, { radius = 380, intensity = 2.5, duration = 220, z = 70 } = {}) {
    const slot = this.flashes.reduce((a, b) => (a.life <= b.life ? a : b));
    slot.light.position.set(x, GROUND_Y - y, z);
    slot.light.distance = radius * FLASH_REACH;
    slot.light.color.set(color);
    slot.peak = intensity * LIGHT_UNIT * 0.55;
    slot.life = slot.duration = duration;
  }

  setRain(raining) { this.stage.setRain?.(raining); }

  update(delta) {
    this.time += delta / 1000;
    for (const f of this.flashes) {
      f.life = Math.max(0, f.life - delta);
      const k = f.life / f.duration;
      f.light.intensity = f.peak * k * k;
    }
    this.stage.update?.(delta / 1000, this.time);
  }

  frame() {
    const cam = this.host.cameras.main;
    const view = viewOf(cam);
    const f = fightCamera(view);
    this.eye = f.eye;
    this.camera.position.set(f.eye.x, f.eye.y, f.eye.z);
    this.camera.updateMatrix();
    this.camera.updateMatrixWorld(true);
    this.camera.projectionMatrix.makePerspective(f.left, f.right, f.top, f.bottom, f.near, f.far);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();

    const air = this.air.uniforms;
    air.uEye.value.set(f.eye.x, f.eye.y, f.eye.z);
    air.uFrustum.value.set(f.left, f.right, f.bottom, f.top);
    air.uClip.value.set(f.near, f.far);
    air.uTime.value = this.look.uniforms.uTime.value = this.time;
    air.uDim.value = this.grade.uDim.value;
    air.uDrain.value = this.grade.uDrain.value;

    const readers = this.mirror.readers;
    if (readers.length) {
      // The same view from as far below the ground as the eye is above it
      // draws the reflection upside down; the floor flips it back.
      const mirror = this.mirror.camera;
      mirror.position.set(f.eye.x, -f.eye.y, f.eye.z);
      mirror.updateMatrix();
      mirror.updateMatrixWorld(true);
      mirror.projectionMatrix.makePerspective(f.left, f.right, -f.bottom, -f.top, f.near, f.far);
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
      for (const material of readers) material.visible = false;
      this.renderer.setRenderTarget(this.mirror.target);
      this.renderer.render(this.scene, mirror);
      this.renderer.setRenderTarget(null);
      for (const material of readers) material.visible = true;
      // Shadows were drawn for the mirror; the main view reuses them.
      this.renderer.shadowMap.autoUpdate = false;
    }
    this.composer.render();
    // This stage now holds every program the last one used.
    releaseRetired();
    this.renderer.shadowMap.autoUpdate = true;
    this.texture.source[0].update();
    // Fill exactly what the Phaser camera shows, whatever its zoom.
    this.image.setPosition(view.cx - GAME_WIDTH / (2 * view.zoom), view.cy - GAME_HEIGHT / (2 * view.zoom)).setScale(1 / view.zoom);
  }

  destroy() {
    this.host.events.off('postupdate', this.frame, this);
    this.image.destroy();
    if (this.host.textures.exists(TEXTURE_KEY)) this.host.textures.remove(TEXTURE_KEY);
    this.scene.traverse((object) => {
      // A light owns its shadow map.
      if (object.isLight) object.dispose();
      // ...and an instanced mesh the buffer of its instances.
      if (object.isInstancedMesh) object.dispose();
      object.geometry?.dispose();
      for (const m of [].concat(object.material ?? [])) {
        for (const value of Object.values(m)) if (value?.isTexture) value.dispose();
        retire(m);
      }
    });
    this.stage.dispose?.();
    // The composer frees its own buffers but not its passes' (bloom keeps eleven).
    for (const pass of this.composer.passes) pass.dispose?.();
    this.composer.renderTarget1.depthTexture?.dispose();
    this.composer.renderTarget2.depthTexture?.dispose();
    this.composer.dispose();
    this.mirror.target.dispose();
    this.renderer.renderLists.dispose();
  }
}
