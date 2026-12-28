import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScreenLayout } from './screen-layout.tsx';
import { cleanUp, render } from './test-render.tsx';

const [site, language, content, action] = ['Qrew', 'Language', 'Content', 'Create a session'];

afterEach(cleanUp);

describe('ScreenLayout', () => {
  it('names its mockup state and puts the start and end controls in the header, the content and actions in main', () => {
    const into = render(
      <ScreenLayout
        screen="sc-32-home"
        start={<span>{site}</span>}
        end={<button type="button">{language}</button>}
        actions={<button type="button">{action}</button>}
      >
        <p>{content}</p>
      </ScreenLayout>,
    );
    expect(into.querySelector('[data-screen]')?.getAttribute('data-screen')).toBe('sc-32-home');
    const header = into.querySelector('header');
    expect(header?.textContent).toBe(`${site}${language}`);
    expect(header?.lastElementChild?.lastElementChild?.textContent).toBe(language);
    expect(into.querySelector('main')?.textContent).toBe(`${content}${action}`);
  });

  it('scrolls an action that gets the focus fully into view', () => {
    const into = render(
      <ScreenLayout
        screen="sc-15-network-failure"
        actions={<button type="button">{action}</button>}
      >
        <p>{content}</p>
      </ScreenLayout>,
    );
    const button = into.querySelector('main button');
    if (!(button instanceof HTMLButtonElement)) throw new Error('No action');
    const scroll = vi.spyOn(button, 'scrollIntoView');
    button.focus();
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
  });
});
