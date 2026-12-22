import type { TranslationOf } from '../../types';
import type { adminCategories as ru } from '../ru/adminCategories';

export const adminCategories: TranslationOf<typeof ru> = {
  description: 'Categories group products in the catalog and in the store filters.',
  listTitle: 'Category list',
  loadError: 'Could not load the categories',
  empty: 'No categories yet',
  emptyText: 'Add the first category with the form.',
  colProducts: 'Products',
  colCreated: 'Created',
  editingBadge: 'Editing',
  countError: 'Could not count the products',
  productsIn: '{products} in the category “{name}”',
  editNamed: 'Edit the category “{name}”',
  deleteNamed: 'Delete the category “{name}”',
  added: 'Category “{name}” added',
  saved: 'Category “{name}” saved',
  deleted: 'Category “{name}” deleted',
  // deleting
  deleteTitle: 'Delete the category “{name}”?',
  deleteEmpty: 'There are no products in this category. This cannot be undone.',
  deleteWithProducts: {
    one: '{count} product of this category will not be deleted, but it will have no category and will disappear from this category filter in the store. This cannot be undone.',
    other:
      '{count} products of this category will not be deleted, but they will have no category and will disappear from this category filter in the store. This cannot be undone.',
  },
  deleteUnknown:
    'The products of this category will not be deleted, but they will have no category and will disappear from this category filter in the store. This cannot be undone.',
  // form
  newTitle: 'New category',
  editTitle: 'Edit category',
  editing: 'Editing: “{name}”',
  namePlaceholder: 'For example, Tablets',
  slugPlaceholder: 'tablets',
  slugHint: 'Used in the catalog address: /catalog?category=…',
  add: 'Add category',
  nameRequired: 'Enter the category name.',
};
