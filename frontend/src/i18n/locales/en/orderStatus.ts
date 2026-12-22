import type { TranslationOf } from '../../types';
import type { orderStatus as ru } from '../ru/orderStatus';

export const orderStatus: TranslationOf<typeof ru> = {
  pending: 'Awaiting payment',
  paid: 'Paid',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  actionPending: 'Move back to awaiting payment',
  actionPaid: 'Mark as paid',
  actionShipped: 'Mark as shipped',
  actionDelivered: 'Mark as delivered',
  actionCancelled: 'Cancel order',
  timeline: 'Order progress',
  created: 'Placed',
  stepDone: 'done',
  stepCurrent: 'current step',
  stepUpcoming: 'upcoming',
  stepCancelled: 'order cancelled',
};
