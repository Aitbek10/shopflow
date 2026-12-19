/** Demo / portfolio copy. This is a pet project: nothing can actually be bought. */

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
