import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
  composeRenderProps,
} from 'react-aria-components';
import { focusRing } from './focus-ring.ts';

const variants = {
  /** The screen's one primary action: 52 px high, full width (mockups, Actions). */
  primary: 'h-13 w-full bg-ink text-[1.0625rem] text-white pressed:bg-black',
  /** A frequent action beside the primary one: 52 px high, full width, outlined (sc-32-home). */
  secondary:
    'h-13 w-full border-2 border-line bg-white text-[1.0625rem] text-ink pressed:bg-surface',
  /** A secondary action of a camera view: 44 px high, full width, outlined (sc-07-scanning). */
  quiet: 'h-11 w-full border-2 border-line bg-white text-[0.9375rem] text-ink pressed:bg-surface',
  /** The header's control, 44 px high. */
  header: 'h-11 px-4 border-2 border-line bg-white text-[0.9375rem] text-ink pressed:bg-surface',
} as const;

export interface ButtonProps extends AriaButtonProps {
  readonly variant?: keyof typeof variants;
}

/** From React Aria's styled Tailwind example, without its helper libraries (ADR-0012). */
export function Button({ variant = 'primary', className, ...props }: ButtonProps) {
  return (
    <AriaButton
      {...props}
      className={composeRenderProps(
        className,
        (extra) =>
          `inline-flex cursor-default items-center justify-center rounded-md font-bold ${focusRing} ${variants[variant]} ${extra ?? ''}`,
      )}
    />
  );
}
