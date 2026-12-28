// ADR-0024: the dependency rules catch three samples, each written for the
// run and removed after it: React in packages/core, the domain importing the
// session logic, and a package that the importing workspace does not declare.
// The rules match paths, so each sample sits in the working tree, under a
// name of its own run (a random tag, as two containers may share a process
// id): two runs never remove each other's sample. The tree-wide checks leave
// the samples out (the exclude of .dependency-cruiser.cjs, the packages'
// tsconfig.json), so a run beside them, or a sample that a killed run left,
// does not fail them; this script passes the configuration's other excludes
// only, so that depcruise still reads its sample.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { rmSync, writeFileSync } from 'node:fs';

const RUN = randomBytes(4).toString('hex');
const EXCLUDE = createRequire(import.meta.url)('../.dependency-cruiser.cjs')
  .options.exclude.path.filter((path) => !path.includes('__dependency-sample-'))
  .join('|');

const SAMPLES = [
  {
    file: `packages/core/src/__dependency-sample-${RUN}__.ts`,
    code: "import 'react';\n",
    rule: 'core-not-react',
  },
  {
    file: `packages/core/src/domain/__dependency-sample-${RUN}__.ts`,
    code: "import '../session/session-logic.ts';\n",
    rule: 'domain-imports-nothing',
  },
  {
    file: `packages/sdk/src/__dependency-sample-${RUN}__.ts`,
    code: "import 'workbox-window';\n",
    rule: 'no-non-package-json',
  },
];

function violations(file) {
  let report;
  try {
    report = execFileSync(
      'npx',
      [
        'depcruise',
        file,
        '--config',
        '.dependency-cruiser.cjs',
        '--exclude',
        EXCLUDE,
        '--output-type',
        'json',
      ],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
  } catch (error) {
    // Should depcruise exit with an error on a violation, its report is still on stdout.
    report = error.stdout;
  }
  return JSON.parse(report).summary.violations;
}

let failed = false;
for (const { file, code, rule } of SAMPLES) {
  writeFileSync(file, code);
  try {
    const found = violations(file).filter(({ from }) => from === file);
    const caught = found.some(({ rule: { name } }) => name === rule);
    console.log(`${caught ? 'caught' : 'MISSED'}: ${rule} in ${file}`);
    failed ||= !caught;
  } finally {
    rmSync(file, { force: true });
  }
}
if (failed) {
  console.error('A dependency rule let its sample through (ADR-0024).');
  process.exit(1);
}
