const entries = await loadEntries();

// Node's fetch can't read files, and the tests run this module there.
async function loadEntries() {
  const url = new URL('./words.json', import.meta.url);
  if (url.protocol !== 'file:') return (await fetch(url)).json();
  const { readFile } = await import('node:fs/promises');
  return JSON.parse(await readFile(url, 'utf8'));
}

export const WORDS = entries.map(([word, grade, misspellings]) => ({ word, grade, misspellings }));
const byWord = new Map(WORDS.map(entry => [entry.word, entry]));
export const lookUp = word => byWord.get(word);
export const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8];
