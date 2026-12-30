import test from 'node:test';
import assert from 'node:assert/strict';
import { bakeDrawnSurface, distanceField, packNormals, METAL_CODE } from '../src/render/relief.js';
import { buildPalette, materialOf, MATERIALS } from '../src/render/materials.js';
import { LOOKS, menuLook, plainRain } from '../src/render/looks.js';
import { darken, lighten } from '../src/art/vector/kit.js';
import { vectorWarriorIds, getVectorSurface } from '../src/art/vector/index.js';
import { stageIds, getStage, FOREGROUND_SURFACE } from '../src/art/stage/index.js';
import { setpieceKinds, getSetpieceKind, getSetpieces, drawSetpiece, SETPIECE_SURFACE } from '../src/art/stage/setpieces.js';
import { GROUND_Y, GAME_WIDTH } from '../src/config/constants.js';
import { recordingContext } from './vectorCheck.js';

// START_X in FightScene.js, which needs Phaser and so cannot load here.
const START_X = [370, GAME_WIDTH - 370];

test('distance field grows away from the mask and stops at its cap', () => {
  const mask = new Uint8Array(9 * 9);
  mask[4 * 9 + 4] = 1;
  const d = distanceField(mask, 9, 9, 3, false);
  assert.equal(d[4 * 9 + 4], 0);
  assert.equal(d[4 * 9 + 6], 2);
  assert.equal(d[4 * 9 + 0], 3);
});

test('level ground packs to a flat normal; a slope leans downhill', () => {
  const flat = packNormals(new Float32Array(9).fill(5), 3, 3, 1, new Uint8Array(36));
  assert.deepEqual([flat[16], flat[17]], [128, 128]);
  const rising = packNormals(Float32Array.from({ length: 9 }, (_, i) => i % 3), 3, 3, 1, new Uint8Array(36));
  assert.ok(rising[16] < 128, 'height rising to the right faces left');
  assert.equal(rising[17], 128);
});

test('a drawn plate bakes rounded edges and its metal code', () => {
  const w = 40;
  const n = w * w;
  const color = new Uint8Array(n * 4);
  const material = new Uint8Array(n * 4);
  for (let y = 5; y < 35; y++) for (let x = 5; x < 35; x++) {
    color.set([200, 200, 200, 255], (y * w + x) * 4);
    material.set([255, 77, 150, 255], (y * w + x) * 4);
  }
  const s = bakeDrawnSurface({ color, material, glow: null, w, h: w, unit: 2 });
  const row = 20 * w;
  assert.ok(s[(row + 6) * 4] < 110, 'left edge faces left');
  assert.ok(s[(row + 33) * 4] > 146, 'right edge faces right');
  assert.equal(s[(row + 20) * 4 + 3], METAL_CODE);
});

test('shaded and lit variants of a colour keep its material', () => {
  const palette = buildPalette({ steel: ['#8899aa'] });
  assert.equal(materialOf(lighten(darken('#8899aa', 0.6), 0.2), palette), MATERIALS.steel);
  assert.equal(materialOf('#123456', palette), MATERIALS.cloth);
  assert.throws(() => buildPalette({ cheese: ['#ffffff'] }), /Unknown material/);
});

test('every surface palette names real materials and assigns each colour once', () => {
  const surfaces = [...vectorWarriorIds().map(id => [id, getVectorSurface(id)]), ['foreground', FOREGROUND_SURFACE], ['setpieces', SETPIECE_SURFACE]];
  for (const [name, surface] of surfaces) {
    assert.ok(surface, `${name} declares its materials`);
    const colors = Object.values(surface).flat();
    assert.equal(buildPalette(surface).size, colors.length, `${name}: a colour is listed under two materials`);
    for (const c of colors) assert.match(c, /^#[0-9a-f]{6}$/i, `${name}: ${c}`);
  }
});

test('every arena has its own look, and menus reuse it without a doorway or sun', () => {
  assert.deepEqual(Object.keys(LOOKS).sort(), [...stageIds()].sort());
  for (const id of stageIds()) {
    for (const look of [LOOKS[id], menuLook(id)]) {
      for (const key of ['sky', 'ground', 'key', 'fog', 'grade']) assert.ok(look[key], `${id}.${key}`);
      for (const key of ['wet', 'gloss', 'rain']) assert.ok(look[key] >= 0 && look[key] <= 1, `${id}.${key} ${look[key]}`);
    }
    assert.equal(menuLook(id).raySource, undefined);
    assert.equal(menuLook(id).rain, 0, 'menus stay dry');
    if (LOOKS[id].indoors) {
      assert.ok(LOOKS[id].rainRect, `${id}: rain needs an opening to be seen through`);
      assert.equal(LOOKS[id].wet, 0, `${id}: no rain, no puddles`);
    }
  }
});

test('the plain look rains wherever the shader look does, and only outdoors', () => {
  for (const id of stageIds()) {
    const look = LOOKS[id];
    const layers = plainRain(look);
    assert.equal(layers.length > 0, look.rain > 0, id);
    for (const { near, every, color, clip } of layers) {
      assert.ok(every > 0 && color > 0 && color <= 0xffffff, id);
      if (look.indoors) {
        assert.equal(near, false, `${id}: rain in the room`);
        assert.deepEqual(clip, look.rainRect);
      }
    }
    assert.deepEqual(plainRain(menuLook(id)), [], `${id}: menus stay dry`);
  }
});

for (const kind of setpieceKinds()) {
  test(`${kind}: draws inside its texture`, () => {
    const { ctx, seen, depth } = recordingContext();
    drawSetpiece(ctx, kind);
    assert.equal(depth(), 0, 'save/restore balanced');
    const [x0, y0, x1, y1] = getSetpieceKind(kind).box;
    assert.ok(seen.length > 10, 'draws something');
    for (const [x, y] of seen) {
      assert.ok(x >= x0 && x <= x1 && y >= y0 && y <= y1, `(${x.toFixed(0)}, ${y.toFixed(0)}) outside ${x0},${y0},${x1},${y1}`);
    }
  });
}

test('standing lights are behind the fighters, on the floor, clear of the start marks', () => {
  for (const id of stageIds()) for (const { kind, x, y } of getSetpieces(id)) {
    assert.ok(y > getStage(id).horizon - 20 && y < GROUND_Y, `${id} ${kind} base ${y}`);
    for (const start of START_X) assert.ok(Math.abs(x - start) > 60, `${id} ${kind} hides a fighter at ${start}`);
  }
});
