import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { TRACKS } from '../web/spelling/tracks.js';

test('a build holds exactly the credited tracks', () => {
  const online = fileURLToPath(new URL('..', import.meta.url));
  execFileSync(process.execPath, ['tools/dist.mjs'], { cwd: online });
  const game = `${online}/dist/spelling-invaders`;
  const [build] = readdirSync(game).filter(name => name.startsWith('build-'));
  const shipped = readdirSync(`${game}/${build}/music`).filter(name => name !== 'player');
  assert.deepEqual(shipped.sort(), TRACKS.map(({ file }) => file).sort());
});
