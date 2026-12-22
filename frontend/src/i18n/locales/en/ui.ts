import type { TranslationOf } from '../../types';
import type { ui as ru } from '../ru/ui';

export const ui: TranslationOf<typeof ru> = {
  loading: 'Loading…',
  pleaseWait: 'Please wait…',
  optional: '(optional)',
  close: 'Close',
  confirm: 'Confirm',
  loadErrorTitle: 'Could not load the data',
  loadErrorHint: 'Try refreshing the page.',
  breadcrumbs: 'Breadcrumbs',
  pages: 'Pages',
  page: 'Page {page}',
  previousPage: 'Previous page',
  previous: 'Previous',
  nextPage: 'Next page',
  next: 'Next',
  decreaseQuantity: 'Decrease quantity',
  increaseQuantity: 'Increase quantity',
  ratingLabel: 'Rated {rating} out of 5',
  notifications: 'Notifications',
  closeNotification: 'Dismiss notification',
};
