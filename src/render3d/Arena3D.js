import { Stage3D } from './Stage3D.js';

// The 3D arena behind a fight. Same surface as art/ArenaRenderer.js, so the
// fight scene drives either one.
export class Arena3D {
  constructor(scene, arenaId) {
    this.scene = scene;
    this.stage = new Stage3D(scene, arenaId);
    this.dim = { alpha: 0 };
  }

  update(time, delta) { this.stage.update(delta); }

  // Fighters in a 3D arena are drawn by it.
  getFighterLighting() { return { stage3d: this.stage }; }

  flash(x, y, color, options) { this.stage.flash(x, y, color, options); }

  setRain(raining) { this.stage.setRain(raining); }

  // 0 = full colour, 1 = the arena drained to monochrome.
  setDrain(k) { this.stage.grade.uDrain.value = k; }

  // Darken the arena for a special move or a KO beat.
  setDim(alpha, duration = 180) {
    this.scene.tweens.killTweensOf(this.dim);
    this.scene.tweens.add({
      targets: this.dim,
      alpha,
      duration,
      ease: 'Quad.easeOut',
      onUpdate: () => { this.stage.grade.uDim.value = 1 - this.dim.alpha * 0.8; },
    });
  }

  destroy() {
    this.scene.tweens.killTweensOf(this.dim);
    this.stage.destroy();
  }
}
