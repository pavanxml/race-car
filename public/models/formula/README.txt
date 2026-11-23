OPEN-WHEEL FORMULA CAR -- ASSET PROVENANCE

Creator/publisher: tevy (iruizsalinas)
Model: Open-Wheel Formula Car, pinned version v1 (2026-10-27)
Downloaded and verified: 2026-11-21
Primary model page: https://tevy.dev/models/formula-car
Creator repository: https://github.com/iruizsalinas/tevy
License: CC0 1.0 Universal
License text: https://creativecommons.org/publicdomain/zero/1.0/legalcode

The model page labels this asset CC0 1.0. The creator repository explicitly
states that models are CC0 1.0 (website code has a separate MIT license).
Both GLB files embed: CC0 1.0, https://tevy.dev
These are generic original racing cars, without official team liveries.

Original source downloads (hashes before texture preparation):
formula-lod0.glb
https://tevy.dev/models/formula-car/v1/lod0.glb
1,206,256 bytes; SHA-256 2ab5f663afa09effe72e049c60f00f3e06d488f0007ba628f53d06c56ea98722

formula-lod1.glb
https://tevy.dev/models/formula-car/v1/lod1.glb
495,816 bytes; SHA-256 0634fd22f26d8802d657e796e224b2ab6c867e87f21e40ca506f787d734b5846

Integration changes are made at runtime: orient forward toward -Z, clone and
repaint materials with fictional APEX team colors, preserve movable wheel and
aero pivots, and replace the full-detail static driver with an animated human.
No official Formula One, team, manufacturer, or creator endorsement is implied.

FORMAT / TEXTURES
GLB 2.0, metre units, +Y up, +Z forward. Exact measured full-detail bounds:
min (-1.00599,-0.00050,-2.75003), max (1.00599,0.95011,2.75496).
Dimensions (2.01197,0.95061,5.50499).
Uses EXT_meshopt_compression, KHR_mesh_quantization,
KHR_materials_clearcoat and KHR_materials_emissive_strength.
Four embedded PNG images: body AO, carbon normal/color, tire normal.
The original Basis textures are decoded to RGBA and encoded losslessly with
node scripts/prepare-formula-textures.mjs. Dimensions, UVs, geometry and
material settings are unchanged; browsers generate the mip chain.
Original binary offsets are retained for compressed geometry. The prepared
files intentionally differ from the source hashes above. This removes the
KTX2 worker/transcoder from player startup, including offline installed apps.
Paint is material color, not a baked sponsor/livery texture. Preserve UV/UV1.
The carbon body AO uses TEXCOORD_1 while its carbon maps use TEXCOORD_0.

SOURCE COORDINATES (before rotating +Z to the game's -Z)
Front-left wheel:  (+0.83,0.36,+1.80)
Front-right wheel: (-0.83,0.36,+1.80)
Rear-left wheel:   (+0.80,0.36,-1.80)
Rear-right wheel:  (-0.80,0.36,-1.80)
Tire radius: 0.36 m. Right wheel source pivots include a 180-degree Y turn;
geometry is baked into each wheel's local frame so new pivots remain identity.
Steering pivot: (0,0.60000,0.66500), source tilt +15 degrees about X.
Helmet center: (0,0.78992,0.34993); bounds y 0.66296 through 0.91689.
Visor/eyes region center: (0,0.82174,0.45098).
Halo arch bounds: x +/-0.26356, y 0.63191..0.88709, z 0.05145..0.65804.
Halo front pillar bounds: x +/-0.02390, y 0.58907..0.88367,
z 0.61303..0.90553. Halo is part of the titanium_body material.
Cockpit lining bounds: x +/-0.20489, y 0.30006..0.73622,
z 0.12999..0.82017 (dark_body component).
Cockpit collar/padding: x +/-0.21482, y 0.63502..0.69648,
z 0.13496..0.50127 (pad_body).
DRS world pivot: (0,0.80775,-2.50208).
For game coordinates negate source X and Z, preserving Y.

REPAINTABLE MATERIALS
Primary: paint_primary_body, paint_primary.
Secondary: paint_secondary_body, paint_secondary.
Accent: paint_accent_body, paint_accent.
Static driver: helmet_body, visor_body, suit_body; wheel glove material: glove.
The second paint_accent_body primitive is the helmet stripe and must be removed
with the full-detail original driver to prevent a floating stripe.

LOCAL BASIS TEXTURE DECODER
public/decoders/basis/basis_transcoder.js and basis_transcoder.wasm were copied
from the installed three package, examples/jsm/libs/basis. These are the two
files used by the asset preparation script only; gameplay does not load them.
Basis Universal: https://github.com/BinomialLLC/basis_universal
License: Apache License 2.0; full text is in public/decoders/basis/LICENSE.txt.
Original Three Basis README is retained alongside the decoder.
