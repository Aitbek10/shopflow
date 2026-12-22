import type { RuNamespace } from '../../types';

/** Order statuses, the admin actions that lead to them and the customer's timeline. */
export const orderStatus = {
  pending: 'Ожидает оплаты',
  paid: 'Оплачен',
  shipped: 'Отправлен',
  delivered: 'Доставлен',
  cancelled: 'Отменён',
  actionPending: 'Вернуть в ожидание',
  actionPaid: 'Отметить оплаченным',
  actionShipped: 'Отметить отправленным',
  actionDelivered: 'Отметить доставленным',
  actionCancelled: 'Отменить заказ',
  timeline: 'Ход выполнения заказа',
  created: 'Оформлен',
  stepDone: 'выполнено',
  stepCurrent: 'текущий этап',
  stepUpcoming: 'предстоит',
  stepCancelled: 'заказ отменён',
} as const satisfies RuNamespace;
