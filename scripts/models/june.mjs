// June's model: "Casual NPC Woman | Free Low-Poly 3D Model" by Stan (Sketchfab, CC BY 4.0), a stylised flat-colour
// figure on a Mixamo skeleton. Slimmed for the game: her shoulder bag goes (June carries the bundle instead), the
// standing-pose animation and the embedded palette texture are dropped (the game loads its own repaint,
// scripts/models/june_textures.py -> public/models/june_palette.png), unused data pruned.
//   node scripts/models/june.mjs [source.glb]   -> public/models/june.glb
// The source is the Sketchfab "glb" download (model 48902da4e3f8494b80e349a3cb819385), kept in scripts/models/.cache/npc/.
// Uses the gltf-transform install of the LastBastion project ($GLTF_TOOLS = its scripts/models/node_modules/).
import { createRequire } from 'node:module';
import fs from 'node:fs';

const SRC = process.argv[2] || 'scripts/models/.cache/npc/npc.glb';
const TOOLS = process.env.GLTF_TOOLS || 'F:/LastBastion/last-bastion/scripts/models/node_modules/';
const req = createRequire(TOOLS);
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { prune } = req('@gltf-transform/functions');

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(SRC);
const root = doc.getRoot();
// the shoulder bag is the one mesh that isn't the body ("Cube.012")
for (const node of root.listNodes()) {
  const mesh = node.getMesh();
  if (mesh && /^Cube/.test(mesh.getName())) { node.setMesh(null); mesh.dispose(); }
}
for (const t of root.listTextures()) t.dispose();
for (const a of root.listAnimations()) a.dispose();
await doc.transform(prune({ keepAttributes: true })); // keep the UVs: they pick the palette swatches
fs.mkdirSync('public/models', { recursive: true });
await io.write('public/models/june.glb', doc);
console.log('public/models/june.glb', (fs.statSync('public/models/june.glb').size / 1e6).toFixed(2), 'MB');
