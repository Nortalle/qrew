import { afterEach, describe, expect, it } from 'vitest';
import { StatusMessage } from './status-message.tsx';
import { cleanUp, render } from './test-render.tsx';

const message = '1 more participant needed';
const left = 'Ben left';

afterEach(cleanUp);

describe('StatusMessage', () => {
  it('I-14: stays in the page empty, as a status region, so that its first message is announced', () => {
    const into = render(<StatusMessage />);
    const status = into.querySelector('[role="status"]');
    expect(status).not.toBeNull();
    expect(status?.textContent).toBe('');
  });

  it('shows its text with an info icon that assistive technologies skip (mockups, Status messages)', () => {
    const into = render(<StatusMessage>{message}</StatusMessage>);
    const status = into.querySelector('[role="status"]');
    expect(status?.textContent).toBe(message);
    expect(status?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows another icon when asked, still skipped by assistive technologies', () => {
    const into = render(<StatusMessage icon="warning">{message}</StatusMessage>);
    const icon = into.querySelector('[role="status"] svg');
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
    expect(icon?.querySelector('path')?.getAttribute('d')).toMatch(/^M10 2\.5/u);
  });

  it('SC-29: shows a broken-link icon for a participant who left, skipped by assistive technologies', () => {
    const into = render(<StatusMessage icon="brokenLink">{left}</StatusMessage>);
    const icon = into.querySelector('[role="status"] svg');
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
    expect(icon?.querySelectorAll('rect')).toHaveLength(2);
  });
});
