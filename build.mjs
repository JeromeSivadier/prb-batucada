// Fabrique la version publiée dans dist/ : un seul fichier JS et un seul CSS, minifiés.
// Les sources restent dans js/ et css/ ; l'appli marche aussi sans build, pour le développement.
import { build, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';

const OUT = 'dist';
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

await build({
  entryPoints: { 'js/app': 'js/app.js', 'css/app': 'css/app.css', 'css/pc': 'css/pc.css' },
  outdir: OUT,
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['chrome123', 'safari17.5', 'firefox120'],
  legalComments: 'none',
});

for (const f of ['index.html', 'manifest.webmanifest', 'icons', 'sons', '.nojekyll']) await cp(f, `${OUT}/${f}`, { recursive: true });

// Service worker : liste réduite aux fichiers publiés, nom de cache tiré du contenu.
// Le numéro de version change donc tout seul à chaque modification.
const files = ['index.html', 'manifest.webmanifest', 'css/app.css', 'css/pc.css', 'js/app.js', ...(await readdir('sons')).sort().map(f => `sons/${f}`), 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];
const source = await readFile('sw.js', 'utf8');
const hash = createHash('sha256').update(source);
for (const f of files) hash.update(await readFile(`${OUT}/${f}`));
const swap = (text, re, value) => {
  if (!re.test(text)) throw new Error(`sw.js : ${re} introuvable`);
  return text.replace(re, value);
};
let sw = swap(source, /const CACHE = '[^']*';/, `const CACHE = 'prb-${hash.digest('hex').slice(0, 10)}';`);
sw = swap(sw, /const FILES = \[[\s\S]*?\];/, `const FILES = ${JSON.stringify(['./', ...files.map(f => './' + f)])};`);
await writeFile(`${OUT}/sw.js`, (await transform(sw, { minify: true })).code);
console.log('dist/ prêt');
