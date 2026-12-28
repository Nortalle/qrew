/**
 * The dependency direction of CLAUDE.md and the "Never depends on" column of
 * the design's components table (DR-13, ADRs 0021 and 0024).
 * @type {import('dependency-cruiser').IConfiguration}
 */

const REACT =
  '^node_modules/(react|react-dom|react-aria-components|react-aria|@react-aria|@react-stately)/';
const TEST = '\\.(test|spec)\\.tsx?$';

/** A rule that forbids the files under `from` to import the files under `to`. */
function never(name, comment, from, to) {
  return { name, comment, severity: 'error', from, to };
}

module.exports = {
  forbidden: [
    never(
      'domain-imports-nothing',
      'The domain depends on nothing (DR-13); its tests may use the test runner.',
      { path: '^packages/core/src/domain/', pathNot: TEST },
      { pathNot: '^packages/core/src/domain/' },
    ),
    never(
      'protocol-not-session-ports-react',
      'The protocol never depends on the session logic, the ports or React.',
      { path: '^packages/core/src/protocol/' },
      { path: ['^packages/core/src/(session|ports)/', REACT] },
    ),
    never(
      'ports-import-nothing',
      'The ports depend on nothing.',
      { path: '^packages/core/src/ports/' },
      { pathNot: '^packages/core/src/ports/' },
    ),
    never(
      'core-not-react',
      'packages/core never imports React (DR-13).',
      { path: '^packages/core/' },
      { path: REACT },
    ),
    never(
      'core-only-sdk-logic',
      'packages/core imports only the logic part of the app contract (DR-13).',
      { path: '^packages/core/' },
      { path: '^packages/sdk/src/view' },
    ),
    never(
      'packages-not-apps',
      'No file under packages/, tests included, imports an app or the shell (ADR-0029).',
      { path: '^packages/' },
      { path: '^apps/' },
    ),
    never(
      'sdk-not-core',
      'The app contract never depends on the session logic or the domain.',
      { path: '^packages/sdk/' },
      { path: '^packages/core/' },
    ),
    never(
      'sdk-logic-not-react',
      'The logic part of the app contract has no React (DR-13).',
      { path: '^packages/sdk/src/index' },
      { path: REACT },
    ),
    never(
      'ui-kit-not-core',
      'The UI components never depend on the session logic.',
      { path: '^packages/ui-kit/' },
      { path: '^packages/core/' },
    ),
    never(
      'screens-not-domain-protocol-ports-adapters',
      'The screens never depend on the domain, the protocol, the ports or the adapters.',
      { path: '^apps/shell/src/screens/' },
      { path: ['^packages/core/src/(domain|protocol|ports)/', '^apps/shell/src/adapters/'] },
    ),
    never(
      'shell-parts-not-session',
      'The localization and the app registry never depend on the session logic.',
      { path: ['^apps/shell/src/i18n/', '^apps/shell/src/apps\\.ts$'] },
      { path: '^packages/core/' },
    ),
    never(
      'adapters-not-screens-session',
      'The browser adapters never depend on the screens or the session logic.',
      { path: '^apps/shell/src/adapters/' },
      { path: ['^apps/shell/src/screens/', '^packages/core/src/session/'] },
    ),
    never(
      'react-only-in-ui',
      "React only in the UI components, the screens, Localization's I18nProvider, the apps' views and the composition roots (DR-13).",
      {
        path: '^(packages|apps)/',
        pathNot: [
          '^packages/ui-kit/',
          '^packages/sdk/src/view',
          '^apps/shell/src/screens/',
          // Localization gives React Aria its locale with the catalogs' language (DR-14).
          '^apps/shell/src/i18n/localization(\\.test)?\\.tsx$',
          '^apps/shell/src/main\\.tsx$',
          '^apps/[^/]+/src/view',
        ],
      },
      // React Aria's locales plugin is a build step, not React at run time (DR-14).
      { path: REACT, pathNot: '^node_modules/@react-aria/optimize-locales-plugin/' },
    ),
    never(
      'offline-cache-alone',
      'The offline cache never depends on the rest of the code.',
      { path: '^apps/shell/src/service-worker/' },
      { path: '^(packages|apps)/', pathNot: '^apps/shell/src/service-worker/' },
    ),
    never(
      'apps-not-core-shell',
      'An app never depends on packages/core or the shell; only the app contract and the UI kit.',
      { path: '^apps/', pathNot: '^apps/shell/' },
      { path: ['^packages/core/', '^apps/shell/'] },
    ),
    {
      name: 'no-non-package-json',
      comment:
        "Every imported package is declared in the importing workspace's package.json (ADR-0003, ADR-0030).",
      severity: 'error',
      from: {},
      to: { dependencyTypes: ['npm-no-pkg', 'npm-unknown'] },
    },
    {
      name: 'not-to-unresolvable',
      comment:
        "Every import resolves, except the virtual modules of the Vite plugins and Vite's ?url imports of a file's URL.",
      severity: 'error',
      from: {},
      to: { couldNotResolve: true, pathNot: ['^virtual:', '\\?url$'] },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // Built and generated files of the workspaces, not those of node_modules,
    // and the samples of scripts/check-dependency-rules.mjs, which passes its
    // own exclude so that it still checks them.
    exclude: {
      path: [
        '^(apps|packages|tests/e2e)/[^/]+/dist/',
        '/src/paraglide/',
        '\\.features-gen/',
        '__dependency-sample-',
      ],
    },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['module', 'main', 'types', 'typings'],
    },
  },
};
