import type { TranslationOf } from '../../types';
import type { product as ru } from '../ru/product';

export const product: TranslationOf<typeof ru> = {
  product: 'Product',
  notFoundTitle: 'Product not found',
  notFoundText:
    'It may have been removed from the demo catalog, or the link has a typo. Have a look at the catalog — it is full of fictional gadgets.',
  loadError: 'Could not load the product',
  loading: 'Loading the product…',
  // stock
  hiddenBadge: 'Hidden from the catalog',
  stockLeft: 'Only {count} left',
  hiddenTitle: 'This product is hidden from the catalog',
  hiddenText: 'Only administrators can see it; it cannot be added to the cart.',
  soldOutText: 'This product is sold out. See similar products below.',
  // buying
  addingToCart: 'Adding to cart…',
  inCart: 'In cart: {count} {link}',
  maxInCart: 'Your cart already has the maximum quantity available for an order.',
  demoNote:
    'Demo product: it cannot be bought. Checkout works in learning mode — without payment or delivery.',
  description: 'Description',
  noDescription: 'No description yet.',
  specs: 'Specifications',
  // 3D viewer
  view3d: '3D model: {name}',
  view3dHint: 'Drag to rotate',
  rotateLeft: 'Rotate left',
  rotateRight: 'Rotate right',
  modelOpen: 'Open',
  modelClose: 'Close',
  modelOn: 'Turn on',
  modelOff: 'Turn off',
  modelUnfold: 'Unfold',
  modelFold: 'Fold',
  // similar products
  similar: 'Similar products',
  allInCategory: 'All in this category',
  loadingSimilar: 'Loading similar products…',
  // "add to cart" toasts
  addedTitle: 'Added to cart',
  addedOne: '“{name}”',
  addedMany: '“{name}” × {count}',
  addedOnly: 'Only {count} added',
  limitedTitle: 'Quantity limited',
  limitedText: 'Your cart has {count} of “{name}” — the maximum available for an order.',
  // favorite toggle
  favoriteNamed: 'Add to favorites: {name}',
  favoriteAdd: 'Add to favorites',
  favoriteRemove: 'Remove from favorites',
  favoriteOff: 'Add to favorites',
  favoriteOn: 'In favorites',
  // compare toggle
  compareNamed: 'Compare: {name}',
  compareAdd: 'Add to comparison',
  compareRemove: 'Remove from comparison',
  compareOff: 'Compare',
  compareOn: 'In comparison',
  compareAdded: '“{name}” added to comparison',
  compareOpen: 'Open comparison',
  compareFullTitle: 'You are already comparing {items}',
  compareFullText: 'You can compare up to {max} products at a time. Remove one of them to add “{name}”.',
};
