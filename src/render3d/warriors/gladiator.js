import * as THREE from 'three';
import { painted, shieldFace } from '../surfaces3d.js';
import { detail } from './detail.js';
import { FORMS, SIDES, ball, body, box, head, hoop, plume, shell, skirts, slab, turned } from './forms.js';
import { scutum, sword } from './kit.js';
import { bared, bright, cloth, drape, edge, eye, faced, feather, leather, skin, steel } from './materials.js';

// Roman gladiator (murmillo): bare, sweat-streaked and cut about with old
// scars, a dented, brimmed bronze helm with its visor off and a crest of red
// feathers over a broken-nosed, stubbled face, a plated sword arm, one greave,
// gladius and a hacked scutum.
export function gladiator(p, length) {
  const tone = '#b07d55';
  const flesh = skin(tone, { hair: '#2a1a12', hairy: 0.6, scars: 7 });
  const bronze = bright(0xb8913f, { roughness: 0.9, wear: { scratches: 1 } });
  const iron = steel(0x6d717b, { wear: { rust: 0.4 } });
  const red = drape(0x8e1a26, { wear: { blood: 0.3 }, fray: { depth: 0.16, teeth: 20, holes: 0.5 } });
  const hide = leather();

  body(p, { torso: bared(tone, { hair: '#2a1a12', scars: 11 }), arm: flesh, hand: flesh, leg: flesh, foot: hide, neck: flesh }, { arm: 1.15, leg: 1.08, chest: 1.08, toe: 0.45 });

  // Balteus, crossed straps, loincloth.
  p.torso.add(shell(FORMS.trunk, 2, 11, 0.9, { segments: 24, power: 2.3 }), bronze);
  for (const tilt of [-0.62, 0.62]) p.torso.add(hoop(11.6, 0.7, 0.86, 1.14).rotateX(tilt), hide, 0, 24, 0);
  p.torso.add(new THREE.TorusGeometry(1.7, 0.45, 6, 12).rotateY(Math.PI / 2), iron, 10.4, 24, 0);
  skirts(p, [[8.8, -12], [8.3, -5], [7.2, 3]], red);
  p.torso.add(box(1.2, 14, 8, 0.4), red, 7.4, -7, 0);

  // Manica: overlapping plates down the sword arm.
  p.frontUpperArm.add(ball(6.6, 1.1, 0.85, 1.1), iron, 0, -0.4, 0.6);
  for (let i = 0; i < 5; i++) {
    p.frontUpperArm.add(turned([[5.8 - i * 0.16, -7 - i * 3.3], [6.3 - i * 0.16, -3.2 - i * 3.3]], { segments: 14 }), iron);
    p.frontForearm.add(turned([[4.7 - i * 0.26, -4.6 - i * 3.5], [5.3 - i * 0.26, -0.6 - i * 3.5]], { segments: 14 }), iron);
  }
  p.backForearm.add(shell(FORMS.forearm, -19.5, -12, 0.45), hide);
  // One greave on the shield side, padding on the other.
  p.backShin.add(shell(FORMS.shin, -26, -1.5, 0.65), bronze);
  p.backShin.add(ball(4.9, 1, 1.15, 1), bronze, 1, 0.6, 0);
  p.frontShin.add(shell(FORMS.shin, -25, -9, 0.5), cloth(0xb39a63, { repeat: [2, 10] }));
  for (const side of SIDES) p[`${side}Shin`].add(hoop(3.1, 0.5), hide, 0, -24.5, 0);

  const sculpt = head(p.head, {
    skin: faced(tone, {
      hair: '#2a1a12', stubble: 1, brows: 1.5, age: 0.65, sunburn: 0.7,
      scars: [{ from: [1.4, 17.4], to: [2.6, 14.6], width: 1.2 }, { from: [2.2, 9.6], to: [4.6, 7.4], width: 1.5, stitched: true }, { from: [-1, 7.2], to: [0.8, 6.2] }],
      bruise: [3.4, 11.8, 1.5], blood: [2.1, 15.3, 2.6],
    }),
    flesh, eye: eye('#4a3320'),
  }, { jaw: 1.5, chin: 1.25, brow: 1.5, nose: 1.15, bent: 1.1, wide: 1.25, lips: 1.15, frown: 0.9, cheek: 1.15 });
  // The helm: a bronze bowl and neck guard, a wide brim and a ragged crest.
  p.head.add(shell(FORMS.skull, 15.4, 21.3, 0.9, { segments: 22, sculpt }), bronze);
  p.head.add(ball(3.8, 1, 0.45, 1), bronze, -0.3, 21.4, 0);
  p.head.add(shell(FORMS.skull, 7.5, 15.6, 0.95, { arc: [0.07, 0.43], segments: 14, sculpt }), bronze);
  p.head.add(turned([[7.4, 16.8], [11.8, 15.4], [11.9, 15.9], [7.4, 17.5]], { sx: 1.06, sz: 0.96, segments: 24 }), bronze);
  p.head.add(slab([[-7, 20.4], [-8.5, 24], [-5, 28], [1, 29.4], [6, 27.6], [8.4, 23.5], [6.6, 20.8]], 1.8, 0.4), bronze);
  plume(p.head, feather(0x9a1c28), [-0.5, 27, 0], { count: 11, length: 15, width: 4.6, fan: 2.3, run: 13, bend: 0.12, depth: 1.8 });

  sword(p.weapon, { edge: edge({ wear: { blood: 0.55 } }), grip: hide, fitting: bronze }, { length, width: 5.6, grip: 7.2, span: 6.4, pommel: 2, leaf: 0.1, point: 0.28 });
  scutum(p.shield, {
    face: detail(painted(shieldFace('scutum', ['#862029', '#c9a85a']), 'wood', { roughness: 0.8, side: THREE.DoubleSide }), { scratches: 1, fade: 0.4, dirt: 0.7, blood: 0.25, wounds: 0.3 }),
    boss: bronze, rim: bronze,
  }, 24, 50);
}
