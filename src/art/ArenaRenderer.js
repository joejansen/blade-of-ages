import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, GROUND_Y } from '../config/constants.js';
import { drawArena } from './arenas.js';
import { bakeGrade } from '../ui/theme.js';
import {
  getStage, buildForegroundTexture, BG_PARALLAX, FG_PARALLAX, FEATHER, FG_BOX,
  midgroundCoverage, backgroundDrainAlpha, DRAIN_STRIP, drawForegroundTexture, FOREGROUND_SURFACE,
} from './stage/index.js';
import { getSetpieces, drawSetpiece, SETPIECE_SURFACE } from './stage/setpieces.js';
import { StageFX } from '../render/StageFX.js';
import { getLook, plainRain } from '../render/looks.js';
import { fx } from '../render/fxState.js';
import { PBR } from '../render/pipelines.js';
import { attachDrawnSurface, attachPlateSurface } from '../render/surfaces.js';

// Depth bands (fighters are 12-13.6, hit sparks 19-21, front fog 24).
const DEPTH = {
  // Both drained plates sit above both graded ones; their alphas are set so
  // the KO drain is an exact crossfade (stage/index.js backgroundDrainAlpha).
  background: 0, midground: 0.1, backgroundDrain: 0.2, midgroundDrain: 0.3,
  foregroundRim: 17.9, foreground: 18, foregroundDrain: 18.1,
  // The wet floor lies under everything that stands on it; the far fog and
  // rain hang between the set pieces and the fighters, the near ones in front.
  floor: 4.5, setpiece: 4.6, flame: 4.7, atmosphereBack: 7, atmosphereFront: 22,
};
// How each layer takes the shader light: normal strength, specular strength,
// share of the painted light kept, drain. The plates were painted lit, so
// they keep most of it and mainly pick up the lamps.
const PLATE_MATERIAL = [0.9, 0.25, 0.86, 0];
const PROP_MATERIAL = [1, 1, 0.1, 0];
// Foreground props are big on screen: full relief and sheen would bury their
// colour under sky-grey highlights.
const FOREGROUND_MATERIAL = [0.45, 0.3, 0.3, 0];
// The foreground is nearest the camera and outside the fight's light, so it
// reads as near-silhouette; a rim of the stage's light picks out its top
// edges, as the fighters' rim light does theirs.
const FG_BRIGHTNESS = 0.5;
const FG_RIM = { y: -2.5, alpha: 0.6 };

// Per-arena mood. The painted backgrounds are saturated; grading them down
// lets the full-colour fighters own the frame, while a small set of living
// elements (particles, fog, light) carry each place's character.
//   grade     — colour matrix applied to the backdrop
//   light     — colour of the floor light pool under the fighters
//   fog       — colour of low drifting fog bands (null = none)
//   shafts    — colour of light shafts from above (null = none)
//   back/fore — particle layers behind / in front of the fighters (rain
//               comes from the arena's look, render/looks.js)
//   lightning — occasional sky flash
const MOODS = {
  castle: {
    grade: { saturation: -0.55, brightness: 0.6, contrast: 0.22, tint: [0.92, 0.96, 1.1] },
    light: 0xffa65a,
    fog: 0x6f86a8,
    shafts: null,
    back: [{ type: 'embers', color: 0xff8a3c }, { type: 'ash', color: 0x9a9a9a }],
    fore: [{ type: 'embers', color: 0xffb070, big: true }],
  },
  dojo: {
    grade: { saturation: -0.78, brightness: 0.66, contrast: 0.2, tint: [1.06, 0.98, 0.98] },
    light: 0xffe2c4,
    fog: null,
    shafts: 0xfff0dc,
    back: [{ type: 'petals', color: 0xffa9c4 }],
    fore: [{ type: 'petals', color: 0xffc2d4, big: true }],
  },
  longship: {
    grade: { saturation: -0.65, brightness: 0.52, contrast: 0.25, tint: [0.86, 0.98, 1.12] },
    light: 0x9fc6e8,
    fog: 0x8fa6b8,
    shafts: null,
    back: [],
    fore: [{ type: 'spray', color: 0xe0f0ff }],
    lightning: true,
  },
  colosseum: {
    grade: { saturation: -0.5, brightness: 0.7, contrast: 0.18, tint: [1.12, 1.0, 0.86] },
    light: 0xffd79a,
    fog: 0xd9b98a,
    shafts: 0xffe4b0,
    back: [{ type: 'motes', color: 0xffd08a }],
    fore: [{ type: 'dust', color: 0xd9b98a }],
  },
  steppe: {
    grade: { saturation: -0.55, brightness: 0.7, contrast: 0.18, tint: [1.06, 1.02, 0.9] },
    light: 0xfff0c8,
    fog: 0xd8d0b0,
    shafts: null,
    back: [{ type: 'wind', color: 0xf3ead0 }, { type: 'seeds', color: 0xe8dcb0 }],
    fore: [{ type: 'wind', color: 0xffffff, big: true }],
  },
  thermopylae: {
    grade: { saturation: -0.5, brightness: 0.58, contrast: 0.26, tint: [1.16, 0.92, 0.8] },
    light: 0xff9a50,
    fog: 0xb07a50,
    shafts: null,
    back: [{ type: 'embers', color: 0xff7a30 }, { type: 'ash', color: 0x8a8078 }],
    fore: [{ type: 'ash', color: 0xa09890, big: true }],
  },
  dock: {
    grade: { saturation: -0.6, brightness: 0.54, contrast: 0.22, tint: [0.86, 0.95, 1.1] },
    light: 0xffbe6a,
    fog: 0x7d93a8,
    shafts: null,
    back: [{ type: 'fireflies', color: 0xffc070 }],
    fore: [],
  },
  savanna: {
    grade: { saturation: -0.42, brightness: 0.72, contrast: 0.2, tint: [1.16, 0.98, 0.82] },
    light: 0xffc070,
    fog: 0xe0a868,
    shafts: 0xffd8a0,
    back: [{ type: 'motes', color: 0xffc88a }],
    fore: [{ type: 'dust', color: 0xd8a870 }],
  },
  temple: {
    grade: { saturation: -0.55, brightness: 0.58, contrast: 0.22, tint: [0.92, 1.06, 0.95] },
    light: 0xd8ffb0,
    fog: 0x9ec8a0,
    shafts: 0xe8ffd0,
    back: [{ type: 'fireflies', color: 0xd4ff8a }, { type: 'leaves', color: 0x7fc860 }],
    fore: [{ type: 'leaves', color: 0x6fb850, big: true }],
  },
  carrier: {
    grade: { saturation: -0.68, brightness: 0.58, contrast: 0.24, tint: [0.9, 0.97, 1.08] },
    light: 0xd8e8ff,
    fog: 0x9aaabb,
    shafts: null,
    back: [{ type: 'wind', color: 0xe0ecf8 }],
    fore: [{ type: 'spray', color: 0xe8f4ff }, { type: 'wind', color: 0xffffff, big: true }],
  },
};

const DEFAULT_MOOD = MOODS.castle;

const SETPIECE_PLAIN_TINT = 0x8c8a92;

// Plates whose bright warm paint is fire or lamplight, not sky.
const PAINTED_FIRE = new Set(['dock', 'temple']);

export class ArenaRenderer {
  constructor(scene, arenaId) {
    this.scene = scene;
    this.arenaId = arenaId;
    this.mood = MOODS[arenaId] || DEFAULT_MOOD;
    this.displayObjects = [];

    const textureKey = `arena_${arenaId}`;
    const hasTexture = scene.textures.exists(textureKey) && scene.textures.get(textureKey).key !== '__MISSING';
    this.drainLayers = [];
    this.hasPlate = hasTexture;
    if (hasTexture) {
      // The plate is split at the stage's horizon into a background that
      // scrolls slower than the fighters and a midground floor that moves
      // with them. Each layer has a graded copy and a drained monochrome copy
      // above it at alpha 0 that fades in for the KO beat.
      const g = this.mood.grade;
      const drain = { saturation: -1, brightness: g.brightness * 0.75, contrast: g.contrast + 0.2, tint: [1, 1, 1] };
      const fight = bakeGrade(scene, textureKey, `${textureKey}__fight`, g);
      const drained = bakeGrade(scene, textureKey, `${textureKey}__drain`, drain);
      const { horizon } = getStage(arenaId);
      this.bakedKeys = [
        fight, drained,
        bakeMidground(scene, fight, `${textureKey}__fight_mid`, horizon),
        bakeMidground(scene, drained, `${textureKey}__drain_mid`, horizon),
      ];
      // The camera is bounded to the plate, so a layer scrolling slower than
      // it drifts by less than the camera's own slack and never shows an edge.
      const plate = (key, depth, scroll) => scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key)
        .setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(depth).setScrollFactor(scroll);
      this.background = plate(this.bakedKeys[0], DEPTH.background, BG_PARALLAX);
      // The drained background stops at the horizon and is cut into strips
      // across the feather band, so each pixel crossfades exactly (see
      // backgroundDrainAlpha).
      const texHeight = this.background.height;
      const ky = texHeight / GAME_HEIGHT;
      const bandTop = horizon - FEATHER;
      const strip = (y0, y1, m) => {
        const img = plate(this.bakedKeys[1], DEPTH.backgroundDrain, BG_PARALLAX).setAlpha(0);
        img.setCrop(0, y0 * ky, this.background.width, (y1 - y0) * ky);
        img.coverage = m;
        return img;
      };
      this.backgroundDrain = [strip(0, bandTop, 0)];
      for (let y = bandTop; y < horizon; y += DRAIN_STRIP) {
        const y1 = Math.min(horizon, y + DRAIN_STRIP);
        this.backgroundDrain.push(strip(y, y1, midgroundCoverage((y + y1) / 2, horizon)));
      }
      this.midground = plate(this.bakedKeys[2], DEPTH.midground, 1);
      const midgroundDrain = plate(this.bakedKeys[3], DEPTH.midgroundDrain, 1).setAlpha(0);
      this.drainLayers.push(midgroundDrain);
      this.displayObjects.push(this.background, ...this.backgroundDrain, this.midground, midgroundDrain);
      attachPlateSurface(scene, [this.bakedKeys[0], this.bakedKeys[2]], textureKey, { fires: PAINTED_FIRE.has(arenaId) });
      this.lit = [this.background, this.midground];
      for (const image of this.lit) image.fxMaterial = PLATE_MATERIAL;
    } else {
      this.lit = [];
      this.displayObjects.push(drawArena(scene, arenaId, { includeFloor: false }));
    }

    this.stage = new StageFX(scene, {
      look: getLook(arenaId),
      horizon: getStage(arenaId).horizon,
      plateKey: hasTexture ? this.bakedKeys[0] : null,
      parallax: BG_PARALLAX,
      depth: { floor: DEPTH.floor, back: DEPTH.atmosphereBack, front: DEPTH.atmosphereFront },
    });
    // Flat stand-ins for what the shaders do; shown only in the plain look.
    this.plainObjects = [];
    this.rainEmitters = [];

    this.createForeground();
    this.createSetpieces();
    this.createShafts();
    this.createFog();
    this.createFloor();
    this.mood.back.forEach(p => this.createParticles(p, false));
    this.mood.fore.forEach(p => this.createParticles(p, true));
    this.createPlainRain();

    // Special-move dim sits between the arena and the fighters.
    this.dim = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH * 2, GAME_HEIGHT * 2, 0x050404, 1)
      .setDepth(8).setAlpha(0).setScrollFactor(0);
    this.displayObjects.push(this.dim);

    if (this.mood.lightning) {
      this.flashRect = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH * 2, GAME_HEIGHT * 2, 0xdfe9ff, 1)
        .setDepth(7).setAlpha(0).setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD);
      this.displayObjects.push(this.flashRect);
      this.nextLightning = 3000 + Math.random() * 4000;
    }

    this.unwatchFx = fx.watch((on) => {
      for (const image of this.lit) {
        if (on) image.setPipeline(PBR);
        else image.resetPipeline();
      }
      for (const object of this.plainObjects) object.setVisible(!on);
      // Unlit, the lamp posts take the plate's level instead of full colour.
      for (const piece of this.setpieces) piece.setTint(on ? 0xffffff : SETPIECE_PLAIN_TINT);
    });
  }

  // Braziers, lanterns and torches at the back of the floor: drawn props with
  // a flame, a light in the stage's rig, and a twin only the reflection
  // camera sees. The twin is lowered so that, mirrored about the fighters'
  // ground line, its reflection starts at this piece's own base.
  createSetpieces() {
    const { scene } = this;
    this.setpieces = [];
    this.setpieceMaterial = [...PROP_MATERIAL];
    for (const piece of getSetpieces(this.arenaId)) {
      const key = `setpiece_${piece.kind}`;
      const [x0, y0, x1, y1] = piece.box;
      if (!scene.textures.exists(key)) {
        const draw = (ctx) => { ctx.translate(-x0, -y0); drawSetpiece(ctx, piece.kind); };
        const tex = scene.textures.createCanvas(key, x1 - x0, y1 - y0);
        draw(tex.getContext());
        tex.refresh();
        attachDrawnSurface(scene, key, draw, { surface: SETPIECE_SURFACE, unit: 2, fallback: 'wood' });
      }
      const { lamp } = piece;
      const place = (dy, mirrorOnly) => {
        const image = scene.add.image(piece.x + x0, piece.y + y0 + dy, key).setOrigin(0, 0).setDepth(DEPTH.setpiece);
        image.fxMaterial = this.setpieceMaterial;
        this.lit.push(image);
        const parts = [image];
        if (lamp.flame) {
          const fire = scene.add.particles(piece.x + (lamp.x ?? 0), piece.y + lamp.y + dy + 6, 'fx_soft', flameConfig(lamp.flame));
          parts.push(fire.setDepth(DEPTH.flame));
        }
        for (const part of parts) {
          part[mirrorOnly ? 'fxMirrorOnly' : 'fxNoMirror'] = true;
          if (mirrorOnly) scene.cameras.main.ignore(part);
        }
        this.displayObjects.push(...parts);
        return parts;
      };
      const parts = place(0, false);
      if (this.stage.mirrorCamera) place(2 * (GROUND_Y - piece.y), true);
      const x = piece.x + (lamp.x ?? 0);
      const y = piece.y + lamp.y;
      this.stage.addLight({ x, y: y - 14 * lamp.flame, color: lamp.color, flicker: lamp.flicker, radius: 400, intensity: (lamp.flame ? 1.25 : 1.15) * (lamp.power ?? 1) });
      this.setpieces.push(parts[0]);
    }
  }

  // Props between the fighters and the camera, graded like the plate but
  // darker, scrolling faster than the fight.
  createForeground() {
    const key = `stage_fg_${this.arenaId}`;
    buildForegroundTexture(this.scene, this.arenaId, key);
    const g = this.mood.grade;
    const fight = bakeGrade(this.scene, key, `${key}__fight`, { ...g, brightness: g.brightness * FG_BRIGHTNESS });
    const drained = bakeGrade(this.scene, key, `${key}__drain`, {
      saturation: -1, brightness: g.brightness * FG_BRIGHTNESS * 0.75, contrast: g.contrast + 0.2, tint: [1, 1, 1],
    });
    this.bakedKeys = [...(this.bakedKeys || []), key, fight, drained];
    const layer = (k, depth, dy = 0) => {
      const image = this.scene.add.image(FG_BOX[0], FG_BOX[1] + dy, k).setOrigin(0, 0)
        .setDepth(depth).setScrollFactor(FG_PARALLAX);
      image.fxNoMirror = true; // it stands nearer than the reflecting floor
      return image;
    };
    // The canvas renderer ignores tint fills; there the rim would be a
    // full-colour copy of the props, so it is left out.
    if (this.scene.renderer.type === Phaser.WEBGL) {
      this.foregroundRim = layer(key, DEPTH.foregroundRim, FG_RIM.y).setTintFill(this.mood.light).setAlpha(FG_RIM.alpha);
      this.displayObjects.push(this.foregroundRim);
    }
    this.foreground = layer(fight, DEPTH.foreground);
    this.foreground.fxMaterial = FOREGROUND_MATERIAL;
    attachDrawnSurface(this.scene, fight, ctx => drawForegroundTexture(ctx, this.arenaId), { surface: FOREGROUND_SURFACE, unit: 5, fallback: 'stone' });
    this.lit.push(this.foreground);
    this.foregroundDrain = layer(drained, DEPTH.foregroundDrain).setAlpha(0);
    // The procedural fallback arena has no drained copy, so the props only
    // drain when the plate does.
    if (this.hasPlate) this.drainLayers.push(this.foregroundDrain);
    this.displayObjects.push(this.foreground, this.foregroundDrain);
  }

  createShafts() {
    if (!this.mood.shafts) return;
    const color = this.mood.shafts;
    this.shafts = [];
    for (let i = 0; i < 3; i++) {
      const x = 260 + i * 380 + Phaser.Math.Between(-60, 60);
      const shaft = this.scene.add.image(x, 220, 'fx_soft')
        .setDepth(1).setTint(color).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(2.2, 13).setRotation(-0.32).setAlpha(0.1);
      this.scene.tweens.add({
        targets: shaft,
        alpha: { from: 0.05, to: 0.16 },
        duration: 3200 + i * 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.shafts.push(shaft);
      this.plainObjects.push(shaft);
      this.displayObjects.push(shaft);
    }
  }

  createFog() {
    if (!this.mood.fog) return;
    this.fogBands = [];
    for (let i = 0; i < 5; i++) {
      const band = this.scene.add.image(
        Phaser.Math.Between(0, GAME_WIDTH),
        GROUND_Y - 30 + i * 14,
        'fx_fog',
      ).setDepth(i < 3 ? 2 : 24).setTint(this.mood.fog).setScale(4.5, 2.2)
        .setAlpha(i < 3 ? 0.28 : 0.14);
      band.driftSpeed = (i % 2 === 0 ? 1 : -1) * (8 + i * 4);
      this.fogBands.push(band);
      this.plainObjects.push(band);
      this.displayObjects.push(band);
    }
  }

  createFloor() {
    const floor = this.scene.add.graphics().setDepth(6);
    // Sink the floor into darkness and lift the HUD band.
    floor.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0, 0.62, 0.62);
    floor.fillRect(0, GROUND_Y - 40, GAME_WIDTH, GAME_HEIGHT - GROUND_Y + 40);
    floor.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.55, 0.55, 0, 0);
    floor.fillRect(0, 0, GAME_WIDTH, 170);
    this.displayObjects.push(floor);

    this.lightPool = this.scene.add.image(GAME_WIDTH / 2, GROUND_Y + 12, 'fx_soft')
      .setDepth(5).setTint(this.mood.light).setBlendMode(Phaser.BlendModes.ADD)
      .setScale(16, 2.4).setAlpha(0.22);
    this.lightHalo = this.scene.add.image(GAME_WIDTH / 2, GROUND_Y - 120, 'fx_soft')
      .setDepth(5).setTint(this.mood.light).setBlendMode(Phaser.BlendModes.ADD)
      .setScale(14, 8).setAlpha(0.07);
    this.displayObjects.push(this.lightPool, this.lightHalo);
  }

  createParticles({ type, color, big }, foreground) {
    const preset = PARTICLES[type];
    if (!preset) return;
    const config = preset(color, big);
    const emitter = this.scene.add.particles(0, 0, config.texture, { ...config.emitter, advance: 6000 });
    emitter.setDepth(foreground ? 25 : 3);
    if (foreground) emitter.setScrollFactor(1.18);
    this.displayObjects.push(emitter);
  }

  // The shader's rain as particles. It waits for setRain and follows the
  // stage's rain level (update). Beyond a doorway it belongs to the painted
  // background, so it and the opening it is cut to scroll with that plate.
  createPlainRain() {
    for (const { near, color, every, clip } of plainRain(this.stage.look)) {
      const { texture, emitter: config } = PARTICLES.rain(color, near);
      const emitter = this.scene.add.particles(0, 0, texture, { ...config, frequency: every, emitting: false })
        .setDepth(near ? 25 : 3).setAlpha(0).setScrollFactor(near ? 1.18 : clip ? BG_PARALLAX : 1);
      if (clip) {
        const [x0, y0, x1, y1] = clip;
        const opening = this.scene.make.graphics({}, false).setScrollFactor(BG_PARALLAX)
          .fillStyle(0xffffff).fillRect(x0, y0, x1 - x0, y1 - y0);
        emitter.setMask(opening.createGeometryMask());
        this.displayObjects.push(opening);
      }
      this.plainObjects.push(emitter);
      this.rainEmitters.push(emitter);
      this.displayObjects.push(emitter);
    }
  }

  update(time, delta, focusX = GAME_WIDTH / 2) {
    const dt = delta / 1000;

    // Light follows the fight.
    this.lightPool.x += (focusX - this.lightPool.x) * Math.min(1, dt * 3);
    this.lightHalo.x = this.lightPool.x;

    if (this.fogBands) {
      for (const band of this.fogBands) {
        band.x += band.driftSpeed * dt;
        if (band.x > GAME_WIDTH + 600) band.x = -600;
        if (band.x < -600) band.x = GAME_WIDTH + 600;
      }
    }

    const { rainLevel } = this.stage;
    for (const emitter of this.rainEmitters) {
      emitter.setAlpha(rainLevel);
      if (emitter.emitting !== rainLevel > 0) emitter[rainLevel > 0 ? 'start' : 'stop']();
    }

    if (this.flashRect) {
      this.nextLightning -= delta;
      if (this.nextLightning <= 0) {
        this.nextLightning = 5000 + Math.random() * 7000;
        // The bolt lights the deck from high up, for as long as the sky does.
        this.stage.flash(focusX - 260 + Math.random() * 520, 60, 0xcfe0ff, { radius: 1100, intensity: 5, duration: 520, z: 420 });
        this.scene.tweens.chain({
          targets: this.flashRect,
          tweens: [
            { alpha: 0.32, duration: 40 },
            { alpha: 0.05, duration: 80 },
            { alpha: 0.22, duration: 40 },
            { alpha: 0, duration: 420, ease: 'Quad.easeOut' },
          ],
        });
      }
    }
  }

  // How this arena lights a fighter: a multiply tint that pulls their flat
  // colours toward the plate's cast, and the colour of the back/rim light.
  getFighterLighting() {
    const tint = this.mood.grade.tint || [1, 1, 1];
    const channel = c => Math.round(255 * Math.min(1, (1 + (c - 1) * 0.7) * 0.9));
    return {
      ambient: (channel(tint[0]) << 16) | (channel(tint[1]) << 8) | channel(tint[2]),
      rimColor: this.mood.light,
    };
  }

  // A burst of light at a point in the fight (hits, parries, specials).
  flash(x, y, color, options) { this.stage.flash(x, y, color, options); }

  // Rain in both looks: the plain one's particles follow the stage's level.
  setRain(raining) { this.stage.setRain(raining); }

  // 0 = the arena's mood grade, 1 = fully drained to monochrome.
  setDrain(k) {
    for (const layer of this.drainLayers) layer.setAlpha(k);
    for (const strip of this.backgroundDrain || []) strip.setAlpha(backgroundDrainAlpha(k, strip.coverage));
    this.drain = k;
    this.stage.drain = k;
    this.setpieceMaterial[3] = k;
    this.updateForegroundRim();
  }

  // Darken the world for a special move or a KO beat.
  // The foreground sits above the fighters, so the dim rectangle (below
  // them) cannot reach it; it is darkened by tint to match.
  setDim(alpha, duration = 180) {
    this.scene.tweens.killTweensOf(this.dim);
    this.scene.tweens.add({
      targets: this.dim,
      alpha,
      duration,
      ease: 'Quad.easeOut',
      onUpdate: () => this.tintForeground(1 - this.dim.alpha),
    });
  }

  tintForeground(k) {
    this.light = Phaser.Math.Clamp(k, 0, 1);
    const v = Math.round(255 * this.light);
    const tint = (v << 16) | (v << 8) | v;
    this.foreground.setTint(tint);
    this.foregroundDrain.setTint(tint);
    this.updateForegroundRim();
  }

  // The rim is the stage's light colour: it fades out as the world dims or
  // drains to monochrome.
  updateForegroundRim() {
    this.foregroundRim?.setAlpha(FG_RIM.alpha * (this.light ?? 1) * (1 - (this.drain ?? 0)));
  }

  destroy() {
    this.unwatchFx();
    this.stage.destroy();
    for (const object of this.displayObjects) {
      object?.destroy?.();
    }
    for (const key of this.bakedKeys || []) {
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    }
  }
}

// The plate below the horizon, fading in across FEATHER px above it.
function bakeMidground(scene, srcKey, outKey, horizon) {
  if (scene.textures.exists(outKey)) scene.textures.remove(outKey);
  const src = scene.textures.get(srcKey).getSourceImage();
  const tex = scene.textures.createCanvas(outKey, src.width, src.height);
  const ctx = tex.getContext();
  ctx.drawImage(src, 0, 0);
  const k = src.height / GAME_HEIGHT;
  const mask = ctx.createLinearGradient(0, (horizon - FEATHER) * k, 0, horizon * k);
  mask.addColorStop(0, 'rgba(0,0,0,0)');
  mask.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, src.width, src.height);
  ctx.globalCompositeOperation = 'source-over';
  tex.refresh();
  return outKey;
}

// A fire: hot core at the base, cooling to red as it rises and narrows.
function flameConfig(size) {
  return {
    x: { min: -20 * size, max: 20 * size },
    lifespan: { min: 320, max: 720 },
    speedY: { min: -150 * size, max: -70 * size },
    speedX: { min: -14, max: 14 },
    accelerationX: { min: -40, max: 40 },
    scaleX: { start: 0.5 * size, end: 0.06 },
    scaleY: { start: 0.8 * size, end: 0.34 },
    alpha: { start: 0.42, end: 0 },
    color: [0xffd488, 0xff9a34, 0xf05414, 0x7a1806],
    frequency: 26,
    blendMode: 'ADD',
    advance: 1200,
  };
}

// Particle presets. Every emitter spans the full arena and pre-warms so the
// air is already full when the round starts.
const PARTICLES = {
  embers: (color, big) => ({
    texture: 'fx_soft',
    emitter: {
      x: { min: 0, max: GAME_WIDTH },
      y: GAME_HEIGHT + 20,
      lifespan: { min: 4000, max: 8000 },
      speedY: { min: big ? -110 : -70, max: big ? -60 : -25 },
      speedX: { min: -20, max: 30 },
      scale: big ? { start: 0.3, end: 0 } : { start: 0.14, end: 0 },
      alpha: { start: big ? 0.6 : 0.95, end: 0 },
      tint: [color, 0xffd27a, 0xff5a2a],
      frequency: big ? 420 : 90,
      blendMode: 'ADD',
    },
  }),
  ash: (color, big) => ({
    texture: 'fx_drop',
    emitter: {
      x: { min: -100, max: GAME_WIDTH + 100 },
      y: -20,
      lifespan: { min: 7000, max: 11000 },
      speedY: { min: 20, max: 50 },
      speedX: { min: 5, max: 30 },
      scale: big ? { min: 0.5, max: 0.9 } : { min: 0.18, max: 0.38 },
      alpha: { min: 0.25, max: big ? 0.35 : 0.6 },
      tint: color,
      frequency: big ? 500 : 120,
    },
  }),
  petals: (color, big) => ({
    texture: 'fx_petal',
    emitter: {
      x: { min: -200, max: GAME_WIDTH },
      y: -20,
      lifespan: { min: 7000, max: 11000 },
      speedY: { min: 35, max: 70 },
      speedX: { min: 25, max: 70 },
      rotate: { start: 0, end: 540 },
      scale: big ? { min: 1.4, max: 2.2 } : { min: 0.5, max: 1 },
      alpha: { min: big ? 0.55 : 0.7, max: 0.95 },
      tint: [color, 0xffffff, 0xff8fb0],
      frequency: big ? 650 : 110,
    },
  }),
  leaves: (color, big) => ({
    texture: 'fx_petal',
    emitter: {
      x: { min: -100, max: GAME_WIDTH + 100 },
      y: -20,
      lifespan: { min: 7000, max: 11000 },
      speedY: { min: 30, max: 60 },
      speedX: { min: -30, max: 30 },
      rotate: { start: 0, end: 360 },
      scale: big ? { min: 1.6, max: 2.4 } : { min: 0.6, max: 1.1 },
      alpha: { min: 0.6, max: 0.9 },
      tint: [color, 0x4f8a3a, 0xa8d870],
      frequency: big ? 900 : 260,
    },
  }),
  rain: (color, big) => ({
    texture: 'fx_rain',
    emitter: {
      x: { min: -200, max: GAME_WIDTH + 200 },
      y: -40,
      lifespan: big ? 700 : 1000,
      speedY: { min: big ? 1100 : 750, max: big ? 1300 : 900 },
      speedX: { min: -260, max: -200 },
      rotate: 14,
      scaleY: big ? { min: 1.6, max: 2.2 } : { min: 0.7, max: 1.1 },
      scaleX: big ? 1.5 : 1,
      alpha: { min: big ? 0.25 : 0.2, max: big ? 0.4 : 0.45 },
      tint: color,
      blendMode: 'ADD',
    },
  }),
  spray: (color) => ({
    texture: 'fx_soft',
    emitter: {
      x: { min: 0, max: GAME_WIDTH },
      y: GAME_HEIGHT + 10,
      lifespan: { min: 900, max: 1600 },
      speedY: { min: -260, max: -140 },
      speedX: { min: -80, max: 20 },
      gravityY: 260,
      scale: { start: 0.2, end: 0.05 },
      alpha: { start: 0.35, end: 0 },
      tint: color,
      frequency: 70,
      blendMode: 'ADD',
    },
  }),
  motes: (color) => ({
    texture: 'fx_soft',
    emitter: {
      x: { min: 0, max: GAME_WIDTH },
      y: { min: 80, max: GROUND_Y },
      lifespan: { min: 5000, max: 9000 },
      speedY: { min: -12, max: 6 },
      speedX: { min: 4, max: 22 },
      scale: { min: 0.05, max: 0.12 },
      alpha: { onEmit: () => 0, onUpdate: (p, k, t) => Math.sin(t * Math.PI) * 0.8 },
      tint: [color, 0xffffff],
      frequency: 90,
      blendMode: 'ADD',
    },
  }),
  fireflies: (color) => ({
    texture: 'fx_soft',
    emitter: {
      x: { min: 0, max: GAME_WIDTH },
      y: { min: 160, max: GROUND_Y + 30 },
      lifespan: { min: 3000, max: 6000 },
      speedY: { min: -18, max: 10 },
      speedX: { min: -14, max: 14 },
      scale: { min: 0.1, max: 0.18 },
      alpha: { onEmit: () => 0, onUpdate: (p, k, t) => Math.max(0, Math.sin(t * Math.PI * 3)) * 0.95 },
      tint: color,
      frequency: 160,
      blendMode: 'ADD',
    },
  }),
  dust: (color) => ({
    texture: 'fx_soft',
    emitter: {
      x: -150,
      y: { min: GROUND_Y - 120, max: GAME_HEIGHT },
      lifespan: { min: 6000, max: 9000 },
      speedX: { min: 140, max: 260 },
      speedY: { min: -12, max: 8 },
      scale: { min: 1.2, max: 2.4 },
      alpha: { start: 0.09, end: 0 },
      tint: color,
      frequency: 260,
    },
  }),
  wind: (color, big) => ({
    texture: 'fx_streak',
    emitter: {
      x: -120,
      y: { min: 60, max: GAME_HEIGHT - 40 },
      lifespan: big ? 900 : 1500,
      speedX: { min: big ? 1500 : 900, max: big ? 1900 : 1300 },
      speedY: { min: -20, max: 20 },
      scaleX: big ? { min: 2.5, max: 4 } : { min: 1, max: 2.2 },
      scaleY: big ? 0.35 : 0.25,
      alpha: { start: big ? 0.18 : 0.22, end: 0 },
      tint: color,
      frequency: big ? 420 : 140,
      blendMode: 'ADD',
    },
  }),
  seeds: (color) => ({
    texture: 'fx_drop',
    emitter: {
      x: -40,
      y: { min: 200, max: GROUND_Y + 40 },
      lifespan: { min: 5000, max: 8000 },
      speedX: { min: 140, max: 260 },
      speedY: { min: -30, max: 20 },
      scale: { min: 0.15, max: 0.3 },
      alpha: { min: 0.4, max: 0.8 },
      tint: color,
      frequency: 140,
    },
  }),
};
