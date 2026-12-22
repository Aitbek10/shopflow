/** Texts of the translatable messages returned by validators, in the current language. */
import { messageText, type Message } from '../i18n';

/** { name: Message } -> { name: 'text' }; undefined entries are dropped. */
export function errorTexts(errors: Readonly<Record<string, Message | undefined>>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(errors).flatMap(([field, message]) => (message ? [[field, messageText(message)]] : [])),
  );
}

/** Text of an optional message ('' when there is none). */
export function errorText(message: Message | null | undefined): string {
  return message ? messageText(message) : '';
}
