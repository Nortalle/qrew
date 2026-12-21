import type { SessionApi } from '@qrew/core';
import { Button, Radio, RadioGroup, ScreenHeading, ScreenLayout } from '@qrew/ui-kit';
import { useId, useState } from 'react';
import type { RegisteredApp } from '../apps.ts';
import { appMessage, m } from '../i18n/index.ts';
import { LanguageSelect } from './language-select.tsx';
import { usePageTitle } from './use-page-title.ts';

export interface HomeScreenProps {
  readonly api: SessionApi;
  readonly apps: readonly RegisteredApp[];
}

/** sc-32-home: choose an app and create a session. */
export function HomeScreen({ api, apps }: HomeScreenProps) {
  const [chosen, setChosen] = useState(apps[0]?.contract.id ?? '');
  const chooseApp = useId();
  usePageTitle(m.home_title());
  return (
    <ScreenLayout
      screen="sc-32-home"
      start={<span className="px-2 text-lg font-bold">{m.site_name()}</span>}
      end={<LanguageSelect api={api} />}
      actions={
        <>
          <Button onPress={() => api.createSession(chosen)}>{m.home_create_session()}</Button>
          {/* Qrew's in-page scanner; most newcomers arrive by the camera app instead (SC-07, I-15). */}
          <Button variant="secondary" onPress={() => api.readACode()}>
            {m.home_join_session()}
          </Button>
        </>
      }
    >
      <ScreenHeading>{m.home_heading()}</ScreenHeading>
      <h2 id={chooseApp} className="m-0 mt-2 text-lg font-bold">
        {m.home_choose_app()}
      </h2>
      <RadioGroup aria-labelledby={chooseApp} value={chosen} onChange={setChosen}>
        {apps.map(({ contract }) => (
          <Radio
            key={contract.id}
            value={contract.id}
            label={appMessage(contract.messages, contract.name)}
            description={m.home_participants_range({
              min: contract.minParticipants,
              max: contract.maxParticipants,
            })}
          />
        ))}
      </RadioGroup>
    </ScreenLayout>
  );
}
