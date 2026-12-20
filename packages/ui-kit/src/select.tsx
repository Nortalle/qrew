import { type ReactNode, useContext } from 'react';
import {
  Select as AriaSelect,
  type SelectProps as AriaSelectProps,
  Button,
  Label,
  ListBox,
  ListBoxItem,
  type ListBoxItemProps,
  Popover,
  SelectStateContext,
  SelectValue,
} from 'react-aria-components';
import { focusRing } from './focus-ring.ts';

export interface SelectProps<T extends object> extends Omit<
  AriaSelectProps<T>,
  'children' | 'className'
> {
  /** Shown in the box before the value, with its punctuation ("Language:"). */
  readonly label: string;
  readonly items: Iterable<T>;
  readonly children: (item: T) => ReactNode;
}

/** The visible label: a press on it opens the list, as a press on the value does. */
function OpeningLabel({ children }: { readonly children: string }) {
  const state = useContext(SelectStateContext);
  return (
    <Label className="cursor-default py-1" onClick={() => state?.open()}>
      {children}
    </Label>
  );
}

/**
 * A header select whose box shows its label and its value ("Language: English",
 * mockup sc-32-home). From React Aria's styled Tailwind example, without its
 * helper libraries (ADR-0012). The label is visible and outside the trigger,
 * so that the trigger's name holds its visible text (WCAG 2.5.3); a press on
 * the label opens the list too. The box is at least 44 px high, wraps its
 * label and value onto two rows when they do not fit (200 % text, mockups'
 * Header), and shows the focus for its trigger, which has no outline of its
 * own, even in forced colours.
 */
export function Select<T extends object>({ label, items, children, ...props }: SelectProps<T>) {
  return (
    <AriaSelect
      {...props}
      className="flex min-h-11 max-w-full flex-wrap items-center gap-x-1.5 rounded-md border-2 border-line bg-white px-3 text-[0.9375rem] text-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus has-focus-visible:outline-solid has-[[data-pressed]]:bg-surface forced-colors:has-focus-visible:outline-[Highlight]"
    >
      <OpeningLabel>{label}</OpeningLabel>
      <Button className="inline-flex min-h-10 cursor-default items-center gap-1.5 text-start outline-none">
        {/* The chosen option's text alone, without the option's check mark. */}
        <SelectValue>{({ selectedText }) => selectedText}</SelectValue>
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0">
          <path d="M3 6l5 5 5-5z" fill="currentColor" />
        </svg>
      </Button>
      <Popover className="min-w-(--trigger-width) rounded-md border-2 border-line bg-white shadow-lg forced-colors:bg-[Canvas]">
        <ListBox items={items} className="max-h-[inherit] overflow-auto p-1 outline-none">
          {children}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}

export interface SelectItemProps extends Omit<ListBoxItemProps, 'className' | 'children'> {
  /** Read by assistive technologies and by type-ahead, and shown as the value once chosen. */
  readonly textValue: string;
  readonly children: ReactNode;
}

/** An option of a Select: 44 px high; the chosen one is bold and marked with a check (WCAG 1.4.1). */
export function SelectItem({ children, ...props }: SelectItemProps) {
  return (
    <ListBoxItem
      {...props}
      className={`group flex min-h-11 cursor-default items-center gap-2 rounded px-3 text-[0.9375rem] text-ink focus:bg-surface selected:font-bold forced-colors:focus:bg-[Highlight] forced-colors:focus:text-[HighlightText] forced-colors:focus:forced-color-adjust-none ${focusRing}`}
    >
      {({ isSelected }) => (
        <>
          <span className="flex-1">{children}</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className={`size-4 shrink-0 ${isSelected ? '' : 'invisible'}`}
          >
            <path d="M3 8l3.5 3.5L13 5" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        </>
      )}
    </ListBoxItem>
  );
}
