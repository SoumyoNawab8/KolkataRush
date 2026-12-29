// Regenerates vendor/three.js from the npm package. Only needed when upgrading Three.js.
import { build } from 'esbuild';

await build({
  entryPoints: ['tools/three-entry.js'],
  outfile: 'vendor/three.js',
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2020',
  legalComments: 'inline',
});
console.log('vendor/three.js written');
