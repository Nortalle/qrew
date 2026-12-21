import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Switch } from './switch.tsx';
import { cleanUp, render } from './test-render.tsx';

afterEach(cleanUp);

describe('Switch', () => {
  it('is a switch named by its label, whose state in words assistive technologies skip', () => {
    const into = render(<Switch label="Sound and vibration" stateText="On" isSelected />);
    const input = into.querySelector('input');
    expect(input?.getAttribute('role')).toBe('switch');
    expect(input?.checked).toBe(true);
    // The label's own text names the switch; the state in words is hidden from it.
    const parts = Array.from(
      into.querySelector('label')?.children ?? [],
      (part) => part.textContent,
    );
    expect(parts).toContain('Sound and vibration');
    expect(into.querySelector('[aria-hidden="true"]')?.textContent).toBe('On');
  });

  it('applies a change at once, with the keyboard', async () => {
    const change = vi.fn<(on: boolean) => void>();
    const into = render(
      <Switch label="Sound and vibration" stateText="On" isSelected onChange={change} />,
    );
    into.querySelector('input')?.focus();
    await userEvent.keyboard(' ');
    expect(change).toHaveBeenCalledWith(false);
  });
});
