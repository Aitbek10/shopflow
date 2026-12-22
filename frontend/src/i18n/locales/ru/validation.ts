import type { RuNamespace } from '../../types';

/** Client-side form validation (pages/account/validation.ts, review form). */
export const validation = {
  emailRequired: 'Введите email.',
  emailInvalid: 'Введите корректный email, например name@example.com.',
  passwordRequired: 'Введите пароль.',
  passwordTooLong: 'Пароль слишком длинный: не более 72 байт (кириллица занимает 2 байта на символ).',
  passwordRepeat: 'Повторите пароль.',
  passwordMismatch: 'Пароли не совпадают.',
  currentPasswordRequired: 'Введите текущий пароль.',
  passwordSame: 'Новый пароль должен отличаться от текущего.',
  minChars: 'Не менее {min} символов.',
  maxChars: 'Не более {max} символов.',
  addressRequired: 'Укажите адрес доставки.',
  addressTooShort: 'Адрес слишком короткий: минимум {min} символов.',
  phoneInvalid: 'Введите телефон цифрами, например +7 900 000-00-00.',
  ratingRequired: 'Поставьте оценку от 1 до 5 звёзд.',
} as const satisfies RuNamespace;
