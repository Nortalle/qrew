import type { ReactNode } from 'react';
import { Button } from 'react-aria-components';
import { focusRing } from './focus-ring.ts';

/** The icon beside a status text; the text alone carries the message (mockups, Status messages). */
export type StatusIcon = 'info' | 'camera' | 'busy' | 'warning' | 'brokenLink';

export interface StatusMessageProps {
  readonly children?: ReactNode;
  readonly icon?: StatusIcon;
  /** A message that stays until dismissed: its X button's accessible name (sc-28-actions-discarded). */
  readonly dismissLabel?: string;
  /** A message that stays until dismissed: what its X button does. */
  readonly onDismiss?: () => void;
}

const icons: Record<StatusIcon, ReactNode> = {
  info: (
    <>
      <circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 9v5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <circle cx="10" cy="6" r="1.1" fill="currentColor" />
    </>
  ),
  camera: (
    <>
      <rect
        x="2"
        y="5"
        width="16"
        height="12"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <circle cx="10" cy="11" r="3" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <path d="M7 5l1.5-2h3L13 5" fill="none" stroke="currentColor" strokeWidth="1.75" />
    </>
  ),
  busy: <BusyArc />,
  warning: (
    <>
      <path
        d="M10 2.5l8 14.5H2z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M10 8v4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <circle cx="10" cy="14.5" r="1.1" fill="currentColor" />
    </>
  ),
  // A participant who is disconnected or left (mockups, sc-17-session-running).
  brokenLink: (
    <g fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="1" y="7" width="8" height="6" rx="3" />
      <rect x="11" y="7" width="8" height="6" rx="3" />
      <path d="M10 1v4M10 15v4" />
    </g>
  ),
};

/** A turning arc, still when the person asks for reduced motion. */
export function BusyArc() {
  return (
    <g className="origin-center animate-spin motion-reduce:animate-none">
      <circle
        cx="10"
        cy="10"
        r="7.5"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="2"
      />
      <path
        d="M10 2.5a7.5 7.5 0 0 1 7.5 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </g>
  );
}

/**
 * The status line: announced when its text changes, without moving the focus (I-14).
 * Empty, it stays in the page, so that its first message is announced, but takes no room.
 */
export function StatusMessage({
  children,
  icon = 'info',
  dismissLabel,
  onDismiss,
}: StatusMessageProps) {
  const dismissible = onDismiss !== undefined && children !== undefined;
  // The wrapper is always there, so that the region stays the same node (I-14); without an X it takes no box.
  return (
    <div className={dismissible ? 'relative' : 'contents'}>
      <p
        // The mockups name a p with role status (mockups, Status messages).
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="status"
        className={`m-0 flex items-start gap-2 rounded-md border border-line bg-surface py-1.5 ps-3 text-[0.9375rem] text-ink empty:sr-only ${dismissible ? 'min-h-11 pe-12' : 'pe-3'}`}
      >
        {children === undefined ? null : (
          <>
            <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-0.5 size-5 shrink-0">
              {icons[icon]}
            </svg>
            {/* A name without spaces wraps anywhere rather than run past the box (WCAG 1.4.10). */}
            <span className="min-w-0 wrap-anywhere">{children}</span>
          </>
        )}
      </p>
      {/* After the p in the page, so that it is not read as part of the message; drawn at its right (mockups, Status messages). */}
      {dismissible ? (
        <Button
          aria-label={dismissLabel}
          onPress={onDismiss}
          className={`absolute top-0 right-0 inline-flex size-11 cursor-default items-center justify-center rounded-md text-ink pressed:bg-line ${focusRing}`}
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5">
            <path
              d="M5 5l10 10M15 5L5 15"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </Button>
      ) : null}
    </div>
  );
}
