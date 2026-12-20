import {
  Input,
  Label,
  Text,
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
} from 'react-aria-components';
import { focusRing } from './focus-ring.ts';

export interface TextFieldProps extends Omit<AriaTextFieldProps, 'children' | 'className'> {
  readonly label: string;
  readonly description: string;
}

/** A labelled text field with its help text as description (ADR-0012). */
export function TextField({ label, description, ...props }: TextFieldProps) {
  return (
    <AriaTextField {...props} className="flex flex-col gap-2">
      <Label className="font-bold text-ink">{label}</Label>
      <Input
        className={`h-12 rounded-md border-2 border-line bg-white px-3 text-base text-ink ${focusRing}`}
      />
      <Text slot="description" className="text-sm text-muted">
        {description}
      </Text>
    </AriaTextField>
  );
}
