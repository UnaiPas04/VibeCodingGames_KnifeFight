// Which version of the game this page is, to warn in a room when it is not the host's: pages opened
// before an update keep the old game until they are reloaded.

/**
 * Commits that changed the game so far and the last of them, like '142-7d6be4e'. Written when the
 * game is published (.github/workflows/pages.yml); empty in development.
 */
export const VERSION = '';

/** @param {string} version */
const parts = (version) => /^(\d+)-(\w+)$/.exec(version);

/** The commit of a version ('' if it has none). @param {string} version */
export const commitOf = (version) => parts(version)?.[2] ?? '';

/**
 * How a version compares to the host's: 'unlike' when they differ and there is no telling which is
 * newer (one is in development, or older than this check).
 * @param {string} mine
 * @param {string} host
 * @returns {'same' | 'older' | 'newer' | 'unlike'}
 */
export function compareVersions(mine, host) {
  if (mine === host) return 'same';
  const [a, b] = [mine, host].map((v) => Number(parts(v)?.[1]));
  return a < b ? 'older' : a > b ? 'newer' : 'unlike';
}

/**
 * Reload the page with the newest files. Browsers reuse the files they got a few minutes ago, even
 * when reloading, so every file of the game in use is asked for again first.
 * @param {string} url Where to go: this same page, maybe with another hash.
 */
export async function reloadFresh(url) {
  const files = performance.getEntriesByType('resource').map((e) => e.name).filter((name) => name.startsWith(location.origin));
  // One that fails (no connection) keeps its old copy: the room will warn again.
  await Promise.allSettled([location.href.split('#')[0], ...new Set(files)].map((file) => fetch(file, { cache: 'reload' })));
  history.replaceState(null, '', url);
  location.reload();
}
