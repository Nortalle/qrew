import type { ReactNode } from 'react';

export interface ScreenLayoutProps {
  /** The mockup state that the screen shows, for the tests (data-screen). */
  readonly screen: string;
  /** The header's control at the top left. */
  readonly start?: ReactNode;
  /** The header's control at the top right: the language switch (mockups, Header). */
  readonly end?: ReactNode;
  readonly children: ReactNode;
  /** The screen's actions, in the thumb zone when the window is taller than wide. */
  readonly actions?: ReactNode;
}

/** The header line and the centred column of at most 480 px (mockups, Wide screens). */
export function ScreenLayout({ screen, start, end, children, actions }: ScreenLayoutProps) {
  return (
    <div data-screen={screen} className="flex min-h-dvh flex-col bg-white font-sans text-ink">
      {/* The header line spans the window; its controls align with the column. */}
      <header className="border-b border-line">
        <div className="mx-auto flex min-h-14 w-full max-w-120 flex-wrap items-center gap-2 px-2 py-1.5">
          {start}
          {/* At 320 px or with 200% text, it wraps under the top-left control (mockups, Header). */}
          <div className="ms-auto">{end}</div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-120 flex-1 flex-col gap-4 p-4 portrait:justify-between">
        <div className="flex flex-col gap-4">{children}</div>
        {actions === undefined ? null : (
          // An action reached by the keyboard is scrolled fully into view, the
          // page's bottom padding with it, in every engine (WCAG 2.4.11).
          <div
            className="flex flex-col gap-2.5 *:scroll-mb-4"
            onFocus={(event) => event.target.scrollIntoView({ block: 'nearest' })}
          >
            {actions}
          </div>
        )}
      </main>
    </div>
  );
}
