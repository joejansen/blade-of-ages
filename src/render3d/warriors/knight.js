import { painted, surcoatCloth } from '../surfaces3d.js';
import { detail } from './detail.js';
import { FORMS, OUT, SIDES, ball, body, box, head, hoop, moustache, rod, shell, skirts, turned } from './forms.js';
import { sword } from './kit.js';
import { bright, drape, edge, eye, faced, leather, mail, skin, steel, whiskers } from './materials.js';

// Knight, c.1200s: blackened plate gone to rust at the joints over mail, a
// blue surcoat faded, bloodied and torn at the hem, a riveted flat-topped helm
// with a nasal over a mail coif, a hard scarred face, a notched longsword.
export function knight(p, length) {
  const plate = steel(0x868c96, { wear: { rust: 0.4, scratches: 0.9 } });
  const rings = mail();
  const gold = bright(0xc9a548);
  const hide = leather();
  const stained = { fade: 0.8, dirt: 1, blood: 0.3, wounds: 0.6 };
  const surcoat = drape(0x2f4a9e, { wear: stained, fray: { depth: 0.15, teeth: 22, holes: 0.7 } });
  const emblem = detail(painted(surcoatCloth('#2f4a9e', '#c9a548'), 'cloth', { repeat: [12, 6], roughness: 0.9 }), stained);
  const tone = '#c29a7e';

  body(p, { torso: rings, arm: rings, hand: plate, leg: rings, foot: plate, neck: rings });

  p.torso.add(shell(FORMS.trunk, 3, 40.2, 0.9, { segments: 24, power: 2.3 }), emblem);
  p.torso.add(hoop(10.4, 1.05, 0.8, 1.13), hide, 0, 8, 0);
  p.torso.add(box(1.2, 2.8, 2.8, 0.3), gold, 8.6, 8, 0);
  // The surcoat is split front and back: each half hangs over its own thigh.
  skirts(p, [[9.8, -25], [9.3, -15], [8.2, -5], [7, 3.5]], surcoat);
  skirts(p, [[8.3, -14], [7.9, -6], [6.9, 2]], rings);

  const sculpt = head(p.head, {
    skin: faced(tone, {
      hair: '#4a3424', stubble: 0.9, brows: 1.3, age: 0.8, gaunt: 0.6, sunburn: 0.5,
      scars: [{ from: [2.4, 14.9], to: [3.6, 8.6], width: 1.5, stitched: true }, { from: [0.6, 8.2], to: [1.8, 6.6] }],
      bruise: [3.1, 12.4, 1.2],
    }),
    flesh: skin(tone), eye: eye('#6b8494'),
  }, { jaw: 1.3, chin: 1.2, brow: 1.25, nose: 1.1, hook: 0.35, gaunt: 0.7, frown: 0.9 }, { ears: false });
  moustache(p.head, whiskers(0x4a3424), 0.9);
  // Mail coif: over the shoulders, up the neck and round the face.
  p.head.add(turned([[7.8, -2.5], [6.6, 1], [5.6, 5]]), rings);
  p.head.add(shell(FORMS.skull, 5.4, 15.6, 0.55, { arc: [-0.125, 0.625], segments: 26, sculpt }), rings);
  p.head.add(shell(FORMS.skull, 15.2, 21.2, 0.55, { segments: 22, sculpt }), rings);
  // The helm: a flat-topped pot, banded and riveted, with a nasal.
  p.head.add(turned([[7.2, 15.3], [7.3, 20.2], [6.9, 21.5], [4.6, 22], [0, 22.1]], { sx: 1.03, sz: 0.93 }), plate);
  p.head.add(hoop(7.35, 0.5, 1.03, 0.93), gold, 0, 15.6, 0);
  p.head.add(hoop(7.1, 0.35, 1.03, 0.93), gold, 0, 21.3, 0);
  p.head.add(box(0.8, 6.4, 1.3, 0.25), gold, 8.35, 12.9, 0);
  p.head.add(box(0.6, 6.6, 1.1, 0.2), gold, 7.55, 18.6, 0);
  for (let i = 0; i < 14; i++) {
    const a = (i + 0.5) / 14 * Math.PI * 2;
    p.head.add(ball(0.34), plate, Math.sin(a) * 7.55, 17.4, Math.cos(a) * 6.8);
  }

  for (const side of SIDES) {
    const upper = p[`${side}UpperArm`];
    // Pauldron: three lames down the shoulder.
    upper.add(ball(6.4, 1, 0.82, 1), plate, 0, -0.6, OUT[side] * 0.6);
    upper.add(ball(5.8, 1, 0.6, 1), plate, 0, -4.3, OUT[side] * 0.5);
    upper.add(ball(5.3, 1, 0.55, 1), plate, 0, -7.1, OUT[side] * 0.4);
    upper.add(shell(FORMS.upperArm, -19.5, -8, 0.7), plate);
    const fore = p[`${side}Forearm`];
    fore.add(ball(4.6), plate);
    for (const z of [-4.2, 4.2]) fore.add(rod(2.7, 2.7, -0.4, 0.4, 12).rotateX(Math.PI / 2), plate, 0, 0, z);
    fore.add(shell(FORMS.forearm, -19.5, -2, 0.65), plate);
    fore.add(turned([[3.5, -20.8], [4.5, -16.5]], { segments: 14 }), plate);

    p[`${side}Thigh`].add(shell(FORMS.thigh, -27, -5, 0.7), plate);
    const shin = p[`${side}Shin`];
    shin.add(ball(5.4, 1.06, 1, 1), plate, 0.4, 0, 0);
    for (const z of [-5.2, 5.2]) shin.add(rod(3.2, 3.2, -0.45, 0.45, 12).rotateX(Math.PI / 2), plate, 0, 0, z);
    shin.add(shell(FORMS.shin, -26.5, -2, 0.6), plate);
  }
  sword(p.weapon, { edge: edge({ wear: { blood: 0.5 } }), grip: hide, fitting: gold }, { length });
}
