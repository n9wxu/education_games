// tools/dist.mjs puts each build in its own folder, and index.html names the current one.
const buildIn = text => text.match(/build-[0-9a-f]+/)?.[0];
const runningBuild = buildIn(import.meta.url);

// Players on different builds can't see each other's games, so nobody should linger on an old one.
export async function reloadIfOutdated(isStillSafe) {
  if (!runningBuild) return;
  const page = await fetch(location.pathname, { cache: 'no-store' }).then(reply => reply.text(), () => '');
  const currentBuild = buildIn(page);
  if (!currentBuild || currentBuild === runningBuild || alreadyTried(currentBuild) || !isStillSafe()) return;
  sessionStorage.setItem('updated-to', currentBuild);
  location.reload();
}

const alreadyTried = build => sessionStorage.getItem('updated-to') === build;
