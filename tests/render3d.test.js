import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_WIDTH, GAME_HEIGHT, GROUND_Y } from '../src/config/constants.js';
import { FIGHTER_PROFILES } from '../src/config/fighterProfiles.js';
import { sampleAnimationPose } from '../src/fighters/animationClips.js';
import { computeRigGeometry } from '../src/fighters/rigGeometry.js';
import { fightCamera, projectToFightPlane, toStage } from '../src/render3d/fightCamera.js';
import { poseTo3D } from '../src/render3d/pose3d.js';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { view3d } from '../src/render3d/mode.js';
import { retire, releaseRetired } from '../src/render3d/retire.js';
import { Stage3D } from '../src/render3d/Stage3D.js';
import { Piece, body } from '../src/render3d/warriors/forms.js';
import { detail, setWounds, soak } from '../src/render3d/warriors/detail.js';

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

// --- The layer is opt-in -----------------------------------------------------

test('the game never loads three.js unless the 3D layer is asked for', () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../src');
  const seen = new Set();
  const packages = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    // Static imports only: `import x from '…'`, `import '…'`, `export … from '…'`.
    const source = readFileSync(file, 'utf8');
    for (const [, spec] of source.matchAll(/^\s*(?:import|export)\b[^'"()]*?['"]([^'"]+)['"]/gm)) {
      if (spec.startsWith('.')) walk(resolve(dirname(file), spec));
      else packages.add(spec.split('/')[0]);
    }
  };
  walk(resolve(root, 'main.js'));
  assert.ok(seen.has(resolve(root, 'render3d/mode.js')), 'the switch itself is part of the game');
  assert.ok(packages.has('phaser'), 'the walk follows imports');
  assert.ok(!packages.has('three'), 'three.js is only reached through a dynamic import');
  assert.deepEqual([...seen].filter(f => f.includes('/render3d/')).map(f => f.slice(root.length + 1)), ['render3d/mode.js']);
});

test('the 3D layer is off, and stays unloaded, when the page does not ask for it', async () => {
  assert.equal(view3d.enabled, false);
  assert.equal(view3d.ready, false);
  await view3d.load();
  assert.equal(view3d.module, null);
  assert.equal(view3d.ready, false);
});

// --- Fight to fight ----------------------------------------------------------

test('retired materials are kept until released, then disposed once', () => {
  const disposed = [];
  const materials = ['a', 'b', 'c'].map(name => ({ dispose: () => disposed.push(name) }));
  materials.forEach(retire);
  assert.deepEqual(disposed, [], 'nothing is let go while the next fight is still building');
  releaseRetired();
  assert.deepEqual(disposed, ['a', 'b', 'c']);
  releaseRetired();
  assert.deepEqual(disposed, ['a', 'b', 'c'], 'a second release has nothing left to dispose');
});

// --- The body ----------------------------------------------------------------

const BODY = ['torso', 'head', ...['front', 'back'].flatMap(s => ['UpperArm', 'Forearm', 'Thigh', 'Shin', 'Foot'].map(n => s + n))];

function figure(profile) {
  const { rig } = profile;
  const nominal = { torso: rig.torso, UpperArm: rig.upperArm, Forearm: rig.forearm, Thigh: rig.thigh, Shin: rig.shin };
  const pieces = Object.fromEntries(BODY.map(name => [name, new Piece(nominal[name.replace(/^(front|back)/, '')] ?? 1)]));
  const plain = () => new THREE.MeshStandardMaterial();
  body(pieces, { torso: plain(), arm: plain(), hand: plain(), leg: plain(), foot: plain() });
  for (const name of BODY) pieces[name].seal();
  return pieces;
}

test('a body is sound geometry, with skin over each elbow and knee', () => {
  const pieces = figure(FIGHTER_PROFILES.knight);
  const sleeves = [];
  for (const name of BODY) pieces[name].group.traverse((object) => {
    if (!object.isMesh) return;
    for (const [key, attribute] of Object.entries(object.geometry.attributes)) {
      assert.ok(attribute.array.every(Number.isFinite), `${name} ${key} is finite`);
    }
    if (object.isSkinnedMesh) sleeves.push([name, object]);
  });
  // A sleeve hangs from the upper piece of its joint.
  assert.deepEqual(sleeves.map(([name]) => name).sort(), ['backThigh', 'backUpperArm', 'frontThigh', 'frontUpperArm']);
  for (const [name, mesh] of sleeves) {
    const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
    let upper = 0;
    let lower = 0;
    for (let i = 0; i < position.count; i++) {
      assert.deepEqual([skinIndex.getX(i), skinIndex.getY(i)], [0, 1]);
      near(skinWeight.getX(i) + skinWeight.getY(i), 1, `${name} sleeve weights`);
      assert.equal(skinWeight.getZ(i) + skinWeight.getW(i), 0);
      upper = Math.max(upper, skinWeight.getX(i));
      lower = Math.max(lower, skinWeight.getY(i));
    }
    // Its ends belong wholly to one piece or the other, or a seam would show.
    near(upper, 1, `${name} sleeve ends on the upper piece`, 1e-3);
    near(lower, 1, `${name} sleeve ends on the lower piece`, 1e-3);
  }
});

test('a sleeve stays on its joint however the limb is posed', () => {
  const profile = FIGHTER_PROFILES.knight;
  const pieces = figure(profile);
  const unit = 2;
  for (const dir of [1, -1]) for (const state of ['idle', 'walk', 'heavyAttack', 'crouch', 'knockdown']) for (let t = 0; t <= 900; t += 150) {
    const pose = sampleAnimationPose(state, t, profile, { facingRight: dir > 0, verticalVelocity: 0 });
    const frames = poseTo3D(computeRigGeometry(pose, profile, 200, GROUND_Y, dir, unit), dir, unit, 13);
    for (const name of BODY) pieces[name].place(frames[name], unit);
    for (const [upper, lower] of [['frontUpperArm', 'frontForearm'], ['backUpperArm', 'backForearm'], ['frontThigh', 'frontShin'], ['backThigh', 'backShin']]) {
      const mesh = pieces[upper].group.children.find(child => child.isSkinnedMesh);
      const [byUpper, byLower] = mesh.skeleton.bones.map((bone, i) => new THREE.Vector3(0, -pieces[upper].nominal, 0)
        .applyMatrix4(mesh.skeleton.boneInverses[i]).applyMatrix4(bone.matrix));
      // The joint, carried by either bone, is the one point in space...
      assert.ok(byUpper.distanceTo(byLower) < 1e-3, `${state} ${upper}: the joint is ${byUpper.distanceTo(byLower)} apart`);
      // ...and it is where the lower piece begins.
      assert.ok(byLower.distanceTo(new THREE.Vector3(...frames[lower].o)) < 1e-3, `${state} ${lower} begins at the joint`);
    }
  }
});

// --- Wear --------------------------------------------------------------------

test('fresh blood follows lost health, on the materials that take it', () => {
  const armour = detail(new THREE.MeshStandardMaterial(), { wounds: 0.8 });
  const glass = detail(new THREE.MeshStandardMaterial());
  const plain = new THREE.MeshStandardMaterial();
  for (const [lost, shown] of [[0, 0], [0.5, 0.4], [1, 0.8]]) {
    setWounds([armour, glass, plain], lost);
    near(armour.userData.wear.uniforms.uWear2.value.w, shown, `wounds at ${lost} lost`);
    assert.equal(glass.userData.wear.uniforms.uWear2.value.w, 0);
  }
});

test('the wear shader finds every place it patches in three.js', () => {
  const material = detail(new THREE.MeshStandardMaterial(), { fray: {}, fuzz: { comb: 100 } });
  const standard = THREE.ShaderLib.standard;
  const shader = { uniforms: {}, vertexShader: standard.vertexShader, fragmentShader: standard.fragmentShader };
  // A patch that finds no anchor changes nothing and says nothing.
  const patches = [];
  for (const stage of ['vertexShader', 'fragmentShader']) {
    const original = shader[stage];
    shader[stage] = { replace(anchor, text) { patches.push([stage, anchor, original.includes(anchor), text.includes(anchor)]); return this; } };
  }
  material.onBeforeCompile(shader);
  assert.equal(patches.length, 6);
  for (const [stage, anchor, found, kept] of patches) {
    assert.ok(found, `${stage} still has ${anchor}`);
    assert.ok(kept, `${anchor} is kept by its patch`);
  }
  for (const name of ['uWear', 'uWear2', 'uWet', 'uFray', 'uFuzz', 'uComb']) assert.ok(shader.uniforms[name], `${name} is supplied`);
  assert.equal(shader.uniforms.uWet, soak, 'every fighter material shares the one wetness');
});

// --- The stage ---------------------------------------------------------------

test('a flash reaches as far as it was asked to, from the light that is free', () => {
  const slot = life => ({ light: new THREE.PointLight(0xffffff, 0, 900, 2), peak: 0, life, duration: 1 });
  const stage = { flashes: [slot(120), slot(0), slot(40)] };
  const reach = (options) => {
    Stage3D.prototype.flash.call(stage, 400, 500, 0xffc890, options);
    const lit = stage.flashes.filter(f => f.life === (options.duration ?? 220));
    assert.equal(lit.length, 1);
    return lit[0].light.distance;
  };
  // What the game asks for: a light hit, a heavy one, a special.
  const light = reach({ radius: 320, intensity: 0.8, duration: 170 });
  assert.equal(stage.flashes[1].life, 170, 'the spent light is the one reused');
  const heavy = reach({ radius: 460, intensity: 1.3, duration: 260 });
  const special = reach({ radius: 560, intensity: 1.5, duration: 620 });
  assert.ok(light < heavy && heavy < special, `reach follows radius: ${light}, ${heavy}, ${special}`);
  near(special / light, 560 / 320, 'in proportion');
  near(reach({ duration: 221 }), 900, 'a flash with no radius is the stock one');
});

test('no 3D shader hands smoothstep its edges the wrong way round', () => {
  // GLSL leaves smoothstep(a, b, x) undefined when a >= b.
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../src/render3d');
  const files = readdirSync(root, { recursive: true }).filter(f => f.endsWith('.js'));
  assert.ok(files.length > 20);
  let checked = 0;
  for (const file of files) {
    const source = readFileSync(resolve(root, file), 'utf8');
    for (const [call, a, b] of source.matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g)) {
      checked++;
      assert.ok(Number(a) < Number(b), `${file}: ${call}`);
    }
  }
  assert.ok(checked > 10, 'the scan finds the shaders');
});
