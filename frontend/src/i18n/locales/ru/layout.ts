import type { RuNamespace } from '../../types';

/** Header, mobile menu, footer, demo banner, route guards and page titles. */
export const layout = {
  defaultTitle: 'ShopFlow — демо интернет-магазина (портфолио)',
  skipToContent: 'Перейти к содержимому',
  loadingPage: 'Загружаем страницу…',
  language: 'Язык интерфейса',
  darkTheme: 'Тёмная тема',
  themeToDark: 'Включить тёмную тему',
  themeToLight: 'Включить светлую тему',
  // demo banner
  bannerLabel: 'Демо-проект',
  bannerCollapsed: 'Демо-проект: покупки невозможны',
  bannerTitle: 'Демо-проект (портфолио).',
  bannerText: 'Товары вымышленные, заказы не выполняются, оплата не принимается.',
  bannerMore: 'Подробнее',
  bannerCollapse: 'Свернуть',
  // header
  logoLabel: 'ShopFlow — на главную',
  demoTag: 'демо',
  cartWithItems: 'Корзина: {items}',
  favoritesWithItems: 'Избранное: {items}',
  compareWithItems: 'Сравнение: {items}',
  compareWithNumber: 'Сравнение ({number})',
  accountMenu: 'Меню аккаунта: {name}',
  accountMenuDemo: 'Меню аккаунта: {name} (демо-аккаунт)',
  noName: 'Без имени',
  demoAdminNote: 'Демо-админка: только просмотр',
  demoShopperNote: 'Временный демо-аккаунт',
  menu: 'Меню',
  openMenu: 'Открыть меню',
  closeMenu: 'Закрыть меню',
  // footer
  footerAbout: '{note}: витрина интернет-магазина электроники для портфолио.',
  technologies: 'Технологии',
  footerCatalog: 'Каталог (подвал)',
  myDemoOrders: 'Мои демо-заказы',
  footerBottom: '{note}. Не является реальным магазином: ничего купить нельзя.',
  // admin navigation (the other sections reuse common.* and reviews.title)
  adminNav: 'Разделы админ-панели',
  adminOverview: 'Обзор',
  adminStats: 'Статистика',
  adminOrders: 'Заказы',
  adminUsers: 'Пользователи',
  adminPromoCodes: 'Промокоды',
  // guards
  guardErrorTitle: 'Не удалось проверить вход',
  adminsOnlyTitle: 'Доступ только для администраторов',
  adminsOnlyText: 'Эта часть демо-проекта доступна только учётной записи администратора.',
} as const satisfies RuNamespace;
