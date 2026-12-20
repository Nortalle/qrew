import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Select, SelectItem } from './select.tsx';
import { cleanUp, render } from './test-render.tsx';

const ITEMS = [
  { id: 'en', name: 'English' },
  { id: 'fr', name: 'French' },
] as const;

let chosen: unknown[] = [];

function show(): void {
  render(
    <Select label="Language:" items={ITEMS} defaultValue="en" onChange={(key) => chosen.push(key)}>
      {(item) => <SelectItem textValue={item.name}>{item.name}</SelectItem>}
    </Select>,
  );
}

const trigger = () => document.querySelector<HTMLButtonElement>('button[aria-haspopup="listbox"]');
const listbox = () => document.querySelector('[role="listbox"]');
/** The visible label, which names the trigger (not the hidden native select's). */
const label = () =>
  document.getElementById(trigger()?.getAttribute('aria-labelledby')?.split(' ')[1] ?? '');
const until = async (condition: () => boolean) => {
  await expect.poll(condition, { timeout: 2000 }).toBe(true);
};

afterEach(() => {
  cleanUp();
  chosen = [];
});

describe('Select', () => {
  it('shows its label and value in one box, and names its trigger with its visible text (WCAG 2.5.3)', () => {
    show();
    const button = trigger();
    expect(button?.textContent).toBe('English');
    const name = (button?.getAttribute('aria-labelledby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent)
      .join(' ');
    expect(name).toBe('English Language:');
    expect(label()?.textContent).toBe('Language:');
    expect(label()?.parentElement).toBe(button?.parentElement);
  });

  it('opens with the keyboard, moves through its options and gives the chosen one, the focus back on its trigger', async () => {
    show();
    trigger()?.focus();
    await userEvent.keyboard('{Enter}');
    await until(() => listbox() !== null);
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{Enter}');
    await until(() => chosen.length === 1);
    expect(chosen).toEqual(['fr']);
    await until(() => document.activeElement === trigger());
    expect(trigger()?.textContent).toBe('French');
  });

  it('marks the chosen option for assistive technologies and with a check, not with colour alone (WCAG 1.4.1)', async () => {
    show();
    trigger()?.focus();
    await userEvent.keyboard('{Enter}');
    await until(() => listbox() !== null);
    const english = document.querySelector('[role="option"][aria-selected="true"]');
    expect(english?.textContent).toBe('English');
    expect(english?.querySelector('svg')?.classList.contains('invisible')).toBe(false);
    const french = document.querySelector('[role="option"][aria-selected="false"]');
    expect(french?.querySelector('svg')?.classList.contains('invisible')).toBe(true);
  });

  it('opens its list from a press on its label, as from a press on its value', async () => {
    show();
    const visible = label();
    if (visible === null) throw new Error('expected a label');
    await userEvent.click(visible);
    await until(() => listbox() !== null);
    expect(listbox()?.getAttribute('aria-labelledby')).toContain(visible.id);
  });
});
