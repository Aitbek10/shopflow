/** Demo / portfolio copy. This is a pet project: nothing can actually be bought. */
import { formatMoney } from './format';

export const DEMO_NOTICE =
  'Демо-проект (портфолио). Товары вымышленные, заказы не выполняются, оплата не принимается.';

export const PET_PROJECT_NOTE = 'ShopFlow — учебный pet-проект';

/** Must be shown on checkout before submitting. */
export const DEMO_ORDER_NOTICE =
  'Это демонстрационный заказ: он не будет доставлен, оплата не списывается.';

/** For the order page / thank-you banner. */
export const DEMO_ORDER_PLACED_NOTE =
  'Заказ оформлен в демо-режиме: он не будет доставлен, деньги не списываются. Статус меняет администратор демо-проекта.';

/** "О проекте" strip (instead of marketing benefits). */
export const PROJECT_FEATURES: { title: string; text: string; icon: 'grid' | 'cart' | 'package' | 'shield' }[] = [
  { title: 'Каталог с фильтрами', text: 'Поиск, категории, цена, наличие, сортировка и пагинация.', icon: 'grid' },
  { title: 'Корзина', text: 'Гостевая корзина в браузере и серверная после входа — с переносом товаров.', icon: 'cart' },
  { title: 'Оформление заказа', text: 'Демо-заказы со статусами и историей в личном кабинете.', icon: 'package' },
  { title: 'Админ-панель', text: 'Управление товарами, категориями, заказами и пользователями.', icon: 'shield' },
];

export const PROJECT_STACK = ['React', 'TypeScript', 'FastAPI', 'PostgreSQL', 'Docker'] as const;

/** Shown on the "forgot password" page: nothing is emailed in the demo. */
export const DEMO_RESET_EMAIL_NOTE =
  'Это демо-проект: письма не отправляются. Ссылка для сброса пароля записывается в лог сервера — её видит только владелец демо-стенда.';

/** Demo promo codes seeded by the backend (shown next to the promo code field so visitors can try them). */
export const DEMO_PROMO_CODES: { code: string; text: string }[] = [
  { code: 'DEMO10', text: 'скидка 10%' },
  { code: 'WELCOME500', text: `${formatMoney(500)} при заказе от ${formatMoney(3000)}` },
  { code: 'SUMMER2025', text: 'срок истёк — чтобы увидеть ошибку' },
];
