import { GROUND_Y } from '../config/constants.js';

// Turns the 2D rig solve (fighters/rigGeometry.js) into a 3D pose: one frame
// per body piece, in stage space (see fightCamera.js).
//
// The rig already says where every joint is in the side view. Depth comes
// from anatomy: the weapon-side ("front") limbs sit toward the viewer, the
// others away, at shoulder and hip width. A frame is an origin, three unit
// axes and the piece's length:
//   y  along the piece (up the spine; from elbow back to shoulder on a limb,
//      which is authored hanging down from its joint)
//   z  toward the viewer's side of the body
//   x  the way the fighter faces
// A fighter facing left gets left-handed frames, which mirrors the model
// exactly as the 2D game mirrors its sprites.
//
// This is the seam for imported models: a skinned mesh is driven by copying
// these frames onto its bones instead of onto the built pieces.

// Half-widths in rig units.
export const SHOULDER_HALF = 14.5;
export const HIP_HALF = 7.5;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scaled = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const length = a => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = length(a) || 1; return scaled(a, 1 / l); };
const VIEWER = [0, 0, 1];

// A frame whose y axis is `up`, with z as close to `side` as that allows.
function frame(origin, up, side, dir, len) {
  const y = norm(up);
  let z = sub(side, scaled(y, dot(side, y)));
  // A piece pointing straight at the viewer has no "side"; fall back to up.
  if (length(z) < 1e-4) z = sub([0, 1, 0], scaled(y, y[1]));
  z = norm(z);
  return { o: origin, x: scaled(cross(y, z), dir), y, z, len };
}

const hanging = (start, end, dir) => frame(start, sub(start, end), VIEWER, dir, length(sub(end, start)));

// How far a hanging cloth swings with the thigh under it (the rest is gravity).
const DRAPE = 0.72;
const drape = (thigh, dir) => frame(thigh.o, [thigh.y[0] * DRAPE, thigh.y[1] * DRAPE + (1 - DRAPE), thigh.y[2] * DRAPE], VIEWER, dir, 1);

// How far ahead of the off hand a shield is carried, in rig units (the 2D
// game's figure: it has to show past the body).
const SHIELD_REACH = 7;

// rig: computeRigGeometry() output. unit: stage pixels per rig unit.
// lane: the fighter's depth, so two fighters do not share a plane.
// swing: how far a cloak trails behind its wearer (0 hangs straight down).
export function poseTo3D(rig, dir, unit = 1, lane = 0, swing = 0) {
  const at = (p, z) => [p.x, GROUND_Y - p.y, lane + z * unit];
  const chain = (c, zs) => ({ root: at(c.root, zs[0]), joint: at(c.joint, zs[1]), end: at(c.end, zs[2]) });
  const S = SHOULDER_HALF;
  const H = HIP_HALF;
  const frontArm = chain(rig.frontArm, [S, S + 3, S * 0.45]);
  const backArm = chain(rig.backArm, [-S, -S - 3, -S * 0.5]);
  const frontLeg = chain(rig.frontLeg, [H, H + 1.5, H + 1]);
  const backLeg = chain(rig.backLeg, [-H, -H - 1.5, -H - 1]);
  const hip = at(rig.hip, 0);
  const neck = at(rig.neck, 0);
  const spine = sub(neck, hip);
  const grip = [rig.weapon.handX, GROUND_Y - rig.weapon.handY, frontArm.end[2]];
  const tip = [rig.weapon.tipX, GROUND_Y - rig.weapon.tipY, frontArm.end[2]];
  const flat = origin => ({ o: origin, x: [dir, 0, 0], y: [0, 1, 0], z: VIEWER, len: 1 });
  const limb = c => [hanging(c.root, c.joint, dir), hanging(c.joint, c.end, dir)];
  const [frontUpperArm, frontForearm] = limb(frontArm);
  const [backUpperArm, backForearm] = limb(backArm);
  const [frontThigh, frontShin] = limb(frontLeg);
  const [backThigh, backShin] = limb(backLeg);
  return {
    // The shoulder line sets how far the chest is turned to the viewer.
    torso: frame(hip, spine, sub(frontArm.root, backArm.root), dir, length(spine)),
    // Cloth hung from each hip: it follows its thigh most of the way.
    frontSkirt: drape(frontThigh, dir),
    backSkirt: drape(backThigh, dir),
    head: frame(neck, [Math.sin(rig.headAngle), Math.cos(rig.headAngle), 0], VIEWER, dir, 1),
    frontUpperArm, frontForearm, backUpperArm, backForearm,
    frontThigh, frontShin, backThigh, backShin,
    frontFoot: flat(frontLeg.end),
    backFoot: flat(backLeg.end),
    // A cloak hangs from the neck: mostly gravity, a little of the spine, and
    // whatever the wearer's movement leaves trailing behind.
    cape: frame(neck, [spine[0] / length(spine) * 0.3 + dir * swing, 0.7 + spine[1] / length(spine) * 0.3, 0], sub(frontArm.root, backArm.root), dir, 1),
    // A shield is held upright ahead of the off hand, whatever the arm does.
    shield: frame(
      [backArm.end[0] + dir * SHIELD_REACH * unit, backArm.end[1], backArm.end[2]],
      [Math.sin(rig.torsoAngle * 0.6), Math.cos(rig.torsoAngle * 0.6), 0], VIEWER, dir, 1,
    ),
    weapon: frame(grip, sub(tip, grip), VIEWER, dir, length(sub(tip, grip))),
    weaponTip: tip,
  };
}
