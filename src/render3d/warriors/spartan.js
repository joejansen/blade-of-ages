import * as THREE from 'three';
import { painted, shieldFace } from '../surfaces3d.js';
import { detail } from './detail.js';
import { FORMS, SIDES, ball, beard, body, box, cloak, head, hoop, mane, shell, skirts, slab, turned } from './forms.js';
import { roundShield, sword } from './kit.js';
import { bright, drape, edge, eye, faced, leather, skin, strands } from './materials.js';

// Spartan hoplite, c.480 BC: an open-faced bronze helm under a black
// horsehair crest, long hair and a beard with the lip shaved, dented bronze
// over crimson, a cloak torn and holed, scarred limbs, a leaf blade and a
// battered aspis.
export function spartan(p, length) {
  const tone = '#b0784d';
  const flesh = skin(tone, { hair: '#1c1410', hairy: 0.5, scars: 7 });
  const bronze = bright(0xa8853c, { roughness: 0.85, wear: { scratches: 1 } });
  const crimson = drape(0x8a1620);
  const torn = drape(0x8a1620, { wear: { fade: 0.8, blood: 0.25 }, fray: { depth: 0.12, teeth: 18, holes: 0.9 } });
  const hide = leather(0x4a2d1c, { side: THREE.DoubleSide });
  const locks = strands(0x1c1410, { fray: { depth: 0.2, teeth: 30 }, fuzz: { depth: 1, droop: 0.4, comb: 150, clump: 8, layers: 8 } });

  body(p, { torso: crimson, arm: flesh, hand: flesh, leg: flesh, foot: hide, neck: flesh }, { arm: 1.14, leg: 1.08, toe: 0.45 });

  // Muscle cuirass, pteruges, and the chiton's hem under them.
  p.torso.add(shell(FORMS.trunk, 5, 38.6, 0.85, { segments: 24, power: 2.3 }), bronze);
  for (const z of [-5.4, 5.4]) p.torso.add(ball(5.4, 0.42, 0.8, 1), bronze, 7.6, 27, z);
  p.torso.add(turned([[10.6, 3.4], [9.6, 6.2]], { sx: 0.8, sz: 1.14, segments: 24 }), bronze);
  skirts(p, [[9.5, -9.5], [8.9, -4], [7.4, 3]], hide);
  skirts(p, [[9.1, -15.5], [8.8, -8]], torn);

  for (const side of SIDES) {
    p[`${side}Forearm`].add(shell(FORMS.forearm, -18.5, -8, 0.55), bronze);
    const shin = p[`${side}Shin`];
    shin.add(shell(FORMS.shin, -26, -1, 0.65), bronze);
    shin.add(ball(4.9, 1, 1.2, 1), bronze, 1, 0.8, 0);
  }

  const sculpt = head(p.head, {
    skin: faced(tone, {
      hair: '#1c1410', beard: 0.8, stubble: 0.5, brows: 1.4, age: 0.6, sunburn: 0.6,
      scars: [{ from: [1.6, 17.2], to: [2.9, 12.8], width: 1.3 }, { from: [3.4, 10.4], to: [4.8, 9] }],
    }),
    flesh, eye: eye('#3d2c1c'),
  }, { jaw: 1.3, chin: 1.1, brow: 1.3, nose: 1.2, bridge: 1.7, cheek: 1.1, frown: 0.8 });
  mane(p.head, locks, 9);
  beard(p.head, locks, { length: 6.5, full: 0.95, point: 0.5, top: 8.6 });
  // The helm: a bronze bowl with a brow band and nasal, cheek pieces swung
  // back to the ears and a guard for the neck.
  p.head.add(shell(FORMS.skull, 15.2, 21.3, 0.9, { segments: 24, sculpt }), bronze);
  p.head.add(ball(3.8, 1, 0.45, 1), bronze, -0.3, 21.4, 0);
  p.head.add(hoop(7.7, 0.5, 1.03, 0.92), bronze, 0, 15.3, 0);
  p.head.add(box(0.8, 4.4, 1.1, 0.25), bronze, 8.4, 13.2, 0);
  p.head.add(shell(FORMS.skull, 9, 15.4, 1.05, { arc: [0.09, 0.41], segments: 12, sculpt }), bronze);
  for (const arc of [[0.43, 0.535], [-0.035, 0.07]]) p.head.add(shell(FORMS.skull, 8.2, 15.4, 1.05, { arc, segments: 6, sculpt }), bronze);
  p.head.add(slab([[-9, 19.5], [-10.8, 24.5], [-7.4, 30], [0, 32.2], [7, 30.4], [10, 25], [8.8, 21.6], [5, 22.4], [0, 22.9], [-5, 22.2]], 1.9, 0.4), strands(0x24201f, { repeat: [5, 1], fuzz: { depth: 2.4, droop: 0.5, sweep: -0.8, density: 1.7, layers: 9 } }));

  cloak(p.cape, torn, 40);

  sword(p.weapon, { edge: edge({ wear: { blood: 0.5 } }), grip: hide, fitting: bronze }, { length, width: 5.8, grip: 7.2, span: 7, pommel: 1.6, leaf: 0.55, point: 0.4 });
  roundShield(p.shield, {
    face: detail(painted(shieldFace('lambda', ['#a8853c', '#6b1019', '#5a4420']), 'steel', { metalness: 0.85, roughness: 0.45, envMapIntensity: 1.8 }), { scratches: 1, dirt: 0.5, edge: 0.4, blood: 0.28, wounds: 0.3 }),
    back: hide, rim: bronze,
  }, 20.5, { bulge: 0.5 });
}
