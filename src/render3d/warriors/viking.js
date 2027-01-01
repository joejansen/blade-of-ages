import * as THREE from 'three';
import { painted, shieldFace } from '../surfaces3d.js';
import { detail } from './detail.js';
import { FORMS, SIDES, ball, beard, body, box, hair, head, hoop, mane, moustache, shell, skirts } from './forms.js';
import { axe, roundShield, stuckArrow } from './kit.js';
import { cloth, drape, eye, faced, feather, fur, leather, mail, skin, steel, strands, whiskers, wood } from './materials.js';

// Norse raider, c.900: rusting mail under a wolf pelt, a spectacle helm, red
// hair to the shoulders and a beard to the chest, a nose broken and a cheek laid
// open long ago, a hacked plank shield and a bearded axe.
export function viking(p, length) {
  const tone = '#b98a63';
  const rings = mail(0x5d6169, { wear: { rust: 0.4 } });
  const iron = steel(0x70747e, { wear: { rust: 0.32 } });
  const pelt = fur(0x6b5644, { fuzz: { depth: 2.3, droop: 0.9, density: 1.45, layers: 8 } });
  const red = strands(0xa04e22);
  const ragged = strands(0xa04e22, { fray: { depth: 0.2, teeth: 34 }, fuzz: { depth: 1.1, droop: 0.5, comb: 150, clump: 12, wave: 6, layers: 9 } });
  const wool = cloth(0x3a3f4c);
  const wraps = cloth(0x8a7c60, { repeat: [2, 12] });
  const hide = leather();
  const flesh = skin(tone, { hair: '#8a4a22', hairy: 0.8, scars: 4 });

  body(p, { torso: rings, upperArm: rings, forearm: flesh, hand: flesh, thigh: wool, shin: wraps, foot: hide, neck: flesh }, { arm: 1.12, chest: 1.06 });

  p.torso.add(hoop(10.5, 1.2, 0.82, 1.12), hide, 0, 7.5, 0);
  p.torso.add(box(1.2, 3, 3, 0.3), iron, 8.8, 7.5, 0);
  skirts(p, [[9.4, -13], [8.8, -6], [7.2, 3]], rings);
  skirts(p, [[9.2, -19], [8.9, -11]], drape(0x6a3a2a, { fray: { depth: 0.3, teeth: 20, holes: 0.4 } }));
  // The pelt: across the shoulders and down the chest.
  p.torso.add(shell(FORMS.trunk, 25, 40.6, 2.3, { segments: 20, power: 2.2 }), pelt);

  for (const side of SIDES) {
    p[`${side}UpperArm`].add(ball(6.8, 1, 0.82, 1.05), pelt, 0, -0.4, 0);
    p[`${side}Forearm`].add(shell(FORMS.forearm, -18.5, -7, 0.55), hide);
  }

  const sculpt = head(p.head, {
    skin: faced(tone, {
      hair: '#7a3416', beard: 0.85, brows: 1.5, age: 0.75, sunburn: 0.7,
      scars: [{ from: [1.1, 17.6], to: [3.3, 11], width: 1.4, stitched: true }, { from: [-2.4, 12.2], to: [-4, 10.4] }],
    }),
    flesh, eye: eye('#5a7a8a'),
  }, { jaw: 1.35, brow: 1.45, nose: 1.1, bent: 0.9, cheek: 1.1, chin: 1.1 });
  hair(p.head, red, { to: 8, top: 15, sculpt });
  mane(p.head, ragged, 11);
  beard(p.head, ragged, { length: 11, full: 1.1, point: 0.25, top: 9 });
  moustache(p.head, whiskers(0xa04e22), 1.5);
  // Spectacle helm: bowl, riveted brow band, crest, eye rings and nasal.
  p.head.add(shell(FORMS.skull, 14.8, 21.3, 0.95, { segments: 20 }), iron);
  p.head.add(ball(3.6, 1, 0.45, 1), iron, -0.3, 21.5, 0);
  p.head.add(hoop(7.75, 0.55, 1.03, 0.92), iron, 0, 14.9, 0);
  p.head.add(new THREE.TorusGeometry(7.5, 0.45, 6, 16, Math.PI).scale(1, 0.98, 1), iron, -0.1, 14.9, 0);
  for (const z of [-2.6, 2.6]) p.head.add(new THREE.TorusGeometry(1.9, 0.42, 6, 12).rotateY(Math.PI / 2), iron, 7.3, 13.7, z);
  p.head.add(box(0.8, 4.6, 1.1, 0.2), iron, 8.6, 12.6, 0);
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    p.head.add(ball(0.36), iron, Math.sin(a) * 8.05, 14.9, Math.cos(a) * 7.2);
  }

  axe(p.weapon, { haft: wood(0xc9b9a0, { wear: { blood: 0.2 } }), edge: steel(0xb4bac2, { roughness: 0.8, envMapIntensity: 2.6, wear: { rust: 0.3, blood: 0.45, scratches: 0.5, relief: 0.15 } }), fitting: iron }, length);
  roundShield(p.shield, {
    face: detail(painted(shieldFace('planks', ['#8a262a', '#b5a888']), 'wood', { roughness: 0.85 }), { scratches: 1, fade: 0.5, dirt: 0.6, blood: 0.22, wounds: 0.3 }),
    back: hide, rim: leather(0x6a5238), boss: iron,
  }, 20, { bulge: 0.2, boss: 4.2 });
  const arrow = { haft: wood(0x9a7a58), feather: feather(0xb8b0a0) };
  stuckArrow(p.shield, arrow, -8, 9);
  stuckArrow(p.shield, arrow, 6, -10, { length: 7, tilt: -0.25 });
}
