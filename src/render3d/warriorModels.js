import * as THREE from 'three';
import { Piece } from './warriors/forms.js';
import { setWounds } from './warriors/detail.js';
import { retire } from './retire.js';
import { knight } from './warriors/knight.js';
import { samurai } from './warriors/samurai.js';
import { viking } from './warriors/viking.js';
import { gladiator } from './warriors/gladiator.js';
import { mongol } from './warriors/mongol.js';
import { spartan } from './warriors/spartan.js';
import { pirate } from './warriors/pirate.js';
import { zulu } from './warriors/zulu.js';
import { conquistador } from './warriors/conquistador.js';
import { seal } from './warriors/seal.js';

// Fighters as articulated figures: one rigid piece per bone of the 2D rig,
// built in code (warriors/) and placed every frame by the frames in
// pose3d.js. A body is lofted from anatomical sections and its costume is
// cut from the same sections, so armour and clothing fit what they cover.
// This is also where an imported, skinned model would plug in: the same
// frames, copied onto bones instead of onto pieces.

const BUILD = { knight, samurai, viking, gladiator, mongol, spartan, pirate, zulu, conquistador, seal };

const NAMES = [
  'backThigh', 'backShin', 'backFoot', 'backUpperArm', 'backForearm', 'shield', 'cape',
  'backSkirt', 'torso', 'frontSkirt', 'head',
  'frontThigh', 'frontShin', 'frontFoot', 'frontUpperArm', 'frontForearm', 'weapon',
];
// Pieces that stretch to their bone's solved length.
const NOMINAL = rig => ({
  torso: rig.torso, backUpperArm: rig.upperArm, frontUpperArm: rig.upperArm, backForearm: rig.forearm, frontForearm: rig.forearm,
  backThigh: rig.thigh, frontThigh: rig.thigh, backShin: rig.shin, frontShin: rig.shin,
});

// How much dirt each piece gathers: [at its joint, at its far end, its length].
// Feet and hems are in the mud; heads and shoulders only catch what is thrown.
const DIRT = {
  Foot: [0.85, 0.85, 1], Shin: [0.22, 0.72, 27], Thigh: [0.1, 0.3, 28], Skirt: [0.1, 0.62, 24], torso: [0.22, 0.1, 40],
  UpperArm: [0.12, 0.2, 22], Forearm: [0.2, 0.45, 21], head: [0.14, 0.1, 20], weapon: [0.12, 0.12, 1], shield: [0.3, 0.45, 26], cape: [0.1, 0.85, 40],
};

// Builds a fighter. Returns { root, apply(frames, unit), setFlash(color, on), setWounds(k), dispose() }.
export function buildWarrior(config, profile) {
  const nominal = NOMINAL(profile.rig);
  const pieces = {};
  const root = new THREE.Group();
  for (const name of NAMES) {
    const piece = pieces[name] = new Piece(nominal[name] ?? 1);
    // Each piece reads a different part of the wear, or both arms would be
    // scratched alike.
    const n = NAMES.indexOf(name) + 1;
    piece.seed = [n * 37.3, n * 91.7, n * 53.9];
    piece.dirt = DIRT[name] ?? DIRT[name.replace(/^(front|back)/, '')];
    root.add(piece.group);
  }
  (BUILD[config.id] ?? knight)(pieces, profile.trail.renderedWeaponLength);
  const all = [...new Set(NAMES.flatMap(name => pieces[name].seal()))];
  const resting = all.map(m => ({ emissive: m.emissive.clone(), intensity: m.emissiveIntensity }));
  return {
    root,
    apply(frames, unit) {
      for (const name of NAMES) pieces[name].place(frames[name], unit);
    },
    // Wash the whole figure toward a colour (white on a clean hit).
    setFlash(color, on) {
      all.forEach((m, i) => {
        if (on) { m.emissive.set(color); m.emissiveIntensity = 0.9; } else { m.emissive.copy(resting[i].emissive); m.emissiveIntensity = resting[i].intensity; }
      });
    },
    // 0 fresh .. 1 beaten: blood shows on skin, cloth and armour.
    setWounds(k) { setWounds(all, k); },
    dispose() {
      root.traverse((object) => { object.geometry?.dispose(); object.skeleton?.dispose(); });
      for (const m of all) {
        for (const value of Object.values(m)) if (value?.isTexture) value.dispose();
        retire(m);
      }
    },
  };
}
