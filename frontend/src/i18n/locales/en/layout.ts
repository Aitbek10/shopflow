import type { TranslationOf } from '../../types';
import type { layout as ru } from '../ru/layout';

export const layout: TranslationOf<typeof ru> = {
  defaultTitle: 'ShopFlow — demo online store (portfolio)',
  skipToContent: 'Skip to content',
  loadingPage: 'Loading the page…',
  language: 'Interface language',
  darkTheme: 'Dark theme',
  themeToDark: 'Switch to the dark theme',
  themeToLight: 'Switch to the light theme',
  // demo banner
  bannerLabel: 'Demo project',
  bannerCollapsed: 'Demo project: nothing can be bought',
  bannerTitle: 'Demo project (portfolio).',
  bannerText: 'Products are fictional, orders are not fulfilled, payments are not accepted.',
  bannerMore: 'More',
  bannerCollapse: 'Collapse',
  // header
  logoLabel: 'ShopFlow — home page',
  demoTag: 'demo',
  cartWithItems: 'Cart: {items}',
  favoritesWithItems: 'Favorites: {items}',
  compareWithItems: 'Compare: {items}',
  compareWithNumber: 'Compare ({number})',
  accountMenu: 'Account menu: {name}',
  accountMenuDemo: 'Account menu: {name} (demo account)',
  noName: 'No name',
  demoAdminNote: 'Demo admin: view only',
  demoShopperNote: 'Temporary demo account',
  menu: 'Menu',
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  // footer
  footerAbout: '{note}: an electronics storefront built for a portfolio.',
  technologies: 'Technologies',
  footerCatalog: 'Catalog (footer)',
  myDemoOrders: 'My demo orders',
  footerBottom: '{note}. This is not a real store: nothing can be bought here.',
  // admin navigation (the other sections reuse common.* and reviews.title)
  adminNav: 'Admin panel sections',
  adminOverview: 'Overview',
  adminStats: 'Statistics',
  adminOrders: 'Orders',
  adminUsers: 'Users',
  adminPromoCodes: 'Promo codes',
  // guards
  guardErrorTitle: 'Could not check your session',
  adminsOnlyTitle: 'Administrators only',
  adminsOnlyText: 'This part of the demo project is available to administrator accounts only.',
};
