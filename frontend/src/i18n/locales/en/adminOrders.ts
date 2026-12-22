import type { TranslationOf } from '../../types';
import type { adminOrders as ru } from '../ru/adminOrders';

export const adminOrders: TranslationOf<typeof ru> = {
  description: 'Demo orders of all customers: nothing is paid or delivered, statuses are changed by hand.',
  listTitle: 'Order list',
  loading: 'Loading orders…',
  pages: 'Order list pages',
  // filter by customer
  customerFilter: 'Filter by customer',
  customerId: 'Customer ID',
  customerIdPlaceholder: 'For example, 2',
  customerIdInvalid: 'Enter a user ID: a whole number greater than zero.',
  customerIdApply: 'Show the customer’s orders',
  customerChip: 'Customer: {customer}',
  resetCustomer: 'Reset the customer filter',
  // empty list
  nothingFound: 'No orders found',
  nothingFoundText: 'There are no orders with these filters. Try another status or reset the filters.',
  emptyText: 'Demo orders will appear here once shoppers place them in the store.',
  // table
  colItems: 'Items',
  unknownCustomer: 'User ID {id}',
  ordersOf: 'Show orders of the customer {customer}',
  ordersOfTitle: 'Show all orders of this customer',
  details: 'Details',
  detailsOf: 'Details of order {number}',
  // details
  data: 'Order data',
  address: 'Address (demo)',
  noComment: 'none',
  created: 'Created',
  deletedItem: 'deleted',
  deletedItemTitle: 'The product was deleted from the catalog; its name and price are kept in the order',
  // status
  currentStatus: 'Now: {status}',
  statusNote: 'Demo mode: nothing is paid or delivered, the status is changed by hand.',
  changeStatus: 'Change the status of order {number}',
  statusChanged: 'Order {number}: status “{status}”',
  finalStatus: 'The status “{status}” is final and cannot be changed.',
  cancelText: 'The products of the order will go back in stock. A cancelled order cannot be reopened.',
};
