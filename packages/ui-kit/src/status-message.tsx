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
      className="m-0 rounded-md border border-line bg-surface px-3 py-2 text-[0.9375rem] text-ink empty:sr-only"
    >
      {children}
    </p>
  );
}
