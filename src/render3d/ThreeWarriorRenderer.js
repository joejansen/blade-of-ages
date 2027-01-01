import * as THREE from 'three';
import { GROUND_Y } from '../config/constants.js';
import { getFighterProfile } from '../config/fighterProfiles.js';
import { computeRigGeometry } from '../fighters/rigGeometry.js';
import { AssetWarriorRenderer } from '../fighters/AssetWarriorRenderer.js';
import { poseTo3D } from './pose3d.js';
import { projectToFightPlane } from './fightCamera.js';
import { buildWarrior } from './warriorModels.js';
import { softDot } from './surfaces3d.js';

// Fighters stand a little either side of the fight plane so they never share
// a depth; whoever is striking steps to the viewer's side.
const LANE = 13;

// Draws a fighter in the 3D stage. Same surface as AssetWarriorRenderer, so
// Fighter drives either: the pose still comes from the 2D rig solve, and the
// weapon trail and special aura are still drawn by Phaser, over the 3D frame.
export class ThreeWarriorRenderer {
  constructor(scene, warriorConfig, { stage3d, displayScale = 1, depth = 12 }) {
    this.stage = stage3d;
    this.profile = getFighterProfile(warriorConfig.id);
    this.displayScale = displayScale;
    this.model = buildWarrior(warriorConfig, this.profile);
    stage3d.scene.add(this.model.root);

    // Contact shadow: the shadow map gives the cast shadow, this grounds the feet.
    this.contact = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: softDot(), color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false }),
    );
    this.contact.renderOrder = 1;
    stage3d.scene.add(this.contact);

    this.fx2d = new AssetWarriorRenderer(scene, warriorConfig, { depth, displayScale, fxOnly: true });
    this.lane = this.laneTarget = depth > 12 ? -LANE : LANE;
    this.swing = 0.1;
  }

  isAvailable() { return true; }
  markReflected() { return this; }
  setAlpha() {}

  setDepthBase(base) {
    this.laneTarget = base > 13 ? LANE : -LANE;
    this.fx2d.setDepthBase(base);
  }

  setVisible(visible) {
    this.model.root.visible = visible;
    this.contact.visible = visible;
    this.fx2d.setVisible(visible);
  }

  setFlash(color, on) {
    if (this.flashing === on) return;
    this.flashing = on;
    this.model.setFlash(color, on);
  }

  // 0 unhurt .. 1 at death's door.
  setWounds(k) {
    if (this.wounds === k) return;
    this.wounds = k;
    this.model.setWounds(k);
  }

  render(x, baseY, facingRight, pose, state, specialRatio) {
    const dir = facingRight ? 1 : -1;
    const profile = this.profile;
    const unit = profile.renderScale * this.displayScale;
    const rig = computeRigGeometry(pose, profile, x + profile.renderOffsetX, baseY + profile.renderOffsetY, dir, unit);
    this.geometry = rig;
    this.lane += (this.laneTarget - this.lane) * 0.2;
    // Cloaks and plumes trail behind a moving fighter and settle when it stops.
    const travel = this.lastX === undefined ? 0 : (x - this.lastX) * dir;
    this.lastX = x;
    const trailing = 0.1 + Math.max(-0.35, Math.min(0.8, travel * 0.09));
    this.swing += (trailing - this.swing) * 0.1;
    const frames = poseTo3D(rig, dir, unit, this.lane, this.swing);
    this.model.apply(frames, unit);

    const lift = Math.max(0, GROUND_Y - baseY);
    const k = Math.max(0.3, 1 - lift / 320);
    this.contact.position.set(x, 0.6, this.lane);
    this.contact.scale.set(74 * this.displayScale * k, 1, 36 * this.displayScale * k);
    this.contact.material.opacity = 0.6 * k;

    // The trail follows the blade as the camera sees it, not as the flat rig
    // places it: the weapon is off the fight plane.
    const eye = this.stage.currentEye();
    const hand = projectToFightPlane({ x: frames.weapon.o[0], y: frames.weapon.o[1], z: frames.weapon.o[2] }, eye);
    const tip = projectToFightPlane({ x: frames.weaponTip[0], y: frames.weaponTip[1], z: frames.weaponTip[2] }, eye);
    this.fx2d.renderFx(x, baseY, dir, pose, specialRatio, { ...rig.weapon, handX: hand.x, handY: hand.y, tipX: tip.x, tipY: tip.y });
  }

  destroy() {
    this.stage.scene.remove(this.model.root, this.contact);
    this.model.dispose();
    this.contact.geometry.dispose();
    this.contact.material.map.dispose();
    this.contact.material.dispose();
    this.fx2d.destroy();
  }
}
