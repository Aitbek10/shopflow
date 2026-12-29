import type { TranslationOf } from '../../types';
import type { home as ru } from '../ru/home';

export const home: TranslationOf<typeof ru> = {
  heroTitle: 'Electronics that are a pleasure to choose',
  heroLead:
    'A learning store with fictional products. The catalog, cart and orders really work, but nothing is sold or delivered.',
  heroAbout: 'What is inside the project',
  // 3D showcase
  showcase: 'Products on display',
  showcaseShow: 'Show: {name}',
  showcasePause: 'Stop the movement',
  showcasePlay: 'Start the movement',
  showcaseLaptop: 'Laptop',
  showcaseHeadphones: 'Headphones',
  showcasePhone: 'Smartphone',
  showcaseBulb: 'Smart bulb',
  showcaseEarbuds: 'Wireless earbuds',
  // headphones that come apart while scrolling
  apartTitle: 'Let’s take the headphones apart',
  apartLead: 'Scroll down: the Bassline 700 will come to pieces and go back together.',
  apartNote: 'The insides are made up for the demo, just like the headphones.',
  apartCushion: 'Ear cushions',
  apartCushionText: 'A soft ring closes around the ear. It keeps noise out by itself, without electronics.',
  apartDriver: 'Driver',
  apartDriverText: 'A copper coil pushes the membrane, the membrane pushes the air. That is sound.',
  apartBattery: 'Battery',
  apartBatteryText: 'Small, yet good for 50 hours of music.',
  apartBoard: 'Circuit board',
  apartBoardText: 'Receives music over Bluetooth 5.3. A 3.5 mm cable works too.',
  apartShell: 'Cup',
  apartShellText: 'Holds everything together and folds in under the headband.',
  apartLink: 'Open Bassline 700',
  loadingCategories: 'Loading categories…',
  categoriesError: 'Could not load the categories',
  noCategories: 'No categories yet',
  newProducts: 'New arrivals',
  wholeCatalog: 'Full catalog',
  loadingNew: 'Loading new arrivals…',
  newError: 'Could not load the new arrivals',
  noProducts: 'No products yet',
  noProductsText: 'The demo project administrator has not added any products yet.',
  aboutLead:
    '{note} made for a portfolio. The store is not real: products and prices are fictional, orders are not fulfilled, payments are not accepted. But everything usually hidden behind a storefront works as in a real project.',
  stack: 'Stack:',
  stackLabel: 'Project technologies',
  // recently viewed products (home and product pages)
  recentlyViewed: 'Recently viewed',
  clearHistory: 'Clear history',
  historyCleared: 'Viewing history cleared',
  loadingRecent: 'Loading recently viewed products…',
  // 404
  notFoundTitle: 'Page not found',
  notFoundText: 'The link may be outdated or the address may have a typo. Let’s go back to where there is something to see.',
  popularCategories: 'Popular categories',
  orCategories: 'Or have a look at the categories:',
};
