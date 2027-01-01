import * as THREE from 'three';
import { painted, hide as pelt } from '../surfaces3d.js';
import { detail } from './detail.js';
import { SIDES, body, hair, head, hoop, plume, rod, skirts, turned } from './forms.js';
import { hideShield, spear } from './kit.js';
import { bared, bright, edge, eye, faced, feather, leather, skin, strands, wood } from './materials.js';

// Zulu warrior of the 1870s: bare, dusty and scarred, a leopard-skin
// headband under long widowbird feathers, cow-tail tufts at arm and knee,
// the war shield and a short stabbing spear.
export function zulu(p, length) {
  const tone = '#6e4630';
  const flesh = skin(tone, { hair: '#120d0b', hairy: 0.15, scars: 5 });
  const short = { depth: 0.55, droop: 0.2, density: 2.6, layers: 4 };
  const calf = detail(painted(pelt('#5a3e2a', '#2c1b12', 10, 50), 'fur', { repeat: [3, 1.5], roughness: 0.9, side: THREE.DoubleSide }), { dirt: 0.7, fuzz: short });
  const leopard = detail(painted(pelt('#b08a44', '#1a120d', 70, 12), 'fur', { repeat: [3, 1.5], roughness: 0.9 }), { dirt: 0.3 });
  const tails = strands(0xd8ceb6, { repeat: [2, 1], fray: { depth: 0.32, teeth: 44 }, fuzz: { depth: 1.2, droop: 0.9, comb: 90, clump: 6, layers: 7 }, wear: { dirt: 0.9 } });
  const plumes = feather(0x1e1c26);
  const beads = bright(0xd8d0ba, { roughness: 1.4, metalness: 0.1 });
  const thong = leather(0x3a2418);

  body(p, { torso: bared(tone, { scars: 6, marks: 3 }), arm: flesh, hand: flesh, leg: flesh, foot: flesh, neck: flesh }, { arm: 1.1, leg: 1.05, toe: 0.42, bare: true });

  // Calfskin behind, a fringe of tails in front, on a hide belt.
  skirts(p, [[9, -13.5], [8.5, -5], [7.3, 3]], calf, Math.PI * 1.25);
  p.torso.add(hoop(10.8, 0.8, 0.8, 1.12), thong, 0, 1.5, 0);
  for (let z = -6; z <= 6; z += 2.4) p.torso.add(rod(0.55, 1, -14, 1), tails, 7.4 - Math.abs(z) * 0.12, 0, z);
  p.torso.add(hoop(6.6, 0.5, 0.95, 1.2).rotateZ(-0.16), beads, 1, 38.4, 0);

  for (const side of SIDES) {
    p[`${side}UpperArm`].add(turned([[6, -15], [4.7, -7.4], [4.5, -6.2]], { segments: 12 }), tails);
    p[`${side}Shin`].add(turned([[6.6, -14], [4.8, -4.6], [4.6, -3.4]], { segments: 12 }), tails);
  }

  const sculpt = head(p.head, {
    skin: faced(tone, {
      hair: '#120d0b', stubble: 0.55, age: 0.45, cropped: 0.75, sunburn: 0.1,
      scars: [{ from: [3.3, 12.8], to: [4.6, 10.6], width: 1.2 }, { from: [1.2, 17], to: [2.4, 16.2] }],
    }),
    flesh, eye: eye('#2a1810'),
  }, { wide: 1.45, nose: 0.85, bridge: 0.6, lips: 1.5, jaw: 1.2, brow: 1.1, cheek: 1.15 });
  hair(p.head, strands(0x1a1412, { repeat: [4, 4], fuzz: { depth: 0.5, droop: 0, density: 3, layers: 5 } }), { to: 14.8, grow: 0.3, sculpt });
  p.head.add(hoop(7.05, 1.15, 1.03, 0.93), leopard, 0, 16.6, 0);
  plume(p.head, plumes, [-3, 17.5, 0], { count: 5, length: 21, width: 3.4, fan: 0.8, lean: -0.45, bend: 0.28, depth: 3.2 });

  spear(p.weapon, { haft: wood(0x9a7450), fitting: thong, edge: edge({ wear: { blood: 0.55 } }) }, length);
  hideShield(p.shield, {
    face: detail(painted(pelt('#d6ccb4', '#3e271d', 9, 90), 'leather', { repeat: 3, roughness: 0.85 }), { scratches: 0.7, dirt: 0.6, blood: 0.2, wounds: 0.3 }),
    haft: wood(0x9a7450), tuft: tails, back: thong,
  }, 22, 54);
}
