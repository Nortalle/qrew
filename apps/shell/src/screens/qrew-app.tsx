import type { SessionApi, ViewState } from '@qrew/core';
import { useEffect, useState } from 'react';
import type { RegisteredApp } from '../apps.ts';
import { browserLanguage, Localization } from '../i18n/index.ts';
import { DisplayNameScreen } from './display-name-screen.tsx';
import { HomeScreen } from './home-screen.tsx';
import { SessionScreen } from './session-screen.tsx';

export interface QrewAppProps {
  readonly api: SessionApi;
  readonly apps: readonly RegisteredApp[];
}

/** The shell: the screen that the Session API's state names, in the chosen language or the browser's (SC-32, SC-33). */
export function QrewApp({ api, apps }: QrewAppProps) {
  const [state, setState] = useState<ViewState>();
  useEffect(() => api.subscribe({ changed: setState }), [api]);
  return (
    <Localization language={state?.language ?? browserLanguage()}>
      {screenOf(state, api, apps)}
    </Localization>
  );
}

function screenOf(state: ViewState | undefined, api: SessionApi, apps: readonly RegisteredApp[]) {
  switch (state?.screen) {
    case undefined:
      return null;
    case 'shell':
      return <HomeScreen api={api} apps={apps} />;
    case 'displayName':
      return <DisplayNameScreen api={api} />;
    case 'session': {
      const app = apps.find(({ contract }) => contract.id === state.appId);
      return app === undefined ? null : <SessionScreen api={api} state={state} app={app} />;
    }
    default:
      return null;
  }
}
