import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Disclosure } from './disclosure.tsx';
import { cleanUp, render } from './test-render.tsx';

const content = 'Ana (you)';

function show(summary?: string): HTMLButtonElement {
  const into = render(
    <Disclosure title="Participants (1)" summary={summary}>
      <p>{content}</p>
    </Disclosure>,
  );
  const trigger = into.querySelector<HTMLButtonElement>('h2 > button');
  if (trigger === null) throw new Error('expected the trigger in a level 2 heading');
  return trigger;
}

afterEach(cleanUp);

describe('Disclosure', () => {
  it('puts its trigger in a heading, and its summary, always visible, in the trigger (mockups, Session screens)', () => {
    const trigger = show('you');
    expect(trigger.textContent).toBe('Participants (1)you');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('leaves the summary out when it has none', () => {
    expect(show().textContent).toBe('Participants (1)');
  });

  it('opens and closes with the keyboard', async () => {
    const trigger = show('you');
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true');
    await userEvent.keyboard(' ');
    await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('false');
  });
});
