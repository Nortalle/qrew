import type { SessionApi } from '@qrew/core';
import { Select, SelectItem } from '@qrew/ui-kit';
import { useState } from 'react';
import { currentLocale, m } from '../i18n/index.ts';

export interface LanguageSelectProps {
  readonly api: SessionApi;
}

/**
 * The language switch, at the same place on every screen (WCAG 3.2.3). A
 * choice applies at once (SC-33) and is announced without moving the focus
 * (I-14, mockup sc-32-home).
 */
export function LanguageSelect({ api }: LanguageSelectProps) {
  const [chosen, setChosen] = useState(false);
  const language = currentLocale();
  const names = { en: m.language_en(), fr: m.language_fr() };
  return (
    <>
      <Select
        label={m.language_label()}
        items={(['en', 'fr'] as const).map((id) => ({ id, name: names[id] }))}
        value={language}
        onChange={(value) => {
          if (value !== 'en' && value !== 'fr') return;
          setChosen(true);
          api.setLanguage(value);
        }}
      >
        {(item) => <SelectItem textValue={item.name}>{item.name}</SelectItem>}
      </Select>
      <p
        // The announcement of a language change (mockups, Status messages).
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="status"
        className="sr-only"
      >
        {chosen ? m.language_changed({ language: names[language] }) : ''}
      </p>
    </>
  );
}
