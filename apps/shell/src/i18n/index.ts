import type { Catalog, MessageCatalogs, MessageKey } from '@qrew/sdk';
import { getLocale } from '../paraglide/runtime.js';

export { m } from '../paraglide/messages.js';
export type { Locale } from '../paraglide/runtime.js';
export { browserLanguage } from './language.ts';
export { Localization, type LocalizationProps } from './localization.tsx';

/** The language that the shell's catalogs and React Aria's I18nProvider use together (DR-14). */
export function currentLocale(): 'en' | 'fr' {
  return getLocale();
}

/** An app's message in the current language, from its own catalogs. */
export function appMessage(catalogs: MessageCatalogs, key: MessageKey): string {
  const catalog: Catalog = catalogs[currentLocale()];
  return catalog[key] ?? key;
}
