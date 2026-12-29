// Packs the whole game into one HTML file that runs by double-clicking it (file://), no server needed.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const { outputFiles } = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
  target: 'es2020',
  alias: { three: './vendor/three.js' },
  legalComments: 'eof',
});

const js = outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = await readFile('style.css', 'utf8');
let html = await readFile('index.html', 'utf8');

// Function replacers keep `$` sequences in the minified code from being treated as patterns.
html = html
  .replace(/\s*<script type="importmap">[\s\S]*?<\/script>/, '')
  .replace(/<link rel="stylesheet" href="[^"]*">/, () => `<style>\n${css}\n</style>`)
  .replace(/<script type="module" src="[^"]*"><\/script>/, () => `<script>\n${js}\n</script>`);

await mkdir('dist', { recursive: true });
await writeFile('dist/KolkataRush.html', html);
console.log(`dist/KolkataRush.html written (${(html.length / 1024).toFixed(0)} KB)`);
