import type { RuNamespace } from '../../types';

/** Home page and the "not found" page. */
export const home = {
  heroBadge: 'Демо-витрина · pet-проект',
  heroTitle: 'Электроника, которую {accent}',
  heroAccent: 'приятно выбирать',
  heroLead:
    'Смартфоны, ноутбуки, аудио и умный дом в учебном интернет-магазине ShopFlow. Товары вымышленные: каталог, корзина и оформление заказа работают по-настоящему, но ничего не продаётся и не доставляется.',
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
  loadingCategories: 'Загружаем категории…',
  categoriesError: 'Не удалось загрузить категории',
  noCategories: 'Категорий пока нет',
  viewCategory: 'Смотреть',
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
