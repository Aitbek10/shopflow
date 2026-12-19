import { createContext, useContext } from 'react';

export interface FormFieldContextValue {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
  disabled: boolean;
}

export const FormFieldContext = createContext<FormFieldContextValue | null>(null);

/** Used by Input/Textarea/Select/Checkbox to pick up id + aria wiring from <FormField>. */
export function useFormField(): FormFieldContextValue | null {
  return useContext(FormFieldContext);
}
