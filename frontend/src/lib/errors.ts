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
  // product images (admin upload)
  'Image is empty': 'Файл изображения пустой.',
  'Image is too large (max 2 MB)': 'Изображение слишком большое: не более 2 МБ.',
  'Unsupported image type: use PNG, JPEG or WebP':
    'Неподдерживаемый формат изображения: используйте PNG, JPEG или WebP.',
  'Image content does not match its declared type':
    'Содержимое файла не соответствует его формату. Выберите другое изображение.',
  'Product image was changed concurrently, please retry':
    'Изображение товара только что изменилось. Повторите действие.',
  'Product image not found': 'Изображение товара не найдено.',
  // favorites
  'Favorites limit reached: remove some products first':
    'В избранном уже максимум товаров (200). Удалите часть, чтобы добавить новые.',
  // reviews
  'You have already reviewed this product': 'Вы уже оставили отзыв об этом товаре.',
  'You can only change your own reviews': 'Изменять можно только свои отзывы.',
  'Review not found': 'Отзыв не найден.',
  // promo codes
  'Promo code not found': 'Промокод не найден.',
  'Promo code is not active yet': 'Промокод ещё не действует.',
  'Promo code has expired': 'Срок действия промокода истёк.',
  'Promo code usage limit reached': 'Лимит использований промокода исчерпан.',
  'You have already used this promo code': 'Вы уже использовали этот промокод.',
  'Order total is below the minimum for this promo code':
    'Сумма заказа меньше минимальной для этого промокода.',
  'Promo code already exists': 'Промокод с таким кодом уже существует.',
  'Promo code has already been used: deactivate it instead of deleting':
    'Промокод уже использовали в заказах: удалить его нельзя, но можно выключить.',
  'Percent discount must be between 1 and 90': 'Скидка в процентах должна быть от 1 до 90.',
  'valid_from must be earlier than valid_until':
    'Дата начала действия должна быть раньше даты окончания.',
  // password reset
  'Invalid or expired password reset token':
    'Ссылка для сброса пароля недействительна или устарела. Запросите новую.',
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
  [/^days must be one of (.+)$/, (list) => `Период может быть только ${list} дней.`],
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
  if (status === 415) return 'Неподдерживаемый формат файла.';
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
      if (field === 'slug') return 'Только строчные латинские буквы, цифры и дефисы (например, my-product-1).';
      if (field === 'code') return 'От 3 до 32 символов: латинские буквы, цифры, «_» и «-».';
      return 'Недопустимый формат.';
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
    case 'timezone_aware':
    case 'datetime_parsing':
    case 'datetime_from_date_parsing':
    case 'datetime_type':
      return 'Укажите корректные дату и время.';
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
      if (field === 'image_url' || /image_url/.test(msg)) {
        return 'Укажите ссылку https://… или путь на этом сайте, начинающийся с «/».';
      }
      if (/Percent discount must be between/.test(msg)) return 'Скидка в процентах должна быть от 1 до 90.';
      if (/valid_from must be earlier than valid_until/.test(msg)) {
        return 'Дата начала действия должна быть раньше даты окончания.';
      }
      if (/days must be one of/.test(msg)) return 'Выберите период: 7, 30 или 90 дней.';
      return 'Недопустимое значение.';
    default:
      return 'Недопустимое значение.';
  }
}
