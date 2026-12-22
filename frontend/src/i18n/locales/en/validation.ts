import type { TranslationOf } from '../../types';
import type { validation as ru } from '../ru/validation';

export const validation: TranslationOf<typeof ru> = {
  emailRequired: 'Enter your email.',
  emailInvalid: 'Enter a valid email, for example name@example.com.',
  passwordRequired: 'Enter your password.',
  passwordTooLong: 'The password is too long: 72 bytes at most (some characters take more than one byte).',
  passwordRepeat: 'Repeat the password.',
  passwordMismatch: 'The passwords do not match.',
  currentPasswordRequired: 'Enter your current password.',
  passwordSame: 'The new password must be different from the current one.',
  minChars: 'At least {min} characters.',
  maxChars: 'No more than {max} characters.',
  addressRequired: 'Enter the delivery address.',
  addressTooShort: 'The address is too short: at least {min} characters.',
  phoneInvalid: 'Enter the phone number in digits, for example +7 900 000-00-00.',
  ratingRequired: 'Give a rating from 1 to 5 stars.',
};
