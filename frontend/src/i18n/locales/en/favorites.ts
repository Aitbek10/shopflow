import type { TranslationOf } from '../../types';
import type { favorites as ru } from '../ru/favorites';

export const favorites: TranslationOf<typeof ru> = {
  description: 'Products you have marked with a heart. This is a demo storefront: the products are fictional.',
  emptyTitle: 'No favorites yet',
  emptyText: 'Press the heart on products in the catalog to save them here.',
  loading: 'Loading favorites…',
  loadError: 'Could not load your favorites',
  partialError: 'Could not load some of the products',
  summary: 'In favorites: {items}',
  listLabel: 'Favorite products',
  pages: 'Favorites pages',
  goneOne: 'One product is no longer in the catalog.',
  goneMany: '{items} are no longer in the catalog.',
  guestNote: 'Your favorites are saved in this browser only. {link} to move them to your account.',
  guestLink: 'Log in',
  mergeLimitTitle: 'Some favorites were not moved',
  mergeLimitText: 'Your account already has {limit} favorite products, which is the maximum.',
  merged: 'Favorites from this browser moved to your account: {items}',
};
