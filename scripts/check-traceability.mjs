// ADR-0027 and the strategy's "Placement and naming": the traceability matrix
// and the tests agree. A matrix's tables name each row's test files; the
// titles and notes in the sections under them are not read.
// - A row marked written whose test cell names a test file has a test that
//   cites its ID: a test title `<ID>: ...` (several IDs: `K6, ADR-0019: ...`),
//   or, for a feature file, the scenario's tag selected for the end-to-end run.
// - Every ID that a test title cites is a row of a matrix.
// - Reported, not failed: each test file whose titles cite an ID that the
//   ID's rows do not name in their test cell (by path, or by base name for
//   a file written without its folder).
// - The end-to-end selection holds exactly the written rows that name a
//   feature file, and the desktop selection is part of it.
// - Each row whose first cell links to a section has that section, a
//   `### <link text>` heading; each section has a row; a section names the
//   same test files as its row's cell.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DESKTOP, WRITTEN } from '../tests/e2e/selection.ts';

const ID = String.raw`[A-Z]+(?:-[A-Z]+)*-?\d+`;
const MATRICES = ['docs/platform/05-testing/traceability.md', ...appMatrices()];
const TEST_FILE = /`[^`]*\.(?:test|spec)\.tsx?`|`[^`]*\.feature`/;
const FEATURE_FILE = /`[^`]*\.feature`/;
const SKIPPED_FOLDERS = new Set(['node_modules', 'dist', '.features-gen', 'paraglide', 'coverage']);

function appMatrices() {
  const apps = 'docs/apps';
  if (!existsSync(apps)) return [];
  return readdirSync(apps)
    .map((app) => join(apps, app, '05-testing', 'traceability.md'))
    .filter((matrix) => existsSync(matrix));
}

/** The rows of every table of a matrix whose first cell starts with an ID, or links to it. */
function rows(matrix) {
  const lines = readFileSync(matrix, 'utf8').split('\n');
  const found = [];
  let header;
  lines.forEach((line, at) => {
    if (!line.startsWith('|')) {
      header = undefined;
      return;
    }
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (lines[at + 1]?.startsWith('| ---')) {
      header = cells;
      return;
    }
    const first = (cells[0] ?? '').replace(/^\[([^\]]*)\]\([^)]*\)/, '$1');
    const id = new RegExp(`^(${ID})\\b`).exec(first)?.[1];
    if (header === undefined || id === undefined) return;
    const column = (...names) => cells[header.findIndex((name) => names.includes(name))] ?? '';
    found.push({ id, matrix, tests: column('Tests', 'Test'), status: column('Status') });
  });
  return found;
}

/** A heading's anchor, as the Markdown renderer makes it. */
function anchor(heading) {
  return heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s/g, '-');
}

/** The set of backticked test files in a text. */
function testFiles(text) {
  return new Set(text.match(/`[^`]*\.(?:test|spec|contract)\.tsx?`|`[^`]*\.feature`/g) ?? []);
}

/** Problems between a matrix's linked rows and the sections under its tables. */
function sectionProblems(matrix) {
  const lines = readFileSync(matrix, 'utf8').split('\n');
  const problems = [];
  const sections = new Map();
  let open;
  for (const line of lines) {
    if (line.startsWith('#')) {
      open = line.startsWith('### ') ? line.slice(4).trim() : undefined;
      if (open === undefined) continue;
      if (sections.has(open)) problems.push(`${matrix}: the section ${open} appears twice`);
      sections.set(open, '');
    } else if (open !== undefined) {
      sections.set(open, `${sections.get(open)}${line}\n`);
    }
  }
  const linked = new Set();
  let header;
  lines.forEach((line, at) => {
    if (!line.startsWith('|')) {
      header = undefined;
      return;
    }
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (lines[at + 1]?.startsWith('| ---')) {
      header = cells;
      return;
    }
    const link = /^\[([^\]]+)\]\(#([^)]+)\)/.exec(cells[0] ?? '');
    if (header === undefined || link === null) return;
    const [, text, target] = link;
    linked.add(text);
    if (!sections.has(text) || anchor(text) !== target) {
      problems.push(
        `${matrix}: the row ${text} links to #${target}, which no section "### ${text}" has`,
      );
      return;
    }
    const tests = cells[header.findIndex((name) => name === 'Tests' || name === 'Test')] ?? '';
    const inRow = testFiles(tests);
    const inSection = testFiles(sections.get(text));
    if (inRow.size !== inSection.size || [...inRow].some((file) => !inSection.has(file))) {
      problems.push(`${matrix}: the section ${text} does not name the same test files as its row`);
    }
  });
  for (const heading of sections.keys()) {
    if (!linked.has(heading)) problems.push(`${matrix}: the section ${heading} has no row`);
  }
  return problems;
}

/** Whether a test cell names a file, by its path or, written without a folder, by its base name. */
function cellNames(tests, file) {
  return [...tests.matchAll(/`([^`]+)`/g)].some(
    ([, path]) => path === file || (!path.includes('/') && path === basename(file)),
  );
}

function files(folder, keep) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (SKIPPED_FOLDERS.has(entry.name)) return [];
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return files(path, keep);
    return keep(entry.name) ? [path] : [];
  });
}

/** The IDs that each test title cites, from `describe`, `it` and `test` calls. */
function titleCitations() {
  const tests = ['apps', 'packages', 'tests'].flatMap((folder) =>
    files(folder, (name) => /\.(?:test|spec|contract)\.tsx?$/.test(name)),
  );
  const title = new RegExp(
    String.raw`\b(?:describe|it|test)(?:\.\w+(?:\([^)]*\))?)*\(\s*(['"\`])((?:${ID})(?:, ${ID})*): `,
    'g',
  );
  return tests.flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(title)].flatMap(([, , ids]) =>
      ids.split(', ').map((id) => ({ id, file })),
    ),
  );
}

/** The scenario tags of the feature files. */
function featureTags() {
  const features = files('features', (name) => name.endsWith('.feature'));
  const tag = new RegExp(String.raw`@(${ID})\b`, 'g');
  return new Set(
    features.flatMap((file) => [...readFileSync(file, 'utf8').matchAll(tag)].map(([, id]) => id)),
  );
}

const all = MATRICES.flatMap(rows);
const ids = new Set(all.map(({ id }) => id));
const cited = titleCitations();
const citedIds = new Set(cited.map(({ id }) => id));
const tags = featureTags();
const selected = new Set(WRITTEN);
const problems = MATRICES.flatMap(sectionProblems);

for (const { id, matrix, tests, status } of all) {
  if (status !== 'written' || !TEST_FILE.test(tests)) continue;
  const byFeature = FEATURE_FILE.test(tests) && selected.has(id) && tags.has(id);
  if (!citedIds.has(id) && !byFeature) {
    problems.push(`${matrix}: ${id} is written, but no test cites it`);
  }
  if (FEATURE_FILE.test(tests) && !selected.has(id)) {
    problems.push(
      `${matrix}: ${id} is written with a feature file, but the end-to-end run does not select it`,
    );
  }
}
for (const { id, file } of cited) {
  if (!ids.has(id)) problems.push(`${file}: a test cites ${id}, which no matrix row has`);
}
const unnamed = [
  ...new Set(
    cited
      .filter(
        ({ id, file }) =>
          all.some((row) => row.id === id) &&
          !all.some((row) => row.id === id && cellNames(row.tests, file)),
      )
      .map(({ id, file }) => `${id}: ${file}`),
  ),
];
for (const id of WRITTEN) {
  const row = all.find((candidate) => candidate.id === id && FEATURE_FILE.test(candidate.tests));
  if (row?.status !== 'written')
    problems.push(`tests/e2e/selection.ts: ${id} is selected, but its row is not written`);
  if (!tags.has(id))
    problems.push(`tests/e2e/selection.ts: ${id} is selected, but no feature file tags it`);
}
for (const id of DESKTOP) {
  if (!selected.has(id))
    problems.push(`tests/e2e/selection.ts: ${id} is a desktop scenario, but not selected`);
}

console.log(
  `Matrix rows: ${ids.size}; written: ${all.filter(({ status }) => status === 'written').length}; IDs cited by test titles: ${citedIds.size}`,
);
if (unnamed.length > 0) {
  console.log(
    `Test files citing an ID whose row does not name them (reported, not failed): ${unnamed.length}\n${unnamed.join('\n')}`,
  );
}
if (problems.length > 0) {
  console.error([...new Set(problems)].join('\n'));
  process.exit(1);
}
