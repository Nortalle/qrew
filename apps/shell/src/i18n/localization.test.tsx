import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ProgressBar, useLocale } from 'react-aria-components';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { apps } from '../apps.ts';
import { getLocale } from '../paraglide/runtime.js';
import { m } from './index.ts';
import { Localization } from './localization.tsx';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

/** What a screen sees: a catalog message, React Aria's locale, and a value React Aria formats. */
function Probe() {
  const { locale } = useLocale();
  return (
    <>
      <p id="message">{m.home_create_session()}</p>
      <p id="locale">{locale}</p>
      <ProgressBar id="progress" value={50} aria-label="progress" />
    </>
  );
}

let root: Root | undefined;
const container = () => document.body.appendChild(document.createElement('div'));
const text = (id: string) => document.getElementById(id)?.textContent;

function show(language: 'en' | 'fr', into: HTMLElement, screen: ReactNode = <Probe />): void {
  act(() => {
    root ??= createRoot(into);
    root.render(<Localization language={language}>{screen}</Localization>);
  });
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
});

describe('Localization', () => {
  it("DR-14: sets the catalogs, React Aria and the page's lang to one language, without a reload", () => {
    const into = container();
    show('fr', into);
    expect(getLocale()).toBe('fr');
    expect(text('message')).toBe('Créer une session');
    expect(text('locale')).toBe('fr-FR');
    expect(document.getElementById('progress')?.getAttribute('aria-valuetext')).toMatch(/^50\s%$/u);
    expect(document.documentElement.lang).toBe('fr');

    show('en', into);
    expect(getLocale()).toBe('en');
    expect(text('message')).toBe('Create a session');
    expect(text('locale')).toBe('en-US');
    expect(document.getElementById('progress')?.getAttribute('aria-valuetext')).toBe('50%');
    expect(document.documentElement.lang).toBe('en');
  });

  it("SC-33: gives a registered app's view the same language, from the app's own catalogs (ADR-0017)", () => {
    const testApp = apps[0];
    if (testApp === undefined) throw new Error('expected the test app in the registry');
    const { View } = testApp.view;
    const ana = { id: 'AQEBAQEBAQEBAQEBAQEBAQ', displayName: 'Ana', connected: true };
    // A new element each time, as the shell gives one at each render: React re-renders the view.
    const view = () => (
      <View state={{ actions: [] }} participants={[ana]} local={ana} propose={() => undefined} />
    );
    const into = container();
    show('fr', into, view());
    expect(into.textContent).toBe('Ajouter une actionAucune action pour l’instant.');
    show('en', into, view());
    expect(into.textContent).toBe('Add an actionNo action yet.');
  });
});
