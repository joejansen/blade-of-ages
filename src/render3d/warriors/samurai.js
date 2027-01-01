import * as THREE from 'three';
import { FORMS, SIDES, ball, band, body, box, head, hoop, moustache, rod, shell, skirts, turned } from './forms.js';
import { sword } from './kit.js';
import { bright, cloth, edge, eye, faced, lamellar, leather, skin, steel, whiskers } from './materials.js';

// Sengoku samurai, c.1600: black lacquer chipped to the iron and laced in
// red over dark silk, a crescent-crested kabuto over a snarling, whiskered
// menpo, hard scarred eyes above it, a katana.
export function samurai(p, length) {
  const lacquer = steel(0x30303a, { roughness: 0.7, envMapIntensity: 1.8, wear: { rust: 0.12, scratches: 1, edge: 0.8 } });
  const lames = lamellar();
  const silk = cloth(0x2b3145);
  const menpo = steel(0x8a1c26, { roughness: 0.8, envMapIntensity: 1.4, wear: { rust: 0.1, scratches: 1, edge: 0.9 } });
  const gold = bright(0xc9a85a, { roughness: 0.75 });
  const glove = leather(0x4a3424);
  const tabi = cloth(0x77725f, { repeat: 4 });
  const straw = cloth(0x9a8448, { repeat: [2, 12] });
  const tone = '#c79a6c';

  body(p, { torso: silk, arm: silk, hand: glove, leg: silk, foot: tabi, neck: silk }, { leg: 1.2, toe: 0.5 });

  // Do, and the sash the swords sit in.
  p.torso.add(shell(FORMS.trunk, 6, 36.5, 1.1, { segments: 24, power: 2.5 }), lames);
  p.torso.add(hoop(10.6, 1.4, 0.8, 1.13), cloth(0x8a1f29), 0, 8.5, 0);
  p.torso.add(rod(1.1, 0.8, -20, 6).rotateZ(1.15), lacquer, -3, 6.5, 10.8);
  // Kusazuri: laced tassets over the hakama.
  skirts(p, [[10.2, -17], [9.4, -8], [7.8, 2.5]], lames, Math.PI * 1.3);

  for (const side of SIDES) {
    // Sode: a broad laced plate hung from each shoulder.
    p[`${side}UpperArm`].add(shell(FORMS.upperArm, -14, 1.5, 2.4, { arc: side === 'front' ? [0.27, 0.73] : [-0.23, 0.23], power: 3.2, segments: 10 }), lames);
    const fore = p[`${side}Forearm`];
    fore.add(shell(FORMS.forearm, -19.5, -3, 0.55), lacquer);
    fore.add(box(1, 3.6, 3.2, 0.3), lacquer, 1.9, -21.6, 0);
    const shin = p[`${side}Shin`];
    shin.add(shell(FORMS.shin, -25, -2, 0.75, { arc: [0.5, 1] }), lacquer);
    shin.add(ball(4.6, 1, 1.15, 1), lacquer, 1.2, 0.5, 0);
    p[`${side}Foot`].add(box(13.8, 0.7, 6.4, 0.3), straw, 2.7, -5.1, 0);
  }

  const sculpt = head(p.head, {
    skin: faced(tone, { hair: '#0d0a09', brows: 1.3, age: 0.7, scars: [{ from: [2, 17.6], to: [3.4, 14.5], width: 1.2 }, { from: [-1.4, 16.8], to: [-2.6, 15.9] }] }),
    flesh: skin(tone, { hairy: 0 }), eye: eye('#1c120c'),
  }, { cheek: 1.25, bridge: 0.6, nose: 0.85, brow: 1.1 });
  // The menpo is beaten to the face it covers: nose, bared lips, whiskers.
  p.head.add(shell(FORMS.skull, 4.6, 12.9, 0.6, { arc: [0.53, 0.97], segments: 28, sculpt }), menpo);
  moustache(p.head, whiskers(0xd8d0c0), 1.6);
  // Kabuto: bowl, peak, three flared lames round the neck, the crescent.
  p.head.add(shell(FORMS.skull, 14.6, 21.3, 1.1, { segments: 20 }), lacquer);
  p.head.add(ball(5.4, 1.05, 0.5, 1), lacquer, -0.4, 21.2, 0);
  p.head.add(ball(1.5, 1, 0.7, 1), gold, -0.4, 23.8, 0);
  p.head.add(band(7.9, 1, Math.PI * 0.62, 0.35), lacquer, 0.6, 15.2, 0);
  const back = sweep => ({ from: Math.PI * 1.5 - sweep / 2, sweep, sx: 1.05, sz: 0.98 });
  for (let i = 0; i < 3; i++) {
    p.head.add(turned([[9.6 + i * 2.1, 11.4 - i * 2.5], [7.6 + i * 2.1, 14.4 - i * 2.5]], back(Math.PI * 1.25)), lames);
  }
  // Turned a little to the viewer, or a side view would see only its edge.
  p.head.add(new THREE.TorusGeometry(6, 0.55, 6, 20, Math.PI).rotateZ(Math.PI).scale(1, 1.15, 0.5).rotateY(Math.PI / 2 - 0.7), gold, 6.6, 27, 1.5);

  sword(p.weapon, { edge: edge({ wear: { rust: 0, scratches: 0.5, blood: 0.45 } }), grip: cloth(0x20242e, { repeat: [2, 10] }), fitting: gold },
    { length, width: 3.3, curve: 4.5, grip: 14, guard: 'disc', pommel: 1.1, point: 0.12, clip: 0.8 });
}
