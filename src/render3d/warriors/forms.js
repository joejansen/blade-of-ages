import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The shared body and the forms costume is cut from.
//
// Pieces are authored in rig units with the piece's joint at the origin:
// +x the way the fighter faces, +z the viewer's side. The torso and head
// rise along +y; limbs hang along -y to their nominal length.

export const SIDES = ['front', 'back'];
// Which way is "outward" on a limb: the front limbs are on the viewer's side.
export const OUT = { front: 1, back: -1 };

const unindexed = g => (g.index ? g.toNonIndexed() : g);

// One rigid part of the figure. Geometry is gathered per material and merged
// into one mesh each by seal(), so a fighter costs a few dozen draws however
// much detail it carries.
export class Piece {
  constructor(nominal = 1) {
    this.group = new THREE.Group();
    this.group.matrixAutoUpdate = false;
    this.nominal = nominal;
    // Overall size, about the joint.
    this.size = 1;
    this.parts = new Map();
    // For the wear shader (detail.js): where this piece sits in the noise,
    // and how much dirt it gathers at the joint and at its far end.
    this.seed = [0, 0, 0];
    this.dirt = [0.15, 0.15, 1];
    this.joins = [];
  }

  // Skin over the joint between this piece and the one it hangs from: a
  // sleeve() in the parent's space, bent between the two as they move.
  join(parent, geometry, mat) {
    this.joins.push({ parent, geometry, mat });
    return this;
  }

  // The wear shader's attribute for a geometry of this piece.
  worn(geometry, weigh) {
    const { position } = geometry.attributes;
    const wear = new Float32Array(position.count * 4);
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      wear.set([position.getX(i) + this.seed[0], y + this.seed[1], position.getZ(i) + this.seed[2], weigh(y)], i * 4);
    }
    geometry.setAttribute('aWear', new THREE.BufferAttribute(wear, 4));
  }

  add(geometry, mat, x = 0, y = 0, z = 0) {
    if (x || y || z) geometry.translate(x, y, z);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(geometry);
    return this;
  }

  seal() {
    for (const [mat, list] of this.parts) {
      const flat = list.map(unindexed);
      const merged = mergeGeometries(flat);
      if (!merged) throw new Error('Piece: geometries with different attributes cannot be merged');
      for (const g of new Set([...list, ...flat])) g.dispose();
      const { position } = merged.attributes;
      const [near, far, span] = this.dirt;
      this.worn(merged, y => near + (far - near) * Math.min(1, Math.abs(y) / span));
      const fuzz = mat.userData.fuzz;
      if (fuzz) merged.setAttribute('aShell', new THREE.BufferAttribute(new Float32Array(position.count), 1));
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
      if (fuzz) {
        // A coat of strands: the surface again in layers, each pushed further
        // out by the shader and keeping only the strands that reach it.
        const layers = [];
        for (let k = 1; k <= fuzz.layers; k++) {
          const layer = merged.clone();
          layer.setAttribute('aShell', new THREE.BufferAttribute(new Float32Array(position.count).fill(k / fuzz.layers), 1));
          layers.push(layer);
        }
        const coat = new THREE.Mesh(mergeGeometries(layers), mat);
        for (const layer of layers) layer.dispose();
        coat.receiveShadow = true;
        this.group.add(coat);
      }
    }
    for (const { parent, geometry, mat } of this.joins) {
      this.worn(geometry, () => this.dirt[0]);
      // Two bones: the parent, whose space the sleeve is built in, and this
      // piece, whose joint is the parent's far end. It hangs from the parent
      // so a mirrored fighter's sleeve is mirrored with it.
      const mesh = new THREE.SkinnedMesh(geometry, mat);
      mesh.bind(new THREE.Skeleton([parent.group, this.group], [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, parent.nominal, 0)]), new THREE.Matrix4());
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      parent.group.add(mesh);
    }
    const materials = [...this.parts.keys(), ...this.joins.map(j => j.mat)];
    this.parts.clear();
    this.joins.length = 0;
    return materials;
  }

  // frame: pose3d.js; unit: stage pixels per rig unit.
  place(frame, unit) {
    const { o, x, y, z } = frame;
    const k = unit * this.size;
    const sy = this.nominal === 1 ? k : frame.len / this.nominal;
    this.group.matrix.set(
      x[0] * k, y[0] * sy, z[0] * k, o[0],
      x[1] * k, y[1] * sy, z[1] * k, o[1],
      x[2] * k, y[2] * sy, z[2] * k, o[2],
      0, 0, 0, 1,
    );
    this.group.matrixWorldNeedsUpdate = true;
  }
}

// --- Forms ------------------------------------------------------------------

const V = (r, y) => new THREE.Vector2(r, y);

// A form turned on the y axis. Points [radius, y] run bottom to top. The seam
// is on the far side; the front of the body is at u = 0.75.
export function turned(points, { sx = 1, sz = 1, segments = 20, from = Math.PI, sweep = Math.PI * 2 } = {}) {
  const g = new THREE.LatheGeometry(points.map(([r, y]) => V(r, y)), segments, from, sweep);
  if (sx !== 1 || sz !== 1) g.scale(sx, 1, sz);
  return g;
}

// Smooths a run of rings: Catmull-Rom through the widths, straight in y.
function spline(rings, steps) {
  if (steps < 2 || rings.length < 3) return rings;
  const at = i => rings[Math.min(rings.length - 1, Math.max(0, i))];
  const out = [];
  for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < steps; s++) {
    const t = s / steps;
    out.push(at(i).map((p1, k) => {
      const p2 = at(i + 1)[k];
      if (k === 0) return p1 + (p2 - p1) * t;
      const p0 = at(i - 1)[k];
      const p3 = at(i + 2)[k];
      return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3);
    }));
  }
  out.push(rings.at(-1));
  return out.map(([y, f, b, h]) => [y, f, Math.max(b, -f), Math.max(0, h)]);
}

// A body form: a skin over rings [y, front, back, half], where a ring reaches
// `front` ahead of the axis, `back` behind it and `half` to either side. A
// ring of zero width closes the form. `power` above 2 squares the section;
// `arc` [u0, u1] keeps only part of the way round (u as in turned()).
export function loft(rings, { segments = 18, power = 2, steps = 3, arc = [0, 1], focus = 0, sculpt = null } = {}) {
  const R = spline(rings, steps);
  const n = segments;
  const m = R.length;
  const y0 = R[0][0];
  const span = R[m - 1][0] - y0 || 1;
  const position = new Float32Array(m * (n + 1) * 3);
  const uv = new Float32Array(m * (n + 1) * 2);
  const e = 2 / power;
  for (let k = 0; k < m; k++) {
    const [y, front, back, half] = R[k];
    const centre = (front - back) / 2;
    const depth = (front + back) / 2;
    for (let j = 0; j <= n; j++) {
      const t = arc[0] + (arc[1] - arc[0]) * j / n;
      // `focus` crowds the columns toward the front, where a face needs them.
      const u = t - focus * Math.sin(2 * Math.PI * (t - 0.75)) / (2 * Math.PI);
      const phi = Math.PI * (1 + 2 * u);
      const s = Math.sin(phi);
      const c = Math.cos(phi);
      const i = k * (n + 1) + j;
      position.set([centre + Math.sign(s) * Math.abs(s) ** e * depth, y, Math.sign(c) * Math.abs(c) ** e * half], i * 3);
      uv.set([u, (y - y0) / span], i * 2);
    }
  }
  if (sculpt) for (let i = 0; i < position.length; i += 3) position.set(sculpt(position[i], position[i + 1], position[i + 2]), i);
  const index = [];
  for (let k = 0; k < m - 1; k++) for (let j = 0; j < n; j++) {
    const a = k * (n + 1) + j;
    const c = a + n + 1;
    index.push(a, a + 1, c, a + 1, c + 1, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  if (arc[1] - arc[0] >= 1) {
    // Close the seam: both edges share one normal.
    const normal = g.attributes.normal;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    for (let k = 0; k < m; k++) {
      const i = k * (n + 1);
      a.fromBufferAttribute(normal, i).add(b.fromBufferAttribute(normal, i + n)).normalize();
      normal.setXYZ(i, a.x, a.y, a.z);
      normal.setXYZ(i + n, a.x, a.y, a.z);
    }
  }
  return g;
}

// The part of a form between two heights, let out by `grow`: armour and
// clothing are cut from the body they sit on.
export function cut(rings, y0, y1, grow = 0) {
  const at = (y) => {
    let i = 0;
    while (i < rings.length - 2 && rings[i + 1][0] < y) i++;
    const a = rings[i];
    const b = rings[i + 1];
    const t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])));
    return a.map((v, k) => (k === 0 ? y : v + (b[k] - v) * t));
  };
  const between = rings.filter(r => r[0] > y0 + 0.05 && r[0] < y1 - 0.05);
  return [at(y0), ...between, at(y1)].map(([y, f, b, h]) => [y, f + grow, b + grow, h + grow]);
}

// Costume follows the muscle under it (MUSCLE, below), so nothing of the
// body shows through what it wears.
export const shell = (rings, y0, y1, grow, options) => {
  const sculpt = MUSCLE.get(rings);
  return loft(cut(rings, y0, y1, grow), sculpt ? { steps: 3, segments: 24, sculpt, ...options } : { steps: 2, ...options });
};

// A band wrapped part-way round the y axis at radius r, centred on the front.
export function band(r, tube, arc, squash = 1) {
  return new THREE.TorusGeometry(r, tube, 6, 20, arc).rotateX(Math.PI / 2).rotateY(arc / 2).scale(1, squash, 1);
}

// A hoop round the y axis, stretched to an oval body section.
export const hoop = (r, tube, sx = 1, sz = 1) => new THREE.TorusGeometry(r, tube, 6, 24).rotateX(Math.PI / 2).scale(sx, 1, sz);
export const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz);
export const box = (w, h, d, r = 0.5) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2));
export const rod = (r0, r1, from, to, sides = 8) => new THREE.CylinderGeometry(r1, r0, to - from, sides).translate(0, (from + to) / 2, 0);

// A flat shape in the x-y plane, given thickness in z and a softened edge.
export function slab(points, thickness, bevel = 0.3) {
  const s = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const depth = Math.max(0.02, thickness - bevel * 2);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 }).translate(0, 0, -depth / 2);
  // Extrusions are textured in shape units; bring that to a surface's scale.
  const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 24, uv.getY(i) / 24);
  return g;
}

// Texture coordinates laid flat across x and y, for a painted face.
export function flatUV(geometry, width, height) {
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  return geometry;
}

// --- Anatomy ----------------------------------------------------------------

// Rings are [y, front, back, half]. The trunk runs from the crotch to the
// neck; shoulders sit at y = 33, about 16.5 out. Limbs hang from their joint.
export const FORMS = {
  trunk: [[-7.5, 0, 0, 0], [-6, 4.6, 5.4, 6.5], [-2, 7, 8.2, 11.6], [2, 7.4, 8.4, 12], [7, 7, 7.2, 10.8], [12, 6.8, 6.4, 10], [18, 7.8, 6.8, 11.2], [25, 9.4, 7.8, 13.2], [31, 9.6, 8.4, 14.2], [35.5, 7.8, 8, 13.6], [38.5, 5.2, 6, 9], [41, 3.7, 4.2, 4.7], [44, 3.4, 3.9, 4.2]],
  upperArm: [[-22.5, 0, 0, 0], [-21, 3.2, 3.4, 3.2], [-16, 3.6, 3.7, 3.4], [-10, 4.4, 4, 3.9], [-5, 4.6, 4.5, 4.4], [-1, 4.6, 4.5, 4.8], [1.8, 3.2, 3.2, 3.6], [3, 0, 0, 0]],
  forearm: [[-21, 0, 0, 0], [-20, 2.2, 2.1, 2.7], [-17, 2.4, 2.3, 2.7], [-11, 3.2, 3, 3.2], [-5, 3.8, 3.6, 3.6], [-1, 3.4, 3.5, 3.4], [1, 2.4, 2.6, 2.6], [1.8, 0, 0, 0]],
  thigh: [[-29.5, 0, 0, 0], [-28, 4.4, 4.2, 4.4], [-25, 4.6, 4.3, 4.4], [-18, 5.6, 5.3, 5.1], [-10, 6.6, 6.3, 6], [-4, 6.7, 6.8, 6.4], [0, 5.6, 6.2, 5.8], [2, 0, 0, 0]],
  shin: [[-27.5, 0, 0, 0], [-26, 2.6, 2.8, 2.7], [-22, 2.6, 2.8, 2.6], [-15, 3.1, 4, 3.3], [-8, 3.8, 5.2, 4.2], [-3, 4.3, 4.4, 4.2], [0, 4.2, 4.2, 4.2], [1.4, 0, 0, 0]],
  // The head piece: its joint is the base of the neck, the chin is at 4.5,
  // the eyes at 13.8, the crown at 21.5.
  neck: [[-3, 3.9, 4.5, 5], [1, 3.7, 4.3, 4.5], [5, 3.5, 4.2, 4.3], [9, 3.4, 4, 4.1]],
  skull: [[4.4, 3.8, -3.8, 0], [5, 5.6, -1.2, 2.4], [6.5, 6.3, 2.8, 4.5], [8.5, 6.6, 5.4, 5.5], [11, 6.8, 6.7, 5.9], [13.5, 6.9, 6.8, 6.1], [16.5, 6.8, 7.2, 6.1], [19, 5.6, 6.6, 5.4], [20.8, 3, 4.4, 3.2], [21.5, -0.5, 0.5, 0]],
};

// How far the chest or belly reaches forward at a height on the trunk.
export const reach = y => cut(FORMS.trunk, y, y + 1)[0][1];

// Heads are built a little under life size and scaled up: a fighter reads
// by its head at this distance.
const HEAD = 1.1;

// A closed fist round a grip: the palm, four fingers folded over it with
// their knuckles in a row, and the thumb laid across them.
export function fist(scale = 1) {
  const parts = [box(3.5, 4.1, 2.7, 1.1), new THREE.CapsuleGeometry(0.72, 1.9, 3, 8).rotateZ(0.55).translate(1.5, 0.7, 1.45)];
  for (let i = 0; i < 4; i++) {
    const x = -1.35 + i * 0.9;
    const long = 2.5 - Math.abs(i - 1.3) * 0.3;
    for (const z of [-1.2, 1.2]) parts.push(new THREE.CapsuleGeometry(0.47, long, 3, 6).translate(x, -0.5, z));
    parts.push(new THREE.SphereGeometry(0.56, 8, 6).translate(x, -2.05, 0));
  }
  return mergeGeometries(parts.map(unindexed)).scale(scale, scale, scale).translate(0.3, -22.3, 0);
}

// A foot or shoe from the ankle joint: heel behind, toes ahead, the sole 5
// below. Rings run heel to toe as [along, down, up, half]; `toe` is how high
// the toe box stands (a boot's is full, a bare foot's is low).
// A bare foot (`bare`) ends in toes.
export function shoe(toe = 0.6, bare = false) {
  const lift = 5 - 3.6 * toe;
  const rings = [
    [-4, 2.6, -2.6, 0], [-3.4, 5, 0.6, 2.1], [-1.2, 5, 2, 2.7], [1.5, 5, 1.2, 2.9],
    [4.5, 5, -1.6 * (1 - toe) - 0.4, 3.2], [7.4, 5, -lift + 0.8, 3.1], [8.9, 4.7, -lift, 2.3], [9.5, 4.3, -4.3, 0],
  ];
  const foot = loft(rings, { segments: 14, power: 2.8 }).rotateZ(-Math.PI / 2);
  if (!bare) return foot;
  const toes = [0, 1, 2, 3, 4].map(i => new THREE.SphereGeometry(i ? 0.72 - i * 0.05 : 0.98, 8, 6).scale(1.5, 0.85, 1).translate(9.5 - i * 0.42, -4.25, -2.1 + i * 1.08));
  return mergeGeometries([foot, ...toes].map(unindexed));
}

// The muscle and bone that show on each form, as marks in its own space:
// +x the front of the limb, z its sides. Applied to the body and to whatever
// is cut from it (shell()).
const MUSCLE = new Map();

// The body under the costume. m: materials for torso, arm (or upperArm and
// forearm), hand, leg (or thigh and shin), foot and neck.
// The skin over an elbow or a knee: the end of the parent's form running
// into the start of the child's, `above` and `below` the joint at y = -length
// in the parent's space. Each vertex follows the parent, the child, or near
// the joint a share of both, so the limb bends without coming apart.
function sleeve(parent, child, length, scale, { above = 7, below = 7, segments = 24, rows = 14 } = {}) {
  const ring = (rings, y) => cut(rings, y, y + 1)[0];
  const ease = t => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
  const span = [];
  for (let i = 0; i <= rows; i++) {
    const s = -above + (above + below) * i / rows;
    const a = ring(parent, -length - Math.min(s, -1.5));
    const b = ring(child, -Math.max(s, 1.5));
    const t = ease((s + 2.5) / 5);
    // Proud of the limb over the joint, sunk into it at either end.
    const grow = 0.1 - 0.19 * Math.abs(2 * i / rows - 1) ** 3;
    span.push([-length - s, ...[1, 2, 3].map(k => a[k] + (b[k] - a[k]) * t + grow)]);
  }
  const upper = MUSCLE.get(parent);
  const lower = MUSCLE.get(child);
  const g = loft(span.reverse(), {
    segments, steps: 1, sculpt: (x, y, z) => {
      const t = ease((-length - y + 2.5) / 5);
      const p = upper(x, y, z);
      const q = lower(x, y + length, z);
      return [(p[0] + (q[0] - p[0]) * t) * scale, p[1] + (q[1] - length - p[1]) * t, (p[2] + (q[2] - p[2]) * t) * scale];
    },
  });
  const { position, uv } = g.attributes;
  const index = new Uint16Array(position.count * 4);
  const weight = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const w = ease((-length - position.getY(i)) / (below * 1.3) + 0.5);
    index.set([0, 1, 0, 0], i * 4);
    weight.set([1 - w, w, 0, 0], i * 4);
    // The skin is painted for a whole limb: keep its grain on this short piece.
    uv.setY(i, 0.3 + uv.getY(i) * 0.45);
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  return unindexed(g);
}

// `bare` feet have toes.
export function body(p, m, { arm = 1, leg = 1, chest = 1, toe = 0.6, bare = false } = {}) {
  const limb = rings => loft(rings, { segments: 24, steps: 4, sculpt: MUSCLE.get(rings) });
  p.torso.add(loft(FORMS.trunk, { segments: 40, steps: 4, power: 2.3, sculpt: MUSCLE.get(FORMS.trunk) }).scale(chest, 1, 1), m.torso);
  for (const side of SIDES) {
    p[`${side}UpperArm`].add(limb(FORMS.upperArm).scale(arm, 1, arm), m.upperArm ?? m.arm);
    p[`${side}Forearm`].add(limb(FORMS.forearm).scale(arm, 1, arm), m.forearm ?? m.arm);
    p[`${side}Forearm`].add(fist(), m.hand);
    p[`${side}Thigh`].add(limb(FORMS.thigh).scale(leg, 1, leg), m.thigh ?? m.leg);
    p[`${side}Shin`].add(limb(FORMS.shin).scale(leg, 1, leg), m.shin ?? m.leg);
    p[`${side}Foot`].add(shoe(toe, bare), m.foot);
    // Pieces are rigid and would open at a bent joint. Skin carries the elbow
    // and the knee across it; the point of the elbow and the kneecap stand on
    // the lower piece, with a core inside for the sharpest bends.
    p[`${side}Forearm`].join(p[`${side}UpperArm`], sleeve(FORMS.upperArm, FORMS.forearm, p[`${side}UpperArm`].nominal, arm, { above: 6, below: 6 }), m.forearm ?? m.arm);
    p[`${side}Forearm`].add(ball(2.9 * arm), m.forearm ?? m.arm);
    p[`${side}Forearm`].add(ball(1.5, 1, 1.25, 0.9), m.forearm ?? m.arm, -2.4 * arm, 0.4, 0);
    p[`${side}Shin`].join(p[`${side}Thigh`], sleeve(FORMS.thigh, FORMS.shin, p[`${side}Thigh`].nominal, leg), m.shin ?? m.leg);
    p[`${side}Shin`].add(ball(3.7 * leg), m.shin ?? m.leg, 0.2, 0, 0);
    p[`${side}Shin`].add(ball(2.1, 0.7, 1.15, 1), m.shin ?? m.leg, 3.6 * leg, 0.4, 0);
    p[`${side}Foot`].add(ball(2.9), m.shin ?? m.leg, 0, 0.3, 0);
  }
  p.head.add(loft(FORMS.neck, { segments: 20, steps: 3, sculpt: MUSCLE.get(FORMS.neck) }), m.neck ?? m.torso);
  p.head.size = HEAD;
}

// Pushes clay about on a form. Each mark moves what is near `at` by `push`,
// fading over the radii `r`; a mark with `both` is mirrored to the far side.
export function clay(marks) {
  const all = marks.flatMap(m => (m.both ? [m, { ...m, at: [m.at[0], m.at[1], -m.at[2]], push: [m.push[0], m.push[1], -m.push[2]] }] : [m]));
  return (x, y, z) => {
    let dx = 0;
    let dy = 0;
    let dz = 0;
    for (const { at, r, push } of all) {
      const w = Math.exp(-(((x - at[0]) / r[0]) ** 2 + ((y - at[1]) / r[1]) ** 2 + ((z - at[2]) / r[2]) ** 2));
      dx += push[0] * w;
      dy += push[1] * w;
      dz += push[2] * w;
    }
    return [x + dx, y + dy, z + dz];
  };
}

MUSCLE.set(FORMS.trunk, clay([
  // Chest, the fold under it, the columns of the belly and the line between.
  { at: [8.6, 28.5, 6.4], r: [3.2, 3.8, 5.2], push: [0.7, 0, 0], both: true },
  { at: [8.4, 24.3, 5.6], r: [2.5, 1, 4.6], push: [-0.32, 0, 0], both: true },
  { at: [8, 31, 0], r: [2.5, 5, 0.9], push: [-0.32, 0, 0] },
  ...[19.8, 15.4, 11].map(y => ({ at: [7.4, y, 2.5], r: [2.5, 1.7, 1.9], push: [0.34, 0, 0], both: true })),
  { at: [7.4, 15, 0], r: [2.5, 8, 0.7], push: [-0.24, 0, 0] },
  // Collar bones, the pit of the throat, ribs flaring to the back.
  { at: [7, 36.4, 6], r: [2.2, 0.8, 5], push: [0.38, 0, 0], both: true },
  { at: [7.4, 38, 0], r: [1.5, 1.2, 1.4], push: [-0.3, 0, 0] },
  { at: [1, 25, 12.6], r: [5, 5.5, 2.5], push: [0, 0, 0.55], both: true },
  { at: [2, 11, 10.4], r: [4, 3.5, 2], push: [0, 0, -0.3], both: true },
  // Shoulder blades, the spine between the long muscles of the back.
  { at: [-7.6, 29.5, 7], r: [2.5, 4.5, 4], push: [-0.5, 0, 0], both: true },
  { at: [-7, 22, 0], r: [2.5, 14, 1.1], push: [0.42, 0, 0] },
  { at: [-7, 14, 3.2], r: [2.5, 8, 2], push: [-0.28, 0, 0], both: true },
  // Shoulders sloping up to the neck.
  { at: [-2, 38.5, 6.5], r: [4, 2, 4], push: [0, 0.5, 0], both: true },
]));
MUSCLE.set(FORMS.upperArm, clay([
  { at: [0, -3.2, 4.6], r: [4, 3.8, 2.5], push: [0, 0, 0.8], both: true },
  { at: [4, -3, 0], r: [2.5, 3.5, 3.5], push: [0.35, 0, 0] },
  { at: [3.4, -6.8, 3], r: [1.8, 1.1, 1.8], push: [-0.22, 0, -0.18], both: true },
  { at: [4.2, -11.5, 0], r: [2.5, 4.4, 3.4], push: [1.05, 0, 0] },
  { at: [-4, -9.5, 0], r: [2.5, 4.6, 3.4], push: [-0.9, 0, 0] },
  { at: [-3.4, -16.5, 0], r: [2, 2.5, 3], push: [0.25, 0, 0] },
  { at: [0, -12, 3.8], r: [2, 4.5, 1.2], push: [0, 0, -0.2], both: true },
]));
MUSCLE.set(FORMS.forearm, clay([
  { at: [3.2, -5.5, 0], r: [2.5, 4, 3], push: [0.75, 0, 0] },
  { at: [-3, -6.5, 0], r: [2.5, 4.2, 3], push: [-0.6, 0, 0] },
  { at: [0, -12, 3], r: [3, 5, 1.2], push: [0, 0, -0.2], both: true },
  // The wrist is flat, with the knob of bone on its outer side.
  { at: [2.2, -19, 0], r: [1.2, 3, 3], push: [-0.25, 0, 0] },
  { at: [-1.6, -19.4, 2.3], r: [1, 1, 1], push: [-0.25, 0, 0.32], both: true },
]));
MUSCLE.set(FORMS.thigh, clay([
  { at: [6, -13, 0], r: [3, 7, 4.5], push: [0.95, 0, 0] },
  { at: [4.2, -23.6, 3], r: [2.4, 2.8, 2], push: [0.35, 0, 0.45], both: true },
  { at: [4.4, -27.2, 0], r: [1.5, 1.2, 2], push: [-0.3, 0, 0] },
  { at: [-5.6, -14, 0], r: [3, 7, 4], push: [-0.6, 0, 0] },
  { at: [-6, -3.5, 0], r: [3, 4, 5], push: [-0.7, 0, 0] },
  { at: [0.5, -15, 5.7], r: [1.6, 7, 1.5], push: [0, 0, -0.28], both: true },
]));
MUSCLE.set(FORMS.shin, clay([
  // The two heads of the calf, cut under where they meet the tendon.
  { at: [-4.4, -8.5, 2.1], r: [2.5, 4.4, 2], push: [-0.6, 0, 0.7], both: true },
  { at: [-4.6, -9, 0], r: [1.5, 4, 0.7], push: [0.22, 0, 0] },
  { at: [-3.6, -16, 0], r: [2, 2.4, 3], push: [0.45, 0, 0] },
  // The shin bone's edge, the ankle bones, the tendon and the hollows by it.
  { at: [3.5, -12, 0], r: [1.5, 9, 1.1], push: [0.4, 0, 0] },
  { at: [2.4, -12, 2.4], r: [1.5, 8, 1.3], push: [-0.22, 0, 0], both: true },
  { at: [0.2, -25.4, 2.7], r: [1.3, 1.2, 1], push: [0, 0, 0.5], both: true },
  { at: [-2.8, -23, 0], r: [1, 3, 1], push: [-0.4, 0, 0] },
  { at: [-1.7, -23, 1.8], r: [1, 2.5, 0.9], push: [0, 0, -0.32], both: true },
]));
MUSCLE.set(FORMS.neck, clay([
  { at: [3.5, 3.2, 0], r: [1.2, 1.2, 1], push: [0.4, 0, 0] },
  { at: [1.6, 3, 3.6], r: [2, 4.5, 1.2], push: [0.15, 0, 0.32], both: true },
  { at: [3, 0.5, 1.8], r: [1.5, 2.5, 1], push: [-0.2, 0, 0], both: true },
]));

// The features of a face, as marks on the skull form. Every number is a
// multiple of an ordinary face: jaw 1.4 is a heavy jaw, gaunt 1 a hollow
// cheek, hook a beaked nose, bent one broken to the side.
export function visage({ jaw = 1, chin = 1, brow = 1, cheek = 1, nose = 1, bridge = 1, wide = 1, hook = 0, bent = 0, gaunt = 0.3, lips = 1, frown = 0.5 } = {}) {
  return clay([
    // Forehead sloping back over a brow ridge; the sockets under it.
    { at: [7, 18.6, 0], r: [3, 2.2, 5], push: [-0.55, 0, 0] },
    { at: [6.9, 15.3, 2.4], r: [2.5, 0.8, 2.4], push: [0.6 * brow, -0.12 * brow, 0], both: true },
    { at: [7, 15.2, 0], r: [2.5, 0.9, 1.2], push: [0.38 * brow, 0, 0] },
    { at: [6.9, 13.8, 2.7], r: [2.5, 1.05, 1.6], push: [-1, 0, 0], both: true },
    // Nose: bridge, ridge, tip, wings, and the step back to the lip.
    { at: [7, 13.6, 0], r: [2.5, 1.5, 0.75], push: [0.55 * bridge, 0, 0] },
    { at: [7, 12.2, 0], r: [2.5, 1.2, 0.8], push: [1.45 * nose + 0.55 * hook, 0, bent * 0.4] },
    { at: [7, 11, 0], r: [2.5, 0.75, 0.95 * wide], push: [2.3 * nose, -0.3 * hook, bent * 0.55] },
    { at: [6.8, 10.75, 1.25 * wide], r: [2, 0.6, 0.7], push: [0.8 * nose, 0, 0.3 * wide], both: true },
    { at: [7, 10, 0], r: [2, 0.45, 1.3], push: [-0.25, 0, 0] },
    // Cheekbones and the hollows under them.
    { at: [4.8, 12.2, 4.9], r: [2.6, 1.3, 2], push: [0.3 * cheek, 0, 0.7 * cheek], both: true },
    { at: [4.6, 9.2, 4.7], r: [2.4, 1.7, 2], push: [-0.15 * gaunt, 0, -0.85 * gaunt], both: true },
    // Mouth: the muzzle, both lips, the line between them, the corners.
    { at: [6.8, 8.9, 0], r: [2, 1.5, 2.3], push: [0.5 * lips, 0, 0] },
    { at: [6.9, 9.05, 0], r: [2, 0.4, 1.7], push: [0.3 * lips, 0, 0] },
    { at: [6.9, 8.05, 0], r: [2, 0.45, 1.5], push: [0.42 * lips, 0, 0] },
    { at: [7, 8.55, 0], r: [2, 0.3, 2.3], push: [-0.5, 0, 0] },
    { at: [6, 8.4, 2.2], r: [1.5, 0.5, 0.6], push: [-0.3, -0.2 * frown, 0], both: true },
    // Chin and jaw.
    { at: [6.8, 7.2, 0], r: [2, 0.5, 1.8], push: [-0.3, 0, 0] },
    { at: [5.6, 5.7, 0], r: [2.4, 1.2, 2.1], push: [chin, -0.4 * chin, 0] },
    { at: [0.8, 6.8, 5], r: [3, 2, 2.4], push: [-0.2, -0.7 * jaw, 1.2 * jaw], both: true },
    { at: [4, 6, 3.6], r: [2.2, 1.2, 2], push: [0.2 * jaw, -0.35 * jaw, 0.75 * jaw], both: true },
    // Temples.
    { at: [3.5, 16.5, 5.9], r: [2.6, 2, 1.4], push: [0, 0, -0.3], both: true },
  ]);
}

// A bare head. m: { skin (the painted face: skin.js), flesh, eye }; `look` is
// passed to visage(). Returns the sculpting function, so hair and beards can
// be fitted to the same head. Ears are left off under a coif or a hood.
export function head(piece, m, look, { ears = true } = {}) {
  const sculpt = visage(look);
  piece.add(loft(FORMS.skull, { segments: 64, steps: 9, power: 2.15, focus: 0.68, sculpt }), m.skin);
  for (const side of [-1, 1]) {
    if (m.eye) {
      // Set deep, and turned a little outward: a fighter is seen from the side.
      piece.add(new THREE.SphereGeometry(0.82, 12, 8).rotateY(side * -0.5).scale(1, 0.85, 1.25), m.eye, 4.95, 13.78, side * 2.75);
      // The upper lid.
      piece.add(new THREE.SphereGeometry(0.86, 10, 6).scale(1, 0.6, 1.32), m.flesh, 5.02, 14.32, side * 2.75);
    }
    if (!ears) continue;
    // Ear: a rim round a shallow bowl.
    piece.add(ball(1.55, 0.7, 1.3, 0.42).rotateY(side * 0.35), m.flesh, -0.7, 12.5, side * 6.05);
    piece.add(new THREE.TorusGeometry(1.25, 0.3, 5, 12, Math.PI * 1.5).scale(0.8, 1.3, 1).rotateZ(-Math.PI * 0.2).rotateY(side * 0.35), m.flesh, -0.8, 12.6, side * 6.35);
  }
  return sculpt;
}

// Hair over the crown, back and sides, the face left clear. `to` is how far
// down it comes; pass the head's sculpt so it lies on the skull. Under a helm
// or a hat, `top` is where that begins: hair stands off the head, and would
// come through it.
export function hair(piece, mat, { to = 11, top = 21.5, grow = 0.55, sculpt = null } = {}) {
  // Behind the ears it may come down the neck; in front of them it stops at
  // the temple, or a head seen from the side has no face.
  if (to < 14.5) piece.add(shell(FORMS.skull, to, Math.min(top, 14.5), grow, { arc: [0.02, 0.48], segments: 16, sculpt }), mat);
  if (top > 14.6) piece.add(shell(FORMS.skull, Math.max(to, 14.5), Math.min(top, 21.2), grow, { arc: [-0.07, 0.57], segments: 20, sculpt }), mat);
  if (top < 21.5) return;
  piece.add(shell(FORMS.skull, 17.2, 21.3, grow, { segments: 20, sculpt }), mat);
  piece.add(ball(3.6, 1, 0.5, 1), mat, -0.4, 20.9, 0);
}

// Hair hanging behind the head and over the shoulders to `length` below the
// ears. v = 0 is the ends: a frayed material leaves them ragged.
export function mane(piece, mat, length, { spread = 1 } = {}) {
  const top = 13;
  const rings = [
    [top - length, 4.6, 6.4 + spread, 5.6 * spread], [top - length * 0.6, 5, 6.6 + spread * 0.6, 6 * spread],
    [top - length * 0.25, 5.6, 6.6, 6.4], [top, 6.4, 7.1, 6.7], [top + 4, 6.6, 7.6, 6.7],
  ];
  piece.add(loft(rings, { arc: [0.03, 0.47], segments: 18, steps: 3 }), mat);
}

// A beard from `top` on the cheek (9.5 meets the hair at the ear; 7 is the
// chin alone) down to `length` below the chin. v = 0 is its end.
export function beard(piece, mat, { length = 8, full = 1, point = 0.3, top = 9.5 } = {}) {
  const tip = 4.4 - length;
  // How far round the jaw it reaches at its upper edge.
  const reach = Math.min(1, Math.max(0, (top - 6.6) / 2.9));
  const rings = [
    [tip, 4.6 - point * 2, -3.6 + point * 2, 0], [tip + length * 0.25, 6.4, -2.4, 2.8 * full * (1 - point * 0.5)],
    [tip + length * 0.65, 7.5, -1 - (1 - reach) * 2.2, 5 * full], [5.6, 7.9, 0.2 - (1 - reach) * 4.2, 3.4 + 3.1 * reach * full], [top, 7.6, 0.7 - (1 - reach) * 4.6, 3 + 3.7 * reach * full],
  ];
  piece.add(loft(rings, { segments: 18, steps: 3 }), mat);
}

// A moustache: from under the nose round each corner of the mouth, then
// hanging `droop` below it.
export function moustache(piece, mat, droop = 1) {
  for (const side of [-1, 1]) {
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(7.75, 9.85, side * 0.25), new THREE.Vector3(7.45, 9.6, side * 1.3), new THREE.Vector3(6.7, 9, side * 2.35),
      new THREE.Vector3(6.35, 8.5 - droop * 0.7, side * 2.6), new THREE.Vector3(6.2, 8.3 - droop * 1.5, side * 2.55),
    ]);
    // Strands run along it to its end (v = 0), not round it.
    const g = new THREE.TubeGeometry(path, 12, 0.36, 6);
    const { uv } = g.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), 1 - uv.getX(i));
    piece.add(g, mat);
  }
}

// One feather: a cupped card from the quill's base at the origin up y,
// curving back (toward -x) along its length. For a feather material.
export function quill(length, width, { bend = 0.2, cup = 0.16 } = {}) {
  const g = new THREE.PlaneGeometry(width, length, 2, 8).translate(0, length / 2, 0);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    const t = at.getY(i) / length;
    at.setXYZ(i, x - bend * length * t * t, at.getY(i), Math.abs(x) * cup);
  }
  g.computeVertexNormals();
  return g;
}

// A spray of feathers, fanned fore and aft by `fan` radians in all and tipped
// forward by `lean`; `run` sets them along a ridge of that length instead of
// at one point. They face the viewer, each turned a little from the next.
export function plume(piece, mat, [x, y, z], { count = 5, length = 14, width = 3.2, fan = 1, lean = 0, bend = 0.2, depth = 1.2, run = 0 } = {}) {
  for (let i = 0; i < count; i++) {
    const k = count > 1 ? i / (count - 1) - 0.5 : 0;
    const odd = i % 2 ? 1 : -1;
    const g = quill(length * (1 - Math.abs(k) * 0.4) * (1 + odd * 0.06), width, { bend: bend * (1 - k) })
      .rotateY(odd * 0.45 + k * 0.5)
      .rotateZ(-(lean + k * fan));
    piece.add(g, mat, x + k * run, y, z + odd * depth * 0.5 + k * depth);
  }
}

// Cloth round each thigh, open on the inside where the legs meet. Points are
// [radius, y] as in turned(), y running down from the hip.
export function skirts(p, points, mat, sweep = Math.PI * 1.45) {
  p.frontSkirt.add(turned(points, { sx: 1.12, from: -sweep / 2, sweep }), mat);
  p.backSkirt.add(turned(points, { sx: 1.12, from: Math.PI - sweep / 2, sweep }), mat);
}

// A cloak for the cape piece: hung from the neck, spread over the shoulders,
// falling down the back to `length`.
export function cloak(cape, mat, length, { width = 1.15, sweep = Math.PI * 1.05 } = {}) {
  const points = [[11.5, -length], [11.2, -length * 0.55], [10.6, -12], [8, -5], [4.6, -1.5]];
  cape.add(turned(points, { sx: 0.95, sz: width * 1.25, from: Math.PI * 1.5 - sweep / 2, sweep, segments: 14 }), mat);
}
