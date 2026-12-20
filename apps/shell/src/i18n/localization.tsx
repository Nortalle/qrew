import { type ReactNode, useLayoutEffect } from 'react';
import { I18nProvider } from 'react-aria-components';
import { getLocale, type Locale, setLocale } from '../paraglide/runtime.js';

/** React Aria's locale for each language of the catalogs; the build keeps only their strings (DR-14). */
const REACT_ARIA_LOCALES: Readonly<Record<Locale, string>> = { en: 'en-US', fr: 'fr-FR' };

export interface LocalizationProps {
  readonly language: Locale;
  readonly children: ReactNode;
}

/**
 * Applies one language to the message catalogs, React Aria and the page's
 * lang together (DR-14). The screens read the catalogs while they render, so
 * the catalogs' language is set before them, without a reload: the screens
 * render again with it (ADR-0017).
 */
export function Localization({ language, children }: LocalizationProps) {
  if (getLocale() !== language) void setLocale(language, { reload: false });
  useLayoutEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return <I18nProvider locale={REACT_ARIA_LOCALES[language]}>{children}</I18nProvider>;
}
