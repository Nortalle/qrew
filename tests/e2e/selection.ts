// The scenarios whose end-to-end test is marked written in the matrix; the
// list grows with each Step 6 slice (strategy, Placement and naming).
// scripts/check-traceability.mjs checks it against the matrix.
export const WRITTEN = [
  'SC-01',
  'SC-02',
  'SC-03',
  'SC-04',
  'SC-05',
  'SC-06',
  'SC-07',
  'SC-10',
  'SC-11',
  'SC-12',
  'SC-13',
  'SC-14',
  'SC-15',
  'SC-16',
  'SC-17',
  'SC-19',
  'SC-22',
  'SC-23',
  'SC-24',
  'SC-25',
  'SC-26',
  'SC-28',
  'SC-29',
  'SC-30',
  'SC-32',
  'SC-33',
  'SC-34',
  'SC-36',
  'SC-37',
];

// Of those, the scenarios that reach a desktop mockup state (strategy, End-to-end harness).
export const DESKTOP = ['SC-01', 'SC-06', 'SC-07', 'SC-17', 'SC-34', 'SC-36', 'SC-37'];
