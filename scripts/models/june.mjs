// June's model: "Woman character" by Incod ART 3D (Sketchfab, CC BY 4.0), a rigged Mixamo-skeleton figure, slimmed for
// the game: the studded gloves are kept for their shape (the body has no palms under them) and repainted as knit, every embedded texture and the spec-gloss extension removed
// (the game paints its own textures: scripts/models/june_textures.py), unused data pruned.
//   node scripts/models/june.mjs [source.glb]   -> public/models/june.glb
// Uses the gltf-transform install of the LastBastion project ($GLTF_TOOLS = its scripts/models/node_modules/).
import { createRequire } from 'node:module';
import fs from 'node:fs';

const SRC = process.argv[2] || '../woman_character.glb';
const TOOLS = process.env.GLTF_TOOLS || 'F:/LastBastion/last-bastion/scripts/models/node_modules/';
const req = createRequire(TOOLS);
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { prune } = req('@gltf-transform/functions');

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(SRC);
const root = doc.getRoot();
// the gloves stay: the body has no palms under them (repainted as plain knit fingerless gloves in june_textures.py)
for (const t of root.listTextures()) t.dispose();
for (const e of root.listExtensionsUsed()) e.dispose();
for (const a of root.listAnimations()) a.dispose();
await doc.transform(prune({ keepAttributes: true })); // keep the UVs (no texture refers to them any more); // (no dedup: with the textures gone it would merge the materials, and their names say which part is which)
fs.mkdirSync('public/models', { recursive: true });
await io.write('public/models/june.glb', doc);
console.log('public/models/june.glb', (fs.statSync('public/models/june.glb').size / 1e6).toFixed(2), 'MB');
