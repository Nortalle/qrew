import type { ReactNode } from 'react';

export interface StatusMessageProps {
  readonly children?: ReactNode;
}

/**
 * The status line: announced when its text changes, without moving the focus (I-14).
 * Empty, it stays in the page, so that its first message is announced, but takes no room.
 */
export function StatusMessage({ children }: StatusMessageProps) {
  return (
    <p
      // The mockups name a p with role status (mockups, Status messages).
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
      role="status"
      className="m-0 flex items-start gap-2 rounded-md border border-line bg-surface px-3 py-2 text-[0.9375rem] text-ink empty:sr-only"
    >
      {children === undefined ? null : (
        <>
          {/* An info icon beside the text; the text alone carries the message (mockups, Status messages). */}
          <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-0.5 size-5 shrink-0">
            <circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10 9v5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
            <circle cx="10" cy="6" r="1.1" fill="currentColor" />
          </svg>
          <span>{children}</span>
        </>
      )}
    </p>
  );
}
