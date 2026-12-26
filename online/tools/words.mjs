// Writes web/spelling/words.json from the family server's word lists and misspelling rules:
//   node tools/words.mjs [another dictionary...]
// Each entry is [word, grade, misspellings]. Real words are never used as misspellings, so give it every
// dictionary at hand: macOS's own leaves out plurals and verb endings.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { BUILT_IN } = require('../../games/spelling-invaders/wordLists.js');
const { WEEKLY } = require('../../games/spelling-invaders/weeklyWordLists.js');
const { buildVariantPool } = require('../../games/spelling-invaders/misspeller.js');

const MISSPELLINGS_PER_WORD = 10;
const RUDE = /f+u+[ck]+|phu[ck]|sh[iy1]t|d[iy]c?k+$|co[ck]+$|c?[ck]unt|bi+tch|n[iea]gg|fag|ti+t+s?$|^a[s5$z]+$|cum|p[ie]n[iu]s|se[xk]s?|slut|hoar|whor|rap(e|ist)|na[sz]i|p[iu]ss|puss|di+ldo|an[ua]l$|anus|jiz|damn|hell$|crap|poop|pr[iy]c?k|coon|^kik/;

const gradeOf = new Map();
const noteGrade = (word, grade) => gradeOf.set(word, Math.min(grade, gradeOf.get(word) ?? Infinity));
for (const { words } of BUILT_IN) for (const { word, level } of words) noteGrade(word, level);
for (const { grade, words } of WEEKLY) for (const word of words) noteGrade(word, grade);

const realWords = new Set([...gradeOf.keys()].map(word => word.toLowerCase()));
for (const dictionary of process.argv.slice(2)) {
  for (const line of readFileSync(dictionary, 'utf8').split('\n')) realWords.add(line.trim().toLowerCase());
}

const isUsable = variant => !realWords.has(variant.toLowerCase()) && !RUDE.test(variant.toLowerCase());

// Spreads the choice over the whole pool, because neighbouring variants come from the same rule.
const sample = pool => pool.filter((_, i) => Math.floor(i * MISSPELLINGS_PER_WORD / pool.length) !== Math.floor((i - 1) * MISSPELLINGS_PER_WORD / pool.length));

const entries = [...gradeOf]
  .sort(([a, gradeA], [b, gradeB]) => gradeA - gradeB || a.localeCompare(b))
  .map(([word, grade]) => [word, grade, sample(buildVariantPool(word, grade).filter(isUsable))]);
writeFileSync(new URL('../web/spelling/words.json', import.meta.url), `[\n${entries.map(entry => JSON.stringify(entry)).join(',\n')}\n]\n`);
console.log(`${entries.length} words, ${entries.filter(([, , variants]) => variants.length === 0).length} without misspellings`);
