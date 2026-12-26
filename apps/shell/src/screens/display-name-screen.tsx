import type { GuidanceMessage, SessionApi } from '@qrew/core';
import { Button, ScreenHeading, ScreenLayout, StatusMessage, TextField } from '@qrew/ui-kit';
import { useId, useState } from 'react';
import { m } from '../i18n/index.ts';
import { LanguageSelect } from './language-select.tsx';
import { usePageTitle } from './use-page-title.ts';

// The domain's DisplayName.MAX_LENGTH: 32 code points, an emoji counting as one.
const MAX_CODE_POINTS = 32;

export interface DisplayNameScreenProps {
  readonly api: SessionApi;
  /** "code read", when the newcomer has just read the offer with the in-page scanner (SC-36). */
  readonly scanGuidance?: GuidanceMessage;
  /** The name already chosen, when the newcomer tries again (mockups, Failure texts). */
  readonly initialName?: string;
  /** Tells the name chosen, so that a newcomer who tries again finds it filled. */
  readonly onChosen?: (name: string) => void;
}

/** sc-04-display-name: the creator (I-03) or the newcomer chooses a display name. */
export function DisplayNameScreen({
  api,
  scanGuidance,
  initialName = '',
  onChosen,
}: DisplayNameScreenProps) {
  const [name, setName] = useState(initialName);
  const form = useId();
  usePageTitle(m.display_name_title());
  return (
    <ScreenLayout
      screen="sc-04-display-name"
      start={
        <Button variant="header" onPress={() => api.cancelHandshake()}>
          {m.cancel()}
        </Button>
      }
      end={<LanguageSelect api={api} />}
      actions={
        <Button type="submit" form={form}>
          {m.display_name_continue()}
        </Button>
      }
    >
      <div className="flex flex-col gap-2">
        <ScreenHeading>{m.display_name_heading()}</ScreenHeading>
        <p className="m-0">{m.display_name_intro()}</p>
      </div>
      <StatusMessage icon="camera">
        {scanGuidance === 'codeRead' ? m.guidance_code_read() : undefined}
      </StatusMessage>
      <form
        id={form}
        className="mt-2"
        onSubmit={(event) => {
          event.preventDefault();
          onChosen?.(name);
          api.setDisplayName(name);
        }}
      >
        <TextField
          label={m.display_name_label()}
          description={m.display_name_help()}
          autoComplete="nickname"
          value={name}
          onChange={(value) => setName(Array.from(value).slice(0, MAX_CODE_POINTS).join(''))}
        />
      </form>
    </ScreenLayout>
  );
}
