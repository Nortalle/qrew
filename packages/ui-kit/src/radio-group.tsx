import type { ReactNode } from 'react';
import {
  Radio as AriaRadio,
  RadioGroup as AriaRadioGroup,
  type RadioGroupProps as AriaRadioGroupProps,
  type RadioProps as AriaRadioProps,
} from 'react-aria-components';
import { focusRing } from './focus-ring.ts';

/** A group of radio cards; label it with aria-labelledby or a Label child. */
export function RadioGroup(props: AriaRadioGroupProps) {
  return <AriaRadioGroup {...props} className="flex flex-col gap-4" />;
}

export interface RadioProps extends Omit<AriaRadioProps, 'children' | 'className'> {
  readonly label: ReactNode;
  readonly description: ReactNode;
}

/** A radio card: its name is its label and its description (64 px, mockup sc-32-home). */
export function Radio({ label, description, ...props }: RadioProps) {
  return (
    <AriaRadio
      {...props}
      className={`group flex min-h-16 cursor-default items-center gap-3 rounded-md border-2 border-line bg-white px-4 py-2 text-ink selected:border-ink selected:bg-surface ${focusRing}`}
    >
      {/* The classic radio circle: the choice shows by more than the card's colour (WCAG 1.4.1). */}
      <span
        aria-hidden="true"
        className="flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-line bg-white group-selected:border-ink forced-colors:border-[ButtonText]"
      >
        <span className="hidden size-2.5 rounded-full bg-ink group-selected:block forced-colors:bg-[ButtonText]" />
      </span>
      <span className="flex flex-col">
        <span className="font-bold">{label}</span>
        <span className="text-sm text-muted">{description}</span>
      </span>
    </AriaRadio>
  );
}
