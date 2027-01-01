import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_WIDTH, GAME_HEIGHT, GROUND_Y } from '../src/config/constants.js';
import { FIGHTER_PROFILES } from '../src/config/fighterProfiles.js';
import { sampleAnimationPose } from '../src/fighters/animationClips.js';
import { computeRigGeometry } from '../src/fighters/rigGeometry.js';
import { fightCamera, projectToFightPlane, toStage } from '../src/render3d/fightCamera.js';
import { poseTo3D } from '../src/render3d/pose3d.js';

const near = (a, b, message, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${message}: ${a} != ${b}`);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const VIEWS = [
  { cx: 640, cy: 360, zoom: 1 },
  { cx: 590, cy: 402, zoom: 1.16 },
  { cx: 700, cy: 470, zoom: 1.3 },
];

test('the fight plane lands exactly where the Phaser camera draws it', () => {
  for (const view of VIEWS) {
    const f = fightCamera(view);
    for (const [px, py] of [[view.cx, view.cy], [100, 580], [1180, 344], [640, 0], [0, 720]]) {
      // Through the 3D frustum, to normalised device coordinates...
      const p = toStage(px, py);
      const depth = f.eye.z - p.z;
      const ndcX = ((p.x - f.eye.x) * f.near / depth - f.left) / (f.right - f.left) * 2 - 1;
      const ndcY = ((p.y - f.eye.y) * f.near / depth - f.bottom) / (f.top - f.bottom) * 2 - 1;
      // ...and through the Phaser camera.
      near(ndcX, (px - view.cx) * view.zoom / (GAME_WIDTH / 2), `x of ${px},${py} at zoom ${view.zoom}`);
      near(ndcY, -(py - view.cy) * view.zoom / (GAME_HEIGHT / 2), `y of ${px},${py} at zoom ${view.zoom}`);
      const back = projectToFightPlane(p, f.eye);
      near(back.x, px, 'plane point projects to itself (x)');
      near(back.y, py, 'plane point projects to itself (y)');
    }
  }
});

test('depth gives parallax: nearer points move further across the frame', () => {
  const { eye } = fightCamera({ cx: 640, cy: 360, zoom: 1 });
  const far = projectToFightPlane({ x: 100, y: 0, z: -1000 }, eye);
  const close = projectToFightPlane({ x: 100, y: 0, z: 600 }, eye);
  assert.ok(Math.abs(far.x - 640) < 540 && Math.abs(close.x - 640) > 540);
  assert.ok(far.y < GROUND_Y && close.y > GROUND_Y, 'the floor recedes up the frame toward the horizon');
});

const states = [
  'idle', 'walking', 'jumping', 'crouching', 'lightAttack', 'heavyAttack', 'special', 'blocking', 'hit', 'defeated', 'victory',
  'light2', 'light3', 'airAttack', 'hitHeavy', 'stunned', 'getup', 'dash', 'backdash',
];
const PIECES = [
  'torso', 'frontSkirt', 'backSkirt', 'cape', 'shield', 'head', 'frontUpperArm', 'frontForearm', 'backUpperArm', 'backForearm',
  'frontThigh', 'frontShin', 'backThigh', 'backShin', 'frontFoot', 'backFoot', 'weapon',
];

for (const [id, profile] of Object.entries(FIGHTER_PROFILES)) {
  test(`${id}: every clip gives a rigid, connected, mirrored 3D pose`, () => {
    const unit = 2;
    for (const state of states) for (let t = 0; t <= 1800; t += 50) {
      const pose = sampleAnimationPose(state, t, profile, { facingRight: true, verticalVelocity: -120 });
      const right = poseTo3D(computeRigGeometry(pose, profile, 200, GROUND_Y, 1, unit), 1, unit, 13);
      const left = poseTo3D(computeRigGeometry(pose, profile, 200, GROUND_Y, -1, unit), -1, unit, 13);
      for (const name of PIECES) {
        const f = right[name];
        const m = left[name];
        for (const axis of ['x', 'y', 'z']) near(Math.hypot(...f[axis]), 1, `${state} ${name} ${axis} is unit`);
        near(dot(f.x, f.y), 0, `${state} ${name} x⊥y`);
        near(dot(f.y, f.z), 0, `${state} ${name} y⊥z`);
        near(dot(f.x, f.z), 0, `${state} ${name} x⊥z`);
        // Facing right is a rotation; facing left is its mirror image.
        near(dot(cross(f.x, f.y), f.z), 1, `${state} ${name} right-handed facing right`);
        near(dot(cross(m.x, m.y), m.z), -1, `${state} ${name} mirrored facing left`);
        near(f.o[0] + m.o[0], 400, `${state} ${name} mirrored origin`);
        near(f.o[1], m.o[1], `${state} ${name} same height mirrored`);
        near(f.o[2], m.o[2], `${state} ${name} same depth mirrored`);
        assert.ok(f.len > 0 && Number.isFinite(f.len), `${state} ${name} has length`);
      }
      // Limbs stay joined: a lower piece starts where the upper one ends.
      for (const [upper, lower] of [['frontUpperArm', 'frontForearm'], ['backUpperArm', 'backForearm'], ['frontThigh', 'frontShin'], ['backThigh', 'backShin']]) {
        const u = right[upper];
        for (let i = 0; i < 3; i++) near(u.o[i] - u.y[i] * u.len, right[lower].o[i], `${state} ${upper} meets ${lower}`, 1e-5);
      }
      // The viewer's-side limbs really are nearer the viewer.
      assert.ok(right.frontUpperArm.o[2] > right.backUpperArm.o[2] && right.frontThigh.o[2] > right.backThigh.o[2]);
      // Feet never sink through the floor.
      assert.ok(right.frontFoot.o[1] > 0 && right.backFoot.o[1] > 0, `${state} feet above the floor`);
    }
  });
}
