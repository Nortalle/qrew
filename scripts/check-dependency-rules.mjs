// ADR-0024: the dependency rules catch three samples, each written for the
// run and removed after it: React in packages/core, the domain importing the
// session logic, and a package that the importing workspace does not declare.
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';

const SAMPLES = [
  {
    file: 'packages/core/src/__dependency-sample__.ts',
    code: "import 'react';\n",
    rule: 'core-not-react',
  },
  {
    file: 'packages/core/src/domain/__dependency-sample__.ts',
    code: "import '../session/session-logic.ts';\n",
    rule: 'domain-imports-nothing',
  },
  {
    file: 'packages/sdk/src/__dependency-sample__.ts',
    code: "import 'workbox-window';\n",
    rule: 'no-non-package-json',
  },
];

function violations(file) {
  let report;
  try {
    report = execFileSync(
      'npx',
      ['depcruise', file, '--config', '.dependency-cruiser.cjs', '--output-type', 'json'],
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
