// ADR-0019, K6: every file of the shell's build is in the offline cache's
// precache list, so that Qrew opens offline after one online visit.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const DIST = 'apps/shell/dist';

function files(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(folder, entry.name))
      : [relative(DIST, join(folder, entry.name))],
  );
}

const worker = readFileSync(join(DIST, 'sw.js'), 'utf8');
const precached = new Set([...worker.matchAll(/url:"([^"]+)"/g)].map(([, url]) => url));
// The worker and its Workbox runtime are kept by the browser with the worker itself.
const isWorker = (file) => file === 'sw.js' || /^workbox-[\w-]+\.js$/.test(file);
const missing = files(DIST).filter((file) => !isWorker(file) && !precached.has(file));

console.log(`Precached: ${precached.size} files`);
if (precached.size === 0 || missing.length > 0) {
  console.error(
    `Left out of the precache list:\n${missing.join('\n') || '(no precache list found in sw.js)'}`,
  );
  process.exit(1);
}
