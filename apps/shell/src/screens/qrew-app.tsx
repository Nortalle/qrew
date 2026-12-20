import type { SessionApi, ViewState } from '@qrew/core';
import { useEffect, useState } from 'react';
import { I18nProvider } from 'react-aria-components';
import type { RegisteredApp } from '../apps.ts';
import { currentLocale } from '../i18n/index.ts';
import { DisplayNameScreen } from './display-name-screen.tsx';
import { HomeScreen } from './home-screen.tsx';
import { SessionScreen } from './session-screen.tsx';

export interface QrewAppProps {
  readonly api: SessionApi;
  readonly apps: readonly RegisteredApp[];
}

/** The shell: the screen that the Session API's state names. */
export function QrewApp({ api, apps }: QrewAppProps) {
  const [state, setState] = useState<ViewState>();
  useEffect(() => api.subscribe({ changed: setState }), [api]);
  return <I18nProvider locale={currentLocale()}>{screenOf(state, api, apps)}</I18nProvider>;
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
      return app === undefined ? null : <SessionScreen state={state} app={app} />;
    }
    default:
      return null;
  }
}
