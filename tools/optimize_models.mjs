// Shrinks the GLB files written by convert_models.py (vertex welding + quantization).
// Needs: npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions
// Usage: node optimize_models.mjs <file.glb> [...]
import { NodeIO, Logger, PropertyType } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import { weld, quantize, prune, dedup } from '@gltf-transform/functions';
const io = new NodeIO().registerExtensions([KHRMeshQuantization]);
await Promise.all(process.argv.slice(2).map(async f => {
  const d = await io.read(f);
  d.setLogger(new Logger(Logger.Verbosity.ERROR));
  // Materials are not merged: "Flat" and "Glow" look equal here but the game treats them differently.
  await d.transform(dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH] }), weld(),
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }), prune({ keepLeaves: true }));
  await io.write(f, d);
  console.log('ok', f);
}));
