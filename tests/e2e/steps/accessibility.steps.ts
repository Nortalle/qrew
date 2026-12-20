import { AfterStep } from './fixtures.ts';
import { checkChangedFrames } from './screen-checks.ts';

/** After each step, every frame whose screen or status changed is checked (strategy, End-to-end harness). */
AfterStep(async ({ page, harness }) => {
  await checkChangedFrames(page, harness);
});
