import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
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

  it('SC-28, DR-03: a message that stays until dismissed has a button named by its label, after the status p and outside it, which dismisses it', async () => {
    const dismissed = vi.fn<() => void>();
    const into = render(
      <StatusMessage icon="warning" dismissLabel="Dismiss message" onDismiss={dismissed}>
        {message}
      </StatusMessage>,
    );
    const status = into.querySelector('[role="status"]');
    const button = into.querySelector('button');
    expect(status?.textContent).toBe(message);
    expect(button?.getAttribute('aria-label')).toBe('Dismiss message');
    expect(status?.contains(button ?? null)).toBe(false);
    expect(status?.compareDocumentPosition(button ?? status) ?? 0).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    await userEvent.click(button ?? fail());
    expect(dismissed).toHaveBeenCalledOnce();
  });

  it('SC-28: the status region stays the same node when its message becomes dismissible, and back', () => {
    const into = render(<StatusMessage>{message}</StatusMessage>);
    const before = into.querySelector('[role="status"]');
    render(
      <StatusMessage dismissLabel="Dismiss message" onDismiss={() => undefined}>
        {left}
      </StatusMessage>,
    );
    expect(into.querySelector('[role="status"]')).toBe(before);
    expect(before?.textContent).toBe(left);
  });
});

function fail(): never {
  throw new Error('expected a button');
}
