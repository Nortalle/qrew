// DR-14, ADR-0012: the shell's build keeps React Aria's strings for English
// and French only (@react-aria/optimize-locales-plugin). The check reads
// React Aria's own string of the Select placeholder in each of its locales:
// the kept ones must be in the bundle, every other one must not.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const KEPT = ['en-US', 'fr-FR'];
const INTL = 'node_modules/react-aria-components/dist/private/intl';
const ASSETS = 'apps/shell/dist/assets';

const bundle = readdirSync(ASSETS)
  .filter((file) => file.endsWith('.js'))
  .map((file) => readFileSync(join(ASSETS, file), 'utf8'))
  .join('\n');

const strings = new Map();
for (const file of readdirSync(INTL).filter((name) => name.endsWith('.mjs'))) {
  const { default: messages } = await import(pathToFileURL(join(INTL, file)).href);
  strings.set(file.replace(/\.mjs$/u, ''), messages.selectPlaceholder);
}

const kept = KEPT.map((locale) => strings.get(locale));
const inBundle = (text) =>
  bundle.includes(text) || bundle.includes(JSON.stringify(text).slice(1, -1));
const missing = KEPT.filter((locale) => !inBundle(strings.get(locale)));
const shipped = [...strings]
  .filter(([locale, text]) => !KEPT.includes(locale) && !kept.includes(text) && inBundle(text))
  .map(([locale]) => locale);

console.log(`React Aria locales checked: ${strings.size}; kept: ${KEPT.join(', ')}`);
if (strings.size <= KEPT.length || missing.length > 0 || shipped.length > 0) {
  if (missing.length > 0) console.error(`Missing from the bundle: ${missing.join(', ')}`);
  if (shipped.length > 0) console.error(`Shipped although not kept: ${shipped.join(', ')}`);
  if (strings.size <= KEPT.length) console.error(`No React Aria locale found in ${INTL}`);
  process.exit(1);
}
