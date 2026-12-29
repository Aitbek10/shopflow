import type { RuNamespace } from '../../types';

/** Home page and the "not found" page. */
export const home = {
  heroTitle: 'Электроника, которую приятно выбирать',
  heroLead:
    'Учебный магазин с вымышленными товарами. Каталог, корзина и заказы работают по-настоящему, но ничего не продаётся и не доставляется.',
  heroAbout: 'Что внутри проекта',
  // 3D showcase
  showcase: 'Товары на витрине',
  showcaseShow: 'Показать: {name}',
  showcasePause: 'Остановить движение',
  showcasePlay: 'Включить движение',
  showcaseLaptop: 'Ноутбук',
  showcaseHeadphones: 'Наушники',
  showcasePhone: 'Смартфон',
  showcaseBulb: 'Умная лампа',
  showcaseEarbuds: 'Беспроводные наушники',
  // headphones that come apart while scrolling
  apartTitle: 'Разберём наушники',
  apartLead: 'Листайте вниз: Bassline 700 распадутся на детали и соберутся обратно.',
  apartNote: 'Внутренности придуманы для демо, как и сами наушники.',
  apartCushion: 'Амбушюры',
  apartCushionText: 'Мягкое кольцо закрывает ухо. Лишний шум оно приглушает само, без электроники.',
  apartDriver: 'Динамик',
  apartDriverText: 'Медная катушка толкает мембрану, мембрана толкает воздух. Это и есть звук.',
  apartBattery: 'Аккумулятор',
  apartBatteryText: 'Маленький, а хватает его на 50 часов музыки.',
  apartBoard: 'Плата',
  apartBoardText: 'Принимает музыку по Bluetooth 5.3. Можно и по кабелю 3,5 мм.',
  apartShell: 'Чаша',
  apartShellText: 'Держит всё вместе и складывается внутрь оголовья.',
  apartLink: 'Открыть Bassline 700',
  loadingCategories: 'Загружаем категории…',
  categoriesError: 'Не удалось загрузить категории',
  noCategories: 'Категорий пока нет',
  newProducts: 'Новинки',
  wholeCatalog: 'Весь каталог',
  loadingNew: 'Загружаем новинки…',
  newError: 'Не удалось загрузить новинки',
  noProducts: 'Товаров пока нет',
  noProductsText: 'Администратор демо-проекта ещё не добавил товары.',
  aboutLead:
    '{note} для портфолио. Магазин ненастоящий: товары и цены вымышленные, заказы не выполняются, оплата не принимается. Зато всё, что обычно скрыто за витриной, работает как в реальном проекте.',
  stack: 'Стек:',
  stackLabel: 'Технологии проекта',
  // recently viewed products (home and product pages)
  recentlyViewed: 'Вы недавно смотрели',
  clearHistory: 'Очистить историю',
  historyCleared: 'История просмотров очищена',
  loadingRecent: 'Загружаем недавно просмотренные товары…',
  // 404
  notFoundTitle: 'Страница не найдена',
  notFoundText:
    'Возможно, ссылка устарела или в адресе опечатка. Давайте вернёмся туда, где есть что посмотреть.',
  popularCategories: 'Популярные категории',
  orCategories: 'Или загляните в категории:',
} as const satisfies RuNamespace;
