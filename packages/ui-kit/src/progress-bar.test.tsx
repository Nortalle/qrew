import { afterEach, describe, expect, it } from 'vitest';
import { ProgressBar } from './progress-bar.tsx';
import { cleanUp, render } from './test-render.tsx';

const text = 'Code read. Linking…';

afterEach(cleanUp);

describe('ProgressBar', () => {
  it('is an indeterminate progress bar named by its label, showing its text (Doherty)', () => {
    const into = render(<ProgressBar label="Linking">{text}</ProgressBar>);
    const bar = into.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-label')).toBe('Linking');
    expect(bar?.hasAttribute('aria-valuenow')).toBe(false);
    expect(bar?.textContent).toBe(text);
  });
});
