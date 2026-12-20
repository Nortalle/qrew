import { locales, type Locale } from '../paraglide/runtime.js';

/**
 * The language for a first visit: the first of the browser's preferred
 * languages that Qrew has, else English, the source (SC-32, I-04).
 */
export function browserLanguage(preferred: readonly string[] = navigator.languages): Locale {
  for (const tag of preferred) {
    const language = tag.split('-')[0]?.toLowerCase();
    const found = locales.find((locale) => locale === language);
    if (found !== undefined) return found;
  }
  return 'en';
}
