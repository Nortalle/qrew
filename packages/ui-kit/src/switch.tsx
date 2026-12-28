import { Switch as AriaSwitch, type SwitchProps as AriaSwitchProps } from 'react-aria-components';
import { focusRing } from './focus-ring.ts';

export interface SwitchProps extends Omit<AriaSwitchProps, 'children' | 'className'> {
  readonly label: string;
  /** The state in words beside the switch ("On", "Off"); the switch itself tells it to assistive technologies. */
  readonly stateText: string;
}

/** An on or off choice that applies at once (React Aria's Switch, mockup sc-07-scanning). */
export function Switch({ label, stateText, ...props }: SwitchProps) {
  return (
    <AriaSwitch
      {...props}
      // The whole switch, its label included, shows the focus indicator (ADR-0012).
      className={`group flex min-h-11 cursor-default items-center justify-between gap-3 rounded-md text-base text-ink ${focusRing}`}
    >
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="text-sm text-muted">
          {stateText}
        </span>
        <span className="flex h-7.5 w-13 shrink-0 items-center rounded-full border-2 border-line bg-white px-0.5 group-selected:border-ink group-selected:bg-ink forced-colors:group-selected:bg-[Highlight]">
          <span className="size-5.5 rounded-full bg-line transition-transform group-selected:translate-x-5.5 group-selected:bg-white rtl:group-selected:-translate-x-5.5 motion-reduce:transition-none forced-colors:bg-[ButtonText]" />
        </span>
      </span>
    </AriaSwitch>
  );
}
