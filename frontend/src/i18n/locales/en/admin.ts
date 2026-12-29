import type { TranslationOf } from '../../types';
import type { admin as ru } from '../ru/admin';

export const admin: TranslationOf<typeof ru> = {
  pageTitle: '{section} — admin panel',
  // lists
  total: 'Total: {items}',
  found: 'Found: {items}',
  all: 'All',
  emptyPage: 'There is nothing on this page',
  emptyPageText: 'The list seems to have changed. Go back to the first page.',
  toFirstPage: 'Go to the first page',
  loading: 'loading',
  noData: 'no data',
  onStorefront: 'In the store',
  // table columns
  colActions: 'Actions',
  colCustomer: 'Customer',
  colDate: 'Date',
  colAmount: 'Amount',
  colStatus: 'Status',
  // forms
  fieldName: 'Name',
  fieldNameEn: 'English name',
  fieldDescriptionEn: 'English description',
  englishHint: 'Shown in the English version of the site. If left empty, the Russian text is shown there.',
  noChanges: 'There are no changes to save.',
  checkFields: 'Check the highlighted fields.',
  slugAuto: 'Filled in automatically from the name.',
  slugGenerate: 'Generate the slug from the name',
  slugRequired: 'Enter a slug: the page address in the store.',
  slugFormat: 'Only lowercase Latin letters, digits and single hyphens (for example, my-product-1).',
  tooManyDecimals: 'No more than 2 decimal places.',
};
