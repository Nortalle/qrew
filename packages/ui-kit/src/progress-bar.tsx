import { ProgressBar as AriaProgressBar } from 'react-aria-components';
import { BusyArc } from './status-message.tsx';

export interface ProgressBarProps {
  /** The accessible name, such as "Linking". */
  readonly label: string;
  /** The visible text, such as "Code read. Linking…". */
  readonly children: string;
}

/** Work under way whose end is unknown: an indeterminate progress bar with a busy icon (Doherty). */
export function ProgressBar({ label, children }: ProgressBarProps) {
  return (
    <AriaProgressBar
      isIndeterminate
      aria-label={label}
      className="flex items-start gap-2 rounded-md border border-line bg-surface px-3 py-1.5 text-[0.9375rem] text-ink"
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-0.5 size-5 shrink-0">
        <BusyArc />
      </svg>
      <span>{children}</span>
    </AriaProgressBar>
  );
}
