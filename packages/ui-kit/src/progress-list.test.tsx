import { afterEach, describe, expect, it } from 'vitest';
import { ProgressList } from './progress-list.tsx';
import { cleanUp, render } from './test-render.tsx';

afterEach(cleanUp);

describe('ProgressList', () => {
  it('gives the step in words, and fills one bar per step done, which assistive technologies skip', () => {
    const into = render(<ProgressList label="Step 1 of 2: show the code" step={1} steps={2} />);
    expect(into.querySelector('p')?.textContent).toBe('Step 1 of 2: show the code');
    const bars = into.querySelector('[aria-hidden="true"]');
    expect(Array.from(bars?.children ?? [], (bar) => bar.getAttribute('data-done'))).toEqual([
      'true',
      'false',
    ]);
  });
});
