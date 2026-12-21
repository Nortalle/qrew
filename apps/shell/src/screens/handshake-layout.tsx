import type { SessionApi } from '@qrew/core';
import { Button, ScreenLayout } from '@qrew/ui-kit';
import type { ReactNode } from 'react';
import { m } from '../i18n/index.ts';
import { LanguageSelect } from './language-select.tsx';

export interface HandshakeLayoutProps {
  readonly api: SessionApi;
  /** The mockup state that the screen shows. */
  readonly screen: string;
  readonly children: ReactNode;
  readonly actions?: ReactNode;
}

/** The header of a QR handshake's screens: "Cancel", which ends it, and the language switch. */
export function HandshakeLayout({ api, screen, children, actions }: HandshakeLayoutProps) {
  return (
    <ScreenLayout
      screen={screen}
      start={
        <Button variant="header" onPress={() => api.cancelHandshake()}>
          {m.cancel()}
        </Button>
      }
      end={<LanguageSelect api={api} />}
      actions={actions}
    >
      {children}
    </ScreenLayout>
  );
}
