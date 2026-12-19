/**
 * English backend error details -> Russian UI messages.
 * Strings collected from app/api and app/services of the backend (and the nginx rate limiter).
 */
import { orderStatusLabel } from './orderStatus';
import type { ValidationErrorItem } from '../api/types';

export const GENERIC_ERROR_MESSAGE = 'Что-то пошло не так. Попробуйте ещё раз.';
export const NETWORK_ERROR_MESSAGE =
  'Не удалось связаться с сервером. Проверьте подключение к интернету и попробуйте снова.';
export const VALIDATION_ERROR_MESSAGE = 'Проверьте правильность заполнения полей.';
export const SESSION_EXPIRED_MESSAGE = 'Сессия истекла, войдите снова';

const EXACT: Record<string, string> = {
  // auth / users
  'Incorrect email or password': 'Неверный email или пароль.',
  'Email already registered': 'Пользователь с таким email уже зарегистрирован.',
  'Inactive user': 'Учётная запись заблокирована. Обратитесь к администратору демо-проекта.',
  'Could not validate credentials': 'Сессия истекла или недействительна. Войдите снова.',
  'Not authenticated': 'Требуется вход в аккаунт.',
  'Admin privileges required': 'Недостаточно прав: нужен доступ администратора.',
  'Admins cannot deactivate themselves or revoke their own admin rights':
    'Нельзя заблокировать себя или снять с себя права администратора.',
  'Current password is missing or incorrect': 'Текущий пароль не указан или указан неверно.',
  'User not found': 'Пользователь не найден.',
  'Too many failed attempts, please try again later':
    'Слишком много неудачных попыток входа. Попробуйте позже.',
  'Too many requests, please try again later': 'Слишком много запросов. Попробуйте чуть позже.',
  // catalog
  'Category not found': 'Категория не найдена.',
  'Product not found': 'Товар не найден.',
  'Category with this name already exists': 'Категория с таким названием уже существует.',
  'Category with this slug already exists': 'Категория с таким slug уже существует.',
  'Category with this name or slug already exists':
    'Категория с таким названием или slug уже существует.',
  'Product with this slug already exists': 'Товар с таким slug уже существует.',
  'Product conflicts with existing data (duplicate slug or missing category)':
    'Конфликт данных: такой slug уже занят или выбранная категория не существует.',
  'min_price must not be greater than max_price':
    'Минимальная цена не может быть больше максимальной.',
  // cart
  'Not enough stock': 'Недостаточно товара на складе.',
  'Item not in cart': 'Этого товара уже нет в корзине.',
  'Cart is empty': 'Корзина пуста.',
  'Cart was modified concurrently, please retry':
    'Корзина изменилась в другой вкладке. Повторите действие.',
  // orders
  'Order not found': 'Заказ не найден.',
  'Order total is too large: split the cart into several orders':
    'Сумма заказа слишком велика: разделите корзину на несколько заказов.',
  'Order status was changed concurrently, please retry':
    'Статус заказа уже изменился. Обновите страницу и повторите.',
  // misc
  'Database unavailable': 'Сервис временно недоступен. Попробуйте позже.',
  'Invalid value: out of range or contains unsupported characters':
    'Недопустимое значение: вне допустимого диапазона или содержит неподдерживаемые символы.',
  'Not Found': 'Не найдено.',
  'Method Not Allowed': 'Действие недоступно.',
  'Internal Server Error': 'Внутренняя ошибка сервера. Попробуйте позже.',
};

type Rule = [RegExp, (...groups: string[]) => string];

const PATTERNS: Rule[] = [
  [/^Field\(s\) cannot be null: (.+)$/, (fields) => `Эти поля не могут быть пустыми: ${fields}.`],
  [
    /^Quantity per item cannot exceed (\d+)$/,
    (max) => `Количество одного товара в корзине не может превышать ${max} шт.`,
  ],
  [/^Product '(.+)' is no longer available$/s, (name) => `Товар «${name}» больше недоступен.`],
  [
    /^Not enough stock for product '(.+)'$/s,
    (name) => `Товара «${name}» недостаточно на складе. Уменьшите количество в корзине.`,
  ],
  [
    /^You already have (\d+) unpaid order\(s\): pay or cancel them before ordering again$/,
    (n) =>
      `Достигнут лимит неоплаченных заказов (${n}). Отмените один из них, чтобы оформить новый.`,
  ],
  [
    /^Only pending orders can be cancelled \(current status: ([\w.]+)\)$/,
    (status) =>
      `Отменить можно только заказ в статусе «Ожидает оплаты». Текущий статус: «${orderStatusLabel(status)}».`,
  ],
  [
    /^Cannot change status from ([\w.]+) to ([\w.]+)$/,
    (from, to) =>
      `Нельзя сменить статус заказа с «${orderStatusLabel(from)}» на «${orderStatusLabel(to)}».`,
  ],
  [/^(\w+) not found$/, () => 'Не найдено.'],
];

/** Translates a backend `detail` string. Returns null when it is not known. */
export function translateDetail(detail: string): string | null {
  const text = detail.trim();
  if (Object.hasOwn(EXACT, text)) return EXACT[text];
  for (const [re, build] of PATTERNS) {
    const match = re.exec(text);
    if (match) return build(...match.slice(1));
  }
  return null;
}

/** Fallback Russian message for an HTTP status when the detail is unknown. */
export function messageForStatus(status: number): string {
  if (status === 0) return NETWORK_ERROR_MESSAGE;
  if (status === 400) return 'Не удалось выполнить запрос. Проверьте данные и попробуйте снова.';
  if (status === 401) return 'Требуется вход в аккаунт.';
  if (status === 403) return 'Недостаточно прав для этого действия.';
  if (status === 404) return 'Не найдено.';
  if (status === 409) return 'Конфликт данных. Обновите страницу и попробуйте снова.';
  if (status === 413) return 'Слишком большой запрос.';
  if (status === 422) return VALIDATION_ERROR_MESSAGE;
  if (status === 429) return 'Слишком много запросов. Попробуйте чуть позже.';
  if (status >= 500) return 'Сервер временно недоступен. Попробуйте позже.';
  return GENERIC_ERROR_MESSAGE;
}

function num(ctx: Record<string, unknown> | undefined, key: string): string {
  const value = ctx?.[key];
  return value === undefined || value === null ? '' : String(value);
}

/** Russian text for one FastAPI/Pydantic validation error. */
export function translateValidationError(item: ValidationErrorItem): string {
  const field = String(item.loc[item.loc.length - 1] ?? '');
  const ctx = item.ctx;
  const msg = item.msg ?? '';
  switch (item.type) {
    case 'missing':
      return 'Обязательное поле.';
    case 'string_too_short': {
      const min = num(ctx, 'min_length');
      return min === '1' ? 'Поле не может быть пустым.' : `Минимум ${min} симв.`;
    }
    case 'string_too_long':
      return `Максимум ${num(ctx, 'max_length')} симв.`;
    case 'string_pattern_mismatch':
      return field === 'slug'
        ? 'Только строчные латинские буквы, цифры и дефисы (например, my-product-1).'
        : 'Недопустимый формат.';
    case 'greater_than_equal':
      return `Значение должно быть не меньше ${num(ctx, 'ge')}.`;
    case 'greater_than':
      return `Значение должно быть больше ${num(ctx, 'gt')}.`;
    case 'less_than_equal':
      return `Значение должно быть не больше ${num(ctx, 'le')}.`;
    case 'less_than':
      return `Значение должно быть меньше ${num(ctx, 'lt')}.`;
    case 'decimal_max_places':
      return `Не более ${num(ctx, 'decimal_places')} знаков после запятой.`;
    case 'decimal_max_digits':
      return 'Слишком большое число.';
    case 'int_parsing':
    case 'int_type':
    case 'int_from_float':
      return 'Введите целое число.';
    case 'float_parsing':
    case 'float_type':
    case 'decimal_parsing':
    case 'decimal_type':
      return 'Введите число.';
    case 'bool_parsing':
    case 'bool_type':
      return 'Недопустимое значение.';
    case 'enum':
    case 'literal_error':
      return 'Выберите значение из списка.';
    case 'extra_forbidden':
      return 'Лишнее поле.';
    case 'string_type':
      return 'Ожидается строка.';
    case 'value_error':
      if (/email/i.test(field) || /email address/i.test(msg)) return 'Введите корректный email.';
      if (/Password must be at most (\d+) bytes/.test(msg)) {
        return 'Пароль слишком длинный: не более 72 байт (кириллица занимает 2 байта на символ).';
      }
      if (/NUL/.test(msg)) return 'Текст содержит недопустимые символы.';
      return 'Недопустимое значение.';
    default:
      return 'Недопустимое значение.';
  }
}
