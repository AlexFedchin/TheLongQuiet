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
// flat shoes: the feet are modelled on tiptoe in heeled pumps (the sole climbs to 8 cm under the heel, a heel post
// under it). Every vertex low on the foot drops by the sole's height where it stands along the foot, fading out up
// the ankle, so the sole lies flat and the heel post folds into it.
const SOLE = [[-0.105, 0.085], [-0.064, 0.034], [-0.022, 0.009], [0.019, 0]]; // (z along the foot, sole height)
const sole = (z) => {
  if (z <= SOLE[0][0]) return SOLE[0][1];
  for (let i = 1; i < SOLE.length; i++) if (z <= SOLE[i][0]) { const [z0, h0] = SOLE[i - 1], [z1, h1] = SOLE[i]; return h0 + ((z - z0) / (z1 - z0)) * (h1 - h0); }
  return 0;
};
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
  const pos = prim.getAttribute('POSITION'), v = [0, 0, 0];
  for (let i = 0; i < pos.getCount(); i++) {
    pos.getElement(i, v);
    if (v[1] > 0.17) continue;
    const w = v[1] < 0.11 ? 1 : 1 - (v[1] - 0.11) / 0.06;
    v[1] = Math.max(0, v[1] - sole(v[2]) * w);
    pos.setElement(i, v);
  }
}
for (const t of root.listTextures()) t.dispose();
for (const a of root.listAnimations()) a.dispose();
await doc.transform(prune({ keepAttributes: true })); // keep the UVs: they pick the palette swatches
fs.mkdirSync('public/models', { recursive: true });
await io.write('public/models/june.glb', doc);
console.log('public/models/june.glb', (fs.statSync('public/models/june.glb').size / 1e6).toFixed(2), 'MB');
