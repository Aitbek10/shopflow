import type { TranslationOf } from '../../types';
import type { adminReviews as ru } from '../ru/adminReviews';

export const adminReviews: TranslationOf<typeof ru> = {
  description: 'Moderation of the reviews visitors left in the demo store.',
  filters: 'Review filters',
  allRatings: 'All ratings',
  stars: { one: '{count} star', other: '{count} stars' },
  hiddenProduct: '{name} (hidden)',
  unknownProduct: 'Product ID {id}',
  productsError: 'Could not load the product list.',
  loading: 'Loading reviews…',
  nothingFoundText: 'Try changing or resetting the filters.',
  empty: 'No reviews yet',
  emptyText: 'Reviews will appear once visitors rate products in the store.',
  pages: 'Review list pages',
  colReview: 'Review',
  colAuthor: 'Author',
  expand: 'Show in full',
  collapse: 'Collapse',
  productInStore: '“{name}” in the store',
  noText: 'No text',
  verified: 'Ordered this product',
  edited: 'edited',
  editedAt: 'Edited {date}',
  // deleting
  deleteNamed: 'Delete the review by {author} of “{name}”',
  deleteText:
    'The review by {author} of “{name}” (rated {rating} out of 5) will be permanently deleted, and the product rating will be recalculated.',
  deleted: 'The review of “{name}” is deleted',
};
