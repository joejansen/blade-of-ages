# Blade of Ages Art Pipeline

## Current state: fighters are drawn in code

All ten warriors are now hand-authored vector art, not generated PNG parts.

- `src/art/vector/kit.js` — the ink-and-cel drawing kit (shaded outlined forms, detail strokes, bands, glints, glows) and per-warrior mood (shadow depth, light offset).
- `src/art/vector/anatomy.js` — the shared figure: body outlines, the standard frame each part is drawn in, a profile face for open helmets, scars, scratches, rivets.
- `src/art/vector/<id>.js` — one warrior: palette, the seven body parts, an optional off-hand `shield`, and a `weapon(length)` drawn tip-up from the grip with its edge on +x.
- `src/art/vector/index.js` — registry. Parts are baked to canvas textures at boot under the sprite renderer's keys, and landmarks come straight from the definitions, so nothing needs calibrating. `HEROIC_RIG` holds the proportions every fighter stands on.

To change a warrior, edit its file and run `node tests/vectorCheck.js <id> <weaponLength>` (or `npm test`): it executes every draw function and fails if anything falls outside its box, where it would be clipped. Then look at it in the game; the check cannot judge how it reads.

The PNG parts under `public/assets/warriors/` and the generation workflow below are no longer used at runtime. They are kept for reference.

A weapon is pinned at the centre of the fist (`HEROIC_RIG.grip` past the wrist) and drawn behind the forearm, so the fist closes over the grip.

## Stages are layered

`src/art/ArenaRenderer.js` builds every fight stage from three layers, configured in `src/art/stage/index.js`:

- **background**: the painted plate above the stage's `horizon`. It scrolls slower than the fighters.
- **midground**: the plate's floor below the horizon, which the fighters stand on. It moves with them.
- **foreground**: props drawn in code (`src/art/stage/props.js`, same ink kit as the fighters, in screen pixels), drawn above the fighters as dark near-silhouettes with a rim of the stage's light. It scrolls faster than the fighters, and it dims and drains to monochrome with the rest of the stage.

Place foreground props inside the frame the fight camera actually shows (about x 90–1190, down to y ≈ 690 at its usual zoom). In the middle lane (`LANE`) a prop may rise only to just above the fighters' soles; tall props go at the edges. `tests/stage.test.js` enforces both rules.

Standing lights (braziers, lanterns, torches, floodlights) are drawn at the back edge of the fight floor from `src/art/stage/setpieces.js`. Each kind declares its box and its lamp; `PLACES` puts them in arenas. Keep them behind the fighters and off the start marks (`tests/render.test.js` checks this).

## Lighting and post effects

`src/render/` lights the 2D art with WebGL shaders. It is a layer on top of the drawings: F2 turns it off and on, `?fx=0` / `?fx=1` sets it for one load, and the canvas renderer or a browser without the needed WebGL extension gets the plain look automatically.

- `relief.js` turns ink-and-cel art into surface data. Ink lines become grooves, the cells between them are rounded, and the slope becomes a normal map. Pure functions, tested in node.
- `materials.js` says what colours are made of. Every warrior exports `surface: { steel: [...], leather: [...] }` listing its palette colours; `darken()`/`lighten()` variants follow their source colour. The same draw function is run again to paint metal and roughness instead of colour, so nothing is authored twice. A new palette colour that is not listed is treated as cloth.
- `pipelines.js` and `shaders/` hold the lighting shader, the wet floor, fog and rain, and the bloom and grading pass.
- `StageFX.js` is the per-scene controller (`scene.stageFX`): lights, `flash()` for hits and specials, the mirrored camera behind the floor reflections, and the grade. Set `fxNoMirror` on an object that must not be reflected.
- `looks.js` holds the light, wetness, rain, fog and grade of each arena. Tune a stage here. Menus use the same entry, toned down by `menuLook()`.

Every scene opens dry. `FightScene` starts the rain from round 2 (`RAIN_FROM_ROUND`), in both looks; the drops build up over two seconds and the ground soaks more slowly. Menus stay dry. An arena marked `indoors` in `looks.js` only shows rain through its `rainRect`. The plain look draws the same rain as particles, from the same `looks.js` entry (`plainRain()`).

Painted plates have no material data, so theirs is estimated from the painting: they mainly pick up lamplight and keep the light they were painted with.

## 3D fight layer (off by default)

Open the game with `?3d=1` and fights are drawn by `src/render3d/` (three.js) instead of the puppets and plates. Menus, the HUD, combat, AI, input and sound are unchanged, and without the flag three.js is never downloaded. Where the layer cannot load, or the browser has no WebGL 2, the game falls back to the 2D look (`mode.js`). See `docs/screenshots/fight-3d-spike.png` (a fight in the rain), `fight-3d-roster.png` and `fight-3d-faces.png`.

Everything is built in code: there are no model or texture files.

- `fightCamera.js` builds the 3D camera from the Phaser fight camera so the fight plane (z = 0) lands exactly where Phaser draws it. Hit sparks, weapon trails and the HUD are still Phaser's and line up without knowing about depth; everything off the plane gets real perspective.
- `Stage3D.js` renders to its own canvas each frame and hands it to Phaser as the texture behind the fight. `Arena3D.js` gives it the same surface as `ArenaRenderer`.
- `pose3d.js` turns the 2D rig solve into one 3D frame per body piece: the existing clips drive the 3D fighters, mirrored when they face left. It also gives a frame for a cloak (hung from the neck, trailing with movement) and for a shield (upright ahead of the off hand, as in the 2D game). An imported skinned model would take the same frames on its bones.
- `warriors/forms.js` is the shared body: the trunk, limbs and head are lofted from anatomical sections (`FORMS`) and sculpted with the muscle and bone that show on each (`MUSCLE`). Costume is cut from the same sections with the same sculpting (`shell`), so armour and clothing fit what they cover. A fighter's geometry is merged to one mesh per piece and material.
- Joints: pieces are rigid, so each elbow and knee is covered by a `sleeve()`, a short skinned mesh whose vertices follow the upper piece, the lower piece, or near the joint a share of both (`Piece.join`). Shoulders, hips and ankles are still rigid overlaps.
- `warriors/<id>.js` dresses each of the ten warriors; `warriors/kit.js` holds weapons and shields, `warriors/materials.js` the materials.
- `surfaces3d.js` generates the surfaces at load: height, colour, roughness and metalness baked to PBR maps (stone, steel, mail, lamellar, cloth, leather, wood, fur, hair, feather, skin), and painted maps for hides and shield faces. Scanned textures can replace any of them through the same maps.
- Fighter detail:
  - Heads (`head()` in `forms.js`): the skull is sculpted per warrior by `visage()` (jaw, chin, brow, cheekbones, nose, lips), with eyeballs, lids and ears. It returns the sculpt so hair and helmets fit the same head.
  - Skin (`warriors/skin.js`): each face, torso and limb is painted at load with its own colour and relief: pores, wrinkles, brows, stubble, chest and arm hair, veins, scars (stitched or fresh), bruises and war paint.
  - Hair, fur and feathers: `hair()`, `mane()`, `beard()` and `moustache()` are layered sheets of strands running root to tip (`fuzz` with `comb`), each layer with its own strands and a ragged cut-out end; pelts and horsehair crests are shell fur (`fuzz` without `comb`: tufts standing off the surface); `quill()` and `plume()` make feathers. Hair stops at the temple and beards at the cheek so the face reads in profile, and hair under a helm stops where the helm begins (`top`), or its strands come through it.
  - Wear (`warriors/detail.js`): every fighter material carries a shader layer for scratches and dents, rust, dried blood, mud and dust (heaviest at the feet, set per piece by `DIRT` in `warriorModels.js`), sun fade, edge wear, and torn hems (`fray`). `materials.js` sets the defaults per kind of material; a warrior overrides them per item.
  - Wounds: `Fighter.draw()` passes lost health to the renderer (`setWounds`) and fresh blood spreads over the fighter as it drops.
  - Rain: `Stage3D.setWeather()` sets `soak` in `detail.js`; cloth, hide, hair and skin darken and everything turns glossy as the fighters get wet.
- Fight start: painted skins are the slowest part of building a fighter, so `skinMaps()` keeps the last twelve (a rematch or a mirror match paints nothing). `retire.js` holds a finished fight's materials until the next fight has drawn a frame, so its shader programs are reused instead of compiled again. Measured on an Apple M3 Pro: the stall entering a fight is 240-350 ms (it was 410-550 ms without these, and about 650 ms before the relief-map loop in `reliefOf()` was tightened).
- `atmosphere.js` is the air and the look:
  - Reflections: the stage is rendered a second time from below the ground into a half-size target, and a floor marked `stage.reflective()` reads it back by glancing angle, smoothness and standing water. Puddles form when it rains.
  - Volumetric fog: a pass over the depth buffer integrates mist that thins with height along each pixel's ray, and the light each fire scatters into the air, so figures stand dark against the glow.
  - Grade: cool shadows against warm highlights, contrast, grain and a vignette; rain cools and desaturates it.
- `stages/castle.js` is the one arena built so far; every other arena borrows it. A stage sets its air with `stage.setAir()` and its weather with `stage.setWeather()`.

`tests/render3d.test.js` checks the camera match and that every clip of every warrior gives a rigid, connected, mirrored 3D pose.

## Goal

Ship fighters that feel coherent, readable, and alive in motion.

The old workflow generated disconnected limbs first. That is fast, but it causes:

- mismatched anatomy between parts
- inconsistent silhouette language
- weak costume continuity at joints
- sprite sets that look assembled rather than designed

## New Workflow

1. Generate a full-character concept sheet first.
2. Review silhouette, costume layering, proportions, and weapon read before approving it.
3. Only after approval, generate isolated production parts that explicitly derive from that approved concept.
4. Tune the in-game fighter profile and animation clips against the approved concept, not against arbitrary part crops.

## CLI

Generate concept sheet only:

```bash
node scripts/generate-art.js knight --sheet-only
```

Generate production parts only:

```bash
node scripts/generate-art.js knight --parts-only
```

Generate both concept sheet and parts:

```bash
node scripts/generate-art.js knight
```

## Review Checklist

- silhouette is distinct from the rest of the roster
- weapon length and guard shape read clearly at game scale
- torso, limb, and head proportions feel intentional
- materials stay consistent across helmet, armor, cloth, boots, and gloves
- hip, shoulder, elbow, and knee transitions will survive part separation
- pose communicates stance and weight before animation is added

## Runtime Alignment

After approving art, update:

- `src/config/fighterProfiles.js` for stance, scale, trail color, and timing feel
- `src/fighters/animationClips.js` for clip timing and motion arcs

The renderer and animation should reinforce the concept sheet instead of compensating for disconnected parts after the fact.

### Anchors and weapon trails

Each fighter profile now declares two matched blocks that must stay in sync
with its `drawWarrior*()` function in `src/art/warriorArt.js`:

- `anchors.armOffsetX/Y` and `anchors.armReach` — the shoulder offset and
  arm length used to position the hand. These values must match the shoulder
  (`armX`, `armY`) and hand (`Math.sin(armAngle) * reach`) math in the draw
  function; otherwise the weapon trail starts from a different hand than the
  one that is actually drawn.
- `trail.renderedWeaponLength` — the on-screen length of the drawn weapon in
  pixels. The trail tip is anchored to this value, not to `weaponLength` on
  the profile, which is reserved as a ceiling for the abstract reach.
- `trail.style` controls how the smear is composed:
  - `slash` / `smash` draw an arcing cone behind the blade.
  - `tight` keeps the cone narrow for short blades (e.g. the gladius).
  - `thrust` renders motion blur along the blade with minimal lateral
    sweep (spears, rapiers).
  - `stock` renders the short offset smear appropriate to a rifle used as a
    bludgeon.

If a fighter ever looks like it has a "second translucent weapon" during an
attack, the first thing to check is whether the anchor/length values above
still match the draw function.

### Asset-driven sprite renderer (default)

`src/fighters/AssetWarriorRenderer.js` is the production renderer. Its anatomy
is solved in `src/fighters/rigGeometry.js`; the legacy vector renderer retains
its own profile anchors and automatically takes over when a PNG is missing.

Production sprite calibration lives in `src/config/assetRig.js`:

- Each part has normalized source-image `start` and `end` attachment points.
  Scale comes from joint distance, not the full image height. Skirts, hands,
  boot toes, plumes and transparent space do not define bone length.
- The torso drives the neck and both shoulders. Fixed-length two-bone arms
  and legs bend at elbows and knees. A wide stance lowers the pelvis enough
  to keep foot targets reachable. Breathing moves the body over planted feet;
  the walk cycle alternates foot travel and lift, and jump poses tuck the legs.
- Boot crops share the shin texture but remain level at the ankle. Overlap
  at the ankle keeps the foot joined while the shin bends.
- Weapon `start` is the actual grip and `end` is the cutting/barrel end.
  The axe's grip is below its head; the shipped swords point downward in
  their source files. The runtime derives orientation from those landmarks,
  including when the fighter faces left.
- Headgear is seated at the neck or brow using its own origin and size.
  Open hats/helmets receive a small drawn face and neck underneath because
  the corresponding PNGs contain headgear only. `cropTop` hides assembly tabs.

Coordinates use the entire original image and survive BootScene resampling.
When replacing an asset, inspect its actual joints and recalibrate that part;
do not assume the generator followed the requested orientation. Regeneration
should still aim for coherent full-character art as described above.

Sprite trails and the F1 debug markers consume the solved weapon geometry.
`trail.renderedWeaponLength` sets physical grip-to-tip length; smear intensity
and trail keyframes never stretch that length. Combat hitboxes, damage, reach,
and attack timing are unchanged by sprite calibration.

Run `npm test` for the full-roster joint, mirror, gait and source-landmark
regressions, then `npm run build`. Inspect the real title, character selection
and fight scenes as well; numerical landmarks cannot judge costume seams.
