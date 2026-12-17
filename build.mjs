// Build the plugin into dist/.
//
//   node build.mjs                 production build
//   BASE_URL=https://... node build.mjs   sets the address written into ext.json
//
// Two stages: the slide-show runtime that exported HTML decks carry is bundled
// first, to a string, and that string is compiled into the editor bundle so
// "Export > HTML deck" can embed it without fetching anything.
import * as esbuild from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const base = (process.env.BASE_URL || 'https://allister779.github.io/sn-marp-editor').replace(/\/$/, '');

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });

const runtime = await esbuild.build({
  entryPoints: ['src/runtime.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  platform: 'browser',
  define: { 'process.env.NODE_ENV': '"production"', global: 'globalThis' },
  write: false,
});
const runtimeJs = runtime.outputFiles[0].text;

await esbuild.build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  sourcemap: true,
  format: 'iife',
  target: ['es2020'],
  outfile: 'dist/app.js',
  platform: 'browser',
  define: {
    'process.env.NODE_ENV': '"production"',
    global: 'globalThis',
    __EXPORT_RUNTIME__: JSON.stringify(runtimeJs),
    __VERSION__: JSON.stringify(pkg.version),
  },
  logLevel: 'info',
  metafile: true,
}).then((r) => {
  const kb = Object.values(r.metafile.outputs).reduce((n, o) => n + o.bytes, 0) / 1024;
  console.log(`bundle ${kb.toFixed(0)} KB`);
});

copyFileSync('src/index.html', 'dist/index.html');
copyFileSync('src/style.css', 'dist/style.css');
copyFileSync('public/icon.svg', 'dist/icon.svg');

const ext = {
  identifier: pkg.sn.identifier,
  name: pkg.sn.name,
  content_type: pkg.sn.content_type,
  area: pkg.sn.area,
  version: pkg.version,
  description: pkg.description,
  url: `${base}/index.html`,
  thumbnail_url: `${base}/icon.svg`,
  note_type: pkg.sn.note_type,
  file_type: pkg.sn.file_type,
  spellcheckControl: pkg.sn.spellcheckControl,
};
writeFileSync('dist/ext.json', JSON.stringify(ext, null, 2) + '\n');
writeFileSync('dist/package.json', JSON.stringify({ name: pkg.name, version: pkg.version, sn: pkg.sn }, null, 2) + '\n');
writeFileSync('dist/.nojekyll', '');
console.log(`built ${pkg.name} ${pkg.version} for ${base}`);
