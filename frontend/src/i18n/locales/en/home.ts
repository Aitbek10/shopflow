import type { TranslationOf } from '../../types';
import type { home as ru } from '../ru/home';

export const home: TranslationOf<typeof ru> = {
  heroBadge: 'Demo storefront · pet project',
  heroTitle: 'Electronics that are {accent}',
  heroAccent: 'a pleasure to choose',
  heroLead:
    'Smartphones, laptops, audio and smart home in ShopFlow, a learning online store. The products are fictional: the catalog, cart and checkout really work, but nothing is sold or delivered.',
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
  loadingCategories: 'Loading categories…',
  categoriesError: 'Could not load the categories',
  noCategories: 'No categories yet',
  viewCategory: 'View',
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
