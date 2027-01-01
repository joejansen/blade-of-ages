import * as THREE from 'three';
import { ball, box, flatUV, quill, rod, slab } from './forms.js';

// Weapons and shields. A weapon is built along +y from the fist at the
// origin to its tip at `length`, cutting edge toward +x. A shield is built
// for the shield piece: upright, its face turned toward the opponent and a
// little toward the viewer.

// A blade from y = `from` to `to`. `curve` bows it back from the edge;
// `leaf` swells it toward the point; `clip` cuts the point back to the spine.
export function blade(from, to, width, { curve = 0, thickness = 1, leaf = 0, clip = 0, point = 0.2 } = {}) {
  const half = width / 2;
  const core = 0.35;
  const steps = 14;
  const edge = [];
  const spine = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const taper = t < 1 - point ? 1 : Math.max(0, (1 - t) / point);
    const w = half * core * (1 + leaf * Math.sin(Math.PI * t ** 0.7)) * taper;
    const x = -curve * t * t;
    const y = from + (to - from) * t;
    edge.push([x + w, y]);
    spine.push([x - w * (1 - clip * (1 - taper)), y]);
  }
  return slab([...edge, ...spine.reverse()], thickness, Math.min(half * (1 - core), thickness * 0.45));
}

// guard: 'cross' | 'disc' | 'shell' | 'cup'. m: { edge, grip, fitting }.
export function sword(weapon, m, { length, width = 4.6, grip = 9.5, guard = 'cross', span = 14, pommel = 1.7, ...shape }) {
  const top = 3.6;
  weapon.add(rod(0.95, 0.85, top - grip, top), m.grip);
  if (pommel) weapon.add(ball(pommel, 1, 0.9, 0.8), m.fitting, 0, top - grip - pommel * 0.6, 0);
  if (guard === 'cross') weapon.add(box(span, 1.5, 1.7, 0.5), m.fitting, 0, 4, 0);
  if (guard === 'disc') weapon.add(new THREE.CylinderGeometry(2.7, 2.7, 0.6, 14), m.fitting, 0, 4, 0);
  if (guard === 'shell' || guard === 'cup') {
    // Knuckle bow from guard to pommel on the edge side.
    weapon.add(new THREE.TorusGeometry(grip * 0.48, 0.38, 6, 12, Math.PI).rotateZ(-Math.PI / 2), m.fitting, 0.4, top - grip / 2, 0);
    weapon.add(box(guard === 'cup' ? span : 6, 0.8, 0.9, 0.3), m.fitting, 0, 4, 0);
    if (guard === 'shell') weapon.add(ball(3.2, 1, 0.75, 0.55), m.fitting, 2.2, 2.8, 0);
    else weapon.add(new THREE.SphereGeometry(3.1, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m.fitting, 0, 5.6, 0);
  }
  weapon.add(blade(4.4, length, width, shape), m.edge);
}

// A bearded axe on a long haft.
export function axe(weapon, m, length) {
  weapon.add(rod(1, 0.9, -11, length), m.haft);
  weapon.add(slab([[0, -2.4], [3, -3.4], [6.6, -9.4], [9.4, -8.6], [10.2, 0], [9, 5], [5.2, 4.2], [2.6, 2.6], [0, 2.4]], 1.4, 0.6), m.edge, 0.4, length - 7, 0);
  weapon.add(box(2.6, 7, 2.4, 0.4), m.fitting, 0, length - 7, 0);
  for (const y of [-2, 1.5]) weapon.add(rod(1.15, 1.15, y, y + 1.2), m.fitting);
}

// A short stabbing spear: a long broad blade on a short shaft.
export function spear(weapon, m, length, { head = 19, width = 6 } = {}) {
  weapon.add(rod(0.85, 0.75, -13, length - head + 1), m.haft);
  weapon.add(rod(1.2, 0.8, -15, -13), m.haft);
  weapon.add(rod(1.05, 0.95, length - head - 3.5, length - head + 1.2), m.fitting);
  weapon.add(blade(length - head, length, width, { leaf: 0.5, point: 0.45, thickness: 1.1 }), m.edge);
}

// A carbine swung by the fore-end, bayonet fixed: stock down, muzzle up.
export function carbine(weapon, m, length) {
  weapon.add(box(2.6, 20, 2.2, 0.4), m.body, 0, 6, 0);
  weapon.add(box(3.4, 15, 2.6, 0.6), m.body, 0, 23, 0);
  weapon.add(rod(0.7, 0.7, 30, length - 8), m.edge);
  weapon.add(box(2, 9, 1.8, 0.4).rotateZ(-0.25), m.body, 3.6, 3.5, 0);
  weapon.add(box(2.4, 6, 1.8, 0.4).rotateZ(0.2), m.body, 2.6, -1, 0);
  weapon.add(box(3.6, 11, 2, 0.5), m.body, 0.6, -9.5, 0);
  weapon.add(box(2, 6.5, 2, 0.4), m.fitting, -2.5, 9, 0);
  weapon.add(blade(length - 9, length, 2.6, { point: 0.5, thickness: 0.8 }), m.edge);
}

// Turn a shield built facing +z so that it faces the opponent.
const FACING = Math.PI / 2 - 0.62;
const faced = g => g.rotateY(FACING);

// An arrow that struck the shield at (x, y) and broke off. m: { haft, feather }.
export function stuckArrow(shield, m, x, y, { length = 11, tilt = 0.3 } = {}) {
  const place = g => faced(g.rotateX(Math.PI / 2 - tilt).rotateZ(x * 0.03).translate(x, y, 0.6));
  shield.add(place(rod(0.32, 0.32, 0, length, 6)), m.haft);
  for (const turn of [0, Math.PI / 2]) shield.add(place(quill(5, 2, { bend: 0, cup: 0 }).rotateY(turn).translate(0, length - 5.4, 0)), m.feather);
}

// A domed round shield of radius r, its face painted. m: { face, back, rim, boss }.
export function roundShield(shield, m, r, { bulge = 0.45, boss = 0 } = {}) {
  const R = r / Math.sin(bulge);
  const dome = new THREE.SphereGeometry(R, 28, 8, 0, Math.PI * 2, 0, bulge).rotateX(Math.PI / 2).translate(0, 0, -R * Math.cos(bulge));
  shield.add(faced(flatUV(dome, r * 2, r * 2)), m.face);
  shield.add(faced(new THREE.CircleGeometry(r, 24).rotateY(Math.PI)), m.back);
  shield.add(faced(new THREE.TorusGeometry(r, 0.7, 6, 28)), m.rim);
  if (boss) shield.add(faced(ball(boss, 1, 1, 0.7).translate(0, 0, R * (1 - Math.cos(bulge)))), m.boss);
}

// The legionary's curved oblong shield. Its face material shows both sides.
export function scutum(shield, m, width, height) {
  const R = width * 0.8;
  const arc = 2 * Math.asin(width / 2 / R);
  const curve = () => new THREE.CylinderGeometry(R, R, height, 12, 1, true, -arc / 2, arc).translate(0, 0, -R);
  const face = curve();
  const { position, uv } = face.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  // Carried low: it covers the fighter from shoulder to knee.
  const low = -height * 0.16;
  shield.add(faced(face.translate(0, low, 0)), m.face);
  shield.add(faced(ball(3.8, 1, 1.5, 0.6).translate(0, low, 0.4)), m.boss);
  for (const y of [-height / 2, height / 2]) shield.add(faced(box(width, 1, 1.2, 0.3).translate(0, y + low, -1.4)), m.rim);
}

// The Zulu war shield: a tall pointed oval of cowhide on a stick.
export function hideShield(shield, m, width, height) {
  const pts = [];
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2;
    pts.push([Math.sin(a) * width / 2 * Math.abs(Math.sin(a)) ** 0.15, -Math.cos(a) * height / 2]);
  }
  const low = -height * 0.1;
  shield.add(faced(flatUV(slab(pts, 0.7, 0.2), width, height).translate(0, low, 0)), m.face);
  shield.add(faced(rod(0.7, 0.6, -height / 2 - 3, height / 2 + 7).translate(0, low, -0.9)), m.haft);
  shield.add(faced(ball(2.2, 1, 1.6, 1).translate(0, height / 2 + 8 + low, -0.9)), m.tuft);
  for (let i = -4; i <= 4; i++) shield.add(faced(box(2.6, 1.6, 0.3, 0.1).translate(0, i * 4.4 + low, 0.45)), m.back);
}
