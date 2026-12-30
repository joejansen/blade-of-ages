import { darken, lighten, smooth, hard, stroke, form, disc, setMood } from '../vector/kit.js';
import { LINE_PX, LIGHT_PX, rng } from './props.js';

// Standing lights at the back edge of the fight floor. Each is modelled in
// screen pixels around its own base (0, 0), +y down, and declares what it is
// made of so the lighting shader can treat it like a fighter's armour.
//   box    drawing bounds
//   lamp   where its light sits, and how it burns
const INKED = { line: LINE_PX, light: LIGHT_PX };
const IRON = '#4a4c54';
const IRON_HI = '#8b909a';
const BRONZE = '#8a6428';
const BRONZE_HI = '#d8ae5e';
const WOOD = '#6a452a';
const PITCH = '#2a1c14';
const PAPER = '#ffd9a0';
const COAL = '#ff7a2e';
const COAL_HOT = '#ffc46a';
const STONE = '#8a8672';
const GLASS = '#ffcf80';
const STEEL = '#666c74';
const LENS = '#e6f2ff';
const HAZARD = '#c8a02c';

export const SETPIECE_SURFACE = {
  iron: [IRON, IRON_HI], gold: [BRONZE, BRONZE_HI], wood: [WOOD, PITCH], stone: [STONE],
  paintedSteel: [STEEL, HAZARD], glow: [PAPER, COAL, COAL_HOT, GLASS, LENS],
};

const FIRE = { color: 0xff9a48, flicker: 0.45, flame: 1 };
const LAMP = { color: 0xffb868, flicker: 0.14, flame: 0 };

function coals(ctx, y, r, seed) {
  const rand = rng(seed);
  for (let i = 0; i < 13; i++) {
    const x = (rand() - 0.5) * 2 * r * 0.85;
    disc(ctx, x, y - rand() * 7 + Math.abs(x) * 0.06, 3 + rand() * 3.6, rand() > 0.55 ? COAL_HOT : COAL, { line: 1.2 });
  }
}

const KINDS = {
  // Iron fire basket on three splayed legs.
  brazier: {
    box: [-46, -152, 46, 12],
    lamp: { ...FIRE, y: -140 },
    draw(ctx) {
      for (const [x0, x1] of [[-12, -34], [12, 34], [0, 4]]) {
        hard(ctx, [[x0 - 3, -96], [x0 + 3, -96], [x1 + 4, 2], [x1 - 4, 2]], x1 === 4 ? darken(IRON, 0.7) : IRON, { ...INKED, light: [2, 0] });
        smooth(ctx, [[x1 - 8, 4], [x1 - 4, -3], [x1 + 4, -3], [x1 + 8, 4]], IRON, { line: 1.6 });
      }
      hard(ctx, [[-27, -44], [27, -44], [28, -38], [-28, -38]], IRON, { line: 1.6 });
      coals(ctx, -120, 34, 4);
      hard(ctx, [[-38, -122], [38, -122], [24, -88], [-24, -88]], darken(IRON, 0.85), INKED);
      for (let i = -3; i <= 3; i++) stroke(ctx, [[i * 11, -120], [i * 7, -90]], 3.2, i % 2 ? IRON : IRON_HI, false);
      hard(ctx, [[-42, -127], [42, -127], [41, -119], [-41, -119]], IRON, { line: 1.8, light: [0, -2] });
      hard(ctx, [[-28, -94], [28, -94], [26, -86], [-26, -86]], IRON, { line: 1.8, light: [0, -2] });
      for (const x of [-34, -17, 0, 17, 34]) disc(ctx, x, -123, 1.8, IRON_HI, { line: 0.8 });
      for (const s of [-1, 1]) {
        smooth(ctx, [[s * 38, -126], [s * 43, -138], [s * 40, -146], [s * 36, -138]], IRON, { line: 1.6 });
      }
    },
  },
  // Pitch-soaked torch bound to a stake.
  torch: {
    box: [-20, -198, 24, 10],
    lamp: { ...FIRE, y: -190, color: 0xff8c3e },
    draw(ctx) {
      hard(ctx, [[-6, 4], [-4, -150], [5, -150], [7, 4]], WOOD, { ...INKED, light: [3, 0] });
      stroke(ctx, [[-1, -140], [0, -80], [-1, -10]], 1.2, darken(WOOD, 0.5));
      stroke(ctx, [[3, -120], [3, -60]], 1, darken(WOOD, 0.5), false);
      smooth(ctx, [[-10, -150], [-12, -170], [-7, -184], [6, -185], [12, -170], [10, -150]], PITCH, INKED);
      for (const y of [-154, -162, -170, -178]) stroke(ctx, [[-11, y + 3], [0, y + 6], [11, y]], 1.6, y % 4 ? COAL : lighten(PITCH, 0.2));
      disc(ctx, -3, -181, 3.4, COAL_HOT, { line: 0 });
      disc(ctx, 4, -183, 3, COAL_HOT, { line: 0 });
      hard(ctx, [[-9, -152], [9, -152], [8, -144], [-8, -144]], IRON, { line: 1.6 });
      smooth(ctx, [[-16, 8], [-10, -4], [0, -7], [12, -4], [18, 8]], STONE, { line: 1.8 });
    },
  },
  // Paper floor lantern in a jointed wooden frame.
  andon: {
    box: [-34, -128, 34, 8],
    lamp: { ...LAMP, y: -72, color: 0xffb46a },
    draw(ctx) {
      hard(ctx, [[-22, -112], [22, -112], [22, -14], [-22, -14]], PAPER, { line: 1.6, light: [2, -2] });
      for (const x of [-11, 0, 11]) stroke(ctx, [[x, -110], [x, -16]], 1.8, darken(WOOD, 0.8), false);
      for (const y of [-88, -64, -40]) stroke(ctx, [[-21, y], [21, y]], 1.8, darken(WOOD, 0.8), false);
      for (const s of [-1, 1]) hard(ctx, [[s * 21, -118], [s * 27, -118], [s * 28, 4], [s * 21, 4]], WOOD, { ...INKED, light: [2, 0] });
      hard(ctx, [[-30, -124], [30, -124], [27, -112], [-27, -112]], WOOD, INKED);
      hard(ctx, [[-29, -18], [29, -18], [29, -8], [-29, -8]], WOOD, INKED);
    },
  },
  // Iron lantern hung from a bracketed post.
  shiplamp: {
    box: [-24, -216, 56, 8],
    lamp: { ...LAMP, x: 34, y: -150 },
    draw(ctx) {
      hard(ctx, [[-10, 4], [-9, -204], [7, -204], [9, 4]], WOOD, { ...INKED, light: [4, -1] });
      for (const x of [-4, 2]) stroke(ctx, [[x, -190], [x + 1, -100], [x, -8]], 1.2, darken(WOOD, 0.5));
      for (const y of [-196, -60]) hard(ctx, [[-13, y], [11, y], [11, y + 9], [-13, y + 9]], IRON, { line: 1.8 });
      stroke(ctx, [[2, -192], [22, -200], [36, -190]], 5.5, '#1c1411');
      stroke(ctx, [[2, -192], [22, -200], [36, -190]], 3, IRON_HI);
      stroke(ctx, [[34, -190], [34, -176]], 2.4, IRON_HI, false);
      hard(ctx, [[23, -166], [45, -166], [43, -136], [25, -136]], GLASS, { line: 1.6 });
      stroke(ctx, [[34, -166], [34, -136]], 2.4, darken(IRON, 0.6), false);
      hard(ctx, [[27, -178], [41, -178], [50, -166], [18, -166]], IRON, INKED);
      hard(ctx, [[20, -136], [48, -136], [45, -128], [23, -128]], IRON, INKED);
      hard(ctx, [[-16, 6], [-14, -14], [13, -14], [15, 6]], darken(WOOD, 0.85), INKED);
    },
  },
  // Bronze bowl on a fluted marble plinth.
  firebowl: {
    box: [-48, -158, 48, 10],
    lamp: { ...FIRE, y: -146, color: 0xffa04a },
    draw(ctx) {
      hard(ctx, [[-22, -10], [-18, -86], [18, -86], [22, -10]], STONE, INKED);
      for (const x of [-11, -4, 4, 11]) stroke(ctx, [[x * 0.9, -82], [x * 1.1, -14]], 1.6, darken(STONE, 0.55), false);
      hard(ctx, [[-28, -98], [28, -98], [23, -84], [-23, -84]], STONE, INKED);
      hard(ctx, [[-32, -13], [32, -13], [34, 6], [-34, 6]], darken(STONE, 0.9), INKED);
      coals(ctx, -128, 36, 9);
      smooth(ctx, [[-44, -130], [44, -130], [34, -110], [14, -99], [-14, -99], [-34, -110]], BRONZE, INKED);
      hard(ctx, [[-46, -134], [46, -134], [44, -126], [-44, -126]], BRONZE, { line: 1.8, light: [0, -2] });
      for (let x = -36; x <= 36; x += 9) disc(ctx, x, -130, 2, BRONZE_HI, { line: 0.8 });
      stroke(ctx, [[-28, -118], [0, -108], [28, -118]], 1.6, BRONZE_HI);
    },
  },
  // A ring of stones round burning logs.
  campfire: {
    box: [-70, -62, 70, 16],
    lamp: { ...FIRE, y: -44, flame: 1.35, power: 0.65 },
    draw(ctx) {
      const r = rng(6);
      for (let i = 0; i < 5; i++) smooth(ctx, rockPoints(-44 + i * 22, -8, 13, r), darken(STONE, 0.7), { line: 1.6 });
      coals(ctx, -10, 38, 7);
      for (const [x0, y0, x1, y1] of [[-34, -4, 20, -42], [34, -4, -18, -44], [-10, 0, 6, -54]]) {
        const nx = (y1 - y0) * 0.11;
        const ny = (x0 - x1) * 0.11;
        hard(ctx, [[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]], PITCH, { ...INKED, light: [2, -2] });
        stroke(ctx, [[x0 + (x1 - x0) * 0.3, y0 + (y1 - y0) * 0.3], [x0 + (x1 - x0) * 0.8, y0 + (y1 - y0) * 0.8]], 2.2, COAL, false);
      }
      for (let i = 0; i < 6; i++) smooth(ctx, rockPoints(-52 + i * 21, 3, 14, r), STONE, { line: 1.8, light: LIGHT_PX });
    },
  },
  // Deck floodlight on a steel stand.
  floodlight: {
    box: [-40, -166, 40, 8],
    lamp: { ...LAMP, y: -136, color: 0xd6e8ff, flicker: 0.03, power: 0.7 },
    draw(ctx) {
      hard(ctx, [[-5, -108], [5, -108], [6, -8], [-6, -8]], STEEL, { ...INKED, light: [2, 0] });
      for (const s of [-1, 1]) stroke(ctx, [[s * 3, -52], [s * 26, 0]], 5, STEEL, false);
      hard(ctx, [[-32, -8], [32, -8], [34, 4], [-34, 4]], HAZARD, INKED);
      for (let x = -24; x < 30; x += 16) hard(ctx, [[x, -7], [x + 7, -7], [x + 2, 3], [x - 5, 3]], '#1c1411', { line: 0 });
      hard(ctx, [[-34, -160], [34, -160], [30, -112], [-30, -112]], STEEL, INKED);
      hard(ctx, [[-28, -154], [28, -154], [25, -118], [-25, -118]], LENS, { line: 1.8 });
      for (const x of [-13, 0, 13]) stroke(ctx, [[x, -153], [x * 0.92, -119]], 2, darken(STEEL, 0.5), false);
      stroke(ctx, [[-27, -136], [27, -136]], 2, darken(STEEL, 0.5), false);
    },
  },
};

function rockPoints(x, y, r, rand) {
  return [[x - r, y + 4], [x - r * 0.8, y - r * (0.5 + rand() * 0.3)], [x, y - r * (0.75 + rand() * 0.3)], [x + r * 0.85, y - r * (0.4 + rand() * 0.3)], [x + r, y + 4]];
}

// Where they stand: x, and y of the base on the painted floor. Outside the
// fighters' starting marks (370 and 910), so neither side begins in front of
// a lamp, and inside the tall foreground props at the edges.
const PLACES = {
  castle: [['brazier', 272, 566], ['brazier', 1008, 566]],
  dojo: [['andon', 268, 552], ['andon', 1012, 552]],
  longship: [['shiplamp', 250, 550], ['shiplamp', 1020, 550]],
  colosseum: [['firebowl', 264, 560], ['firebowl', 1016, 560]],
  steppe: [['torch', 262, 552], ['campfire', 990, 548]],
  thermopylae: [['torch', 268, 556], ['campfire', 1000, 552]],
  dock: [['shiplamp', 250, 560], ['shiplamp', 1012, 560]],
  savanna: [['torch', 262, 552], ['campfire', 1000, 544]],
  temple: [['firebowl', 266, 566], ['firebowl', 1014, 566]],
  carrier: [['floodlight', 262, 552], ['floodlight', 1018, 552]],
};

export const setpieceKinds = () => Object.keys(KINDS);
export const getSetpieceKind = kind => KINDS[kind];
export const getSetpieces = arena => (PLACES[arena] ?? []).map(([kind, x, y]) => ({ kind, x, y, ...KINDS[kind] }));

export function drawSetpiece(ctx, kind) {
  setMood({ shadow: 0.58, light: LIGHT_PX });
  try {
    KINDS[kind].draw(ctx);
  } finally {
    setMood();
  }
}
