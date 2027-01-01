import * as THREE from 'three';
import { material } from '../surfaces3d.js';
import { detail } from './detail.js';
import { FORMS, SIDES, ball, beard, body, box, head, hoop, rod, shell } from './forms.js';
import { carbine } from './kit.js';
import { cloth, eye, faced, glow, leather, skin, steel, strands } from './materials.js';

// Modern special-operations soldier on a night raid: a bearded face banded
// with camouflage paint under a high-cut helmet, night-vision tubes swung up
// off the eyes, plate carrier and belt kit, all of it scuffed and grey with
// dust. The only colour is the green of the lenses.
export function seal(p, length) {
  const black = cloth(0x24262a, { repeat: 6 });
  const shirt = cloth(0x363a3d);
  const nylon = cloth(0x4c5442, { repeat: 12 });
  const polymer = detail(material('steel', { color: 0x2c2d31, metalness: 0.25, roughness: 1.6 }), { scratches: 0.8, dirt: 0.8, edge: 0.7, blood: 0.05, wounds: 0.3 });
  const rubber = leather(0x18191b);
  const lens = glow(0x5cff86, 3.2);

  body(p, { torso: shirt, arm: shirt, hand: leather(0x222326), leg: cloth(0x3c4038), foot: rubber, neck: black }, { toe: 0.8 });

  // Plate carrier with magazines across the front, a radio behind.
  p.torso.add(shell(FORMS.trunk, 13, 36.6, 1.5, { segments: 24, power: 3 }), nylon);
  for (const z of [-5.2, 0, 5.2]) p.torso.add(box(3, 8.4, 4.4, 0.7), nylon, 10.4, 19, z);
  p.torso.add(box(2.4, 4.6, 9, 0.6), nylon, 10.6, 28.6, 0);
  p.torso.add(box(3, 9.5, 4.2, 0.6), polymer, -10.2, 26, 6);
  p.torso.add(rod(0.25, 0.2, 30, 42), polymer, -10.6, 0, 7);
  for (const z of [-10, 10]) p.torso.add(box(7, 1.2, 3.4, 0.5), nylon, 0, 37.4, z);
  p.torso.add(hoop(10.8, 1.4, 0.8, 1.12), black, 0, 5.5, 0);
  for (const z of [-11.5, 11.5]) p.torso.add(box(5, 5.4, 2.6, 0.7), nylon, 1.5, 4, z);
  p.frontThigh.add(box(4, 10.5, 2.8, 0.7), polymer, 1, -9.5, 6.4);
  p.frontThigh.add(hoop(6.6, 0.5), black, 0, -9.5, 0);

  for (const side of SIDES) {
    p[`${side}Forearm`].add(ball(4, 1, 1.05, 1), polymer, -0.8, 0, 0);
    const shin = p[`${side}Shin`];
    shin.add(ball(4.9, 1.05, 1.15, 1), polymer, 1, 0.2, 0);
    shin.add(shell(FORMS.shin, -26.5, -15, 0.6), rubber);
  }

  // The face, painted across the eyes and down one cheek; high-cut helmet,
  // headset and rails.
  const tone = '#b28a68';
  const sculpt = head(p.head, {
    skin: faced(tone, {
      hair: '#3a2a1c', beard: 0.75, stubble: 0.8, brows: 1.2, age: 0.45, sunburn: 0.4,
      scars: [{ from: [3.2, 16.6], to: [3.9, 14.9] }],
      paint: { color: '#161c14', from: [-6.4, 13.2], to: [6.4, 13.9], width: 1.25 },
    }),
    flesh: skin(tone), eye: eye('#5a6a4a'),
  }, { jaw: 1.25, brow: 1.15, chin: 1.05, nose: 1.05 });
  beard(p.head, strands(0x3a2a1c, { fray: { depth: 0.3, teeth: 40 }, fuzz: { depth: 0.7, droop: 0.3, comb: 150, clump: 5, layers: 7 } }), { length: 4, full: 0.95, point: 0.25, top: 9 });
  p.head.add(shell(FORMS.skull, 15.8, 21.3, 1.25, { segments: 20, sculpt }), nylon);
  p.head.add(ball(4, 1, 0.45, 1), nylon, -0.3, 21.6, 0);
  p.head.add(shell(FORMS.skull, 11, 15.8, 1.25, { arc: [0.06, 0.44], segments: 10, sculpt }), nylon);
  for (const z of [-7.3, 7.3]) {
    p.head.add(box(7.5, 1.3, 0.7, 0.3), polymer, 0, 15.9, z);
    p.head.add(ball(2.7, 0.85, 1.15, 0.6), polymer, 0, 12.3, z * 0.95);
  }
  // Night vision: a mount on the brow, two tubes swung up clear of the eyes.
  p.head.add(box(2.6, 2.4, 2.8, 0.5), polymer, 8, 17.6, 0);
  p.head.add(box(1.4, 2.6, 5.4, 0.4), polymer, 9.2, 19, 0);
  for (const z of [-2.2, 2.2]) {
    p.head.add(new THREE.CylinderGeometry(1.3, 1.3, 5.6, 10).rotateZ(-0.5), polymer, 10.2, 21.4, z);
    p.head.add(new THREE.CircleGeometry(1.05, 10).rotateY(Math.PI / 2).rotateZ(Math.PI / 2 - 0.5), lens, 10.2 + Math.sin(0.5) * 2.86, 21.4 + Math.cos(0.5) * 2.86, z);
  }

  carbine(p.weapon, { body: polymer, edge: steel(0x8a9098), fitting: polymer }, length);
}
