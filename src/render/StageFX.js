import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, GROUND_Y } from '../config/constants.js';
import { fx } from './fxState.js';
import { DEFAULT_RAIN_COLOR } from './looks.js';
import { MAX_LIGHTS } from './shaders/common.js';
import { FLOOR, ATMOSPHERE, GRADE, MIRROR } from './pipelines.js';

// The quads overhang the frame so camera shake never shows their edge.
const OVERHANG = 60;
// Depths the reflection camera sees: fighters, their dust, blood and sparks.
const MIRROR_DEPTH = [9, 22];
// Seconds for a shower to reach full strength, and for the ground to soak.
const RAIN_ONSET = 2;
const SOAK_TIME = 9;

// Everything shader-driven in one scene: its lights, the reflection camera,
// the wet floor, fog and rain, and the final grade. Pipelines read their
// uniforms from here each frame (scene.stageFX).
//
//   look      an entry of looks.js
//   groundY   line that standing things are mirrored about
//   horizon   world y where the floor starts
//   plateKey  graded plate the floor mirrors; no key, no floor
//   mirror    'fight' reflects everything at fighter depth, 'marked' only
//             objects flagged with fxMirror
//   parallax  scroll factor of the background plate
//   depth     { floor, back, front }: where the quads sit
export class StageFX {
  constructor(scene, { look, groundY = GROUND_Y, horizon = GROUND_Y - 60, plateKey = null, mirror = 'fight', parallax = 1, depth }) {
    this.scene = scene;
    this.groundY = groundY;
    this.horizon = horizon;
    this.mirrorMode = mirror;
    this.parallax = parallax;
    // Every scene opens dry; see setRain.
    this.raining = false;
    this.rainLevel = 0;
    this.wetLevel = 0;
    this.setLook(look);
    this.time = 0;
    this.drain = 0;
    this.lights = [];
    this.lightWorld = new Float32Array(MAX_LIGHTS * 4);
    this.lightColors = new Float32Array(MAX_LIGHTS * 4);
    this.lightScreen = new Float32Array(MAX_LIGHTS * 4);
    this.objects = [];

    scene.stageFX = this;
    this.main = scene.cameras.main;
    if (fx.supported) {
      this.#createQuads(plateKey, look, depth);
      this.#createMirror();
      this.main.setPostPipeline(GRADE);
      this.gradePipeline = this.main.getPostPipeline(GRADE);
    }
    this.unwatch = fx.watch(on => this.#setEnabled(on));

    this.onPostUpdate = (time, delta) => this.update(delta);
    scene.events.on('postupdate', this.onPostUpdate);
    scene.events.once('shutdown', () => this.destroy());
  }

  // Relight the scene in place (menus follow the highlighted arena).
  setLook(look) {
    this.look = look;
    this.env = {
      sky: look.sky, ground: look.ground,
      keyDir: normalize(look.key.dir), keyColor: look.key.color,
      rainColor: look.rainColor ?? DEFAULT_RAIN_COLOR,
      slant: look.slant ?? 0.16, rainRect: look.rainRect ?? [-200, -200, GAME_WIDTH + 200, GAME_HEIGHT + 200],
      fog: look.fog, shaft: look.shaft ?? [0, 0, 0, 0],
    };
    this.grade = look.grade;
    this.raySource = null;
    this.rayWorld = look.raySource ?? null;
    if (this.floor) this.floor.gloss = look.gloss ?? 0;
    this.#applyWeather();
  }

  // Start or stop the look's rain. It builds up, and the ground soaks more
  // slowly than the drops arrive.
  setRain(raining) { this.raining = raining; }

  #applyWeather() {
    const { env, look } = this;
    env.rain = look.rain * this.rainLevel;
    // Under a roof the rain is only ever seen through the opening.
    env.nearRain = look.indoors ? 0 : env.rain;
    env.wet = look.wet * this.wetLevel;
  }

  #createQuads(plateKey, look, depth) {
    const { scene } = this;
    const quad = (key, pipeline, z) => {
      const image = scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key).setDepth(z).setPipeline(pipeline);
      image.fxNoMirror = true;
      this.objects.push(image);
      return image;
    };
    if (plateKey) {
      this.floor = { horizonV: this.horizon / GAME_HEIGHT, gloss: look.gloss ?? 0 };
      quad(plateKey, FLOOR, depth.floor).setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
    }
    for (const [layer, z] of [[0, depth.back], [1, depth.front]]) {
      if (z === undefined) continue;
      quad('fx_soft', ATMOSPHERE, z).setDisplaySize(GAME_WIDTH + OVERHANG * 2, GAME_HEIGHT + OVERHANG * 2).fxLayer = layer;
    }
  }

  // A second camera upside down about the ground line, rendered before the
  // main one into its own texture: a true mirror of whatever stands there.
  #createMirror() {
    if (!this.floor) return;
    const { cameras } = this.scene;
    const camera = cameras.add(0, 0, GAME_WIDTH, GAME_HEIGHT, false, 'mirror');
    camera.setPostPipeline(MIRROR);
    this.mirrorPipeline = camera.getPostPipeline(MIRROR);
    this.mirrorCamera = camera;
    // Cameras render in list order.
    cameras.cameras.splice(cameras.cameras.indexOf(camera), 1);
    cameras.cameras.unshift(camera);
  }

  mirrorTexture() { return this.mirrorPipeline?.texture ?? null; }

  #setEnabled(on) {
    this.on = on;
    for (const object of this.objects) object.setVisible(on);
    this.mirrorCamera?.setVisible(on);
    if (this.gradePipeline) this.gradePipeline.active = on;
  }

  // A standing light. `flicker` 0..1 makes it a flame.
  addLight({ x, y, z = 90, color, radius = 320, intensity = 1, flicker = 0 }) {
    const light = { x, y, z, rgb: toLinear(color), radius, intensity, flicker, phase: Math.random() * 100, level: 1 };
    this.lights.push(light);
    return light;
  }

  // A light that dies away: sparks, parries, specials, lightning.
  flash(x, y, color, { radius = 380, intensity = 2.5, duration = 220, z = 70 } = {}) {
    if (!this.on) return;
    this.lights.push({ x, y, z, rgb: toLinear(color), radius, intensity, flicker: 0, phase: 0, level: 1, life: duration, duration });
  }

  removeLight(light) {
    const i = this.lights.indexOf(light);
    if (i >= 0) this.lights.splice(i, 1);
  }

  update(delta) {
    this.time += delta / 1000;
    const t = this.time;
    this.rainLevel = approach(this.rainLevel, this.raining, delta / 1000 / RAIN_ONSET);
    this.wetLevel = approach(this.wetLevel, this.raining, delta / 1000 / SOAK_TIME);
    this.#applyWeather();
    for (const light of this.lights) {
      if (light.duration) {
        light.life -= delta;
        light.level = Math.max(0, light.life / light.duration) ** 1.5;
      } else if (light.flicker) {
        const p = light.phase;
        light.level = 1 - light.flicker * (0.5 + 0.22 * Math.sin(t * 11 + p) + 0.16 * Math.sin(t * 23.7 + p * 2.3) + 0.12 * Math.sin(t * 5.1 + p));
      }
    }
    this.lights = this.lights.filter(l => !l.duration || l.life > 0);
    if (!this.on) return;
    this.#packLights();
    this.#aimMirror();
    this.#aimRain();
    if (this.rayWorld) {
      const s = this.#toScreen(this.main, this.rayWorld[0], this.rayWorld[1]);
      this.raySource = [s.x / GAME_WIDTH, 1 - s.y / GAME_HEIGHT];
    }
  }

  // Flashes outrank standing lights when there are more than the shader holds.
  #packLights() {
    const active = [...this.lights].sort((a, b) => (b.duration ? 1 : 0) - (a.duration ? 1 : 0)).slice(0, MAX_LIGHTS);
    this.lightWorld.fill(0);
    this.lightColors.fill(0);
    active.forEach((light, i) => {
      this.lightWorld.set([light.x, light.y, light.z, light.radius], i * 4);
      const k = light.intensity * light.level * (1 - this.drain * 0.8);
      this.lightColors.set([light.rgb[0] * k, light.rgb[1] * k, light.rgb[2] * k, 1], i * 4);
    });
  }

  #toScreen(camera, x, y) {
    return camera.matrix.transformPoint(x - camera.scrollX, y - camera.scrollY);
  }

  // Lights in the GL pixels of whichever camera is about to draw.
  lightsFor(camera) {
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const [x, y, z, radius] = this.lightWorld.subarray(i * 4, i * 4 + 4);
      const p = this.#toScreen(camera, x, y);
      const zoom = Math.abs(camera.zoomX);
      this.lightScreen.set([p.x, GAME_HEIGHT - p.y, z * zoom, radius * zoom], i * 4);
    }
    return this.lightScreen;
  }

  #aimMirror() {
    const { main, mirrorCamera: mirror } = this;
    if (!mirror) return;
    const sx = main.useBounds ? main.clampX(main.scrollX) : main.scrollX;
    const sy = main.useBounds ? main.clampY(main.scrollY) : main.scrollY;
    mirror.zoomX = main.zoomX;
    mirror.zoomY = -main.zoomY;
    mirror.scrollX = sx;
    mirror.scrollY = 2 * this.groundY - sy - GAME_HEIGHT;
    // Keep each object's visibility to the two cameras up to date; effects
    // are created and destroyed all through a fight.
    for (const child of this.scene.children.list) {
      const reflected = child.fxMirrorOnly || (!child.fxNoMirror && (this.mirrorMode === 'marked'
        ? child.fxMirror
        : child.depth >= MIRROR_DEPTH[0] && child.depth <= MIRROR_DEPTH[1]));
      child.cameraFilter = (reflected ? child.cameraFilter & ~mirror.id : child.cameraFilter | mirror.id)
        | (child.fxMirrorOnly ? main.id : 0);
    }
  }

  // The opening rain is seen through is painted on the background, which
  // slides against the world as the camera moves.
  #aimRain() {
    const { rainRect } = this.look;
    if (!rainRect) return;
    const { main } = this;
    const sx = main.useBounds ? main.clampX(main.scrollX) : main.scrollX;
    const sy = main.useBounds ? main.clampY(main.scrollY) : main.scrollY;
    const dx = sx * (1 - this.parallax);
    const dy = sy * (1 - this.parallax);
    this.env.rainRect = [rainRect[0] + dx, rainRect[1] + dy, rainRect[2] + dx, rainRect[3] + dy];
  }

  destroy() {
    if (!this.scene) return;
    this.unwatch();
    this.scene.events.off('postupdate', this.onPostUpdate);
    for (const object of this.objects) object.destroy();
    if (this.scene.stageFX === this) this.scene.stageFX = null;
    this.main.resetPostPipeline();
    this.mirrorCamera?.resetPostPipeline();
    this.scene = null;
    this.lights = [];
  }
}

const approach = (level, on, step) => (on ? Math.min(1, level + step) : Math.max(0, level - step));

function normalize([x, y, z]) {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

function toLinear(color) {
  const c = Phaser.Display.Color.IntegerToColor(color);
  return [c.redGL ** 2.2, c.greenGL ** 2.2, c.blueGL ** 2.2];
}
