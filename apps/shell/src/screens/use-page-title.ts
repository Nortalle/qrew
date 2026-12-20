import { useEffect } from 'react';
import { m } from '../i18n/index.ts';

/** "<screen> – Qrew", each screen's page title (mockups). */
export function usePageTitle(screen: string): void {
  useEffect(() => {
    document.title = m.page_title({ screen });
  }, [screen]);
}
