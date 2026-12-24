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

const AUDIO = join(root, '../shared/audio');
const LIBOPENMPT = join(AUDIO, 'libopenmpt-0.8.7+release');
const MUSIC = {
  ...Object.fromEntries(['2nd_pm.s3m', 'aryx.s3m', 'deadlock.xm', 'external.xm', 'hymn_to_aurora.mod', 'pod.s3m', 'space_debris.mod']
    .map(file => [file, join(AUDIO, file)])),
  'yuki_satellites.xm': join(AUDIO, 'radix_-_yuki_satellites'),
  'player/libopenmpt.js': join(LIBOPENMPT, 'bin/wasm/libopenmpt.js'),
  'player/libopenmpt.wasm': join(LIBOPENMPT, 'bin/wasm/libopenmpt.wasm'),
  'player/license.txt': join(LIBOPENMPT, 'license.txt'),
  ...Object.fromEntries(readdirSync(join(LIBOPENMPT, 'licenses')).map(file => [`player/licenses/${file}`, join(LIBOPENMPT, 'licenses', file)])),
};

const filesIn = folder => readdirSync(join(web, folder), { recursive: true })
  .map(file => join(folder, file)).filter(file => statSync(join(web, file)).isFile() && !file.endsWith('.DS_Store')).sort()
  .map(file => ({ file, from: join(web, file) }));
const musicFiles = Object.entries(MUSIC).map(([file, from]) => ({ file: join('music', file), from }));

function fingerprint(files) {
  const hash = createHash('sha256');
  for (const { file, from } of files) hash.update(file).update(readFileSync(from));
  return hash.digest('hex').slice(0, 10);
}

for (const [id, folders] of Object.entries(GAMES)) {
  const files = [...folders.flatMap(filesIn), ...(folders.includes('spelling') ? musicFiles : [])];
  const build = `build-${fingerprint(files)}`;
  const target = join(root, 'dist', id);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  for (const { file, from } of files) if (file !== join(id, 'index.html')) cpSync(from, join(target, build, file));
  const page = readFileSync(join(web, id, 'index.html'), 'utf8')
    .replaceAll('href="../', `href="${build}/`)
    .replaceAll('href="style.css"', `href="${build}/${id}/style.css"`)
    .replaceAll('src="main.js"', `src="${build}/${id}/main.js"`);
  writeFileSync(join(target, 'index.html'), page);
  console.log(`dist/${id}/${build}`);
}
