// Builds each game into dist/<id>/. Everything but index.html goes in a folder named after its contents,
// so no cache can mix two builds.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const web = join(root, 'web');
const GAMES = {
  'math-gator': ['common', 'math-gator'],
  'spelling-invaders': ['common', 'spelling', 'spelling-invaders'],
  'spelling-sniper': ['common', 'spelling', 'spelling-sniper'],
};

const filesIn = folder => readdirSync(join(web, folder), { recursive: true })
  .map(file => join(folder, file)).filter(file => statSync(join(web, file)).isFile() && !file.endsWith('.DS_Store')).sort();

function fingerprint(files) {
  const hash = createHash('sha256');
  for (const file of files) hash.update(file).update(readFileSync(join(web, file)));
  return hash.digest('hex').slice(0, 10);
}

for (const [id, folders] of Object.entries(GAMES)) {
  const files = folders.flatMap(filesIn);
  const build = `build-${fingerprint(files)}`;
  const target = join(root, 'dist', id);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  for (const file of files) if (file !== join(id, 'index.html')) cpSync(join(web, file), join(target, build, file));
  const page = readFileSync(join(web, id, 'index.html'), 'utf8')
    .replaceAll('href="../', `href="${build}/`)
    .replaceAll('href="style.css"', `href="${build}/${id}/style.css"`)
    .replaceAll('src="main.js"', `src="${build}/${id}/main.js"`);
  writeFileSync(join(target, 'index.html'), page);
  console.log(`dist/${id}/${build}`);
}
