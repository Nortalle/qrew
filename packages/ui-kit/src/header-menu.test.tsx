import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { HeaderMenu, HeaderMenuItem } from './header-menu.tsx';
import { cleanUp, render } from './test-render.tsx';

const item = 'Invite someone';

afterEach(cleanUp);

describe('HeaderMenu', () => {
  it('opens with the keyboard on its first item, and acts on the item chosen', async () => {
    const invite = vi.fn<() => void>();
    const into = render(
      <HeaderMenu label="Session">
        <HeaderMenuItem onAction={invite}>{item}</HeaderMenuItem>
      </HeaderMenu>,
    );
    const trigger = into.querySelector('button');
    expect(trigger?.textContent).toBe('Session');
    expect(trigger?.getAttribute('aria-haspopup')).toBe('true');
    trigger?.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement?.textContent).toBe(item);
    expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
    await userEvent.keyboard('{Enter}');
    expect(invite).toHaveBeenCalledTimes(1);
  });
});
