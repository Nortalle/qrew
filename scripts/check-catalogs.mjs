// K9, ADR-0017: every message of a project's English catalog has a French
// translation, and no catalog holds a message that English lacks.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const projects = ['apps', 'packages']
  .flatMap((folder) => readdirSync(folder).map((name) => join(folder, name)))
  .filter((project) => existsSync(join(project, 'project.inlang', 'settings.json')));

function messages(project, locale) {
  const catalog = JSON.parse(readFileSync(join(project, 'messages', `${locale}.json`), 'utf8'));
  delete catalog.$schema;
  return catalog;
}

/**
 * A message is a non-empty text, or a list of variants (plurals, inlang
 * message format) whose every text is non-empty.
 */
function isTranslated(message) {
  if (typeof message === 'string') return message.trim() !== '';
  return (
    Array.isArray(message) &&
    message.length > 0 &&
    message.every((variant) => {
      const texts = Object.values(variant?.match ?? {});
      return (
        texts.length > 0 && texts.every((text) => typeof text === 'string' && text.trim() !== '')
      );
    })
  );
}

const problems = [];
for (const project of projects) {
  const settings = JSON.parse(
    readFileSync(join(project, 'project.inlang', 'settings.json'), 'utf8'),
  );
  const base = messages(project, settings.baseLocale);
  for (const locale of settings.locales.filter((other) => other !== settings.baseLocale)) {
    const translated = messages(project, locale);
    for (const key of Object.keys(base)) {
      if (!isTranslated(translated[key]))
        problems.push(`${project}: "${key}" has no ${locale} translation`);
    }
    for (const key of Object.keys(translated)) {
      if (!(key in base))
        problems.push(`${project}: "${key}" is in ${locale} but not in ${settings.baseLocale}`);
    }
  }
}

console.log(`Catalogs checked: ${projects.join(', ')}`);
if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
